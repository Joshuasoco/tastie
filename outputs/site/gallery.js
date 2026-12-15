// Gallery: recipes for real moments. Each one is a playground config, so Customize carries it over whole.
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { statusIcon } from "/tastie/icons.js";
import {
  html, claim, mountToaster, useMedia, showing, fire, snippet, CodeLines, viteProject, openStackBlitz, sanitize, encodeConfig, inkFor,
  SCENARIOS, SIGNALS, ICON_NAMES,
} from "/kit.js";
import { storage } from "/site.js";

const recipe = (id, name, group, when, config) => ({ id, name, group, when, config: sanitize(config) });
const RECIPES = [
  recipe("saved", "Saved", "Confirm", "A save that other people will see.",
    { type: "success", title: "Changes saved", message: "Everyone on the team now sees version 12.", fill: "#1b1b1b" }),
  recipe("copied", "Copied", "Confirm", "A quick confirmation near the thumb, gone in three seconds.",
    { type: "success", title: "Link copied", message: "", fill: "#ffffff", iconStyle: "linear", position: "bottom-center", duration: 3000, volume: .4, expand: "always" }),
  recipe("declined", "Payment declined", "Problems", "An error the person can fix right away.",
    { type: "error", title: "Payment declined", message: "Your bank declined the $48.00 charge. Try another card.", fill: "#ffffff", iconStyle: "bold", expand: "always" }),
  recipe("offline", "Offline retry", "Problems", "A failure with one obvious next step.",
    { ...SCENARIOS.retry, fill: "#1b1b1b", iconStyle: "duo" }),
  recipe("storage", "Storage warning", "Problems", "A heads-up before something stops working.",
    { type: "warning", title: "Storage almost full", message: "9.6 of 10 GB used. Uploads pause at the limit.", fill: "#fff4d6", iconStyle: "illustrated", expand: "always" }),
  recipe("trash", "Undo delete", "Actions", "A destructive action that can still be taken back. It waits until dismissed.",
    { ...SCENARIOS.undo, duration: null, fill: "#1b1b1b" }),
  recipe("draft", "Draft replaced", "Actions", "Someone else's change won, and yours can come back.",
    { ...SCENARIOS.restore, fill: "#e4e7ec", iconStyle: "glassy", expand: "always", backdrop: "vivid" }),
  recipe("invoice", "Invoice sent", "Actions", "Done, with a way to look at the result.",
    { ...SCENARIOS.view, fill: "#ffffff", iconStyle: "3d", expand: "always" }),
  recipe("upload", "Upload", "Progress", "Work with measured progress, settling into done or failed.",
    { type: "upload", title: "Uploading photo.png", message: "6.4 MB going to Q4 Launch.", fill: "#16324f", iconStyle: "fill", backdrop: "dark" }),
  recipe("deploy", "Deploy", "Progress", "A promise: loading until it resolves or rejects.",
    { type: "promise", title: "Publishing site", message: "Building 24 pages.", fill: "#1b1b1b", iconStyle: "gestalt" }),
  recipe("message", "New message", "Updates", "Something arrived. The bell says it isn't a status.",
    { type: "info", title: "Maya sent a message", message: "“Can you look at the hero copy before 3?”", glyph: "bell", cue: "message", fill: "#3b63e0", iconStyle: "duo", expand: "hover" }),
  recipe("export", "Export ready", "Updates", "A background job finished while the person worked.",
    { ...SCENARIOS.open, fill: "#f6e7ff", iconStyle: "clay", expand: "always", position: "bottom-right" }),
];
const GROUPS = ["All", ...new Set(RECIPES.map(r => r.group))];
const kindOf = c => c.type === "promise" || c.type === "upload" ? "loading" : c.type;
const propsOf = (c, narrow) => ({
  position: c.position, fill: c.fill, iconStyle: c.iconStyle, expand: c.expand, sound: c.sound, volume: c.volume, haptics: c.haptics,
  // On a phone the real screen is the stage: clear the nav above and the recipe bar below.
  ...(narrow && { offset: { top: 80, bottom: 92 } }),
});

// A still of the toast's pill for the card: the package's own icon on the recipe's fill.
const Pill = ({ c }) => html`
  <span class="mini-pill" aria-hidden="true" style=${{ "--pf": c.fill, "--pi": inkFor(c.fill) }}>
    <span class="tastie-signal" data-icon=${c.iconStyle} style=${{ "--signal": SIGNALS[c.glyph === "bell" ? "message" : kindOf(c)] }}>
      ${statusIcon(c.glyph === "bell" ? "bell" : kindOf(c), c.iconStyle)}
    </span>
    <span class="mini-title">${c.title}</span>
  </span>`;

