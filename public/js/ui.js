// Shared UI helpers: safe HTML, icons, formatting, pills, toasts, modals, charts.

/** Escape text before putting it in HTML - prevents cross-site scripting (XSS). */
export function esc(v) {
  if (v === null || v === undefined) return '';
  return String(v).replace(/[&<>"'`=\/]/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;', '=': '&#61;', '/': '&#47;',
  })[c]);
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// ------------------------------------------------------------------ icons
// Icons: Lucide (https://lucide.dev) v0.460.0, ISC licence. Bundled locally - no internet needed.
const P = {
  home: "<path d=\"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8\" /> <path d=\"M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\" />",
  ticket: "<path d=\"M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z\" /> <path d=\"M13 5v2\" /> <path d=\"M13 17v2\" /> <path d=\"M13 11v2\" />",
  plus: "<path d=\"M5 12h14\" /> <path d=\"M12 5v14\" />",
  list: "<path d=\"M3 12h.01\" /> <path d=\"M3 18h.01\" /> <path d=\"M3 6h.01\" /> <path d=\"M8 12h13\" /> <path d=\"M8 18h13\" /> <path d=\"M8 6h13\" />",
  book: "<path d=\"M12 7v14\" /> <path d=\"M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z\" />",
  box: "<path d=\"M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z\" /> <path d=\"M12 22V12\" /> <path d=\"m3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7\" /> <path d=\"m7.5 4.27 9 5.15\" />",
  users: "<path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\" /> <circle cx=\"9\" cy=\"7\" r=\"4\" /> <path d=\"M22 21v-2a4 4 0 0 0-3-3.87\" /> <path d=\"M16 3.13a4 4 0 0 1 0 7.75\" />",
  chart: "<path d=\"M3 3v16a2 2 0 0 0 2 2h16\" /> <path d=\"M18 17V9\" /> <path d=\"M13 17V5\" /> <path d=\"M8 17v-3\" />",
  gauge: "<path d=\"m12 14 4-4\" /> <path d=\"M3.34 19a10 10 0 1 1 17.32 0\" />",
  megaphone: "<path d=\"m3 11 18-5v12L3 14v-3z\" /> <path d=\"M11.6 16.8a3 3 0 1 1-5.8-1.6\" />",
  message: "<path d=\"M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z\" />",
  shield: "<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\" /> <path d=\"m9 12 2 2 4-4\" />",
  settings: "<path d=\"M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z\" /> <circle cx=\"12\" cy=\"12\" r=\"3\" />",
  bell: "<path d=\"M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9\" /> <path d=\"M10.3 21a1.94 1.94 0 0 0 3.4 0\" />",
  search: "<circle cx=\"11\" cy=\"11\" r=\"8\" /> <path d=\"m21 21-4.3-4.3\" />",
  logout: "<path d=\"M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4\" /> <polyline points=\"16 17 21 12 16 7\" /> <line x1=\"21\" x2=\"9\" y1=\"12\" y2=\"12\" />",
  user: "<path d=\"M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2\" /> <circle cx=\"12\" cy=\"7\" r=\"4\" />",
  moon: "<path d=\"M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z\" />",
  sun: "<circle cx=\"12\" cy=\"12\" r=\"4\" /> <path d=\"M12 2v2\" /> <path d=\"M12 20v2\" /> <path d=\"m4.93 4.93 1.41 1.41\" /> <path d=\"m17.66 17.66 1.41 1.41\" /> <path d=\"M2 12h2\" /> <path d=\"M20 12h2\" /> <path d=\"m6.34 17.66-1.41 1.41\" /> <path d=\"m19.07 4.93-1.41 1.41\" />",
  menu: "<line x1=\"4\" x2=\"20\" y1=\"12\" y2=\"12\" /> <line x1=\"4\" x2=\"20\" y1=\"6\" y2=\"6\" /> <line x1=\"4\" x2=\"20\" y1=\"18\" y2=\"18\" />",
  x: "<path d=\"M18 6 6 18\" /> <path d=\"m6 6 12 12\" />",
  check: "<path d=\"M20 6 9 17l-5-5\" />",
  checkCircle: "<circle cx=\"12\" cy=\"12\" r=\"10\" /> <path d=\"m9 12 2 2 4-4\" />",
  clock: "<circle cx=\"12\" cy=\"12\" r=\"10\" /> <polyline points=\"12 6 12 12 16 14\" />",
  alert: "<path d=\"m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3\" /> <path d=\"M12 9v4\" /> <path d=\"M12 17h.01\" />",
  info: "<circle cx=\"12\" cy=\"12\" r=\"10\" /> <path d=\"M12 16v-4\" /> <path d=\"M12 8h.01\" />",
  printer: "<path d=\"M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2\" /> <path d=\"M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6\" /> <rect x=\"6\" y=\"14\" width=\"12\" height=\"8\" rx=\"1\" />",
  monitor: "<rect width=\"20\" height=\"14\" x=\"2\" y=\"3\" rx=\"2\" /> <line x1=\"8\" x2=\"16\" y1=\"21\" y2=\"21\" /> <line x1=\"12\" x2=\"12\" y1=\"17\" y2=\"21\" />",
  app: "<rect x=\"2\" y=\"4\" width=\"20\" height=\"16\" rx=\"2\" /> <path d=\"M10 4v4\" /> <path d=\"M2 8h20\" /> <path d=\"M6 4v4\" />",
  wifi: "<path d=\"M12 20h.01\" /> <path d=\"M2 8.82a15 15 0 0 1 20 0\" /> <path d=\"M5 12.859a10 10 0 0 1 14 0\" /> <path d=\"M8.5 16.429a5 5 0 0 1 7 0\" />",
  mail: "<rect width=\"20\" height=\"16\" x=\"2\" y=\"4\" rx=\"2\" /> <path d=\"m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7\" />",
  key: "<path d=\"M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z\" /> <circle cx=\"16.5\" cy=\"7.5\" r=\".5\" fill=\"currentColor\" />",
  phone: "<path d=\"M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z\" />",
  help: "<circle cx=\"12\" cy=\"12\" r=\"10\" /> <path d=\"M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3\" /> <path d=\"M12 17h.01\" />",
  clip: "<path d=\"m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48\" />",
  star: "<path d=\"M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z\" />",
  image: "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" ry=\"2\" /> <circle cx=\"9\" cy=\"9\" r=\"2\" /> <path d=\"m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21\" />",
  upload: "<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\" /> <polyline points=\"17 8 12 3 7 8\" /> <line x1=\"12\" x2=\"12\" y1=\"3\" y2=\"15\" />",
  download: "<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\" /> <polyline points=\"7 10 12 15 17 10\" /> <line x1=\"12\" x2=\"12\" y1=\"15\" y2=\"3\" />",
  left: "<path d=\"m15 18-6-6 6-6\" />",
  right: "<path d=\"m9 18 6-6-6-6\" />",
  refresh: "<path d=\"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8\" /> <path d=\"M21 3v5h-5\" /> <path d=\"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16\" /> <path d=\"M8 16H3v5\" />",
  edit: "<path d=\"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z\" /> <path d=\"m15 5 4 4\" />",
  trash: "<path d=\"M3 6h18\" /> <path d=\"M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6\" /> <path d=\"M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2\" /> <line x1=\"10\" x2=\"10\" y1=\"11\" y2=\"17\" /> <line x1=\"14\" x2=\"14\" y1=\"11\" y2=\"17\" />",
  merge: "<circle cx=\"18\" cy=\"18\" r=\"3\" /> <circle cx=\"6\" cy=\"6\" r=\"3\" /> <path d=\"M6 21V9a9 9 0 0 0 9 9\" />",
  play: "<polygon points=\"6 3 20 12 6 21 6 3\" />",
  pause: "<rect x=\"14\" y=\"4\" width=\"4\" height=\"16\" rx=\"1\" /> <rect x=\"6\" y=\"4\" width=\"4\" height=\"16\" rx=\"1\" />",
  lock: "<rect width=\"18\" height=\"11\" x=\"3\" y=\"11\" rx=\"2\" ry=\"2\" /> <path d=\"M7 11V7a5 5 0 0 1 10 0v4\" />",
  unlock: "<rect width=\"18\" height=\"11\" x=\"3\" y=\"11\" rx=\"2\" ry=\"2\" /> <path d=\"M7 11V7a5 5 0 0 1 9.9-1\" />",
  eye: "<path d=\"M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0\" /> <circle cx=\"12\" cy=\"12\" r=\"3\" />",
  hand: "<path d=\"M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2\" /> <path d=\"M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2\" /> <path d=\"M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8\" /> <path d=\"M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15\" />",
  reopen: "<path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\" /> <path d=\"M3 3v5h5\" />",
  filter: "<polygon points=\"22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3\" />",
  calendar: "<path d=\"M8 2v4\" /> <path d=\"M16 2v4\" /> <rect width=\"18\" height=\"18\" x=\"3\" y=\"4\" rx=\"2\" /> <path d=\"M3 10h18\" />",
  sparkles: "<path d=\"M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z\" /> <path d=\"M20 3v4\" /> <path d=\"M22 5h-4\" /> <path d=\"M4 17v2\" /> <path d=\"M5 18H3\" />",
  radar: "<path d=\"M19.07 4.93A10 10 0 0 0 6.99 3.34\" /> <path d=\"M4 6h.01\" /> <path d=\"M2.29 9.62A10 10 0 1 0 21.31 8.35\" /> <path d=\"M16.24 7.76A6 6 0 1 0 8.23 16.67\" /> <path d=\"M12 18h.01\" /> <path d=\"M17.99 11.66A6 6 0 0 1 15.77 16.67\" /> <circle cx=\"12\" cy=\"12\" r=\"2\" /> <path d=\"m13.41 10.59 5.66-5.66\" />",
  zap: "<path d=\"M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z\" />",
  file: "<path d=\"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z\" /> <path d=\"M14 2v4a2 2 0 0 0 2 2h4\" /> <path d=\"M10 9H8\" /> <path d=\"M16 13H8\" /> <path d=\"M16 17H8\" />",
  thumb: "<path d=\"M7 10v12\" /> <path d=\"M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z\" />",
  inbox: "<polyline points=\"22 12 16 12 14 15 10 15 8 12 2 12\" /> <path d=\"M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z\" />",
  activity: "<path d=\"M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2\" />",
  layers: "<path d=\"m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z\" /> <path d=\"m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65\" /> <path d=\"m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65\" />",
  send: "<path d=\"M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z\" /> <path d=\"m21.854 2.147-10.94 10.939\" />",
  laptop: "<path d=\"M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.28 2.55a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45L4 16\" />",
  router: "<rect width=\"20\" height=\"8\" x=\"2\" y=\"14\" rx=\"2\" /> <path d=\"M6.01 18H6\" /> <path d=\"M10.01 18H10\" /> <path d=\"M15 10v4\" /> <path d=\"M17.84 7.17a4 4 0 0 0-5.66 0\" /> <path d=\"M20.66 4.34a8 8 0 0 0-11.31 0\" />",
  server: "<rect width=\"20\" height=\"8\" x=\"2\" y=\"2\" rx=\"2\" ry=\"2\" /> <rect width=\"20\" height=\"8\" x=\"2\" y=\"14\" rx=\"2\" ry=\"2\" /> <line x1=\"6\" x2=\"6.01\" y1=\"6\" y2=\"6\" /> <line x1=\"6\" x2=\"6.01\" y1=\"18\" y2=\"18\" />",
  projector: "<path d=\"M5 7 3 5\" /> <path d=\"M9 6V3\" /> <path d=\"m13 7 2-2\" /> <circle cx=\"9\" cy=\"13\" r=\"3\" /> <path d=\"M11.83 12H20a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h2.17\" /> <path d=\"M16 16h2\" />",
  scanner: "<path d=\"M3 7V5a2 2 0 0 1 2-2h2\" /> <path d=\"M17 3h2a2 2 0 0 1 2 2v2\" /> <path d=\"M21 17v2a2 2 0 0 1-2 2h-2\" /> <path d=\"M7 21H5a2 2 0 0 1-2-2v-2\" /> <path d=\"M7 12h10\" />",
  headset: "<path d=\"M3 11h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5Zm0 0a9 9 0 1 1 18 0m0 0v5a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3Z\" /> <path d=\"M21 16v2a4 4 0 0 1-4 4h-5\" />",
  logo: "<circle cx=\"12\" cy=\"12\" r=\"10\" /> <path d=\"m4.93 4.93 4.24 4.24\" /> <path d=\"m14.83 9.17 4.24-4.24\" /> <path d=\"m14.83 14.83 4.24 4.24\" /> <path d=\"m9.17 14.83-4.24 4.24\" /> <circle cx=\"12\" cy=\"12\" r=\"4\" />",
  wave: "<path d=\"M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2\" /> <path d=\"M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2\" /> <path d=\"M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8\" /> <path d=\"M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15\" />",
  idcard: "<path d=\"M16 10h2\" /> <path d=\"M16 14h2\" /> <path d=\"M6.17 15a3 3 0 0 1 5.66 0\" /> <circle cx=\"9\" cy=\"11\" r=\"2\" /> <rect x=\"2\" y=\"5\" width=\"20\" height=\"14\" rx=\"2\" />",
  userX: "<path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\" /> <circle cx=\"9\" cy=\"7\" r=\"4\" /> <line x1=\"17\" x2=\"22\" y1=\"8\" y2=\"13\" /> <line x1=\"22\" x2=\"17\" y1=\"8\" y2=\"13\" />",
  userCheck: "<path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\" /> <circle cx=\"9\" cy=\"7\" r=\"4\" /> <polyline points=\"16 11 18 13 22 9\" />",
  eyeOff: "<path d=\"M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49\" /> <path d=\"M14.084 14.158a3 3 0 0 1-4.242-4.242\" /> <path d=\"M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143\" /> <path d=\"m2 2 20 20\" />",
  hourglass: "<path d=\"M5 22h14\" /> <path d=\"M5 2h14\" /> <path d=\"M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22\" /> <path d=\"M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2\" />",
  wifiOff: "<path d=\"M12 20h.01\" /> <path d=\"M8.5 16.429a5 5 0 0 1 7 0\" /> <path d=\"M5 12.859a10 10 0 0 1 5.17-2.69\" /> <path d=\"M19 12.859a10 10 0 0 0-2.007-1.523\" /> <path d=\"M2 8.82a15 15 0 0 1 4.177-2.643\" /> <path d=\"M22 8.82a15.4 15.4 0 0 0-11.288-3.764\" /> <path d=\"m2 2 20 20\" />",
  ban: "<circle cx=\"12\" cy=\"12\" r=\"10\" /> <path d=\"m4.9 4.9 14.2 14.2\" />",
  xCircle: "<circle cx=\"12\" cy=\"12\" r=\"10\" /> <path d=\"m15 9-6 6\" /> <path d=\"m9 9 6 6\" />",
  shieldCheck: "<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\" /> <path d=\"m9 12 2 2 4-4\" />",
};
export function icon(name, cls = '') {
  return `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || P.help}</svg>`;
}

