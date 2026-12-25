const PAUSE = 120;      // ms of silence that ends a gesture
const HOLD = 400;       // ms of steady input that counts as asking again
const NUDGE = 8;        // px of travel before a gesture counts
const FAINT = 4;        // px per frame below which steady input is too weak to change panels
const WINDOW = 100;     // ms over which speed is averaged

/**
 * Tells a new scroll from the momentum that a trackpad keeps sending after the
 * fingers lift. `read` returns true when the input is a fresh request to move.
 * `spend` marks the current gesture as used, so its momentum asks for nothing.
 * It compares speeds, because a busy browser merges several events into one.
 */
export function gestureReader() {
  let time = -Infinity, sign = 0, spent = false, travel = 0;
  let recent = [], peak = 0, trough = Infinity, level = 0, since = 0;

  const begin = now => {
    spent = false;
    travel = peak = level = 0;
    trough = Infinity;
    since = now;
  };
  const steady = () => time - since >= HOLD;

  return {
    read(now, delta) {
      const size = Math.abs(delta), direction = Math.sign(delta), gap = now - time;
      if (gap > PAUSE || direction !== sign) { recent = []; begin(now); }
      recent = [...recent.filter(event => now - event.now < WINDOW), { now, size }];
      const span = Number.isFinite(gap) ? Math.max(WINDOW, gap) : WINDOW;
      const speed = recent.reduce((sum, event) => sum + event.size, 0) / span * 16;
      if (speed > trough * 1.6 + 8) begin(now);
      time = now;
      sign = direction;
      travel += size;

      peak = Math.max(peak, speed);
      if (speed < peak / 2) trough = Math.min(trough, speed);
      if (speed < level * 0.6) { level = speed; since = now; }
      level = Math.max(level, speed);
      return spent ? steady() && speed >= FAINT : travel >= NUDGE;
    },
    /** True while the input has kept its strength, however gentle it is. */
    steady,
    spend(now) {
      spent = true;
      since = now;
    },
  };
}
