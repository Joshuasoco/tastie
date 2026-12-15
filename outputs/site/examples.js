// Examples: small apps whose buttons do real things and say so with Tastie, plus setup code for common stacks.
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { html, tastie, wait, claim, mountToaster, CodeLines } from "/kit.js";
import { storage } from "/site.js";

const toasterProps = { position: "top-center", offset: { top: 64 }, expand: "always", haptics: true, volume: .7 };
const icon = d => html`<svg viewBox="0 0 20 20" aria-hidden="true"><path d=${d} /></svg>`;
const copyIcon = html`<span class="copy-icon" aria-hidden="true"><i class="ic-copy"></i><i class="ic-check"></i></span>`;

// --- Shop ----------------------------------------------------------------------------------------------------------

function Shop() {
  const [bag, setBag] = useState([]);
  const add = () => {
    const item = { id: Date.now(), name: "Ceramic mug", price: 24 };
    setBag(list => [...list, item]);
    tastie.success({ title: "Added to bag", message: "Ceramic mug · $24.00", action: { label: "View bag", onClick: () => document.getElementById("shop-bag")?.focus() } });
  };
  const remove = item => {
    setBag(list => list.filter(i => i.id !== item.id));
    tastie.info({
      title: "Removed from bag", message: `${item.name} · $${item.price}.00`, cue: "delete",
      action: { label: "Undo", onClick: () => { setBag(list => [...list, item].sort((a, b) => a.id - b.id)); tastie.success({ title: "Back in your bag", cue: "restored" }); } },
    });
  };
  const checkout = () => tastie.promise(wait(1400).then(() => ({ order: 4821 })), {
    loading: { title: "Placing order", message: `${bag.length} ${bag.length === 1 ? "item" : "items"} · $${bag.length * 24}.00` },
    success: r => { setBag([]); return { title: "Order placed", message: `Order #${r.order} arrives Thursday.` }; },
    error: "Payment failed",
  });
  return html`
    <div class="app-bar">Mugshot <small>Bag · ${bag.length}</small></div>
    <div class="app-body">
      <div class="product">
        <div class="product-art" role="img" aria-label="A blue ceramic mug"></div>
        <div><h3>Ceramic mug</h3><p>Stoneware, 350 ml. Glazed in Harbor blue.</p><p class="price">$24.00</p></div>
      </div>
      <button class="btn btn-primary" type="button" onClick=${add}>Add to bag</button>
      <div class="app-stack" style=${{ marginTop: "20px" }} id="shop-bag" tabindex="-1" aria-label="Bag">
        ${bag.length ? bag.map(item => html`
          <div class="app-row" key=${item.id}>
            <span class="thumb" aria-hidden="true">☕</span>
            <span class="grow"><strong>${item.name}</strong><small>$${item.price}.00</small></span>
            <button class="btn btn-sm btn-plain" type="button" onClick=${() => remove(item)} aria-label=${`Remove ${item.name}`}>Remove</button>
          </div>`) : html`<p>Your bag is empty.</p>`}
        ${bag.length > 0 && html`<button class="btn btn-glass" type="button" onClick=${checkout}>Check out · $${bag.length * 24}.00</button>`}
      </div>
    </div>`;
}
const shopCode = `import { tastie } from "tastie";

function addToBag(item) {
  bag.add(item);
  tastie.success({
    title: "Added to bag",
    message: \`\${item.name} · $\${item.price}\`,
    action: { label: "View bag", onClick: openBag },
  });
}

function removeFromBag(item) {
  bag.remove(item);
  tastie.info({
    title: "Removed from bag",
    message: item.name,
    cue: "delete",
    action: {
      label: "Undo",
      onClick: () => {
        bag.add(item);
        tastie.success({ title: "Back in your bag", cue: "restored" });
      },
    },
  });
}

// placeOrder() is your checkout call; it resolves with the order.
const checkout = () =>
  tastie.promise(placeOrder(), {
    loading: "Placing order",
    success: order => ({ title: "Order placed", message: \`Order #\${order.id} arrives Thursday.\` }),
    error: "Payment failed",
  });`;

// --- Settings ------------------------------------------------------------------------------------------------------

