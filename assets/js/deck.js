import { gestureReader } from './gesture.js';
import { $, $$, calm, clamp, onCalmChange } from './util.js';

export const SLIDE = 900;
const SWIPE = 36;
const KEYS = { ArrowDown: 60, PageDown: 0.85, ' ': 0.85, ArrowUp: -60, PageUp: -0.85 };

/** cubic-bezier(0.37, 0, 0.63, 1): a gentle ease-in-out, so the page answers a scroll at once. */
function ease(progress) {
  const curve = (t, a, b) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  let low = 0, high = 1;
  for (let i = 0; i < 20; i += 1) {
    const middle = (low + high) / 2;
    if (curve(middle, 0.37, 0.63) < progress) low = middle;
    else high = middle;
  }
  return curve(low, 0, 1);
}

/**
 * Turns the page into full-screen panels. A panel scrolls inside itself, and
 * hands over to its neighbor only when nothing is left to scroll that way.
 * With reduced motion the page stays an ordinary scrolling document.
 */
export function startDeck() {
  const main = $('main'), root = document.documentElement;
  const panels = $$('.scene, .report, .game').filter(panel => !panel.hidden);
  const listeners = [], reader = gestureReader();
  let index = 0, slide = null, cutting = false, locked = false, touch = null, pending = null;

  const deck = {
    panels,
    get index() { return index; },
    get panel() { return panels[index]; },
    get slide() { return slide; },
    /** How far the current panel is scrolled, from 0 to 1. */
    get depth() { return deck.depthOf(panels[index]); },
    depthOf(panel) {
      if (root.classList.contains('deck')) return clamp(panel.scrollTop / Math.max(1, panel.scrollHeight - panel.clientHeight), 0, 1);
      const box = panel.getBoundingClientRect();
      return clamp(-box.top / Math.max(1, box.height - innerHeight), 0, 1);
    },
    onChange(listener) { listeners.push(listener); listener(); },
    step, visit, cut,
  };

  const topOf = i => panels[i].getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;
  const hasMore = way => {
    const panel = panels[index];
    return way > 0 ? panel.scrollTop + panel.clientHeight < panel.scrollHeight - 2 : panel.scrollTop > 1;
  };
  const arrive = next => {
    if (next === index) return;
    index = next;
    for (const listener of listeners) listener();
  };

  /** Moves the slide to where it belongs at `now`. Safe to call twice in a frame. */
  function step(now) {
    if (!slide) return;
    const progress = clamp((now - slide.start) / SLIDE, 0, 1);
    main.scrollTop = slide.from + (topOf(index) - slide.from) * ease(progress);
    if (progress === 1) { slide = null; resume(); }
  }
  const run = now => { step(now); if (slide) requestAnimationFrame(run); };

  function move(way) {
    const next = index + way;
    if (slide || cutting || !panels[next]) return;
    panels[next].scrollTop = way > 0 ? 0 : panels[next].scrollHeight;
    slide = { from: main.scrollTop, start: performance.now() };
    arrive(next);
    requestAnimationFrame(run);
  }

  /** Runs the last link or Back press that came in during a transition. */
  function resume() {
    const go = pending;
    pending = null;
    go?.();
  }

  /** Shows a panel at once. */
  function cut(next, depth = 0) {
    slide = null;
    panels[next].scrollTop = depth;
    arrive(next);
    if (calm.matches) panels[next].scrollIntoView();
    else main.scrollTop = topOf(next);
  }

  /** Goes to a panel from a link: a slide to a neighbor, a short fade to the rest. */
  function visit(next) {
    if (slide || cutting) { pending = () => visit(next); return; }
    if (calm.matches || next === index) return cut(next);
    if (Math.abs(next - index) === 1) {
      move(next - index);
      panels[next].scrollTop = 0;
      return;
    }
    cutting = true;
    main.animate({ opacity: [1, 0] }, { duration: 160, easing: 'ease', fill: 'forwards' }).finished.then(fade => {
      cut(next);
      cutting = false;
      fade.cancel();
      main.animate({ opacity: [0, 1] }, { duration: 300, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
      resume();
    });
  }

  // A pinch-zoomed visitor is panning, so the page must hold still.
  const zoomed = () => (visualViewport?.scale ?? 1) > 1.01;

  addEventListener('wheel', event => {
    if (calm.matches || zoomed() || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const now = event.timeStamp, way = Math.sign(event.deltaY);
    const unit = [1, 16, innerHeight][event.deltaMode], fresh = reader.read(now, event.deltaY * unit);
    const hold = () => event.cancelable && event.preventDefault();
    if (slide || cutting) { reader.spend(now); hold(); return; }
    if (locked && !fresh && !(hasMore(way) && reader.steady())) { hold(); return; }
    locked = false;
    if (hasMore(way)) {
      reader.spend(now);
      if (!panels[index].contains(event.target)) panels[index].scrollBy(0, event.deltaY * unit);
      return;
    }
    hold();
    if (!fresh) return;
    locked = true;
    reader.spend(now);
    move(way);
  }, { passive: false });

  addEventListener('touchstart', event => {
    const [finger] = event.touches;
    touch = calm.matches || zoomed() || slide || cutting || event.touches.length > 1 || !main.contains(event.target) ? null
      : { x: finger.clientX, y: finger.clientY, up: !hasMore(-1), down: !hasMore(1), axis: null };
  }, { passive: true });
  addEventListener('touchmove', event => {
    if (!touch) return;
    const dx = touch.x - event.touches[0].clientX, dy = touch.y - event.touches[0].clientY;
    if (!touch.axis && Math.hypot(dx, dy) > 8) touch.axis = Math.abs(dy) > Math.abs(dx) ? 'y' : 'x';
    if (touch.axis !== 'y' || Math.abs(dy) < SWIPE) return;
    if (dy > 0 ? touch.down : touch.up) move(Math.sign(dy));
    touch = null;
  }, { passive: true });

  addEventListener('keydown', event => {
    if (calm.matches || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target.closest('input') || (event.key === ' ' && event.target.closest('button, summary'))) return;
    const panel = panels[index];
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const way = event.key === 'End' ? 1 : -1;
      if (hasMore(way)) panel.scrollTo({ top: way > 0 ? panel.scrollHeight : 0, behavior: 'smooth' });
      else visit(way > 0 ? panels.length - 1 : 0);
      return;
    }
    const amount = KEYS[event.key] * (event.key === ' ' && event.shiftKey ? -1 : 1);
    if (!amount) return;
    event.preventDefault();
    if (hasMore(Math.sign(amount))) panel.scrollBy({ top: Math.abs(amount) < 1 ? amount * panel.clientHeight : amount, behavior: event.repeat ? 'auto' : 'smooth' });
    else if (!event.repeat) {
      move(Math.sign(amount));
      panels[index].focus({ preventScroll: true });
    }
  });

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const next = panelOf(link.hash);
    if (next < 0) return;
    event.preventDefault();
    if (link.hash !== location.hash) {
      history.replaceState({ index, depth: panels[index].scrollTop }, '');
      history.pushState({ index: next, depth: 0 }, '', link.hash);
    }
    visit(next);
    panels[next].focus({ preventScroll: true });
  });
  addEventListener('popstate', event => {
    const next = event.state?.index ?? panelOf(location.hash || '#top');
    if (!panels[next]) return;
    const go = () => cut(next, event.state?.depth);
    if (slide || cutting) pending = go;
    else go();
  });

  function panelOf(hash) {
    if (hash === '#top') return 0;
    const target = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (!target) return -1;
    return panels.findIndex(panel => panel.contains(target) || target.contains(panel));
  }
  deck.panelOf = panelOf;

  main.addEventListener('focusin', event => {
    const next = panels.findIndex(panel => panel.contains(event.target));
    if (calm.matches || slide || cutting || next < 0 || next === index) return;
    cut(next, panels[next].scrollTop);
    event.target.scrollIntoView({ block: 'nearest' });
  });

  // The browser moves the frame itself for find-in-page and keyboard focus.
  main.addEventListener('scroll', () => {
    if (calm.matches || slide || cutting) return;
    const middle = main.scrollTop + main.clientHeight / 2;
    const next = panels.findLastIndex((_, i) => topOf(i) <= middle);
    arrive(Math.max(0, next));
    if (Math.abs(main.scrollTop - topOf(index)) > 1) main.scrollTop = topOf(index);
  });
  addEventListener('scroll', () => {
    if (calm.matches) arrive(Math.max(0, panels.findLastIndex(panel => panel.getBoundingClientRect().top <= innerHeight / 2)));
  }, { passive: true });

  /** Switches between the deck and the ordinary page, and keeps the reader's place. */
  const arrange = () => {
    if (root.classList.contains('deck') === !calm.matches) return;
    const { depth } = deck;
    cutting = false;
    slide = pending = null;
    root.classList.toggle('deck', !calm.matches);
    history.scrollRestoration = calm.matches ? 'auto' : 'manual';
    const panel = panels[index];
    if (calm.matches) scrollTo(0, scrollY + panel.getBoundingClientRect().top - $('nav').offsetHeight + depth * Math.max(0, panel.offsetHeight - innerHeight));
    else cut(index, depth * (panel.scrollHeight - panel.clientHeight));
  };
  for (const panel of panels) panel.tabIndex = -1;
  index = Math.max(0, panels.findLastIndex(panel => panel.getBoundingClientRect().top <= innerHeight / 2));
  new ResizeObserver(() => { if (!calm.matches && !slide) main.scrollTop = topOf(index); }).observe(main);
  onCalmChange(arrange);
  arrange();
  return deck;
}
