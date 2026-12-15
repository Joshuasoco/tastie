// Docs: one page per topic picked by the hash, Preview/Code demos, a live Toaster props editor, the screen reader log,
// the version picker and Copy page as Markdown. Everything fires real Tastie 0.4.0 toasts through the site's one Toaster.
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { tastie, mountToaster, syncHost, wait, ICON_STYLES, ICON_NAMES } from "/kit.js";
import { paint, copyText, announce } from "/site.js";
import { statusIcon } from "/tastie/icons.js";

// --- Pages --------------------------------------------------------------------------------------------------------
const pages = [...document.querySelectorAll(".doc-page")];
const links = [...document.querySelectorAll(".docs-side a")];
function open(first) {
  const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
  // Other targets on the page, such as the skip link's #main, leave the open page alone.
  if (!first && target && !target.closest(".doc-page")) return;
  const page = target?.closest(".doc-page") ?? pages[0];
  pages.forEach(p => p.classList.toggle("is-open", p === page));
  const link = links.find(l => l.hash === "#" + page.id);
  links.forEach(l => l.toggleAttribute("aria-current", l === link));
  link?.scrollIntoView({ block: "nearest", inline: "center" });
  document.title = (page === pages[0] ? "Docs" : page.querySelector("h1").firstChild.textContent.trim()) + " — Tastie";
  if (first && !location.hash) return;
  // A page opens at its top with focus on its heading; a link to a heading inside a page lands on that heading.
  if (target && target !== page) target.scrollIntoView();
  else scrollTo(0, 0);
  if (!first) (target && target !== page ? target : page.querySelector("h1")).focus?.({ preventScroll: true });
}
addEventListener("hashchange", () => open(false));
open(true);

// --- Preview/Code tabs ----------------------------------------------------------------------------------------------
document.querySelectorAll(".demo-box").forEach((box, n) => {
  const tabs = [...box.querySelectorAll('[role="tab"]')];
  const panels = [...box.querySelectorAll(':scope > [role="tabpanel"]')];
  tabs.forEach((tab, i) => {
    tab.id = `demo-${n}-tab-${i}`;
    panels[i].id = `demo-${n}-panel-${i}`;
    tab.setAttribute("aria-controls", panels[i].id);
    panels[i].setAttribute("aria-labelledby", tab.id);
  });
  const select = (tab, focus) => {
    tabs.forEach((t, i) => { t.setAttribute("aria-selected", t === tab); t.tabIndex = t === tab ? 0 : -1; panels[i].hidden = t !== tab; });
    if (focus) tab.focus();
  };
  select(tabs[0]);
  const list = box.querySelector('[role="tablist"]');
  list.addEventListener("click", event => { const tab = event.target.closest('[role="tab"]'); if (tab) select(tab); });
  list.addEventListener("keydown", event => {
    const at = tabs.indexOf(document.activeElement);
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined || at < 0) return;
    event.preventDefault();
    select(tabs[(next + tabs.length) % tabs.length], true);
  });
});

// --- The page's Toaster -------------------------------------------------------------------------------------------
// offset clears the floating nav (12px down, 56px tall). The props editor and the demos below change these settings.
const BASE = { position: "top-right", duration: 6000, fill: "#1b1b1b", iconStyle: "classic", icon: "status", expand: "always", offset: 84, volume: 1, sound: true, haptics: false };
const settings = { ...BASE };
const toasterProps = () => ({
  position: settings.position, duration: settings.duration, fill: settings.fill, iconStyle: settings.iconStyle, icon: settings.icon,
  expand: settings.expand, offset: { top: settings.offset }, volume: settings.volume, sound: settings.sound, haptics: settings.haptics,
});
mountToaster("docs", null, toasterProps());
const apply = () => syncHost("docs", toasterProps());

