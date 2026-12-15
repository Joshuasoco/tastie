// The shell every page shares: preferences, the Display menu, the phone menu, search, copy buttons, code highlighting,
// number-key cues, and on the home page the sideways rail with its section keys. Pages import { prefs, storage } from here.
import { createToastAudio, toastCues } from "/tastie/audio.js";

// --- Storage that never throws: private modes and blocked storage fall back to memory for this tab ------------------

const memory = new Map();
let storageWorks = true;
export const storage = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? (memory.has(key) ? memory.get(key) : fallback) : JSON.parse(raw);
    } catch {
      return memory.has(key) ? memory.get(key) : fallback;
    }
  },
  set(key, value) {
    memory.set(key, value);
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      if (storageWorks) {
        storageWorks = false;
        document.querySelector("[data-storage-note]")?.removeAttribute("hidden");
      }
    }
  },
  get works() { return storageWorks; },
};

// --- Preferences: appearance, wallpaper, glass tint, sound, number-key cues ------------------------------------------

export const wallpapers = [
  { id: "aurora", name: "Aurora" }, { id: "apricot", name: "Apricot" }, { id: "sorbet", name: "Sorbet" },
  { id: "ripples", name: "Ripples" }, { id: "paper", name: "Paper" }, { id: "folds", name: "Folds" },
];
const defaults = { appearance: "system", wallpaper: "aurora", glass: .5, sound: true, keyCues: true };
// Stored values are read back as untrusted: anything unexpected falls back to the default.
function clean(raw) {
  const p = raw && typeof raw === "object" ? raw : {};
  return {
    appearance: ["light", "dark", "system"].includes(p.appearance) ? p.appearance : defaults.appearance,
    wallpaper: wallpapers.some(w => w.id === p.wallpaper) ? p.wallpaper : defaults.wallpaper,
    glass: Number.isFinite(p.glass) ? Math.min(1, Math.max(0, p.glass)) : defaults.glass,
    sound: typeof p.sound === "boolean" ? p.sound : defaults.sound,
    keyCues: typeof p.keyCues === "boolean" ? p.keyCues : defaults.keyCues,
  };
}
let state = clean(storage.get("tastie:prefs"));
const listeners = new Set();
const darkQuery = matchMedia("(prefers-color-scheme: dark)");
export const prefs = {
  get: () => state,
  set(patch) {
    state = clean({ ...state, ...patch });
    storage.set("tastie:prefs", state);
    apply();
    listeners.forEach(listener => listener(state));
  },
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
function apply() {
  const root = document.documentElement;
  const dark = state.appearance === "dark" || (state.appearance === "system" && darkQuery.matches);
  root.dataset.theme = dark ? "dark" : "light";
  root.dataset.wallpaper = state.wallpaper;
  root.style.setProperty("--glass", state.glass);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#131110" : "#f6efe9");
}
darkQuery.addEventListener("change", () => { if (state.appearance === "system") { apply(); listeners.forEach(l => l(state)); } });
apply();

const announcer = document.getElementById("announce");
export function announce(text) {
  if (!announcer) return;
  announcer.textContent = "";
  requestAnimationFrame(() => { announcer.textContent = text; });
}

// --- Shared helpers ---------------------------------------------------------------------------------------------

export const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const editable = target => target instanceof Element && Boolean(target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'));
// An overlay that owns the keyboard: a modal dialog, an open popover or sheet, an icon sheet or a share sheet.
const overlayOpen = () => Boolean(document.querySelector("dialog[open], .popover:not([hidden]), .icon-popover, [data-overlay]"));

// Arrow keys move through a radio group; Home and End jump to the ends. Used by the static groups in the shell.
export function radioKeys(event, radios, choose) {
  const at = radios.indexOf(document.activeElement);
  if (at < 0) return;
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  let next = step === undefined ? { Home: 0, End: radios.length - 1 }[event.key] : at + step;
  if (next === undefined) return;
  event.preventDefault();
  next = (next + radios.length) % radios.length;
  choose(radios[next]);
  radios[next].focus();
}

// Just enough highlighting: comments, strings, keywords, numbers, calls and JSX tags.
const tokens = /(\/\/.*|\/\*[\s\S]*?\*\/)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|\b(import|from|export|default|function|const|let|var|return|if|else|await|async|new|null|true|false|undefined|type|interface|as|try|catch|throw|typeof|void)\b|\b(\d+(?:\.\d+)?)\b|(\w+)(?=\()|(<\/?[A-Za-z][\w.]*)/g;
export function tokenize(code) {
  const parts = [];
  let last = 0;
  for (const match of code.matchAll(tokens)) {
    if (match.index > last) parts.push([code.slice(last, match.index), ""]);
    const kind = match[1] ? "c" : match[2] ? "s" : match[3] ? "k" : match[4] ? "n" : match[5] ? "f" : "t";
    parts.push([match[0], kind]);
    last = match.index + match[0].length;
  }
  if (last < code.length) parts.push([code.slice(last), ""]);
  return parts;
}
const escape = text => text.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
export function paint(code) {
  code.innerHTML = tokenize(code.textContent).map(([text, kind]) => kind ? `<span class="${kind}">${escape(text)}</span>` : escape(text)).join("");
}
export const copyIcon = '<span class="copy-icon" aria-hidden="true"><i class="ic-copy"></i><i class="ic-check"></i></span>';

// Static code blocks: highlighted, reachable by keyboard when they scroll, with a copy button. React blocks opt out.
export function enhanceCode(scope = document) {
  for (const code of scope.querySelectorAll(".code:not([data-live]) pre > code:not([data-painted])")) {
    code.dataset.painted = "";
    paint(code);
    const pre = code.parentElement;
    pre.tabIndex = 0;
    if (!pre.hasAttribute("aria-label")) pre.setAttribute("aria-label", "Code");
    const block = code.closest(".code");
    if (block.querySelector(":scope > .code-copy, .code-bar .code-copy") || block.hasAttribute("data-nocopy")) continue;
    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "code-copy";
    copy.setAttribute("aria-label", "Copy code");
    copy.innerHTML = copyIcon;
    block.append(copy);
  }
}

// --- Copy buttons, anywhere -------------------------------------------------------------------------------------

export async function copyText(text, button) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    announce("Copy blocked. Select the text instead.");
    return false;
  }
  if (button) {
    button.classList.add("is-copied");
    clearTimeout(button.copyTimer); // A second click restarts the timer instead of cutting the check short.
    button.copyTimer = setTimeout(() => button.classList.remove("is-copied"), 1400);
  }
  announce("Copied to clipboard");
  return true;
}
document.addEventListener("click", event => {
  const button = event.target.closest("[data-copy], .code-copy");
  if (!button || button.hasAttribute("data-copy-handled")) return;
  const target = button.dataset.copyTarget && document.querySelector(button.dataset.copyTarget);
  const text = button.dataset.copy ?? (target ?? button.closest(".code")?.querySelector("pre code, code"))?.textContent;
  if (text) void copyText(text, button);
});

// --- Sound: number keys 1 to 8 play the cues ------------------------------------------------------------------------

export const cueOrder = ["success", "error", "warning", "message", "loading", "delete", "restored", "retry"];
let cueAudio;
export function playCue(name, volume = .7) {
  if (!state.sound) return false;
  cueAudio ??= createToastAudio(toastCues);
  void cueAudio.play(name, volume);
  return true;
}
let hud, hudTimer;
function showHud(name, index) {
  if (!hud) {
    hud = document.createElement("div");
    hud.className = "cue-hud glass";
    hud.setAttribute("aria-hidden", "true");
    document.body.append(hud);
  }
  hud.innerHTML = `<kbd>${index + 1}</kbd>${name[0].toUpperCase() + name.slice(1)}`;
  hud.classList.remove("is-out");
  hud.classList.add("is-in");
  clearTimeout(hudTimer);
  hudTimer = setTimeout(() => hud.classList.replace("is-in", "is-out"), 900);
}
document.addEventListener("keydown", event => {
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || !/^Digit[1-8]$/.test(event.code)) return;
  if (!state.keyCues || !state.sound || editable(event.target) || overlayOpen()) return;
  const index = Number(event.code.slice(5)) - 1;
  const name = cueOrder[index];
  playCue(name);
  // The home page's sound strip lights its own key; elsewhere a small HUD names the cue.
  const lit = document.dispatchEvent(new CustomEvent("tastie:cue", { detail: { name, index }, cancelable: true }));
  if (lit) showHud(name, index);
});

