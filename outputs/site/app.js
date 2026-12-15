import { createElement, Fragment, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import htm from "htm";
import { tastie, Toaster } from "./tastie/index.js";
import { createToastAudio, toastCues } from "./tastie/audio.js";
import { iconStyles as iconStyleIds, statusIcon } from "./tastie/icons.js";

const html = htm.bind(createElement);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
// Top toasts sit under the floating nav (12px down, 56px tall) instead of over it.
const offset = { top: 84 };

// Status colours: dots on the buttons, and the package's own signal colours for the icon previews.
const dots = { success: "#268157", error: "#be354a", warning: "#a8620a", info: "#3563c9", loading: "#8a8a8a", delete: "#8a8a8a" };
const signals = { ...dots, loading: "#696969", delete: "#696969" };

// --- The toasts the builder and the hero keys fire -------------------------------------------------------------

const publish = () => wait(1800).then(() => ({ url: "acme.site" }));
const published = site => ({ title: "Site is live", message: `Deployed to ${site.url} in 1.8s.` });
const uploaded = { title: "Upload complete", message: "photo.png is ready to share." };
const restored = { title: "File restored", message: "press-kit.zip is back in Assets.", cue: "restored" };

// Stands in for real progress events: the same steps the generated code shows.
function upload(options) {
  const id = tastie.loading(options);
  let percent = 0;
  const timer = setInterval(() => {
    percent += 9;
    if (percent >= 100) {
      clearInterval(timer);
      tastie.settle(id, "success", uploaded);
    } else if (!tastie.progress(id, percent)) {
      clearInterval(timer); // Replaced or dismissed: stop reporting.
    }
  }, 240);
}

const types = [
  { id: "success", label: "Success", dot: "success", title: "Changes saved", message: "Version 12 of Q4 Launch is now visible to everyone. Earlier versions stay in history." },
  { id: "error", label: "Error", dot: "error", title: "Payment declined", message: "Your bank declined the $48.00 charge. Check the card details or try another card." },
  { id: "warning", label: "Warning", dot: "warning", title: "Storage almost full", message: "You've used 9.6 of 10 GB. New uploads pause at the limit." },
  { id: "info", label: "Info", dot: "info", title: "3 new comments", message: "Maya left feedback on hero-v4.fig, and Sam and Priya replied." },
  { id: "promise", label: "Promise", dot: "loading", phase: "success", title: "Publishing site", message: "Building 24 pages and pushing them to the edge." },
  { id: "upload", label: "Upload", dot: "loading", phase: "success", title: "Uploading photo.png", message: "6.4 MB going to the Q4 Launch folder." },
  { id: "undo", label: "Undo", dot: "delete", phase: "delete", title: "File moved to Trash", message: "press-kit.zip stays in Trash for 30 days.", cue: "delete" },
];
// Only these are one toast from start to end, so only these take live edits through tastie.update.
const single = new Set(["success", "error", "warning", "info", "undo"]);

const optionsFor = (type, draft, glyph) => ({
  title: draft.title.trim() || type.title,
  ...(draft.message.trim() && { message: draft.message.trim() }),
  ...(draft.cue !== "auto" && { cue: draft.cue }),
  ...(glyph === "bell" && { icon: "bell" }),
});

let fired = false; // Set by the first toast anyone asks for, so the welcome never replaces it.

// Fires a builder toast; returns its ID when it is one toast from start to end.
function fire(type, options) {
  fired = true;
  if (type.id === "promise") return void tastie.promise(publish(), { loading: options, success: published, error: "Publish failed" });
  if (type.id === "upload") return void upload(options);
  if (type.id === "undo") return tastie.info({ ...options, action: { label: "Undo", onClick: () => tastie.success(restored) } });
  return tastie[type.id](options);
}

// --- Generated code ---------------------------------------------------------------------------------------------

const indent = (text, by) => text.split("\n").map(line => line && " ".repeat(by) + line).join("\n");
// Code written as is, not as a JSON value: a function or a nested call inside an options object.
class Raw { constructor(code) { this.code = code; } }
const literal = value => typeof value === "string" ? JSON.stringify(value)
  : `{\n${Object.entries(value).map(([key, v]) => `  ${key}: ${v instanceof Raw ? indent(v.code, 2).trimStart() : v === null ? "null" : typeof v === "object" ? indent(literal(v), 2).trimStart() : JSON.stringify(v)},`).join("\n")}\n}`;

// Only the props that differ from Toaster's defaults (top-right, 6000 ms, #1b1b1b, classic, sound on, volume 1, haptics off).
function toasterProps({ position, duration, fill, iconStyle, sound, volume, haptics }) {
  const props = ['expand="hover"'];
  if (position !== "top-right") props.push(`position="${position}"`);
  if (duration !== 6000) props.push(`duration={${duration}}`);
  if (fill !== "#1b1b1b") props.push(`fill="${fill}"`);
  if (iconStyle !== "classic") props.push(`iconStyle="${iconStyle}"`);
  if (!sound) props.push("sound={false}");
  else if (volume !== 1) props.push(`volume={${volume}}`);
  if (haptics) props.push("haptics");
  return props;
}

function snippet(type, options, settings) {
  const helpers = {
    promise: '// Stands in for your own async work.\nconst publish = () =>\n  new Promise(resolve => setTimeout(resolve, 1800, { url: "acme.site" }));\n\n',
    upload: `// Stands in for your upload's progress events.\nfunction upload() {\n  const id = tastie.loading(${indent(literal(options), 2).trimStart()});\n  let percent = 0;\n  const timer = setInterval(() => {\n    percent += 9;\n    if (percent >= 100) {\n      clearInterval(timer);\n      tastie.settle(id, "success", ${indent(literal(uploaded), 6).trimStart()});\n    } else if (!tastie.progress(id, percent)) {\n      clearInterval(timer); // Replaced or dismissed.\n    }\n  }, 240);\n}\n\n`,
  }[type.id] ?? "";
  const call = {
    promise: `tastie.promise(publish(), {\n  loading: ${indent(literal(options), 2).trimStart()},\n  success: site => ({ title: "Site is live", message: \`Deployed to \${site.url} in 1.8s.\` }),\n  error: "Publish failed",\n})`,
    upload: "upload()",
    undo: `tastie.info(${literal({ ...options, action: new Raw(`{\n  label: "Undo",\n  onClick: () => tastie.success(${indent(literal(restored), 2).trimStart()}),\n}`) })})`,
  }[type.id] ?? `tastie.${type.id}(${literal(options)})`;
  const props = toasterProps(settings);
  const toaster = props.join(" ").length > 54 ? `<Toaster\n${props.map(p => "        " + p).join("\n")}\n      />` : `<Toaster ${props.join(" ")} />`;
  return `import { tastie, Toaster } from "tastie";\n\n${helpers}export default function App() {\n  const notify = () =>\n${indent(call, 4)};\n\n  return (\n    <>\n      ${toaster}\n      <button onClick={notify}>Show toast</button>\n    </>\n  );\n}`;
}

// Just enough highlighting: comments, strings, keywords and numbers, calls, and the JSX tag.
const tokens = /(\/\/.*)|("[^"]*"|`[^`]*`)|\b(import|from|export|default|function|const|let|return|if|else|null|true|false|\d+(?:\.\d+)?)\b|(\w+)(?=\()|\b(Toaster)\b/g;
function highlight(code) {
  const parts = [];
  let last = 0;
  for (const match of code.matchAll(tokens)) {
    parts.push(code.slice(last, match.index));
    const kind = match[1] ? "c" : match[2] ? "s" : match[3] ? "k" : "f";
    parts.push(html`<span key=${match.index} class=${kind}>${match[0]}</span>`);
    last = match.index + match[0].length;
  }
  parts.push(code.slice(last));
  return parts;
}

// --- Controls ---------------------------------------------------------------------------------------------------

const positions = ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"];
const durations = [{ value: 3000, label: "3s" }, { value: 6000, label: "6s" }, { value: 10000, label: "10s" }, { value: null, label: "Manual" }];
const fills = [
  { value: "#1b1b1b", name: "Ink" },
  { value: "#ffffff", name: "White" },
  { value: "#e4e7ec", name: "Mist" },
  { value: "#3b63e0", name: "Cobalt" },
  { value: "#ef4520", name: "Ember" },
];
const iconNames = { classic: "Classic", linear: "Linear", bold: "Bold", duo: "Duo Color", fill: "Fill", gestalt: "Gestalt", "3d": "3D", skeuomorphic: "Skeuomorphic", clay: "Clay", illustrated: "Illustrated", glassy: "Glassy" };
const glyphChoices = [{ value: "status", label: "Status" }, { value: "bell", label: "Bell" }];

const hexColor = value => /^#[\da-f]{6}$/i.test(value) ? value.toLowerCase()
  : /^#[\da-f]{3}$/i.test(value) ? "#" + [...value.slice(1)].map(c => c + c).join("").toLowerCase() : null;
// Same contrast rule as the package, for the previews.
function inkFor(fill) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(fill.slice(i, i + 2), 16) / 255;
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b > .179 ? "#000" : "#fff";
}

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

