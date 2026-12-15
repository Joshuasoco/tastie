"use client";

import { createElement as h, Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createToastAudio } from "./audio.js";
import { playHaptic } from "./haptics.js";
import { iconStyles, statusIcon } from "./icons.js";
import { styles } from "./styles.js";
import { swipeToDismiss } from "./swipe.js";

const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
const listeners = new Set();
let current = null;
let sequence = 0;
let stamps = 0; // Bumps when a toast's countdown starts over: a new toast, a phase change, a repeat, a new duration.

// A tick changes the live toast in place: no sound, no haptics, no focus bookkeeping.
function publish(notice, tick = false) {
  current = notice;
  for (const listener of listeners) listener(tick);
}

// Two actions are the same only if they would do the same thing: one label, one handler.
const sameAction = (a, b) => a === b || Boolean(a && b && a.label === b.label && a.onClick === b.onClick);

function show(kind, input, id) {
  const options = typeof input === "string" ? { title: input } : input;
  if (!options || typeof options.title !== "string") throw new TypeError("Tastie requires a toast title.");
  // The same toast again (same kind, title, message and action) bumps the live one and counts, quietly, instead of
  // replaying it. It takes the new options whole, so nothing from the toast it bumps (an old fill, cue or Undo) leaks in.
  const repeat = id === undefined && kind !== "loading" && current?.kind === kind && current.title === options.title
    && (current.message ?? "") === (options.message ?? "") && sameAction(current.action, options.action);
  if (repeat) {
    publish({ ...options, kind, id: current.id, count: (current.count ?? 1) + 1, stamp: ++stamps }, true);
    return current.id;
  }
  id ??= ++sequence;
  if (typeof window !== "undefined") publish({ ...options, kind, id, stamp: ++stamps });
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

// Changes the live toast in place. Its type, ID, progress and count stay; only a new duration restarts the countdown.
function update(id, patch) {
  if (!patch || typeof patch !== "object") throw new TypeError("Tastie update needs a patch object.");
  if ("title" in patch && typeof patch.title !== "string") throw new TypeError("Tastie requires a toast title.");
  if (!current || current.id !== id) return false;
  const restart = "duration" in patch && patch.duration !== current.duration;
  publish({ ...current, ...patch, kind: current.kind, id, progress: current.progress, count: current.count, stamp: restart ? ++stamps : current.stamp }, true);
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
  update,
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

const closeIcon = h("svg", {
  viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", "aria-hidden": true,
}, h("path", { d: "m6 6 12 12M18 6 6 18" }));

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

// The toast's outline as an SVG path: the pill alone, or the pill melted into the message beneath it. Drawn 2.75px in,
// the middle of a 1.5px stroke laid 2px inside the edge, where the goo filter keeps it. Bottom positions are drawn
// upside down and flipped back, so one walk covers all six positions.
function outline(p, b, flip, height, join) {
  const d = 2.75;
  const X = x => +x.toFixed(2), Y = y => +(flip ? height - y : y).toFixed(2);
  const L = (x, y) => `L${X(x)} ${Y(y)}`;
  const A = (r, x, y, sweep) => `A${X(r)} ${X(r)} 0 0 ${flip ? 1 - sweep : sweep} ${X(x)} ${Y(y)}`;
  if (flip) { p = { ...p, y: height - p.y - p.h }; if (b) b = { ...b, y: height - b.y - b.h }; }
  const pl = p.x + d, pr = p.x + p.w - d, pt = p.y + d, mid = (pl + pr) / 2;
  if (!b) {
    const r = p.h / 2 - d, pb = p.y + p.h - d;
    return [`M${X(mid)} ${Y(pt)}`, L(pr - r, pt), A(r, pr, pt + r, 1), A(r, pr - r, pb, 1), L(pl + r, pb), A(r, pl, pt + r, 1), A(r, pl + r, pt, 1), "Z"].join("");
  }
  const bl = b.x + d, br = b.x + b.w - d, bt = b.y + d, bb = b.y + b.h - d, rp = 18 - d, rb = 17 - d;
  const side = (room) => { const k = Math.min(1, Math.max(0, room) / (join + d + rb)); return [(join + d) * k, rb * k]; };
  const path = [`M${X(mid)} ${Y(pt)}`, L(pr - rp, pt), A(rp, pr, pt + rp, 1)];
  if (br - pr < 1) path.push(L(br, bb - rb));
  else { const [j, r] = side(br - pr); path.push(L(pr, bt - j), A(j, pr + j, bt, 0), L(br - r, bt), A(r, br, bt + r, 1), L(br, bb - rb)); }
  path.push(A(rb, br - rb, bb, 1), L(bl + rb, bb), A(rb, bl, bb - rb, 1));
  if (pl - bl < 1) path.push(L(bl, pt + rp));
  else { const [j, r] = side(pl - bl); path.push(L(bl, bt + r), A(r, bl + r, bt, 1), L(pl - j, bt), A(j, pl, bt - j, 0), L(pl, pt + rp)); }
  path.push(A(rp, pl + rp, pt, 1), "Z");
  return path.join("");
}

// offset: one length for every side, or { top, right, bottom, left }. Numbers are pixels; strings are CSS lengths.
function insets(offset) {
  const sides = offset !== null && typeof offset === "object" ? offset : { top: offset, right: offset, bottom: offset, left: offset };
  const style = {};
  for (const side of ["top", "right", "bottom", "left"]) {
    const value = sides[side];
    if (typeof value === "number" && Number.isFinite(value)) style["--tastie-" + side] = value + "px";
    else if (typeof value === "string" && value.trim()) style["--tastie-" + side] = value;
  }
  return style;
}

export function Toaster({ position = "top-right", sound = true, volume = 1, duration = 6000, fill = "#1b1b1b", expand = "always", haptics = false, offset, iconStyle = "classic", icon = "status" } = {}) {
  const audio = useRef(null);
  const soundOn = useRef(sound);
  const hapticsOn = useRef(haptics);
  const level = useRef(volume);
  const toast = useRef(null);
  const previousFocus = useRef(null);
  const liveId = useRef(undefined);
  const [hovered, setHovered] = useState(false);
  const [peeked, setPeeked] = useState(false); // expand="hover": the pointer has been over this toast and left.
  const [focused, setFocused] = useState(false);
  const [leaving, setLeaving] = useState(null);
  const pill = useRef(null);
  const body = useRef(null);
  const [edge, setEdge] = useState("");
  const pillSize = useRef(null);
  const wasOpen = useRef(true);

  useEffect(() => {
    soundOn.current = sound;
    hapticsOn.current = haptics;
    level.current = volume;
    if (!sound) audio.current?.stop();
  }, [sound, volume, haptics]);

  const subscribe = useCallback(listener => {
    function changed(tick) {
      if (tick) return listener();
      const cue = current && (current.cue ?? (current.kind === "info" ? "message" : current.kind));
      if (current && soundOn.current && current.sound !== false) {
        audio.current ??= createToastAudio();
        void audio.current.play(cue, current.volume ?? level.current);
      } else {
        audio.current?.stop();
      }
      if (current && (current.haptics ?? hapticsOn.current)) playHaptic(cue);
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

  // Plain state, not useSyncExternalStore: with the render-phase updates below, its snapshot check could miss
  // the change back to "no toast", so a dismiss from a timer or a promise never re-rendered and the toast stayed.
  const [notice, setNotice] = useState(null);
  useEffect(() => {
    const stop = subscribe(() => setNotice(current));
    setNotice(current); // Anything published between render and subscribe.
    return stop;
  }, [subscribe]);
  const timeout = notice?.duration === undefined ? duration : notice.duration;
  const [pageHidden, setPageHidden] = useState(false);
  useEffect(() => {
    const sync = () => setPageHidden(document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
  // A new stamp (a new toast, a phase change, a repeat, a new duration) starts the full timeout; pauses and in-place
  // updates keep what is left.
  const countdown = useRef(null);
  useEffect(() => {
    if (!notice) {
      setHovered(false);
      setFocused(false);
      return;
    }
    if (notice.kind === "loading" || timeout === null) return;
    if (countdown.current?.stamp !== notice.stamp || countdown.current.timeout !== timeout) countdown.current = { stamp: notice.stamp, timeout, left: timeout };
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
    setPeeked(false);
    setFocused(Boolean(toast.current?.contains(document.activeElement)));
  }, [noticeId, notice?.kind]);
  useEffect(() => {
    if (noticeId === undefined || !toast.current) return;
    return swipeToDismiss(toast.current, () => dismiss(noticeId));
  }, [noticeId]);
  // An update can take away the focused button (an action) without any blur event. Unpause, and send focus back.
  useEffect(() => {
    if (!focused || toast.current?.contains(document.activeElement)) return;
    setFocused(false);
    if (document.activeElement === document.body) previousFocus.current?.focus();
  }, [notice, focused]);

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
  const announcement = !notice ? "" : (notice.message
    ? notice.title + (/[.!?…:]$/.test(notice.title) ? " " : ". ") + notice.message
    : notice.title) + (notice.count > 1 ? ` (${notice.count})` : "");
  const count = shown?.count > 99 ? "99+" : shown?.count; // Capped, so a burst of repeats never widens the pill.

  // When a promise toast changes phase, or an update changes its title, morph the pill to its new width instead of snapping.
  useClientLayoutEffect(() => {
    const element = pill.current;
    const before = pillSize.current;
    pillSize.current = element && { id: shown.id, kind: shown.kind, title: shown.title, width: element.offsetWidth };
    // A progress tick keeps the phase and the title, so it never morphs and ticks cannot stack width animations.
    if (!element || before?.id !== shown.id || (before.kind === shown.kind && before.title === shown.title) || Math.abs(before.width - element.offsetWidth) <= 1) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    element.animate([{ width: before.width + "px" }, { width: element.offsetWidth + "px" }], { duration: 420, easing: "cubic-bezier(.22, 1, .36, 1)" });
  }, [shown]);
  useClientLayoutEffect(() => {
    if (!(notice?.count > 1) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    pill.current?.animate([{ scale: 1 }, { scale: 1.07 }, { scale: 1 }], { duration: 420, easing: "cubic-bezier(.34, 1.56, .64, 1)" });
  }, [notice?.count]);
  const color = hexColor(shown?.fill) ?? hexColor(fill) ?? "#1b1b1b";
  const glyphs = iconStyles.includes(shown?.iconStyle) ? shown.iconStyle : iconStyles.includes(iconStyle) ? iconStyle : "classic";
  const action = shown?.action;
  const measured = shown?.kind === "loading" && shown.progress !== undefined;
  const shownTimeout = shown?.duration === undefined ? duration : shown.duration;
  const ring = shown && shown.kind !== "loading" && typeof shownTimeout === "number" && shownTimeout > 0 ? shownTimeout : 0;
  // expand="hover": the message shows when the toast arrives; once the pointer has been over it and left, only the
  // title stays until the next hover or keyboard focus. Touch screens (no hover) and toasts with an action keep it
  // open, so a button is never hidden. A leaving toast keeps the state it had.
  if (notice) wasOpen.current = (notice.expand ?? expand) !== "hover" || Boolean(action) || hovered || focused || !peeked || !matchMedia("(hover: hover)").matches;
  const open = wasOpen.current;
  // Loading toasts run their progress along the outline, so it is measured whenever the pill or the message resizes.
  const loading = shown?.kind === "loading";
  useClientLayoutEffect(() => {
    const box = toast.current;
    if (!loading || !box) return setEdge("");
    const rect = el => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
    const draw = () => {
      if (!pill.current) return;
      const message = body.current && !body.current.hidden ? rect(body.current) : null;
      const join = parseFloat(getComputedStyle(box).getPropertyValue("--join")) || 14;
      setEdge(outline(rect(pill.current), message, box.dataset.position.startsWith("bottom"), box.offsetHeight, join));
    };
    draw();
    const watch = new ResizeObserver(draw);
    for (const el of [box, pill.current, body.current]) if (el) watch.observe(el);
    return () => watch.disconnect();
  }, [loading, shown?.id, open, shown?.position, position]);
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
        "data-paused": hovered || focused || pageHidden ? "" : undefined,
        style: { "--toast-fill": color, "--toast-ink": inkFor(color), ...insets(shown.offset ?? offset) },
        onPointerEnter: () => setHovered(true), onPointerLeave: () => { setHovered(false); setPeeked(true); },
        onFocus: () => setFocused(true),
        onBlur: event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); },
        onKeyDown: event => { if (event.key === "Escape") { event.stopPropagation(); dismiss(shown.id); } },
      },
      h("div", { className: "tastie-pill", key: shown.id + shown.kind, ref: pill },
        h("span", { className: "tastie-signal", "data-icon": glyphs, "aria-hidden": true },
          statusIcon((shown.icon ?? icon) === "bell" ? "bell" : shown.cue ?? shown.kind, glyphs),
          // Countdown ring: drains over the toast's time and freezes while the timer is paused. Keyed so a repeat restarts it.
          ring > 0 && h("svg", { className: "tastie-countdown", key: shown.stamp + ":" + ring, viewBox: "0 0 32 32", style: { "--tastie-duration": ring + "ms" } },
            h("circle", { className: "tastie-track", cx: 16, cy: 16, r: 15 }),
            h("circle", { className: "tastie-time", cx: 16, cy: 16, r: 15, pathLength: 1 }))),
        h("strong", null, shown.title),
        shown.count > 1 && h("span", { className: "tastie-count", key: shown.count, "aria-hidden": true }, "×" + count),
        measured && h("span", { className: "tastie-percent", "aria-hidden": true }, shown.progress + "%"),
        h("button", { className: "tastie-dismiss", type: "button", "aria-label": "Dismiss toast", onClick: () => dismiss(shown.id) }, closeIcon)),
      // Progress on the border: a comet laps the outline while waiting; a measured upload fills it clockwise from the top.
      loading && edge && h("svg", measured ? {
        className: "tastie-progress", role: "progressbar", "aria-label": shown.title,
        "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": shown.progress,
      } : { className: "tastie-progress", "aria-hidden": true },
        measured && h("path", { className: "tastie-track", d: edge, pathLength: 1 }),
        h("path", { className: "tastie-run", d: edge, pathLength: 1, style: measured ? { strokeDasharray: `${shown.progress / 100} 1` } : undefined })),
      (shown.message || action) && h("div", { className: "tastie-toast-body", ref: body, hidden: !open },
        h("div", { className: "tastie-toast-copy" },
          shown.message && h("p", null, shown.message),
          action && h("button", { className: "tastie-toast-action", type: "button", onClick: action.onClick }, action.label))))));
}
