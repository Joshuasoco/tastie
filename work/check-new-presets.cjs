// Checks the Offline and Message presets in the playground and in both React exports.
// TASTIE_MODULES can point at a node_modules folder holding react, react-dom, and tastie.
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { installAudioProbe, expectNotes } = require("./audio-probe.cjs");
const { chromium } = require("/Users/joshuaco/.npm/_npx/31e32ef8478fbf80/node_modules/playwright");
const { build } = require("/Users/joshuaco/.npm/_npx/c943b712072b77c4/node_modules/esbuild");

const modules = path.resolve(process.env.TASTIE_MODULES || "work/tastie-consumer/node_modules");
const offlineCue = [[294, "triangle"], [196, "triangle"]];
const restoredCue = [[392, "sine"], [587, "sine"], [740, "sine"]];
const messageCue = [[880, "sine"], [1175, "sine"]];
const successCue = [[523, "sine"], [659, "sine"], [784, "sine"]];

async function main() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(installAudioProbe);
    await page.goto(pathToFileURL(path.resolve("outputs/toast-studio.html")).href);
    const press = name => page.getByRole("button", { name, exact: true }).click();
    const phase = () => page.locator("#toast").getAttribute("data-phase");
    const title = () => page.locator("#toast-title").textContent();

    assert.equal(await page.locator('[data-preset="sync"]').count(), 0);
    await page.clock.install();

    await press("Offline");
    await press("Play toast");
    await page.clock.runFor(200);
    assert.equal(await phase(), "warning");
    assert.equal(await title(), "You're offline");
    assert.equal(await page.locator("#progress").isHidden(), true, "offline waits without a progress bar");
    await expectNotes(page, offlineCue);
    await page.clock.runFor(1500);
    assert.equal(await phase(), "warning", "stays offline until the connection returns");
    await page.clock.runFor(1200);
    assert.equal(await phase(), "success");
    assert.equal(await title(), "Back online");
    await expectNotes(page, restoredCue);

    await press("Message");
    await press("Play toast");
    await page.clock.runFor(200);
    assert.equal(await phase(), "info");
    assert.equal(await title(), "Maya commented on Cover v2");
    assert.equal(await page.locator("#signal").evaluate(el => getComputedStyle(el).backgroundColor), "rgb(53, 99, 201)");
    await expectNotes(page, messageCue);
    await press("Test sound");
    await expectNotes(page, messageCue);
    await press("Reply");
    assert.equal(await title(), "Thread opened");
    await expectNotes(page, successCue);
    console.log("studio: Offline and Message presets passed");

    for (const format of ["package", "standalone"]) {
      await page.getByLabel("React export format").selectOption(format);
      for (const preset of ["Offline", "Message"]) {
        await press(preset);
        const code = await page.locator("#snippet").textContent();
        const bundle = await build({
          stdin: {
            contents: `import { createRoot } from "react-dom/client";\n${code}\ncreateRoot(document.querySelector("#root")).render(<${format === "package" ? "TastieDemo" : "ToastStudioDemo"} />);`,
            loader: "jsx",
            resolveDir: path.dirname(modules),
          },
          nodePaths: [modules],
          bundle: true,
          jsx: "automatic",
          write: false,
          outdir: "work/export-check",
          define: { "process.env.NODE_ENV": '"production"' },
        });
        const demo = await browser.newPage();
        try {
          const demoErrors = [];
          demo.on("pageerror", error => demoErrors.push(error.message));
          await demo.setContent('<div id="root"></div>');
          await demo.evaluate(installAudioProbe);
          for (const file of bundle.outputFiles) {
            if (file.path.endsWith(".css")) await demo.addStyleTag({ content: file.text });
            if (file.path.endsWith(".js")) await demo.addScriptTag({ content: file.text });
          }
          const strong = demo.locator(format === "package" ? ".tastie-pill strong" : ".pill strong");
          if (preset === "Offline") {
            await demo.getByRole("button", { name: "Go offline" }).click();
            await strong.getByText("You're offline").waitFor({ timeout: 3000 });
            await expectNotes(demo, offlineCue);
            await strong.getByText("Back online").waitFor({ timeout: 5000 });
            await expectNotes(demo, restoredCue);
            if (format === "package") {
              // Real connectivity events drive it too, and "online" alone does nothing.
              await demo.getByRole("button", { name: "Dismiss toast" }).click();
              await strong.waitFor({ state: "detached" });
              await demo.evaluate(() => window.dispatchEvent(new Event("online")));
              await demo.waitForTimeout(300);
              assert.equal(await strong.count(), 0);
              await demo.evaluate(() => window.dispatchEvent(new Event("offline")));
              await strong.getByText("You're offline").waitFor();
              await demo.waitForTimeout(6500);
              assert.equal(await strong.textContent(), "You're offline", "offline toast is sticky");
            }
          } else {
            await demo.getByRole("button", { name: "Receive message" }).click();
            await strong.getByText("Maya commented on Cover v2").waitFor({ timeout: 3000 });
            await expectNotes(demo, messageCue);
            await demo.getByRole("button", { name: "Reply" }).click();
            await strong.getByText("Thread opened").waitFor({ timeout: 3000 });
            await expectNotes(demo, successCue);
          }
          assert.deepEqual(demoErrors, []);
          console.log(`${format}: ${preset} export passed`);
        } finally {
          await demo.close();
        }
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
