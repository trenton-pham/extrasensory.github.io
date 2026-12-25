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
const FLIGHT = 900;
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

/**
 * Lists every shape the page passes through, in order. Each stop takes over
 * from the previous one while its mark scrolls from `enter` to `settle`,
 * both measured down from the top of the window.
 */
function listStops(nav) {
  const view = innerHeight, stops = [];
  for (const element of $$('[data-scene], .report, [data-drift]')) {
    if (element.hidden) continue;
    const box = element.getBoundingClientRect(), mark = box.top + scrollY;
    if (element.dataset.scene) {
      stops.push({ shape: element.dataset.scene, box: $('.stage', element), stage: true, mark, enter: view * (narrow.matches ? 0.88 : 0.6), settle: narrow.matches ? view * 0.3 : nav + 12 });
    } else if (narrow.matches || !element.matches('.report')) {
      stops.push({ shape: 'stream', alpha: narrow.matches ? 0 : 0.4, mark, enter: view * 0.5, settle: view * 0.12 });
    } else {
      const notes = $$('[data-side]', element);
      notes.forEach((note, i) => stops.push({
        shape: note.dataset.side, box: $('.mini', element), note, notes,
        mark: mark + box.height * i / notes.length, enter: view * (i ? 0.62 : 0.88), settle: view * (i ? 0.3 : 0.2),
      }));
    }
  }
  return stops;
}

export function startJourney(hours) {
  const canvas = $('#field'), tip = $('#tip'), nav = $('nav');
  const shapes = buildShapes(hours);
  const field = new Field(canvas, shapes, colors(hours));
  let stops = [], last = null, flight = null, sway = 0, mouse = null, looked = null, queued = false;

  const settle = () => {
    for (const scene of $$('[data-scene]')) fitStage($('.stage', scene), scene.dataset.scene);
    stops = listStops(nav.offsetHeight);
    field.resize(canvas.clientWidth, canvas.clientHeight, Math.min(devicePixelRatio, 2));
    last = flight = null;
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

  const locate = () => {
    let to = 0, progress = 1;
    stops.forEach((stop, i) => {
      const passed = (stop.enter - (stop.mark - scrollY)) / (stop.enter - stop.settle);
      if (i && passed > 0) { to = i; progress = Math.min(1, passed); }
    });
    if (calm.matches) progress = Math.round(progress);
    return { from: Math.max(0, to - 1), to, progress };
  };

  function draw(now) {
    const at = locate(), nearest = at.progress < 0.5 ? at.from : at.to;
    if (last && Math.abs(at.to - last.at.to) > 1 && !calm.matches) flight = { from: last.shape, place: last.place, start: now };
    const passed = flight && (now - flight.start) / FLIGHT;
    if (passed >= 1) flight = null;

    const target = stops[nearest], there = place(target);
    if (flight) field.draw(flight.from, target.shape, passed, flight.place, there);
    else field.draw(stops[at.from].shape, stops[at.to].shape, at.progress, place(stops[at.from]), place(stops[at.to]));
    last = { at, shape: target.shape, place: there };

    const whole = !flight && (at.progress > 0.94 || at.progress < 0.04);
    for (const [i, stop] of stops.entries()) if (stop.stage) stop.box.classList.toggle('formed', whole && i === nearest);
    if (target.note) for (const note of target.notes) note.hidden = note !== target.note;
    return whole;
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
    if (!stops.length || lost) return;
    field.motion = calm.matches ? 0 : 1;
    field.time = now / 1000;
    const wanted = mouse && !calm.matches ? (mouse.x / innerWidth - 0.5) * 0.5 : 0;
    sway += (wanted - sway) * 0.06;
    describe(draw(now));
    if (!calm.matches) request();
  }

  let lost = false;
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
  }, { passive: true });
  addEventListener('resize', settle);
  calm.addEventListener('change', settle);
  new ResizeObserver(settle).observe($('main'));
}
