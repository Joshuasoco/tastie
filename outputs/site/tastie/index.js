"use client";

import { createElement as h, Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createToastAudio } from "./audio.js";
import { styles } from "./styles.js";
import { swipeToDismiss } from "./swipe.js";

const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
const listeners = new Set();
let current = null;
let sequence = 0;
const snapshot = () => current;
const serverSnapshot = () => null;

// A tick updates the live toast in place: no sound, no focus bookkeeping.
function publish(notice, tick = false) {
  current = notice;
  for (const listener of listeners) listener(tick);
}

function show(kind, input, id = ++sequence) {
  const options = typeof input === "string" ? { title: input } : input;
  if (!options || typeof options.title !== "string") throw new TypeError("Tastie requires a toast title.");
  if (typeof window !== "undefined") publish({ ...options, kind, id });
  return id;
}

function dismiss(id = current?.id) {
  if (current && current.id === id) publish(null);
}

// Only the live loading toast with this ID can change, so a replaced or dismissed toast never comes back.
const isLoading = id => current?.kind === "loading" && current.id === id;

function progress(id, percent) {
  if (typeof percent !== "number" || Number.isNaN(percent)) throw new TypeError("Tastie progress must be a number from 0 to 100.");
  if (!isLoading(id)) return false;
  const value = Math.round(Math.min(100, Math.max(0, percent)));
  if (current.progress !== value) publish({ ...current, progress: value }, true);
  return true;
}

function settle(id, kind, input) {
  if (kind !== "success" && kind !== "error") throw new TypeError('Tastie can only settle as "success" or "error".');
  if (!isLoading(id)) return false;
  show(kind, input, id);
  return true;
}

export const tastie = {
  success: input => show("success", input),
  error: input => show("error", input),
  info: input => show("info", input),
  warning: input => show("warning", input),
  loading: input => show("loading", input),
  dismiss,
  progress,
  settle,
  async promise(task, { loading, success, error }) {
    const id = show("loading", loading);
    let value;
    try {
      value = await task;
    } catch (reason) {
      if (isLoading(id)) settle(id, "error", typeof error === "function" ? error(reason) : error);
      throw reason;
    }
    if (isLoading(id)) settle(id, "success", typeof success === "function" ? success(value) : success);
    return value;
  },
};

const paths = {
  check: "m5 12 4 4L19 6",
  alert: "M12 6v6m0 4v1",
  info: "M12 11v6m0-10v.5",
  pending: "M12 6v6l4 2M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0",
  delete: "M5 7h14M9 7V4h6v3m2 0-1 13H8L7 7m4 3v6m2-6v6",
  close: "m6 6 12 12M18 6 6 18",
};
const symbols = { success: "check", restored: "check", error: "alert", warning: "alert", info: "info", message: "info", loading: "pending", retry: "pending", delete: "delete" };
const icon = name => h("svg", {
  viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true,
}, h("path", { d: paths[name], pathLength: 1 }));

// Only hex fills are used, so contrast can be computed and no other CSS value (such as url()) reaches the page.
function hexColor(value) {
  if (typeof value !== "string") return null;
  if (/^#[\da-f]{6}$/i.test(value)) return value;
  return /^#[\da-f]{3}$/i.test(value) ? "#" + [...value.slice(1)].map(c => c + c).join("") : null;
}

function inkFor(fill) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(fill.slice(i, i + 2), 16) / 255;
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b > .179 ? "#000" : "#fff";
}