// ------------------------------------------------------------------ formatting
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function parseDate(s) { return s ? new Date(s) : null; }
const pad = (n) => String(n).padStart(2, '0');
export function fmtDate(s) {
  const d = parseDate(s);
  return d ? `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` : 'N/A';
}
export function fmtDateTime(s) {
  const d = parseDate(s);
  return d ? `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}` : 'N/A';
}
export function ago(s) {
  const d = parseDate(s);
  if (!d) return 'N/A';
  const sec = Math.round((Date.now() - d.getTime()) / 1000);
  if (sec < 45) return 'just now';
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  if (days < 7) return `${days}d ago`;
  return fmtDate(s);
}
export function duration(mins) {
  const m = Math.abs(Math.round(mins));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60), r = m % 60;
  if (h < 24) return r ? `${h}h ${r}m` : `${h}h`;
  const d = Math.floor(h / 24), rh = h % 24;
  return rh ? `${d}d ${rh}h` : `${d}d`;
}
export function minutesLabel(m) {
  if (m >= 540 && m % 540 === 0) return `${m / 540} working day${m / 540 > 1 ? 's' : ''}`;
  if (m >= 60) return `${+(m / 60).toFixed(1)} working hour${m / 60 !== 1 ? 's' : ''}`;
  return `${m} minutes`;
}
export function nice(e) {
  if (!e) return '';
  const s = String(e).replace(/_/g, ' ').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export function initials(name) {
  return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
}
export function avatar(name, cls = '') {
  const n = (name || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0) % 5;
  return `<span class="avatar ${cls} ${n ? 'c' + n : ''}" title="${esc(name)}">${esc(initials(name))}</span>`;
}
export function fileSize(b) {
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b / 1024).toFixed(0) + ' KB';
  return (b / 1048576).toFixed(1) + ' MB';
}
export function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