// --- Nav: current page, Display menu, phone menu, search ----------------------------------------------------------

const here = location.pathname.replace(/index\.html$/, "");
for (const link of document.querySelectorAll(".nav-links a, .version, .footer a")) {
  const path = new URL(link.href, location.href).pathname;
  if (path !== "/" && !link.hash && here.startsWith(path)) link.setAttribute("aria-current", "page");
}

const icons = {
  sun: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3.4"/><path d="M10 2.5v1.6M10 15.9v1.6M2.5 10h1.6M15.9 10h1.6M4.7 4.7l1.1 1.1M14.2 14.2l1.1 1.1M4.7 15.3l1.1-1.1M14.2 5.8l1.1-1.1"/></svg>',
  moon: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16 12.4A6.5 6.5 0 0 1 7.6 4a6.5 6.5 0 1 0 8.4 8.4z"/></svg>',
  auto: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="M10 3.5v13a6.5 6.5 0 0 0 0-13z" fill="currentColor" stroke="none"/></svg>',
};

function popover(trigger, panel, onOpen) {
  let lastFocus;
  const open = () => {
    lastFocus = document.activeElement;
    panel.hidden = false;
    panel.classList.remove("is-closing");
    panel.classList.add("is-opening");
    trigger.setAttribute("aria-expanded", "true");
    onOpen?.();
    setTimeout(() => document.addEventListener("pointerdown", outside), 0);
  };
  const close = (restore = true) => {
    if (panel.hidden) return;
    trigger.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", outside);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    panel.classList.replace("is-opening", "is-closing");
    setTimeout(() => { if (trigger.getAttribute("aria-expanded") === "false") panel.hidden = true; }, reduce ? 0 : 150);
    if (restore) (lastFocus && document.contains(lastFocus) ? lastFocus : trigger).focus({ preventScroll: true });
  };
  const outside = event => { if (!panel.contains(event.target) && !trigger.contains(event.target)) close(false); };
  trigger.addEventListener("click", () => (panel.hidden ? open() : close()));
  panel.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    close();
  });
  return { open, close };
}

