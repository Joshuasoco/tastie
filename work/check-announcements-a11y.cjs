// DOM-level check of screen-reader live-region text in the Studio preview and the React package.
// It records what the role="status" regions contain; it does not drive a real screen reader.
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");
const { build } = require("esbuild");

const LIVE = "[aria-live],[role=status],[role=alert],[role=log],[role=timer],[role=marquee],[role=progressbar]";

// Logs every distinct text the live region takes, one entry per mutation batch.
function recordLive(selector) {
  const region = document.querySelector(selector);
  window.liveLog = [];
  new MutationObserver(() => {
    if (window.liveLog.at(-1) !== region.textContent) window.liveLog.push(region.textContent);
  }).observe(region, { childList: true, characterData: true, subtree: true });
}

async function checkStudio(browser) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.clock.install();
  await page.goto(pathToFileURL(path.resolve("outputs/toast-studio.html")).href);
  const region = page.locator("#announcement");
  assert.equal(await region.getAttribute("role"), "status");
  assert.equal(await region.getAttribute("aria-atomic"), "true");
  assert.equal(await page.locator("#toast-title").evaluate((el, live) => el.closest(live)?.id ?? null, LIVE), null, "toast title must not sit in a live region");
  await page.evaluate(recordLive, "#announcement");

  await page.getByRole("button", { name: "Sound effects" }).click(); // Mute; audio is out of scope here.
  await page.getByRole("button", { name: "Play toast", exact: true }).click();
  await page.clock.runFor(160);
  const ticks = new Set();
  for (let i = 0; i < 10; i++) {
    ticks.add(await page.locator("#toast-title").textContent());
    await page.clock.runFor(200);
  }
  assert.ok([...ticks].filter(t => /^Uploading… \d+%$/.test(t)).length >= 5, "upload % ticked: " + [...ticks]);
  assert.deepEqual(await page.evaluate(() => window.liveLog), ["Uploading…"], "ticks must not re-announce");

  await page.clock.runFor(1500);
  assert.equal(await page.locator("#toast").getAttribute("data-phase"), "success");
  const message = await page.locator("#toast-message").textContent();
  assert.ok(message, "default upload success has a message");
  assert.deepEqual(await page.evaluate(() => window.liveLog), ["Uploading…", "Upload complete. " + message]);

  // Action/dismiss buttons keep accessible names; dismissing from inside the toast returns focus to Play.
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Play toast", exact: true }).click();
  await page.clock.runFor(200);
  assert.equal(await page.getByRole("button", { name: "Undo", exact: true }).isVisible(), true);
  await page.getByRole("button", { name: "Dismiss toast" }).focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => document.activeElement.id), "play");
  assert.deepEqual(errors, []);
  await page.close();
}