function Settings() {
  const [name, setName] = useState("Maya Chen");
  const [digest, setDigest] = useState(true);
  const [fail, setFail] = useState(false);
  const save = event => {
    event.preventDefault();
    if (!name.trim()) {
      tastie.error({ title: "Add a display name", message: "It shows on your comments and invites." });
      event.currentTarget.querySelector("input").focus();
      return;
    }
    tastie.promise(wait(1200).then(() => { if (fail) throw new Error("The server didn't answer. Your changes are still here."); }), {
      loading: "Saving settings",
      success: { title: "Settings saved", message: `You're “${name.trim()}” everywhere now.` },
      error: reason => ({ title: "Couldn't save", message: reason.message }),
    }).catch(() => {});
  };
  return html`
    <div class="app-bar">Settings <small>Profile</small></div>
    <form class="app-body app-stack" onSubmit=${save} noValidate>
      <label class="field"><span class="label">Display name</span>
        <input class="text" type="text" value=${name} autocomplete="name" onInput=${e => setName(e.target.value)} aria-invalid=${!name.trim()} /></label>
      <label class="switch-row"><span>Weekly digest<small>One email on Mondays.</small></span>
        <input type="checkbox" role="switch" checked=${digest} onChange=${e => setDigest(e.target.checked)} /></label>
      <label class="switch-row"><span>Simulate a server error<small>For this demo only.</small></span>
        <input type="checkbox" role="switch" checked=${fail} onChange=${e => setFail(e.target.checked)} /></label>
      <div class="app-actions"><button class="btn btn-primary" type="submit">Save changes</button></div>
    </form>`;
}
const settingsCode = `import { tastie } from "tastie";

async function onSubmit(event) {
  event.preventDefault();
  if (!name.trim()) {
    tastie.error({ title: "Add a display name", message: "It shows on your comments and invites." });
    return;
  }
  try {
    // saveSettings() is your API call.
    await tastie.promise(saveSettings({ name, digest }), {
      loading: "Saving settings",
      success: { title: "Settings saved", message: \`You're “\${name}” everywhere now.\` },
      error: reason => ({ title: "Couldn't save", message: reason.message }),
    });
  } catch {
    // The toast already shows the failure; the form keeps the edits.
  }
}`;

// --- Files ---------------------------------------------------------------------------------------------------------

const startFiles = [
  { id: 1, name: "press-kit.zip", size: "18.2 MB", icon: "🗜" },
  { id: 2, name: "hero-v4.fig", size: "6.1 MB", icon: "🎨" },
  { id: 3, name: "launch-notes.md", size: "12 KB", icon: "📝" },
];
function Files() {
  const [files, setFiles] = useState(startFiles);
  const uploads = useRef(0);
  const remove = file => {
    setFiles(list => list.filter(f => f.id !== file.id));
    tastie.info({
      title: `${file.name} moved to Trash`, message: "It stays there for 30 days.", cue: "delete", duration: null,
      action: { label: "Undo", onClick: () => { setFiles(list => [...list, file].sort((a, b) => a.id - b.id)); tastie.success({ title: "File restored", message: `${file.name} is back.`, cue: "restored" }); } },
    });
  };
  const upload = () => {
    const n = ++uploads.current;
    const file = { id: 100 + n, name: `photo-${n}.png`, size: "6.4 MB", icon: "🖼" };
    const id = tastie.loading({ title: `Uploading ${file.name}`, message: file.size });
    let percent = 0;
    const timer = setInterval(() => {
      percent += 11;
      if (percent < 100) { if (!tastie.progress(id, percent)) clearInterval(timer); return; }
      clearInterval(timer);
      setFiles(list => [...list, file]);
      tastie.settle(id, "success", { title: "Upload complete", message: `${file.name} is in Q4 Launch.` });
    }, 220);
  };
  return html`
    <div class="app-bar">Q4 Launch <small>${files.length} ${files.length === 1 ? "file" : "files"}</small></div>
    <div class="app-body">
      ${files.length ? files.map(file => html`
        <div class="app-row" key=${file.id}>
          <span class="thumb" aria-hidden="true">${file.icon}</span>
          <span class="grow"><strong>${file.name}</strong><small>${file.size}</small></span>
          <button class="icon-btn" type="button" aria-label=${`Delete ${file.name}`} onClick=${() => remove(file)}>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 6h12m-8 0V4h4v2m-6 0 .6 10h6.8L14 6"/></svg>
          </button>
        </div>`) : html`<p>This folder is empty. Undo brings a file back.</p>`}
      <div class="app-actions"><button class="btn btn-primary" type="button" onClick=${upload}>Upload a photo</button></div>
    </div>`;
}
const filesCode = `import { tastie } from "tastie";

function moveToTrash(file) {
  trash(file.id); // Your API call.
  tastie.info({
    title: \`\${file.name} moved to Trash\`,
    message: "It stays there for 30 days.",
    cue: "delete",
    duration: null, // Undo waits until dismissed.
    action: {
      label: "Undo",
      onClick: async () => {
        await restore(file.id);
        tastie.success({ title: "File restored", message: \`\${file.name} is back.\`, cue: "restored" });
      },
    },
  });
}

function upload(file) {
  const id = tastie.loading({ title: \`Uploading \${file.name}\` });
  const request = new XMLHttpRequest();
  request.upload.onprogress = event => {
    if (event.lengthComputable) tastie.progress(id, (event.loaded / event.total) * 100);
  };
  request.onload = () => request.status < 400
    ? tastie.settle(id, "success", "Upload complete")
    : tastie.settle(id, "error", { title: "Upload failed", message: request.statusText });
  request.onerror = () => tastie.settle(id, "error", "Upload failed");
  request.open("POST", "/upload");
  request.send(file);
}`;