const displayButton = document.querySelector("[data-display]");
if (displayButton) {
  const panel = document.createElement("div");
  panel.className = "popover";
  panel.id = "display";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-labelledby", "display-title");
  panel.innerHTML = `
    <h2 id="display-title">Display and sound</h2>
    <div class="pref">
      <span class="label" id="appearance-label">Appearance</span>
      <div class="segmented" role="radiogroup" aria-labelledby="appearance-label" data-group="appearance">
        <button type="button" role="radio" data-value="light">${icons.sun}Light</button>
        <button type="button" role="radio" data-value="dark">${icons.moon}Dark</button>
        <button type="button" role="radio" data-value="system">${icons.auto}Auto</button>
      </div>
    </div>
    <div class="pref">
      <span class="label" id="wallpaper-label">Wallpaper</span>
      <div class="walls" role="radiogroup" aria-labelledby="wallpaper-label" data-group="wallpaper">
        ${wallpapers.map(w => `<button type="button" role="radio" class="wall" data-w="${w.id}" data-value="${w.id}" aria-label="${w.name}" title="${w.name}"></button>`).join("")}
      </div>
    </div>
    <div class="pref pref-glass">
      <label class="label" for="glass-tint">Glass <output data-glass-out></output></label>
      <div class="range-row"><input id="glass-tint" type="range" min="0" max="1" step="0.05"></div>
    </div>
    <div class="pref">
      <label class="pref-row"><span>Sound<small>Every toast and cue on this site</small></span><input type="checkbox" role="switch" data-pref="sound"></label>
      <label class="pref-row"><span>Number keys play cues<small>Press 1 to 8 when you're not typing</small></span><input type="checkbox" role="switch" data-pref="keyCues"></label>
    </div>
    <p class="pref-note" data-storage-note ${storageWorks ? "hidden" : ""}>This browser blocked storage, so these choices last until you close the tab.</p>`;
  document.body.append(panel);
  const groups = [...panel.querySelectorAll("[data-group]")];
  const glass = panel.querySelector("#glass-tint");
  const sync = () => {
    for (const group of groups) {
      for (const radio of group.querySelectorAll('[role="radio"]')) {
        const on = state[group.dataset.group] === radio.dataset.value;
        radio.setAttribute("aria-checked", on);
        radio.tabIndex = on ? 0 : -1;
      }
    }
    glass.value = state.glass;
    glass.style.setProperty("--v", state.glass);
    panel.querySelector("[data-glass-out]").textContent = state.glass < .2 ? "Clear" : state.glass > .8 ? "Tinted" : `${Math.round(state.glass * 100)}%`;
    for (const toggle of panel.querySelectorAll("[data-pref]")) toggle.checked = state[toggle.dataset.pref];
    panel.querySelector('[data-pref="keyCues"]').disabled = !state.sound;
  };
  for (const group of groups) {
    const radios = [...group.querySelectorAll('[role="radio"]')];
    const choose = radio => prefs.set({ [group.dataset.group]: radio.dataset.value });
    group.addEventListener("click", event => { const radio = event.target.closest('[role="radio"]'); if (radio) choose(radio); });
    group.addEventListener("keydown", event => radioKeys(event, radios, choose));
  }
  glass.addEventListener("input", () => prefs.set({ glass: Number(glass.value) }));
  for (const toggle of panel.querySelectorAll("[data-pref]")) toggle.addEventListener("change", () => prefs.set({ [toggle.dataset.pref]: toggle.checked }));
  prefs.subscribe(sync);
  sync();
  popover(displayButton, panel, () => panel.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true }));
}

