import { SLIDE } from './deck.js';
import { Field } from './field.js';
import { buildShapes, colors } from './shapes.js';
import { $, $$, calm, clamp, clock } from './util.js';

// Width and height each shape needs in stage units, and the offset that centers it.
const FIT = {
  figure: [1.9, 1.75, -0.27, 0],
  standing: [2.75, 2.15, 0.1, -0.2],
  ring: [2.75, 2.62, 0, 0],
  histogram: [2.7, 2.25, 0, -0.25],
  missing: [3.1, 2.4, 0, 0.18],
  swarm: [2, 2.15, 0, 0.07],
  split: [2.6, 1.9, -0.06, 0.1],
  scatter: [2.15, 2.05, 0.05, 0.03],
  target: [2.3, 1.7, 0, 0],
};
const SOLID = new Set(['figure', 'standing']);
const REGROUP = 700;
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
  if (panel.dataset.scene) return [{ shape: panel.dataset.scene, box: $('.stage', panel), stage: true }];
  const notes = narrow.matches ? [] : $$('[data-side]', panel);
  if (!notes.length) return [{ shape: 'stream', alpha: narrow.matches ? 0 : 0.4 }];
  return notes.map(note => ({ shape: note.dataset.side, box: $('.mini', panel), note, notes }));
}

export function startJourney(hours, deck) {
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

  const place = stop => {
    if (!stop.box) return { x: innerWidth / 2, y: innerHeight * 0.62, scale: innerWidth / 3.4, size: 4, yaw: 0, alpha: stop.alpha, outside: 1 };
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
    return list[Math.min(list.length - 1, Math.floor(deck.depth * list.length))];
  };

  function draw(now) {
    const next = wanted(), { slide } = deck;
    shown ??= next;
    const sliding = slide && flight?.slide !== slide;
    if (calm.matches) { shown = next; flight = null; }
    else if (next !== shown && (sliding || !flight)) {
      // A slide carries the old stop along, so only a cut needs its frozen place.
      const rides = slide || next.notes?.includes(shown.note);
      flight = { from: shown, place: rides ? null : last.place, slide, start: slide?.start ?? now, time: slide ? SLIDE : REGROUP };
      shown = next;
    }

    const there = place(shown), progress = flight ? clamp((now - flight.start) / flight.time, 0, 1) : 1;
    if (progress === 1) flight = null;
    const from = flight?.from ?? shown;
    field.draw(from.shape, shown.shape, progress, flight ? flight.place ?? place(from) : there, there);
    last = { shape: shown.shape, place: there };

    for (const stage of stages) stage.classList.toggle('formed', !flight && stage === shown.box);
    if (shown.note) for (const note of shown.notes) note.hidden = note !== shown.note;
    return !flight;
  }

  /** The hour drawn closest to the mouse, or -1. */
  const pick = ({ x, y }) => {
    const { shape, place: p } = last, data = shapes[shape], cos = Math.cos(p.yaw), sin = Math.sin(p.yaw);
    let best = 144, found = -1;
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
    const hour = whole && mouse?.open && last.place.alpha === 1 ? pick(mouse) : -1;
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
  calm.addEventListener('change', settle);
  new ResizeObserver(settle).observe($('main'));
  settle();
}
