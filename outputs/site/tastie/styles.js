import { iconStylesCSS } from "./icon-styles.js";

// The icon styles come last, so they win over the classic rules above.
export const styles = `.tastie-toast {
  --edge: 26px; --join: 14px; --curve: at top left; --radius: 18px 18px 0 0;
  /* offset sets --tastie-top/right/bottom/left; the phone's safe area (notch, home bar) is always added on top. */
  --top: calc(var(--tastie-top, var(--edge)) + env(safe-area-inset-top, 0px));
  --right: calc(var(--tastie-right, var(--edge)) + env(safe-area-inset-right, 0px));
  --bottom: calc(var(--tastie-bottom, var(--edge)) + env(safe-area-inset-bottom, 0px));
  --left: calc(var(--tastie-left, var(--edge)) + env(safe-area-inset-left, 0px));
  --origin: right top; --offset: -8px; --shake: none;
  --spring: cubic-bezier(.22, 1, .36, 1); --ease-out: cubic-bezier(.23, 1, .32, 1);
  --shadow: drop-shadow(0 1px 1px rgb(0 0 0 / .1)) drop-shadow(0 10px 22px rgb(0 0 0 / .17));
  --reveal-from: inset(0 0 100% 0 round 0 0 17px 17px); --reveal-to: inset(0 0 0 0 round 0 0 17px 17px);
  position: absolute; z-index: 1; inset: var(--top) var(--right) auto auto;
  width: min(352px, calc(100% - var(--left) - var(--right))); display: flex; flex-direction: column; align-items: end;
  color: var(--toast-ink, white); filter: var(--shadow); filter: url(#tastie-goo) var(--shadow); transform-origin: var(--origin);
  touch-action: pan-y;
}
@supports (animation-timing-function: linear(0, 1)) {
  /* Critically-damped-ish spring (about 2% overshoot), smoother than a cubic overshoot. */
  .tastie-toast { --spring: linear(0, 0.0355, 0.122, 0.2354, 0.3583, 0.4793, 0.5909, 0.6893, 0.7727, 0.841, 0.8951, 0.9366, 0.9673, 0.9891, 1.0037, 1.0128, 1.0177, 1.0197, 1.0197, 1.0184, 1.0163, 1.0139, 1.0115, 1.0091, 1); }
}
.tastie-toast[data-position^="bottom"] {
  top: auto; bottom: var(--bottom); flex-direction: column-reverse;
  --curve: at bottom left; --radius: 0 0 18px 18px; --offset: 8px;
  --reveal-from: inset(100% 0 0 0 round 17px 17px 0 0); --reveal-to: inset(0 0 0 0 round 17px 17px 0 0);
}
.tastie-toast[data-position$="left"] { left: var(--left); right: auto; align-items: start; --origin: left top; }
.tastie-toast[data-position$="center"] { left: var(--left); right: var(--right); margin-inline: auto; align-items: center; --origin: center top; }
.tastie-toast[data-position="bottom-right"] { --origin: right bottom; }
.tastie-toast[data-position="bottom-left"] { --origin: left bottom; }
.tastie-toast[data-position="bottom-center"] { --origin: center bottom; }
.tastie-toast:is([data-phase="loading"], [data-phase="retrying"], [data-phase="delete"]) { --signal: #696969; }
.tastie-toast[data-phase="error"] { --signal: #be354a; }
.tastie-toast[data-phase="warning"] { --signal: #a8620a; }
.tastie-toast[data-phase="info"] { --signal: #3563c9; }
.tastie-toast:is([data-phase="success"], [data-phase="restored"]) { --signal: #268157; }
.tastie-pill, .tastie-toast-body { background: var(--toast-fill, #1b1b1b); }
.tastie-pill {
  position: relative; z-index: 1; display: flex; align-items: center; gap: 10px;
  max-width: 100%; min-height: 44px; padding: 8px 8px 8px 9px; border-radius: 999px;
  transform-origin: var(--origin);
}
.tastie-toast:has(.tastie-toast-body:not([hidden])) .tastie-pill { border-radius: var(--radius); max-width: calc(100% - 2 * var(--join)); }
.tastie-toast:where(:has(.tastie-toast-body:not([hidden]))) .tastie-pill::before,
.tastie-toast:where(:has(.tastie-toast-body:not([hidden]))) .tastie-pill::after {
  content: ""; position: absolute; display: none; width: var(--join); height: var(--join);
  bottom: 0; pointer-events: none;
  background: radial-gradient(circle var(--join) var(--curve), transparent 97%, var(--toast-fill) 100%);
}
.tastie-toast[data-position^="bottom"] .tastie-pill::before, .tastie-toast[data-position^="bottom"] .tastie-pill::after { bottom: auto; top: 0; }
.tastie-toast[data-position$="right"] .tastie-pill::before, .tastie-toast[data-position$="center"] .tastie-pill::before { display: block; right: 100%; }
.tastie-toast[data-position$="left"] .tastie-pill::after, .tastie-toast[data-position$="center"] .tastie-pill::after { display: block; left: 100%; transform: scaleX(-1); }
.tastie-pill strong { font-size: 15px; font-weight: 600; letter-spacing: -.024em; padding-right: 2px; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
.tastie-toast:is([data-phase="loading"], [data-phase="retrying"]) .tastie-pill strong {
  color: transparent; -webkit-background-clip: text; background-clip: text;
  background-image: linear-gradient(100deg, color-mix(in srgb, var(--toast-ink, white) 50%, transparent) 38%, var(--toast-ink, white) 50%, color-mix(in srgb, var(--toast-ink, white) 50%, transparent) 62%);
  background-size: 250% 100%;
}
.tastie-signal { position: relative; display: grid; place-items: center; border-radius: 50%; width: 26px; height: 26px; flex: none; color: white; background: var(--signal, #696969); }
.tastie-signal .tastie-icon { width: 100%; height: 100%; overflow: visible; }
.tastie-signal .tastie-countdown { position: absolute; inset: -3.5px; width: calc(100% + 7px); height: calc(100% + 7px); rotate: -90deg; overflow: visible; pointer-events: none; }
/* The ring sits 3.5px outside the icon; the same margin keeps the pill edge and the title clear of it. */
.tastie-signal:has(.tastie-countdown) { margin-inline: 3.5px; }
/* A faint full track, and the time left drawn over it, so the ring reads as a timer and never as a broken border. */
.tastie-countdown circle { fill: none; stroke: var(--toast-ink, white); stroke-width: 1.5; }
.tastie-countdown .tastie-track { opacity: .14; }
.tastie-countdown .tastie-time { opacity: .7; stroke-linecap: round; stroke-dasharray: 1; animation: tastie-countdown var(--tastie-duration) linear forwards; }
.tastie-toast[data-paused] .tastie-countdown .tastie-time { animation-play-state: paused; }
@keyframes tastie-countdown { to { stroke-dashoffset: 1; } }
.tastie-count {
  flex: none; font-size: 11px; font-weight: 650; font-variant-numeric: tabular-nums; line-height: 1;
  padding: 4px 6px; border-radius: 99px; background: color-mix(in srgb, currentColor 16%, transparent);
  animation: tastie-count 420ms var(--spring) both;
}
@keyframes tastie-count { from { opacity: 0; scale: .4; } }
.tastie-signal::before, .tastie-signal::after { content: ""; position: absolute; border-radius: 50%; pointer-events: none; }
.tastie-signal::before { inset: -3px; border: 1.5px solid transparent; border-top-color: var(--toast-ink, white); opacity: 0; }
.tastie-signal::after { inset: 0; background: var(--signal, #696969); opacity: 0; z-index: -1; }
.tastie-dismiss { border: 0; display: grid; place-items: center; padding: 0; width: 25px; height: 25px; border-radius: 50%; color: inherit; background: transparent; flex: none; opacity: .72; transition: opacity 150ms ease, background-color 150ms ease, transform 160ms var(--ease-out); }
.tastie-dismiss svg { width: 13px; height: 13px; transition: transform 240ms var(--ease-out); }
.tastie-dismiss:active { transform: scale(.88); }
.tastie-toast-body { width: 100%; border-radius: 17px; transform-origin: var(--origin); }
.tastie-toast[data-position="top-left"] .tastie-toast-body { border-top-left-radius: 0; }
.tastie-toast[data-position="top-right"] .tastie-toast-body { border-top-right-radius: 0; }
.tastie-toast[data-position="bottom-left"] .tastie-toast-body { border-bottom-left-radius: 0; }
.tastie-toast[data-position="bottom-right"] .tastie-toast-body { border-bottom-right-radius: 0; }
.tastie-toast-copy { font-size: 14.5px; line-height: 1.4; overflow-wrap: anywhere; padding: 13px 18px 15px; }
/* The message lines up with the pill: left, centre or right, like the toast's position. */
.tastie-toast[data-position$="center"] .tastie-toast-copy { text-align: center; }
.tastie-toast[data-position$="right"] .tastie-toast-copy { text-align: end; }
.tastie-toast-copy p { white-space: pre-wrap; max-height: 4.35em; overflow: auto; opacity: .86; }
.tastie-toast-action {
  display: block; width: 100%; margin-top: 9px; font-size: 12px; font-weight: 620;
  border: 0; color: inherit; background: color-mix(in srgb, currentColor 12%, transparent);
  border-radius: 9px; padding: 7px 8px;
  transition: background-color 150ms ease, transform 160ms var(--ease-out);
}
.tastie-toast-action:active { transform: scale(.97); }
@media (hover: hover) and (pointer: fine) {
  .tastie-dismiss:hover { opacity: 1; background: color-mix(in srgb, currentColor 12%, transparent); }
  .tastie-dismiss:hover svg { transform: rotate(90deg); }
  .tastie-toast-action:hover { background: color-mix(in srgb, currentColor 20%, transparent); }
}
.tastie-toast.tastie-is-playing { animation: tastie-arrive 600ms var(--spring) both, tastie-fade 220ms ease-out both, var(--shake) 460ms ease-in-out 380ms; }
/* An error shakes the whole toast, pill and body as one. The shake moves the translate property, which stacks on the
   arrive and swipe transforms instead of replacing them. A promise or upload that settles as an error
   shakes too: adding the name to the running list starts only the shake. */
.tastie-toast[data-phase="error"] { --shake: tastie-shake; }
.tastie-toast:is(.tastie-is-playing, .tastie-is-settling) .tastie-pill strong { animation: tastie-text 380ms var(--ease-out) 80ms both; }
.tastie-toast:is([data-phase="loading"], [data-phase="retrying"]) .tastie-pill strong { animation: tastie-text 380ms var(--ease-out) 80ms both, tastie-shimmer 1.6s linear infinite; }
.tastie-toast.tastie-is-playing .tastie-signal { animation: tastie-pop 480ms var(--spring) 60ms both; }
.tastie-toast.tastie-is-settling .tastie-signal { animation: tastie-tick 360ms var(--spring) both; }
.tastie-toast:is([data-phase="loading"], [data-phase="retrying"]) .tastie-signal::before { opacity: .85; animation: tastie-spin 760ms linear infinite; }
.tastie-toast:is(.tastie-is-playing, .tastie-is-settling):not([data-phase="loading"], [data-phase="retrying"]) .tastie-signal::after { animation: tastie-ripple 700ms var(--ease-out) 180ms both; }
.tastie-toast:is([data-phase="success"], [data-phase="restored"]):is(.tastie-is-playing, .tastie-is-settling) .tastie-glyph { stroke-dasharray: 1; animation: tastie-draw 340ms var(--ease-out) 200ms both; }
.tastie-toast:is(.tastie-is-playing, .tastie-is-settling) .tastie-toast-body { animation: tastie-reveal 520ms var(--ease-out) 70ms both; }
.tastie-toast:is(.tastie-is-playing, .tastie-is-settling) .tastie-toast-copy { animation: tastie-copy 420ms var(--ease-out) 160ms both; }
.tastie-toast:is(.tastie-is-playing, .tastie-is-settling) .tastie-pill::before, .tastie-toast:is(.tastie-is-playing, .tastie-is-settling) .tastie-pill::after { animation: tastie-join 160ms ease-out 70ms both; }
.tastie-toast.tastie-is-leaving { pointer-events: none; animation: tastie-leave 260ms cubic-bezier(.4, 0, .6, 1) both; }
@keyframes tastie-arrive { from { transform: translateY(calc(var(--offset) * 1.5)) scale(.9); } }
@keyframes tastie-fade { from { opacity: 0; } }
@keyframes tastie-reveal { from { clip-path: var(--reveal-from); } to { clip-path: var(--reveal-to); } }
@keyframes tastie-copy { from { opacity: 0; transform: translateY(calc(var(--offset) / 2)); } }
@keyframes tastie-join { from { opacity: 0; } }
@keyframes tastie-text { from { opacity: 0; transform: translateY(3px); filter: blur(6px); } }
@keyframes tastie-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes tastie-pop { from { opacity: 0; transform: scale(.4) rotate(-45deg); } }
@keyframes tastie-tick { from { opacity: .4; transform: scale(.6); } }
@keyframes tastie-spin { to { transform: rotate(1turn); } }
@keyframes tastie-ripple { from { opacity: .5; transform: scale(1); } to { opacity: 0; transform: scale(1.75); } }
@keyframes tastie-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
/* A damped "no": five swings that shrink, then settle. */
@keyframes tastie-shake { 14% { translate: -6px; } 30% { translate: 5px; } 46% { translate: -3.5px; } 62% { translate: 2px; } 78% { translate: -1px; } }
@keyframes tastie-leave { to { opacity: 0; transform: translateY(var(--offset)) scale(.94); } }
.tastie-toast.tastie-is-leaving.tastie-is-quick { animation-duration: 150ms; }
/* Progress on the border (the path comes from outline() in index.js). Above the pill, inside the goo filter. */
.tastie-progress { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 2; overflow: visible; pointer-events: none; }
.tastie-progress path { fill: none; stroke: var(--toast-ink, white); stroke-width: 1.5; stroke-linecap: round; }
.tastie-progress .tastie-track { opacity: .14; }
.tastie-progress .tastie-run { opacity: .85; stroke-dasharray: .2 .8; animation: tastie-lap 1.4s linear infinite; }
.tastie-progress[role="progressbar"] .tastie-run { animation: none; transition: stroke-dasharray 240ms linear; }
@keyframes tastie-lap { to { stroke-dashoffset: -1; } }
/* Fixed width so percentage ticks never resize (and re-morph) the pill. */
.tastie-percent { flex: none; min-width: 5ch; text-align: end; font-size: 11px; font-weight: 600; font-variant-numeric: tabular-nums; opacity: .72; }

.tastie-viewport { position: fixed; inset: 0; z-index: 1000; pointer-events: none; }
/* Only the visible shapes take the pointer, so the empty part of the toast's box never blocks the page under it. */
.tastie-toast { pointer-events: none; font: 14px system-ui, sans-serif; text-align: start; }
.tastie-pill, .tastie-toast-body { pointer-events: auto; }
.tastie-toast, .tastie-toast * { box-sizing: border-box; }
.tastie-toast button { cursor: pointer; font-family: inherit; }
.tastie-toast-copy p { margin: 0; }
.tastie-toast :focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
.tastie-status { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (prefers-reduced-motion: reduce) {
  .tastie-toast, .tastie-toast *, .tastie-toast *::before, .tastie-toast *::after { animation-duration: .001ms !important; animation-iteration-count: 1 !important; }
  .tastie-progress:not([role="progressbar"]) { display: none; }
  .tastie-progress .tastie-run { transition: none; }
  /* The ring is a slow, linear drain, not movement: it keeps its real duration. */
  .tastie-toast .tastie-countdown .tastie-time { animation-duration: var(--tastie-duration) !important; }
}
${iconStylesCSS}`;
