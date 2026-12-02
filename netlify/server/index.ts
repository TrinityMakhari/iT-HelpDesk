import type { Config, Context } from "@netlify/server";
import { eq } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { db } from "../../db/index.ts";
import { appState } from "../../db/schema.ts";
import { initState, run } from "./helpdesk.mjs";

const SESSION_COOKIE = "hd_session";
const CSRF_COOKIE = "XSRF-TOKEN";
const SESSION_SECONDS = 7 * 24 * 3600;

// One request at a time per instance; the row lock below also serialises across instances.
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn, fn);
  queue = next.catch(() => undefined);
  return next;
}

function readCookie(req: Request, name: string): string | null {
  const raw = req.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

const jsonError = (status: number, message: string) =>
  Response.json({ status, message }, { status });

export default async (request: Request, context: Context) => {
  const url = new URL(request.url);
  const method = request.method.toUpperCase();
  const sid = readCookie(request, SESSION_COOKIE);
  const csrf = readCookie(request, CSRF_COOKIE);

  // Logged-in changes must carry the CSRF token the page read from its cookie.
  if (method !== "GET" && method !== "HEAD" && sid && (!csrf || request.headers.get("x-xsrf-token") !== csrf)) {
    return jsonError(403, "Your session security token is missing. Please refresh the page and try again.");
  }

  let body: unknown = null;
  let form: FormData | null = null;
  if (method !== "GET" && method !== "HEAD") {
    const type = request.headers.get("content-type") || "";
    try {
      if (type.includes("multipart/form-data")) form = await request.formData();
      else {
        const text = await request.text();
        body = text ? JSON.parse(text) : null;
      }
    } catch {
      body = null;
    }
  }

  const result = await serial(() =>
    db.transaction(async (tx) => {
      let [row] = await tx.select().from(appState).where(eq(appState.key, "main")).for("update");
      if (!row) {
        const fresh = initState();
        await tx
          .insert(appState)
          .values([
            { key: "main", data: fresh.state },
            { key: "logo", data: { src: fresh.logo } },
          ])
          .onConflictDoNothing();
        [row] = await tx.select().from(appState).where(eq(appState.key, "main")).for("update");
      }
      const state = row.data as Record<string, unknown>;
      const before = JSON.stringify(state);
      const loadLogo = async () => {
        const [l] = await tx.select().from(appState).where(eq(appState.key, "logo"));
        return (l?.data as { src?: string | null } | undefined)?.src ?? null;
      };
      const out = await run(state, loadLogo, {
        method,
        path: url.pathname,
        query: url.searchParams,
        body,
        form,
        sid,
        ip: context.ip,
        ua: request.headers.get("user-agent") || "",
      });
      if (JSON.stringify(state) !== before) {
        await tx.update(appState).set({ data: state, updatedAt: new Date() }).where(eq(appState.key, "main"));
      }
      if (out.logoChanged) {
        await tx
          .insert(appState)
          .values({ key: "logo", data: { src: out.logo } })
          .onConflictDoUpdate({ target: appState.key, set: { data: { src: out.logo }, updatedAt: new Date() } });
      }
      return out;
    }),
  ).catch((e) => {
    console.error(e);
    return null;
  });

  if (!result) return jsonError(500, "Something went wrong. Please try again.");

  const res: Response = result.res;
  const secure = url.protocol === "https:" ? "; Secure" : "";
  if (result.newSid) {
    res.headers.append("Set-Cookie", `${SESSION_COOKIE}=${result.newSid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_SECONDS}${secure}`);
  } else if (result.newSid === null) {
    res.headers.append("Set-Cookie", `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
  }
  if (!csrf) {
    res.headers.append("Set-Cookie", `${CSRF_COOKIE}=${randomBytes(24).toString("hex")}; Path=/; SameSite=Lax${secure}`);
  }
  res.headers.set("Cache-Control", "no-store");
  return res;
};

export const config: Config = {
  path: ["/api/*", "/actuator/*"],
  includedFiles: ["../../seed.json", "../../smart-data.json"],
};