function Gallery() {
  const [group, setGroup] = useState("All");
  const [active, setActive] = useState(() => RECIPES.find(r => r.id === location.hash.slice(1)) ?? RECIPES[0]);
  const [scope, setScope] = useState(() => storage.get("tastie:scope", "component") === "call" ? "call" : "component");
  const [lang, setLang] = useState(() => storage.get("tastie:lang", "jsx"));
  const [empty, setEmpty] = useState(true);
  const frame = useRef(null);
  const narrow = useMedia("(max-width: 960px)");
  const target = () => narrow ? null : frame.current;
  const list = RECIPES.filter(r => group === "All" || r.group === group);
  const code = snippet(active.config, scope, lang);

  useEffect(() => {
    mountToaster("gallery", target(), propsOf(active.config, narrow));
    const watch = new MutationObserver(() => setEmpty(!showing(frame.current)));
    watch.observe(frame.current, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    return () => watch.disconnect();
  }, []);
  useEffect(() => storage.set("tastie:lang", lang), [lang]);

  const play = r => {
    setActive(r);
    history.replaceState(null, "", "#" + r.id);
    claim("gallery", target(), propsOf(r.config, narrow));
    setTimeout(() => fire(r.config), 0); // After the Toaster has taken this recipe's props.
  };
  const radio = (values, value, set) => event => {
    const at = values.indexOf(value);
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (at + step + values.length) % values.length;
    set(values[next]);
    const group = event.currentTarget; // React clears currentTarget once the handler returns.
    requestAnimationFrame(() => group.querySelectorAll('[role="radio"]')[next]?.focus());
  };

  const codeBlock = where => html`
        <div class=${"code " + where} data-live>
          <div class="code-bar">
            <div class="segmented" role="radiogroup" aria-label="Code to copy" onKeyDown=${radio(["call", "component"], scope, setScope)}>
              ${[["call", "Call"], ["component", "Component"]].map(([v, l]) => html`<button key=${v} type="button" role="radio" aria-checked=${scope === v} tabindex=${scope === v ? 0 : -1} onClick=${() => setScope(v)}>${l}</button>`)}
            </div>
            <div class="segmented" role="radiogroup" aria-label="Language" onKeyDown=${radio(["jsx", "tsx"], lang, setLang)}>
              ${[["jsx", "JSX"], ["tsx", "TSX"]].map(([v, l]) => html`<button key=${v} type="button" role="radio" aria-checked=${lang === v} tabindex=${lang === v ? 0 : -1} onClick=${() => setLang(v)}>${l}</button>`)}
            </div>
            <span class="code-tools">
              <button class="code-text-btn" type="button" title="Opens this recipe as a Vite project on stackblitz.com, in a new tab. It installs tastie 0.4.0 from npm."
                onClick=${() => openStackBlitz(viteProject(snippet(active.config, "component", lang), lang, `Tastie: ${active.name}`))}>StackBlitz
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 3.5h-3v9h9v-3M9 3h4v4M13 3 7.5 8.5"/></svg></button>
              <button class="code-copy" type="button" aria-label=${`Copy the ${active.name} ${scope === "call" ? "call" : "component"}`} data-copy=${code}>
                <span class="copy-icon" aria-hidden="true"><i class="ic-copy"></i><i class="ic-check"></i></span></button>
            </span>
          </div>
          <${CodeLines} code=${code} label=${`${active.name}.${lang}`} />
        </div>`;

  return html`
    <div class="gallery">
      <div class="gallery-list">
        <div class="chips" role="radiogroup" aria-label="Show recipes for" onKeyDown=${radio(GROUPS, group, setGroup)}>
          ${GROUPS.map(g => html`<button key=${g} type="button" role="radio" class="chip" aria-checked=${group === g} tabindex=${group === g ? 0 : -1}
            onClick=${() => setGroup(g)}>${g}</button>`)}
        </div>
        <ul class="recipes" aria-label="Recipes">
          ${list.map(r => html`
            <li key=${r.id}>
              <button type="button" class="recipe" aria-pressed=${active.id === r.id} onClick=${() => play(r)}>
                <span class=${"recipe-art bd-" + r.config.backdrop}><${Pill} c=${r.config} /></span>
                <span class="recipe-text"><strong>${r.name}</strong><span>${r.when}</span></span>
              </button>
            </li>`)}
        </ul>
        ${codeBlock("narrow-code")}
      </div>

      <section class="gallery-stage" aria-label=${`${active.name} preview and code`}>
        <div class="glass gallery-view">
          <div class=${"gallery-screen bd-" + active.config.backdrop}>
            <p class="stage-ghost" aria-hidden="true" style=${{ opacity: empty ? 1 : 0 }}>Press Play, or pick another recipe.</p>
            <div class="toast-frame" ref=${frame}></div>
          </div>
          <div class="gallery-meta">
            <div>
              <h2>${active.name}</h2>
              <p>${ICON_NAMES[active.config.iconStyle]} icons on ${active.config.fill} · ${active.config.position.replace("-", " ")}${active.config.duration === null ? " · stays until dismissed" : active.config.duration !== 6000 ? ` · ${active.config.duration / 1000} s` : ""}</p>
            </div>
            <div class="gallery-actions">
              <button class="btn btn-sm btn-primary" type="button" onClick=${() => play(active)}>
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5v9l7-4.5z" fill="currentColor" stroke="none"/></svg>Play</button>
              <a class="btn btn-sm btn-glass" href=${`/?t=${encodeConfig(active.config)}#try`}>Customize</a>
            </div>
          </div>
        </div>
        ${codeBlock("wide-code")}
      </section>
    </div>`;
}

createRoot(document.getElementById("gallery")).render(html`<${Gallery} />`);
