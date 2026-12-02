const assert = require("node:assert/strict");
const path = require("node:path");
const {installAudioProbe, expectNotes} = require("./audio-probe.cjs");
const { pathToFileURL } = require("node:url");
const { chromium } = require("/Users/joshuaco/.npm/_npx/31e32ef8478fbf80/node_modules/playwright");
const { build } = require("/Users/joshuaco/.npm/_npx/c943b712072b77c4/node_modules/esbuild");
const modules = path.resolve("work/tastie-consumer/node_modules");

async function main() {
  const browser = await chromium.launch();
  try {
    const studio = await browser.newPage();
    await studio.goto(pathToFileURL(path.resolve("outputs/toast-studio.html")).href);
    const format = process.argv[2] || "package";
    await studio.getByLabel("React export format").selectOption(format);
    for (const preset of ["Upload", "Delete", "Payment"]) {
      await studio.getByRole("button", { name: preset, exact: true }).click();
      if (preset === "Upload") await studio.getByLabel("Upload result").selectOption("error");
      const code = await studio.locator("#snippet").textContent();
      assert.doesNotMatch(code, /sileo/i);
      assert.deepEqual([...code.matchAll(/^import .* from "([^"]+)"/gm)].map(match => match[1]), format === "package" ? ["react", "tastie"] : ["react"]);
      const bundle = await build({
        stdin: {
          contents: `${format === "package" ? 'import { tastie as api } from "tastie"; window.testTastie = api;' : ""}\nimport { createRoot } from "react-dom/client";\n${code}\ncreateRoot(document.querySelector("#root")).render(<${format === "package" ? "TastieDemo" : "ToastStudioDemo"} />);`,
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
        const errors = [];
        demo.on("pageerror", error => errors.push(error.message));
        await demo.setContent('<div id="root"></div>');
        await demo.evaluate(installAudioProbe);
        for (const file of bundle.outputFiles) {
          if (file.path.endsWith(".css")) await demo.addStyleTag({ content: file.text });
          if (file.path.endsWith(".js")) await demo.addScriptTag({ content: file.text });
        }
        const labels = {
          Upload: ["Upload file", "Upload failed", "Retry", "Upload complete"],
          Delete: ["Delete file", "File moved to Trash", "Undo", "File restored"],
          Payment: ["Try payment", "Payment failed", "Retry", "Payment received"],
        };
        const [trigger, firstState, action, lastState] = labels[preset];
        const face = format === "package" ? ".tastie-toast" : ".toast";
        const pill = format === "package" ? ".tastie-pill" : ".pill";
        const currentTitle = demo.locator(face + " " + pill + " strong");
        const regularSounds = {
          Upload: [[440, "sine"], [523, "sine"], [294, "triangle"], [196, "triangle"]],
          Delete: [[320, "sine"], [185, "sine"]],
          Payment: [[294, "triangle"], [196, "triangle"]],
        };
        const successSounds = [[330, "triangle"], [440, "triangle"], [587, "triangle"], [523, "sine"], [659, "sine"], [784, "sine"]];
        await demo.getByRole("button", { name: trigger, exact: true }).click();
        await currentTitle.getByText(firstState).waitFor({ timeout: 5000 });
        await expectNotes(demo, regularSounds[preset]);
        assert.equal(await demo.locator(face + " " + pill).evaluate(el => getComputedStyle(el).backgroundColor), "rgb(27, 27, 27)");
        await demo.locator(face).hover();
        await demo.getByText(action, { exact: true }).click();
        await currentTitle.getByText(lastState).waitFor({ timeout: 5000 });
        await expectNotes(demo, preset === "Delete" ? [[392, "sine"], [587, "sine"], [740, "sine"]] : successSounds);
        await demo.getByRole("button", { name: "Sound effects" }).click();
        if (preset === "Upload") {
          await demo.getByRole("button", { name: trigger, exact: true }).click();
          await currentTitle.getByText(firstState).waitFor({ timeout: 5000 });
          assert.deepEqual(await demo.evaluate(() => window.toastNotes), []);
        }
        await demo.getByRole("button", { name: "Dismiss toast" }).click();
        await currentTitle.waitFor({ state: "detached" });
        if (format === "package" && preset === "Delete") {
          await demo.evaluate(async () => {
            let finish;
            const saved = window.testTastie.promise(new Promise(resolve => { finish = resolve; }), {
              loading: "Old request", success: "Old success", error: "Old error",
            });
            window.testTastie.success("New request");
            finish(42);
            if (await saved !== 42) throw Error("Lost promise result");
          });
          await currentTitle.getByText("New request").waitFor();
          await demo.evaluate(async () => {
            let fail;
            const problem = Error("Cancelled");
            const saved = window.testTastie.promise(new Promise((_, reject) => { fail = reject; }), {
              loading: "Cancelled request", success: "Unexpected", error: "Old error",
            });
            window.testTastie.dismiss();
            fail(problem);
            if (await saved.catch(error => error) !== problem) throw Error("Lost rejection");
          });
          await currentTitle.waitFor({state:"hidden"});
        }
        assert.deepEqual(errors, []);
        console.log(`${preset}: ${format} export passed visual, cue, and dismissal checks`);
      } finally {
        await demo.close();
      }
    }
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
