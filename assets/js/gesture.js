const PAUSE = 120;      // ms of silence that ends a gesture
const HOLD = 400;       // ms of steady input that counts as asking again
const NUDGE = 8;        // px of travel before a gesture counts
const FAINT = 4;        // px per event below which input is only momentum

/**
 * Tells a new scroll from the momentum that a trackpad keeps sending after the
 * fingers lift. `read` returns true when the input is a fresh request to move.
 * `spend` marks the current gesture as used, so its momentum asks for nothing.
 */
export function gestureReader() {
  let time = -Infinity, sign = 0, spent = false, travel = 0;
  let peak = 0, trough = Infinity, level = 0, since = 0;

  const begin = (now, size) => {
    spent = false;
    travel = 0;
    peak = size;
    trough = Infinity;
    level = size;
    since = now;
  };

  return {
    read(now, delta) {
      const size = Math.abs(delta), direction = Math.sign(delta);
      const rebound = trough < Infinity && size > trough * 1.6 + 8;
      if (now - time > PAUSE || direction !== sign || rebound) begin(now, size);
      time = now;
      sign = direction;
      travel += size;

      peak = Math.max(peak, size);
      if (size < peak / 2) trough = Math.min(trough, size);
      if (size < level * 0.8) { level = size; since = now; }
      level = Math.max(level, size);
      const held = size >= FAINT && now - since >= HOLD;
      return spent ? held : travel >= NUDGE;
    },
    spend(now) {
      spent = true;
      since = now;
    },
  };
}
