import { createElement, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import htm from "htm";
import { tastie, Toaster } from "../tastie/index.js";
import { createToastAudio } from "../tastie/audio.js";

const html = htm.bind(createElement);
const signal = { success: "#268157", error: "#be354a", warning: "#a8620a", info: "#3563c9", loading: "#8a8a8a", delete: "#8a8a8a" };
const fire = kind => dispatchEvent(new CustomEvent("tastie:fire", { detail: { color: signal[kind] } }));
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const demos = [
  { id: "success", label: "Success", dot: "success",
    run: detail => tastie.success(detail ? { title: "Changes saved", message: "Everyone on the project can see v12." } : "Changes saved") },
  { id: "error", label: "Error", dot: "error",
    run: detail => tastie.error(detail ? { title: "Payment declined", message: "Your card was declined. Try another one." } : "Payment declined") },
  { id: "info", label: "Info", dot: "info",
    run: detail => tastie.info(detail ? { title: "3 new comments", message: "Maya left feedback on hero-v4.fig." } : "3 new comments") },
  { id: "warning", label: "Warning", dot: "warning",
    run: detail => tastie.warning(detail ? { title: "Storage almost full", message: "You've used 9.6 of 10 GB." } : "Storage almost full") },
  { id: "promise", label: "Promise", dot: "loading",
    run: detail => tastie.promise(wait(1800).then(() => ({ url: "acme.site" })), {
      loading: "Publishing site",
      success: site => detail ? { title: "Site is live", message: `Deployed to ${site.url} in 1.8s.` } : "Site is live",
      error: "Publish failed",
    }).then(() => fire("success"), () => {}) },
  { id: "upload", label: "Upload", dot: "loading",
    run: () => {
      const id = tastie.loading("Uploading photo.png");
      let percent = 0;
      const timer = setInterval(() => {
        percent += 6 + Math.random() * 14;
        if (percent < 100) {
          if (!tastie.progress(id, percent)) clearInterval(timer); // Replaced or dismissed: stop reporting.
          return;
        }
        clearInterval(timer);
        if (tastie.settle(id, "success", "Upload complete")) fire("success");
      }, 260);
    } },
  { id: "undo", label: "Undo", dot: "delete",
    run: () => tastie.info({
      title: "File moved to Trash", cue: "delete", duration: null,
      action: { label: "Undo", onClick: () => { tastie.success({ title: "File restored", cue: "restored" }); fire("success"); } },
    }) },
  { id: "dismiss", label: "Dismiss", dot: null, run: () => tastie.dismiss() },
];

const positions = ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"];
const fills = [
  { value: "#1b1b1b", name: "Charcoal" },
  { value: "#ffffff", name: "White" },
  { value: "#f1e4c8", name: "Butter" },
  { value: "#2f4ad8", name: "Cobalt" },
  { value: "#e2553b", name: "Tomato" },
];

function Playground() {
  const [position, setPosition] = useState("top-right");
  const [fill, setFill] = useState("#1b1b1b");
  const [sound, setSound] = useState(true);
  const [volume, setVolume] = useState(0.6);
  const [detail, setDetail] = useState(true);
  const [active, setActive] = useState(null);

  useEffect(() => {
    // A quiet hello: browsers block audio before the first interaction anyway.
    const timer = setTimeout(() => {
      tastie.info({ title: "Welcome to Tastie", message: "Fire any toast to hear it.", sound: false });
      fire("info");
    }, 900);
    return () => clearTimeout(timer);
  }, []);

  const run = demo => {
    setActive(demo.id);
    demo.run(detail);
    if (demo.dot) fire(demo.dot);
  };

  return html`
    <div class="browser">
      <div class="chrome">
        <div class="lights" aria-hidden="true"><i></i><i></i><i></i></div>
        <div class="address">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.5 7h9v6.5h-9z"/></svg>
          acme.app<span>/projects/q4-launch</span>
        </div>
        <div class="chrome-end" aria-hidden="true"></div>
      </div>

      <div class="browser-body">
        <div class="stage" aria-label="Demo app">
          <div class="app">
            <div class="app-top">
              <div class="crumbs"><b>Q4 Launch</b><span>/</span>Assets</div>
              <div class="avatars" aria-hidden="true"><i></i><i></i><i></i></div>
            </div>
            <ul class="files" aria-hidden="true">
              ${[["hero-v4.fig", "Edited 2 min ago", "fig"], ["launch-film.mp4", "1.2 GB", "vid"], ["press-kit.zip", "48 MB", "zip"], ["copy-deck.pdf", "Edited yesterday", "pdf"], ["photo.png", "6.4 MB", "img"]].map(([name, meta, type]) => html`
                <li key=${name}><span class=${"file-icon " + type}></span><span class="file-name">${name}</span><span class="file-meta">${meta}</span></li>`)}
            </ul>
          </div>
          <${Toaster} position=${position} fill=${fill} sound=${sound} volume=${volume} />
        </div>

        <aside class="inspector" aria-label="Playground controls">
          <div class="group">
            <h3>Fire a toast</h3>
            <div class="demo-grid">
              ${demos.map(demo => html`
                <button key=${demo.id} type="button" class=${"demo" + (active === demo.id ? " is-active" : "")} onClick=${() => run(demo)}>
                  ${demo.dot ? html`<i style=${{ background: signal[demo.dot] }}></i>` : html`<i class="hollow"></i>`}
                  ${demo.label}
                </button>`)}
            </div>
            <label class="switch-row">
              <span>Description</span>
              <input type="checkbox" role="switch" checked=${detail} onChange=${e => setDetail(e.target.checked)} />
            </label>
          </div>

          <div class="group">
            <h3>Position</h3>
            <div class="positions" role="radiogroup" aria-label="Toast position">
              ${positions.map(p => html`
                <button key=${p} type="button" role="radio" aria-checked=${position === p} aria-label=${p.replace("-", " ")}
                  class=${"pos " + p + (position === p ? " is-on" : "")} onClick=${() => setPosition(p)}><i></i></button>`)}
            </div>
          </div>

          <div class="group">
            <h3>Fill</h3>
            <div class="swatches" role="radiogroup" aria-label="Toast fill">
              ${fills.map(f => html`
                <button key=${f.value} type="button" role="radio" aria-checked=${fill === f.value} aria-label=${f.name} title=${f.name}
                  class=${"swatch" + (fill === f.value ? " is-on" : "")} style=${{ "--c": f.value }} onClick=${() => setFill(f.value)}></button>`)}
            </div>
          </div>

          <div class="group">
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
          </div>
        </aside>
      </div>
    </div>`;
}

createRoot(document.getElementById("playground")).render(html`<${Playground} />`);

// Hero install command: click to copy.
const command = document.querySelector(".cmd");
command.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(command.dataset.copy);
    command.classList.add("is-copied");
    setTimeout(() => command.classList.remove("is-copied"), 1400);
  } catch { /* Clipboard blocked: the command is still visible to select. */ }
});

