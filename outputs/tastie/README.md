# Tastie

Animated React notifications by Joshua Co. Mount one Toaster at the root of a React 18+ app. Tastie supplies the styles and synthesizes its audio cues with the Web Audio API.

## Install

For this local release, download the tarball and run the following command from your app.

```sh
npm install ./tastie-0.3.1.tgz
```

After version 0.3.1 is on the npm registry, you can run `npm install tastie@^0.3.1` instead. Version 0.1.0 on the registry predates upload progress and volume; 0.3.0 adds hover expansion, the countdown ring, repeat counts and haptics; 0.3.1 makes the toast larger and easier to read.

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
await tastie.promise(saveFile(), {
  loading: "Saving file",
  success: file => ({ title: "File saved", message: file.name }),
  error: "Save failed",
});
```

### Upload progress

A loading toast shows an indeterminate bar until you report measured progress. Call `tastie.progress(id, percent)` with a number from 0 to 100, then `tastie.settle(id, "success" | "error", input)` when the work ends. Progress updates change the bar and percentage in place without replaying the sound, restarting the animation, or repeating the screen reader announcement.

Both calls return `false` and do nothing once that toast has been replaced, dismissed, or settled, so late events from an old upload never bring it back. Use the return value to stop reporting.

```js
const id = tastie.loading("Uploading photo.png");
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
```

## Options

- Place the toast at `top-left`, `top-center`, `top-right`, `bottom-left`, `bottom-center`, or `bottom-right`. The default is top right.
- Set `duration` in milliseconds, or use `null` for manual dismissal. The default is 6000 ms. Loading toasts wait for completion or dismissal. Hover, keyboard focus, or a hidden tab pauses auto-dismissal; it resumes with the time that was left.
- Pass a hex `fill` color, `#rgb` or `#rrggbb`. Tastie selects contrasting text. Other values fall back to the default.
- Set `volume` from 0 to 1 on the Toaster, or on an individual toast. The default is 1.
- Set `haptics` on the Toaster, or `haptics: false` on an individual toast, to vibrate with each toast. Android uses the Vibration API with a pattern per cue. iOS 18 and later Safari plays one system tap, only when the toast comes from a tap or click. Desktop browsers have no haptics. The default is off.
- A timed toast shows a countdown ring around its icon. The ring freezes while the timer is paused.
- Firing the same toast again (same type, title and message) bumps the live toast and shows a count such as ×3, instead of replaying it. The timer restarts.
- Set `sound={false}` on the Toaster to mute, or `sound: false` on an individual toast. Audio requires browser playback permission, typically unlocked by user interaction.
- Set `expand="hover"` to let the message step aside: it shows when the toast arrives, and once the pointer has been over the toast and left, only the title stays until the next hover or focus. Touch screens, which cannot hover, and toasts with an action always show the message. The default is `"always"`.
- On touch screens, swipe a toast sideways to dismiss it. The close button still works.
- Add an `action` with a `label` and an `onClick` callback. Use the `cue` option to select loading, success, error, delete, restored, retry, or message. Info toasts play the message chime by default.

```js
tastie.info({
  title: "File moved to Trash",
  cue: "delete",
  duration: null,
  action: {
    label: "Undo",
    onClick: () => {
      restoreFile();
      tastie.success({ title: "File restored", cue: "restored" });
    },
  },
});
```