const showing = () => Boolean(document.querySelector(".tastie-toast.tastie-is-playing"));
let audition;

// The icon picker: a pill in the toast's own fill that opens a sheet of every style, drawn at real size. Choices apply
// live; arrow keys move through them, Escape or a click outside closes the sheet.
function IconPicker({ iconStyle, glyph, kind, fill, ink, onStyle, onGlyph }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {
    if (!open) return;
    box.current.querySelector('.icon-grid [aria-checked="true"]')?.focus({ preventScroll: true });
    // On phones the sheet opens below the fold: bring all of it into view. (The sideways rail always has room.)
    const sheet = box.current.querySelector(".icon-popover");
    const over = sheet.getBoundingClientRect().top + sheet.offsetHeight - innerHeight + 16; // Layout height: the entrance scales it.
    if (over > 0 && !matchMedia("(min-width: 1100px) and (min-height: 760px)").matches) scrollBy({ top: over });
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
    <div class="field icon-picker" ref=${box} style=${{ "--toast-fill": fill, "--toast-ink": ink }} onKeyDown=${close}>
      <span class="label" id="icon-label">Icon</span>
      <button class="icon-trigger" type="button" ref=${trigger} aria-haspopup="true" aria-expanded=${open} aria-controls="icon-sheet"
        aria-describedby="icon-label" onClick=${() => setOpen(!open)}>
        <span class="tastie-signal" data-icon=${iconStyle} aria-hidden="true" style=${{ "--signal": signals[kind] }}>${statusIcon(shown, iconStyle)}</span>
        ${iconNames[iconStyle]}<small>${glyph === "bell" ? "Bell" : "Status"}</small><i class="chev" aria-hidden="true"></i>
      </button>
      ${open && html`
        <div class="icon-popover" id="icon-sheet" role="group" aria-label="Icon style and glyph">
          <div class="segmented" role="radiogroup" aria-label="Glyph"
            onKeyDown=${e => radioKeys(e, glyphChoices.map(g => g.value), glyph, onGlyph)}>
            ${glyphChoices.map(g => html`
              <button key=${g.value} type="button" role="radio" aria-checked=${glyph === g.value} tabindex=${glyph === g.value ? 0 : -1}
                onClick=${() => onGlyph(g.value)}>${g.label}</button>`)}
          </div>
          <div class="icon-grid" role="radiogroup" aria-label="Icon style"
            onKeyDown=${e => radioKeys(e, iconStyleIds, iconStyle, onStyle, getComputedStyle(e.currentTarget).gridTemplateColumns.split(" ").length)}>
            ${iconStyleIds.map(style => html`
              <button key=${style} type="button" role="radio" aria-checked=${iconStyle === style} tabindex=${iconStyle === style ? 0 : -1}
                class="icon-option" onClick=${() => onStyle(style)}>
                <span class="tastie-signal" data-icon=${style} aria-hidden="true" style=${{ "--signal": signals[kind] }}>${statusIcon(shown, style)}</span>
                <span>${iconNames[style]}</span>
              </button>`)}
          </div>
        </div>`}
    </div>`;
}

function Builder() {
  const [typeId, setTypeId] = useState("success");
  const [drafts, setDrafts] = useState(() => Object.fromEntries(types.map(t => [t.id, { title: t.title, message: t.message, cue: t.cue ?? "auto" }])));
  const [duration, setDuration] = useState(6000);
  const [fill, setFill] = useState("#1b1b1b");
  const [hex, setHex] = useState("#1b1b1b");
  const [iconStyle, setIconStyle] = useState("classic");
  const [glyph, setGlyph] = useState("status");
  const [position, setPosition] = useState("top-right"); // The default: the shortest code, and clear of the headings.
  const [sound, setSound] = useState(true);
  const [volume, setVolume] = useState(0.6);
  const [haptics, setHaptics] = useState(true);
  const live = useRef(null); // { id, type } of the last one-toast builder toast, for live edits.

  const type = types.find(t => t.id === typeId);
  const draft = drafts[typeId];
  const options = optionsFor(type, draft, glyph);
  const settings = { position, duration, fill, iconStyle, sound, volume, haptics };
  const code = snippet(type, options, settings);
  const requiresV040 = iconStyle !== "classic" || glyph === "bell" || draft.cue === "warning";

  useEffect(() => {
    // A quiet hello that shows the morph: browsers block audio before the first interaction anyway.
    const quiet = { sound: false, haptics: false };
    let id;
    const start = setTimeout(() => { if (!fired) id = tastie.loading({ title: "Warming up", ...quiet }); }, 700);
    const done = setTimeout(() => tastie.settle(id, "success", { title: "Welcome to Tastie", ...quiet }), 1900);
    return () => { clearTimeout(start); clearTimeout(done); };
  }, []);

  const run = (t = type, d = drafts[t.id], g = glyph) => {
    const id = fire(t, optionsFor(t, d, g));
    live.current = single.has(t.id) ? { id, type: t.id } : null;
  };
  // Look changes show on the toast that is up; with none up, they fire one so there is something to see.
  const look = set => value => { set(value); if (!showing()) run(); };

  const edit = patch => {
    const next = { ...draft, ...patch };
    setDrafts({ ...drafts, [typeId]: next });
    if (live.current?.type === typeId) {
      const { title, message, cue } = optionsFor(type, next, glyph);
      tastie.update(live.current.id, { title, message, cue });
    }
  };
  const autoCue = typeId === "info" || typeId === "undo" ? "message" : type.dot;
  const pickCue = cue => {
    edit({ cue });
    const name = cue === "auto" ? autoCue : cue;
    if (sound) (audition ??= createToastAudio()).play(name, volume);
  };
  const typeHex = value => {
    setHex(value);
    const color = hexColor(value.trim());
    if (color) look(setFill)(color);
  };
  const hexOk = Boolean(hexColor(hex.trim()));
  const pickGlyph = value => {
    setGlyph(value);
    // The bell is a per-toast option: change the builder's live toast, or fire one (over a welcome or hero toast too).
    if (live.current?.type === typeId && tastie.update(live.current.id, { icon: value === "bell" ? "bell" : undefined })) return;
    run(type, draft, value);
  };
  const preview = type.phase ?? typeId;
  const ink = inkFor(fill);

  const toaster = html`<${Toaster} position=${position} duration=${duration} fill=${fill} iconStyle=${iconStyle} sound=${sound}
    volume=${volume} haptics=${haptics} expand="hover" offset=${offset} />`;

  return html`
    <${Fragment}>
      ${createPortal(toaster, document.body)}
      <div class="builder reveal">
        <div class="controls glass">
          <div class="field types" role="group" aria-label="Toast type">
            ${types.map(t => html`
              <button key=${t.id} type="button" class=${"demo" + (typeId === t.id ? " is-active" : "")} aria-pressed=${typeId === t.id}
                onClick=${() => { setTypeId(t.id); run(t); }}>
                <i style=${{ background: dots[t.dot] }}></i>${t.label}
              </button>`)}
          </div>

          <div class="columns">
            <div class="column">
              <label class="field">
                <span class="label">Title</span>
                <input class="text" type="text" value=${draft.title} maxlength="60" placeholder=${type.title} aria-invalid=${!draft.title.trim()}
                  onInput=${e => edit({ title: e.target.value })} />
              </label>
              <label class="field">
                <span class="label">Detail <small>optional</small></span>
                <textarea class="text" rows="3" maxlength="160" value=${draft.message} placeholder="No detail line"
                  onInput=${e => edit({ message: e.target.value })}></textarea>
              </label>
              <div class="field">
                <span class="label" id="duration-label">Duration</span>
                <div class="segmented" role="radiogroup" aria-labelledby="duration-label"
                  onKeyDown=${e => radioKeys(e, durations.map(d => d.value), duration, look(setDuration))}>
                  ${durations.map(d => html`
                    <button key=${d.label} type="button" role="radio" aria-checked=${duration === d.value} tabindex=${duration === d.value ? 0 : -1}
                      onClick=${() => look(setDuration)(d.value)}>${d.label}</button>`)}
                </div>
              </div>
              <label class="field">
                <span class="label">Sound cue</span>
                <span class="select">
                  <select value=${draft.cue} onChange=${e => pickCue(e.target.value)}>
                    <option value="auto">Auto (${autoCue})</option>
                    ${Object.keys(toastCues).map(name => html`<option key=${name} value=${name}>${name[0].toUpperCase() + name.slice(1)}</option>`)}
                  </select>
                </span>
              </label>
            </div>

            <div class="column">
              <${IconPicker} iconStyle=${iconStyle} glyph=${glyph} kind=${preview} fill=${fill} ink=${ink}
                onStyle=${look(setIconStyle)} onGlyph=${pickGlyph} />
              <div class="field">
                <span class="label" id="fill-label">Fill</span>
                <div class="fill-row">
                  <div class="swatches" role="radiogroup" aria-labelledby="fill-label"
                    onKeyDown=${e => radioKeys(e, fills.map(f => f.value), fill, value => { setHex(value); look(setFill)(value); })}>
                    ${fills.map(f => html`
                      <button key=${f.value} type="button" role="radio" aria-checked=${fill === f.value} aria-label=${f.name} title=${f.name}
                        tabindex=${fill === f.value || (!fills.some(x => x.value === fill) && f === fills[0]) ? 0 : -1}
                        class="swatch" style=${{ "--c": f.value }} onClick=${() => { setHex(f.value); look(setFill)(f.value); }}></button>`)}
                  </div>
                  <label class=${"custom-fill" + (fills.some(f => f.value === fill) ? "" : " is-on")} title="Custom colour">
                    <span class="sr-only">Custom colour</span>
                    <input type="color" value=${fill} onInput=${e => typeHex(e.target.value)} />
                  </label>
                  <label class="hex">
                    <span class="sr-only">Hex fill</span>
                    <input class="text" type="text" value=${hex} maxlength="7" spellcheck="false" autocomplete="off" aria-invalid=${!hexOk}
                      onInput=${e => typeHex(e.target.value)} onBlur=${() => setHex(fill)} />
                  </label>
                </div>
              </div>
              <div class="field">
                <span class="label" id="position-label">Position</span>
                <div class="positions" role="radiogroup" aria-labelledby="position-label"
                  style=${{ "--col": positions.indexOf(position) % 3, "--row": Math.floor(positions.indexOf(position) / 3) }}
                  onKeyDown=${e => radioKeys(e, positions, position, look(setPosition), 3)}>
                  <span class="pos-indicator" aria-hidden="true"></span>
                  ${positions.map(p => html`
                    <button key=${p} type="button" role="radio" aria-checked=${position === p} aria-label=${p.replace("-", " ")}
                      tabindex=${position === p ? 0 : -1} class=${"pos " + p + (position === p ? " is-on" : "")}
                      onClick=${() => look(setPosition)(p)}><i></i></button>`)}
                </div>
              </div>
            </div>
          </div>

          <div class="field toggles">
            <label class="switch-row">
              <span>Sound</span>
              <input type="checkbox" role="switch" checked=${sound} onChange=${e => setSound(e.target.checked)} />
            </label>
            <label class=${"slider-row" + (sound ? "" : " is-off")}>
              <span>Volume</span>
              <input type="range" min="0" max="1" step="0.1" value=${volume} disabled=${!sound}
                onChange=${e => setVolume(Number(e.target.value))} style=${{ "--v": volume }} />
              <output>${Math.round(volume * 100)}</output>
            </label>
            <label class="switch-row">
              <span>Haptics</span>
              <input type="checkbox" role="switch" checked=${haptics} onChange=${e => setHaptics(e.target.checked)} />
            </label>
          </div>
        </div>

        <div class="output">
          <div class="code snippet">
            <div class="code-bar">
              <span>App.jsx</span>
              ${requiresV040 && html`<a class="needs" href="#install">Needs 0.4.0</a>`}
              <button class="code-copy" type="button" aria-label="Copy code" data-copy=${code}>
                <span class="copy-icon" aria-hidden="true"><i class="ic-copy"></i><i class="ic-check"></i></span>
              </button>
            </div>
            <pre tabindex="0" aria-label="Code for this toast"><code>${code.split("\n").map((line, i) => html`
              <span key=${i} class="ln" style=${{ "--in": line.length - line.trimStart().length }}>${highlight(line)}</span>`)}</code></pre>
          </div>
          <div class="fire-row">
            <button class="download fire" type="button" onClick=${() => run()}>Fire ${type.label.toLowerCase()} toast</button>
            <button class="cmd glass" type="button" onClick=${() => tastie.dismiss()}>Dismiss</button>
          </div>
        </div>
      </div>
    <//>`;
}

createRoot(document.getElementById("playground")).render(html`<${Builder} />`);

// --- Hero keys: four real toasts, one per key -------------------------------------------------------------------

const heroRuns = {
  publish: () => tastie.promise(publish(), { loading: "Publishing site", success: published, error: "Publish failed" }),
  upload: () => upload({ title: "Uploading photo.png" }),
  delete: () => tastie.info({
    title: "File moved to Trash", cue: "delete", duration: null,
    action: { label: "Undo", onClick: () => tastie.success(restored) },
  }),
  // The same toast again counts up, quietly, instead of replaying.
  nudge: () => tastie.info({ title: "Maya nudged you", message: "About the hero copy. Press Nudge again." }),
};

// --- Page-wide clicks: hero keys and copy buttons ---------------------------------------------------------------

const announce = document.getElementById("announce");
document.addEventListener("click", async event => {
  const key = event.target.closest("[data-hero]");
  if (key) {
    fired = true;
    heroRuns[key.dataset.hero]();
  }

  const button = event.target.closest("[data-copy], .code-copy");
  if (!button) return;
  const text = button.dataset.copy ?? button.closest(".code").querySelector("code").textContent;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    announce.textContent = "Copy blocked. Select the text instead.";
    return; // Clipboard blocked: the text is still there to select.
  }
  button.classList.add("is-copied");
  announce.textContent = "Copied to clipboard";
  clearTimeout(button.copyTimer); // A second click restarts the timer instead of cutting the check short.
  button.copyTimer = setTimeout(() => {
    button.classList.remove("is-copied");
    announce.textContent = "";
  }, 1400);
});

