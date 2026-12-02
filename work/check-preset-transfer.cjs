// Checks saved-preset JSON export/import: round trip, malformed files, name collisions, nested uploadCopy validation.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("/Users/joshuaco/.npm/_npx/31e32ef8478fbf80/node_modules/playwright");

const url = pathToFileURL(path.resolve("outputs/toast-studio.html")).href;
const storeKey = "tastie-studio-presets";
const preset = (name, extra = {}) => ({
  name, workflow: "copy", outcome: "success", title: "Copied", message: "", fill: "#123456",
  duration: "3000", position: "bottom-center", sound: false, volume: 0.2, ...extra,
});
const file = (name, body) => ({ name, mimeType: "application/json", buffer: Buffer.from(typeof body === "string" ? body : JSON.stringify(body)) });
const wrap = presets => ({ format: "tastie-studio-presets", version: 1, presets });

async function main() {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ acceptDownloads: true });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => {} } });
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(url);
    const press = name => page.getByRole("button", { name, exact: true }).click();
    const feedback = () => page.locator("#saved-feedback").textContent();
    const stored = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storeKey);
    const names = () => page.locator("#saved-list .apply").allTextContents();
    const importJSON = payload => page.locator("#import-file").setInputFiles(payload);

    assert.equal(await page.locator("#saved-feedback").getAttribute("role"), "status");
    assert.ok(await page.getByRole("button", { name: "Export JSON" }).isDisabled(), "export disabled with no presets");

    // Build two presets: an upload preset with distinct success/error copy (nested uploadCopy), and a delete preset.
    await page.getByLabel("Title", { exact: true }).fill("Brand uploaded");
    await page.locator("#outcome").selectOption("error");
    await page.getByLabel("Title", { exact: true }).fill("Brand failed");
    await page.getByLabel("Message", { exact: true }).fill("Brand failure message");
    await page.getByLabel("Preset name").fill("Upload brand");
    await press("Save");
    await press("Delete");
    await page.getByLabel("Title", { exact: true }).fill("Brand trash");
    await page.locator("#fill").fill("#ff5500");
    await page.getByLabel("Preset name").fill("Delete brand");
    await press("Save");

    // Export → download file.
    const [download] = await Promise.all([page.waitForEvent("download"), press("Export JSON")]);
    assert.equal(download.suggestedFilename(), "tastie-presets.json");
    const exported = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
    assert.equal(exported.format, "tastie-studio-presets");
    assert.equal(exported.version, 1);
    assert.deepEqual(exported.presets, await stored());
    assert.deepEqual(exported.presets[0].uploadCopy, {
      success: { title: "Brand uploaded", message: "portfolio-cover.png is ready to share." },
      error: { title: "Brand failed", message: "Brand failure message" },
    });
    assert.match(await feedback(), /Exported 2 presets/);

    // Round trip: wipe storage, reload, import via the Import button's file chooser.
    await page.evaluate(key => localStorage.removeItem(key), storeKey);
    await page.reload();
    assert.deepEqual(await names(), []);
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), press("Import JSON")]);
    await chooser.setFiles(file("tastie-presets.json", exported));
    await page.waitForFunction(() => document.getElementById("saved-feedback").textContent);
    assert.equal(await feedback(), "Imported 2 presets.");
    assert.deepEqual(await stored(), exported.presets);
    assert.deepEqual(await names(), ["Upload brand", "Delete brand"]);
    await page.locator("#saved-list .apply", { hasText: "Upload brand" }).click();
    assert.equal(await page.getByLabel("Title", { exact: true }).inputValue(), "Brand failed");
    await page.locator("#outcome").selectOption("success"); // Nested copy restores the other outcome too.
    assert.equal(await page.getByLabel("Title", { exact: true }).inputValue(), "Brand uploaded");
    await page.locator("#saved-list .apply", { hasText: "Delete brand" }).click();
    assert.equal(await page.locator("#fill").inputValue(), "#ff5500");

    // Collisions: same names (any case) never overwrite; new names still import; in-file duplicates collapse.
    const before = await stored();
    await importJSON(file("again.json", exported));
    await page.waitForFunction(() => /No presets imported/.test(document.getElementById("saved-feedback").textContent));
    assert.equal(await feedback(), "No presets imported. Kept existing 2 presets with the same name: Upload brand, Delete brand.");
    assert.deepEqual(await stored(), before);
    await importJSON(file("mixed.json", wrap([preset("DELETE BRAND", { title: "Hijack" }), preset("Fresh"), preset("fresh")])));
    await page.waitForFunction(() => /Imported 1 preset\./.test(document.getElementById("saved-feedback").textContent));
    assert.equal(await feedback(), "Imported 1 preset. Kept existing 2 presets with the same name: DELETE BRAND, fresh.");
    assert.deepEqual(await stored(), [...before, preset("Fresh")]);

    // Malformed files leave storage untouched.
    const kept = await stored();
    const failures = [
      [file("broken.json", "{ not json"), "Import failed: broken.json is not valid JSON."],
      [file("array.json", [preset("Bare")]), "Import failed: array.json is not a Toast Studio presets file."],
      [file("future.json", { ...wrap([preset("V2")]), version: 2 }), "Import failed: future.json is not a Toast Studio presets file."],
      [file("null.json", "null"), "Import failed: null.json is not a Toast Studio presets file."],
      [file("empty.json", wrap([null, 7, { name: 5 }])), "Import failed: empty.json has no valid presets."],
      [{ name: "huge.json", mimeType: "application/json", buffer: Buffer.alloc(1e6 + 1, 32) }, "Import failed: huge.json is larger than 1 MB."],
    ];
    for (const [payload, message] of failures) {
      await importJSON(payload);
      await page.waitForFunction(text => document.getElementById("saved-feedback").textContent === text, message);
      assert.deepEqual(await stored(), kept, payload.name);
    }

    // Invalid entries (including bad optional nested fields) are skipped individually; extra keys are stripped.
    await importJSON(file("partial.json", wrap([
      { ...preset("Clean"), extra: "<script>" },
      preset("Bad nested", { workflow: "upload", uploadCopy: { success: { title: 5, message: "" }, error: { title: "", message: "" } } }),
      preset("Null nested", { workflow: "upload", uploadCopy: null }),
      preset("Wrong workflow nested", { uploadCopy: { success: { title: "", message: "" }, error: { title: "", message: "" } } }),
      preset("Too long title", { title: "x".repeat(73) }),
      preset("x".repeat(33)),
      preset("   "),
      preset("Proto", { workflow: "__proto__" }),
      preset("Non-string workflow", { workflow: ["upload"] }),
      preset("Non-string fill", { fill: ["#ff5500"] }),
    ])));
    await page.waitForFunction(() => /Imported 1 preset\./.test(document.getElementById("saved-feedback").textContent));
    assert.equal(await feedback(), "Imported 1 preset. Skipped 9 invalid presets.");
    assert.deepEqual(await stored(), [...kept, preset("Clean")]);

    // Tampered storage with a bad nested field is dropped on load without breaking the editor.
    await page.evaluate(key => {
      const list = JSON.parse(localStorage.getItem(key));
      list.push({ ...list[0], name: "Tampered", uploadCopy: { success: null, error: {} } });
      localStorage.setItem(key, JSON.stringify(list));
    }, storeKey);
    await page.reload();
    assert.deepEqual(await names(), ["Upload brand", "Delete brand", "Fresh", "Clean"]);
    await page.locator("#saved-list .apply", { hasText: "Upload brand" }).click();
    assert.equal(await page.locator("#toast-title").textContent(), "Brand failed");

    assert.deepEqual(errors, []);
    console.log("preset export/import round trip, malformed files, collisions, and nested validation passed");
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
