import { pgTable, text, jsonb, timestamp } from "drizzle-orm/pg-core";

// The helpdesk keeps its shared state as JSON documents:
//   key 'main' - users, tickets, employee records, audit log, sessions, etc.
//   key 'logo' - the Department logo (kept apart because it is large)
export const appState = pgTable("app_state", {
  key: text().primaryKey(),
  data: jsonb().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
