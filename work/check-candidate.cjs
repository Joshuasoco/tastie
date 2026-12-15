// Checks the local release candidate against the preview, then in a clean React app.
// Build first (node work/build-candidate.cjs), serve the site (node work/serve.cjs outputs/site 48717), then from the
// repository root: SITE=http://127.0.0.1:48717 node work/check-candidate.cjs
// The clean app installs React from the npm registry, so that part needs a network connection.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require("playwright");
const esbuild = require("esbuild");

const site = process.env.SITE ?? "http://127.0.0.1:48717";
const root = path.join(__dirname, "..");
const out = p => path.join(root, "outputs", p);
const NPM_040 = "sha512-14AWgbFppPwx3VCCw5DTiRkl/HTVH3/vXbUNLbylnoAXO7LccVcMYIGpA85TkjQCij/HqHrcQJF8a3VUl1FtvQ=="; // npm view tastie@0.4.0 dist.integrity
const sri = bytes => "sha512-" + crypto.createHash("sha512").update(bytes).digest("base64");
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "tastie-candidate-check-"));
const results = [];
const check = async (name, run) => {
  try { const note = await run(); results.push(true); console.log("ok -", name + (note ? `: ${note}` : "")); }
  catch (error) { results.push(false); console.log("FAIL -", name, "\n ", error.message.split("\n").slice(0, 6).join("\n  ")); }
};

