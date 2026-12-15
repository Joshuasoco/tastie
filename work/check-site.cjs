// Focused checks for the website in outputs/site: routes and status codes, share links (round trip and hostile input),
// blocked storage, focus return after the Share and Search dialogs, number-key cues, and the 404 page's toast.
// Serve the site first (node work/serve.cjs outputs/site 48717), then: SITE=http://127.0.0.1:48717 node work/check-site.cjs
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const site = process.env.SITE ?? "http://127.0.0.1:48717";
const checks = [];
const check = (name, run) => checks.push([name, run]);

check("routes answer with the right status", async ({ page }) => {
  const want = { "/": 200, "/gallery/": 200, "/examples/": 200, "/studio/": 200, "/docs/": 200, "/docs/archive/0.3.1/": 200, "/changelog/": 200,
    "/llms.txt": 200, "/og.png": 200, "/tastie-0.4.0.tgz": 200, "/tastie/index.js": 200, "/no-such-page/": 404 };
  for (const [path, status] of Object.entries(want)) {
    const response = await page.request.get(site + path);
    assert.equal(response.status(), status, path);
  }
});

check("a shared link round-trips every field, and only non-defaults travel", async ({ page }) => {
  await page.goto(site + "/", { waitUntil: "networkidle" });
  const result = await page.evaluate(async () => {
    const k = await import("/kit.js");
    const config = k.sanitize({ ...k.DEFAULTS, ...k.SCENARIOS.undo, fill: "#3b63e0", iconStyle: "duo", glyph: "bell", position: "bottom-center",
      duration: null, volume: .3, offset: { top: 80, right: null, bottom: 12, left: null }, device: "phone", backdrop: "dark" });
    const code = k.encodeConfig(config);
    return { same: JSON.stringify(k.decodeConfig(code)) === JSON.stringify(config), plain: k.encodeConfig(k.sanitize({ type: "success" })).length };
  });
  assert.equal(result.same, true);
  assert.ok(result.plain < 40, `a default toast's link should be tiny, got ${result.plain} characters`);
});

