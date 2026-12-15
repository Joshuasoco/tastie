// Studio: deeper tools around one live toast. Everything it exports uses Tastie 0.4.0's public API, or says plainly
// that it is plain Web Audio or CSS for your own code.
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { toastCues, createToastAudio } from "/tastie/audio.js";
import {
  html, tastie, claim, mountToaster, usePrefs, fire, snippet, CodeLines, sanitize, encodeConfig, decodeConfig, shareUrl, inkFor, contrast,
  hexColor, ICON_STYLES, ICON_NAMES, POSITIONS, FILLS, DEFAULTS, TYPES, DOTS,
} from "/kit.js";
import { storage, announce, copyText } from "/site.js";
import { qrSvg } from "/qr.js";

const copyIcon = html`<span class="copy-icon" aria-hidden="true"><i class="ic-copy"></i><i class="ic-check"></i></span>`;
const playIcon = html`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5v9l7-4.5z" fill="currentColor" stroke="none"/></svg>`;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const num = (v, lo, hi, fallback) => Number.isFinite(Number(v)) && v !== "" ? clamp(Math.round(Number(v)), lo, hi) : fallback;
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// --- One stage per tool; the page's single Toaster follows it -----------------------------------------------------

const baseProps = { position: "top-center", expand: "always", haptics: true, volume: .8 };
function useStage(props = baseProps) {
  const frame = useRef(null);
  const key = JSON.stringify(props);
  useEffect(() => { if (frame.current) claim("studio", frame.current, props); }, [key]);
  const run = (fn, override) => {
    claim("studio", frame.current, override ?? props);
    setTimeout(fn, 0); // After the Toaster has its props.
  };
  return [frame, run];
}
function Screen({ frame, height = 300, children }) {
  usePrefs();
  const dark = document.documentElement.dataset.theme === "dark";
  return html`
    <div class="tool-stage glass">
      <div class=${"stage-screen " + (dark ? "bd-dark" : "bd-light")} style=${{ height: height + "px" }}>
        ${children}
        <div class="toast-frame" ref=${frame}></div>
      </div>
    </div>`;
}
function Code({ code, file, label }) {
  return html`
    <div class="code" data-live>
      <div class="code-bar"><span class="fw-file">${file}</span>
        <span class="code-tools"><button class="code-copy" type="button" aria-label=${label ?? `Copy ${file}`} data-copy=${code}>${copyIcon}</button></span></div>
      <${CodeLines} code=${code} label=${file} />
    </div>`;
}
const Head = ({ title, children }) => html`<header class="tool-head"><h2 id="tool-title" tabindex="-1">${title}</h2><p>${children}</p></header>`;
const Prototype = ({ children }) => html`<p class="callout proposal prototype-note"><span><strong>Prototype.</strong> ${children}</span></p>`;
function Segmented({ label, value, options, onChange }) {
  const keys = event => {
    const at = options.findIndex(o => o[0] === value);
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (at + step + options.length) % options.length;
    onChange(options[next][0]);
    const group = event.currentTarget; // React clears currentTarget once the handler returns.
    requestAnimationFrame(() => group.querySelectorAll('[role="radio"]')[next]?.focus());
  };
  return html`<div class="segmented" role="radiogroup" aria-label=${label} onKeyDown=${keys}>
    ${options.map(([v, l]) => html`<button key=${v} type="button" role="radio" aria-checked=${value === v} tabindex=${value === v ? 0 : -1} onClick=${() => onChange(v)}>${l}</button>`)}
  </div>`;
}
function useStored(key, clean, fallback) {
  const [value, setValue] = useState(() => clean(storage.get(key, null)) ?? fallback);
  useEffect(() => storage.set(key, value), [key, JSON.stringify(value)]);
  return [value, setValue];
}

// --- 1. Timeline -----------------------------------------------------------------------------------------------------

const ACTS = {
  loading: "Start loading", progress: "Progress %", update: "Change title", success: "Succeed", error: "Fail",
  info: "New info", warning: "New warning", dismiss: "Dismiss",
};
const actColor = { loading: "#8a8a8a", progress: "#3563c9", update: "#3563c9", success: "#268157", error: "#be354a", info: "#3563c9", warning: "#a8620a", dismiss: "#8a8a8a" };
const startSteps = [
  { at: 0, act: "loading", value: "Exporting video" },
  { at: 500, act: "progress", value: "25" },
  { at: 1000, act: "progress", value: "60" },
  { at: 1400, act: "update", value: "Encoding audio" },
  { at: 1900, act: "progress", value: "90" },
  { at: 2400, act: "success", value: "Export ready" },
];
const cleanSteps = raw => Array.isArray(raw) && raw.length
  ? raw.slice(0, 12).flatMap(s => s && ACTS[s.act] ? [{ at: num(s.at, 0, 20000, 0), act: s.act, value: typeof s.value === "string" ? s.value.slice(0, 60) : "" }] : [])
  : null;
const percent = v => clamp(Math.round(Number(v) || 0), 0, 100);

