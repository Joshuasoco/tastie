import { createElement, Fragment, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import htm from "htm";
import { tastie, Toaster } from "./tastie/index.js";
import { createToastAudio } from "./tastie/audio.js";

const html = htm.bind(createElement);
const signal = { success: "#268157", error: "#be354a", warning: "#a8620a", info: "#3563c9", loading: "#8a8a8a", delete: "#8a8a8a" };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// Writes a call the way a reader would: tastie.success("Saved") or tastie.success({ ... }).
const literal = input => typeof input === "string"
  ? JSON.stringify(input)
  : `{\n${Object.entries(input).map(([key, value]) => `  ${key}: ${JSON.stringify(value)},`).join("\n")}\n}`;
const call = (method, input) => `tastie.${method}(${literal(input)});`;
// The short title, or the title with its message when Description is on.
const pick = (detail, title, message) => detail ? { title, message } : title;

// Each demo fires a toast and knows the code that makes it.
const basic = (id, label, title, message) => {
  const input = detail => pick(detail, title, message);
  return { id, label, dot: id, run: detail => tastie[id](input(detail)), code: detail => call(id, input(detail)) };
};

const publishing = "Building 24 pages and pushing them to the edge network.";
const uploading = detail => pick(detail, "Uploading photo.png", "6.4 MB going to the Q4 Launch assets folder.");
const uploaded = detail => pick(detail, "Upload complete", "photo.png is in Assets and ready to share with your team.");
const trashed = "press-kit.zip stays in Trash for 30 days before it is deleted for good.";
const restored = "press-kit.zip is back in Assets, right where you left it.";

const demos = [
  basic("success", "Success", "Changes saved", "Version 12 of Q4 Launch is now visible to everyone on the project. Earlier versions stay in history."),
  basic("error", "Error", "Payment declined", "Your bank declined the $48.00 charge. Check the card details or choose another payment method."),
  basic("info", "Info", "3 new comments", "Maya left feedback on hero-v4.fig, and Sam and Priya replied. Open the file to read the thread."),
  basic("warning", "Warning", "Storage almost full", "You've used 9.6 of 10 GB. New uploads pause at the limit, so clear old files or upgrade your plan."),
  { id: "promise", label: "Promise", dot: "loading",
    run: detail => tastie.promise(wait(1800).then(() => ({ url: "acme.site" })), {
      loading: pick(detail, "Publishing site", publishing),
      success: site => pick(detail, "Site is live", `Deployed to ${site.url} in 1.8s. The previous build is kept for one-click rollback.`),
      error: "Publish failed",
    }),
    code: detail => [
      "tastie.promise(publish(), {",
      detail ? `  loading: { title: "Publishing site", message: ${JSON.stringify(publishing)} },` : '  loading: "Publishing site",',
      detail ? '  success: site => ({ title: "Site is live", message: `Deployed to ${site.url}` }),' : '  success: "Site is live",',
      '  error: "Publish failed",',
      "});",
    ].join("\n") },
  { id: "upload", label: "Upload", dot: "loading",
    run: detail => {
      const id = tastie.loading(uploading(detail));
      let percent = 0;
      const timer = setInterval(() => {
        percent += 6 + Math.random() * 14;
        if (percent < 100) {
          if (!tastie.progress(id, percent)) clearInterval(timer); // Replaced or dismissed: stop reporting.
          return;
        }
        clearInterval(timer);
        tastie.settle(id, "success", uploaded(detail));
      }, 260);
    },
    code: detail => [
      `const id = ${call("loading", uploading(detail))}`,
      "tastie.progress(id, 64);",
      `tastie.settle(id, "success", ${literal(uploaded(detail))});`,
    ].join("\n") },
  { id: "undo", label: "Undo", dot: "delete",
    run: detail => tastie.info({
      title: "File moved to Trash", ...(detail && { message: trashed }), cue: "delete", duration: null,
      action: { label: "Undo", onClick: () => tastie.success({ title: "File restored", ...(detail && { message: restored }), cue: "restored" }) },
    }),
    code: detail => [
      "tastie.info({",
      '  title: "File moved to Trash",',
      ...(detail ? [`  message: ${JSON.stringify(trashed)},`] : []),
      '  cue: "delete",',
      "  duration: null,",
      '  action: { label: "Undo", onClick: restore },',
      "});",
    ].join("\n") },
  { id: "dismiss", label: "Dismiss", dot: null, run: () => tastie.dismiss(), code: () => "tastie.dismiss();" },
];

// Only the props that differ from Toaster's defaults (top-right, #1b1b1b, sound on, volume 1, haptics off), plus expand.
function toasterCode({ position, fill, sound, volume, haptics }) {
  const props = ['expand="hover"'];
  if (position !== "top-right") props.push(`position="${position}"`);
  if (fill !== "#1b1b1b") props.push(`fill="${fill}"`);
  if (haptics) props.push("haptics");
  if (!sound) props.push("sound={false}");
  else if (volume !== 1) props.push(`volume={${volume}}`);
  return `<Toaster${props.map(prop => " " + prop).join("")} />`;
}

// Just enough highlighting for the snippet: comments, strings, keywords and numbers, calls and the JSX tag.
const tokens = /(\/\/.*)|("[^"]*"|`[^`]*`)|\b(const|null|true|false|\d+(?:\.\d+)?)\b|(\w+)(?=\()|\b(Toaster)\b/g;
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

const positions = ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"];
const fills = [
  { value: "#1b1b1b", name: "Ink" },
  { value: "#ffffff", name: "White" },
  { value: "#e4e7ec", name: "Mist" },
  { value: "#3b63e0", name: "Cobalt" },
  { value: "#ef4520", name: "Ember" },
];
const copyButton = html`
  <button class="code-copy" type="button" aria-label="Copy code">
    <span class="copy-icon" aria-hidden="true"><i class="ic-copy"></i><i class="ic-check"></i></span>
  </button>`;

function Playground() {
  const [position, setPosition] = useState("top-center"); // Clear of the nav and the controls.
  const [fill, setFill] = useState("#1b1b1b");
  const [sound, setSound] = useState(true);
  const [haptics, setHaptics] = useState(true);
  const [volume, setVolume] = useState(0.6);
  const [detail, setDetail] = useState(true);
  const [active, setActive] = useState(null);

  useEffect(() => {
    // A quiet hello: browsers block audio before the first interaction anyway.
    const timer = setTimeout(() => {
      tastie.info({ title: "Welcome to Tastie", message: "Hover a toast to read the details. Fire one twice to see it count.", sound: false, haptics: false });
    }, 900);
    return () => clearTimeout(timer);
  }, []);

  const run = demo => {
    setActive(demo.id);
    demo.run(detail);
  };

  const demo = demos.find(d => d.id === active);
  const snippet = `${toasterCode({ position, fill, sound, volume, haptics })}\n\n${demo ? demo.code(detail) : "// Fire a toast to see its code"}`;
  const at = positions.indexOf(position);
  // The Toaster renders into <body>, so no ancestor (a sticky rail, an animated panel) can trap its fixed layer.
  // A page can show the snippet elsewhere (ios.html puts it on its Install page) by providing #snippet-slot.
  const slot = document.getElementById("snippet-slot");
  const code = html`
    <div class="code snippet reveal">
      <div class="code-bar"><span>Code for this toast</span>${copyButton}</div>
      <pre><code key=${snippet}>${highlight(snippet)}</code></pre>
    </div>`;

  return html`
    <${Fragment}>
      ${createPortal(html`<${Toaster} position=${position} fill=${fill} sound=${sound} volume=${volume} haptics=${haptics} expand="hover" />`, document.body)}
          <aside class="inspector reveal" aria-label="Playground controls">
            <div class="group">
              <h3>Fire a toast</h3>
              <div class="demo-grid">
                ${demos.map(d => html`
                  <button key=${d.id} type="button" class=${"demo" + (active === d.id ? " is-active" : "")} onClick=${() => run(d)}>
                    ${d.dot ? html`<i style=${{ background: signal[d.dot] }}></i>` : html`<i class="hollow"></i>`}
                    ${d.label}
                  </button>`)}
              </div>
              <label class="switch-row">
                <span>Description</span>
                <input type="checkbox" role="switch" checked=${detail} onChange=${e => setDetail(e.target.checked)} />
              </label>
            </div>

            <div class="group">
              <h3>Position</h3>
              <div class="positions" role="radiogroup" aria-label="Toast position" style=${{ "--col": at % 3, "--row": Math.floor(at / 3) }}>
                <span class="pos-indicator" aria-hidden="true"></span>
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
              <label class="switch-row">
                <span>Haptics</span>
                <input type="checkbox" role="switch" checked=${haptics} onChange=${e => setHaptics(e.target.checked)} />
              </label>
            </div>
          </aside>

          ${slot ? createPortal(code, slot) : code}
    <//>`;
}

createRoot(document.getElementById("playground")).render(html`<${Playground} />`);

// Every copy button on the page: the hero command (data-copy) and each code block's button.
const announce = document.getElementById("announce");
document.addEventListener("click", async event => {
  const button = event.target.closest("[data-copy], .code-copy");
  if (!button) return;
  const text = button.dataset.copy ?? button.closest(".code").querySelector("code").textContent;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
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
const cueList = Object.entries(cueNotes);
cueList.forEach(([name, notes], i) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cue";
  button.setAttribute("aria-label", `Play ${name} sound`);
  // Entrance stagger with shrinking gaps (60, 109, 149, 180… ms) so the row settles instead of ticking.
  const t = i / (cueList.length - 1);
  button.style.setProperty("--delay", `${Math.round(60 + 160 * (1 - (1 - t) ** 2))}ms`);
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
});
