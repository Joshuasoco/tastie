// Checks volume, copy install, saved presets, upload progress, and swipe-to-dismiss in the playground.
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { installAudioProbe, expectNotes } = require("./audio-probe.cjs");
const { chromium } = require("/Users/joshuaco/.npm/_npx/31e32ef8478fbf80/node_modules/playwright");

const url = pathToFileURL(path.resolve("outputs/toast-studio.html")).href;

function trackGains() {
  window.gains = [];
  const create = AudioContext.prototype.createGain;
  AudioContext.prototype.createGain = function () {
    const node = create.call(this);
    window.gains.push(node);
    return node;
  };
}

async function main() {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, hasTouch: true });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { value: { writeText: async text => { window.copied = text; } } });
    });
    await context.addInitScript(installAudioProbe);
    await context.addInitScript(trackGains);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(url);
    const text = selector => page.locator(selector).textContent();
    const press = name => page.getByRole("button", { name, exact: true }).click();

    // 1. Volume + Test sound.
    await page.locator("#volume").fill("50");
    assert.match(await text("#snippet"), /volume=\{0\.5\}/);
    await press("Test sound");
    await expectNotes(page, [[523, "sine"], [659, "sine"], [784, "sine"]]); // Upload rests on success
    assert.equal(Math.round(await page.evaluate(() => window.gains[0].gain.value) * 1000), 130);
    await page.locator("#volume").fill("100");
    assert.doesNotMatch(await text("#snippet"), /volume=/);
    await press("Payment");
    await press("Test sound");
    await expectNotes(page, [[294, "triangle"], [196, "triangle"]]); // The selected action's own cue.
    await press("Sound effects");
    assert.equal(await page.locator("#volume").isDisabled(), true);
    assert.equal(await page.locator("#test-sound").isDisabled(), true);
    await press("Sound effects");
    assert.equal(await page.locator("#volume").isDisabled(), false);
    await press("Upload");

    // 2. Copy install command.
    assert.equal(await page.locator("#copy-install").isVisible(), true);
    await page.locator("#copy-install").click();
    assert.equal(await page.evaluate(() => window.copied), "npm install tastie@^0.2.0");
    assert.equal(await text("#copy-feedback"), "Copied");
    await page.getByLabel("React export format").selectOption("standalone");
    assert.equal(await page.locator("#copy-install").isVisible(), false);
    await page.getByLabel("React export format").selectOption("package");

    // 3. Saved presets survive a refresh, restore every field, and reject tampered storage.
    await press("Delete");
    await page.getByLabel("Title", { exact: true }).fill("Brand delete");
    await page.getByLabel("Message", { exact: true }).fill("Brand message");
    await page.locator("#fill").fill("#ff5500");
    await press("Bottom left");
    await page.locator("#volume").fill("35");
    await press("Sound effects");
    await page.getByLabel("Preset name").fill("Brand success");
    await press("Save");
    assert.equal(await page.getByLabel("Preset name").inputValue(), "");
    await page.getByLabel("Preset name").fill("brand SUCCESS"); // Same name replaces, not duplicates.
    await press("Save");
    assert.equal(await page.locator("#saved-list .apply").count(), 1);

    await page.evaluate(() => {
      const list = JSON.parse(localStorage.getItem("tastie-studio-presets"));
      list.push({ name: "<img src=x onerror=alert(1)>", workflow: "__proto__", outcome: "success", title: "", message: "", fill: "red", duration: "1", position: "x", sound: true, volume: 9 });
      list.push(null, 7, { name: 5 });
      localStorage.setItem("tastie-studio-presets", JSON.stringify(list));
    });
    await page.reload();
    assert.equal(await page.locator("#saved-list .apply").count(), 1);
    assert.equal(await page.locator("#saved-list .apply").textContent(), "brand SUCCESS");
    assert.equal(await text("#toast-title"), "Upload complete"); // Fresh page starts from the default.
    await page.locator("#saved-list .apply").click();
    assert.equal(await page.getByLabel("Title", { exact: true }).inputValue(), "Brand delete");
    assert.equal(await page.getByLabel("Message", { exact: true }).inputValue(), "Brand message");
    assert.equal(await page.locator("#fill").inputValue(), "#ff5500");
    assert.equal(await page.locator("#toast").getAttribute("data-position"), "bottom-left");
    assert.equal(await page.locator("#volume").inputValue(), "35");
    assert.equal(await page.getByRole("button", { name: "Sound effects" }).getAttribute("aria-pressed"), "false");
    assert.equal(await page.getByRole("button", { name: "Delete", exact: true }).getAttribute("aria-pressed"), "true");
    await page.getByRole("button", { name: "Delete brand SUCCESS" }).click();
    assert.equal(await page.locator("#saved-list").isHidden(), true);
    await page.reload();
    assert.equal(await page.locator("#saved-list").isHidden(), true);

    // 4. Upload progress counts up, then the success toast sounds.
    await page.clock.install();
    await press("Play toast");
    await page.clock.runFor(160); // The visible toast fades out for 150ms before replaying.
    assert.match(await text("#toast-title"), /^Uploading… \d+%$/);
    await page.clock.runFor(1300);
    const pct = Number((await text("#toast-title")).match(/(\d+)%/)[1]);
    assert.ok(pct >= 45 && pct <= 55, "progress near halfway, got " + pct);
    assert.equal(await page.locator("#toast").getAttribute("data-phase"), "loading");
    await page.evaluate(() => window.toastNotes.splice(0));
    await page.clock.runFor(1700);
    assert.equal(await page.locator("#toast").getAttribute("data-phase"), "success");
    assert.equal(await text("#toast-title"), "Upload complete");
    await expectNotes(page, [[523, "sine"], [659, "sine"], [784, "sine"]]);

    // 5. Swipe to dismiss, with the close button still working.
    const page2 = await context.newPage(); // A page without the fake clock.
    page2.on("pageerror", error => errors.push(error.message));
    await page2.goto(url);
    await page2.getByRole("button", { name: "Delete", exact: true }).click(); // Sticky, so it stays until dismissed.
    await page2.getByRole("button", { name: "Play toast", exact: true }).click();
    const client = await context.newCDPSession(page2);
    const touch = (type, x, y) => client.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    const center = async () => {
      const box = await page2.locator("#toast .pill").boundingBox();
      return [box.x + box.width / 2, box.y + box.height / 2];
    };
    await page2.waitForTimeout(800);
    let [x, y] = await center();
    await touch("touchStart", x, y);
    for (const dx of [10, 20, 30]) await touch("touchMove", x + dx, y);
    await touch("touchEnd");
    await page2.waitForTimeout(500);
    assert.equal(await page2.locator("#toast").isVisible(), true, "short swipe snaps back");
    assert.equal(await page2.locator("#toast").evaluate(el => el.style.transform), "");
    [x, y] = await center();
    await touch("touchStart", x, y);
    for (const dx of [20, 60, 110, 160]) await touch("touchMove", x + dx, y);
    await touch("touchEnd");
    await page2.locator("#toast").waitFor({ state: "hidden", timeout: 3000 });
    await page2.getByRole("button", { name: "Play toast", exact: true }).click();
    await page2.getByRole("button", { name: "Dismiss toast" }).click();
    await page2.locator("#toast").waitFor({ state: "hidden", timeout: 3000 });
    await page2.getByRole("button", { name: "Play toast", exact: true }).click();
    assert.equal(await page2.locator("#toast").isVisible(), true, "toast shows again after a swipe dismissal");
    await page2.waitForTimeout(600); // Let the arrival animation finish.
    assert.equal(await page2.locator("#toast").evaluate(el => getComputedStyle(el).opacity), "1");

    assert.deepEqual(errors, []);
    console.log("volume, copy install, saved presets, upload progress, and swipe passed");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