const menuButton = document.querySelector("[data-menu]");
if (menuButton) {
  const sheet = document.createElement("div");
  sheet.className = "popover sheet";
  sheet.id = "menu";
  sheet.hidden = true;
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-label", "Menu");
  const links = [...document.querySelectorAll(".nav-links a")].map(a => a.cloneNode(true));
  const changelog = document.querySelector(".version")?.cloneNode(true);
  if (changelog) { changelog.className = ""; changelog.textContent = "Changelog"; links.push(changelog); }
  const nav = document.createElement("nav");
  nav.setAttribute("aria-label", "Site");
  nav.append(...links);
  sheet.append(nav);
  document.body.append(sheet);
  const control = popover(menuButton, sheet, () => sheet.querySelector("a")?.focus({ preventScroll: true }));
  sheet.addEventListener("click", event => { if (event.target.closest("a")) control.close(false); });
  matchMedia("(min-width: 861px)").addEventListener("change", event => { if (event.matches) control.close(false); });
}

// Search: one index of every page and topic, filtered as you type. Cmd or Ctrl K, or /, opens it.
export const searchIndex = [
  ["Playground", "Home", "/#try", "build editor preview share favorites history presets"],
  ["Sound cues", "Home", "/#sounds", "audio cue keys 1-8 synth"],
  ["Install", "Home", "/#install", "npm pnpm yarn bun add"],
  ["Release candidate", "Docs", "/docs/#candidate", "0.4.1-rc.0 next preview tarball download local not on npm"],
  ["Gallery", "Gallery", "/gallery/", "recipes saved copied payment upload offline storage undo invoice deploy message export"],
  ["Changes saved", "Gallery", "/gallery/#saved", "success save confirm"],
  ["Link copied", "Gallery", "/gallery/#copied", "clipboard bottom short"],
  ["Payment declined", "Gallery", "/gallery/#declined", "card error"],
  ["Offline retry", "Gallery", "/gallery/#offline", "network retry action"],
  ["Storage warning", "Gallery", "/gallery/#storage", "quota warning"],
  ["Undo delete", "Gallery", "/gallery/#trash", "trash restore undo"],
  ["Draft replaced", "Gallery", "/gallery/#draft", "conflict restore"],
  ["Invoice sent", "Gallery", "/gallery/#invoice", "view action"],
  ["Upload with progress", "Gallery", "/gallery/#upload", "file progress settle"],
  ["Deploy promise", "Gallery", "/gallery/#deploy", "publish build promise"],
  ["New message", "Gallery", "/gallery/#message", "bell chat notification"],
  ["Export ready", "Gallery", "/gallery/#export", "download open"],
  ["Examples", "Examples", "/examples/", "mini apps frameworks showcase"],
  ["Shop with undo", "Examples", "/examples/#shop", "cart bag remove undo checkout"],
  ["Settings form", "Examples", "/examples/#settings", "save validation error"],
  ["Files", "Examples", "/examples/#files", "delete trash upload"],
  ["Messages that count", "Examples", "/examples/#messages", "chat update unread"],
  ["Sign in", "Examples", "/examples/#signin", "login password"],
  ["Deploy steps", "Examples", "/examples/#deploy", "build pipeline update progress"],
  ["Vite and React", "Examples", "/examples/#fw-vite", "setup main.jsx"],
  ["Next.js App Router", "Examples", "/examples/#fw-next", "use client layout ssr"],
  ["TypeScript", "Examples", "/examples/#fw-ts", "types tsx TastieOptions ToasterProps"],
  ["Tailwind CSS", "Examples", "/examples/#fw-tailwind", "classes styling"],
  ["React Hook Form", "Examples", "/examples/#fw-rhf", "form submit validation"],
  ["TanStack Query", "Examples", "/examples/#fw-query", "mutation mutateAsync react query"],
  ["Axios", "Examples", "/examples/#fw-axios", "interceptor onUploadProgress"],
  ["Fetch", "Examples", "/examples/#fw-fetch", "request promise response.ok"],
  ["Showcase", "Examples", "/examples/#showcase-title", "adopters users"],
  ["Studio", "Studio", "/studio/", "timeline sound motion theme stress mobile library"],
  ["Timeline", "Studio", "/studio/#timeline", "steps update progress settle sequence"],
  ["Theme and brand palette", "Studio", "/studio/#theme", "fill palette brand color contrast"],
  ["Sound studio", "Studio", "/studio/#sound", "pitch wave notes web audio export"],
  ["Motion", "Studio", "/studio/#motion", "spring stiffness damping easing linear"],
  ["Before and after", "Studio", "/studio/#compare", "a/b compare diff"],
  ["Phone preview and QR", "Studio", "/studio/#mobile", "safe area notch phone qr swipe haptics"],
  ["Stress test", "Studio", "/studio/#stress", "burst repeats replacement performance"],
  ["Library", "Studio", "/studio/#library", "favorites history import export json"],
  ["Kickstart", "Docs", "/docs/#kickstart", "start quick setup"],
  ["Install and size", "Docs", "/docs/#install", "npm pnpm yarn bun gzip size bytes"],
  ["tastie methods", "Docs", "/docs/#tastie", "success error warning info loading dismiss api"],
  ["Toaster props", "Docs", "/docs/#toaster", "position duration fill sound volume expand haptics offset props api"],
  ["Promises", "Docs", "/docs/#promises", "async await loading"],
  ["Upload progress", "Docs", "/docs/#progress", "progress settle xhr"],
  ["Updates", "Docs", "/docs/#updates", "update in place patch"],
  ["Actions and cues", "Docs", "/docs/#actions", "undo button sound cue"],
  ["Icons", "Docs", "/docs/#icons", "iconStyle bell glassy duo"],
  ["Offset and safe areas", "Docs", "/docs/#offset", "header tab bar notch"],
  ["Behavior", "Docs", "/docs/#behavior", "pause repeat dismiss focus"],
  ["Accessibility", "Docs", "/docs/#accessibility", "screen reader focus reduced motion contrast keyboard"],
  ["FAQ", "Docs", "/docs/#faq", "next.js ssr audio iphone haptics"],
  ["Troubleshooting", "Docs", "/docs/#troubleshooting", "not showing no sound placement install error"],
  ["Browser support", "Docs", "/docs/#support", "safari firefox chrome vibration web audio"],
  ["Comparison", "Docs", "/docs/#compare", "sonner react-hot-toast react-toastify size"],
  ["Migrate from Sonner", "Docs", "/docs/#from-sonner", "migration"],
  ["Migrate from React Hot Toast", "Docs", "/docs/#from-hot-toast", "migration"],
  ["Migrate from React Toastify", "Docs", "/docs/#from-toastify", "migration"],
  ["Proposals", "Docs", "/docs/#proposals", "roadmap stacking headless rtl callbacks custom icon jsx"],
  ["Changelog", "Changelog", "/changelog/", "releases versions what's new 0.4.1-rc.0 candidate 0.4.0 0.3.1"],
];
let searchDialog;
function openSearch() {
  if (!searchDialog) {
    searchDialog = document.createElement("dialog");
    searchDialog.className = "search";
    searchDialog.setAttribute("aria-label", "Search");
    searchDialog.innerHTML = `
      <div class="search-field">
        <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="m13 13 4 4"/></svg>
        <input type="search" placeholder="Search docs, recipes and tools" aria-label="Search" role="combobox" aria-expanded="true" aria-controls="search-results" aria-autocomplete="list" autocomplete="off" spellcheck="false">
        <kbd>esc</kbd>
      </div>
      <ul class="search-results" id="search-results" role="listbox" aria-label="Results"></ul>
      <div class="search-foot" aria-hidden="true"><span><kbd>↑</kbd> <kbd>↓</kbd> to move</span><span><kbd>↵</kbd> to open</span></div>`;
    document.body.append(searchDialog);
    const input = searchDialog.querySelector("input");
    const list = searchDialog.querySelector("ul");
    let results = [], at = 0;
    const render = () => {
      const terms = input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
      results = searchIndex
        .map(([title, area, url, words]) => {
          const hay = `${title} ${area} ${words}`.toLowerCase();
          const score = terms.reduce((sum, term) => sum < 0 || !hay.includes(term) ? -1 : sum + (title.toLowerCase().includes(term) ? 3 : 1), 0);
          return { title, area, url, words, score };
        })
        .filter(r => r.score >= 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, terms.length ? 12 : 9);
      at = 0;
      list.innerHTML = results.length
        ? results.map((r, i) => `<li role="presentation"><a role="option" id="sr-${i}" href="${r.url}" aria-selected="${i === at}"><strong>${escape(r.title)}</strong><span>${escape(r.words.split(" ").slice(0, 6).join(", "))}</span><em>${r.area}</em></a></li>`).join("")
        : `<li class="search-empty">Nothing matches “${escape(input.value)}”. Try “update”, “offset” or “sound”.</li>`;
      input.setAttribute("aria-activedescendant", results.length ? "sr-0" : "");
    };
    const move = step => {
      if (!results.length) return;
      list.querySelector(`#sr-${at}`).setAttribute("aria-selected", "false");
      at = (at + step + results.length) % results.length;
      const option = list.querySelector(`#sr-${at}`);
      option.setAttribute("aria-selected", "true");
      option.scrollIntoView({ block: "nearest" });
      input.setAttribute("aria-activedescendant", option.id);
    };
    input.addEventListener("input", render);
    input.addEventListener("keydown", event => {
      if (event.key === "ArrowDown") { event.preventDefault(); move(1); }
      if (event.key === "ArrowUp") { event.preventDefault(); move(-1); }
      if (event.key === "Enter" && results[at]) { event.preventDefault(); go(results[at].url); }
    });
    list.addEventListener("click", event => { const link = event.target.closest("a"); if (link) { event.preventDefault(); go(link.getAttribute("href")); } });
    searchDialog.addEventListener("click", event => { if (event.target === searchDialog) searchDialog.close(); });
    const go = url => {
      searchDialog.close();
      const target = new URL(url, location.href);
      if (target.pathname === location.pathname) {
        location.hash = target.hash;
        if (!target.hash) scrollTo(0, 0);
      } else location.href = url;
    };
    render();
  }
  const opener = document.activeElement;
  searchDialog.addEventListener("close", () => { if (opener && document.contains(opener)) opener.focus({ preventScroll: true }); }, { once: true });
  searchDialog.querySelector("input").value = "";
  searchDialog.querySelector("input").dispatchEvent(new Event("input"));
  searchDialog.showModal();
}
for (const button of document.querySelectorAll("[data-search]")) {
  button.addEventListener("click", openSearch);
  const kbd = button.querySelector("kbd");
  if (kbd) kbd.textContent = isMac ? "⌘K" : "Ctrl K";
  button.setAttribute("aria-keyshortcuts", isMac ? "Meta+K" : "Control+K");
}
document.addEventListener("keydown", event => {
  const shortcut = event.key.toLowerCase() === "k" && (isMac ? event.metaKey : event.ctrlKey) && !event.altKey && !event.shiftKey;
  const slash = event.key === "/" && !editable(event.target) && !overlayOpen();
  if (!shortcut && !slash) return;
  if (searchDialog?.open) return;
  event.preventDefault();
  openSearch();
});