// --- Demos ----------------------------------------------------------------------------------------------------------
let a11yId;
const runs = {
  success: () => tastie.success({ title: "Changes saved", message: "Version 12 of Q4 Launch is now visible to everyone." }),
  error: () => tastie.error({ title: "Payment declined", message: "Your bank declined the $48.00 charge." }),
  warning: () => tastie.warning({ title: "Storage almost full", message: "You've used 9.6 of 10 GB." }),
  info: () => tastie.info({ title: "3 new comments", message: "Maya left feedback on hero-v4.fig." }),
  action: () => tastie.info({
    title: "File moved to Trash", message: "press-kit.zip stays in Trash for 30 days.", cue: "delete", duration: null,
    action: { label: "Undo", onClick: () => tastie.success({ title: "File restored", cue: "restored" }) },
  }),
  promise: () => tastie.promise(wait(1800).then(() => ({ url: "acme.site" })), {
    loading: "Publishing site",
    success: site => ({ title: "Site is live", message: `Deployed to ${site.url}.` }),
    error: "Publish failed",
  }),
  corner: () => tastie.info({ title: "Copied", message: "Just this toast sits at bottom-left.", position: "bottom-left" }),
  update: () => {
    const id = tastie.info({ title: "1 new message", duration: null });
    let count = 1;
    const timer = setInterval(() => {
      count++;
      const live = tastie.update(id, { title: `${count} new messages`, message: "Maya, Sam and Priya are typing.", ...(count === 3 && { duration: 4000 }) });
      if (!live || count === 3) clearInterval(timer);
    }, 1000);
  },
  bell: button => {
    settings.icon = settings.icon === "bell" ? "status" : "bell";
    button.setAttribute("aria-pressed", settings.icon === "bell");
    showIcons();
    apply();
    syncEditor();
    if (settings.icon === "bell") tastie.info({ title: "New message", message: "Maya: the hero copy looks great." });
    else tastie.success("Back to status icons");
  },
  a11ySave: () => { a11yId = tastie.success({ title: "Changes saved", message: "Version 12 is live." }); },
  a11yUpdate: () => {
    if (a11yId === undefined || !tastie.update(a11yId, { title: "Changes published" })) a11yId = tastie.info({ title: "Nothing to update", message: "Fire a toast first, then update it." });
  },
  a11yUpload: async () => {
    const id = tastie.loading("Uploading report.pdf");
    for (const at of [20, 40, 60, 80, 100]) { await wait(400); if (!tastie.progress(id, at)) return; }
    tastie.settle(id, "success", { title: "Upload complete", message: "report.pdf is in Files." });
  },
  a11yUndo: () => tastie.info({
    title: "File moved to Trash", message: "Press Tab to reach Undo, or Escape to dismiss.", cue: "delete", duration: null,
    action: { label: "Undo", onClick: () => tastie.success({ title: "File restored", cue: "restored" }) },
  }),
};

// Icon styles: one button per style, each drawn with the package's own icon.
const iconRoot = createRoot(document.getElementById("icon-styles"));
function showIcons() {
  iconRoot.render(ICON_STYLES.map(style => createElement("button", {
    key: style, type: "button", className: "demo icon-demo" + (settings.iconStyle === style ? " is-active" : ""), "aria-pressed": settings.iconStyle === style,
    "data-icon-style": style,
  }, createElement("span", { className: "tastie-signal", "data-icon": style, "aria-hidden": true, style: { "--signal": "#268157", "--toast-fill": "#ffffff", "--toast-ink": "#000" } },
    statusIcon(settings.icon === "bell" ? "bell" : "success", style)), ICON_NAMES[style])));
  const props = [settings.iconStyle !== "classic" && `iconStyle="${settings.iconStyle}"`, settings.icon === "bell" && 'icon="bell"'].filter(Boolean);
  setCode(document.getElementById("icon-code"), `<Toaster${props.map(p => " " + p).join("")} />`);
}
function setCode(code, text) { code.textContent = text; paint(code); }
showIcons();

function place(position) {
  settings.position = position;
  document.querySelectorAll("[data-place]").forEach(b => { b.classList.toggle("is-active", b.dataset.place === position); b.setAttribute("aria-pressed", b.dataset.place === position); });
  setCode(document.getElementById("position-code"), `<Toaster position="${position}" />\n\n// Just this toast, wherever the Toaster puts the rest:\ntastie.info({ title: "Copied", position: "bottom-left" });`);
  apply();
  syncEditor();
}