function Timeline() {
  const [steps, setSteps] = useStored("tastie:timeline", cleanSteps, startSteps);
  const [now, setNow] = useState(-1);
  const timers = useRef([]);
  const raf = useRef(0);
  const [frame, run] = useStage();
  const sorted = [...steps].map((s, i) => ({ ...s, i })).sort((a, b) => a.at - b.at);
  const total = Math.max(1000, ...steps.map(s => s.at)) + 800;
  const stop = () => { timers.current.forEach(clearTimeout); timers.current = []; cancelAnimationFrame(raf.current); setNow(-1); };
  useEffect(() => stop, []);

  const play = () => {
    stop();
    run(() => {
      let id;
      for (const s of sorted) {
        timers.current.push(setTimeout(() => {
          if (reduceMotion()) setNow(s.at); // No moving playhead; the current step still lights up.
          if (s.act === "loading") id = tastie.loading(s.value || "Working");
          else if (s.act === "progress") tastie.progress(id, percent(s.value));
          else if (s.act === "update") tastie.update(id, { title: s.value || "Working" });
          else if (s.act === "success" || s.act === "error") tastie.settle(id, s.act, s.value || (s.act === "success" ? "Done" : "Failed"));
          else if (s.act === "dismiss") tastie.dismiss(id);
          else id = tastie[s.act](s.value || "Heads up");
        }, s.at));
      }
      timers.current.push(setTimeout(() => setNow(-1), total));
      const t0 = performance.now();
      const tick = () => {
        const t = performance.now() - t0;
        if (t >= total) return;
        setNow(t);
        raf.current = requestAnimationFrame(tick);
      };
      if (!reduceMotion()) raf.current = requestAnimationFrame(tick);
    });
  };
  const edit = (i, patch) => setSteps(list => list.map((s, j) => j === i ? { ...s, ...patch } : s));
  const add = () => setSteps(list => list.length >= 12 ? list : [...list, { at: Math.max(0, ...list.map(s => s.at)) + 500, act: "info", value: "One more thing" }]);
  const remove = i => setSteps(list => list.filter((_, j) => j !== i));
  const current = now < 0 ? -1 : sorted.filter(s => s.at <= now).at(-1)?.i ?? -1;

  const line = s => {
    const v = JSON.stringify(s.value || "");
    switch (s.act) {
      case "loading": return `at(${s.at}, () => { id = tastie.loading(${v}); });`;
      case "progress": return `at(${s.at}, () => tastie.progress(id, ${percent(s.value)}));`;
      case "update": return `at(${s.at}, () => tastie.update(id, { title: ${v} }));`;
      case "success": case "error": return `at(${s.at}, () => tastie.settle(id, "${s.act}", ${v}));`;
      case "dismiss": return `at(${s.at}, () => tastie.dismiss(id));`;
      default: return `at(${s.at}, () => { id = tastie.${s.act}(${v}); });`;
    }
  };
  const code = `import { tastie } from "tastie";

export function playTimeline() {
  let id;
  const at = (ms, step) => setTimeout(step, ms);

${sorted.map(s => "  " + line(s)).join("\n")}
}`;
  return html`
    <${Head} title="Timeline">Plan a toast's whole life: when it starts, how far it gets, what it says on the way, and how it ends. Each step is one Tastie call.<//>
    <div class="tool-grid">
      <div class="app-stack">
        <${Screen} frame=${frame} />
        <div class="panel-card glass">
          <div class="ruler" aria-hidden="true">
            ${steps.map((s, i) => html`<i key=${i} style=${{ left: (s.at / total * 100) + "%", "--c": actColor[s.act] }}></i>`)}
            ${now >= 0 && html`<b style=${{ left: Math.min(100, now / total * 100) + "%" }}></b>`}
            ${[0, .25, .5, .75].map(f => html`<span key=${f} style=${{ left: (f * 100 + 2) + "%" }}>${Math.round(total * f / 100) / 10}s</span>`)}
          </div>
          <div class="track" role="list" aria-label="Steps">
            ${steps.map((s, i) => html`
              <div class=${"step" + (current === i ? " is-now" : "")} role="listitem" key=${i}>
                <span class="step-n">${i + 1}</span>
                <span class="step-fields">
                  <span class="select"><select aria-label=${`Step ${i + 1} action`} value=${s.act} onChange=${e => edit(i, { act: e.target.value, value: e.target.value === "progress" ? "50" : s.act === "progress" ? "" : s.value })}>
                    ${Object.entries(ACTS).map(([k, l]) => html`<option key=${k} value=${k}>${l}</option>`)}
                  </select></span>
                  <input class="text" type="number" inputmode="numeric" min="0" max="20000" step="100" value=${s.at} aria-label=${`Step ${i + 1} time in milliseconds`}
                    onChange=${e => edit(i, { at: num(e.target.value, 0, 20000, s.at) })} />
                  ${s.act === "dismiss" ? html`<span></span>` : html`<input class="text" type=${s.act === "progress" ? "number" : "text"} maxlength="60" min="0" max="100" value=${s.value}
                    aria-label=${`Step ${i + 1} ${s.act === "progress" ? "percent" : "title"}`} onInput=${e => edit(i, { value: e.target.value })} />`}
                </span>
                <button class="icon-btn" type="button" aria-label=${`Remove step ${i + 1}`} disabled=${steps.length < 2} onClick=${() => remove(i)}>
                  <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 6 8 8m0-8-8 8"/></svg></button>
              </div>`)}
          </div>
          <div class="app-actions">
            <button class="btn btn-sm btn-primary" type="button" onClick=${play}>${playIcon}Play timeline</button>
            <button class="btn btn-sm btn-plain" type="button" disabled=${steps.length >= 12} onClick=${add}>Add step</button>
            <button class="btn btn-sm btn-plain" type="button" onClick=${() => { stop(); setSteps(startSteps); announce("Timeline reset"); }}>Reset</button>
          </div>
          <p class="hint">Steps run in time order. Progress, title changes, settling and dismissing act on the toast the latest start made; each returns false once that toast is gone.</p>
        </div>
      </div>
      <${Code} code=${code} file="timeline.js" />
    </div>`;
}

// --- 2. Sound ------------------------------------------------------------------------------------------------------------

const WAVES = [["sine", "Sine"], ["triangle", "Triangle"], ["square", "Square"], ["sawtooth", "Saw"]];
const cleanSound = raw => {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.notes) || !raw.notes.length) return null;
  const notes = raw.notes.slice(0, 6).flatMap(n => Array.isArray(n) ? [[num(n[0], 0, 800, 0), num(n[1], 80, 2000, 440), num(n[2], 20, 800, 100)]] : []);
  return notes.length ? { base: toastCues[raw.base] ? raw.base : "success", wave: WAVES.some(w => w[0] === raw.wave) ? raw.wave : "sine", notes } : null;
};
const fromCue = name => ({ base: name, wave: toastCues[name].wave, notes: toastCues[name].notes.map(n => [...n]) });
const original = createToastAudio();
const kindFor = { success: "success", restored: "success", error: "error", retry: "error", warning: "warning", message: "info", loading: "info", delete: "info" };

