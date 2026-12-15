import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { statusIcon } from "/tastie/icons.js";
import { toastCues } from "/tastie/audio.js";
import {
  html, tastie, wait, claim, syncHost, mountToaster, showing, usePrefs, runUpload, fire, snippet, CodeLines, viteProject, openStackBlitz,
  sanitize, decodeConfig, shareUrl, inkFor, hexColor, TYPES, SINGLE, DRAFTS, SCENARIOS, PRESETS, BACKDROPS, FILLS, ICON_STYLES, ICON_NAMES,
  POSITIONS, CUES, DOTS, SIGNALS, DEFAULTS,
} from "/kit.js";
import { storage, prefs, announce, copyText, cueOrder, playCue } from "/site.js";
import { qrSvg } from "/qr.js";

// --- Hero: a screen the toasts land on, and four keys that fire them ----------------------------------------------

const screen = document.getElementById("hero-screen");
// On the dark screen an ink toast would sink into it, so it lifts to graphite there.
const heroLook = () => ({ position: "top-center", offset: { top: 18, left: 12, right: 12 }, expand: "always", haptics: true, volume: .7, fill: document.documentElement.dataset.theme === "dark" ? "#3a3a3c" : "#1b1b1b" });
let heroProps = heroLook();
mountToaster("hero", screen, heroProps);
prefs.subscribe(() => {
  const next = heroLook();
  if (next.fill === heroProps.fill) return;
  heroProps = next;
  syncHost("hero", heroProps);
});
new MutationObserver(() => screen.classList.toggle("has-toast", showing(screen)))
  .observe(screen, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });

const restored = { title: "File restored", message: "press-kit.zip is back in Assets.", cue: "restored" };
const heroRuns = {
  publish: () => tastie.promise(wait(1800).then(() => ({ url: "acme.site" })), {
    loading: "Publishing site",
    success: site => ({ title: "Site is live", message: `Deployed to ${site.url} in 1.8s.` }),
    error: "Publish failed",
  }),
  upload: () => runUpload({ title: "Uploading photo.png" }),
  delete: () => tastie.info({
    title: "File moved to Trash", message: "press-kit.zip stays in Trash for 30 days.", cue: "delete", duration: null,
    action: { label: "Undo", onClick: () => tastie.success(restored) },
  }),
  // The same toast again counts up, quietly, instead of replaying.
  nudge: () => tastie.info({ title: "Maya nudged you", message: "About the hero copy. Press Nudge again." }),
};
let fired = false; // Set by the first toast anyone asks for, so the welcome never replaces it.
document.addEventListener("click", event => {
  const key = event.target.closest("[data-hero]");
  if (!key) return;
  fired = true;
  claim("hero", screen, heroProps);
  heroRuns[key.dataset.hero]();
});

// --- Playground state: a local draft, favorites and history -------------------------------------------------------

const KEYS = { draft: "tastie:draft", favorites: "tastie:favorites", history: "tastie:history" };
const content = c => ({ title: c.title, message: c.message, cue: c.cue, action: c.action });
const same = (a, b) => JSON.stringify(sanitize(a)) === JSON.stringify(sanitize(b));
const cleanList = list => (Array.isArray(list) ? list : []).slice(0, 30).flatMap(item => item && typeof item === "object"
  ? [{ id: String(item.id ?? Math.random()).slice(0, 24), name: typeof item.name === "string" ? item.name.slice(0, 40) : "", at: Number(item.at) || 0, config: sanitize(item.config) }] : []);

function loadDraft() {
  const saved = storage.get(KEYS.draft, null);
  // A first visit in dark mode previews on a dark page.
  const config = sanitize(saved?.config ?? { backdrop: document.documentElement.dataset.theme === "dark" ? "dark" : "light" });
  const drafts = Object.fromEntries(TYPES.map(t => [t.id, content(sanitize({ ...(saved?.drafts?.[t.id] ?? {}), type: t.id }))]));
  drafts[config.type] = content(config);
  return { config, drafts };
}

// A shared link wins over the local draft once; the draft it replaces goes to history, and the link leaves the URL so
// a reload keeps the visitor's own edits.
const params = new URLSearchParams(location.search);
const sharedText = params.get("t");
const shared = sharedText === null ? undefined : decodeConfig(sharedText);
if (sharedText !== null) history.replaceState(null, "", location.pathname + "#try");
const initial = loadDraft();
if (shared) {
  const list = cleanList(storage.get(KEYS.history, []));
  if (!same(initial.config, DEFAULTS) && !same(initial.config, shared)) storage.set(KEYS.history, [{ id: String(Date.now()), name: "Draft before a shared link", at: Date.now(), config: initial.config }, ...list].slice(0, 20));
  initial.config = shared;
  initial.drafts[shared.type] = content(shared);
}

// --- Small helpers ------------------------------------------------------------------------------------------------

// Arrow keys move through a radio group (columns > 1 adds up and down); Home and End jump to the ends.
function radioKeys(event, values, value, choose, columns = values.length) {
  const at = values.indexOf(value);
  const step = { ArrowRight: 1, ArrowDown: columns === values.length ? 1 : columns, ArrowLeft: -1, ArrowUp: columns === values.length ? -1 : -columns }[event.key];
  let next = step === undefined ? { Home: 0, End: values.length - 1 }[event.key] : at + step;
  if (next === undefined) return;
  event.preventDefault();
  next = (next + values.length) % values.length;
  choose(values[next]);
  const group = event.currentTarget;
  requestAnimationFrame(() => group.querySelectorAll('[role="radio"]')[next]?.focus());
}
const Radio = ({ on, label, onPick, children, className = "", style, title }) => html`
  <button type="button" role="radio" aria-checked=${on} tabindex=${on ? 0 : -1} class=${className} style=${style} title=${title}
    aria-label=${label} onClick=${onPick}>${children}</button>`;