// Only buttons inside a demo stage count, so a click on a toast never runs a demo.
document.addEventListener("click", event => {
  const stage = event.target.closest(".demo-stage");
  if (!stage) return;
  const run = event.target.closest("[data-run]");
  if (run) return void runs[run.dataset.run](run);
  const style = event.target.closest("[data-icon-style]");
  if (style) {
    settings.iconStyle = style.dataset.iconStyle;
    showIcons();
    apply();
    syncEditor();
    tastie.success({ title: ICON_NAMES[settings.iconStyle] + " icons", message: `iconStyle="${settings.iconStyle}"` });
    return;
  }
  const spot = event.target.closest("[data-place]");
  if (spot) {
    place(spot.dataset.place);
    tastie.info({ title: "Toast at " + settings.position.replace("-", " "), message: `Set position="${settings.position}" on the Toaster to put every toast here.` });
  }
});

// --- Live props editor ----------------------------------------------------------------------------------------------
const editor = document.getElementById("props-editor");
const fields = [...editor.querySelectorAll("[data-prop]")];
const styleSelect = document.getElementById("prop-icon-style");
styleSelect.innerHTML = ICON_STYLES.map(s => `<option value="${s}">${s}${s === "classic" ? " (default)" : ""}</option>`).join("");
const read = field => field.type === "checkbox" ? field.checked
  : field.type === "range" ? Number(field.value)
  : field.dataset.prop === "duration" ? (field.value === "null" ? null : Number(field.value))
  : field.dataset.prop === "offset" ? Number(field.value) : field.value;
function syncEditor() {
  for (const field of fields) {
    const value = settings[field.dataset.prop];
    if (field.type === "checkbox") field.checked = value;
    else field.value = String(value);
    if (field.type === "range") field.style.setProperty("--v", value);
  }
  document.getElementById("prop-volume-out").textContent = settings.volume;
  // Only the props that differ from Toaster's defaults; offset is always shown, since this page needs it.
  const props = [];
  if (settings.position !== "top-right") props.push(`position="${settings.position}"`);
  if (settings.duration !== 6000) props.push(`duration={${settings.duration}}`);
  if (settings.fill !== "#1b1b1b") props.push(`fill="${settings.fill}"`);
  if (settings.iconStyle !== "classic") props.push(`iconStyle="${settings.iconStyle}"`);
  if (settings.icon !== "status") props.push(`icon="${settings.icon}"`);
  if (settings.expand !== "always") props.push(`expand="${settings.expand}"`);
  if (settings.offset !== 26) props.push(`offset={{ top: ${settings.offset} }}`);
  if (!settings.sound) props.push("sound={false}");
  else if (settings.volume !== 1) props.push(`volume={${settings.volume}}`);
  if (settings.haptics) props.push("haptics");
  const inline = `<Toaster${props.map(p => " " + p).join("")} />`;
  setCode(document.getElementById("props-code"), inline.length <= 64 ? inline : `<Toaster\n${props.map(p => "  " + p).join("\n")}\n/>`);
}
const sample = () => tastie.success({ title: "Changes saved", message: "Version 12 is now visible to everyone." });
editor.addEventListener("input", event => {
  const field = event.target.closest("[data-prop]");
  if (!field) return;
  settings[field.dataset.prop] = read(field);
  if (field.dataset.prop === "iconStyle" || field.dataset.prop === "icon") { showIcons(); document.getElementById("bell-toggle").setAttribute("aria-pressed", settings.icon === "bell"); }
  if (field.dataset.prop === "position") return void place(settings.position);
  apply();
  syncEditor();
});
// Discrete changes show the result straight away; the volume slider waits until it's let go.
editor.addEventListener("change", event => { if (event.target.closest("[data-prop]")) sample(); });
document.getElementById("props-fire").addEventListener("click", sample);
document.getElementById("props-reset").addEventListener("click", () => {
  Object.assign(settings, BASE);
  document.getElementById("bell-toggle").setAttribute("aria-pressed", false);
  showIcons();
  place(BASE.position);
  announce("Props reset");
});
syncEditor();