async function checkPackage(browser) {
  const modules = path.resolve("work/tastie-consumer/node_modules");
  const bundle = await build({
    stdin: {
      contents: `import { tastie, Toaster } from ${JSON.stringify(path.resolve("outputs/tastie/index.js"))};
        import { createRoot } from "react-dom/client";
        window.tastie = tastie;
        createRoot(document.querySelector("#root")).render(<><button id="trigger">Trigger</button><Toaster sound={false} duration={null} /></>);`,
      loader: "jsx",
      resolveDir: path.dirname(modules),
    },
    nodePaths: [modules],
    bundle: true,
    jsx: "automatic",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.setContent('<div id="root"></div>');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.locator(".tastie-status").waitFor({ state: "attached" });
  const region = page.locator(".tastie-status");
  assert.equal(await region.getAttribute("role"), "status");
  assert.equal(await region.getAttribute("aria-atomic"), "true");
  await page.evaluate(recordLive, ".tastie-status");

  // Promise: one announcement per phase, the success one includes its message.
  await page.evaluate(() => {
    let finish;
    window.saved = window.tastie.promise(new Promise(resolve => { finish = resolve; }), {
      loading: "Saving file", success: name => ({ title: "File saved", message: name }), error: "Save failed",
    });
    window.finish = finish;
  });
  await page.locator(".tastie-pill strong").getByText("Saving file").waitFor();
  await page.locator(".tastie-pill").hover(); // The transparent space beside the pill passes clicks through.
  await page.mouse.move(0, 0);
  await page.evaluate(() => window.finish("report.pdf"));
  await page.locator(".tastie-pill strong").getByText("File saved").waitFor();
  await page.locator(".tastie-pill").hover();
  assert.deepEqual(await page.evaluate(() => window.liveLog), ["Saving file", "File saved. report.pdf"]);
  assert.equal(await page.locator(".tastie-toast").evaluate((el, live) => el.closest(live), LIVE), null, "toast body must not sit in a live region");

  // Title punctuation is not doubled; action and dismiss buttons keep names; Escape restores focus.
  await page.locator("#trigger").focus();
  await page.evaluate(() => window.tastie.info({ title: "Moved to Trash.", message: "Undo within 6 s.", action: { label: "Undo", onClick() {} } }));
  await page.getByRole("button", { name: "Undo", exact: true }).focus();
  assert.equal(await page.getByRole("button", { name: "Dismiss toast" }).count(), 1);
  assert.equal(await region.textContent(), "Moved to Trash. Undo within 6 s.");
  await page.keyboard.press("Escape");
  await page.locator(".tastie-toast").waitFor({ state: "detached" });
  assert.equal(await page.evaluate(() => document.activeElement.id), "trigger");
  assert.equal(await region.textContent(), "");

  // Replacing a focused toast (Undo shows a new toast, or another notice arrives) also restores focus.
  const showUndo = async () => {
    await page.locator("#trigger").focus();
    await page.evaluate(() => window.tastie.info({ title: "Moved to Trash", action: { label: "Undo", onClick: () => window.tastie.success("Restored") } }));
    await page.getByRole("button", { name: "Undo", exact: true }).focus();
  };
  await showUndo();
  await page.keyboard.press("Enter");
  await page.locator(".tastie-pill strong").getByText("Restored").waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.id), "trigger", "Undo replacing its toast keeps focus");
  await showUndo();
  await page.evaluate(() => window.tastie.success("Link copied"));
  await page.locator(".tastie-pill strong").getByText("Link copied").waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.id), "trigger", "an arriving toast keeps focus");

  // Fill: #rgb gets contrasting text; non-hex values fall back to the default and load nothing.
  const requests = [];
  page.on("request", request => requests.push(request.url()));
  const pill = () => page.locator(".tastie-pill").evaluate(el => [getComputedStyle(el).backgroundColor, getComputedStyle(el.querySelector("strong")).color]);
  await page.evaluate(() => window.tastie.success({ title: "Light", fill: "#fff" }));
  await page.locator(".tastie-pill strong").getByText("Light").waitFor();
  assert.deepEqual(await pill(), ["rgb(255, 255, 255)", "rgb(0, 0, 0)"]);
  await page.evaluate(() => window.tastie.success({ title: "Image", fill: "url(https://example.invalid/tastie.png)" }));
  await page.locator(".tastie-pill strong").getByText("Image").waitFor();
  await page.waitForTimeout(200);
  assert.deepEqual(await pill(), ["rgb(27, 27, 27)", "rgb(255, 255, 255)"]);
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  await page.close();

  // Reduced motion also stops the toast's own arrival animation.
  const still = await browser.newPage();
  await still.emulateMedia({ reducedMotion: "reduce" });
  await still.setContent('<div id="root"></div>');
  await still.addScriptTag({ content: bundle.outputFiles[0].text });
  await still.evaluate(() => window.tastie.success("Calm"));
  assert.equal(await still.locator(".tastie-toast").evaluate(el => getComputedStyle(el).animationDuration), "1e-06s");
  const id = await still.evaluate(() => window.tastie.info({ title: "Reminder", icon: "bell" }));
  await still.locator(".tastie-bell").waitFor();
  await still.evaluate(recordLive, ".tastie-status");
  for (const iconStyle of ["linear", "bold", "duo", "fill", "gestalt", "3d", "skeuomorphic", "clay", "illustrated", "glassy", "classic"]) {
    await still.evaluate(({ id, iconStyle }) => window.tastie.update(id, { iconStyle }), { id, iconStyle });
    const bell = still.locator(`[data-icon="${iconStyle}"] .tastie-bell`);
    await bell.waitFor({ timeout: 2000 });
    assert.equal(await bell.getAttribute("aria-hidden"), "true");
    assert.equal(await bell.evaluate(el => getComputedStyle(el).animationName), "none");
  }
  assert.deepEqual(await still.evaluate(() => window.liveLog), [], "restyling the icon must not re-announce the toast");
  await still.close();
}

async function main() {
  const browser = await chromium.launch();
  try {
    await checkStudio(browser);
    console.log("studio: status region, one announcement per phase, silent % ticks, buttons, focus return passed");
    await checkPackage(browser);
    console.log("package: status region, one announcement per phase with message, silent re-renders, buttons, focus return (dismiss and replace), fill, reduced motion passed");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
