const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const {installAudioProbe, expectNotes} = require("./audio-probe.cjs");
const { chromium } = require("/Users/joshuaco/.npm/_npx/31e32ef8478fbf80/node_modules/playwright");
const { webkit } = require("/Users/joshuaco/.npm/_npx/13ab0715f9f30c2e/node_modules/playwright");
const { parse } = require("/Users/joshuaco/.npm/_npx/af752b90495482d7/node_modules/@babel/parser");

async function verify(engine, name) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 850 }, reducedMotion: "reduce" });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const remoteRequests = [];
    page.on("request", request => { if (/^https?:/.test(request.url())) remoteRequests.push(request.url()); });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async text => {
          if (window.rejectClipboard) throw new Error("Clipboard unavailable");
          window.copiedCode = text;
        } },
      });
    });
    await page.addInitScript(installAudioProbe);
    await page.goto(pathToFileURL(path.resolve("outputs/toast-studio.html")).href);
    await page.getByLabel("React export format").selectOption("standalone");
    const press = (name) => page.getByRole("button", { name, exact: true }).click();
    const phase = () => page.locator("#toast").getAttribute("data-phase");
    const text = (selector) => page.locator(selector).textContent();
    const code = () => text("#snippet");
    const checkSnippet = async () => parse(await code(), { sourceType: "module", plugins: ["jsx"] });

    assert.equal(await text("#toast-title"), "Upload complete");
    assert.equal(await text(".byline"), "By Joshua Co");
    assert.equal(await page.locator("#toast").getAttribute("data-position"), "top-center");
    assert.equal(await page.locator(".pill").evaluate(el => getComputedStyle(el).backgroundColor), "rgb(27, 27, 27)");
    for (const [name, left, right] of [
      ["Top left", false, true], ["Top right", true, false],
      ["Bottom left", false, true], ["Bottom right", true, false],
      ["Bottom center", true, true], ["Top center", true, true],
    ]) {
      await press(name);
      const joins = await page.locator(".pill").evaluate(pill => ["::before", "::after"].map(side =>
        getComputedStyle(pill, side).display === "block" && getComputedStyle(pill, side).content !== "none"));
      assert.deepEqual(joins, [left, right], name);
    }
    await checkSnippet();
    assert.deepEqual(await page.evaluate(() => window.toastNotes), []);
    assert.match(await code(), /from "react"/);
    assert.doesNotMatch(await code(), /sileo/i);
    if (name === "Chromium") await page.screenshot({ path: "work/toast-studio-desktop.png", fullPage: true });
    await page.clock.install();
    await page.getByLabel("Title", { exact: true }).fill('Custom "success"');
    await page.getByLabel("Message", { exact: true }).fill('</script> <b>Plain text</b> & safe');
    assert.equal(await text("#toast-message"), '</script> <b>Plain text</b> & safe');
    assert.equal(await page.locator("#toast-message b").count(), 0);
    assert.match(await code(), /\\u003c/);
    await page.locator("#fill").fill("#101010");
    assert.equal(await page.locator("#toast").evaluate(el => el.style.getPropertyValue("--toast-ink")), "#ffffff");
    await press("Bottom center");
    assert.equal(await page.locator("#toast").getAttribute("data-position"), "bottom-center");
    assert.match(await code(), /bottom-center/);

    await page.getByLabel("Upload result").selectOption("error");
    await page.getByLabel("Title", { exact: true }).fill("Connection lost");
    assert.equal(await text("#toast-title"), "Connection lost");
    assert.match(await code(), /Connection lost/);
    assert.match(await code(), /Custom \\"success\\"/);
    await checkSnippet();
    await press("Play toast");
    assert.equal(await phase(), "loading");
    assert.equal(await page.locator("#toast-body").isVisible(), false);
    await expectNotes(page, [[440, "sine"], [523, "sine"]]);
    await page.clock.runFor(2900);
    assert.equal(await phase(), "error");
    assert.equal(await page.locator("#toast-body").isVisible(), true);
    await expectNotes(page, [[294, "triangle"], [196, "triangle"]]);
    await press("Retry");
    assert.equal(await phase(), "retrying");
    await expectNotes(page, [[330, "triangle"], [440, "triangle"], [587, "triangle"]]);
    await page.clock.runFor(1400);
    assert.equal(await phase(), "success");
    assert.equal(await text("#toast-title"), 'Custom "success"');
    await expectNotes(page, [[523, "sine"], [659, "sine"], [784, "sine"]]);

    await press("Sound effects");
    assert.equal(await page.getByRole("button", { name: "Sound effects" }).getAttribute("aria-pressed"), "false");
    assert.match(await code(), /const \[soundEnabled, setSoundEnabled\] = useState\(false\)/);
    await press("Play toast");
    await page.clock.runFor(2900);
    assert.equal(await phase(), "success");
    assert.deepEqual(await page.evaluate(() => window.toastNotes), []);
    await press("Sound effects");
    await press("Delete");
    await press("Play toast");
    await expectNotes(page, [[320, "sine"], [185, "sine"]]);
    await press("Undo");
    await expectNotes(page, [[392, "sine"], [587, "sine"], [740, "sine"]]);
    await press("Upload");
    await press("Sound effects");

    await press("Copy React");
    assert.equal(await text("#copy-feedback"), "Copied");
    assert.equal(await page.evaluate(() => window.copiedCode), await code());
    await page.evaluate(() => { window.rejectClipboard = true; });
    await press("Copy React");
    assert.match(await text("#copy-feedback"), /Code selected/);
    assert.equal(await page.evaluate(() => getSelection().toString()), await code());

    await page.getByLabel("Dismiss after").selectOption("3000");
    await press("Play toast");
    await page.clock.runFor(6000);
    assert.equal(await page.locator("#toast").isVisible(), false);

    await press("Delete");
    await checkSnippet();
    assert.match(await code(), /"target": "restored"/);
    await press("Undo");
    assert.equal(await text("#toast-title"), "File restored");
    await press("Play toast");
    assert.equal(await text("#toast-title"), "File moved to Trash");
    await page.getByRole("button", { name: "Dismiss toast" }).focus();
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#toast").isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement.id), "play");

    await press("Payment");
    await checkSnippet();
    await press("Retry");
    assert.equal(await phase(), "retrying");
    await page.clock.runFor(1400);
    assert.equal(await text("#toast-title"), "Payment received");
    await press("Reset");
    assert.equal(await text("#toast-title"), "Payment failed");
    await page.clock.runFor(11000);
    assert.equal(await page.locator("#toast").isVisible(), true);
    await press("Dismiss toast");
    assert.equal(await page.locator("#toast").isVisible(), false);
    await press("Play toast");
    assert.equal(await page.locator("#toast").isVisible(), true);

    for (const width of [320, 390, 660, 760, 1280]) {
      await page.setViewportSize({ width, height: 850 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth), `overflow at ${width}px`);
      const stage = await page.locator(".stage").boundingBox();
      const toast = await page.locator("#toast").boundingBox();
      assert.ok(toast.x >= stage.x && toast.x + toast.width <= stage.x + stage.width + 1);
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(remoteRequests, []);
    if (name === "Chromium") {
      await page.setViewportSize({ width: 390, height: 850 });
      await press("Upload");
      await page.screenshot({ path: "work/toast-studio-mobile.png", fullPage: true });
    }
    console.log(`${name}: workflows, JSX parsing, copy/fallback, keyboard dismissal, timer, responsive widths, and offline loading, audio cues, and mute passed`);
  } finally {
    await browser.close();
  }
}

const targets = process.argv[2] === "webkit" ? [webkit, "WebKit"] : [chromium, "Chromium"];
verify(...targets).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