// ------------------------------------------------------------------ pills
export const statusPill = (s) => `<span class="pill s-${esc(s)}">${esc(nice(s))}</span>`;
export const priorityPill = (p) => `<span class="pill p-${esc(p)}">${esc(nice(p))}</span>`;
export const userStatusPill = (s) => `<span class="pill u-${esc(s)}">${esc(nice(s))}</span>`;
export const catIcon = (i) => icon(i || 'help');

/** SLA indicator: on time / nearly due / overdue / paused / met / breached. */
export function slaInfo(t) {
  const active = ['OPEN', 'IN_PROGRESS', 'ON_HOLD'].includes(t.status);
  if (!active) {
    if (t.status === 'CANCELLED') return { cls: 'done', text: 'N/A', pct: 0 };
    return t.slaBreached
      ? { cls: 'late', text: 'SLA missed', pct: 100 }
      : { cls: 'ok', text: 'SLA met', pct: 100 };
  }
  if (t.status === 'ON_HOLD') return { cls: 'paused', text: 'Paused', pct: 50 };
  const due = parseDate(t.resolveDue), start = parseDate(t.createdAt);
  if (!due) return { cls: 'done', text: 'N/A', pct: 0 };
  const now = Date.now();
  const left = (due - now) / 60000;
  const total = Math.max(1, (due - start) / 60000);
  const used = Math.min(100, Math.max(2, ((now - start) / 60000 / total) * 100));
  if (left < 0) return { cls: 'late', text: `Overdue ${duration(-left)}`, pct: 100 };
  if (left / total < 0.25) return { cls: 'warn', text: `Due in ${duration(left)}`, pct: used };
  return { cls: 'ok', text: `Due in ${duration(left)}`, pct: used };
}
export function slaBadge(t) {
  const s = slaInfo(t);
  const ic = s.cls === 'late' ? 'alert' : s.cls === 'paused' ? 'pause' : s.cls === 'ok' && !['OPEN', 'IN_PROGRESS'].includes(t.status) ? 'check' : 'clock';
  return `<span class="sla ${s.cls}">${icon(ic, 'sm')}${esc(s.text)}</span>`;
}