// The logo: a small squish on press. On the home page it goes back to the first section instead of reloading.
const brand = document.querySelector(".brand");
brand?.addEventListener("click", event => {
  brand.classList.remove("is-poked");
  void brand.offsetWidth;
  brand.classList.add("is-poked");
  if (location.pathname === "/" && document.querySelector(".rail-wrap")) {
    event.preventDefault();
    goToSection?.(0);
  }
});

// --- Home: sideways pages ----------------------------------------------------------------------------------------
// On wide, tall screens the page scrolls down as usual and that scroll slides the rail sideways. Moving scrollLeft
// (not a transform) keeps the glass blurring what is behind it. Everywhere else the sections stack and scroll.

let goToSection;
const wrap = document.querySelector(".rail-wrap");
if (wrap) {
  const rail = wrap.querySelector(".rail");
  const pages = [...rail.children];
  const sideways = matchMedia("(min-width: 1100px) and (min-height: 760px)"); // Same as the rail query in styles.css.
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const indicator = document.querySelector(".rail-indicator");
  const marks = indicator ? [...indicator.querySelectorAll("a")] : [];
  const playgroundLink = document.querySelector('.nav-links a[href="/#try"]');
  const span = () => wrap.offsetHeight - innerHeight;
  const slide = () => rail.scrollWidth - rail.clientWidth;
  let placed = 0; // The scrollLeft sync() last set, so the rail's own scroll event can tell it apart.
  let current = -1;
  const mark = index => {
    if (index === current) return;
    current = index;
    marks.forEach((link, i) => link.toggleAttribute("aria-current", i === index));
    playgroundLink?.toggleAttribute("aria-current", index === 1);
  };
  function sync() {
    if (sideways.matches) {
      const progress = Math.min(1, Math.max(0, (scrollY - wrap.offsetTop) / span()));
      rail.scrollLeft = progress * slide();
      placed = rail.scrollLeft;
      mark(Math.round(progress * (pages.length - 1)));
      indicator?.classList.toggle("is-hidden", scrollY > wrap.offsetTop + span() + 40);
    } else {
      const probe = innerHeight * .4;
      let index = 0;
      pages.forEach((page, i) => { if (page.getBoundingClientRect().top < probe) index = i; });
      mark(index);
    }
  }
  goToSection = i => {
    const index = Math.max(0, Math.min(pages.length - 1, i));
    const behavior = reduce.matches ? "auto" : "smooth";
    if (sideways.matches) scrollTo({ top: wrap.offsetTop + span() * index / (pages.length - 1), behavior });
    else pages[index].scrollIntoView({ behavior });
    // Keyboard users land on the section, not on the page top.
    const heading = pages[index].querySelector("h1, h2");
    if (heading && document.activeElement !== document.body && !pages[index].contains(document.activeElement)) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  };
  addEventListener("scroll", sync, { passive: true });
  addEventListener("resize", sync);
  sideways.addEventListener("change", () => { rail.scrollLeft = 0; sync(); });
  // Section links go to their page, not to the top of the rail.
  document.addEventListener("click", event => {
    const link = event.target.closest('a[href^="#"], a[href^="/#"]');
    if (!link || link.closest(".search-results")) return;
    const url = new URL(link.href);
    if (url.pathname !== location.pathname || !url.hash) return;
    const page = pages.findIndex(p => p.id === url.hash.slice(1) || p.querySelector(url.hash));
    if (page < 0) return;
    event.preventDefault();
    history.replaceState(null, "", url.hash === "#top" ? location.pathname + location.search : url.hash);
    goToSection(page);
  });
  // Tabbing into a later page scrolls the rail itself; bring the page scroll along so the two never disagree.
  // It lands on a whole page, the one holding focus, so a control half in view never leaves the rail between pages.
  rail.addEventListener("scroll", () => {
    if (!sideways.matches || Math.abs(rail.scrollLeft - placed) < 2) return;
    const focused = pages.findIndex(p => p.contains(document.activeElement));
    const index = focused >= 0 ? focused : Math.round(rail.scrollLeft / rail.clientWidth);
    const top = wrap.offsetTop + span() * index / (pages.length - 1);
    if (Math.abs(top - scrollY) > 2) scrollTo({ top, behavior: "auto" });
    else sync();
  }, { passive: true });
  // Left and right arrows step between sections. Controls that use arrows (fields, sliders, radio groups, tabs,
  // scrolling code) and open overlays keep them.
  document.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.defaultPrevented || overlayOpen()) return;
    const target = event.target;
    if (editable(target) || (target instanceof Element && target.closest('[role="radiogroup"], [role="tablist"], [role="slider"], [role="listbox"], [role="menu"], [role="grid"], pre, .code, .icon-popover'))) return;
    event.preventDefault();
    goToSection(current + (event.key === "ArrowRight" ? 1 : -1));
  });
  if (location.hash) {
    const page = pages.findIndex(p => p.id === location.hash.slice(1));
    if (page > 0 && sideways.matches) requestAnimationFrame(() => scrollTo({ top: wrap.offsetTop + span() * page / (pages.length - 1) }));
  }
  sync();
}

