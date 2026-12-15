// Regression check for measured upload progress: tastie.progress / tastie.settle in the React package
// (bundled from outputs/tastie source, not the packed tarball) and Studio's generated Upload snippet.
// Uses this folder's installed Playwright and esbuild. Run from the repository root: node work/check-upload-progress.cjs
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { installAudioProbe, expectNotes } = require("./audio-probe.cjs");
const { chromium } = require("playwright");
const { build } = require("esbuild");

const modules = path.join(__dirname, "tastie-consumer/node_modules");
const source = path.join(__dirname, "../outputs/tastie/index.js");
const studioPage = path.join(__dirname, "../outputs/toast-studio.html");
const loadingCue = [[440, "sine"], [523, "sine"]];
const successCue = [[523, "sine"], [659, "sine"], [784, "sine"]];

async function open(browser, contents) {
  const bundle = await build({
    stdin: { contents: contents.replace(/from "tastie"/g, "from " + JSON.stringify(source)), loader: "jsx", resolveDir: path.dirname(modules) },
    nodePaths: [modules], bundle: true, jsx: "automatic", write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.setContent('<div id="root"></div>');
  await page.evaluate(installAudioProbe);
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  return { page, errors };
}

async function checkPackage(browser) {
  const { page, errors } = await open(browser, `import { tastie, Toaster } from "tastie";
    import { createRoot } from "react-dom/client";
    window.tastie = tastie;
    const start = () => { window.uploadId = tastie.loading("Uploading photo.png"); };
    createRoot(document.querySelector("#root")).render(<><button onClick={start}>Start</button><Toaster duration={null} /></>);`);
  await page.locator(".tastie-status").waitFor({ state: "attached" });
  const api = (body, ...args) => page.evaluate(new Function("args", "const { tastie } = window; " + body), args);
  const title = page.locator(".tastie-pill strong");
  const bar = page.locator(".tastie-progress");

  // Indeterminate loading is unchanged until progress is reported. A real click unlocks audio.
  await page.getByRole("button", { name: "Start" }).click();
  await title.getByText("Uploading photo.png").waitFor();
  const id = await page.evaluate(() => window.uploadId);
  await expectNotes(page, loadingCue);
  assert.equal(await bar.getAttribute("aria-hidden"), "true");
  assert.equal(await bar.getAttribute("role"), null);
  // Indeterminate: one SVG stroke laps the pill's edge; there is no track until progress is measured.
  assert.equal(await bar.evaluate(el => el.tagName.toLowerCase()), "svg");
  assert.equal(await bar.locator(".tastie-run").evaluate(el => getComputedStyle(el).animationName), "tastie-lap");
  assert.equal(await bar.locator(".tastie-track").count(), 0);
  assert.equal(await page.locator(".tastie-percent").count(), 0);

  // Record anything a tick could disturb: nodes, classes, live text, sounds, pill morphs.
  await page.waitForTimeout(700); // Let the arrival animations finish.
  await page.evaluate(() => {
    const status = document.querySelector(".tastie-status");
    window.liveLog = [status.textContent];
    new MutationObserver(() => window.liveLog.push(status.textContent)).observe(status, { childList: true, characterData: true, subtree: true });
    window.nodes = [".tastie-toast", ".tastie-pill", ".tastie-progress", ".tastie-signal"].map(s => document.querySelector(s));
    window.morphs = 0;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) { window.morphs++; return animate.apply(this, args); };
  });

  const widths = new Set();
  for (const [input, shown] of [[0, 0], [9.4, 9], [33.5, 34], [99, 99], [150, 100], [-5, 0], [100, 100]]) {
    assert.equal(await api("return tastie.progress(args[0], args[1]);", id, input), true);
    assert.equal(await bar.getAttribute("aria-valuenow"), String(shown));
    assert.equal(await page.locator(".tastie-percent").textContent(), shown + "%");
    // Determinate: the stroke covers the reported share of the edge (pathLength is 1).
    const dash = await bar.locator(".tastie-run").evaluate(el => el.style.strokeDasharray);
    assert.ok(Math.abs(parseFloat(dash) * 100 - shown) <= 0.5, `stroke ${dash} for ${shown}%`);
    widths.add(await page.locator(".tastie-pill").evaluate(el => el.offsetWidth));
  }
  assert.equal(await bar.getAttribute("role"), "progressbar");
  assert.equal(await bar.getAttribute("aria-label"), "Uploading photo.png");
  assert.equal(await bar.getAttribute("aria-hidden"), null);
  assert.equal(await bar.locator(".tastie-run").evaluate(el => getComputedStyle(el).animationName), "none");
  assert.equal(await bar.locator(".tastie-track").count(), 1);
  assert.equal(await page.getByRole("progressbar", { name: "Uploading photo.png" }).count(), 1);
  assert.equal(widths.size, 1, "percentage ticks must not resize the pill: " + [...widths]);
  assert.equal(await page.evaluate(() => window.morphs), 0, "no pill morph animation on ticks");
  assert.equal(await page.evaluate(() => [".tastie-toast", ".tastie-pill", ".tastie-progress", ".tastie-signal"]
    .every((s, i) => document.querySelector(s) === window.nodes[i])), true, "ticks must not remount (restart animations)");
  assert.equal(await page.locator(".tastie-toast").getAttribute("class"), "tastie-toast tastie-is-playing");
  assert.deepEqual(await page.evaluate(() => window.liveLog), ["Uploading photo.png"], "ticks must not rewrite the announcement");
  await page.waitForTimeout(150);
  assert.deepEqual(await page.evaluate(() => window.toastNotes), [], "ticks must not replay sound");

  await assert.rejects(api("tastie.progress(args[0], NaN);", id), /must be a number/);
  await assert.rejects(api("tastie.progress(args[0], '50');", id), /must be a number/);
  await assert.rejects(api('tastie.settle(args[0], "info", "x");', id), /success" or "error/);

  // Settle: success replaces the loading phase once; later updates are stale.
  assert.equal(await api('return tastie.settle(args[0], "success", { title: "Upload complete", message: "photo.png" });', id), true);
  await title.getByText("Upload complete").waitFor();
  await expectNotes(page, successCue);
  assert.equal(await page.locator(".tastie-toast").getAttribute("data-phase"), "success");
  assert.equal(await bar.count(), 0);
  assert.equal(await page.locator(".tastie-percent").count(), 0);
  assert.equal(await api("return tastie.progress(args[0], 50);", id), false);
  assert.equal(await api('return tastie.settle(args[0], "error", "Late failure");', id), false);
  assert.equal(await title.textContent(), "Upload complete");
  assert.equal(await bar.count(), 0);

  // Dismissed: stale progress and settle cannot revive it.
  const gone = await api('const id = tastie.loading("Uploading b.png"); tastie.progress(id, 20); tastie.dismiss(id); return id;');
  await page.locator(".tastie-toast").waitFor({ state: "detached" });
  assert.equal(await api("return tastie.progress(args[0], 60);", gone), false);
  assert.equal(await api('return tastie.settle(args[0], "success", "Revived?");', gone), false);
  await page.waitForTimeout(100);
  assert.equal(await page.locator(".tastie-toast").count(), 0);

  // Replaced: a newer toast is untouched by the older upload's updates.
  const old = await api('return tastie.loading("Uploading c.png");');
  await api('tastie.info("Newer notice");');
  assert.equal(await api("return tastie.progress(args[0], 70);", old), false);
  assert.equal(await api('return tastie.settle(args[0], "error", "Old failure");', old), false);
  assert.equal(await title.textContent(), "Newer notice");
  assert.equal(await page.locator(".tastie-toast").getAttribute("data-phase"), "info");

  // Promise behavior is preserved: it settles its own toast, and a replaced one keeps its result without overwriting.
  const result = await page.evaluate(async () => {
    let finish;
    const saved = window.tastie.promise(new Promise(resolve => { finish = resolve; }), { loading: "Saving", success: v => "Saved " + v, error: "Failed" });
    finish(7);
    return saved;
  });
  assert.equal(result, 7);
  await title.getByText("Saved 7").waitFor();
  const rejected = await page.evaluate(async () => {
    const saved = window.tastie.promise(Promise.reject(Error("boom")), { loading: "Saving", success: "Saved", error: e => "Failed: " + e.message });
    return saved.catch(error => error.message);
  });
  assert.equal(rejected, "boom");
  await title.getByText("Failed: boom").waitFor();
  const stale = await page.evaluate(async () => {
    let finish;
    const saved = window.tastie.promise(new Promise(resolve => { finish = resolve; }), { loading: "Old", success: "Old done", error: "Old error" });
    window.tastie.success("New request");
    finish(1);
    return saved;
  });
  assert.equal(stale, 1);
  await page.waitForTimeout(50);
  assert.equal(await title.textContent(), "New request");

  assert.deepEqual(errors, []);
  await page.close();
}

async function checkStudioSnippet(browser) {
  const studio = await browser.newPage();
  await studio.goto(pathToFileURL(studioPage).href);
  await studio.getByLabel("React export format").selectOption("package");
  await studio.getByRole("button", { name: "Upload", exact: true }).click();
  for (const outcome of ["success", "error"]) {
    await studio.getByLabel("Upload result").selectOption(outcome);
    const code = await studio.locator("#snippet").textContent();
    assert.match(code, /SIMULATED progress/);
    assert.match(code, /tastie\.progress\(id, percent\)/);
    assert.match(code, /tastie\.settle\(id, "success"/);
    assert.equal(/tastie\.settle\(id, "error"/.test(code), outcome === "error");
    assert.doesNotMatch(code, /tastie\.promise/);
    const { page, errors } = await open(browser, `import { createRoot } from "react-dom/client";\n${code}\ncreateRoot(document.querySelector("#root")).render(<TastieDemo />);`);
    const title = page.locator(".tastie-pill strong");
    await page.getByRole("button", { name: "Upload file", exact: true }).click();
    await title.getByText("Uploading…").waitFor();
    await page.waitForFunction(() => Number(document.querySelector(".tastie-progress")?.getAttribute("aria-valuenow")) >= 40);
    assert.equal(await page.locator(".tastie-toast").getAttribute("data-phase"), "loading");
    await expectNotes(page, loadingCue); // Only the opening cue, despite many ticks.
    if (outcome === "success") {
      await title.getByText("Upload complete").waitFor({ timeout: 5000 });
      await expectNotes(page, successCue);
    } else {
      await title.getByText("Upload failed").waitFor({ timeout: 5000 });
      await page.locator(".tastie-toast").hover();
      await page.getByRole("button", { name: "Retry", exact: true }).click();
      await title.getByText("Retrying upload").waitFor();
      await page.waitForFunction(() => document.querySelector(".tastie-progress")?.getAttribute("aria-valuenow") > 0);
      await title.getByText("Upload complete").waitFor({ timeout: 5000 });
    }
    // Dismissing mid-upload stops the simulated reporter and the toast stays gone.
    await page.getByRole("button", { name: "Upload file", exact: true }).click();
    await page.waitForFunction(() => document.querySelector(".tastie-progress")?.getAttribute("aria-valuenow") > 10);
    await page.mouse.move(0, 0);
    await page.getByRole("button", { name: "Dismiss toast" }).click();
    await page.locator(".tastie-toast").waitFor({ state: "detached" });
    await page.waitForTimeout(3000);
    assert.equal(await page.locator(".tastie-toast").count(), 0, "stale upload must not revive the toast");
    assert.deepEqual(errors, []);
    await page.close();
  }
  await studio.close();
}

async function main() {
  const browser = await chromium.launch();
  try {
    await checkPackage(browser);
    console.log("package: measured progress, silent ticks, no remount/morph, settle, stale/dismiss/replace guards, promise passed");
    await checkStudioSnippet(browser);
    console.log("studio: generated Upload snippet runs simulated progress and settles (success, error + retry, dismiss) passed");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