// --- Messages: one toast that counts, through tastie.update ------------------------------------------------------

const lines = ["Lunch at 1?", "I booked the corner table.", "Bring the hero mockups?", "Running 5 late.", "Here now."];
function Messages() {
  const [thread, setThread] = useState([{ me: false, text: "Morning! Did the deck go out?" }, { me: true, text: "Sent it at 9." }]);
  const live = useRef(null);
  const unread = useRef(0);
  const incoming = () => {
    const text = lines[unread.current % lines.length];
    setThread(t => [...t, { me: false, text }]);
    unread.current += 1;
    // While the toast is up, change it in place: no new sound, no new arrival.
    if (live.current !== null && unread.current > 1 && tastie.update(live.current, { title: `${unread.current} new messages from Maya`, message: text })) return;
    unread.current = 1;
    live.current = tastie.info({ title: "Maya Chen", message: text, icon: "bell", duration: 8000 });
  };
  const reply = event => {
    event.preventDefault();
    const input = event.currentTarget.elements.reply;
    if (!input.value.trim()) return;
    setThread(t => [...t, { me: true, text: input.value.trim() }]);
    input.value = "";
    unread.current = 0;
    if (live.current !== null) tastie.dismiss(live.current);
    live.current = null;
  };
  return html`
    <div class="app-bar">Maya Chen <small>Online</small></div>
    <div class="app-body app-stack">
      ${thread.slice(-5).map((m, i) => html`<p key=${thread.length - 5 + i} class=${"bubble" + (m.me ? " me" : "")}>${m.text}</p>`)}
      <div class="app-actions">
        <button class="btn btn-glass" type="button" onClick=${incoming}>Simulate a message</button>
      </div>
      <form class="save-row" onSubmit=${reply}>
        <input class="text" name="reply" type="text" placeholder="Reply" aria-label="Reply to Maya" autocomplete="off" />
        <button class="btn btn-sm btn-primary" type="submit">Send</button>
      </form>
    </div>`;
}
const messagesCode = `import { tastie } from "tastie";

let live = null;
let unread = 0;

function onMessage(message) {
  unread++;
  // While the toast is up, change it in place: no new sound, no new arrival.
  if (live !== null && unread > 1 && tastie.update(live, {
    title: \`\${unread} new messages from \${message.from}\`,
    message: message.text,
  })) return;

  unread = 1;
  live = tastie.info({ title: message.from, message: message.text, icon: "bell", duration: 8000 });
}`;

// --- Sign in -------------------------------------------------------------------------------------------------------

