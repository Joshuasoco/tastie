// Regression checks for three reported bugs, in desktop Chromium (mouse) and phone-sized WebKit (touch):
//  1. A live toast's frame must not swallow clicks on the app under it, while the toast itself stays interactive.
//  2. Arrow keys in the Gallery and Studio radio groups move focus together with the selection.
//  3. Cross-document view transitions never abort, including when the next page's HTML arrives late.
// Serve the site first (node work/serve.cjs outputs/site 48717), then from the repository root:
//   SITE=http://127.0.0.1:48717 node work/check-interactions.cjs          (ENGINES=chromium or webkit to run one)
const assert = require("node:assert/strict");
const pw = require("playwright");

const site = process.env.SITE ?? "http://127.0.0.1:48717";
const engines = (process.env.ENGINES ?? "chromium,webkit").split(",");
const setups = {
  chromium: { viewport: { width: 1440, height: 900 } },
  webkit: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
};
let failed = 0;

async function run(engine, name, test, options = {}) {
  const browser = await pw[engine].launch();
  const context = await browser.newContext({ ...setups[engine], ...options });
  const errors = [];
  context.on("weberror", error => errors.push(error.error().message));
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const touch = Boolean(setups[engine].hasTouch);
  // Real input. Playwright checks the event reaches this element and fails with "... intercepts pointer events" when
  // something else is on top, so a short timeout (under a toast's 6s) catches an overlay that blocks the page.
  const press = locator => touch ? locator.tap({ timeout: 3000 }) : locator.click({ timeout: 3000 });
  try {
    await test({ page, context, press, touch, engine });
    assert.deepEqual(errors, [], "page errors");
    console.log(`ok - ${engine}: ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL - ${engine}: ${name}\n  ${error.message.split("\n").slice(0, 6).join("\n  ")}`);
  } finally {
    await browser.close();
  }
}

const playing = (page, text) => page.locator(".tastie-toast.tastie-is-playing", { hasText: text });

async function shop({ page, press, touch }) {
  const button = name => page.getByRole("button", { name, exact: true });
  await page.goto(site + "/examples/", { waitUntil: "networkidle" });
  await press(button("Add to bag"));
  const remove = button("Remove Ceramic mug");
  await remove.evaluate(el => el.scrollIntoView({ block: "center" }));
  await playing(page, "Added").first().waitFor();
  await press(remove); // Under a live toast's frame.
  // The toast's own control still takes the pointer.
  await press(playing(page, "Removed from bag").locator(".tastie-toast-action"));
  await playing(page, "Back in your bag").waitFor();
  await press(page.getByRole("button", { name: /^Check out/ })); // Again while a toast is live.
  await playing(page, "Order placed").waitFor({ timeout: 8000 });

  if (!touch) {
    // Hover pauses the timer; keyboard focus inside the toast and Escape dismiss it.
    await page.locator(".tastie-is-playing .tastie-pill").hover();
    await page.waitForFunction(() => document.querySelector(".tastie-toast.tastie-is-playing")?.hasAttribute("data-paused"));
    await page.mouse.move(0, 0);
    await page.locator(".tastie-is-playing .tastie-dismiss").focus();
    await page.keyboard.press("Escape");
    await page.locator(".tastie-toast").waitFor({ state: "detached" });
  }
}

async function arrows({ page }) {
  for (const [path, label] of [["/gallery/", "Show recipes for"], ["/gallery/", "Code to copy"], ["/gallery/", "Language"],
    ["/studio/#sound", "Wave"], ["/studio/#stress", "Pattern"], ["/studio/#mobile", "Phone"]]) {
    // A fresh load each time: a hash-only goto would switch Studio tools in place, and a tool switch rightly moves focus.
    await page.goto("about:blank");
    await page.goto(site + path, { waitUntil: "networkidle" });
    const group = page.locator(`[role=radiogroup][aria-label="${label}"]:visible`).first();
    const radios = await group.locator('[role="radio"]').allInnerTexts();
    const state = () => group.evaluate(g => ({
      selected: g.querySelector('[aria-checked="true"]').innerText,
      focused: g.contains(document.activeElement) ? document.activeElement.innerText : null,
      visible: document.activeElement.matches(":focus-visible") && getComputedStyle(document.activeElement).outlineStyle !== "none",
    }));
    await group.locator('[aria-checked="true"]').focus();
    const start = radios.indexOf((await state()).selected);
    // Right, then Left twice: the second Left wraps when starting on the first radio.
    for (const [key, step] of [["ArrowRight", 1], ["ArrowLeft", -1], ["ArrowLeft", -1]]) {
      const before = radios.indexOf((await state()).selected);
      await page.keyboard.press(key);
      await page.waitForTimeout(120);
      const now = await state();
      const want = radios[(before + step + radios.length) % radios.length];
      assert.deepEqual(now, { selected: want, focused: want, visible: true }, `${label}: ${key} from ${radios[before]} (start ${radios[start]})`);
    }
  }
}