function Sound() {
  const [sound, setSound] = useStored("tastie:sound", cleanSound, fromCue("success"));
  const [volume, setVolume] = useState(.8);
  const { sound: siteSound } = usePrefs();
  const [frame, run] = useStage();
  const custom = useMemo(() => createToastAudio({ mine: { wave: sound.wave, notes: sound.notes } }), [JSON.stringify(sound)]);
  useEffect(() => () => custom.close(), [custom]);
  const play = () => { if (siteSound) custom.play("mine", volume); };
  const withToast = () => run(() => {
    tastie[kindFor[sound.base]]({ title: "Saved with your sound", message: "Tastie's cue is off; yours plays beside it.", sound: false });
    play();
  });
  const setNote = (i, at, v) => setSound(s => ({ ...s, notes: s.notes.map((n, j) => j === i ? n.map((x, k) => k === at ? v : x) : n) }));
  const end = Math.max(300, ...sound.notes.map(([d, , l]) => d + l));
  // Pitch spans this cue's own range, a few semitones either side, so small steps still read as steps.
  const lo = Math.log2(Math.min(...sound.notes.map(n => n[1]))) - .3, hi = Math.log2(Math.max(...sound.notes.map(n => n[1]))) + .3;
  const y = hz => 86 - (Math.log2(hz) - lo) / (hi - lo) * 72;
  const code = `// A standalone chime in plain Web Audio. Tastie 0.4.0 has no custom-sound option,
// so turn off Tastie's cue on the toast and play this beside it.
const NOTES = ${JSON.stringify(sound.notes).replace(/\],\[/g, "], [")}; // [delay ms, pitch Hz, length ms]
let context;

export function playChime(volume = 1) {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  context ??= new Audio();
  void context.resume();
  const mix = context.createGain();
  mix.gain.value = 0.26 * volume;
  mix.connect(context.destination);
  const start = context.currentTime + 0.006;
  for (const [delay, pitch, length] of NOTES) {
    const tone = context.createOscillator();
    const envelope = context.createGain();
    const onset = start + delay / 1000;
    const end = onset + length / 1000;
    tone.type = "${sound.wave}";
    tone.frequency.value = pitch;
    tone.detune.value = 100; // Tastie's cues sit a semitone above their written pitch.
    envelope.gain.setValueAtTime(0.001, onset);
    envelope.gain.exponentialRampToValueAtTime(0.23, onset + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.001, end);
    tone.connect(envelope).connect(mix);
    tone.start(onset);
    tone.stop(end);
  }
}

// In your app:
// tastie.${kindFor[sound.base]}({ title: "Saved", sound: false });
// playChime();`;
  return html`
    <${Head} title="Sound">Start from one of Tastie's eight cues and reshape it: the wave, and each note's timing, pitch and length.<//>
    <${Prototype}>Tastie 0.4.0 plays only its own cues. This exports a small Web Audio function; set <code>sound: false</code> on the toast and call it beside the toast.<//>
    <div class="tool-grid">
      <div class="app-stack">
        <${Screen} frame=${frame} height=${220} />
        <div class="panel-card glass">
          <div class="field"><span class="group-title" id="base-label">Start from</span>
            <div class="cue-pick" role="group" aria-labelledby="base-label">
              ${Object.keys(toastCues).map(name => html`<button key=${name} type="button" class="chip" aria-pressed=${sound.base === name}
                onClick=${() => { setSound(fromCue(name)); if (siteSound) original.play(name, volume); }}>${name[0].toUpperCase() + name.slice(1)}</button>`)}
            </div>
          </div>
          <svg class="wave" viewBox="0 0 600 100" preserveAspectRatio="none" role="img" aria-label=${`Piano roll: ${sound.notes.length} notes over ${end} milliseconds`}>
            ${sound.notes.map(([d, hz, l], i) => html`<rect key=${i} x=${d / end * 600} y=${y(hz) - 5} width=${Math.max(6, l / end * 600)} height="10" rx="5" fill=${DOTS[kindFor[sound.base]] ?? "#3563c9"} />`)}
          </svg>
          <${Segmented} label="Wave" value=${sound.wave} options=${WAVES} onChange=${wave => setSound(s => ({ ...s, wave }))} />
          <div class="notes">
            <div class="note-row note-head" aria-hidden="true"><span></span><span>Delay ms</span><span>Pitch Hz</span><span>Length ms</span><span></span></div>
            ${sound.notes.map((n, i) => html`
              <div class="note-row" key=${i}>
                <span class="step-n">${i + 1}</span>
                <input class="text" type="number" min="0" max="800" step="5" value=${n[0]} aria-label=${`Note ${i + 1} delay in milliseconds`} onChange=${e => setNote(i, 0, num(e.target.value, 0, 800, n[0]))} />
                <input class="text" type="number" min="80" max="2000" step="1" value=${n[1]} aria-label=${`Note ${i + 1} pitch in hertz`} onChange=${e => setNote(i, 1, num(e.target.value, 80, 2000, n[1]))} />
                <input class="text" type="number" min="20" max="800" step="5" value=${n[2]} aria-label=${`Note ${i + 1} length in milliseconds`} onChange=${e => setNote(i, 2, num(e.target.value, 20, 800, n[2]))} />
                <button class="icon-btn" type="button" aria-label=${`Remove note ${i + 1}`} disabled=${sound.notes.length < 2}
                  onClick=${() => setSound(s => ({ ...s, notes: s.notes.filter((_, j) => j !== i) }))}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 6 8 8m0-8-8 8"/></svg></button>
              </div>`)}
          </div>
          <label class="field"><span class="label">Volume <output>${Math.round(volume * 100)}</output></span>
            <input type="range" min="0" max="1" step="0.05" value=${volume} style=${{ "--v": volume }} onInput=${e => setVolume(Number(e.target.value))} /></label>
          ${!siteSound && html`<p class="hint is-bad">Sound is off for this site. <button class="link" type="button" data-open-display>Turn it on</button></p>`}
          <div class="app-actions">
            <button class="btn btn-sm btn-primary" type="button" onClick=${play}>${playIcon}Play</button>
            <button class="btn btn-sm btn-glass" type="button" onClick=${withToast}>Play with a toast</button>
            <button class="btn btn-sm btn-plain" type="button" disabled=${sound.notes.length >= 6}
              onClick=${() => setSound(s => ({ ...s, notes: [...s.notes, [Math.min(800, (s.notes.at(-1)?.[0] ?? 0) + 90), 659, 120]] }))}>Add note</button>
            <button class="btn btn-sm btn-plain" type="button" onClick=${() => setSound(fromCue(sound.base))}>Reset</button>
          </div>
        </div>
      </div>
      <${Code} code=${code} file="chime.js" />
    </div>`;
}

// --- 3. Motion -----------------------------------------------------------------------------------------------------------