// Sound cue strip. Notes copied from tastie/audio.js ([delay ms, Hz, length ms]) only to draw the bars.
const cueNotes = {
  success: [[0, 523, 115], [65, 659, 135], [123, 784, 180]],
  error: [[0, 294, 115], [92, 196, 175]],
  message: [[0, 880, 90], [96, 1175, 170]],
  loading: [[0, 440, 85], [72, 523, 115]],
  delete: [[0, 320, 60], [49, 185, 125]],
  restored: [[0, 392, 100], [79, 587, 125], [168, 740, 165]],
  retry: [[0, 330, 65], [77, 440, 70], [158, 587, 105]],
};
const cueColor = { success: "#268157", restored: "#268157", error: "#be354a", message: "#3563c9", loading: "#8a8a8a", delete: "#8a8a8a", retry: "#8a8a8a" };
let cueAudio;
const cues = document.querySelector(".cues");
for (const [name, notes] of Object.entries(cueNotes)) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cue";
  button.setAttribute("aria-label", `Play ${name} sound`);
  const bars = document.createElement("span");
  bars.className = "bars";
  for (const [at, hz, len] of notes) {
    const bar = document.createElement("i");
    bar.style.cssText = `--h:${Math.round((hz - 150) / 1050 * 80 + 20)}%;--c:${cueColor[name]};--at:${at}ms;--len:${len * 3}ms`;
    bars.append(bar);
  }
  button.append(bars, name[0].toUpperCase() + name.slice(1));
  button.addEventListener("click", () => {
    cueAudio ??= createToastAudio();
    void cueAudio.play(name, 0.7);
    button.classList.remove("is-playing");
    void button.offsetWidth; // Restart the bar animation on repeat clicks.
    button.classList.add("is-playing");
  });
  cues.append(button);
}