// Gallery > Copied > Customize, several times. lateDocument holds the Playground's HTML back, which used to make
// Chromium read the transition opt-in before the stylesheet applied and abort every time.
async function customize({ page, context }, { runs = 3, lateDocument = false, motion = true } = {}) {
  await context.addInitScript(() => addEventListener("pageswap", e => { sessionStorage.setItem("vt", String(Boolean(e.viewTransition))); }));
  if (lateDocument) await context.route(url => new URL(url).pathname === "/", async route => {
    const response = await route.fetch();
    await new Promise(resolve => setTimeout(resolve, 150));
    await route.fulfill({ response });
  });
  for (let i = 0; i < runs; i++) {
    await page.goto(site + "/gallery/", { waitUntil: "networkidle" });
    await page.locator(".recipe", { hasText: "Copied" }).first().click();
    await page.waitForTimeout(250);
    await page.getByRole("link", { name: "Customize" }).first().click();
    await page.waitForURL(url => new URL(url).pathname === "/" && new URL(url).hash === "#try");
    await page.waitForTimeout(900);
    const at = await page.evaluate(() => {
      const r = document.getElementById("try").getBoundingClientRect();
      return { search: location.search, title: document.querySelector('.insp-body input.text[maxlength="60"]')?.value,
        inView: r.left < innerWidth / 2 && r.right > innerWidth / 2 && r.top < innerHeight / 2 && r.bottom > 0, vt: sessionStorage.getItem("vt") };
    });
    assert.deepEqual(at, { search: "", title: "Link copied", inView: true, vt: String(motion) }, "run " + (i + 1));
  }
  // History still leads back to the recipe, and forward to the playground.
  await page.goBack();
  await page.waitForURL(url => new URL(url).pathname === "/gallery/");
  await page.locator('.recipe[aria-pressed="true"]', { hasText: "Copied" }).waitFor();
  await page.goForward();
  await page.waitForURL(url => new URL(url).hash === "#try");
}

async function navRun({ page }) {
  await page.goto(site + "/", { waitUntil: "networkidle" });
  // Follow links quickly, before each transition can finish.
  for (const path of ["/gallery/", "/docs/#toaster", "/studio/#sound", "/examples/", "/changelog/", "/"]) {
    await page.evaluate(href => { const a = document.createElement("a"); a.href = href; document.body.append(a); a.click(); }, path);
    await page.waitForURL(url => new URL(url).pathname + new URL(url).hash === path || (path === "/" && new URL(url).pathname === "/"));
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(600);
}

(async () => {
  for (const engine of engines) {
    await run(engine, "a live toast leaves the app under it usable, and stays usable itself", shop);
    await run(engine, "arrow keys move focus with the selection in Gallery and Studio", arrows);
    await run(engine, "Gallery > Customize transitions cleanly, keeps the recipe, hash, scroll and history", t => customize(t));
    if (engine === "chromium") await run(engine, "the transition survives a late-arriving page", t => customize(t, { lateDocument: true }));
    await run(engine, "reduced motion skips transitions and keeps the flow", t => customize(t, { runs: 1, motion: false }), { reducedMotion: "reduce" });
    await run(engine, "rapid navigation across pages raises no errors", navRun);
  }
  if (engines.includes("chromium")) {
    // Chromium only: a real touch swipe through CDP, which WebKit's Playwright lacks.
    await run("chromium", "touch: a sideways swipe on the toast dismisses it", async ({ page, context }) => {
      await page.goto(site + "/examples/", { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Add to bag", exact: true }).tap();
      const pill = playing(page, "Added").locator(".tastie-pill");
      await pill.waitFor();
      const box = await pill.boundingBox();
      const cdp = await context.newCDPSession(page);
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      for (const dx of [15, 50, 100, 160, 220]) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + dx, y }] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.locator(".tastie-toast").waitFor({ state: "detached" });
    }, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  }
  console.log(failed ? `${failed} failed` : "all passed");
  process.exitCode = failed ? 1 : 0;
})();
