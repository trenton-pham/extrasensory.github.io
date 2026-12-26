import { SLIDE } from './deck.js';
import { Field } from './field.js';
import { buildShapes, colors, DEVICES } from './shapes.js';
import { $, $$, calm, clamp, clock, onCalmChange } from './util.js';

// Width and height each shape needs in stage units, and the offset that centers it.
const FIT = {
  figure: [1.9, 1.75, -0.27, 0],
  standing: [2.75, 2.15, 0.1, -0.2],
  ring: [2.75, 2.62, 0, 0],
  histogram: [2.7, 2.25, 0, -0.25],
  signal: [2.5, 1.9, 0, 0],
  watch: [3.1, 2.4, 0, 0.18],
  missing: [3.1, 2.4, 0, 0.18],
  swarm: [2, 2.15, 0, 0.07],
  split: [2.6, 1.9, -0.06, 0.1],
  scatter: [2.15, 2.05, 0.05, 0.03],
  target: [2.3, 1.7, 0, 0],
};
const SOLID = new Set(['figure', 'standing']);
const REGROUP = 700;
const FAINT = 0.2;
// Fades the whole canvas behind a phone's text. Overlapping triangles cannot add up past it, so every text color stays above 4.5:1.
const VEIL = 0.18;
// On a phone, the shapes behind the text change once per this many screens of reading.
const SCREENS = 2;
const DRIFT = 0.4;
const FALL = 1300;
const hovers = matchMedia('(hover: hover) and (pointer: fine)');
const narrow = matchMedia('(max-width: 960px)');

/** Fits a stage and hands its scale to the CSS that places the labels. */
export function fitStage(stage, shape) {
  const [width, height, ox, oy] = FIT[shape];
  const scale = Math.min(stage.clientWidth / width, stage.clientHeight / height);
  stage.style.setProperty('--u', scale);
  stage.style.setProperty('--ox', ox);
  stage.style.setProperty('--oy', oy);
  stage.dispatchEvent(new CustomEvent('fit', { detail: { scale, ox, oy } }));
}

/** The shapes a panel shows in turn as it scrolls, and where it shows them. */
function listStops(panel) {
  if (panel.dataset.scene) {
    const stop = { shape: panel.dataset.scene, box: $('.stage', panel), stage: true };
    // The watch forms whole, then the hours it has no reading for fall out.
    return [stop.shape === 'missing' ? { ...stop, shape: 'watch', then: stop } : stop];
  }
  const notes = $$('[data-side]', panel);
  if (narrow.matches) {
    const shapes = [...new Set([...notes.map(note => note.dataset.side), 'signal'])];
    const count = Math.max(1, Math.round(panel.scrollHeight / innerHeight / SCREENS));
    return Array.from({ length: count }, (_, i) => ({ shape: shapes[i % shapes.length], panel, slice: [i, count] }));
  }
  if (!notes.length) return [{ shape: 'signal', alpha: FAINT }];
  return notes.map(note => ({ shape: note.dataset.side, box: $('.mini', panel), note, notes }));
}

/** Moves the hours with no label to the end, so the phone and watch they form are drawn on top. */
function unlabeledLast(hours) {
  const order = hours.sitting.map((_, i) => i).sort((a, b) => (hours.sitting[a] === null) - (hours.sitting[b] === null));
  return Object.fromEntries(Object.entries(hours).map(([name, values]) => [name, order.map(i => values[i])]));
}