// ------------------------------------------------------------------ toasts / modals
export function toast(message, type = 'success') {
  // Errors get a proper pop-up screen; quick confirmations stay as small toasts.
  if (type === 'error') { notice({ type: 'error', message }); return; }
  let box = $('.toasts');
  if (!box) {
    box = document.createElement('div');
    box.className = 'toasts';
    box.setAttribute('role', 'status');
    document.body.appendChild(box);
  }
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.innerHTML = `${icon(type === 'error' ? 'alert' : 'checkCircle')}<span>${esc(message)}</span>`;
  box.appendChild(t);
  setTimeout(() => t.remove(), type === 'error' ? 6000 : 3500);
}

// ------------------------------------------------------------------ message boxes (window style)
const APP_ICON = '<svg class="win-app" viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="wa" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b82f6"/><stop offset="1" stop-color="#14b8a6"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#wa)"/><g transform="translate(5 5) scale(.9167)" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5Zm0 0a9 9 0 1 1 18 0m0 0v5a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3Z"/><path d="M21 16v2a4 4 0 0 1-4 4h-5"/></g></svg>';
const WIN_SVG = {
  min: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 6.5h9"/></svg>',
  max: '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="1.5" y="1.5" width="9" height="9"/></svg>',
  restore: '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="1.5" y="3.5" width="7" height="7"/><path d="M3.5 3.5v-2h7v7h-2"/></svg>',
  close: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9"/></svg>',
};
export function winBar(title) {
  return `<div class="win-bar">${APP_ICON}<span class="win-title">${esc(title)}</span><div class="win-ctrl">
    <button type="button" class="w-min" aria-label="Minimise" title="Minimise">${WIN_SVG.min}</button>
    <button type="button" class="w-max" aria-label="Maximise" title="Maximise">${WIN_SVG.max}</button>
    <button type="button" class="w-close" aria-label="Close" title="Close">${WIN_SVG.close}</button></div></div>`;
}
/** Minimise (to a small bar at the bottom left), maximise (full screen) and close buttons for a window. */
export function bindWindow(back, win, onClose) {
  const bar = $('.win-bar', win);
  const maxBtn = $('.w-max', bar);
  const setMax = (on) => {
    back.classList.toggle('maxed', on); win.classList.toggle('maxed', on);
    maxBtn.innerHTML = on ? WIN_SVG.restore : WIN_SVG.max;
    maxBtn.title = on ? 'Restore down' : 'Maximise'; maxBtn.setAttribute('aria-label', maxBtn.title);
  };
  const setMini = (on) => {
    back.classList.toggle('mini', on); win.classList.toggle('mini', on);
    if (on) setMax(false);
    $('.w-min', bar).title = on ? 'Restore' : 'Minimise';
  };
  $('.w-min', bar).addEventListener('click', (e) => { e.stopPropagation(); setMini(!win.classList.contains('mini')); });
  maxBtn.addEventListener('click', (e) => { e.stopPropagation(); setMini(false); setMax(!win.classList.contains('maxed')); });
  $('.w-close', bar).addEventListener('click', (e) => { e.stopPropagation(); onClose(); });
  bar.addEventListener('click', () => { if (win.classList.contains('mini')) setMini(false); });
  bar.addEventListener('dblclick', (e) => { if (!e.target.closest('.win-ctrl') && !win.classList.contains('mini')) setMax(!win.classList.contains('maxed')); });
  return { isMini: () => win.classList.contains('mini') };
}