export function Toaster({ position = "top-right", sound = true, volume = 1, duration = 6000, fill = "#1b1b1b", expand = "always" } = {}) {
  const audio = useRef(null);
  const soundOn = useRef(sound);
  const level = useRef(volume);
  const toast = useRef(null);
  const previousFocus = useRef(null);
  const liveId = useRef(undefined);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [leaving, setLeaving] = useState(null);
  const pill = useRef(null);
  const pillSize = useRef(null);
  const wasOpen = useRef(true);

  useEffect(() => {
    soundOn.current = sound;
    level.current = volume;
    if (!sound) audio.current?.stop();
  }, [sound, volume]);

  const subscribe = useCallback(listener => {
    function changed(tick) {
      if (tick) return listener();
      if (current && soundOn.current && current.sound !== false) {
        audio.current ??= createToastAudio();
        const defaultCue = { info: "message", warning: "error" }[current.kind] ?? current.kind;
        void audio.current.play(current.cue ?? defaultCue, current.volume ?? level.current);
      } else {
        audio.current?.stop();
      }
      // Focus inside a toast that is dismissed or replaced goes back to where it was; a settle keeps the same ID.
      const focusInside = toast.current?.contains(document.activeElement);
      if (focusInside && current?.id !== liveId.current) previousFocus.current?.focus();
      else if (current && !focusInside) previousFocus.current = document.activeElement;
      liveId.current = current?.id;
      listener();
    }
    listeners.add(changed);
    return () => {
      listeners.delete(changed);
      audio.current?.close();
      audio.current = null;
      const last = current;
      queueMicrotask(() => {
        if (!listeners.size && current === last) current = null;
      });
    };
  }, []);

  const notice = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const timeout = notice?.duration === undefined ? duration : notice.duration;
  const [pageHidden, setPageHidden] = useState(false);
  useEffect(() => {
    const sync = () => setPageHidden(document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
  // Each published notice (including a promise phase change) starts with the full timeout; pauses keep what is left.
  const countdown = useRef(null);
  useEffect(() => {
    if (!notice) {
      setHovered(false);
      setFocused(false);
      return;
    }
    if (notice.kind === "loading" || timeout === null) return;
    if (countdown.current?.notice !== notice || countdown.current.timeout !== timeout) countdown.current = { notice, timeout, left: timeout };
    if (hovered || focused || pageHidden) return;
    const run = countdown.current;
    const started = performance.now();
    const timer = setTimeout(() => dismiss(notice.id), run.left);
    return () => {
      clearTimeout(timer);
      run.left = Math.max(0, run.left - (performance.now() - started));
    };
  }, [notice, timeout, hovered, focused, pageHidden]);

  const noticeId = notice?.id;
  useClientLayoutEffect(() => {
    setHovered(Boolean(toast.current?.matches(":hover")));
    setFocused(Boolean(toast.current?.contains(document.activeElement)));
  }, [noticeId, notice?.kind]);
  useEffect(() => {
    if (noticeId === undefined || !toast.current) return;
    return swipeToDismiss(toast.current, () => dismiss(noticeId));
  }, [noticeId]);

  // Keep the last toast mounted for its exit animation. Derived during render so no frame is skipped.
  const [previous, setPrevious] = useState(notice);
  if (notice !== previous) {
    setPrevious(notice);
    setLeaving(!notice && previous && !matchMedia("(prefers-reduced-motion: reduce)").matches ? previous : null);
  }
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(null), 260); // Matches tastie-leave.
    return () => clearTimeout(timer);
  }, [leaving]);

  const shown = notice ?? leaving;

  // Progress is a separate field, so percentage ticks leave the status text unchanged.
  const announcement = notice?.message
    ? notice.title + (/[.!?…:]$/.test(notice.title) ? " " : ". ") + notice.message
    : notice?.title;

  // When a promise toast changes phase, morph the pill to its new width instead of snapping.
  useClientLayoutEffect(() => {
    const element = pill.current;
    const before = pillSize.current;
    pillSize.current = element && { id: shown.id, kind: shown.kind, width: element.offsetWidth };
    // Same phase (e.g. a progress tick) never morphs, so ticks cannot stack width animations.
    if (!element || before?.id !== shown.id || before.kind === shown.kind || Math.abs(before.width - element.offsetWidth) <= 1) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    element.animate([{ width: before.width + "px" }, { width: element.offsetWidth + "px" }], { duration: 420, easing: "cubic-bezier(.22, 1, .36, 1)" });
  }, [shown]);
  const color = hexColor(shown?.fill) ?? hexColor(fill) ?? "#1b1b1b";
  const action = shown?.action;
  const measured = shown?.kind === "loading" && shown.progress !== undefined;
  // expand="hover": the message opens on hover or keyboard focus. It stays open on touch screens (no hover)
  // and when there is an action, so a button is never hidden. A leaving toast keeps the state it had.
  if (notice) wasOpen.current = (notice.expand ?? expand) !== "hover" || Boolean(action) || hovered || focused || !matchMedia("(hover: hover)").matches;
  const open = wasOpen.current;
  return h(Fragment, null,
    h("style", null, styles),
    h("span", { className: "tastie-status", role: "status", "aria-atomic": true }, announcement),
    shown && h("div", { className: "tastie-viewport" },
      // Blur, then threshold the alpha: where the pill meets the body, the gap fills in and the two shapes melt together.
      h("svg", { width: 0, height: 0, "aria-hidden": true, focusable: false, style: { position: "absolute" } },
        h("filter", { id: "tastie-goo", x: "-20%", y: "-100%", width: "140%", height: "300%", colorInterpolationFilters: "sRGB" },
          h("feGaussianBlur", { in: "SourceGraphic", stdDeviation: 6, result: "blur" }),
          h("feColorMatrix", { in: "blur", values: "1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -10", result: "goo" }),
          h("feComposite", { in: "SourceGraphic", in2: "goo", operator: "atop" }))),
      h("div", {
        key: shown.id, ref: toast, className: notice ? "tastie-toast tastie-is-playing" : "tastie-toast tastie-is-leaving",
        role: "group", "aria-label": "Notification", "aria-hidden": notice ? undefined : true,
        "data-position": shown.position ?? position, "data-phase": shown.kind,
        style: { "--toast-fill": color, "--toast-ink": inkFor(color) },
        onPointerEnter: () => setHovered(true), onPointerLeave: () => setHovered(false),
        onFocus: () => setFocused(true),
        onBlur: event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); },
        onKeyDown: event => { if (event.key === "Escape") { event.stopPropagation(); dismiss(shown.id); } },
      },
      h("div", { className: "tastie-pill", key: shown.id + shown.kind, ref: pill },
        h("span", { className: "tastie-signal", "aria-hidden": true }, icon(symbols[shown.cue] ?? symbols[shown.kind])),
        h("strong", null, shown.title),
        measured && h("span", { className: "tastie-percent", "aria-hidden": true }, shown.progress + "%"),
        shown.kind === "loading" && h("div", measured ? {
          className: "tastie-progress", role: "progressbar", "aria-label": shown.title,
          "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": shown.progress, style: { "--tastie-progress": shown.progress / 100 },
        } : { className: "tastie-progress", "aria-hidden": true }),
        h("button", { className: "tastie-dismiss", type: "button", "aria-label": "Dismiss toast", onClick: () => dismiss(shown.id) }, icon("close"))),
      (shown.message || action) && h("div", { className: "tastie-toast-body", hidden: !open },
        h("div", { className: "tastie-toast-copy" },
          shown.message && h("p", null, shown.message),
          action && h("button", { className: "tastie-toast-action", type: "button", onClick: action.onClick }, action.label))))));
}
