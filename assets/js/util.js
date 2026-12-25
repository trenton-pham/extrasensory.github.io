export const $ = (query, root = document) => root.querySelector(query);
export const $$ = (query, root = document) => [...root.querySelectorAll(query)];
export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
export const clock = hour => `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;
export const percent = share => `${Math.round(100 * share)}%`;
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
// Chrome drops the change event of a query that is read on every frame, so this one is never read.
const calmWatch = matchMedia('(prefers-reduced-motion: reduce)');
export const onCalmChange = listener => calmWatch.addEventListener('change', listener);

const mix = (a, b, t) => a.map((v, k) => Math.round(v + (b[k] - v) * t));
const AMBER = [255, 184, 41], MAGENTA = [237, 69, 158], VIOLET = [128, 82, 255];

/** The sitting-share color for a share between 0 and 1. */
export const heat = share => `rgb(${share < 0.5 ? mix(AMBER, MAGENTA, share * 2) : mix(MAGENTA, VIOLET, share * 2 - 1)})`;

/**
 * Calls `move` with each pointer event from press to release. A touch counts
 * only once it slides sideways or lifts as a tap, so scrolling past is safe.
 */
export function onDrag(element, move) {
  let start = null, held = false;
  element.addEventListener('pointerdown', event => {
    if (event.button) return;
    start = event.clientX;
    held = event.pointerType !== 'touch';
    element.setPointerCapture(event.pointerId);
    if (held) move(event);
  });
  element.addEventListener('pointermove', event => {
    if (start === null) return;
    held ||= Math.abs(event.clientX - start) > 8;
    if (held) move(event);
  });
  element.addEventListener('pointerup', event => {
    if (start !== null && !held) move(event);
    start = null;
  });
  element.addEventListener('pointercancel', () => { start = null; });
}