function SignIn() {
  const [tries, setTries] = useState(3);
  const submit = event => {
    event.preventDefault();
    const form = event.currentTarget;
    const password = form.elements.password.value;
    const id = tastie.loading({ title: "Signing in" });
    setTimeout(() => {
      if (password === "crunch") {
        tastie.settle(id, "success", { title: "Welcome back, Maya", message: "Last signed in yesterday on Safari." });
        setTries(3);
      } else {
        const left = Math.max(0, tries - 1);
        setTries(left || 3);
        tastie.settle(id, "error", left
          ? { title: "Wrong password", message: `${left} ${left === 1 ? "try" : "tries"} left. (It's “crunch”.)` }
          : { title: "Too many tries", message: "We sent a reset link to m•••@acme.co." });
        form.elements.password.select();
      }
    }, 900);
  };
  return html`
    <div class="app-bar">Acme <small>Sign in</small></div>
    <form class="app-body app-stack" onSubmit=${submit}>
      <h3>Welcome back</h3>
      <label class="field"><span class="label">Email</span><input class="text" type="email" name="email" value="maya@acme.co" autocomplete="username" readonly /></label>
      <label class="field"><span class="label">Password</span><input class="text" type="password" name="password" autocomplete="current-password" placeholder="Try anything, then “crunch”" /></label>
      <div class="app-actions"><button class="btn btn-primary" type="submit">Sign in</button></div>
    </form>`;
}
const signInCode = `import { tastie } from "tastie";

async function onSubmit(event) {
  event.preventDefault();
  const id = tastie.loading({ title: "Signing in" });
  try {
    const user = await signIn(email, password); // Your auth call.
    tastie.settle(id, "success", { title: \`Welcome back, \${user.firstName}\` });
  } catch (error) {
    tastie.settle(id, "error", { title: "Wrong password", message: error.message });
  }
}`;

// --- Deploy: one loading toast that narrates its steps ------------------------------------------------------------

function Deploy() {
  const [fail, setFail] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = () => {
    setBusy(true);
    const id = tastie.loading({ title: "Deploying acme.app", message: "Built 0 of 24 pages" });
    let pages = 0;
    const timer = setInterval(() => {
      pages += 3;
      if (fail && pages >= 18) {
        clearInterval(timer);
        setBusy(false);
        tastie.settle(id, "error", { title: "Build failed", message: "pricing.mdx line 42: unclosed tag.", action: { label: "Retry", onClick: run } });
        return;
      }
      if (pages >= 24) {
        clearInterval(timer);
        setBusy(false);
        tastie.settle(id, "success", { title: "acme.app is live", message: "24 pages · 1.9 s", action: { label: "Open", onClick: () => tastie.info({ title: "Opening acme.app" }) } });
        return;
      }
      if (!tastie.update(id, { message: `Built ${pages} of 24 pages` })) { clearInterval(timer); setBusy(false); return; }
      tastie.progress(id, pages / 24 * 100);
    }, 260);
  };
  return html`
    <div class="app-bar">acme.app <small>Production</small></div>
    <div class="app-body app-stack">
      <div class="app-row"><span class="thumb" aria-hidden="true">🌐</span><span class="grow"><strong>main · 8f3c2a1</strong><small>“Tighten pricing copy” · Sam</small></span></div>
      <label class="switch-row"><span>Simulate a failed build<small>For this demo only.</small></span>
        <input type="checkbox" role="switch" checked=${fail} onChange=${e => setFail(e.target.checked)} /></label>
      <div class="app-actions"><button class="btn btn-primary" type="button" disabled=${busy} onClick=${run}>${busy ? "Deploying…" : "Deploy to production"}</button></div>
    </div>`;
}
const deployCode = `import { tastie } from "tastie";

async function deploy() {
  const id = tastie.loading({ title: "Deploying acme.app", message: "Built 0 of 24 pages" });
  try {
    // build() is your pipeline; it reports each page.
    await build({
      onPage: (done, total) => {
        tastie.update(id, { message: \`Built \${done} of \${total} pages\` });
        tastie.progress(id, (done / total) * 100);
      },
    });
    tastie.settle(id, "success", {
      title: "acme.app is live",
      action: { label: "Open", onClick: () => window.open("https://acme.app") },
    });
  } catch (error) {
    tastie.settle(id, "error", {
      title: "Build failed",
      message: error.message,
      action: { label: "Retry", onClick: deploy },
    });
  }
}`;