// Classic message-box symbols, drawn as solid shapes so they read at a glance.
const SYMBOL = {
  error: ['#e11d48', '<path d="M17 17l14 14M31 17L17 31" stroke="#fff" stroke-width="4" stroke-linecap="round"/>'],
  warning: [null, '<path d="M24 4L45 42H3Z" fill="#f2b01e" stroke="#c98d00" stroke-width="1.5" stroke-linejoin="round"/><path d="M24 17v12" stroke="#1e1e1e" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="35.5" r="2.6" fill="#1e1e1e"/>'],
  info: ['#1f5eff', '<circle cx="24" cy="14.5" r="3" fill="#fff"/><path d="M24 21.5V35" stroke="#fff" stroke-width="4.4" stroke-linecap="round"/>'],
  question: ['#1f5eff', '<path d="M18.5 18.5a5.6 5.6 0 1 1 8.4 4.9c-1.8 1-2.9 2.3-2.9 4.3v1.3" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="24" cy="35.5" r="2.6" fill="#fff"/>'],
  success: ['#12a150', '<path d="M15 24.5l6 6 12-13" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'],
};
const NOTICE_LOOK = {
  success: { sym: 'success', title: 'Done', caption: 'Success' },
  error: { sym: 'error', title: "That didn't work", caption: 'Error' },
  warning: { sym: 'warning', title: 'Please note', caption: 'Warning' },
  info: { sym: 'info', title: 'Information', caption: 'Information' },
  question: { sym: 'question', title: 'Are you sure?', caption: 'Confirm' },
  pending: { color: '#7c3aed', icon: 'hourglass', title: 'Waiting for approval', caption: 'Account review' },
  locked: { color: '#d97706', icon: 'lock', title: 'Account locked', caption: 'Security' },
  blocked: { sym: 'error', title: 'Access not allowed', caption: 'Access denied' },
  offline: { color: '#5f6b66', icon: 'wifiOff', title: 'No connection', caption: 'Network' },
  logout: { color: '#12a150', icon: 'logout', title: 'Logged out', caption: 'Log out' },
};
function symbol(type, iconName) {
  const look = NOTICE_LOOK[type] || NOTICE_LOOK.info;
  const ring = (color, inner) => `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="${color}"/>${inner}</svg>`;
  const glyph = (name) => `<g transform="translate(12 12)" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${P[name] || P.help}</g>`;
  // A specific picture (e.g. a key for passwords) sits inside the coloured circle of the message type.
  if (iconName && P[iconName]) {
    const color = look.color || (SYMBOL[look.sym] && SYMBOL[look.sym][0]) || (look.sym === 'warning' ? '#b7791f' : '#2363a8');
    return ring(color, glyph(iconName));
  }
  if (look.sym) { const [color, inner] = SYMBOL[look.sym]; return color ? ring(color, inner) : `<svg viewBox="0 0 48 48" aria-hidden="true">${inner}</svg>`; }
  return ring(look.color, glyph(look.icon));
}

/**
 * Message box in a window with minimise / maximise / close.
 * actions: [{ text, kind: 'primary'|'ghost'|'danger', value, href }]; resolves with the chosen value
 * (or null when closed). autoClose (ms) closes it by itself.
 */
export function notice({ type = 'info', title, message = '', detail = '', iconName, actions, autoClose = 0, dismissible = true } = {}) {
  const look = NOTICE_LOOK[type] || NOTICE_LOOK.info;
  const acts = actions || (autoClose ? [] : [{ text: 'OK', kind: 'primary', value: true }]);
  // Only one message box at a time: a newer message replaces an older one.
  $$('.notice-back').forEach((n) => n._close && n._close(null));
  return new Promise((resolve) => {
    const back = document.createElement('div');
    back.className = 'notice-back';
    const alert = ['error', 'blocked', 'locked', 'warning', 'question'].includes(type);
    back.innerHTML = `
      <div class="win n-${esc(type)}" role="${alert ? 'alertdialog' : 'dialog'}" aria-modal="true" aria-labelledby="notice-t" aria-describedby="notice-m">
        ${winBar(look.caption + ' | DoE IT Helpdesk')}
        <div class="win-body"><div class="mb-ic">${symbol(type, iconName)}</div>
          <div class="grow"><h2 id="notice-t">${esc(title || look.title)}</h2>
          ${message ? `<p id="notice-m">${esc(message)}</p>` : '<p id="notice-m" class="hidden"></p>'}
          ${detail ? `<p class="notice-detail">${esc(detail)}</p>` : ''}</div></div>
        ${acts.length ? `<div class="win-foot">${acts.map((a, i) => a.href
          ? `<a class="btn ${esc(a.kind || 'ghost')}" href="${esc(a.href)}" data-i="${i}">${esc(a.text)}</a>`
          : `<button type="button" class="btn ${esc(a.kind || '')}" data-i="${i}">${esc(a.text)}</button>`).join('')}</div>` : ''}
        ${autoClose ? `<div class="notice-bar"><span style="animation-duration:${+autoClose}ms"></span></div>` : ''}
      </div>`;
    const prevFocus = document.activeElement;
    document.body.appendChild(back);
    const win = $('.win', back);
    let timer = null;
    const close = (v) => {
      if (!back.isConnected) return;
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey, true);
      back.classList.add('out');
      setTimeout(() => back.remove(), 140);
      if (prevFocus && prevFocus.focus && document.contains(prevFocus)) { try { prevFocus.focus(); } catch (e) { /* ignore */ } }
      resolve(v);
    };
    back._close = close;
    // The close (X) button counts as "No" / "Cancel".
    const cancelValue = (() => { const c = acts.find((a) => a.cancel); return c ? c.value : null; })();
    const w = bindWindow(back, win, () => close(cancelValue));
    if (!dismissible && !acts.length) $('.w-close', win).disabled = true;
    const onKey = (e) => {
      if (w.isMini()) return;
      if (e.key === 'Escape' && dismissible) { e.stopPropagation(); close(cancelValue); }
      if (e.key === 'Tab') { // keep keyboard focus inside the message box
        const f = $$('button:not([disabled]), a[href]', win);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey, true);
    $$('[data-i]', win).forEach((b) => b.addEventListener('click', (e) => {
      const a = acts[+b.dataset.i];
      if (a.onClick) a.onClick(e);
      if (!a.href) close(a.value === undefined ? true : a.value);
    }));
    const focusTarget = $('.win-foot .primary, .win-foot .danger, .win-foot .btn', win) || $('.w-close', win);
    setTimeout(() => focusTarget && focusTarget.focus(), 30);
    if (autoClose) timer = setTimeout(() => close(true), autoClose);
  });
}

