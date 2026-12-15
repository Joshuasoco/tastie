export const iconStylesCSS = `
/* 2.4 units is a whole 2px stroke on the 20px classic disc. */
.tastie-signal { --mark: currentColor; --weight: 2.4; }
.tastie-signal:not([data-icon="classic"]) {
  --tone: color-mix(in oklab, var(--signal, #696969) 52%, var(--toast-ink, white));
  background: none; color: var(--tone); --weight: 2.45;
}
/* The drawn styles bring their own outline inside the box, so they draw 2px larger (a 19px circle) in the same 20px slot. */
.tastie-signal:not([data-icon="classic"]) .tastie-icon { width: 22px; height: 22px; margin: -1px; }
.tastie-glyph { stroke: var(--mark); stroke-width: var(--weight); fill: none; }
.tastie-signal[data-icon="linear"] .tastie-shape,
.tastie-signal[data-icon="gestalt"] .tastie-shape { fill: none; stroke: currentColor; stroke-width: 1.6; }
.tastie-signal[data-icon="gestalt"] .tastie-shape { stroke-dasharray: 22 11 67; }
.tastie-signal[data-icon="bold"] { --mark: var(--toast-fill, #1b1b1b); --weight: 3.3; }
.tastie-signal[data-icon="bold"] .tastie-shape { fill: currentColor; stroke: currentColor; }
.tastie-signal[data-icon="duo"] .tastie-shape { fill: color-mix(in srgb, var(--signal) 20%, transparent); stroke: var(--signal); }
.tastie-signal[data-icon="fill"] { --mark: white; --weight: 2.85; }
.tastie-signal[data-icon="fill"] .tastie-shape { fill: var(--signal); stroke: var(--signal); }
.tastie-signal:is([data-icon="3d"], [data-icon="glassy"], [data-icon="skeuomorphic"]) { --mark: white; --weight: 2.8; }
.tastie-signal:is([data-icon="3d"], [data-icon="glassy"], [data-icon="skeuomorphic"]) .tastie-glyph { filter: drop-shadow(0 .6px .75px #0009); }
.tastie-signal[data-icon="clay"] { --mark: #4d4b58; }
.tastie-signal[data-icon="illustrated"] { --mark: #513832; }
.tastie-signal[data-icon="illustrated"] .tastie-shape { fill: color-mix(in srgb, var(--signal) 42%, #fff3bb); stroke: var(--mark); }
.tastie-signal:is([data-icon="glassy"], [data-icon="3d"], [data-icon="skeuomorphic"], [data-icon="clay"]) .tastie-icon {
  filter: drop-shadow(0 1px 1px #17133140);
}
.tastie-bell { color: color-mix(in srgb, #41436a 50%, var(--toast-ink, white)); }
.tastie-signal:is([data-icon="duo"], [data-icon="fill"], [data-icon="gestalt"]) .tastie-bell { color: #176afa; }
@media (prefers-reduced-motion: no-preference) {
  .tastie-is-playing .tastie-bell { transform-origin: 50% 15%; animation: tastie-ring 280ms ease-out 100ms; }
  @keyframes tastie-ring { 25% { transform: rotate(13deg) } 55% { transform: rotate(-9deg) } 80% { transform: rotate(4deg) } }
}
`;
