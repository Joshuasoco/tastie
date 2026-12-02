// Lets a touch or pen swipe an element sideways to dismiss it. Returns a cleanup function.
// onDismiss receives the fly-off animation, which holds the element offscreen until it is removed or cancelled.
export function swipeToDismiss(element, onDismiss) {
  let drag;
  const fade = dx => 1 - Math.min(1, Math.abs(dx) / (element.offsetWidth * 1.5));

  function down(event) {
    if (event.pointerType === "mouse" || !event.isPrimary || drag) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, dx: 0, active: false };
  }

  function move(event) {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.x;
    if (!drag.active) {
      if (Math.abs(event.clientY - drag.y) > 10) { drag = undefined; return; } // A vertical gesture, not a swipe.
      if (Math.abs(dx) < 10) return;
      drag.active = true;
      element.setPointerCapture(event.pointerId);
    }
    drag.dx = dx;
    element.style.transform = `translateX(${dx}px)`;
    element.style.opacity = fade(dx);
  }

  function up(event) {
    if (event.pointerId !== drag?.id) return;
    const { active, dx, time } = drag;
    drag = undefined;
    if (!active) return;
    element.style.transform = element.style.opacity = "";
    const quick = Math.abs(dx) > 30 && Math.abs(dx) / Math.max(1, event.timeStamp - time) > .5;
    const gone = event.type === "pointerup" && (Math.abs(dx) > 80 || quick);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const motion = element.animate(
      [{ transform: `translateX(${dx}px)`, opacity: fade(dx) },
       gone ? { transform: `translateX(${Math.sign(dx) * innerWidth}px)`, opacity: 0 } : { transform: "translateX(0)", opacity: 1 }],
      { duration: reduced ? 0 : gone ? 180 : 260, easing: gone ? "ease-in" : "cubic-bezier(.22, 1, .36, 1)", fill: gone ? "forwards" : "none" });
    if (gone) motion.finished.then(() => onDismiss(motion), () => {});
  }

  const events = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up };
  for (const [name, handler] of Object.entries(events)) element.addEventListener(name, handler);
  return () => {
    for (const [name, handler] of Object.entries(events)) element.removeEventListener(name, handler);
  };
}
