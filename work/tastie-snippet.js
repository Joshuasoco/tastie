function makePackageSnippet() {
  const flow = workflow();
  function options(phase, action) {
    const { title, message, cue } = flow.steps[phase];
    const props = ["title: " + serialize(title)];
    if (message) props.push("message: " + serialize(message));
    if (cue !== phase) props.push("cue: " + serialize(cue));
    if (action) props.push("action: " + action);
    return "{ " + props.join(", ") + " }";
  }

  let handlers;
  if (active === "delete") {
    const undo = '{ label: "Undo", onClick: () => tastie.success(' + options("restored") + ') }';
    handlers = 'function notify() {\n    tastie.info(' + options("delete", undo).replace('{ title:', '{ cue: "delete", title:') + ');\n  }';
  } else {
    const retry = '{ label: "Retry", onClick: () => run(true) }';
    const failed = options("error", retry);
    const primary = active === "upload"
      ? 'const loading = retry ? ' + options("retrying") + ' : ' + options("loading") + ';'
      : 'const loading = ' + options("retrying") + ';';
    const fail = active === "upload" && outcome.value === "error" ? '!retry' : 'false';
    handlers = `function run(retry = false) {
    ${primary}
    // This playground simulates the operation. Supply your upload or payment promise here.
    const task = new Promise((resolve, reject) => setTimeout(() => {
      if (${fail}) reject(new Error("Operation failed"));
      else resolve();
    }, ${asyncDelay}));
    tastie.promise(task, {
      loading,
      success: ${options("success")},
      error: ${failed},
    }).catch(() => {}); // The demo displays the failure in the toast.
  }

  function notify() {
    ${active === "upload" ? "run();" : "tastie.error(" + failed + ");"}
  }`;
  }

  return `// Tastie by Joshua Co
"use client";

import { useState } from "react";
import { tastie, Toaster } from "tastie";

export default function TastieDemo() {
  const [sound, setSound] = useState(${soundEnabled});
  ${handlers}

  return (
    <>
      <Toaster position=${serialize(draft.position)} fill=${serialize(draft.fill)} duration={${draft.duration === "sticky" ? "null" : Number(draft.duration)}} sound={sound} />
      <button type="button" onClick={notify}>${flow.label}</button>{" "}
      <button type="button" aria-label="Sound effects" aria-pressed={sound} onClick={() => setSound(!sound)}>
        {sound ? "Sound on" : "Sound off"}
      </button>
    </>
  );
}`;
}