/** Pop-up for a failed request, worded by what went wrong. */
export function errorNotice(ex, fallbackTitle) {
  const status = ex && ex.status;
  if (status === 0) return notice({ type: 'offline', message: 'We could not reach the helpdesk server. Check your network or Wi-Fi connection and try again.' });
  if (status === 429) return notice({ type: 'warning', iconName: 'clock', title: 'Too many attempts', message: ex.message });
  if (status === 403) return notice({ type: 'blocked', title: 'Not allowed', message: ex.message });
  if (status >= 500) return notice({ type: 'error', title: 'Server problem', message: ex.message || 'Something went wrong on our side. Please try again in a moment.' });
  return notice({ type: 'error', title: fallbackTitle, message: (ex && ex.message) || 'Something went wrong.' });
}

// ------------------------------------------------------------------ inline form errors
/** Mark one field as wrong, with the reason shown right under it. Returns false so callers can `return fieldError(...)`. */
export function fieldError(input, message) {
  if (!input) return false;
  const field = input.closest('.field') || input.parentElement;
  input.classList.add('invalid');
  input.setAttribute('aria-invalid', 'true');
  let box = field.querySelector('.field-err');
  if (!box) {
    box = document.createElement('div');
    box.className = 'field-err';
    box.id = (input.id || input.name || 'f') + '-err';
    box.setAttribute('role', 'alert');
    field.appendChild(box);
  }
  box.innerHTML = `${icon('alert', 'sm')}<span>${esc(message)}</span>`;
  input.setAttribute('aria-describedby', box.id);
  if (!input.dataset.errBound) {
    input.dataset.errBound = '1';
    input.addEventListener('input', () => clearFieldError(input));
  }
  return false;
}
export function clearFieldError(input) {
  if (!input) return;
  input.classList.remove('invalid');
  input.removeAttribute('aria-invalid');
  const field = input.closest('.field') || input.parentElement;
  const box = field && field.querySelector('.field-err');
  if (box) { box.remove(); input.removeAttribute('aria-describedby'); }
}
export function clearErrors(form) { $$('.invalid', form).forEach(clearFieldError); }
/** Checks fields in order and puts the cursor in the first one that is wrong. rules: [[input, test(value) -> message|''], ...] */
export function validate(form, rules) {
  clearErrors(form);
  let first = null;
  rules.forEach(([input, test]) => {
    const msg = test((input.value || '').trim(), input);
    if (msg) { fieldError(input, msg); if (!first) first = input; }
  });
  if (first) first.focus();
  return !first;
}
export const looksLikeEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

// ------------------------------------------------------------------ show / hide password
// Every password box in the system gets an eye button and a Caps Lock warning, including ones added later.
function enhancePassword(input) {
  if (input.dataset.pwt) return;
  input.dataset.pwt = '1';
  let wrap = input.parentElement;
  if (!wrap.classList.contains('input-icon')) {
    wrap = document.createElement('span');
    wrap.className = 'pw-wrap';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
  }
  wrap.classList.add('has-pwt');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'pw-toggle';
  btn.tabIndex = 0;
  const label = input.labels && input.labels[0] ? input.labels[0].textContent.replace('*', '').trim().toLowerCase() : 'password';
  const paint = () => {
    const shown = input.type === 'text';
    btn.innerHTML = icon(shown ? 'eyeOff' : 'eye');
    btn.setAttribute('aria-label', (shown ? 'Hide ' : 'Show ') + label);
    btn.setAttribute('aria-pressed', String(shown));
    btn.title = shown ? 'Hide password' : 'Show password';
  };
  btn.addEventListener('mousedown', (e) => e.preventDefault()); // keep the cursor in the box
  btn.addEventListener('click', () => {
    const pos = input.selectionStart;
    input.type = input.type === 'password' ? 'text' : 'password';
    paint();
    input.focus();
    try { input.setSelectionRange(pos, pos); } catch (e) { /* ignore */ }
  });
  paint();
  wrap.appendChild(btn);
  const caps = document.createElement('div');
  caps.className = 'caps-warn hidden';
  caps.innerHTML = `${icon('alert', 'sm')}<span>Caps Lock is on</span>`;
  wrap.insertAdjacentElement('afterend', caps);
  const check = (e) => { if (e.getModifierState) caps.classList.toggle('hidden', !e.getModifierState('CapsLock')); };
  input.addEventListener('keydown', check);
  input.addEventListener('keyup', check);
  input.addEventListener('blur', () => caps.classList.add('hidden'));
  // Hide the password again when the form is submitted or reset, so it is never left on screen.
  const form = input.form;
  if (form) {
    const hideAgain = () => { if (input.type === 'text') { input.type = 'password'; paint(); } };
    form.addEventListener('submit', hideAgain);
    form.addEventListener('reset', hideAgain);
  }
}
export function enhancePasswords(root = document) {
  root.querySelectorAll('input[type=password]:not([data-pwt])').forEach(enhancePassword);
}
if (typeof document !== 'undefined') {
  const start = () => {
    enhancePasswords();
    new MutationObserver(() => enhancePasswords()).observe(document.body, { childList: true, subtree: true });
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
}

/**
 * Opens a modal. `body` is HTML. onSubmit(form, close) may return a promise;
 * thrown errors are shown inside the modal.
 */
export function modal({ title, body, submitText = 'Save', submitClass = 'primary', wide = false, onSubmit, cancelText = 'Cancel', onOpen }) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `
    <form class="modal ${wide ? 'wide' : ''}" novalidate role="dialog" aria-modal="true">
      ${winBar(title + ' | DoE IT Helpdesk')}
      <div class="modal-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="Close">${icon('x')}</button></div>
      <div class="modal-body"><div class="form-error hidden" data-err></div>${body}</div>
      <div class="modal-foot">
        <button type="button" class="btn ghost" data-close>${esc(cancelText)}</button>
        ${onSubmit ? `<button type="submit" class="btn ${submitClass}" data-submit>${esc(submitText)}</button>` : ''}
      </div>
    </form>`;
  document.body.appendChild(back);
  const form = $('form', back);
  const close = () => { back.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  $$('[data-close]', back).forEach((b) => b.addEventListener('click', close));
  bindWindow(back, form, close);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!onSubmit) return close();
    const btn = $('[data-submit]', form);
    const err = $('[data-err]', form);
    err.classList.add('hidden');
    busy(btn, true);
    try {
      await onSubmit(form, close);
    } catch (ex) {
      err.innerHTML = `${icon('alert', 'sm')}<span>${esc(ex.message)}</span>`;
      err.classList.remove('hidden');
    } finally {
      if (document.body.contains(btn)) busy(btn, false);
    }
  });
  const first = $('input:not([type=hidden]),select,textarea', form);
  if (first) setTimeout(() => first.focus(), 50);
  if (onOpen) onOpen(form, close);
  return { form, close };
}

