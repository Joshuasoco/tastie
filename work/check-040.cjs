// Checks tastie 0.4.0 in the served site (http://127.0.0.1:48716, or SITE): repeat safety, tastie.update, stale IDs, the warning
// cue, offset, icons, focus taken away by an update, the docs demo clicks and the builder's Undo snippet.
// Run from the project root, with the site served: node work/check-040.cjs
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { installAudioProbe } = require("./audio-probe.cjs");

const site = process.env.SITE ?? "http://127.0.0.1:48716";

let page;
async function check(name, run) {
  // Park the pointer away from the toasts, so a hover never pauses a timer under test.
  await page.mouse.move(640, 880);
  await run();
  console.log("ok -", name);
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ["--autoplay-policy=no-user-gesture-required"] });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await context.addInitScript(installAudioProbe);
    await context.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: async text => { window.copied = text; } } }));
    page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(site + "/", { waitUntil: "networkidle" });
    await page.waitForTimeout(2200); // Let the welcome toast arrive and settle.
    await page.evaluate(async () => { window.t = (await import("/tastie/index.js")).tastie; window.t.dismiss(); });
    await page.waitForTimeout(400);
    const notes = () => page.evaluate(() => window.toastNotes.splice(0).map(([hz, wave]) => [hz, wave]));
    const toast = () => page.evaluate(() => {
      const el = document.querySelector(".tastie-toast.tastie-is-playing");
      return el && {
        title: el.querySelector("strong").textContent, count: el.querySelector(".tastie-count")?.textContent ?? null,
        action: el.querySelector(".tastie-toast-action")?.textContent ?? null, fill: el.style.getPropertyValue("--toast-fill"),
        phase: el.dataset.phase, icon: el.querySelector(".tastie-signal").dataset.icon, bell: Boolean(el.querySelector(".tastie-bell")),
        paused: el.hasAttribute("data-paused"), top: el.getBoundingClientRect().top, progress: el.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow") ?? null,
      };
    });

    await check("a repeat counts quietly and keeps none of the old toast's options", async () => {
      await page.evaluate(() => window.t.info({ title: "Saved", fill: "#ffffff", cue: "delete" }));
      await page.waitForTimeout(500);
      assert.ok((await notes()).length > 0, "the first toast plays its cue");
      const first = await page.evaluate(() => window.t.info({ title: "Saved" }));
      const second = await page.evaluate(() => window.t.info({ title: "Saved" }));
      assert.equal(first, second);
      await page.waitForTimeout(500);
      const now = await toast();
      assert.equal(now.count, "×3");
      assert.equal(now.fill, "#1b1b1b", "the white fill from the first toast leaked into the repeat");
      assert.deepEqual(await notes(), [], "a plain repeat replayed its sound");
    });

    await check("two Undo toasts with different handlers stay two toasts, each with its own handler", async () => {
      const ids = await page.evaluate(() => {
        window.undone = [];
        const a = window.t.info({ title: "Moved", duration: null, action: { label: "Undo", onClick: () => window.undone.push("a") } });
        const b = window.t.info({ title: "Moved", duration: null, action: { label: "Undo", onClick: () => window.undone.push("b") } });
        return [a, b];
      });
      assert.notEqual(ids[0], ids[1]);
      await page.waitForTimeout(400);
      assert.equal((await toast()).count, null);
      await page.click(".tastie-is-playing .tastie-toast-action");
      assert.deepEqual(await page.evaluate(() => window.undone), ["b"]);
      // A plain repeat of an action toast drops the action instead of keeping the old Undo.
      await page.evaluate(() => { window.t.info({ title: "Moved", duration: null }); });
      await page.waitForTimeout(300);
      assert.equal((await toast()).action, null);
    });

    await check("the same action object counts as a repeat; counts stop growing at 99+", async () => {
      await page.evaluate(() => {
        const action = { label: "Open", onClick() {} };
        for (let i = 0; i < 120; i++) window.t.success({ title: "Burst", action });
      });
      await page.waitForTimeout(400);
      const now = await toast();
      assert.equal(now.count, "×99+");
      assert.equal(now.action, "Open");
    });

    await check("the warning toast plays its own cue", async () => {
      await notes(); // Drop the cue of the burst's first toast.
      await page.evaluate(() => window.t.warning("Storage almost full"));
      await page.waitForTimeout(700);
      assert.deepEqual(await notes(), [[587, "triangle"], [698, "triangle"], [587, "triangle"]]);
    });

    await check("a timed toast has a 20px disc, concentric with the pill's end, 10px from the title, and no ring", async () => {
      await page.evaluate(() => window.t.warning({ title: "Disc", duration: 4000 }));
      await page.waitForTimeout(700);
      // Layout offsets, not client rects, so the arrival and pop scales never skew the numbers.
      const disc = await page.evaluate(() => {
        const signal = document.querySelector(".tastie-is-playing .tastie-signal"), title = signal.parentElement.querySelector("strong");
        return { size: [signal.offsetWidth, signal.offsetHeight], left: signal.offsetLeft, top: signal.offsetTop, pill: signal.parentElement.offsetHeight,
          gap: title.offsetLeft - signal.offsetLeft - signal.offsetWidth, svgs: signal.querySelectorAll("svg").length };
      });
      assert.deepEqual(disc.size, [20, 20]);
      assert.equal(disc.left + 10, disc.pill / 2, "the disc is not centred on the pill's rounded end");
      assert.equal(disc.top + 10, disc.pill / 2);
      assert.equal(disc.gap, 10);
      assert.equal(disc.svgs, 1, "something besides the icon is drawn in the disc");
    });

    await check("update changes the toast in place: no sound, the countdown keeps its time", async () => {
      const id = await page.evaluate(() => window.t.success({ title: "Draft", duration: 1600 }));
      await page.waitForTimeout(500);
      await notes();
      await page.waitForTimeout(500);
      assert.equal(await page.evaluate(id => window.t.update(id, { title: "Draft saved", message: "In place" }), id), true);
      await page.waitForTimeout(100);
      const now = await toast();
      assert.equal(now.title, "Draft saved");
      assert.deepEqual(await notes(), [], "update replayed the sound");
      await page.waitForTimeout(800); // About 1.9s since it arrived: past its 1.6s.
      assert.equal(await toast(), null, "update reset the timer");
      assert.equal(await page.evaluate(id => window.t.update(id, { title: "Late" }), id), false);
    });

    await check("a new duration restarts the countdown", async () => {
      const id = await page.evaluate(() => window.t.info({ title: "Short", duration: 800 }));
      await page.waitForTimeout(500);
      await page.evaluate(id => window.t.update(id, { duration: 1500 }), id);
      await page.waitForTimeout(900);
      assert.equal((await toast())?.title, "Short", "the new duration did not restart the countdown");
      await page.waitForTimeout(1000);
      assert.equal(await toast(), null);
    });

    await check("update keeps loading and progress; stale IDs return false", async () => {
      const id = await page.evaluate(() => window.t.loading("Uploading"));
      await page.evaluate(id => window.t.progress(id, 40), id);
      assert.equal(await page.evaluate(id => window.t.update(id, { title: "Uploading 2 files" }), id), true);
      await page.waitForTimeout(300);
      const now = await toast();
      assert.equal(now.phase, "loading");
      assert.equal(now.progress, "40");
      assert.equal(now.title, "Uploading 2 files");
      assert.equal(await page.evaluate(id => window.t.settle(id, "success", "Uploaded"), id), true);
      const stale = await page.evaluate(id => [window.t.update(id + 1000, { title: "x" }), window.t.progress(id, 50)], id);
      assert.deepEqual(stale, [false, false]);
      await assert.rejects(page.evaluate(id => window.t.update(id, null), id), /patch object/);
    });

    await check("an update that removes the focused action unpauses the timer", async () => {
      const id = await page.evaluate(() => window.t.info({ title: "Focus", duration: 1200, action: { label: "Go", onClick() {} } }));
      await page.waitForTimeout(300);
      await page.focus(".tastie-is-playing .tastie-toast-action");
      await page.waitForTimeout(100);
      assert.equal((await toast()).paused, true);
      await page.evaluate(id => window.t.update(id, { action: undefined }), id);
      await page.waitForTimeout(150);
      assert.equal((await toast()).paused, false, "the timer stayed frozen");
      await page.waitForTimeout(1400);
      assert.equal(await toast(), null);
    });

    await check("the hero stage holds toasts 18px from its top; per-toast icon and iconStyle", async () => {
      await page.evaluate(() => window.t.info({ title: "Ding", icon: "bell", iconStyle: "duo" }));
      await page.waitForTimeout(900);
      const now = await toast();
      const screenTop = await page.evaluate(() => document.getElementById("hero-screen").getBoundingClientRect().top);
      assert.ok(Math.abs(now.top - screenTop - 18) < 1.5, `top is ${now.top - screenTop} into the hero screen, not 18`);
      assert.equal(now.icon, "duo");
      assert.equal(now.bell, true);
    });

    await check("builder: an Undo title of ACTION stays a title, and the code copies whole", async () => {
      await page.evaluate(() => { window.t.dismiss(); document.getElementById("try").scrollIntoView(); });
      await page.click('[role="tab"]:has-text("Toast")');
      await page.click('.chips .chip:has-text("Undo")');
      const undo = page.locator(".tastie-is-playing .tastie-toast-action");
      await undo.waitFor({ state: "visible", timeout: 1500 });
      await page.fill('.insp-body input.text[maxlength="60"]', "ACTION");
      await page.click('[aria-label="Code to copy"] [role="radio"]:has-text("Component")');
      const code = await page.getAttribute(".drawer .code-copy", "data-copy");
      assert.doesNotMatch(code, /duration: null/, "Undo follows the builder duration");
      assert.match(code, /title: "ACTION",/);
      assert.match(code, /action: \{\n\s+label: "Undo",/);
      await page.click(".drawer .code-copy");
      assert.equal(await page.evaluate(() => window.copied), code);
    });

    await check("builder: picking Bell over a hero toast shows a builder toast with the bell", async () => {
      await page.evaluate(() => window.t.info({ title: "Hero toast", duration: null }));
      await page.click('.types [role="radio"]:has-text("Success")');
      await page.click('[role="tab"]:has-text("Style")');
      await page.evaluate(() => window.t.info({ title: "Hero toast", duration: null }));
      await page.click(".icon-trigger");
      await page.click('#icon-sheet [role="radio"]:has-text("Bell")');
      await page.waitForTimeout(500);
      const now = await toast();
      assert.notEqual(now.title, "Hero toast");
      assert.equal(now.bell, true);
      await page.keyboard.press("Escape");
    });

    assert.deepEqual(errors, []);

    await check("docs: clicks on a toast never run the position demo; Undo works", async () => {
      await page.goto(site + "/docs/", { waitUntil: "networkidle" });
      // The docs Toaster clears the floating nav with offset={{ top: 84 }}.
      await page.evaluate(async () => { window.t = (await import("/tastie/index.js")).tastie; window.t.info("Under the nav"); });
      await page.waitForTimeout(900);
      const top = await page.evaluate(() => document.querySelector(".tastie-toast.tastie-is-playing").getBoundingClientRect().top);
      assert.ok(Math.abs(top - 84) < 1.5, `top is ${top}, not 84`);
      await page.click('[data-place="bottom-left"]');
      await page.waitForTimeout(500);
      await page.click(".tastie-is-playing .tastie-dismiss");
      await page.waitForTimeout(600);
      assert.equal(await page.locator(".tastie-toast.tastie-is-playing").count(), 0, "dismissing opened another toast");
      await page.click('[data-run="action"]');
      await page.waitForTimeout(400);
      await page.click(".tastie-is-playing .tastie-toast-action");
      await page.waitForTimeout(400);
      assert.equal(await page.textContent(".tastie-is-playing strong"), "File restored");
      // Tabs: arrow keys move between Preview and Code.
      await page.focus('.demo-box [role="tab"][aria-selected="true"]');
      await page.keyboard.press("ArrowRight");
      assert.equal(await page.evaluate(() => document.activeElement.textContent), "Code");
      assert.equal(await page.evaluate(() => document.getElementById(document.activeElement.getAttribute("aria-controls")).hidden), false);
      assert.equal(await page.evaluate(() => [...document.querySelectorAll(".docs .code pre")].every(pre => pre.tabIndex === 0)), true);
    });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