// Tastie 0.4.0's arrival easing, from its stylesheet, for comparison.
const TASTIE_SPRING = [0, 0.0355, 0.122, 0.2354, 0.3583, 0.4793, 0.5909, 0.6893, 0.7727, 0.841, 0.8951, 0.9366, 0.9673, 0.9891, 1.0037, 1.0128, 1.0177, 1.0197, 1.0197, 1.0184, 1.0163, 1.0139, 1.0115, 1.0091, 1];
function spring({ stiffness, damping, mass }) {
  let x = 0, v = 0, t = 0;
  const dt = 1 / 1000, samples = [];
  let settled = 0;
  while (t < 3) {
    const a = (-stiffness * (x - 1) - damping * v) / mass;
    v += a * dt;
    x += v * dt;
    t += dt;
    samples.push(x);
    if (Math.abs(x - 1) < .002 && Math.abs(v) < .01) { if (!settled) settled = t; } else settled = 0;
    if (settled && t - settled > .05) break;
  }
  const duration = Math.round(samples.length);
  const points = Array.from({ length: 31 }, (_, i) => samples[Math.min(samples.length - 1, Math.round(i / 30 * (samples.length - 1)))]);
  points[30] = 1;
  return { duration, points, overshoot: Math.max(0, Math.max(...samples) - 1) };
}
const linear = points => `linear(${points.map(p => +p.toFixed(4)).join(", ")})`;
const cleanMotion = raw => raw && typeof raw === "object" ? { stiffness: num(raw.stiffness, 60, 500, 170), damping: num(raw.damping, 6, 60, 22), mass: clamp(Number(raw.mass) || 1, .5, 3) } : null;