export function startJourney(data, deck) {
  const hours = unlabeledLast(data);
  const canvas = $('#field'), tip = $('#tip');
  const shapes = buildShapes(hours);
  const field = new Field(canvas, shapes, colors(hours));
  const stages = $$('.stage');
  let stops = new Map(), shown = null, flight = null, last = null;
  let sway = 0, mouse = null, looked = null, queued = false, lost = false;

  const settle = () => {
    for (const scene of $$('[data-scene]')) fitStage($('.stage', scene), scene.dataset.scene);
    stops = new Map(deck.panels.map(panel => [panel, listStops(panel)]));
    field.resize(canvas.clientWidth, canvas.clientHeight, Math.min(devicePixelRatio, 2));
    shown = flight = null;
    request();
  };

  /** A shape behind the text: it fills the screen and rises slowly as its slice of the panel scrolls by. */
  const behind = ({ shape, panel, slice: [i, count] }) => {
    const [width, height, ox, oy] = FIT[shape], scale = Math.min(innerWidth / width, innerHeight / height);
    const passed = calm.matches ? 0.5 : clamp(deck.depthOf(panel) * count - i, 0, 1);
    return {
      x: innerWidth / 2 + ox * scale, y: innerHeight * (0.5 + DRIFT * (0.5 - passed)) - oy * scale, scale,
      size: 4, yaw: SOLID.has(shape) ? -0.32 : 0, alpha: 1, outside: 1, veil: VEIL,
    };
  };

  const place = stop => {
    if (stop.slice) return behind(stop);
    if (!stop.box) return { x: innerWidth / 2, y: innerHeight * 0.5, scale: innerWidth / 2.4, size: 4, yaw: 0, alpha: stop.alpha, outside: 1 };
    const box = stop.box.getBoundingClientRect(), [width, height, ox, oy] = FIT[stop.shape];
    const scale = Math.min(box.width / width, box.height / height);
    return {
      x: box.left + box.width / 2 + ox * scale, y: box.top + box.height / 2 - oy * scale, scale,
      size: clamp(scale / 56, stop.stage ? 2.6 : 2.2, 6.4), yaw: SOLID.has(stop.shape) ? sway - 0.32 : 0,
      alpha: 1, outside: stop.stage ? 1 : 0,
    };
  };

  /** The stop that belongs to the current panel and its scroll position. */
  const wanted = () => {
    const list = stops.get(deck.panel);
    const stop = list[Math.min(list.length - 1, Math.floor(deck.depth * list.length))], { then } = stop;
    return then && (calm.matches || shown === then || (shown === stop && !flight)) ? then : stop;
  };

  /** Sends pulses out of the watch and the phone while a figure is on screen. */
  const pulseFrom = (shape, { x, y, scale, yaw, alpha }, strength) => {
    const at = ([px, py, pz]) => {
      const depth = 1 + 0.12 * (pz * Math.cos(yaw) - px * Math.sin(yaw));
      return [x + (px * Math.cos(yaw) + pz * Math.sin(yaw)) * scale * depth, y - py * scale * depth];
    };
    field.sources = [...at(DEVICES[shape].watch), ...at(DEVICES[shape].phone)];
    field.pulse = [strength * alpha * field.motion, scale * 1.1];
  };

  function draw(now) {
    const next = wanted(), { slide } = deck;
    shown ??= next;
    const sliding = slide && flight?.slide !== slide;
    if (calm.matches) { shown = next; flight = null; }
    else if (next !== shown && (sliding || !flight)) {
      // A slide carries the old stop along, so only a cut needs its frozen place.
      const rides = slide || next.notes?.includes(shown.note);
      flight = { from: shown, place: rides ? null : last.place, slide, start: slide?.start ?? now, time: slide ? SLIDE : shown.then === next ? FALL : REGROUP };
      shown = next;
    }

    const there = place(shown), progress = flight ? clamp((now - flight.start) / flight.time, 0, 1) : 1;
    if (progress === 1) flight = null;
    const from = flight?.from ?? shown;
    const origin = flight ? flight.place ?? place(from) : there;
    field.pulse = [0, 1];
    if (SOLID.has(shown.shape)) pulseFrom(shown.shape, there, progress);
    else if (SOLID.has(from.shape)) pulseFrom(from.shape, origin, 1 - progress);
    const { veil: veilA = 1 } = origin, { veil: veilB = 1 } = there;
    canvas.style.opacity = veilA + (veilB - veilA) * progress;
    field.draw(from.shape, shown.shape, progress, origin, there);
    last = { shape: shown.shape, place: there };

    for (const stage of stages) stage.classList.toggle('formed', !flight && !shown.then && stage === shown.box);
    if (shown.note) for (const note of shown.notes) note.hidden = note !== shown.note;
    return !flight;
  }

  /** The hour drawn closest to the mouse, or -1. */
  const pick = ({ x, y }) => {
    const { shape, place: p } = last, data = shapes[shape], cos = Math.cos(p.yaw), sin = Math.sin(p.yaw);
    let best = 144, found = -1;
    if (shape === 'signal') return found;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 0.4) continue;
      const depth = 1 + 0.12 * (data[i + 2] * cos - data[i] * sin);
      const dx = p.x + (data[i] * cos + data[i + 2] * sin) * p.scale * depth - x, dy = p.y - data[i + 1] * p.scale * depth - y;
      const distance = dx * dx + dy * dy;
      if (distance < best) { best = distance; found = i / 4; }
    }
    return found;
  };

  const describe = whole => {
    if (looked === mouse && whole) return;
    looked = mouse;
    const hour = whole && mouse?.open && last.place.alpha === 1 && !last.place.veil ? pick(mouse) : -1;
    tip.hidden = hour < 0;
    if (hour < 0) return;
    const share = hours.sitting[hour];
    tip.textContent = `${clock(hours.hour[hour])} on a ${hours.weekday[hour] ? 'weekday' : 'weekend'}. ${share === null ? 'No sitting label.' : `Sat ${Math.round(share)}% of the hour.`}`;
    const right = mouse.x + 18 + tip.offsetWidth > innerWidth;
    tip.style.transform = `translate(${right ? mouse.x - 18 - tip.offsetWidth : mouse.x + 18}px, ${mouse.y + 18}px)`;
  };

  function request() {
    if (!queued) { queued = true; requestAnimationFrame(frame); }
  }
  function frame(now) {
    queued = false;
    if (lost) return;
    deck.step(now);
    field.motion = calm.matches ? 0 : 1;
    field.time = now / 1000;
    const lean = mouse && !calm.matches ? (mouse.x / innerWidth - 0.5) * 0.5 : 0;
    sway += (lean - sway) * 0.06;
    describe(draw(now));
    if (!calm.matches) request();
  }

  canvas.addEventListener('webglcontextlost', () => { lost = true; document.documentElement.classList.add('no-gl'); });
  addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || !hovers.matches) return;
    mouse = { x: event.clientX, y: event.clientY, open: !event.buttons && !event.target.closest('nav, .copy, .prose, .play') };
    field.pointer = [mouse.x, mouse.y];
    if (calm.matches) request();
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { mouse = null; field.pointer = [-9999, -9999]; request(); });
  addEventListener('scroll', () => {
    if (mouse?.open) mouse = { ...mouse, open: false };
    request();
  }, { passive: true, capture: true });
  addEventListener('resize', settle);
  onCalmChange(settle);
  new ResizeObserver(settle).observe($('main'));
  settle();
}