// Reveal lower sections once, as they scroll in.
const reveal = new IntersectionObserver(entries => entries.forEach(entry => {
  if (entry.isIntersecting) { entry.target.classList.add("in-view"); reveal.unobserve(entry.target); }
}), { rootMargin: "0px 0px -60px" });
document.querySelectorAll("[data-reveal]").forEach(el => reveal.observe(el));

// Generic ARIA tabs for static markup: [data-tabs] holds [role=tablist] and its panels.
export function wireTabs(box, onSelect) {
  const tabs = [...box.querySelectorAll(':scope [role="tab"]')].filter(t => t.closest("[data-tabs]") === box);
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute("aria-controls")));
  const select = (tab, focus) => {
    tabs.forEach((t, i) => {
      const on = t === tab;
      t.setAttribute("aria-selected", on);
      t.tabIndex = on ? 0 : -1;
      if (panels[i]) panels[i].hidden = !on;
    });
    if (focus) tab.focus();
    onSelect?.(tab);
  };
  const list = tabs[0]?.closest('[role="tablist"]');
  list?.addEventListener("click", event => { const tab = event.target.closest('[role="tab"]'); if (tab && tabs.includes(tab)) select(tab); });
  list?.addEventListener("keydown", event => {
    const at = tabs.indexOf(document.activeElement);
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined || at < 0) return;
    event.preventDefault();
    select(tabs[(next + tabs.length) % tabs.length], true);
  });
  select(tabs.find(t => t.getAttribute("aria-selected") === "true") ?? tabs[0]);
  return { select: id => { const tab = tabs.find(t => t.dataset.value === id); if (tab) select(tab); } };
}
// Package manager tabs remember the choice and stay in step with each other.
const pmBoxes = [];
let pmSyncing = true; // Quiet while the boxes wire up and restore the saved choice.
document.querySelectorAll("[data-tabs]").forEach(box => {
  if (box.hasAttribute("data-tabs-manual")) return;
  if (!box.hasAttribute("data-pm")) return void wireTabs(box);
  const control = wireTabs(box, tab => {
    if (pmSyncing) return;
    pmSyncing = true;
    storage.set("tastie:pm", tab.dataset.value);
    pmBoxes.forEach(other => other !== control && other.select(tab.dataset.value));
    pmSyncing = false;
  });
  pmBoxes.push(control);
});
pmSyncing = true;
pmBoxes.forEach(control => control.select(storage.get("tastie:pm", "npm")));
pmSyncing = false;

// "Sound is off" notes, and links that open the Display menu.
const mutedNotes = () => document.querySelectorAll("[data-muted-note]").forEach(note => { note.hidden = state.sound; });
prefs.subscribe(mutedNotes);
mutedNotes();
document.addEventListener("click", event => {
  if (!event.target.closest("[data-open-display]")) return;
  event.stopPropagation();
  displayButton?.click();
});

enhanceCode();