const I = {
  play: html`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5v9l7-4.5z" fill="currentColor" stroke="none"/></svg>`,
  share: html`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 10V2.5M5 5l3-3 3 3M3.5 8v4.5a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V8"/></svg>`,
  star: html`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m8 2 1.8 3.8 4.2.5-3.1 2.9.8 4.1L8 11.3l-3.7 2 .8-4.1L2 6.3l4.2-.5z"/></svg>`,
  shuffle: html`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4.5h2.5c3 0 4 7 7 7H14m0 0-2-2m2 2-2 2M2 11.5h2.5c1.2 0 2-.9 2.7-2m2.1-3.3c.6-1 1.4-1.7 2.7-1.7H14m0 0-2-2m2 2-2 2"/></svg>`,
  reset: html`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8a5 5 0 1 0 1.5-3.6M3 2.5v2.5h2.5"/></svg>`,
  ext: html`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 3.5h-3v9h9v-3M9 3h4v4M13 3 7.5 8.5"/></svg>`,
  copy: html`<span class="copy-icon" aria-hidden="true"><i class="ic-copy"></i><i class="ic-check"></i></span>`,
  edit: html`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.5 3 13 5.5 6 12.5H3.5V10z"/></svg>`,
  trash: html`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5h10m-6.5 0V3h3v1.5m-5 0 .5 8.5h6l.5-8.5"/></svg>`,
  phone: html`<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4.5" y="1.5" width="7" height="13" rx="2"/><path d="M7 12.5h2"/></svg>`,
  tablet: html`<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="2" width="11" height="12" rx="1.8"/><path d="M7 12h2"/></svg>`,
  desktop: html`<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="9" rx="1.5"/><path d="M6 14h4M8 11.5V14"/></svg>`,
  plus: html`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>`,
};

// --- Icon picker: a pill in the toast's own fill that opens every style at real size ------------------------------

const glyphChoices = [{ value: "status", label: "Status" }, { value: "bell", label: "Bell" }];
function IconPicker({ iconStyle, glyph, kind, fill, onStyle, onGlyph }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {
    if (!open) return;
    box.current.querySelector('.icon-grid [aria-checked="true"]')?.focus({ preventScroll: true });
    box.current.querySelector(".icon-popover").scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    const outside = event => { if (!box.current.contains(event.target)) setOpen(false); };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  const shown = glyph === "bell" ? "bell" : kind;
  const close = event => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    setOpen(false);
    trigger.current.focus();
  };
  return html`
    <div class="field icon-picker" ref=${box} style=${{ "--toast-fill": fill, "--toast-ink": inkFor(fill) }} onKeyDown=${close}>
      <span class="label" id="icon-label">Icon</span>
      <button class="icon-trigger" type="button" ref=${trigger} aria-haspopup="true" aria-expanded=${open} aria-controls="icon-sheet"
        aria-describedby="icon-label" onClick=${() => setOpen(!open)}>
        <span class="tastie-signal" data-icon=${iconStyle} aria-hidden="true" style=${{ "--signal": SIGNALS[kind] }}>${statusIcon(shown, iconStyle)}</span>
        ${ICON_NAMES[iconStyle]}<small>${glyph === "bell" ? "Bell" : "Status"}</small><i class="chev" aria-hidden="true"></i>
      </button>
      ${open && html`
        <div class="icon-popover" id="icon-sheet" role="group" aria-label="Icon style and glyph">
          <div class="segmented" role="radiogroup" aria-label="Glyph" onKeyDown=${e => radioKeys(e, glyphChoices.map(g => g.value), glyph, onGlyph)}>
            ${glyphChoices.map(g => html`<${Radio} key=${g.value} on=${glyph === g.value} onPick=${() => onGlyph(g.value)}>${g.label}<//>`)}
          </div>
          <div class="icon-grid" role="radiogroup" aria-label="Icon style"
            onKeyDown=${e => radioKeys(e, ICON_STYLES, iconStyle, onStyle, getComputedStyle(e.currentTarget).gridTemplateColumns.split(" ").length)}>
            ${ICON_STYLES.map(style => html`
              <${Radio} key=${style} on=${iconStyle === style} className="icon-option" onPick=${() => onStyle(style)}>
                <span class="tastie-signal" data-icon=${style} aria-hidden="true" style=${{ "--signal": SIGNALS[kind] }}>${statusIcon(shown, style)}</span>
                <span>${ICON_NAMES[style]}</span>
              <//>`)}
          </div>
        </div>`}
    </div>`;
}

// --- Share: a link and a QR code in a modal sheet, built only when the visitor asks -------------------------------

function ShareDialog({ config, onClose }) {
  const ref = useRef(null);
  const url = useMemo(() => shareUrl(config), [config]);
  const local = /^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(location.hostname);
  const qr = useMemo(() => { try { return qrSvg(url); } catch { return null; } }, [url]);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    dialog.querySelector("input").select();
    return () => dialog.open && dialog.close();
  }, []);
  return html`
    <dialog class="share" ref=${ref} aria-labelledby="share-title" onClose=${onClose}
      onClick=${e => { if (e.target === ref.current) ref.current.close(); }}>
      <div class="share-body">
        <div class="share-head">
          <h3 id="share-title">Share this toast</h3>
          <button class="icon-btn" type="button" aria-label="Close" onClick=${() => ref.current.close()}>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 6 8 8m0-8-8 8"/></svg>
          </button>
        </div>
        <p>The link carries this toast's settings. Opening it loads them into the playground. Nothing is uploaded.</p>
        <div class="share-url">
          <input class="text" readonly value=${url} aria-label="Share link" onFocus=${e => e.target.select()} />
          <button class="btn btn-sm btn-primary" type="button" onClick=${e => copyText(url, e.currentTarget)}>
            <span class="copy-label"><span>Copy link</span><span>Copied</span></span>
          </button>
        </div>
        ${qr && html`
          <div class="qr">
            <span dangerouslySetInnerHTML=${{ __html: qr }}></span>
            <p>${local
              ? "Scan to open it on a phone. This address only works on this computer, so the phone needs the same page from a public host or your network address."
              : "Scan with a phone's camera to feel it there: swipe, safe areas and, on Android, haptics."}</p>
          </div>`}
      </div>
    </dialog>`;
}