check("hostile shared links are cleaned or refused", async ({ page }) => {
  await page.goto(site + "/", { waitUntil: "networkidle" });
  const out = await page.evaluate(async () => {
    const k = await import("/kit.js");
    const enc = obj => btoa(unescape(encodeURIComponent(JSON.stringify(obj)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const evil = k.decodeConfig(enc({ type: "success", title: '<img src=x onerror="window.pwned=1">' + "x".repeat(200), message: "a\u0000b",
      fill: "url(javascript:alert(1))", iconStyle: "../../etc", position: "middle", duration: -5, volume: 99, cue: "boom",
      offset: { top: "calc(100vh)", left: 1e9 }, action: { label: "Go", then: { kind: "eval", title: "x" } }, __proto__: { polluted: 1 } }));
    return {
      evil, polluted: ({}).polluted,
      refused: [k.decodeConfig("!!"), k.decodeConfig("x".repeat(3001)), k.decodeConfig(enc([1, 2])), k.decodeConfig(enc("str")), k.decodeConfig("_w")],
    };
  });
  assert.deepEqual(out.refused, [null, null, null, null, null]);
  assert.equal(out.polluted, undefined);
  const e = out.evil;
  assert.equal(e.title.length, 60);
  assert.equal(e.fill, "#1b1b1b");
  assert.equal(e.iconStyle, "classic");
  assert.equal(e.position, "top-right");
  assert.ok(e.volume >= 0 && e.volume <= 1);
  assert.ok(!e.action, "an action with an unknown kind is dropped");
  assert.ok(!/[\u0000-\u0008]/.test(e.message ?? ""));
  for (const side of ["top", "left"]) assert.ok(e.offset[side] === null || (Number.isFinite(e.offset[side]) && e.offset[side] <= 400), side);
});

check("a hostile link opens as text, never as markup, and a broken one says so", async ({ page }) => {
  const enc = obj => Buffer.from(JSON.stringify(obj)).toString("base64url");
  await page.goto(`${site}/?t=${enc({ type: "success", title: '<img src=x onerror="window.pwned=1">' })}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  assert.equal(await page.evaluate(() => window.pwned), undefined);
  assert.equal(await page.locator(".toast-frame img").count(), 0);
  assert.match(await page.textContent(".toast-frame .tastie-toast strong"), /^<img src=x/);
  assert.equal(new URL(page.url()).search, "", "the code leaves the address bar once read");
  await page.goto(`${site}/?t=not*valid`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  assert.match(await page.textContent(".editor .callout"), /didn't open/);
});

check("the site works with storage blocked", async ({ browser }) => {
  const context = await browser.newContext();
  await context.addInitScript(() => {
    for (const name of ["getItem", "setItem", "removeItem"]) Storage.prototype[name] = () => { throw new DOMException("blocked", "SecurityError"); };
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  for (const path of ["/", "/gallery/", "/studio/#library", "/docs/"]) {
    await page.goto(site + path, { waitUntil: "networkidle" });
    await page.waitForTimeout(600);
  }
  await page.goto(site + "/#try", { waitUntil: "networkidle" });
  await page.locator(".stage-play:visible, .dock .btn-primary:visible").first().click();
  await page.waitForTimeout(700);
  assert.ok(await page.locator(".toast-frame .tastie-toast.tastie-is-playing").count(), "the playground still plays");
  assert.deepEqual(errors, []);
  await context.close();
});

check("Share and Search dialogs return focus to what opened them", async ({ page }) => {
  await page.goto(site + "/#try", { waitUntil: "networkidle" });
  const share = page.locator(".insp-foot .btn:has-text('Share'):visible");
  await share.focus();
  await page.keyboard.press("Enter");
  await page.waitForSelector("dialog.share[open]");
  assert.equal(await page.evaluate(() => document.activeElement.closest("dialog") !== null), true, "focus moves into the dialog");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), "Share");
  await page.focus(".search-btn");
  await page.keyboard.press(process.platform === "darwin" ? "Meta+k" : "Control+k");
  await page.waitForSelector("dialog.search[open]");
  await page.keyboard.type("offset");
  assert.ok(await page.locator(".search-results li").count() > 0);
  // Like Spotlight: the first Escape clears the query, the second closes.
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  assert.equal(await page.locator("dialog.search[open]").count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement.classList.contains("search-btn")), true);
});

check("number keys play cues, and not while typing", async ({ page }) => {
  await page.goto(site + "/docs/", { waitUntil: "networkidle" });
  const cues = await page.evaluate(() => new Promise(resolve => {
    const seen = [];
    document.addEventListener("tastie:cue", event => seen.push(event.detail.name));
    document.body.focus();
    for (const code of ["Digit1", "Digit3"]) document.dispatchEvent(new KeyboardEvent("keydown", { key: code.slice(5), code, bubbles: true }));
    setTimeout(() => resolve(seen), 100);
  }));
  assert.deepEqual(cues, ["success", "warning"]);
  await page.goto(site + "/#try", { waitUntil: "networkidle" });
  await page.click('.insp-body input.text[maxlength="60"]');
  const typed = await page.evaluate(() => new Promise(resolve => {
    let fired = false;
    document.addEventListener("tastie:cue", () => { fired = true; });
    document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "1", code: "Digit1", bubbles: true }));
    setTimeout(() => resolve(fired), 100);
  }));
  assert.equal(typed, false);
});

check("the 404 page shows a real error toast with a way home", async ({ page }) => {
  await page.goto(site + "/missing/page/", { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  assert.equal(await page.textContent(".tastie-toast.tastie-is-playing strong"), "Page not found");
  assert.equal(await page.textContent(".tastie-is-playing .tastie-toast-action"), "Go home");
  assert.equal(await page.textContent("[data-path]"), "/missing/page/");
});

(async () => {
  const browser = await chromium.launch();
  let failed = 0;
  for (const [name, run] of checks) {
    const page = await browser.newPage();
    try {
      await run({ page, browser });
      console.log("ok -", name);
    } catch (error) {
      failed++;
      console.log("FAIL -", name, "\n ", error.message.split("\n").slice(0, 4).join("\n  "));
    }
    await page.close();
  }
  await browser.close();
  process.exitCode = failed ? 1 : 0;
})();