const APPS = [
  { id: "shop", name: "Shop", d: "M4 7h12l-1 9H5zM7 7a3 3 0 0 1 6 0", App: Shop, code: shopCode, note: "Add, remove with Undo, check out with a promise." },
  { id: "settings", name: "Settings", d: "M10 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM10 2.5v2m0 11v2M2.5 10h2m11 0h2M4.7 4.7l1.4 1.4m7.8 7.8 1.4 1.4m0-10.6-1.4 1.4m-7.8 7.8-1.4 1.4", App: Settings, code: settingsCode, note: "Validation errors and a save that can fail." },
  { id: "files", name: "Files", d: "M3 6.5v8A1.5 1.5 0 0 0 4.5 16h11a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 15.5 7H10L8.5 4.5h-4A1.5 1.5 0 0 0 3 6v.5", App: Files, code: filesCode, note: "Delete with Undo, upload with progress." },
  { id: "messages", name: "Messages", d: "M4 4.5h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H9l-4 3v-3H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1z", App: Messages, code: messagesCode, note: "One toast that counts with tastie.update." },
  { id: "signin", name: "Sign in", d: "M6.5 9V6.5a3.5 3.5 0 0 1 7 0V9M5 9h10v8H5z", App: SignIn, code: signInCode, note: "Loading, then settle to welcome or error." },
  { id: "deploy", name: "Deploy", d: "M10 3c3 2 4.5 5 4.5 8.5L12 14H8l-2.5-2.5C5.5 8 7 5 10 3zM8 14l-1.5 3M12 14l1.5 3M10 8.5v.01", App: Deploy, code: deployCode, note: "A loading toast that narrates its steps." },
];

