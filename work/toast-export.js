function makeSnippet() {
  const flow = workflow();
  const cueNames = new Set(Object.values(flow.steps).map(step => step.cue));
  const cues = Object.fromEntries(Object.entries(toastCues).filter(([name]) => cueNames.has(name)));
  const duration = draft.duration === "sticky" ? null : Number(draft.duration);
  const appearance = { "--toast-fill": draft.fill, "--toast-ink": contrastInk(draft.fill) };
  const toastCss = get("toast-studio-css").textContent.trim();
  const ticks = String.fromCharCode(96);

  return `// Toast Studio by Joshua Co
"use client";

import { useEffect, useRef, useState } from "react";

const workflow = ${serialize(flow, 2)};
const position = ${serialize(draft.position)};
const duration = ${duration};
const transitionDelay = ${asyncDelay};
const appearance = ${serialize(appearance)};
const cues = ${serialize(cues)};
const symbols = { check: "✓", error: "!", pending: "◷", delete: "−" };

export default function ToastStudioDemo() {
  const [notice, setNotice] = useState(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(${soundEnabled});
  const soundOn = useRef(${soundEnabled});
  const audio = useRef(null);
  const pending = useRef(null);
  const sequence = useRef(0);
  const trigger = useRef(null);
  const toast = useRef(null);
  const view = notice ? workflow.steps[notice.phase] : null;

  function dismiss() {
    clearTimeout(pending.current);
    audio.current?.stop();
    if (toast.current?.contains(document.activeElement)) trigger.current?.focus();
    setHovered(false);
    setFocused(false);
    setNotice(null);
  }

  function show(phase, motion = "is-playing") {
    clearTimeout(pending.current);
    const step = workflow.steps[phase];
    setNotice({ phase, motion, key: ++sequence.current });
    if (soundOn.current) {
      audio.current ??= createToastAudio(cues);
      void audio.current.play(step.cue);
    }
    if (step.next) {
      pending.current = setTimeout(() => show(step.next, "is-settling"), transitionDelay);
    }
  }

  function toggleSound() {
    soundOn.current = !soundOn.current;
    if (!soundOn.current) audio.current?.stop();
    setSoundEnabled(soundOn.current);
  }

  useEffect(() => () => {
    clearTimeout(pending.current);
    audio.current?.close();
    audio.current = null;
  }, []);

  useEffect(() => {
    if (!view || view.next || duration === null || hovered || focused) return;
    const timer = setTimeout(() => setNotice(null), duration);
    return () => clearTimeout(timer);
  }, [view, notice, hovered, focused]);

  return (
    <div className="toast-studio-component">
      <style>{styles}</style>
      <button ref={trigger} type="button" onClick={() => show(workflow.start)}>
        {workflow.label}
      </button>{" "}
      <button type="button" aria-label="Sound effects" aria-pressed={soundEnabled} onClick={toggleSound}>
        {soundEnabled ? "Sound on" : "Sound off"}
      </button>
      <span className="toast-studio-status" role="status" aria-atomic="true">{view?.title}</span>
      {view && (
        <div className="toast-studio-viewport">
          <div
            className={"toast " + notice.motion}
            ref={toast}
            data-position={position}
            data-phase={notice.phase}
            style={appearance}
            role="group"
            aria-label="Notification"
            onPointerEnter={() => setHovered(true)}
            onPointerLeave={() => setHovered(false)}
            onFocus={() => setFocused(true)}
            onBlur={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
            }}
            onKeyDown={event => {
              if (event.key === "Escape") {
                event.stopPropagation();
                dismiss();
              }
            }}
          >
            <div className="pill" key={notice.key}>
              <span className="signal" aria-hidden="true">{symbols[view.icon]}</span>
              <strong>{view.title}</strong>
              {view.next && <div className="progress" aria-hidden="true" />}
              <button className="dismiss" type="button" aria-label="Dismiss toast" onClick={dismiss}>×</button>
            </div>
            {(view.message || view.action) && (
              <div className="toast-body" key={"body-" + notice.key}>
                <div className="toast-copy">
                  {view.message && <p tabIndex={0}>{view.message}</p>}
                  {view.action && (
                    <button className="toast-action" type="button" onClick={() => {
                      trigger.current?.focus();
                      show(view.target, "is-settling");
                    }}>{view.action}</button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

${createToastAudio.toString()}

const styles = ${ticks}
@scope (.toast-studio-component) {
  .toast-studio-viewport { position: fixed; inset: 0; z-index: 100; pointer-events: none; }
  .toast { pointer-events: auto; font: 14px system-ui, sans-serif; }
  .toast, .toast * { box-sizing: border-box; }
  .toast button { cursor: pointer; font-family: inherit; }
  .toast-copy p { margin: 0; }
  .toast :focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  .toast-studio-status { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
${toastCss}
  @media (prefers-reduced-motion: reduce) {
    .toast, .toast *, .toast *::before, .toast *::after { animation-duration: .001ms !important; }
    .progress { display: none; }
  }
}
${ticks};
`;
}