function Motion() {
  const [m, setM] = useStored("tastie:motion", cleanMotion, { stiffness: 170, damping: 22, mass: 1 });
  const pill = useRef(null);
  const s = useMemo(() => spring(m), [m.stiffness, m.damping, m.mass]);
  const path = pts => pts.map((p, i) => `${i ? "L" : "M"}${(i / (pts.length - 1) * 580 + 10).toFixed(1)} ${(100 - p * 70).toFixed(1)}`).join(" ");
  const replay = () => {
    const el = pill.current;
    if (!el || reduceMotion()) return;
    const easing = CSS.supports("animation-timing-function", "linear(0, 1)") ? linear(s.points) : "cubic-bezier(.22, 1, .36, 1)";
    el.animate([{ transform: "translateY(-160%) scale(.9)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: s.duration, easing });
  };
  useEffect(replay, [s]);
  const css = `/* Spring: stiffness ${m.stiffness}, damping ${m.damping}, mass ${m.mass}.
   Settles in ${s.duration} ms with ${Math.round(s.overshoot * 1000) / 10}% overshoot. */
:root {
  --my-spring: ${linear(s.points)};
  --my-spring-duration: ${s.duration}ms;
}

.panel-enter {
  animation: panel-in var(--my-spring-duration) var(--my-spring) both;
}

@media (prefers-reduced-motion: reduce) {
  .panel-enter { animation: none; }
}`;
  const slider = (key, label, min, max, step) => html`
    <label class="field"><span class="label">${label} <output>${m[key]}</output></span>
      <input type="range" min=${min} max=${max} step=${step} value=${m[key]} style=${{ "--v": (m[key] - min) / (max - min) }}
        onInput=${e => setM({ ...m, [key]: Number(e.target.value) })} /></label>`;
  return html`
    <${Head} title="Motion">Shape a spring by feel: stiffness for speed, damping for bounce, mass for weight. The dashed line is the spring Tastie 0.4.0 arrives with.<//>
    <${Prototype}>Tastie 0.4.0 has no motion option, so this doesn't change its toasts. It exports a CSS <code>linear()</code> easing for your own interface, and the values a future option could take.<//>
    <div class="tool-grid">
      <div class="app-stack">
        <div class="tool-stage glass">
          <div class="motion-stage" onClick=${replay}>
            <div class="motion-pill" ref=${pill}><i></i>Changes saved</div>
          </div>
        </div>
        <div class="panel-card glass">
          <svg class="curve" viewBox="0 0 600 120" role="img" aria-label=${`Easing curve. Settles in ${s.duration} milliseconds.`}>
            <path d="M10 30H590" stroke="var(--sep-strong)" stroke-dasharray="2 4" fill="none" />
            <path d=${path(TASTIE_SPRING)} stroke="var(--label-3)" stroke-width="2" stroke-dasharray="6 5" fill="none" />
            <path d=${path(s.points)} stroke="var(--tint)" stroke-width="2.5" fill="none" stroke-linecap="round" />
          </svg>
          <div class="stress-stats">
            <div class="stat"><b>${s.duration} ms</b><span>to settle</span></div>
            <div class="stat"><b>${Math.round(s.overshoot * 1000) / 10}%</b><span>overshoot</span></div>
            <div class="stat"><b>600 ms</b><span>Tastie's arrival</span></div>
          </div>
          ${slider("stiffness", "Stiffness", 60, 500, 5)}
          ${slider("damping", "Damping", 6, 60, 1)}
          ${slider("mass", "Mass", .5, 3, .1)}
          <div class="app-actions">
            <button class="btn btn-sm btn-primary" type="button" onClick=${replay} disabled=${reduceMotion()}>${playIcon}Replay</button>
            <button class="btn btn-sm btn-plain" type="button" onClick=${() => setM({ stiffness: 170, damping: 22, mass: 1 })}>Reset</button>
          </div>
          ${reduceMotion() && html`<p class="hint">Reduce motion is on, so the preview stays still. The curve and numbers still update.</p>`}
        </div>
      </div>
      <${Code} code=${css} file="spring.css" />
    </div>`;
}

// --- 4. Theme and brand palette ------------------------------------------------------------------------------------

const KINDS = ["success", "error", "warning", "info", "loading"];
const mix = (a, b, t) => "#" + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
const SCHEMES = {
  brand: { name: "Brand", make: b => Object.fromEntries(KINDS.map(k => [k, b])) },
  deep: { name: "Deep", make: b => Object.fromEntries(KINDS.map(k => [k, mix(b, "#000000", .62)])) },
  tint: { name: "Tinted", make: b => Object.fromEntries(KINDS.map(k => [k, mix(b, "#ffffff", .86)])) },
  status: { name: "Status tints", make: b => ({ success: mix("#268157", "#ffffff", .86), error: mix("#be354a", "#ffffff", .88), warning: mix("#a8620a", "#ffffff", .86), info: mix(b, "#ffffff", .86), loading: mix(b, "#ffffff", .92) }) },
};
const cleanTheme = raw => raw && typeof raw === "object" && raw.fills ? {
  brand: hexColor(raw.brand) ?? "#ef4520",
  iconStyle: ICON_STYLES.includes(raw.iconStyle) ? raw.iconStyle : "duo",
  fills: Object.fromEntries(KINDS.map(k => [k, hexColor(raw.fills[k]) ?? "#1b1b1b"])),
} : null;
const sample = { success: "Changes saved", error: "Payment declined", warning: "Storage almost full", info: "3 new comments", loading: "Publishing site" };

function Theme() {
  const [t, setT] = useStored("tastie:theme", cleanTheme, { brand: "#ef4520", iconStyle: "duo", fills: SCHEMES.status.make("#ef4520") });
  const [brandText, setBrandText] = useState(t.brand);
  const [frame, run] = useStage({ ...baseProps, iconStyle: t.iconStyle });
  const setFill = (k, v) => { const c = hexColor(v); if (c) setT({ ...t, fills: { ...t.fills, [k]: c } }); };
  const show = k => run(() => {
    if (k === "loading") {
      const id = tastie.loading({ title: sample.loading, fill: t.fills.loading });
      setTimeout(() => tastie.settle(id, "success", { title: "Site is live", fill: t.fills.success }), 1400);
    } else tastie[k]({ title: sample[k], message: "Previewing your theme.", fill: t.fills[k] });
  });
  const code = `import { tastie } from "tastie";

// One fill per kind of moment. Tastie picks black or white text for each.
const fills = ${JSON.stringify(t.fills, null, 2).replace(/"(\w+)":/g, "$1:")};

const themed = (kind, input) =>
  tastie[kind](typeof input === "string" ? { title: input, fill: fills[kind] } : { fill: fills[kind], ...input });

export const toast = {
  success: input => themed("success", input),
  error: input => themed("error", input),
  warning: input => themed("warning", input),
  info: input => themed("info", input),
  loading: input => themed("loading", input),
  // A settled toast keeps its loading fill unless you pass the new one.
  settle: (id, kind, input) => tastie.settle(id, kind, typeof input === "string" ? { title: input, fill: fills[kind] } : { fill: fills[kind], ...input }),
};

// At the root of your app:
// <Toaster iconStyle="${t.iconStyle}" />`;
  return html`
    <${Head} title="Theme and brand">Give each kind of toast its own fill, starting from your brand color. Tastie picks black or white text for every fill; the ratio shows how strong that contrast is.<//>
    <div class="tool-grid">
      <div class="app-stack">
        <${Screen} frame=${frame} height=${220} />
        <div class="panel-card glass">
          <div class="field">
            <span class="label" id="brand-label">Brand color</span>
            <div class="fill-row">
              <label class="custom-fill is-on" title="Pick a color"><span class="sr-only">Brand color</span>
                <input type="color" value=${t.brand} onInput=${e => { setBrandText(e.target.value); setT({ ...t, brand: e.target.value }); }} /></label>
              <label class="hex"><span class="sr-only">Brand hex</span>
                <input class="text" type="text" maxlength="7" spellcheck="false" value=${brandText} aria-invalid=${!hexColor(brandText)}
                  onInput=${e => { setBrandText(e.target.value); const c = hexColor(e.target.value); if (c) setT({ ...t, brand: c }); }} /></label>
            </div>
          </div>
          <div class="field"><span class="group-title" id="scheme-label">Palettes from your brand</span>
            <div class="chips" role="group" aria-labelledby="scheme-label">
              ${Object.entries(SCHEMES).map(([id, s]) => html`<button key=${id} type="button" class="chip" onClick=${() => { setT({ ...t, fills: s.make(t.brand) }); announce(`${s.name} palette applied`); }}>${s.name}</button>`)}
            </div>
          </div>
          <div class="palette">
            ${KINDS.map(k => {
              const ratio = contrast(t.fills[k], inkFor(t.fills[k]));
              return html`<div class="palette-cell" key=${k}>
                <input type="color" value=${t.fills[k]} aria-label=${`${k} fill`} onInput=${e => setFill(k, e.target.value)} />
                <span>${k[0].toUpperCase() + k.slice(1)}</span>
                <span class=${"ratio " + (ratio >= 4.5 ? "is-ok" : "is-low")} title="Contrast of the text Tastie picks">${ratio.toFixed(1)}:1</span>
                <button class="btn btn-sm btn-plain" type="button" onClick=${() => show(k)} aria-label=${`Preview ${k}`}>${playIcon}</button>
              </div>`;
            })}
          </div>
          <label class="field"><span class="label">Icons</span>
            <span class="select"><select value=${t.iconStyle} onChange=${e => setT({ ...t, iconStyle: e.target.value })}>
              ${ICON_STYLES.map(s => html`<option key=${s} value=${s}>${ICON_NAMES[s]}</option>`)}
            </select></span></label>
          ${KINDS.some(k => contrast(t.fills[k], inkFor(t.fills[k])) < 4.5) && html`<p class="hint is-bad">A fill below 4.5:1 makes small text hard to read. Darken or lighten it.</p>`}
        </div>
      </div>
      <${Code} code=${code} file="toast.js" />
    </div>`;
}

// --- 5. Library: the playground's favorites and history, plus import and export ------------------------------------

const cleanItems = (list, max) => (Array.isArray(list) ? list : []).slice(0, max).flatMap(item => item && typeof item === "object"
  ? [{ id: String(item.id ?? Math.random()).slice(0, 24), name: typeof item.name === "string" ? item.name.slice(0, 40) : "", at: Number(item.at) || Date.now(), config: sanitize(item.config) }] : []);

function Library() {
  const [favorites, setFavorites] = useState(() => cleanItems(storage.get("tastie:favorites", []), 24));
  const [recent, setRecent] = useState(() => cleanItems(storage.get("tastie:history", []), 30));
  const [frame, run] = useStage();
  const file = useRef(null);
  const play = c => run(() => fire(c), { position: c.position, fill: c.fill, iconStyle: c.iconStyle, expand: c.expand, sound: c.sound, volume: c.volume, haptics: c.haptics });
  const save = list => { setFavorites(list); storage.set("tastie:favorites", list); };
  const exportAll = () => {
    const blob = new Blob([JSON.stringify({ tastie: 1, favorites, history: recent }, null, 2)], { type: "application/json" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "tastie-library.json" });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const importFile = async event => {
    const picked = event.target.files?.[0];
    event.target.value = "";
    if (!picked) return;
    try {
      if (picked.size > 200_000) throw new Error("That file is too large to be a Tastie library.");
      const data = JSON.parse(await picked.text());
      const items = cleanItems(data?.favorites, 24);
      if (!items.length) throw new Error("No favorites found in that file.");
      const known = new Set(favorites.map(f => JSON.stringify(f.config)));
      const fresh = items.filter(i => !known.has(JSON.stringify(i.config)));
      save([...fresh, ...favorites].slice(0, 24));
      run(() => tastie.success({ title: `Imported ${fresh.length} ${fresh.length === 1 ? "favorite" : "favorites"}`, message: fresh.length < items.length ? `${items.length - fresh.length} were already here.` : undefined }));
    } catch (error) {
      run(() => tastie.error({ title: "Couldn't import", message: error instanceof SyntaxError ? "That file isn't valid JSON." : error.message }));
    }
  };
  const row = (item, onDelete) => html`
    <li key=${item.id}>
      <span class="swatch-dot" style=${{ "--c": item.config.fill, "--s": DOTS[TYPES.find(t => t.id === item.config.type).dot] }} aria-hidden="true"><b></b></span>
      <span class="meta"><strong>${item.name || item.config.title}</strong><small>${TYPES.find(t => t.id === item.config.type).label} · ${ICON_NAMES[item.config.iconStyle]}</small></span>
      <span class="row-actions">
        <button class="mini-btn" type="button" title="Play" aria-label=${`Play ${item.name || item.config.title}`} onClick=${() => play(item.config)}>${playIcon}</button>
        <a class="mini-btn" title="Open in the playground" aria-label=${`Open ${item.name || item.config.title} in the playground`} href=${`/?t=${encodeConfig(item.config)}#try`}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.5 3 13 5.5 6 12.5H3.5V10z"/></svg></a>
        <button class="mini-btn" type="button" title="Copy code" aria-label=${`Copy code for ${item.name || item.config.title}`} data-copy=${snippet(item.config)}>${copyIcon}</button>
        ${onDelete && html`<button class="mini-btn" type="button" title="Delete" aria-label=${`Delete ${item.name || item.config.title}`} onClick=${onDelete}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5h10m-6.5 0V3h3v1.5m-5 0 .5 8.5h6l.5-8.5"/></svg></button>`}
      </span>
    </li>`;
  const empty = (what, hint) => html`<div class="empty"><strong>No ${what} yet</strong>${hint} <a class="link" href="/#try">Open the playground</a></div>`;
  return html`
    <${Head} title="Library">Every toast you saved or played in the playground, kept in this browser. Play one here, reopen it, copy its code, or move your favorites to another browser as a file.<//>
    <${Screen} frame=${frame} height=${200} />
    <div class="lib-grid">
      <div class="panel-card glass">
        <span class="group-title" id="lib-fav">Favorites · ${favorites.length}</span>
        ${favorites.length ? html`<ul class="list" aria-labelledby="lib-fav">${favorites.map(f => row(f, () => save(favorites.filter(x => x.id !== f.id))))}</ul>` : empty("favorites", "Save one from the playground's Saved tab.")}
      </div>
      <div class="panel-card glass">
        <span class="group-title" id="lib-history">Recently played · ${recent.length}</span>
        ${recent.length ? html`<ul class="list" aria-labelledby="lib-history">${recent.map(h => row(h))}</ul>` : empty("history", "Every toast you play there lands here.")}
        ${recent.length > 0 && html`<button class="btn btn-sm btn-plain" type="button" onClick=${() => { setRecent([]); storage.set("tastie:history", []); announce("History cleared"); }}>Clear history</button>`}
      </div>
    </div>
    <div class="app-actions">
      <button class="btn btn-sm btn-glass" type="button" disabled=${!favorites.length && !recent.length} onClick=${exportAll}>Export as JSON</button>
      <button class="btn btn-sm btn-glass" type="button" onClick=${() => file.current.click()}>Import favorites…</button>
      <input ref=${file} type="file" accept="application/json,.json" hidden onChange=${importFile} />
    </div>
    <p class="hint">Imported files are checked like shared links: unknown fields are dropped and every value is validated before it's saved.</p>`;
}

// --- 6. Stress test --------------------------------------------------------------------------------------------------

function Stress() {
  const [count, setCount] = useState(30);
  const [gap, setGap] = useState(60);
  const [mode, setMode] = useState("same");
  const [stats, setStats] = useState(null);
  const [log, setLog] = useState([]);
  const [running, setRunning] = useState(false);
  const stop = useRef(null);
  const [frame, run] = useStage({ ...baseProps, sound: false });
  useEffect(() => () => stop.current?.(), []);
  const start = () => run(() => {
    stop.current?.();
    setRunning(true);
    setLog([]);
    let fired = 0, falsy = 0, longest = 0, last = performance.now(), live = true, id;
    const lines = [];
    const t0 = performance.now();
    const note = text => { lines.unshift(`${String(Math.round(performance.now() - t0)).padStart(5)} ms  ${text}`); };
    const frameLoop = now => { longest = Math.max(longest, now - last); last = now; if (live) requestAnimationFrame(frameLoop); };
    requestAnimationFrame(frameLoop);
    const step = () => {
      if (!live) return;
      fired++;
      if (mode === "same") { id = tastie.info({ title: "Ping", message: "The same toast, again." }); note(`tastie.info("Ping") → ${id}`); }
      else if (mode === "different") { const k = ["success", "info", "warning", "error"][fired % 4]; id = tastie[k](`Toast ${fired}`); note(`tastie.${k}("Toast ${fired}") → ${id}`); }
      else {
        if (fired === 1) { id = tastie.loading({ title: "Processing 0 items" }); note(`tastie.loading() → ${id}`); }
        else { const ok = tastie.update(id, { title: `Processing ${fired} items` }) && tastie.progress(id, fired / count * 100); if (!ok) falsy++; note(`update + progress(${id}) → ${ok}`); }
      }
      if (fired < count) setTimeout(step, gap);
      else finish();
    };
    const finish = () => {
      if (mode === "updates") tastie.settle(id, "success", `Processed ${count} items`);
      live = false;
      setRunning(false);
      setStats({ fired, falsy, longest: Math.round(longest), ms: Math.round(performance.now() - t0) });
      setLog(lines.slice(0, 40));
      announce(`Stress test done: ${fired} calls`);
    };
    stop.current = () => { live = false; setRunning(false); };
    step();
  });
  return html`
    <${Head} title="Stress test">Fire a burst of toasts and watch what Tastie does with them. It shows one toast at a time, so bursts become a count, a replacement, or one toast changing in place.<//>
    <div class="tool-grid">
      <div class="app-stack">
        <${Screen} frame=${frame} height=${240} />
        <div class="panel-card glass">
          <${Segmented} label="Pattern" value=${mode} onChange=${setMode} options=${[["same", "Same toast"], ["different", "Different toasts"], ["updates", "One, updated"]]} />
          <p class="hint">${{ same: "Repeats bump the live toast and count up (×N), quietly.", different: "Each new toast replaces the one before it.", updates: "One loading toast changes its title and progress in place." }[mode]}</p>
          <label class="field"><span class="label">Calls <output>${count}</output></span>
            <input type="range" min="5" max="150" step="5" value=${count} style=${{ "--v": (count - 5) / 145 }} onInput=${e => setCount(Number(e.target.value))} /></label>
          <label class="field"><span class="label">Gap between calls <output>${gap} ms</output></span>
            <input type="range" min="0" max="300" step="10" value=${gap} style=${{ "--v": gap / 300 }} onInput=${e => setGap(Number(e.target.value))} /></label>
          <div class="app-actions">
            <button class="btn btn-sm btn-primary" type="button" disabled=${running} onClick=${start}>${running ? "Running…" : "Run"}</button>
            <button class="btn btn-sm btn-plain" type="button" disabled=${!running} onClick=${() => stop.current?.()}>Stop</button>
          </div>
          <p class="hint">Sound is off for the test, so a burst doesn't become a buzz.</p>
        </div>
      </div>
      <div class="panel-card glass">
        <div class="stress-stats" aria-live="polite">
          <div class="stat"><b>${stats ? stats.fired : "–"}</b><span>calls in ${stats ? stats.ms + " ms" : "–"}</span></div>
          <div class="stat"><b>${stats ? stats.longest + " ms" : "–"}</b><span>longest frame here</span></div>
          <div class="stat"><b>${stats ? stats.falsy : "–"}</b><span>calls that returned false</span></div>
        </div>
        <ol class="event-log" aria-label="Last calls, newest first">${log.length ? log.map((l, i) => html`<li key=${i}>${l}</li>`) : html`<li>Run a test to see each call and what it returned.</li>`}</ol>
        <p class="hint">The longest frame is measured on this device while the test runs. Above about 16 ms, a 60 Hz screen drops a frame.</p>
      </div>
    </div>`;
}

// --- 7. Phone preview, with a QR code to open it on a real phone ---------------------------------------------------

const PHONES = [
  { id: "island", name: "Dynamic Island", top: 59, bottom: 34 },
  { id: "notch", name: "Notch", top: 47, bottom: 34 },
  { id: "button", name: "Home button", top: 20, bottom: 0 },
  { id: "android", name: "Android", top: 24, bottom: 16 },
];
const draft = () => sanitize(storage.get("tastie:draft", null)?.config);

function Phone() {
  const [config, setConfig] = useState(draft);
  const [phone, setPhone] = useState(PHONES[0]);
  const props = { position: config.position, fill: config.fill, iconStyle: config.iconStyle, expand: config.expand, sound: config.sound, volume: config.volume, haptics: config.haptics,
    offset: Object.fromEntries(Object.entries(config.offset).filter(([, v]) => v !== null)) };
  const [frame, run] = useStage(props);
  const url = useMemo(() => shareUrl(config), [config]);
  const qr = useMemo(() => { try { return qrSvg(url); } catch { return null; } }, [url]);
  const local = /^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(location.hostname);
  return html`
    <${Head} title="Phone preview">Your playground draft on a phone-sized screen, with the safe areas a real phone adds. Then scan the code to feel it in your hand: swipe to dismiss, and haptics on Android.<//>
    <div class="phone-sim">
      <div class="view" data-edge=${config.position.startsWith("bottom") ? "bottom" : "top"}>
        <div class=${"device bd-" + (config.backdrop === "image" ? "light" : config.backdrop)} data-device="phone"
          style=${{ "--safe-top": phone.top + "px", "--safe-bottom": phone.bottom + "px", width: "390px", maxWidth: "none", margin: 0, transform: "scale(.74)", transformOrigin: config.position.startsWith("bottom") ? "bottom center" : "top center" }}>
          <div class="statusbar" aria-hidden="true" style=${{ height: phone.top + "px" }}><span>9:41</span><span>●●● ▮</span></div>
          ${phone.id === "island" && html`<span class="island" aria-hidden="true"></span>`}
          ${phone.bottom > 0 && html`<span class="homebar" aria-hidden="true"></span>`}
          <div class="toast-frame" ref=${frame}></div>
        </div>
      </div>
      <div class="app-stack">
        <div class="panel-card glass">
          <${Segmented} label="Phone" value=${phone.id} onChange=${id => setPhone(PHONES.find(p => p.id === id))} options=${PHONES.map(p => [p.id, p.name])} />
          <p class="hint">Simulated safe area: ${phone.top}px at the top, ${phone.bottom}px at the bottom. Tastie adds these on top of its offset when your page has <code>viewport-fit=cover</code>.</p>
          <label class="field"><span class="label">Position</span>
            <span class="select"><select value=${config.position} onChange=${e => setConfig({ ...config, position: e.target.value })}>
              ${POSITIONS.map(p => html`<option key=${p} value=${p}>${p.replace("-", " ")}</option>`)}
            </select></span></label>
          <div class="app-actions">
            <button class="btn btn-sm btn-primary" type="button" onClick=${() => run(() => fire(config))}>${playIcon}Play your draft</button>
            <button class="btn btn-sm btn-plain" type="button" onClick=${() => { setConfig(draft()); announce("Reloaded your playground draft"); }}>Reload draft</button>
            <a class="btn btn-sm btn-glass" href="/#try">Edit in the playground</a>
          </div>
        </div>
        ${qr && html`
          <div class="panel-card glass qr-card">
            <span dangerouslySetInnerHTML=${{ __html: qr }}></span>
            <div>
              <strong>Open on your phone</strong>
              <p class="hint">${local
                ? "This page runs on this computer's own address, so a phone can't reach it. Serve the site on your network or a public host, then scan."
                : "Point your phone's camera at the code. The link carries this toast's settings, and nothing is uploaded."}</p>
              <button class="btn btn-sm btn-plain" type="button" onClick=${e => copyText(url, e.currentTarget)}><span class="copy-label"><span>Copy link</span><span>Copied</span></span></button>
            </div>
          </div>`}
      </div>
    </div>`;
}

// --- 8. Compare: A and B take turns on one screen ------------------------------------------------------------------

const FIELDS = [["title", "Title"], ["fill", "Fill"], ["iconStyle", "Icons"], ["position", "Position"], ["expand", "Message"], ["duration", "Duration"], ["glyph", "Glyph"], ["cue", "Cue"]];
const show = (k, v) => k === "iconStyle" ? ICON_NAMES[v] : k === "duration" ? (v === null ? "Until dismissed" : v / 1000 + " s")
  : k === "expand" ? (v === "hover" ? "On hover" : "Always") : k === "position" ? v.replace("-", " ")
  : k === "glyph" || k === "cue" ? v[0].toUpperCase() + v.slice(1) : String(v);

function Compare() {
  const favorites = useMemo(() => cleanItems(storage.get("tastie:favorites", []), 24), []);
  const [a, setA] = useState(draft);
  const [b, setB] = useState(() => sanitize({ ...draft(), fill: "#ffffff", iconStyle: "linear" }));
  const [turn, setTurn] = useState(null);
  const timers = useRef([]);
  const [frame, run] = useStage();
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const propsOf = c => ({ position: c.position, fill: c.fill, iconStyle: c.iconStyle, expand: c.expand, sound: c.sound, volume: c.volume, haptics: c.haptics });
  const play = (which, c) => { setTurn(which); run(() => fire(c), propsOf(c)); };
  const alternate = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [0, 1, 2, 3].map(i => setTimeout(() => play(i % 2 ? "B" : "A", i % 2 ? b : a), i * 2200));
  };
  const keys = event => {
    if (event.target.closest("input, select, textarea") || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === "a" || event.key === "A") play("A", a);
    if (event.key === "b" || event.key === "B") play("B", b);
  };
  const source = (label, set) => html`
    <label class="field"><span class="label">${label} from</span>
      <span class="select"><select onChange=${e => { const v = e.target.value; set(v === "draft" ? draft() : favorites.find(f => f.id === v)?.config ?? draft()); }}>
        <option value="draft">Your playground draft</option>
        ${favorites.map(f => html`<option key=${f.id} value=${f.id}>${f.name || f.config.title}</option>`)}
      </select></span></label>`;
  const card = (which, c, other) => html`
    <div class="ab-card" aria-current=${turn === which ? "true" : undefined}>
      <h3><kbd>${which}</kbd>${which === "A" ? "Before" : "After"}</h3>
      <dl>${FIELDS.map(([k, l]) => html`<dt key=${k + "t"}>${l}</dt><dd key=${k} class=${JSON.stringify(c[k]) !== JSON.stringify(other[k]) ? "is-diff" : ""}>${show(k, c[k])}</dd>`)}</dl>
      <button class="btn btn-sm btn-primary" type="button" onClick=${() => play(which, c)}>${playIcon}Play ${which}</button>
    </div>`;
  return html`
    <div onKeyDown=${keys}>
      <${Head} title="Before and after">Compare two versions of a toast on the same screen. Tastie shows one toast at a time, so A and B take turns, like an A/B listening test. Press A or B to switch.<//>
      <div class="tool-grid">
        <div class="app-stack">
          <${Screen} frame=${frame} height=${240} />
          <div class="ab">${card("A", a, b)}${card("B", b, a)}</div>
          <div class="app-actions"><button class="btn btn-sm btn-glass" type="button" onClick=${alternate}>Alternate twice</button></div>
        </div>
        <div class="panel-card glass">
          ${source("A", setA)}
          ${source("B", setB)}
          <span class="group-title">Quick changes to B</span>
          <div class="swatches" role="group" aria-label="B fill">
            ${FILLS.map(f => html`<button key=${f.value} type="button" class="swatch" aria-pressed=${b.fill === f.value} aria-label=${f.name} title=${f.name} style=${{ "--c": f.value }}
              onClick=${() => setB({ ...b, fill: f.value })}></button>`)}
          </div>
          <label class="field"><span class="label">B icons</span>
            <span class="select"><select value=${b.iconStyle} onChange=${e => setB({ ...b, iconStyle: e.target.value })}>
              ${ICON_STYLES.map(s => html`<option key=${s} value=${s}>${ICON_NAMES[s]}</option>`)}</select></span></label>
          <label class="field"><span class="label">B position</span>
            <span class="select"><select value=${b.position} onChange=${e => setB({ ...b, position: e.target.value })}>
              ${POSITIONS.map(p => html`<option key=${p} value=${p}>${p.replace("-", " ")}</option>`)}</select></span></label>
          <div class="app-actions">
            <a class="btn btn-sm btn-glass" href=${`/?t=${encodeConfig(b)}#try`}>Open B in the playground</a>
            <button class="btn btn-sm btn-plain" type="button" data-copy=${snippet(b)}><span class="copy-label"><span>Copy B's code</span><span>Copied</span></span></button>
          </div>
        </div>
      </div>
    </div>`;
}

// --- Shell -----------------------------------------------------------------------------------------------------------

const TOOLS = [
  { id: "timeline", name: "Timeline", sub: "A toast's whole life", group: "Build", Tool: Timeline },
  { id: "theme", name: "Theme", sub: "Fills from your brand", group: "Build", Tool: Theme },
  { id: "sound", name: "Sound", sub: "Reshape a cue", group: "Build", Tool: Sound },
  { id: "motion", name: "Motion", sub: "Spring by feel", group: "Build", Tool: Motion },
  { id: "compare", name: "Compare", sub: "Before and after", group: "Check", Tool: Compare },
  { id: "mobile", name: "Phone", sub: "Safe areas and QR", group: "Check", Tool: Phone },
  { id: "stress", name: "Stress test", sub: "Bursts and repeats", group: "Check", Tool: Stress },
  { id: "library", name: "Library", sub: "Favorites and history", group: "Keep", Tool: Library },
];
const fromHash = () => TOOLS.find(t => t.id === location.hash.slice(1)) ?? TOOLS[0];

function Studio() {
  const [tool, setTool] = useState(fromHash);
  useEffect(() => {
    const onHash = () => {
      const next = fromHash();
      tastie.dismiss(); // A tool's toast doesn't follow you into the next one.
      setTool(next);
      requestAnimationFrame(() => document.getElementById("tool-title")?.focus({ preventScroll: true }));
    };
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => { document.title = `${tool.name} — Studio — Tastie`; }, [tool]);
  const links = TOOLS.flatMap((t, i) => [
    ...(t.group !== TOOLS[i - 1]?.group ? [html`<span class="nav-group" key=${"g-" + t.group} aria-hidden="true">${t.group}</span>`] : []),
    html`<a key=${t.id} href=${"#" + t.id} aria-current=${tool === t ? "page" : undefined}>${t.name}<small>${t.sub}</small></a>`,
  ]);
  return html`
    <div class="studio">
      <nav class="studio-nav glass" aria-label="Studio tools">${links}</nav>
      <section class="tool" aria-labelledby="tool-title" key=${tool.id}><${tool.Tool} /></section>
    </div>`;
}

mountToaster("studio", null, baseProps);
createRoot(document.getElementById("studio")).render(html`<${Studio} />`);