function Apps() {
  const [at, setAt] = useState(() => APPS.find(a => a.id === location.hash.slice(1)) ?? APPS[0]);
  const frame = useRef(null);
  useEffect(() => mountToaster("apps", frame.current, toasterProps), []);
  useEffect(() => {
    const onHash = () => { const app = APPS.find(a => a.id === location.hash.slice(1)); if (app) { setAt(app); document.getElementById("apps-title").scrollIntoView(); } };
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  const pick = (app, focus) => {
    setAt(app);
    history.replaceState(null, "", "#" + app.id);
    tastie.dismiss();
    if (focus) requestAnimationFrame(() => document.getElementById("app-" + app.id)?.focus());
  };
  const keys = event => {
    const i = APPS.indexOf(at);
    const next = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: APPS.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    pick(APPS[(next + APPS.length) % APPS.length], true);
  };
  return html`
    <div class="apps">
      <div class="app-tabs glass" role="tablist" aria-label="Example apps" aria-orientation="vertical" onKeyDown=${keys}>
        ${APPS.map(app => html`
          <button key=${app.id} id=${"app-" + app.id} type="button" role="tab" aria-selected=${at === app} aria-controls="app-panel" tabindex=${at === app ? 0 : -1}
            onClick=${() => pick(app)}>${icon(app.d)}${app.name}</button>`)}
      </div>
      <div class="app-panel" id="app-panel" role="tabpanel" aria-labelledby=${"app-" + at.id}>
        <div class="app-window glass">
          <div class="app-screen" onPointerDown=${() => claim("apps", frame.current, toasterProps)}>
            <${at.App} key=${at.id} />
            <div class="toast-frame" ref=${frame}></div>
          </div>
        </div>
        <div class="app-code">
          <p class="fw-note">${at.note}</p>
          <div class="code" data-live>
            <div class="code-bar"><span class="fw-file">${at.id}.js</span>
              <span class="code-tools"><button class="code-copy" type="button" aria-label=${`Copy the ${at.name} code`} data-copy=${at.code}>${copyIcon}</button></span></div>
            <${CodeLines} code=${at.code} label=${`${at.name} code`} />
          </div>
        </div>
      </div>
    </div>`;
}

// --- Framework setup -------------------------------------------------------------------------------------------------

const FRAMEWORKS = [
  { id: "vite", name: "Vite", note: "Mount the Toaster once beside your app, then call tastie from any component.", files: [
    ["src/main.jsx", `import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "tastie";
import App from "./App";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Toaster position="top-center" />
    <App />
  </StrictMode>,
);`],
    ["src/App.jsx", `import { tastie } from "tastie";

export default function App() {
  return <button onClick={() => tastie.success("Changes saved")}>Save</button>;
}`]] },
  { id: "next", name: "Next.js", note: "Tastie's entry starts with \"use client\", so the Toaster can sit in the root layout. Call tastie from client components. viewportFit lets the toast clear a phone's notch.", files: [
    ["app/layout.tsx", `import type { ReactNode } from "react";
import type { Viewport } from "next";
import { Toaster } from "tastie";

export const viewport: Viewport = { viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Toaster position="top-center" offset={{ top: 72 }} />
      </body>
    </html>
  );
}`],
    ["app/save-button.tsx", `"use client";

import { tastie } from "tastie";

export function SaveButton() {
  return <button onClick={() => tastie.success("Changes saved")}>Save</button>;
}`]] },
  { id: "ts", name: "TypeScript", note: "Tastie ships its own types. Keep your app's toast vocabulary in one typed place.", files: [
    ["src/toasts.ts", `import { tastie, type TastieOptions, type ToasterProps } from "tastie";

export const toaster: ToasterProps = { position: "bottom-center", iconStyle: "linear", haptics: true };

const saved = (name: string): TastieOptions => ({ title: "Saved", message: name });

export function announceSave(name: string): number {
  return tastie.success(saved(name));
}`],
    ["src/App.tsx", `import { Toaster } from "tastie";
import { announceSave, toaster } from "./toasts";

export default function App() {
  return (
    <>
      <Toaster {...toaster} />
      <button onClick={() => announceSave("notes.md")}>Save</button>
    </>
  );
}`]] },
  { id: "tailwind", name: "Tailwind CSS v4", note: "Tastie brings its own styles, so it needs nothing in your Tailwind setup. Style your own buttons with utilities as usual.", files: [
    ["src/app.css", `@import "tailwindcss";`],
    ["src/SaveButton.jsx", `import { tastie } from "tastie";

export function SaveButton() {
  return (
    <button
      className="rounded-full bg-neutral-900 px-5 py-2.5 font-semibold text-white active:scale-95"
      onClick={() => tastie.success("Changes saved")}
    >
      Save
    </button>
  );
}`]] },
  { id: "rhf", name: "React Hook Form", note: "Invalid forms get one error toast; valid ones save through tastie.promise.", files: [
    ["ProfileForm.jsx", `import { useForm } from "react-hook-form";
import { tastie } from "tastie";

// Stands in for your own API call.
const saveProfile = data => new Promise(resolve => setTimeout(resolve, 1200, data));

export function ProfileForm() {
  const { register, handleSubmit } = useForm({ defaultValues: { name: "" } });

  const onValid = async data => {
    try {
      await tastie.promise(saveProfile(data), {
        loading: "Saving profile",
        success: saved => ({ title: "Profile saved", message: saved.name }),
        error: "Couldn't save your profile",
      });
    } catch {
      // The toast already shows the failure.
    }
  };

  const onInvalid = errors => {
    const count = Object.keys(errors).length;
    tastie.error({
      title: "Check the form",
      message: \`\${count} \${count === 1 ? "field needs" : "fields need"} attention.\`,
    });
  };

  return (
    <form onSubmit={handleSubmit(onValid, onInvalid)}>
      <input {...register("name", { required: true })} placeholder="Name" />
      <button type="submit">Save</button>
    </form>
  );
}`]] },
  { id: "query", name: "TanStack Query", note: "Hand mutateAsync to tastie.promise; the toast follows the mutation.", files: [
    ["RenameButton.jsx", `import { useMutation, useQueryClient } from "@tanstack/react-query";
import { tastie } from "tastie";

async function renameFile({ id, name }) {
  const response = await fetch(\`/api/files/\${id}\`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!response.ok) throw new Error(\`The server answered \${response.status}.\`);
  return response.json();
}

export function RenameButton({ id }) {
  const queryClient = useQueryClient();
  const rename = useMutation({
    mutationFn: renameFile,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["files"] }),
  });

  const onClick = () =>
    tastie.promise(rename.mutateAsync({ id, name: "notes-final.md" }), {
      loading: "Renaming",
      success: file => ({ title: "Renamed", message: file.name }),
      error: reason => ({ title: "Rename failed", message: reason.message }),
    }).catch(() => {}); // The toast already shows the failure.

  return <button onClick={onClick} disabled={rename.isPending}>Rename</button>;
}`]] },
  { id: "axios", name: "Axios", note: "One interceptor reports failed requests; upload progress drives the bar.", files: [
    ["api.js", `import axios from "axios";
import { tastie } from "tastie";

export const api = axios.create({ baseURL: "/api" });

api.interceptors.response.use(
  response => response,
  error => {
    tastie.error({
      title: "Request failed",
      message: error.response ? \`The server answered \${error.response.status}.\` : error.message,
    });
    return Promise.reject(error);
  },
);`],
    ["upload.js", `import axios from "axios";
import { tastie } from "tastie";

export async function upload(file) {
  const id = tastie.loading(\`Uploading \${file.name}\`);
  try {
    await axios.post("/api/upload", file, {
      onUploadProgress: event => {
        if (event.total) tastie.progress(id, (event.loaded / event.total) * 100);
      },
    });
    tastie.settle(id, "success", "Upload complete");
  } catch (error) {
    tastie.settle(id, "error", { title: "Upload failed", message: error.message });
  }
}`]] },
  { id: "fetch", name: "Fetch", note: "fetch only rejects on network errors, so check response.ok before the toast calls it a success.", files: [
    ["invoices.js", `import { tastie } from "tastie";

async function getJSON(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(\`\${response.status} \${response.statusText}\`);
  return response.json();
}

export function refreshInvoices() {
  return tastie.promise(getJSON("/api/invoices"), {
    loading: "Refreshing invoices",
    success: invoices => ({ title: "Invoices up to date", message: \`\${invoices.length} invoices\` }),
    error: reason => ({ title: "Couldn't refresh", message: reason.message }),
  });
}`]] },
];

function Frameworks() {
  const fromHash = () => FRAMEWORKS.find(f => "fw-" + f.id === location.hash.slice(1));
  const [at, setAt] = useState(() => fromHash() ?? FRAMEWORKS.find(f => f.id === storage.get("tastie:framework", "vite")) ?? FRAMEWORKS[0]);
  useEffect(() => storage.set("tastie:framework", at.id), [at]);
  useEffect(() => {
    const go = () => { const f = fromHash(); if (f) { setAt(f); document.getElementById("fw-title").scrollIntoView(); } };
    if (fromHash()) requestAnimationFrame(go);
    addEventListener("hashchange", go);
    return () => removeEventListener("hashchange", go);
  }, []);
  const keys = event => {
    const i = FRAMEWORKS.indexOf(at);
    const next = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: FRAMEWORKS.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const f = FRAMEWORKS[(next + FRAMEWORKS.length) % FRAMEWORKS.length];
    setAt(f);
    requestAnimationFrame(() => document.getElementById("fw-" + f.id)?.focus());
  };
  return html`
    <div class="fw">
      <div class="app-tabs glass" role="tablist" aria-label="Frameworks" aria-orientation="vertical" onKeyDown=${keys}>
        ${FRAMEWORKS.map(f => html`<button key=${f.id} id=${"fw-" + f.id} type="button" role="tab" aria-selected=${at === f} aria-controls="fw-panel"
          tabindex=${at === f ? 0 : -1} onClick=${() => setAt(f)}>${f.name}</button>`)}
      </div>
      <div id="fw-panel" role="tabpanel" aria-labelledby=${"fw-" + at.id} class="app-stack">
        <p class="fw-note">${at.note}</p>
        ${at.files.map(([file, code]) => html`
          <div class="code" data-live key=${at.id + file}>
            <div class="code-bar"><span class="fw-file">${file}</span>
              <span class="code-tools"><button class="code-copy" type="button" aria-label=${`Copy ${file}`} data-copy=${code}>${copyIcon}</button></span></div>
            <${CodeLines} code=${code} label=${file} />
          </div>`)}
      </div>
    </div>`;
}

createRoot(document.getElementById("apps")).render(html`<${Apps} />`);
createRoot(document.getElementById("frameworks")).render(html`<${Frameworks} />`);