// --- Sound cue strip: the package's own notes draw the bars -----------------------------------------------------

const cueOrder = ["success", "error", "warning", "message", "loading", "delete", "restored", "retry"];
const cueColor = { success: "#268157", restored: "#268157", error: "#be354a", warning: "#a8620a", message: "#3563c9", loading: "#8a8a8a", delete: "#8a8a8a", retry: "#8a8a8a" };
let cueAudio;
const cues = document.querySelector(".cues");
cueOrder.forEach((name, i) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cue";
  button.setAttribute("aria-label", `Play ${name} sound`);
  // Entrance stagger with shrinking gaps so the row settles instead of ticking.
  const t = i / (cueOrder.length - 1);
  button.style.setProperty("--delay", `${Math.round(60 + 160 * (1 - (1 - t) ** 2))}ms`);
  const bars = document.createElement("span");
  bars.className = "bars";
  for (const [at, hz, len] of toastCues[name].notes) {
    const bar = document.createElement("i");
    bar.style.cssText = `--h:${Math.round((hz - 150) / 1050 * 80 + 20)}%;--c:${cueColor[name]};--at:${at}ms;--len:${len * 3}ms`;
    bars.append(bar);
  }
  const label = document.createElement("span");
  label.textContent = name[0].toUpperCase() + name.slice(1);
  button.append(bars, label);
  button.addEventListener("click", () => {
    cueAudio ??= createToastAudio();
    void cueAudio.play(name, 0.7);
    button.classList.remove("is-playing");
    void button.offsetWidth; // Restart the bar animation on repeat clicks.
    button.classList.add("is-playing");
  });
  cues.append(button);
});