/** Yes / No (or OK / Cancel) question. Resolves true for Yes/OK and false for No/Cancel/close. */
export function confirmBox(title, message, { danger = false, okText = 'Yes', cancelText, kind } = {}) {
  if (!cancelText) cancelText = okText === 'Yes' ? 'No' : 'Cancel';
  return notice({
    type: kind || (danger ? 'warning' : 'question'), title, message,
    actions: [{ text: okText, kind: danger ? 'danger' : 'primary', value: true }, { text: cancelText, value: false, cancel: true }],
  }).then((v) => v === true);
}

export function busy(btn, on) {
  if (!btn) return;
  if (on) {
    btn.dataset.html = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spin"></span>${btn.textContent.trim() ? 'Please wait…' : ''}`;
  } else if (btn.dataset.html) {
    btn.innerHTML = btn.dataset.html;
    btn.disabled = false;
  }
}

export function formData(form) {
  const o = {};
  new FormData(form).forEach((v, k) => { o[k] = typeof v === 'string' ? v.trim() : v; });
  $$('input[type=checkbox]', form).forEach((c) => { if (c.name) o[c.name] = c.checked; });
  return o;
}

export function emptyState(ic, title, text = '', action = '') {
  return `<div class="empty"><div class="ic">${icon(ic, 'lg')}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;
}

/** Apply widths from data-w attributes (inline styles are blocked by our Content-Security-Policy). */
export function applyWidths(root = document) {
  requestAnimationFrame(() => $$('[data-w]', root).forEach((el) => { el.style.width = Math.max(0, Math.min(100, +el.dataset.w)) + '%'; }));
}

// ------------------------------------------------------------------ charts (pure SVG, no libraries)
export function barList(items, { tone = '', max } = {}) {
  if (!items || !items.length) return '<p class="subtle">No data for this period.</p>';
  const m = max || Math.max(...items.map((i) => i.count), 1);
  return `<div class="bars">${items.map((i) => `
    <div class="bar-row"><span class="lbl" title="${esc(i.label)}">${esc(i.label)}</span>
      <div class="bar-track"><div class="bar-fill ${tone}" data-w="${(i.count / m) * 100}"></div></div>
      <span class="num">${esc(i.count)}</span></div>`).join('')}</div>`;
}

export function trendChart(points) {
  if (!points || !points.length) return '<p class="subtle">No data.</p>';
  const W = 640, H = 220, padL = 30, padB = 26, padT = 10;
  const max = Math.max(4, ...points.map((p) => Math.max(p.created, p.resolved)));
  const step = Math.ceil(max / 4);
  const top = step * 4;
  const cw = (W - padL - 6) / points.length;
  const bw = Math.max(3, Math.min(14, cw / 2 - 3));
  const y = (v) => padT + (H - padT - padB) * (1 - v / top);
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const v = step * i;
    g += `<line class="grid-line" x1="${padL}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${padL - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  }
  const every = Math.ceil(points.length / 10);
  const bars = points.map((p, i) => {
    const x = padL + i * cw + cw / 2;
    const h1 = (H - padT - padB) * (p.created / top), h2 = (H - padT - padB) * (p.resolved / top);
    return `<rect class="c-created" x="${x - bw - 1}" y="${y(p.created)}" width="${bw}" height="${Math.max(0, h1)}" rx="3"><title>${esc(p.label)}: ${p.created} created</title></rect>
      <rect class="c-resolved" x="${x + 1}" y="${y(p.resolved)}" width="${bw}" height="${Math.max(0, h2)}" rx="3"><title>${esc(p.label)}: ${p.resolved} resolved</title></rect>
      ${i % every === 0 ? `<text x="${x}" y="${H - 8}" text-anchor="middle">${esc(p.label)}</text>` : ''}`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Tickets created and resolved over time">${g}${bars}</svg>
    <div class="legend mt-sm"><span><i class="lg-created"></i>Created</span><span><i class="lg-resolved"></i>Resolved</span></div>`;
}

export function donut(items, centerLabel = 'Total') {
  const total = items.reduce((a, b) => a + b.count, 0);
  const r = 58, C = 2 * Math.PI * r;
  let off = 0;
  const segs = items.map((it, i) => {
    const len = total ? (it.count / total) * C : 0;
    const s = `<circle class="c${i % 6}" cx="75" cy="75" r="${r}" fill="none" stroke-width="18" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 75 75)"><title>${esc(it.label)}: ${it.count}</title></circle>`;
    off += len;
    return s;
  }).join('');
  return `<div class="donut-wrap"><svg class="donut" viewBox="0 0 150 150"><circle class="track" cx="75" cy="75" r="${r}" fill="none" stroke-width="18"/>${segs}
      <text x="75" y="72" text-anchor="middle" font-size="26" font-weight="700">${total}</text><text x="75" y="92" text-anchor="middle" font-size="11" opacity=".6">${esc(centerLabel)}</text></svg>
    <div class="dl">${items.map((it, i) => `<span><i class="c${i % 6}"></i>${esc(it.label)}<b>${it.count}</b></span>`).join('')}</div></div>`;
}