// --- The playground ---------------------------------------------------------------------------------------------

const moods = [
  { fill: "#1b1b1b", iconStyle: "classic" }, { fill: "#ffffff", iconStyle: "linear" }, { fill: "#3b63e0", iconStyle: "duo" },
  { fill: "#ef4520", iconStyle: "bold" }, { fill: "#0f3d2e", iconStyle: "gestalt" }, { fill: "#f6e7ff", iconStyle: "clay" },
  { fill: "#fff4d6", iconStyle: "illustrated" }, { fill: "#e4e7ec", iconStyle: "glassy" }, { fill: "#2b2135", iconStyle: "3d" },
  { fill: "#fde2e4", iconStyle: "skeuomorphic" }, { fill: "#16324f", iconStyle: "fill" },
];
const cueFor = { success: ["auto", "restored"], error: ["auto", "retry"], warning: ["auto"], info: ["auto", "message"], promise: ["auto"], upload: ["auto"] };
const pick = list => list[Math.floor(Math.random() * list.length)];
const durations = [{ value: 3000, label: "3s" }, { value: 6000, label: "6s" }, { value: 10000, label: "10s" }, { value: null, label: "Manual" }];
const autoCue = type => type === "info" ? "message" : type === "promise" || type === "upload" ? "loading" : type;
const sides = ["top", "right", "bottom", "left"];
const ago = at => {
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  return s < 60 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(at).toLocaleDateString();
};

