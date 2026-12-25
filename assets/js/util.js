export const $ = (query, root = document) => root.querySelector(query);
export const $$ = (query, root = document) => [...root.querySelectorAll(query)];
export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
export const clock = hour => `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;
export const percent = share => `${Math.round(100 * share)}%`;
export const calm = matchMedia('(prefers-reduced-motion: reduce)');

const mix = (a, b, t) => a.map((v, k) => Math.round(v + (b[k] - v) * t));
const AMBER = [255, 184, 41], MAGENTA = [237, 69, 158], VIOLET = [128, 82, 255];

/** The sitting-share color for a share between 0 and 1. */
export const heat = share => `rgb(${share < 0.5 ? mix(AMBER, MAGENTA, share * 2) : mix(MAGENTA, VIOLET, share * 2 - 1)})`;

/** Calls `move` with each pointer event from press to release. */
export function onDrag(element, move) {
  let held = false;
  element.addEventListener('pointerdown', event => {
    if (event.button) return;
    held = true;
    element.setPointerCapture(event.pointerId);
    move(event);
  });
  element.addEventListener('pointermove', event => held && move(event));
  for (const end of ['pointerup', 'pointercancel']) element.addEventListener(end, () => { held = false; });
}