export function starsHtml(n, small = true) {
  let s = '';
  for (let i = 1; i <= 5; i++) s += `<span class="${i <= Math.round(n || 0) ? 'on' : ''}">${icon('star')}</span>`;
  return `<span class="stars ${small ? 'small' : ''}">${s}</span>`;
}

/** Tiny, safe Markdown: escapes first, then supports ## headings, lists, **bold**, *italic*, `code`. */
export function markdown(src) {
  const safe = String(src || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const lines = safe.split(/\r?\n/);
  let out = '', list = null;
  const inline = (t) => t.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/`(.+?)`/g, '<code>$1</code>');
  const closeList = () => { if (list) { out += `</${list}>`; list = null; } };
  for (const raw of lines) {
    const l = raw.trim();
    let m;
    if (!l) { closeList(); continue; }
    if ((m = l.match(/^!\[([^\]]*)\]\((kb\/[\w.-]+\.(?:png|jpe?g|webp|svg)|img:\d+)\)$/))) {
      closeList();
      const src = m[2].indexOf('img:') === 0 ? '' : m[2];
      out += `<figure class="kb-fig"><img ${src ? `src="${src}"` : `data-kbimg="${m[2].slice(4)}"`} alt="${m[1]}" loading="lazy">${m[1] ? `<figcaption>${inline(m[1])}</figcaption>` : ''}</figure>`;
      continue;
    }
    if ((m = l.match(/^#{2,3}\s+(.*)/))) { closeList(); out += `<h2>${inline(m[1])}</h2>`; continue; }
    if ((m = l.match(/^\d+\.\s+(.*)/))) { if (list !== 'ol') { closeList(); out += '<ol>'; list = 'ol'; } out += `<li>${inline(m[1])}</li>`; continue; }
    if ((m = l.match(/^[-*]\s+(.*)/))) { if (list !== 'ul') { closeList(); out += '<ul>'; list = 'ul'; } out += `<li>${inline(m[1])}</li>`; continue; }
    closeList();
    out += `<p>${inline(l)}</p>`;
  }
  closeList();
  return out;
}

export function debounce(fn, ms = 300) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

/** Password strength meter used on register / reset / profile pages. */
export function passwordRules(pw) {
  return [
    ['8+ characters', pw.length >= 8],
    ['Capital letter', /[A-Z]/.test(pw)],
    ['Small letter', /[a-z]/.test(pw)],
    ['Number', /\d/.test(pw)],
    ['Symbol (!@#…)', /[^A-Za-z0-9]/.test(pw)],
  ];
}
export function bindStrength(input, box) {
  const render = () => {
    const rules = passwordRules(input.value);
    const score = rules.filter((r) => r[1]).length;
    const colors = ['#e11d48', '#e11d48', '#f59e0b', '#f59e0b', '#22c55e', '#12a150'];
    box.innerHTML = `<div class="strength"><span></span></div><div class="rules">${rules.map((r) => `<span class="${r[1] ? 'ok' : ''}">${r[1] ? '✓' : '○'} ${r[0]}</span>`).join('')}</div>`;
    const bar = box.querySelector('.strength span');
    bar.style.width = (score / 5) * 100 + '%';
    bar.style.background = colors[score];
  };
  input.addEventListener('input', render);
  render();
}

// ------------------------------------------------------------------ official logo
// The Department's logo is uploaded by an admin under Settings. Until then the standard icon is shown.
let logoCheck = null;
let logoVersion = '';
export function checkLogo(force = false) {
  if (force) logoVersion = '?v=' + Date.now();
  if (!logoCheck || force) {
    logoCheck = fetch('/api/public/logo' + logoVersion, { credentials: 'same-origin', cache: 'no-cache' })
      .then((r) => r.status === 200)
      .catch(() => false);
  }
  return logoCheck;
}
export async function applyLogo(root = document, force = false) {
  const has = await checkLogo(force);
  root.querySelectorAll('.brand-logo').forEach((el) => {
    if (has) {
      el.classList.add('official');
      el.innerHTML = `<img src="${window.__logoSrc || '/api/public/logo' + logoVersion}" alt="Department of Education logo">`;
    } else if (el.classList.contains('official')) {
      el.classList.remove('official');
      el.innerHTML = icon('headset');
    }
  });
  root.querySelectorAll('.jc-logo').forEach((el) => {
    el.innerHTML = has ? `<img src="${window.__logoSrc || '/api/public/logo' + logoVersion}" alt="Department of Education logo">` : '';
  });
  return has;
}
