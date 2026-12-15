// Shared React pieces for the site's pages: one Toaster that moves between preview stages, the toast config every
// editor speaks (with its share codec), the code generator, and StackBlitz. Only released 0.4.0 APIs reach generated code (the local 0.4.1-rc.0 candidate has the same API).
import { createElement, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import htm from "htm";
import { tastie, Toaster } from "/tastie/index.js";
import { toastCues } from "/tastie/audio.js";
import { iconStyles } from "/tastie/icons.js";
import { prefs, tokenize } from "/site.js";

export const html = htm.bind(createElement);
export const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
export const usePrefs = () => useSyncExternalStore(prefs.subscribe, prefs.get);
export const useMedia = query => useSyncExternalStore(listener => {
  const list = matchMedia(query);
  list.addEventListener("change", listener);
  return () => list.removeEventListener("change", listener);
}, () => matchMedia(query).matches);
export { tastie };

// --- One Toaster per page ----------------------------------------------------------------------------------------
// The package keeps one live toast for the whole page, so a second Toaster would draw it twice. Instead one Toaster is
// portalled into whichever stage the visitor last used. A stage with `contain: layout paint` becomes the toast's
// viewport, so the toast lands inside the preview, and the frame's own simulated safe area replaces the phone's.

let host = { owner: "page", el: null, props: {} };
const hostListeners = new Set();
const emit = () => hostListeners.forEach(listener => listener());
export function claim(owner, el, props) {
  if (host.owner === owner && host.el === el && host.props === props) return;
  host = { owner, el, props };
  emit();
}
export function syncHost(owner, props) {
  if (host.owner !== owner || host.props === props) return;
  host = { ...host, props };
  emit();
}
export const hostOwner = () => host.owner;
function Host() {
  const current = useSyncExternalStore(listener => (hostListeners.add(listener), () => hostListeners.delete(listener)), () => host);
  const { sound } = usePrefs();
  // The site's Sound setting wins over every stage's own.
  const props = { ...current.props, sound: sound && current.props.sound !== false };
  return createPortal(html`<${Toaster} ...${props} />`, current.el ?? document.body);
}
export function mountToaster(owner = "page", el = null, props = {}) {
  host = { owner, el, props };
  const root = document.createElement("div");
  root.className = "toaster-host";
  document.body.append(root);
  createRoot(root).render(html`<${Host} />`);
}
export const showing = (scope = document) => Boolean(scope.querySelector(".tastie-toast.tastie-is-playing"));

// --- Vocabulary --------------------------------------------------------------------------------------------------

export const DOTS = { success: "#268157", error: "#be354a", warning: "#a8620a", info: "#3563c9", loading: "#8a8a8a" };
export const SIGNALS = { success: "#268157", restored: "#268157", error: "#be354a", warning: "#a8620a", info: "#3563c9", message: "#3563c9", loading: "#696969", delete: "#696969", retry: "#696969" };
export const ICON_STYLES = iconStyles;
export const ICON_NAMES = { classic: "Classic", linear: "Linear", bold: "Bold", duo: "Duo Color", fill: "Fill", gestalt: "Gestalt", "3d": "3D", skeuomorphic: "Skeuomorphic", clay: "Clay", illustrated: "Illustrated", glassy: "Glassy" };
export const CUES = Object.keys(toastCues);
export const POSITIONS = ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"];
export const FILLS = [
  { value: "#1b1b1b", name: "Ink" }, { value: "#ffffff", name: "White" }, { value: "#e4e7ec", name: "Mist" },
  { value: "#3b63e0", name: "Cobalt" }, { value: "#ef4520", name: "Ember" }, { value: "#f6e7ff", name: "Lilac" },
];
export const TYPES = [
  { id: "success", label: "Success", dot: "success" },
  { id: "error", label: "Error", dot: "error" },
  { id: "warning", label: "Warning", dot: "warning" },
  { id: "info", label: "Info", dot: "info" },
  { id: "promise", label: "Promise", dot: "loading" },
  { id: "upload", label: "Upload", dot: "loading" },
];
export const SINGLE = new Set(["success", "error", "warning", "info"]);
export const DRAFTS = {
  success: { title: "Changes saved", message: "Version 12 of Q4 Launch is now visible to everyone. Earlier versions stay in history.", cue: "auto", action: null },
  error: { title: "Payment declined", message: "Your bank declined the $48.00 charge. Check the card details or try another card.", cue: "auto", action: null },
  warning: { title: "Storage almost full", message: "You've used 9.6 of 10 GB. New uploads pause at the limit.", cue: "auto", action: null },
  info: { title: "3 new comments", message: "Maya left feedback on hero-v4.fig, and Sam and Priya replied.", cue: "auto", action: null },
  promise: { title: "Publishing site", message: "Building 24 pages and pushing them to the edge.", cue: "auto", action: null },
  upload: { title: "Uploading photo.png", message: "6.4 MB going to the Q4 Launch folder.", cue: "auto", action: null },
};
// Action examples: each one is a whole moment, so the button has something true to do.
export const SCENARIOS = {
  undo: { type: "info", title: "File moved to Trash", message: "press-kit.zip stays in Trash for 30 days.", cue: "delete", action: { label: "Undo", then: { kind: "success", title: "File restored", message: "press-kit.zip is back in Assets.", cue: "restored" } } },
  retry: { type: "error", title: "Message not sent", message: "You're offline. Your draft is safe.", cue: "auto", action: { label: "Retry", then: { kind: "success", title: "Message sent", message: "Delivered to Maya Chen.", cue: "retry" } } },
  view: { type: "success", title: "Invoice sent", message: "INV-2041 went to finance@acme.co.", cue: "auto", action: { label: "View", then: { kind: "info", title: "Opening INV-2041" } } },
  restore: { type: "warning", title: "Draft replaced", message: "A newer version from Sam overwrote your edits.", cue: "auto", action: { label: "Restore", then: { kind: "success", title: "Your draft is back", message: "Sam's version stays in history.", cue: "restored" } } },
  open: { type: "success", title: "Export ready", message: "q4-report.pdf · 2.4 MB", cue: "auto", action: { label: "Open", then: { kind: "info", title: "Opening q4-report.pdf" } } },
};
export const PRESETS = [
  { id: "minimal", name: "Minimal", fill: "#ffffff", iconStyle: "linear", expand: "hover", backdrop: "light", volume: .4 },
  { id: "glass", name: "Glass", fill: "#e4e7ec", iconStyle: "glassy", expand: "always", backdrop: "vivid", volume: .6 },
  { id: "colorful", name: "Colorful", fill: "#3b63e0", iconStyle: "duo", expand: "always", backdrop: "light", volume: .8 },
  { id: "mono", name: "Monochrome", fill: "#1b1b1b", iconStyle: "gestalt", expand: "hover", backdrop: "dark", volume: .5 },
  { id: "pastel", name: "Soft Pastel", fill: "#f6e7ff", iconStyle: "clay", expand: "always", backdrop: "light", volume: .5 },
];
export const BACKDROPS = [
  { id: "light", name: "Light" }, { id: "dark", name: "Dark" }, { id: "vivid", name: "Vivid" }, { id: "bokeh", name: "Night lights" },
];
export const DEVICES = ["phone", "tablet", "desktop"];

export const DEFAULTS = {
  v: 1, type: "success", ...DRAFTS.success, outcome: "success",
  fill: "#1b1b1b", iconStyle: "classic", glyph: "status", expand: "hover", position: "top-right", duration: 6000,
  sound: true, volume: .6, haptics: true, offset: { top: null, right: null, bottom: null, left: null },
  device: "desktop", backdrop: "light",
};

// --- Validation: shared links, saved favorites and history are untrusted input -----------------------------------

export function hexColor(value) {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (/^#[\da-f]{6}$/i.test(v)) return v.toLowerCase();
  return /^#[\da-f]{3}$/i.test(v) ? "#" + [...v.slice(1)].map(c => c + c).join("").toLowerCase() : null;
}
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const line = (v, max) => typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").slice(0, max) : undefined;
const para = (v, max) => typeof v === "string" ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ").slice(0, max) : undefined;
const KINDS = ["success", "error", "warning", "info"];
function cleanThen(t) {
  if (!t || typeof t !== "object" || !KINDS.includes(t.kind)) return null;
  const title = line(t.title, 60)?.trim();
  if (!title) return null;
  const message = para(t.message, 160)?.trim();
  return { kind: t.kind, title, ...(message && { message }), ...(CUES.includes(t.cue) && { cue: t.cue }) };
}
function cleanAction(a) {
  if (!a || typeof a !== "object") return null;
  const label = line(a.label, 24)?.trim();
  const then = cleanThen(a.then);
  return label && then ? { label, then } : null;
}
export function sanitize(raw) {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const type = TYPES.some(t => t.id === r.type) ? r.type : DEFAULTS.type;
  const base = DRAFTS[type];
  const side = v => Number.isFinite(v) ? clamp(Math.round(v), 0, 200) : null;
  const o = r.offset && typeof r.offset === "object" ? r.offset : {};
  return {
    v: 1, type,
    title: line(r.title, 60) ?? base.title,
    message: para(r.message, 160) ?? base.message,
    cue: r.cue === "auto" || CUES.includes(r.cue) ? r.cue : base.cue,
    action: SINGLE.has(type) ? ("action" in r ? cleanAction(r.action) : base.action) : null,
    outcome: r.outcome === "error" ? "error" : "success",
    fill: hexColor(r.fill) ?? DEFAULTS.fill,
    iconStyle: ICON_STYLES.includes(r.iconStyle) ? r.iconStyle : DEFAULTS.iconStyle,
    glyph: r.glyph === "bell" ? "bell" : "status",
    expand: r.expand === "always" || r.expand === "hover" ? r.expand : DEFAULTS.expand,
    position: POSITIONS.includes(r.position) ? r.position : DEFAULTS.position,
    duration: r.duration === null ? null : Number.isFinite(r.duration) ? clamp(Math.round(r.duration / 100) * 100, 1000, 30000) : DEFAULTS.duration,
    sound: typeof r.sound === "boolean" ? r.sound : DEFAULTS.sound,
    volume: Number.isFinite(r.volume) ? clamp(Math.round(r.volume * 100) / 100, 0, 1) : DEFAULTS.volume,
    haptics: typeof r.haptics === "boolean" ? r.haptics : DEFAULTS.haptics,
    offset: { top: side(o.top), right: side(o.right), bottom: side(o.bottom), left: side(o.left) },
    device: DEVICES.includes(r.device) ? r.device : DEFAULTS.device,
    backdrop: BACKDROPS.some(b => b.id === r.backdrop) ? r.backdrop : DEFAULTS.backdrop, // A visitor's own image never travels.
  };
}

// Only what differs from the defaults goes in the link, so the URL and its QR code stay small.
export function encodeConfig(config) {
  const base = sanitize({ type: config.type });
  const diff = { type: config.type };
  for (const [key, value] of Object.entries(sanitize(config))) {
    if (key !== "v" && key !== "type" && JSON.stringify(value) !== JSON.stringify(base[key])) diff[key] = value;
  }
  const bytes = new TextEncoder().encode(JSON.stringify(diff));
  let binary = "";
  bytes.forEach(b => { binary += String.fromCharCode(b); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function decodeConfig(text) {
  if (typeof text !== "string" || !text || text.length > 3000 || !/^[\w-]+$/.test(text)) return null;
  try {
    const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    const json = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(binary, c => c.charCodeAt(0)));
    const raw = JSON.parse(json);
    return raw && typeof raw === "object" && !Array.isArray(raw) ? sanitize(raw) : null;
  } catch {
    return null;
  }
}
export const shareUrl = config => `${location.origin}/?t=${encodeConfig(config)}#try`;

// --- Firing a config ---------------------------------------------------------------------------------------------

const UPLOADED = { title: "Upload complete", message: "photo.png is ready to share." };
const UPLOAD_FAILED = { title: "Upload failed", message: "The connection dropped at 63%. Try again." };
const PUBLISH_FAILED = "The build stopped at page 18 of 24.";
const durationOf = c => c.duration !== 6000 ? { duration: c.duration } : {};
export function optionsFor(c) {
  return {
    title: c.title.trim() || DRAFTS[c.type].title,
    ...(c.message.trim() && { message: c.message.trim() }),
    ...(c.cue !== "auto" && { cue: c.cue }),
    ...(c.glyph === "bell" && { icon: "bell" }),
    // Loading toasts wait for their task; the duration belongs to the toast they settle into.
    ...(SINGLE.has(c.type) && durationOf(c)),
  };
}
const thenOptions = ({ kind, ...rest }) => rest;
export const actionFor = action => action && { label: action.label, onClick: () => tastie[action.then.kind](thenOptions(action.then)) };

// Stands in for real progress events: the same steps the generated code shows.
export function runUpload(options, outcome = "success", extra = {}) {
  const id = tastie.loading(options);
  let percent = 0;
  const timer = setInterval(() => {
    percent += 9;
    if (outcome === "error" && percent >= 63) {
      clearInterval(timer);
      tastie.settle(id, "error", { ...UPLOAD_FAILED, ...extra });
    } else if (percent >= 100) {
      clearInterval(timer);
      tastie.settle(id, "success", { ...UPLOADED, ...extra });
    } else if (!tastie.progress(id, percent)) {
      clearInterval(timer); // Replaced or dismissed: stop reporting.
    }
  }, 240);
  return id;
}

// Fires a config; returns its ID when it is one toast from start to end (so live edits can reach it).
export function fire(c) {
  const options = optionsFor(c);
  if (c.type === "promise") {
    const task = wait(1800).then(() => { if (c.outcome === "error") throw new Error(PUBLISH_FAILED); return { url: "acme.site" }; });
    tastie.promise(task, {
      loading: options,
      success: site => ({ title: "Site is live", message: `Deployed to ${site.url} in 1.8s.`, ...durationOf(c) }),
      error: reason => ({ title: "Publish failed", message: reason.message, ...durationOf(c) }),
    }).catch(() => {}); // The toast already shows the failure.
    return null;
  }
  if (c.type === "upload") return void runUpload(options, c.outcome, durationOf(c));
  return tastie[c.type]({ ...options, ...(c.action && { action: actionFor(c.action) }) });
}

// --- Code generation ---------------------------------------------------------------------------------------------

class Raw { constructor(code) { this.code = code; } }
const indent = (text, by) => text.split("\n").map(l => l && " ".repeat(by) + l).join("\n");
const key = k => /^[a-z_$][\w$]*$/i.test(k) ? k : JSON.stringify(k);
export function lit(value) {
  if (value instanceof Raw) return value.code;
  if (value === null) return "null";
  if (typeof value !== "object") return JSON.stringify(value);
  const entries = Object.entries(value).filter(([, v]) => v !== undefined);
  const flat = entries.every(([, v]) => !(v instanceof Raw) && (v === null || typeof v !== "object"));
  const inline = `{ ${entries.map(([k, v]) => `${key(k)}: ${lit(v)}`).join(", ")} }`;
  if (flat && inline.length <= 56) return inline;
  return `{\n${entries.map(([k, v]) => `  ${key(k)}: ${indent(lit(v), 2).trimStart()},`).join("\n")}\n}`;
}
function offsetCode(offset) {
  const sides = Object.entries(offset).filter(([, v]) => v !== null);
  if (!sides.length) return "";
  if (sides.length === 4 && sides.every(([, v]) => v === sides[0][1])) return String(sides[0][1]);
  return `{ ${sides.map(([k, v]) => `${k}: ${v}`).join(", ")} }`;
}
// Only the props that differ from Toaster's defaults (top-right, #1b1b1b, classic, expand always, sound on, volume 1, haptics off).
export function toasterProps(c) {
  const props = [];
  if (c.expand === "hover") props.push('expand="hover"');
  if (c.position !== "top-right") props.push(`position="${c.position}"`);
  if (c.fill !== "#1b1b1b") props.push(`fill="${c.fill}"`);
  if (c.iconStyle !== "classic") props.push(`iconStyle="${c.iconStyle}"`);
  if (!c.sound) props.push("sound={false}");
  else if (c.volume !== 1) props.push(`volume={${c.volume}}`);
  if (c.haptics) props.push("haptics");
  const offset = offsetCode(c.offset);
  if (offset) props.push(`offset={${offset}}`);
  return props;
}
export function toasterTag(c, pad = 6) {
  const props = toasterProps(c);
  if (!props.length) return "<Toaster />";
  return props.join(" ").length > 54 ? `<Toaster\n${props.map(p => " ".repeat(pad + 2) + p).join("\n")}\n${" ".repeat(pad)}/>` : `<Toaster ${props.join(" ")} />`;
}
function callObject(c) {
  const options = optionsFor(c);
  if (c.action && SINGLE.has(c.type)) {
    options.action = new Raw(`{\n  label: ${JSON.stringify(c.action.label)},\n  onClick: () => tastie.${c.action.then.kind}(${indent(lit(thenOptions(c.action.then)), 2).trimStart()}),\n}`);
  }
  return options;
}

// scope: "call" (just the call), "toaster" (the Toaster) or "component" (a whole App). lang: "jsx" or "tsx".
export function snippet(c, scope = "component", lang = "jsx") {
  const ts = lang === "tsx";
  const fails = c.outcome === "error";
  const extra = durationOf(c);
  if (scope === "toaster") return `import { Toaster } from "tastie";\n\n// Render one, at the root of your app.\n${toasterTag(c, 0)}`;

  const options = callObject(c);
  const typed = ts ? `const ${c.type === "promise" || c.type === "upload" ? "loading" : "toast"}: TastieOptions = ${lit(options)};\n\n` : "";
  const ref = ts ? (c.type === "promise" || c.type === "upload" ? "loading" : "toast") : null;
  const arg = ref ?? lit(options);

  let helpers = "";
  let call;
  let end = ";";
  if (c.type === "promise") {
    const result = ts ? "Promise<{ url: string }>" : "Promise";
    helpers = fails
      ? `// Stands in for your own async work. This one fails.\nconst publish = () =>\n  new ${result}((resolve, reject) =>\n    setTimeout(reject, 1800, new Error(${JSON.stringify(PUBLISH_FAILED)})));\n\n`
      : `// Stands in for your own async work.\nconst publish = () =>\n  new ${result}(resolve => setTimeout(resolve, 1800, { url: "acme.site" }));\n\n`;
    const success = `site => ({ title: "Site is live", message: \`Deployed to \${site.url} in 1.8s.\`${extra.duration !== undefined ? `, duration: ${lit(extra.duration)}` : ""} })`;
    const reason = ts ? "reason instanceof Error ? reason.message : \"Try again.\"" : "reason.message";
    const error = fails || extra.duration !== undefined ? `reason => ({ title: "Publish failed", message: ${reason}${extra.duration !== undefined ? `, duration: ${lit(extra.duration)}` : ""} })` : '"Publish failed"';
    call = `tastie.promise(publish(), {\n  loading${ref ? "" : `: ${indent(arg, 2).trimStart()}`},\n  success: ${success},\n  error: ${error},\n})${fails ? ".catch(() => {}); // The toast already shows the failure." : ""}`;
    if (fails) end = "";
  } else if (c.type === "upload") {
    const done = { ...UPLOADED, ...extra };
    const failed = { ...UPLOAD_FAILED, ...extra };
    // A failing upload stops at 63%, so it has no success branch.
    const [at, kind, input] = fails ? [63, "error", failed] : [100, "success", done];
    helpers = `// Stands in for your upload's progress events.\nfunction upload()${ts ? ": void" : ""} {\n  const id = tastie.loading(${indent(arg, 2).trimStart()});\n  let percent = 0;\n  const timer = setInterval(() => {\n    percent += 9;\n    if (percent >= ${at}) {\n      clearInterval(timer);\n      tastie.settle(id, "${kind}", ${indent(lit(input), 6).trimStart()});\n    } else if (!tastie.progress(id, percent)) {\n      clearInterval(timer); // Replaced or dismissed.\n    }\n  }, 240);\n}\n\n`;
    call = "upload()";
  } else {
    call = `tastie.${c.type}(${arg})`;
  }
  const typeImport = ts ? ", type TastieOptions" : "";
  if (scope === "call") return `import { tastie${typeImport} } from "tastie";\n\n${typed}${helpers}${call}${end}`;
  const notify = call.length > 40 || call.includes("\n") ? `\n${indent(call, 4)}` : ` ${call}`;
  return `import { tastie, Toaster${typeImport} } from "tastie";\n\n${typed}${helpers}export default function App() {\n  const notify = () =>${notify}${end}\n\n  return (\n    <>\n      ${toasterTag(c)}\n      <button onClick={notify}>Show toast</button>\n    </>\n  );\n}`;
}

// --- Code view ---------------------------------------------------------------------------------------------------

export function highlight(code) {
  return tokenize(code).map(([text, kind], i) => kind ? html`<span key=${i} class=${kind}>${text}</span>` : text);
}
// Lines carry their indent, so wrapped lines hang under their own start instead of the left edge.
export function CodeLines({ code, label = "Code" }) {
  return html`<pre tabindex="0" aria-label=${label}><code class="code-swap" key=${code}>${code.split("\n").map((l, i) => html`
    <span key=${i} class="ln" style=${{ "--in": l.length - l.trimStart().length }}>${highlight(l)}</span>`)}</code></pre>`;
}

// --- StackBlitz: a POST to stackblitz.com/run, only when the visitor asks ----------------------------------------

export function viteProject(appCode, lang = "jsx", title = "Tastie example", extraDeps = {}) {
  const ext = lang === "tsx" ? "tsx" : "jsx";
  const main = `import { StrictMode } from "react";\nimport { createRoot } from "react-dom/client";\nimport App from "./App";\n\ncreateRoot(document.getElementById("root")${lang === "tsx" ? "!" : ""}).render(\n  <StrictMode>\n    <App />\n  </StrictMode>,\n);\n`;
  const pkg = {
    name: "tastie-example", private: true, type: "module",
    scripts: { dev: "vite", build: "vite build" },
    dependencies: { react: "^18.3.1", "react-dom": "^18.3.1", tastie: "^0.4.0", ...extraDeps },
    devDependencies: { "@vitejs/plugin-react": "^4.3.4", vite: "^5.4.11", ...(lang === "tsx" && { typescript: "^5.6.3", "@types/react": "^18.3.12", "@types/react-dom": "^18.3.1" }) },
    stackblitz: { startCommand: "npm run dev" },
  };
  return {
    title, openFile: `src/App.${ext}`,
    files: {
      "package.json": JSON.stringify(pkg, null, 2) + "\n",
      "index.html": `<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />\n    <title>${title}</title>\n  </head>\n  <body>\n    <div id="root"></div>\n    <script type="module" src="/src/main.${ext}"></script>\n  </body>\n</html>\n`,
      "vite.config.js": `import { defineConfig } from "vite";\nimport react from "@vitejs/plugin-react";\n\nexport default defineConfig({ plugins: [react()] });\n`,
      [`src/main.${ext}`]: main,
      [`src/App.${ext}`]: appCode.endsWith("\n") ? appCode : appCode + "\n",
      "README.md": `# ${title}\n\nThis project installs tastie 0.4.0, the latest release on npm. The Tastie site previews 0.4.1-rc.0, a local release candidate that isn't on npm. Its API is the same, so this code runs on both, but here the toast keeps 0.4.0's countdown ring and larger icon.\n`,
      ...(lang === "tsx" && { "tsconfig.json": JSON.stringify({ compilerOptions: { target: "ES2022", module: "ESNext", moduleResolution: "bundler", jsx: "react-jsx", strict: true, skipLibCheck: true, noEmit: true }, include: ["src"] }, null, 2) + "\n" }),
    },
  };
}
export function openStackBlitz({ title, files, openFile }) {
  const form = document.createElement("form");
  form.method = "post";
  form.action = `https://stackblitz.com/run?file=${encodeURIComponent(openFile)}`;
  form.target = "_blank";
  form.rel = "noopener noreferrer";
  form.hidden = true;
  const add = (name, value) => {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.append(input);
  };
  add("project[title]", title);
  add("project[description]", "Generated by the Tastie playground");
  add("project[template]", "node");
  for (const [path, content] of Object.entries(files)) add(`project[files][${path}]`, content);
  document.body.append(form);
  form.submit();
  form.remove();
}

// --- Color ---------------------------------------------------------------------------------------------------------

export function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b;
}
// Same contrast rule as the package, for previews.
export const inkFor = fill => luminance(fill) > .179 ? "#000000" : "#ffffff";
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + .05) / (y + .05);
}
