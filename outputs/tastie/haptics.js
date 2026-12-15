// Vibration patterns ([on, off, on, ...] in ms), shaped like the sound cues they ride with.
const patterns = {
  success: [10, 50, 14],
  restored: [10, 50, 14],
  error: [24, 60, 24, 60, 32],
  warning: [16, 70, 16],
  message: [12],
  loading: [8],
  retry: [8, 40, 8],
  delete: [18],
};

let tapper;

// Android: the Vibration API. iOS 18+ Safari has none, but toggling a native switch plays the system tap,
// so a hidden one is flipped instead: a single tap, and only inside a user gesture (a click that fired the toast).
// Desktop has neither, so this does nothing there.
export function playHaptic(cue) {
  if (typeof navigator === "undefined") return;
  if (typeof navigator.vibrate === "function") {
    navigator.vibrate(patterns[cue] ?? [12]);
    return;
  }
  if (!matchMedia("(pointer: coarse)").matches) return;
  if (!tapper) {
    tapper = document.createElement("span");
    tapper.setAttribute("aria-hidden", "true");
    tapper.style.cssText = "position:fixed;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);opacity:0;pointer-events:none";
    tapper.innerHTML = '<label><input type="checkbox" switch tabindex="-1"></label>';
    // The synthetic click must not reach the app's own click handlers (a "click outside" menu would close).
    tapper.addEventListener("click", event => event.stopPropagation());
    document.body.append(tapper);
  }
  tapper.firstChild.click();
}
