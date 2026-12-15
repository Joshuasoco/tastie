import { createElement as h, useId } from "react";

// Status icons, drawn in a 24-unit box centred on (12, 12) so every phase sits in the same spot inside its disc.
// A glyph is one stroke and an optional dot; the dot is a filled circle, so it stays round and visible at 1x.
// Optically centred, not by bounding box: the check sits half a unit up, as its weight is in the low corner, and the
// dot of ! and i clears the classic stem's round cap by 1.8 units (1.5px), so the two never merge at 20px.
const glyphs = {
  check: { d: "m6.6 11.9 3.7 3.7 7.1-8.2" },
  cross: { d: "m8.3 8.3 7.4 7.4m0-7.4-7.4 7.4" },
  bang: { d: "M12 6.9v5.2", dot: [12, 16.6] },
  info: { d: "M12 11.6v5.2", dot: [12, 7.1] },
  clock: { d: "M12 6.6V12l3.7 2.3" },
  trash: { d: "M7.3 8.4h9.4m-6.3 0V6.6h3.2v1.8m-4.6 0 .7 9.1h5.2l.7-9.1" },
};
// Every style but classic draws an outline, and the outline tells the statuses apart by shape too.
const shapes = {
  circle: "M12 1.6a10.4 10.4 0 1 1 0 20.8 10.4 10.4 0 1 1 0-20.8z",
  octagon: "M8.2 2.8h7.6l5.4 5.4v7.6l-5.4 5.4H8.2l-5.4-5.4V8.2z",
  triangle: "M12 3.4 21.4 19.6H2.6z",
};
const symbols = {
  success: ["check", "circle"], restored: ["check", "circle"], error: ["cross", "octagon"], warning: ["bang", "triangle"],
  info: ["info", "circle"], message: ["info", "circle"], loading: ["clock", "circle"], retry: ["clock", "circle"], delete: ["trash", "circle"],
};

export const iconStyles = ["classic", "linear", "bold", "duo", "fill", "gestalt", "3d", "skeuomorphic", "clay", "illustrated", "glassy"];

const path = (d, attrs) => h("path", { d, ...attrs });
const ball = (cx, cy, r, fill) => h("circle", { cx, cy, r, fill });
const oval = (cy, rx, ry, fill) => h("ellipse", { cx: 12, cy, rx, ry, fill });
const paint = id => "url(#" + id + ")";

function gradient(id, colors, radial = false) {
  return h(radial ? "radialGradient" : "linearGradient", radial
    ? { id, cx: ".29", cy: ".22", r: ".85" }
    : { id, x1: 0, x2: ".9", y1: ".2", y2: ".55" },
  colors.map((stopColor, i) => h("stop", { key: i, offset: i / (colors.length - 1), stopColor })));
}

const dome = "M19.1 11.1V9.4a7.1 7.1 0 0 0-14.2 0v2.4c0 2.7-2.6 4-2.6 5.8 0 2.7 19.4 2.7 19.4 0 0-1.1-1-2.1-1.8-3.6";
const skirt = "M12 3.2C7.7 3.2 5.5 6.5 5.2 10l-.5 4.1c-.2 1.7-2.5 2.2-2.5 4 0 .7.6 1.2 1.5 1.2h16.6c.9 0 1.5-.5 1.5-1.2 0-1.8-2.3-2.3-2.5-4l-.5-4.1C18.5 6.5 16.3 3.2 12 3.2Z";