// --- What a screen reader hears -------------------------------------------------------------------------------------
// The package's role="status" region holds exactly the text a screen reader announces; this lists each change to it.
const log = document.getElementById("live-log");
let lastHeard = "";
new MutationObserver(() => {
  const text = document.querySelector(".tastie-status")?.textContent.trim();
  if (!text || text === lastHeard) return;
  lastHeard = text;
  if (!document.getElementById("accessibility").classList.contains("is-open")) return;
  log.querySelector(".live-empty")?.remove();
  const item = document.createElement("li");
  item.textContent = text;
  log.prepend(item);
  while (log.children.length > 4) log.lastElementChild.remove();
}).observe(document.body, { subtree: true, childList: true, characterData: true });

// --- Version picker -------------------------------------------------------------------------------------------------
document.getElementById("docs-version").addEventListener("change", event => {
  if (event.target.value !== "/docs/") location.assign(event.target.value);
});

// --- Copy page as Markdown ------------------------------------------------------------------------------------------
const abs = href => new URL(href, location.href).href;
function inline(node) {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent.replace(/\s+/g, " ");
  if (node.nodeType !== Node.ELEMENT_NODE || node.matches(".sr-only, button")) return "";
  const inner = [...node.childNodes].map(inline).join("");
  if (node.matches("code")) return "`" + node.textContent + "`";
  if (node.matches("a")) return `[${inner.trim()}](${abs(node.getAttribute("href"))})`;
  if (node.matches("strong, b")) return `**${inner.trim()}**`;
  if (node.matches("em, i")) return inner.trim() ? `_${inner.trim()}_` : "";
  if (node.matches(".since")) return `(${inner.trim()})`;
  return inner;
}
const lang = text => /^(npm|pnpm|yarn|bun) /.test(text) ? "sh" : /<\/?[A-Z>]|=>\s*</.test(text) ? "jsx" : "js";
const fence = code => "```" + lang(code.textContent) + "\n" + code.textContent.trimEnd() + "\n```";
function block(node) {
  if (node.matches(".kicker, .docs-tools, .demo-stage, .props-grid, .props-foot, .muted-note, [data-muted-note]")) return [];
  if (node.matches("h1")) return ["# " + inline(node).trim()];
  if (node.matches("h2")) return ["## " + inline(node).trim()];
  if (node.matches("h3")) return ["### " + inline(node).trim()];
  if (node.matches(".callout")) return ["> " + inline(node).trim()];
  if (node.matches("p")) return [inline(node).trim()].filter(Boolean);
  if (node.matches("ul, ol")) return [[...node.children].map((li, i) => (node.matches("ol") ? `${i + 1}. ` : "- ") + inline(li).trim()).join("\n")];
  if (node.matches(".pm")) return ["```sh\n" + node.querySelector("[data-copy]").dataset.copy + "\n```"];
  if (node.matches(".proposal-code")) return ["_Proposal, not in 0.4.0. This code doesn't run._\n\n" + fence(node.querySelector("code"))];
  if (node.matches(".code")) return [fence(node.querySelector("code"))];
  if (node.matches(".docs-table")) {
    const rows = [...node.querySelectorAll("tr")].map(tr => "| " + [...tr.children].map(c => inline(c).trim().replace(/\|/g, "\\|")).join(" | ") + " |");
    rows.splice(1, 0, "| " + [...node.querySelector("tr").children].map(() => "---").join(" | ") + " |");
    const caption = node.querySelector("caption");
    return [rows.join("\n"), ...(caption ? [inline(caption).trim()] : [])];
  }
  if (node.matches("details")) return ["### " + inline(node.querySelector("summary")).trim(), ...[...node.querySelector(":scope > div").children].flatMap(block)];
  return [...node.children].flatMap(block);
}
document.getElementById("copy-md").addEventListener("click", event => {
  const page = pages.find(p => p.classList.contains("is-open"));
  const text = block(page).join("\n\n") + `\n\nSource: ${abs("#" + page.id)}\n`;
  void copyText(text, event.currentTarget);
});