function Builder() {
  const [config, setConfig] = useState(initial.config);
  const [drafts, setDrafts] = useState(initial.drafts);
  const [tab, setTab] = useState("toast");
  const [scope, setScope] = useState(() => storage.get("tastie:scope", "component"));
  const [lang, setLang] = useState(() => storage.get("tastie:lang", "jsx"));
  const [hex, setHex] = useState(config.fill);
  const [custom, setCustom] = useState(config.duration !== null && !durations.some(d => d.value === config.duration));
  const [favorites, setFavorites] = useState(() => cleanList(storage.get(KEYS.favorites, [])));
  const [recent, setRecent] = useState(() => cleanList(storage.get(KEYS.history, [])));
  const [name, setName] = useState("");
  const [sharing, setSharing] = useState(null); // "inspector" or "dock": which Share button opened the sheet, for focus.
  const [image, setImage] = useState(null); // A visitor's own backdrop: an object URL that never leaves the device.
  const [notice, setNotice] = useState(shared ? "shared" : shared === null ? "broken" : null);
  const [offsetsOpen, setOffsetsOpen] = useState(Object.values(config.offset).some(v => v !== null));
  const { sound: siteSound } = usePrefs();
  const frame = useRef(null);
  const live = useRef(null); // { id, type } of the last one-toast playground toast, for live edits.
  const shareInspector = useRef(null);
  const shareDock = useRef(null);
  const backdrop = config.backdrop === "image" && !image ? "light" : config.backdrop;
  const [empty, setEmpty] = useState(true); // No toast on the stage: say how to get one.
  useEffect(() => {
    const watch = new MutationObserver(() => setEmpty(!showing(frame.current)));
    watch.observe(frame.current, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    return () => watch.disconnect();
  }, []);

  const offsetProp = useMemo(() => {
    const set = Object.fromEntries(Object.entries(config.offset).filter(([, v]) => v !== null));
    return Object.keys(set).length ? set : undefined;
  }, [JSON.stringify(config.offset)]);
  const props = useMemo(() => ({
    position: config.position, fill: config.fill, iconStyle: config.iconStyle, expand: config.expand,
    sound: config.sound, volume: config.volume, haptics: config.haptics, offset: offsetProp,
  }), [config.position, config.fill, config.iconStyle, config.expand, config.sound, config.volume, config.haptics, offsetProp]);
  const activate = () => claim("playground", frame.current, props);
  useEffect(() => syncHost("playground", props), [props]);

  // Drafts save as you go, locally. The URL changes only when you share.
  useEffect(() => {
    const timer = setTimeout(() => storage.set(KEYS.draft, { config, drafts: { ...drafts, [config.type]: content(config) } }), 250);
    return () => clearTimeout(timer);
  }, [config, drafts]);
  useEffect(() => storage.set("tastie:scope", scope), [scope]);
  useEffect(() => storage.set("tastie:lang", lang), [lang]);
  useEffect(() => () => image && URL.revokeObjectURL(image), [image]);

  // A shared link plays once the stage is ready; a broken one says so in the playground, where the visitor is looking.
  useEffect(() => {
    if (shared === undefined) return;
    setTimeout(() => {
      document.getElementById("try").scrollIntoView({ block: "start" });
      claim("playground", frame.current, props);
      if (shared) play(shared);
      else tastie.error({ title: "That link didn't open", message: "The shared toast was damaged or too long. Your draft is unchanged.", sound: false });
    }, 400);
  }, []);

  const remember = c => setRecent(list => {
    if (list[0] && same(list[0].config, c)) return list;
    const next = [{ id: String(Date.now()), name: "", at: Date.now(), config: c }, ...list].slice(0, 20);
    storage.set(KEYS.history, next);
    return next;
  });
  function play(c = config) {
    fired = true;
    claim("playground", frame.current, props);
    const id = fire(c);
    live.current = SINGLE.has(c.type) ? { id, type: c.type } : null;
    remember(c);
  }
  // Look changes show on the toast that is up; with none up, they fire one so there is something to see.
  // A toast is up, but not the builder's last one (a reset's Undo, say): an empty update is a no-op that says whether it's live.
  const theirs = () => showing(frame.current) && Boolean(live.current) && !tastie.update(live.current.id, {});
  const look = patch => {
    activate();
    const next = { ...config, ...patch };
    setConfig(next);
    if (!showing(frame.current) || theirs()) setTimeout(() => play(next), 0);
    return next;
  };
  const edit = patch => {
    const next = { ...config, ...patch };
    setConfig(next);
    if (live.current?.type === next.type && SINGLE.has(next.type)) {
      const { title, message, cue, icon, duration } = { title: next.title.trim() || DRAFTS[next.type].title, message: next.message.trim() || undefined,
        cue: next.cue === "auto" ? undefined : next.cue, icon: next.glyph === "bell" ? "bell" : undefined, duration: next.duration };
      tastie.update(live.current.id, { title, message, cue, icon, ...("duration" in patch && { duration }) });
    }
    return next;
  };
  const switchType = id => {
    activate();
    const saved = { ...drafts, [config.type]: content(config) };
    const next = sanitize({ ...config, type: id, ...saved[id] });
    setDrafts(saved);
    setConfig(next);
    play(next);
  };
  const scenario = key => {
    activate();
    if (key === "none") { const next = edit({ action: null }); if (!showing(frame.current)) play(next); return; }
    const s = SCENARIOS[key];
    const saved = { ...drafts, [config.type]: content(config) };
    const next = sanitize({ ...config, ...s });
    setDrafts(saved);
    setConfig(next);
    play(next);
  };
  const load = (c, message) => {
    activate();
    const next = sanitize(c);
    setDrafts(d => ({ ...d, [next.type]: content(next) }));
    setConfig(next);
    setHex(next.fill);
    setCustom(next.duration !== null && !durations.some(d => d.value === next.duration));
    setOffsetsOpen(Object.values(next.offset).some(v => v !== null));
    play(next);
    if (message) announce(message);
  };
  const reset = () => {
    const before = config;
    load({ ...DEFAULTS });
    setTimeout(() => tastie.info({ title: "Playground reset", message: "Back to the defaults.", sound: false,
      action: { label: "Undo", onClick: () => load(before, "Restored your settings") } }), 0);
  };
  const shuffle = () => {
    const mood = pick(moods);
    const type = pick(TYPES).id;
    const next = sanitize({ ...config, type, ...drafts[type], ...mood, cue: pick(cueFor[type]), position: pick(POSITIONS), expand: pick(["always", "hover"]), glyph: Math.random() < .2 ? "bell" : "status" });
    load(next, `Shuffled: ${ICON_NAMES[next.iconStyle]} icons on ${next.fill}`);
  };
  const applyPreset = preset => {
    const { id, name, ...look } = preset;
    load({ ...config, ...look }, `${name} preset`);
  };
  const typeHex = value => {
    setHex(value);
    const color = hexColor(value);
    if (color) look({ fill: color });
  };
  const setOffset = (side, value) => {
    const n = value === "" ? null : Math.max(0, Math.min(200, Math.round(Number(value))));
    look({ offset: { ...config.offset, [side]: Number.isFinite(n) ? n : null } });
  };
  const pickCue = cue => {
    edit({ cue });
    if (config.sound && siteSound) playCue(cue === "auto" ? autoCue(config.type) : cue, config.volume);
  };
  const saveFavorite = () => {
    const entry = { id: String(Date.now()), name: (name.trim() || config.title.trim() || "Untitled").slice(0, 40), at: Date.now(), config };
    const next = [entry, ...favorites].slice(0, 24);
    setFavorites(next);
    storage.set(KEYS.favorites, next);
    setName("");
    announce(`Saved “${entry.name}” to favorites`);
    tastie.success({ title: "Saved to favorites", message: entry.name, sound: false });
  };
  const removeFavorite = id => {
    const gone = favorites.find(f => f.id === id);
    const next = favorites.filter(f => f.id !== id);
    setFavorites(next);
    storage.set(KEYS.favorites, next);
    activate();
    tastie.info({ title: "Favorite removed", message: gone?.name, cue: "delete", sound: false,
      action: { label: "Undo", onClick: () => setFavorites(list => { const back = [gone, ...list.filter(f => f.id !== id)]; storage.set(KEYS.favorites, back); return back; }) } });
  };
  const openStack = () => {
    const code = snippet(config, "component", lang);
    openStackBlitz(viteProject(code, lang, `Tastie: ${config.title.trim() || "toast"}`));
  };

  const code = snippet(config, scope, lang);
  const kind = config.type === "promise" || config.type === "upload" ? config.outcome : config.type;
  const preview = config.cue !== "auto" ? config.cue : kind;
  const hexOk = Boolean(hexColor(hex));
  const edge = config.position.startsWith("bottom") ? "bottom" : "top";
  const safe = config.device === "phone" ? { top: 47, bottom: 34 } : config.device === "tablet" ? { top: 24, bottom: 20 } : { top: 0, bottom: 0 };
  const guide = side => (config.offset[side] ?? 26) + (safe[side] ?? 0);
  const busyDuration = config.duration === null ? "Manual" : custom ? "Custom" : durations.find(d => d.value === config.duration)?.label;

  const share = where => html`
    <button class=${"btn " + (where === "dock" ? "btn-plain" : "btn-sm btn-glass")} type="button" ref=${where === "dock" ? shareDock : shareInspector}
      aria-haspopup="dialog" onClick=${() => setSharing(where)}>${I.share}Share</button>`;

  const toastTab = html`
    <div class="field">
      <span class="group-title" id="type-label">Type</span>
      <div class="types" role="radiogroup" aria-labelledby="type-label"
        onKeyDown=${e => radioKeys(e, TYPES.map(t => t.id), config.type, switchType, 3)}>
        ${TYPES.map(t => html`<${Radio} key=${t.id} on=${config.type === t.id} className="demo" onPick=${() => switchType(t.id)}>
          <i style=${{ background: DOTS[t.dot] }}></i>${t.label}<//>`)}
      </div>
    </div>
    <label class="field">
      <span class="label">Title <small>${config.title.length}/60</small></span>
      <input class="text" type="text" value=${config.title} maxlength="60" placeholder=${DRAFTS[config.type].title} aria-invalid=${!config.title.trim()}
        onInput=${e => edit({ title: e.target.value })} />
    </label>
    <label class="field">
      <span class="label">Detail <small>optional · ${config.message.length}/160</small></span>
      <textarea class="text" rows="3" maxlength="160" value=${config.message} placeholder="No detail line" onInput=${e => edit({ message: e.target.value })}></textarea>
    </label>
    ${SINGLE.has(config.type) ? html`
      <div class="field">
        <span class="group-title" id="action-label">Button</span>
        <div class="chips" role="group" aria-labelledby="action-label">
          <button type="button" class="chip" aria-pressed=${!config.action} onClick=${() => scenario("none")}>None</button>
          ${Object.entries(SCENARIOS).map(([key, s]) => html`
            <button key=${key} type="button" class="chip" aria-pressed=${config.action?.label === s.action.label && config.action?.then.title === s.action.then.title}
              onClick=${() => scenario(key)}>${s.action.label}</button>`)}
        </div>
        ${config.action ? html`
          <label class="field">
            <span class="sr-only">Button label</span>
            <input class="text" type="text" value=${config.action.label} maxlength="24" aria-invalid=${!config.action.label.trim()}
              onInput=${e => edit({ action: { ...config.action, label: e.target.value } })} />
          </label>
          <p class="hint">Pressing it shows “${config.action.then.title}”.</p>` : html`<p class="hint">Each example loads a moment where its button makes sense.</p>`}
      </div>` : html`
      <div class="field">
        <span class="group-title" id="outcome-label">Outcome</span>
        <div class="segmented" role="radiogroup" aria-labelledby="outcome-label"
          onKeyDown=${e => radioKeys(e, ["success", "error"], config.outcome, v => { const n = edit({ outcome: v }); play(n); })}>
          <${Radio} on=${config.outcome === "success"} onPick=${() => play(edit({ outcome: "success" }))}>Succeeds<//>
          <${Radio} on=${config.outcome === "error"} onPick=${() => play(edit({ outcome: "error" }))}>Fails<//>
        </div>
        <p class="hint">${config.type === "promise" ? "The promise resolves or rejects after 1.8 seconds." : "The upload finishes, or drops at 63%."}</p>
      </div>`}`;

  const styleTab = html`
    <div class="field">
      <span class="group-title">Presets</span>
      <div class="presets">
        ${PRESETS.map(p => html`
          <button key=${p.id} type="button" class="preset" aria-pressed=${config.fill === p.fill && config.iconStyle === p.iconStyle} onClick=${() => applyPreset(p)}>
            <span class="preset-pill" aria-hidden="true" style=${{ "--pf": p.fill, "--pi": inkFor(p.fill), "--ps": DOTS.success }}><b></b><s></s></span>${p.name}
          </button>`)}
      </div>
    </div>
    <div class="field">
      <span class="label" id="fill-label">Fill <small>${config.fill}</small></span>
      <div class="fill-row">
        <div class="swatches" role="radiogroup" aria-labelledby="fill-label"
          onKeyDown=${e => radioKeys(e, FILLS.map(f => f.value), config.fill, value => { setHex(value); look({ fill: value }); })}>
          ${FILLS.map(f => html`<${Radio} key=${f.value} on=${config.fill === f.value} label=${f.name} title=${f.name} className="swatch" style=${{ "--c": f.value }}
            onPick=${() => { setHex(f.value); look({ fill: f.value }); }} />`)}
        </div>
        <label class=${"custom-fill" + (FILLS.some(f => f.value === config.fill) ? "" : " is-on")} title="Custom color">
          <span class="sr-only">Custom color</span>
          <input type="color" value=${config.fill} onInput=${e => typeHex(e.target.value)} />
        </label>
        <label class="hex">
          <span class="sr-only">Hex fill</span>
          <input class="text" type="text" value=${hex} maxlength="7" spellcheck="false" autocomplete="off" aria-invalid=${!hexOk} onInput=${e => typeHex(e.target.value)} onBlur=${() => setHex(config.fill)} />
        </label>
      </div>
      ${!hexOk && html`<p class="hint is-bad">Use a hex color such as #1b1b1b or #fff.</p>`}
    </div>
    <${IconPicker} iconStyle=${config.iconStyle} glyph=${config.glyph} kind=${preview} fill=${config.fill}
      onStyle=${v => look({ iconStyle: v })} onGlyph=${v => { activate(); const n = edit({ glyph: v }); if (!live.current || !showing(frame.current) || theirs()) play(n); }} />
    <div class="field">
      <span class="group-title" id="expand-label">Message</span>
      <div class="segmented" role="radiogroup" aria-labelledby="expand-label" onKeyDown=${e => radioKeys(e, ["always", "hover"], config.expand, v => look({ expand: v }))}>
        <${Radio} on=${config.expand === "always"} onPick=${() => look({ expand: "always" })}>Always shown<//>
        <${Radio} on=${config.expand === "hover"} onPick=${() => look({ expand: "hover" })}>Expand on hover<//>
      </div>
      <p class="hint">${config.expand === "hover" ? "The message shows on arrival, then waits for a hover or focus. Touch screens and toasts with a button always show it." : "The message stays open the whole time."}</p>
    </div>
    <div class="style-actions">
      <button class="btn btn-sm btn-plain" type="button" onClick=${shuffle}>${I.shuffle}Shuffle</button>
      <button class="btn btn-sm btn-plain" type="button" onClick=${reset}>${I.reset}Reset</button>
    </div>`;

  const behaviorTab = html`
    <div class="field">
      <span class="label" id="position-label">Position <small>${config.position.replace("-", " ")}</small></span>
      <div class="positions" role="radiogroup" aria-labelledby="position-label"
        style=${{ "--col": POSITIONS.indexOf(config.position) % 3, "--row": Math.floor(POSITIONS.indexOf(config.position) / 3) }}
        onKeyDown=${e => radioKeys(e, POSITIONS, config.position, v => look({ position: v }), 3)}>
        <span class="pos-indicator" aria-hidden="true"></span>
        ${POSITIONS.map(p => html`<${Radio} key=${p} on=${config.position === p} label=${p.replace("-", " ")} className=${"pos " + p + (config.position === p ? " is-on" : "")}
          onPick=${() => look({ position: p })}><i></i><//>`)}
      </div>
    </div>
    <div class="field">
      <span class="label" id="duration-label">Duration <small>${config.duration === null ? "until dismissed" : `${(config.duration / 1000).toFixed(1).replace(".0", "")} s`}</small></span>
      <div class="segmented" role="radiogroup" aria-labelledby="duration-label">
        ${durations.map(d => html`<${Radio} key=${d.label} on=${busyDuration === d.label} onPick=${() => { setCustom(false); activate(); const n = edit({ duration: d.value }); if (!showing(frame.current)) play(n); }}>${d.label}<//>`)}
        <${Radio} on=${busyDuration === "Custom"} onPick=${() => { setCustom(true); edit({ duration: config.duration ?? 4500 }); }}>Custom<//>
      </div>
      ${busyDuration === "Custom" && html`
        <div class="range-row">
          <input type="range" min="1000" max="30000" step="500" value=${config.duration} aria-label="Custom duration in milliseconds"
            style=${{ "--v": (config.duration - 1000) / 29000 }} onInput=${e => edit({ duration: Number(e.target.value) })} onChange=${() => { activate(); if (!showing(frame.current)) play(); }} />
          <output>${config.duration} ms</output>
        </div>`}
      <p class="hint">Hover, focus or a hidden tab pauses the countdown. Loading toasts wait for their task.</p>
    </div>
    <div class="field">
      <label class="switch-row"><span>Sound</span><input type="checkbox" role="switch" checked=${config.sound} onChange=${e => look({ sound: e.target.checked })} /></label>
      ${!siteSound && html`<p class="hint">Sound is off for this whole site. <button class="link" type="button" data-open-display>Turn it on</button></p>`}
      <div class="duo">
        <label class="field">
          <span class="label">Cue</span>
          <span class="select">
            <select value=${config.cue} disabled=${!config.sound} onChange=${e => pickCue(e.target.value)}>
              <option value="auto">Auto (${autoCue(config.type)})</option>
              ${CUES.map(n => html`<option key=${n} value=${n}>${n[0].toUpperCase() + n.slice(1)}</option>`)}
            </select>
          </span>
        </label>
        <label class="field">
          <span class="label">Volume <output>${Math.round(config.volume * 100)}</output></span>
          <span class="range-row"><input type="range" min="0" max="1" step="0.05" value=${config.volume} disabled=${!config.sound} style=${{ "--v": config.volume }}
            onInput=${e => setConfig({ ...config, volume: Number(e.target.value) })} onChange=${e => { activate(); if (config.sound && siteSound) playCue(preview === "info" ? "message" : preview, Number(e.target.value)); }} /></span>
        </label>
      </div>
    </div>
    <label class="switch-row"><span>Haptics<small>Android vibrates per cue. iPhone taps once on iOS 18 Safari. Desktops can't.</small></span>
      <input type="checkbox" role="switch" checked=${config.haptics} onChange=${e => look({ haptics: e.target.checked })} /></label>
    <details class="more" open=${offsetsOpen} onToggle=${e => setOffsetsOpen(e.currentTarget.open)}>
      <summary>Edge offsets <small>${Object.values(config.offset).some(v => v !== null) ? "custom" : "26px"}</small></summary>
      <div>
        <p class="hint">Clear a fixed header, a tab bar or a sidebar. The guides on the stage show each edge. Empty means 26px; a phone's safe area is added on top.</p>
        <div class="offsets">
          ${sides.map(side => html`
            <label key=${side}>${side[0].toUpperCase() + side.slice(1)}
              <span class="stepper">
                <button type="button" aria-label=${`Less ${side} offset`} onClick=${() => setOffset(side, (config.offset[side] ?? 26) - 4)}>−</button>
                <input type="number" inputmode="numeric" min="0" max="200" placeholder="26" value=${config.offset[side] ?? ""} aria-label=${`${side} offset in pixels`}
                  onChange=${e => setOffset(side, e.target.value)} />
                <button type="button" aria-label=${`More ${side} offset`} onClick=${() => setOffset(side, (config.offset[side] ?? 26) + 4)}>+</button>
              </span>
            </label>`)}
        </div>
        <button class="btn btn-sm btn-plain" type="button" disabled=${!Object.values(config.offset).some(v => v !== null)}
          onClick=${() => look({ offset: { top: null, right: null, bottom: null, left: null } })}>Use 26px on every edge</button>
      </div>
    </details>`;

  const row = (item, actions) => html`
    <li key=${item.id}>
      <span class="swatch-dot" style=${{ "--c": item.config.fill, "--s": DOTS[TYPES.find(t => t.id === item.config.type).dot] }} aria-hidden="true"><b></b></span>
      <span class="meta"><strong>${item.name || item.config.title}</strong><small>${TYPES.find(t => t.id === item.config.type).label} · ${ICON_NAMES[item.config.iconStyle]} · ${ago(item.at)}</small></span>
      <span class="row-actions">${actions}</span>
    </li>`;
  const savedTab = html`
    <div class="field">
      <span class="group-title" id="fav-label">Favorites</span>
      <form class="save-row" onSubmit=${e => { e.preventDefault(); saveFavorite(); }}>
        <input class="text" type="text" value=${name} maxlength="40" placeholder=${config.title || "Name"} aria-label="Favorite name" onInput=${e => setName(e.target.value)} />
        <button class="btn btn-sm btn-primary" type="submit">${I.star}Save</button>
      </form>
      ${favorites.length ? html`<ul class="list" aria-labelledby="fav-label">${favorites.map(f => row(f, html`
        <button class="mini-btn" type="button" aria-label=${`Open ${f.name}`} title="Open" onClick=${() => load(f.config, `Opened ${f.name}`)}>${I.edit}</button>
        <button class="mini-btn" type="button" aria-label=${`Delete ${f.name}`} title="Delete" onClick=${() => removeFavorite(f.id)}>${I.trash}</button>`))}</ul>`
      : html`<div class="empty">${I.star}<strong>No favorites yet</strong>Save a toast you like. Favorites stay in this browser.</div>`}
    </div>
    <div class="field">
      <span class="group-title" id="history-label">Recently played</span>
      ${recent.length ? html`
        <ul class="list" aria-labelledby="history-label">${recent.map(h => row(h, html`
          <button class="mini-btn" type="button" aria-label=${`Play ${h.config.title} again`} title="Play" onClick=${() => { activate(); play(h.config); }}>${I.play}</button>
          <button class="mini-btn" type="button" aria-label=${`Edit ${h.config.title}`} title="Edit" onClick=${() => { load(h.config, "Loaded into the editor"); setTab("toast"); }}>${I.edit}</button>
          <button class="mini-btn" type="button" aria-label=${`Copy code for ${h.config.title}`} title="Copy code" data-copy=${snippet(h.config, "component", lang)}>${I.copy}</button>`))}</ul>
        <button class="btn btn-sm btn-plain" type="button" onClick=${() => { setRecent([]); storage.set(KEYS.history, []); announce("History cleared"); }}>Clear history</button>`
      : html`<div class="empty"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg><strong>Nothing played yet</strong>Each toast you play lands here, ready to replay, edit or copy.</div>`}
    </div>`;

  const tabs = [["toast", "Toast"], ["style", "Style"], ["behavior", "Behavior"], ["saved", "Saved"]];
  return html`
    <div class="editor reveal reveal-1">
      <div class="work">
        <div class="viewer glass">
          <div class="viewer-bar">
            <div class="segmented" role="radiogroup" aria-label="Device"
              onKeyDown=${e => radioKeys(e, ["phone", "tablet", "desktop"], config.device, v => setConfig({ ...config, device: v }))}>
              ${["phone", "tablet", "desktop"].map(d => html`<${Radio} key=${d} on=${config.device === d} label=${d[0].toUpperCase() + d.slice(1)} title=${d[0].toUpperCase() + d.slice(1)}
                onPick=${() => { setConfig({ ...config, device: d }); }}>${I[d]}<span class="label-text">${d[0].toUpperCase() + d.slice(1)}</span><//>`)}
            </div>
            <div class="backdrops" role="radiogroup" aria-label="Preview background"
              onKeyDown=${e => radioKeys(e, BACKDROPS.map(b => b.id), backdrop, v => setConfig({ ...config, backdrop: v }))}>
              ${BACKDROPS.map(b => html`<${Radio} key=${b.id} on=${backdrop === b.id} label=${b.name} title=${b.name} className=${"backdrop-opt bd-" + b.id}
                onPick=${() => setConfig({ ...config, backdrop: b.id })} />`)}
              ${image && html`<${Radio} on=${backdrop === "image"} label="Your image" title="Your image" className="backdrop-opt bd-image" style=${{ "--image": `url("${image}")` }}
                onPick=${() => setConfig({ ...config, backdrop: "image" })} />`}
              <label class="backdrop-opt add" title="Use your own screenshot. It stays on this device.">
                ${I.plus}<span class="sr-only">Use your own image as the background</span>
                <input type="file" accept="image/*" onChange=${e => {
                  const file = e.target.files?.[0];
                  if (!file || !file.type.startsWith("image/")) return;
                  setImage(URL.createObjectURL(file));
                  setConfig({ ...config, backdrop: "image" });
                  e.target.value = "";
                }} />
              </label>
            </div>
            <span class="grow"></span>
            <button class="btn btn-sm btn-primary stage-play" type="button" onClick=${() => play()}>${I.play}Play</button>
          </div>
          <div class="view" data-edge=${edge} data-device=${config.device}>
            <div class=${"device bd-" + backdrop} data-device=${config.device} style=${backdrop === "image" ? { "--image": `url("${image}")` } : undefined}>
              ${config.device === "desktop" && html`<div class="chrome" aria-hidden="true"><i></i><i></i><i></i><span>acme.app</span></div>`}
              ${config.device === "phone" && html`<div class="statusbar" aria-hidden="true"><span>9:41</span><span>●●● ▮</span></div><span class="island" aria-hidden="true"></span><span class="homebar" aria-hidden="true"></span>`}
              ${config.device === "tablet" && html`<div class="statusbar" aria-hidden="true"><span>9:41</span><span>100%</span></div><span class="homebar" aria-hidden="true"></span>`}
              <p class="stage-ghost" aria-hidden="true" style=${{ opacity: empty ? 1 : 0 }}>Press Play, or change anything, to see your toast here.</p>
              <div class="toast-frame" ref=${frame}></div>
              ${offsetsOpen && html`
                <div class="guides" aria-hidden="true" style=${{ "--g-top": guide("top") + (config.device === "desktop" ? 38 : 0) + "px", "--g-bottom": guide("bottom") + "px", "--g-left": guide("left") + "px", "--g-right": guide("right") + "px" }}>
                  ${sides.map(s => html`<i key=${s} class=${"g-" + s}><span>${config.offset[s] ?? 26}</span></i>`)}
                </div>`}
            </div>
            <div class="view-fade" aria-hidden="true"></div>
          </div>
        </div>
        ${notice && html`
          <p class="callout" role="status">
            ${notice === "shared"
              ? html`<strong>Opened from a shared link.</strong> Your previous draft is in Saved, under Recently played. <button class="link" type="button" onClick=${() => { setTab("saved"); setNotice(null); }}>Show it</button>`
              : html`<strong>That link didn't open.</strong> It was damaged or too long, so your own draft is still here. <button class="link" type="button" onClick=${() => setNotice(null)}>Dismiss</button>`}
          </p>`}
        <div class="code drawer" data-live>
          <div class="code-bar">
            <div class="segmented" role="radiogroup" aria-label="Code to copy" onKeyDown=${e => radioKeys(e, ["call", "toaster", "component"], scope, setScope)}>
              <${Radio} on=${scope === "call"} onPick=${() => setScope("call")}>Call<//>
              <${Radio} on=${scope === "toaster"} onPick=${() => setScope("toaster")}>Toaster<//>
              <${Radio} on=${scope === "component"} onPick=${() => setScope("component")}>Component<//>
            </div>
            <div class="segmented" role="radiogroup" aria-label="Language" onKeyDown=${e => radioKeys(e, ["jsx", "tsx"], lang, setLang)}>
              <${Radio} on=${lang === "jsx"} onPick=${() => setLang("jsx")}>JSX<//>
              <${Radio} on=${lang === "tsx"} onPick=${() => setLang("tsx")}>TSX<//>
            </div>
            <span class="code-tools">
              <button class="code-text-btn" type="button" onClick=${openStack} title="Opens this component as a Vite project on stackblitz.com, in a new tab. It installs tastie 0.4.0 from npm.">StackBlitz ${I.ext}</button>
              <button class="code-copy" type="button" aria-label=${`Copy ${scope === "call" ? "the call" : scope === "toaster" ? "the Toaster" : "the component"}`} data-copy=${code}>${I.copy}</button>
            </span>
          </div>
          <${CodeLines} code=${code} label=${`${scope === "component" ? "App" : scope === "toaster" ? "Toaster" : "Call"}.${lang}`} />
        </div>
        <div class="dock glass">
          <button class="btn btn-primary" type="button" onClick=${() => play()}>${I.play}Play</button>
          <button class="btn btn-plain" type="button" data-copy=${code}><span class="copy-label"><span>Copy code</span><span>Copied</span></span></button>
          ${share("dock")}
        </div>
      </div>

      <div class="inspector glass">
        <div class="segmented insp-tabs" role="tablist" aria-label="Inspector">
          ${tabs.map(([id, label]) => html`
            <button key=${id} type="button" role="tab" id=${"tab-" + id} aria-selected=${tab === id} aria-controls=${"panel-" + id} tabindex=${tab === id ? 0 : -1}
              onClick=${() => setTab(id)}
              onKeyDown=${e => {
                const at = tabs.findIndex(t => t[0] === tab);
                const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
                if (next === undefined) return;
                e.preventDefault();
                const target = tabs[(next + tabs.length) % tabs.length][0];
                setTab(target);
                requestAnimationFrame(() => document.getElementById("tab-" + target)?.focus());
              }}>${label}${id === "saved" && favorites.length ? ` ${favorites.length}` : ""}</button>`)}
        </div>
        ${tabs.map(([id]) => html`
          <div key=${id} class="insp-body" role="tabpanel" id=${"panel-" + id} aria-labelledby=${"tab-" + id} hidden=${tab !== id} tabindex="-1">
            ${tab === id && ({ toast: toastTab, style: styleTab, behavior: behaviorTab, saved: savedTab })[id]}
          </div>`)}
        <div class="insp-foot">
          ${share("inspector")}
          <button class="btn btn-sm btn-glass" type="button" onClick=${() => { setTab("saved"); saveFavorite(); }}>${I.star}Save</button>
        </div>
      </div>
      ${sharing && html`<${ShareDialog} config=${config} onClose=${() => {
        const opener = sharing === "dock" ? shareDock : shareInspector;
        setSharing(null);
        opener.current?.focus({ preventScroll: true });
      }} />`}
    </div>`;
}

createRoot(document.getElementById("playground")).render(html`<${Builder} />`);

// The welcome: a quiet morph from loading to success, inside the hero screen. Browsers block audio before the first
// interaction anyway. A visit that opens on a later section, or a shared link, skips it.
if (!location.hash && !shared && shared !== null) {
  let id;
  setTimeout(() => { if (!fired) id = tastie.loading({ title: "Warming up", sound: false, haptics: false }); }, 700);
  setTimeout(() => { if (!fired) tastie.settle(id, "success", { title: "Welcome to Tastie", message: "Press a key below to fire a real one.", sound: false, haptics: false }); }, 1900);
}

// --- Sound cue strip: the package's own notes draw the bars ----------------------------------------------------------

const cueColor = { success: "#268157", restored: "#268157", error: "#be354a", warning: "#a8620a", message: "#3563c9", loading: "#8a8a8a", delete: "#8a8a8a", retry: "#8a8a8a" };
const cueCall = { success: "tastie.success", error: "tastie.error", warning: "tastie.warning", message: "tastie.info", loading: "tastie.loading", delete: 'cue: "delete"', restored: 'cue: "restored"', retry: 'cue: "retry"' };
const strip = document.querySelector(".cues");
const tiles = cueOrder.map((name, i) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cue";
  button.setAttribute("aria-label", `Play the ${name} cue`);
  button.setAttribute("aria-keyshortcuts", String(i + 1));
  const bars = document.createElement("span");
  bars.className = "bars";
  bars.setAttribute("aria-hidden", "true");
  for (const [at, hz, len] of toastCues[name].notes) {
    const bar = document.createElement("i");
    bar.style.cssText = `--h:${Math.round((hz - 150) / 1050 * 80 + 20)}%;--c:${cueColor[name]};--at:${at}ms;--len:${len * 3}ms`;
    bars.append(bar);
  }
  button.innerHTML = `<kbd aria-hidden="true">${i + 1}</kbd>`;
  const label = document.createElement("span");
  label.innerHTML = `${name[0].toUpperCase() + name.slice(1)}<small>${cueCall[name]}</small>`;
  button.append(bars, label);
  button.addEventListener("click", () => { if (!playCue(name)) announce("Sound is off. Turn it on in Display and sound."); light(button); });
  strip.append(button);
  return button;
});
function light(button) {
  button.classList.remove("is-playing");
  void button.offsetWidth; // Restart the bar animation on repeat presses.
  button.classList.add("is-playing", "is-down");
  setTimeout(() => button.classList.remove("is-down"), 120);
}
// Number keys light their tile here (site.js plays the sound and skips its HUD).
document.addEventListener("tastie:cue", event => {
  event.preventDefault();
  light(tiles[event.detail.index]);
});