(async () => {
  const release = JSON.parse(fs.readFileSync(out("site/release.json"), "utf8"));
  const { stable, candidate } = release;
  const tarball = out("site" + candidate.file);
  const unpacked = path.join(scratch, "unpacked");
  fs.mkdirSync(unpacked);
  execFileSync("tar", ["-xzf", tarball, "-C", unpacked]);
  const packed = path.join(unpacked, "package");
  const files = fs.readdirSync(packed).sort();
  const browser = await chromium.launch();

  await check("the 0.4.0 archives are npm's 0.4.0, untouched", () => {
    assert.equal(stable.version, "0.4.0");
    assert.equal(stable.integrity, NPM_040);
    for (const file of ["site/tastie-0.4.0.tgz", "tastie-0.4.0.tgz"]) assert.equal(sri(fs.readFileSync(out(file))), NPM_040, file);
  });

  await check("the candidate is a prerelease, packed from the current source", () => {
    assert.match(candidate.version, /^\d+\.\d+\.\d+-[0-9A-Za-z.-]+$/);
    assert.equal(candidate.onNpm, false);
    assert.equal(JSON.parse(fs.readFileSync(out("tastie/package.json"), "utf8")).version, candidate.version);
    assert.equal(sri(fs.readFileSync(tarball)), candidate.integrity);
    // Packing the source again gives the same bytes, so the download is what the source builds today.
    const [again] = JSON.parse(execFileSync("npm", ["pack", "--json", "--pack-destination", scratch, "--cache", path.join(scratch, "cache")], { cwd: out("tastie"), encoding: "utf8" }));
    assert.equal(again.integrity, candidate.integrity, "outputs/tastie changed since the last build: run node work/build-candidate.cjs");
    return `${candidate.version}, ${files.length} files`;
  });

  await check("the site's copy, the source and the served files are the packed files, byte for byte", async () => {
    assert.deepEqual(fs.readdirSync(out("site/tastie")).sort(), files, "outputs/site/tastie holds exactly the packed files");
    for (const file of files) {
      const bytes = fs.readFileSync(path.join(packed, file));
      assert.ok(bytes.equals(fs.readFileSync(out("site/tastie/" + file))), "site copy: " + file);
      assert.ok(bytes.equals(fs.readFileSync(out("tastie/" + file))), "source: " + file);
      const served = Buffer.from(await (await fetch(`${site}/tastie/${file}`)).arrayBuffer());
      assert.ok(bytes.equals(served), "served: " + file);
    }
    for (const { file, integrity } of [stable, candidate]) {
      const served = Buffer.from(await (await fetch(site + file)).arrayBuffer());
      assert.equal(sri(served), integrity, "download " + file);
    }
  });

  await check("every page labels the candidate, and nothing says it is on npm", async () => {
    const pages = ["/", "/gallery/", "/examples/", "/studio/", "/docs/", "/changelog/", "/docs/archive/0.3.1/", "/missing/"];
    for (const p of pages) {
      const text = await (await fetch(site + p)).text();
      const badge = text.match(/<a class="version"[^>]*>([^<]*)<\/a>/)?.[1];
      assert.equal(badge, "v" + candidate.version, "nav badge on " + p);
      assert.doesNotMatch(text, new RegExp(`(npm (i|install)|add) tastie@${candidate.version.replace(/\./g, "\\.")}`), "registry install of the candidate on " + p);
    }
    const home = await (await fetch(site + "/")).text();
    const docs = await (await fetch(site + "/docs/")).text();
    const changelog = await (await fetch(site + "/changelog/")).text();
    for (const [name, text] of [["home", home], ["docs", docs], ["changelog", changelog]]) {
      assert.ok(text.includes(`href="${candidate.file}" download`), name + " links the candidate download");
      assert.match(text, /isn't on npm|Not on npm/, name + " says the candidate is not on npm");
    }
    for (const [name, text] of [["home", home], ["docs", docs]]) assert.ok(text.includes(`npm i ./tastie-${candidate.version}.tgz`) || text.includes(`npm install ./tastie-${candidate.version}.tgz`), name + " candidate install command");
    assert.match(home, /data-copy="npm i tastie"/, "the main install command stays the npm release");
    const llms = await (await fetch(site + "/llms.txt")).text();
    assert.ok(llms.includes(candidate.version) && llms.includes("not on npm"));
  });

  await check("StackBlitz examples install the npm release and say so", async () => {
    const page = await browser.newPage();
    await page.goto(site + "/", { waitUntil: "networkidle" });
    const project = await page.evaluate(async () => (await import("/kit.js")).viteProject("export default function App() { return null; }", "tsx", "T"));
    await page.close();
    assert.equal(JSON.parse(project.files["package.json"]).dependencies.tastie, "^" + stable.version);
    assert.match(project.files["README.md"], new RegExp(`tastie ${stable.version.replace(/\./g, "\\.")}.*${candidate.version.replace(/\./g, "\\.")}.*isn't on npm`, "s"));
  });

  // --- A clean React app with the candidate installed from its tarball --------------------------------------------
  const app = path.join(scratch, "app");
  fs.mkdirSync(path.join(app, "src"), { recursive: true });
  fs.writeFileSync(path.join(app, "package.json"), JSON.stringify({ name: "candidate-consumer", private: true, type: "module" }));
  let snippets = [];

  await check("a clean app installs the candidate from its tarball", () => {
    execFileSync("npm", ["install", "--no-audit", "--no-fund", "--cache", path.join(scratch, "cache"), tarball, "react@19", "react-dom@19", "@types/react@19", "@types/react-dom@19"], { cwd: app, stdio: "pipe" });
    const installed = path.join(app, "node_modules/tastie");
    assert.equal(JSON.parse(fs.readFileSync(path.join(installed, "package.json"), "utf8")).version, candidate.version);
    for (const file of files) assert.ok(fs.readFileSync(path.join(installed, file)).equals(fs.readFileSync(out("site/tastie/" + file))), file);
    return "React " + JSON.parse(fs.readFileSync(path.join(app, "node_modules/react/package.json"), "utf8")).version;
  });

  await check("generated TypeScript type-checks against the installed candidate", async () => {
    const page = await browser.newPage();
    await page.goto(site + "/", { waitUntil: "networkidle" });
    snippets = await page.evaluate(async () => {
      const k = await import("/kit.js");
      const configs = [];
      for (const t of k.TYPES) {
        configs.push(k.sanitize({ ...k.DEFAULTS, type: t.id, ...k.DRAFTS[t.id] }));
        if (!k.SINGLE.has(t.id)) configs.push(k.sanitize({ ...k.DEFAULTS, type: t.id, ...k.DRAFTS[t.id], outcome: "error" }));
      }
      for (const s of Object.values(k.SCENARIOS)) configs.push(k.sanitize({ ...k.DEFAULTS, ...s }));
      for (const p of k.PRESETS) configs.push(k.sanitize({ ...k.DEFAULTS, ...p }));
      configs.push(k.sanitize({ ...k.DEFAULTS, title: 'He said "hi" `${x}` \\ done', duration: null, glyph: "bell", offset: { top: 80, right: 12, bottom: null, left: null }, iconStyle: "3d", sound: false }));
      return configs.flatMap((c, i) => ["jsx", "tsx"].flatMap(lang => ["component", "call", "toaster"].map(scope => ({
        name: `c${i}-${scope}.${lang}`, code: k.snippet(c, scope, lang), title: c.title, type: c.type, outcome: c.outcome, action: c.action?.label ?? null }))));
    });
    await page.close();
    for (const s of snippets.filter(s => s.name.endsWith(".tsx"))) fs.writeFileSync(path.join(app, "src", s.name), s.code);
    fs.writeFileSync(path.join(app, "tsconfig.json"), JSON.stringify({ compilerOptions: {
      strict: true, target: "es2022", lib: ["es2022", "dom"], noEmit: true, jsx: "react-jsx", module: "esnext", moduleResolution: "bundler",
      noUnusedLocals: true, isolatedModules: true, skipLibCheck: false, types: [] }, include: ["src/*.tsx"] }));
    try {
      execFileSync(process.execPath, [require.resolve("typescript/bin/tsc", { paths: [path.join(__dirname, "tastie-consumer")] }), "-p", app], { stdio: "pipe" });
    } catch (error) { throw new Error(String(error.stdout)); }
    return snippets.filter(s => s.name.endsWith(".tsx")).length + " files, strict";
  });

  await check("generated components run on the installed candidate and look like the preview", async () => {
    const preview = await browser.newPage();
    await preview.goto(site + "/#try", { waitUntil: "networkidle" });
    await preview.locator(".stage-play:visible, .dock .btn-primary:visible").first().click();
    await preview.waitForSelector(".toast-frame .tastie-toast.tastie-is-playing");
    const look = page => page.evaluate(() => {
      const toast = document.querySelector(".tastie-toast.tastie-is-playing");
      return { disc: getComputedStyle(toast.querySelector(".tastie-signal")).width, ring: toast.querySelectorAll(".tastie-countdown").length };
    });
    const want = await look(preview);
    await preview.close();
    assert.deepEqual(want, { disc: "20px", ring: 0 }, "the preview runs the candidate");
    const followUp = s => s.type === "upload" ? (s.outcome === "error" ? "Upload failed" : "Upload complete")
      : s.type === "promise" ? (s.outcome === "error" ? "Publish failed" : "Site is live") : null;
    const components = snippets.filter(s => s.name.includes("-component."));
    for (const s of components) {
      fs.writeFileSync(path.join(app, "src", s.name), s.code);
      const built = await esbuild.build({
        stdin: { contents: `import App from "./src/${s.name}";\nimport { createRoot } from "react-dom/client";\ncreateRoot(document.getElementById("root")).render(<App />);\n`, loader: "jsx", resolveDir: app },
        bundle: true, write: false, format: "iife", jsx: "automatic", logLevel: "silent", define: { "process.env.NODE_ENV": '"production"' },
      });
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      await page.setContent('<div id="root"></div>');
      await page.addScriptTag({ content: built.outputFiles[0].text });
      await page.click("text=Show toast");
      const title = () => page.textContent(".tastie-toast.tastie-is-playing strong", { timeout: 4000 });
      const first = await title();
      if (s.type !== "upload" && s.type !== "promise") assert.equal(first, s.title, s.name);
      assert.deepEqual(await look(page), want, s.name + " looks like the preview");
      if (s.action) {
        await page.click(".tastie-is-playing .tastie-toast-action");
        await page.waitForTimeout(300);
        assert.notEqual(await title(), s.title, s.name + " action");
      }
      const next = followUp(s);
      if (next) await page.waitForFunction(t => document.querySelector(".tastie-toast.tastie-is-playing strong")?.textContent === t, next, { timeout: 5000 });
      assert.deepEqual(errors, [], s.name);
      await page.close();
    }
    return components.length + " components";
  });

  await browser.close();
  fs.rmSync(scratch, { recursive: true, force: true });
  process.exitCode = results.every(Boolean) ? 0 : 1;
})();
