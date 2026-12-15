# Tastie

Animated React notifications by Joshua Co. Mount one Toaster at the root of a React 18+ app. Tastie supplies the styles and synthesizes its audio cues with the Web Audio API. It has no dependencies beyond React.

## Install

```sh
npm install tastie
```

To upgrade from 0.3.x or replace a local preview, run `npm install tastie@^0.4.0`.

## What’s new in 0.4.0

- `tastie.update(id, patch)` changes a live toast in place.
- The `warning` cue. In 0.3.1, warning toasts play the error cue.
- The `offset` prop, and safe-area padding on phones.
- The `iconStyle` prop and the `icon: "bell"` option.
- Quiet repeats. In 0.3.1, a repeat replays its sound and keeps options, such as an old Undo, from the toast it bumps.

## Use

```jsx
"use client";

import { tastie, Toaster } from "tastie";

export default function App() {
  return (
    <>
      <Toaster position="top-center" />
      <button onClick={() => tastie.success("Changes saved")}>Save</button>
    </>
  );
}
```

Call `tastie.success`, `error`, `info`, `warning`, or `loading` with a title string or an options object. Each returns a numeric ID. Call `tastie.dismiss(id)` to dismiss that particular notification. Call `tastie.dismiss()` to dismiss the active one.

Tastie shows one toast at a time. A new notification replaces the current one. An older promise can only update its own toast. The promise helper returns the operation's result and propagates its rejection.

```js
// Stands in for your own save call.
const saveFile = () => new Promise(resolve => setTimeout(resolve, 1200, { name: "notes.md" }));

const file = await tastie.promise(saveFile(), {
  loading: "Saving file",
  success: file => ({ title: "File saved", message: file.name }),
  error: "Save failed",
});
```

### Upload progress

A loading toast shows an indeterminate bar until you report measured progress. Call `tastie.progress(id, percent)` with a number from 0 to 100, then `tastie.settle(id, "success" | "error", input)` when the work ends. Progress updates change the bar and percentage in place without replaying the sound, restarting the animation, or repeating the screen reader announcement.

Both calls return `false` and do nothing once that toast has been replaced, dismissed, or settled, so late events from an old upload never bring it back. Use the return value to stop reporting.

```js
function upload(file) {
  const id = tastie.loading(`Uploading ${file.name}`);
  const request = new XMLHttpRequest();
  request.upload.onprogress = event => {
    if (event.lengthComputable) tastie.progress(id, (event.loaded / event.total) * 100);
  };
  request.onload = () => request.status < 400
    ? tastie.settle(id, "success", "Upload complete")
    : tastie.settle(id, "error", { title: "Upload failed", message: request.statusText });
  request.onerror = () => tastie.settle(id, "error", "Upload failed");
  request.open("POST", "/upload");
  request.send(file);
}
```

### Updates (0.4.0)

`tastie.update(id, patch)` changes a live toast in place: its title, message, fill, icon, action or any other option. The toast keeps its type, ID, progress and repeat count, and its arrival animation, sound and haptics do not replay. Screen readers hear the new text. A new `duration` restarts the countdown; any other change keeps the time left. It returns `false` once the toast has been replaced or dismissed.

```js
const id = tastie.info({ title: "1 new message", duration: null });

let count = 1;
const timer = setInterval(() => {
  count++;
  const live = tastie.update(id, {
    title: `${count} new messages`,
    // The last one starts a 4 second countdown.
    ...(count === 3 && { duration: 4000 }),
  });
  if (!live || count === 3) clearInterval(timer);
}, 1000);
```

## Options

Every Toaster prop also works on a single toast, `position` included.

- Place the toast at `top-left`, `top-center`, `top-right`, `bottom-left`, `bottom-center`, or `bottom-right`. The default is top right.
- Set `duration` in milliseconds, or use `null` for manual dismissal. The default is 6000 ms. Loading toasts wait for completion or dismissal. Hover, keyboard focus, or a hidden tab pauses auto-dismissal; it resumes with the time that was left.
- Pass a hex `fill` color, `#rgb` or `#rrggbb`. Tastie selects contrasting text. Other values fall back to the default.
- Set `volume` from 0 to 1 on the Toaster, or on an individual toast. The default is 1.
- Set `haptics` on the Toaster, or `haptics: false` on an individual toast, to vibrate with each toast. Android uses the Vibration API with a pattern per cue. iOS 18 and later Safari plays one system tap, only when the toast comes from a tap or click. Desktop browsers have no haptics. The default is off.
- **0.4.0** Set `offset` to keep toasts clear of a fixed header or tab bar: one value for every side, or `{ top, right, bottom, left }`. Numbers are pixels; strings are CSS lengths, such as `"calc(var(--header) + 8px)"`. Sides you leave out stay at 26px. The phone's safe area is added on top when your viewport meta tag has `viewport-fit=cover`.
- **0.4.0** Set `iconStyle` to `classic` (the default), `linear`, `bold`, `duo`, `fill`, `gestalt`, `3d`, `skeuomorphic`, `clay`, `illustrated`, or `glassy`. Classic is a white glyph on a disc in the status color; the others draw their own outline, a triangle for warning and an octagon for error. Set `icon: "bell"` to draw a bell instead of the status glyph.
- A timed toast shows a countdown ring around its icon. The ring freezes while the timer is paused.
- Firing the same toast again (same type, title, message and action) bumps the live toast and shows a count such as ×3, up to 99+. The timer restarts. **0.4.0** The repeat is quiet, with no sound or haptics, and takes the new options whole. Two actions with different handlers are two toasts, never one count.
- Set `sound={false}` on the Toaster to mute, or `sound: false` on an individual toast. Audio requires browser playback permission, typically unlocked by user interaction.
- Set `expand="hover"` to let the message step aside: it shows when the toast arrives, and once the pointer has been over the toast and left, only the title stays until the next hover or focus. Touch screens, which cannot hover, and toasts with an action always show the message. The default is `"always"`.
- On touch screens, swipe a toast sideways to dismiss it. The close button still works.
- Add an `action` with a `label` and an `onClick` callback. Use the `cue` option to select loading, success, error, warning (0.4.0), delete, restored, retry, or message. Info toasts play the message chime by default.

```js
// Stands in for your own restore call.
const restoreFile = () => Promise.resolve();

tastie.info({
  title: "File moved to Trash",
  cue: "delete",
  duration: null,
  action: {
    label: "Undo",
    onClick: async () => {
      await restoreFile();
      tastie.success({ title: "File restored", cue: "restored" });
    },
  },
});
```
