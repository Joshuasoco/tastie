// Auto-dismissal pauses for overlapping hover/focus/hidden-tab reasons and resumes with the remaining time.
// Covers the tastie package (source, not the tarball), the Studio preview, and the Studio standalone export.
// Run from the project root: node work/check-pause-remaining.cjs
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");
const { build } = require("esbuild");
const modules = path.resolve("work/tastie-consumer/node_modules");

function fakeVisibility() {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => Boolean(window.pageHidden) });
  window.setPageHidden = hidden => {
    window.pageHidden = hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  };
}

async function bundle(code) {
  const result = await build({
    stdin: { contents: code, loader: "jsx", resolveDir: path.dirname(modules) },
    nodePaths: [modules], bundle: true, jsx: "automatic", write: false,
    alias: { tastie: path.resolve("outputs/tastie/index.js") },
    define: { "process.env.NODE_ENV": '"production"' },
  });
  return result.outputFiles[0].text;
}

// Duration is 3000 ms everywhere.
async function scenario(page, name, { show, toast, inside, away, hover = toast }) {
  const visible = async () => (await page.locator(toast).count()) > 0 && page.locator(toast).first().isVisible();
  const expect = async (want, why) => assert.equal(await visible(), want, `${name}: ${why}`);

  await show();
  await page.clock.runFor(2000);
  await expect(true, "shown before its duration ends");
  await page.locator(hover).hover();
  await page.clock.runFor(10000);
  await expect(true, "hover pauses");
  await page.locator(inside).focus();
  await page.mouse.move(1, 1);
  await page.clock.runFor(10000);
  await expect(true, "focus keeps it paused after hover ends");
  await page.evaluate(() => window.setPageHidden(true));
  await page.locator(away).focus();
  await page.clock.runFor(10000);
  await expect(true, "hidden tab keeps it paused after focus leaves");
  await page.evaluate(() => window.setPageHidden(false));
  await page.clock.runFor(800);
  await expect(true, "resumes with about 1000 ms left, not 0");
  await page.clock.runFor(400);
  await expect(false, "resumes with remaining time, not a fresh 3000 ms");

  await show();
  await page.clock.runFor(2000);
  await show(); // A fresh toast gets the full duration, and the first toast's timer cannot dismiss it.
  await page.clock.runFor(2500);
  await expect(true, "fresh toast gets its full duration");
  await page.clock.runFor(700);
  await expect(false, "fresh toast dismisses after its duration");
  console.log(`${name}: overlapping pauses and remaining-time resume passed`);
}

async function main() {
  const browser = await chromium.launch();
  const errors = [];
  const newPage = async () => {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.on("pageerror", error => errors.push(error.message));
    await page.clock.install();
    await page.addInitScript(fakeVisibility);
    return page;
  };
  try {
    // 1. Package Toaster from source.
    const pkg = await newPage();
    await pkg.setContent('<button id="away">Away</button><div id="root"></div>');
    await pkg.evaluate(fakeVisibility);
    await pkg.addScriptTag({ content: await bundle(`
      import { createRoot } from "react-dom/client";
      import { tastie, Toaster } from "tastie";
      window.tastie = tastie;
      createRoot(document.querySelector("#root")).render(<Toaster duration={3000} sound={false} />);`) });
    const live = ".tastie-toast.tastie-is-playing";
    await scenario(pkg, "package", {
      show: () => pkg.evaluate(() => window.tastie.success({ title: "Saved", action: { label: "Open", onClick() {} } })),
      toast: live, hover: ".tastie-pill", inside: ".tastie-toast-action", away: "#away",
    });
    // Loading and sticky toasts still never auto-dismiss; a settled promise toast gets the full duration.
    await pkg.evaluate(() => { window.done = new Promise(resolve => { window.finish = resolve; }); window.tastie.promise(window.done, { loading: "Saving", success: "Saved" }); });
    await pkg.clock.runFor(20000);
    assert.equal(await pkg.locator(live).count(), 1, "package: loading toast stays");
    await pkg.evaluate(() => window.finish());
    await pkg.clock.runFor(2900);
    assert.equal(await pkg.locator(live + " strong").textContent(), "Saved", "package: settled toast gets full duration");
    await pkg.clock.runFor(200);
    assert.equal(await pkg.locator(live).count(), 0, "package: settled toast dismisses");
    await pkg.evaluate(() => window.tastie.info({ title: "Sticky", duration: null }));
    await pkg.clock.runFor(20000);
    assert.equal(await pkg.locator(live).count(), 1, "package: sticky toast stays");
    await pkg.locator(".tastie-dismiss").focus();
    await pkg.evaluate(() => window.tastie.success("Replaced a focused toast"));
    await pkg.clock.runFor(3200);
    assert.equal(await pkg.locator(live).count(), 0, "package: removed focus target does not keep its replacement paused");

    // Removing a focused action updates the same toast, so there is no new ID to reset focus.
    const id = await pkg.evaluate(() => window.tastie.info({ title: "Moved", action: { label: "Undo", onClick() {} } }));
    await pkg.locator(".tastie-toast-action").waitFor();
    await pkg.clock.runFor(2000);
    await pkg.locator(".tastie-toast-action").focus();
    await pkg.locator(".tastie-toast[data-paused]").waitFor();
    await pkg.clock.runFor(4000);
    assert.equal(await pkg.evaluate(id => window.tastie.update(id, { action: undefined }), id), true);
    await pkg.locator(".tastie-toast:not([data-paused])").waitFor({ timeout: 2000 });
    await pkg.clock.runFor(800);
    assert.equal(await pkg.locator(live).count(), 1, "package: removing an action keeps the remaining time");
    await pkg.clock.runFor(400);
    assert.equal(await pkg.locator(live).count(), 0, "package: removing a focused action resumes the countdown");

    // 2. Studio live preview.
    const studio = await newPage();
    await studio.goto(pathToFileURL(path.resolve("outputs/toast-studio.html")).href);
    await studio.getByRole("button", { name: "Copy link", exact: true }).click();
    await studio.locator("#duration").selectOption("3000");
    await scenario(studio, "studio preview", {
      show: () => studio.locator("#play").click(), toast: "#toast", inside: "#dismiss", away: "#play",
    });

    // 3. Studio standalone export.
    await studio.getByLabel("React export format").selectOption("standalone");
    const code = await studio.locator("#snippet").textContent();
    assert.match(code, /const duration = 3000;/);
    const exported = await newPage();
    await exported.setContent('<div id="root"></div>');
    await exported.evaluate(fakeVisibility);
    await exported.addScriptTag({ content: await bundle(`import { createRoot } from "react-dom/client";\n${code}\ncreateRoot(document.querySelector("#root")).render(<ToastStudioDemo />);`) });
    await scenario(exported, "studio standalone export", {
      show: () => exported.getByRole("button", { name: "Copy link", exact: true }).click(),
      toast: ".toast", inside: ".dismiss", away: "button[aria-label='Sound effects']",
    });

    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