function bell(style, id) {
  const main = paint(id), clapper = paint(id + "-c");
  const rim = "M4 18.2h16";
  if (style === "illustrated") return h("g", null,
    h("circle", { cx: 12, cy: 4, r: 1.9, fill: "none", stroke: "#765548", strokeWidth: 1.55 }),
    ball(12, 20, 3, "#df542d"), ball(11.5, 19.6, 2.5, "#ff8146"),
    path("M5.2 18.7v-7.4a6.8 6.8 0 1 1 13.6 0v7.4Z", { fill: "#f2af32" }),
    path("M5.2 18.7v-7.4q.1-5.4 5.3-6.6 5.3 1.2 5.3 6.6v7.4Z", { fill: "#ffda5b" }),
    path("M7.6 15v-3.5q0-2.2 1.8-3.2 2.2.8 2.2 3.2V15Z", { fill: "#fff09b" }),
    path(rim, { stroke: "#745044", strokeWidth: 2.5 }), path("M4 17.8h11", { stroke: "#9d7965", strokeWidth: 1 }));
  if (style === "3d") return h("g", null,
    h("defs", null, gradient(id, ["#fffcd0", "#ffde63", "#f19423"], true),
      gradient(id + "-c", ["#fff", "#dfd8fa", "#8c70b7"], true),
      gradient(id + "-b", ["#a35116", "#e28122", "#ffc15d"])),
    ball(12, 3.4, 2.2, main),
    path("M3.1 17.7C6 12.7 2.6 4 12 3.8 20.5 3.9 18.6 12.7 20.9 17.7Z", { fill: main }),
    oval(17.8, 9.8, 4.8, main), oval(18.6, 8.35, 3.45, paint(id + "-b")),
    ball(12, 17.8, 3.2, clapper),
    path("M4 17q7-5.3 16-.3", { fill: "none", stroke: "#fff6a4", strokeWidth: .8 }));
  if (style === "clay" || style === "skeuomorphic") {
    const clay = style === "clay";
    return h("g", null,
      h("defs", null,
        gradient(id, clay ? ["#fff", "#e9e9e8", "#b7b6bb"] : ["#7cdeff", "#4084de", "#6ce0ff"], true),
        gradient(id + "-c", clay ? ["#fff", "#aba9b4"] : ["#7fc8ff", "#1951b3"], true)),
      ball(12, 19.2, 3.4, clapper), ball(12, 3.3, 1.9, clapper),
      path(skirt, { fill: main }), oval(18.9, 8.9, .75, clay ? "#e3e2e4" : "#8ceaff"),
      !clay && path("M7.3 13.3q.1-6.2 3.2-7.3", { stroke: "#c4f5ff", strokeWidth: 1.5, opacity: .55, fill: "none" }));
  }
  if (style === "glassy") return h("g", null,
    h("defs", null, gradient(id, ["#bf9116", "#f5d634", "#fff575"]), gradient(id + "-c", ["#ffd94c", "#ce7617"])),
    ball(12, 19.9, 3, clapper), ball(12, 3.6, 1.35, main),
    path("M4.3 18.9v-7a7.7 7.7 0 0 1 15.4 0v7Z", { fill: main }),
    path("M7.1 11.2q.5-4 4.8-4.4", { stroke: "#fffce7", strokeWidth: 1.55, fill: "none" }),
    path("M3.2 18.7h17.6", { stroke: "#f6e249", strokeWidth: 1.5 }));
  const filled = style === "bold" || style === "fill";
  const color = style === "classic" ? "white" : "currentColor";
  const accent = style === "duo" || style === "fill" ? "#91c8ff" : color;
  return h("g", { transform: style === "classic" ? "translate(4.2 4.2) scale(.65)" : undefined },
    path(filled ? "M8.8 20.9a3.7 3.7 0 0 0 6.4 0Z" : "M8.6 19.7a3.5 3.5 0 0 0 6.8 0",
      { fill: filled ? accent : "none", stroke: filled ? "none" : accent }),
    path(style === "gestalt" ? dome : dome + "Q19.1 12.7 19.1 11.1Z",
      { fill: filled ? color : "none", stroke: color, strokeWidth: filled ? .4 : 1.45 }),
    path("M12 7.2v3.4", { stroke: style === "bold" ? "var(--toast-fill, white)" : accent, strokeWidth: 1.65 }));
}

function StatusIcon({ kind, style }) {
  const id = "tastie-" + useId();
  const svg = { className: "tastie-icon", viewBox: "0 0 24 24", "aria-hidden": true, focusable: false,
    strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 1.45 };
  if (kind === "bell") return h("svg", { ...svg, className: "tastie-icon tastie-bell" }, bell(style, id));
  const [glyph, shape] = symbols[kind] ?? symbols.info;
  const { d, dot } = glyphs[glyph];
  const classic = style === "classic";
  const scale = classic ? 1 : shape === "triangle" ? .7 : .78;
  const drop = !classic && shape === "triangle" ? 2.1 : 0;
  const paintStops = finishes[style];
  return h("svg", svg,
    paintStops && h("defs", null, gradient(id, paintStops, style !== "glassy")),
    style === "3d" && path(shapes[shape], { transform: "translate(0 1.4)", fill: "var(--signal)" }),
    !classic && path(shapes[shape], { className: "tastie-shape", pathLength: 100, fill: paintStops && paint(id) }),
    style === "glassy" && path(shape === "triangle" ? "M6.3 16l3.6-6.2" : "M5.6 9q1.2-4 6.4-4.4", { stroke: "white", strokeWidth: 1.15, opacity: .75, fill: "none" }),
    h("g", { transform: "translate(12 " + (12 + drop) + ") scale(" + scale + ") translate(-12 -12)" },
      path(d, { className: "tastie-glyph", pathLength: 1 }),
      dot && ball(dot[0], dot[1], 1.5, "var(--mark, currentColor)")));
}

const tone = "var(--signal, #696969)";
const finishes = {
  "3d": ["white", "color-mix(in srgb," + tone + " 70%,white)", tone],
  skeuomorphic: ["#bdefff", tone, "#61bffe"],
  clay: ["#fff", "#eeeefa", "#aaaaba"],
  glassy: ["color-mix(in srgb," + tone + " 64%,white)", tone, "color-mix(in srgb," + tone + " 82%,black)"],
};

export function statusIcon(kind, style = "classic") {
  return h(StatusIcon, { kind, style });
}
