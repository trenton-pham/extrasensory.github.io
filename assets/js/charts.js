import { $, clamp, clock, heat, percent } from './util.js';

const QUIET = 'var(--ash)';
const points = value => `${+value.toFixed(1)}`;
const inPoints = value => points(100 * value);
const place = value => `${+value.toFixed(3)}`;
const many = (count, noun) => `${count.toLocaleString('en-US')} ${noun}${count === 1 ? '' : 's'}`;

// How each saved chart formats its axis, colors its marks, and reads a value aloud.
const SPECS = {
  'sitting-share-histogram': {
    x: percent, ticks: [0, 0.25, 0.5, 0.75, 1], fill: heat,
    say: (count, middle) => `${many(count, 'hour')} with a sitting share near ${percent(middle)}`,
  },
  'activity-by-hour': { fills: { Sitting: 'var(--sitting)', Sleeping: 'var(--bone)', Walking: 'var(--ash)' } },
  'raw-missingness-by-hour': { fills: { Labeled: 'var(--bone)', 'Recorded, no sitting label': 'var(--unknown)', 'Not recorded': 'var(--faint)' } },
  'watch-missingness-day': { fills: { 'Watch missing': 'var(--bone)', 'Watch present': 'var(--line)' } },
  'watch-missingness-time': { small: true },
  'watch-missingness-windows': { small: true },
  'watch-missingness-charging': { x: place, ticks: [0, 0.01, 0.02, 0.03, 0.04, 0.05], observed: place },
  'hypothesis-null': { x: v => `${inPoints(v)} pts`, ticks: [-0.1, -0.05, 0, 0.05, 0.1], observed: v => `${(100 * v).toFixed(1)} points` },
  'fairness-null': { x: points, ticks: [4, 5, 6, 7, 8, 9, 10], observed: v => `${points(v)} points` },
};

const text = (x, y, content, extra = '') => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" ${extra}>${content}</text>`;
const niceStep = top => {
  const unit = 10 ** Math.floor(Math.log10(top / 3));
  return [1, 2, 2.5, 5, 10].map(k => k * unit).find(step => top / step <= 4);
};

function axes({ width, height, top, format, x }) {
  const left = 52, base = height - 58, right = width - 8;
  const step = niceStep(top), sy = value => base - (base - 16) * value / top;
  let marks = '';
  for (let v = 0; v <= top * 1.001; v += step) marks += text(0, sy(v) + 5, format(v));
  marks += text(width < 560 ? width / 2 : (left + right) / 2, height - 6, x, 'text-anchor="middle"');
  return { left, right, base, sy, marks };
}

function histogram(chart, spec, width, height) {
  const { counts, start, step } = chart, top = Math.max(...counts) * 1.08;
  const { left, right, base, sy, marks } = axes({ width, height, top, format: v => v.toLocaleString('en-US'), ...chart });
  const end = start + step * counts.length, low = Math.min(start, chart.observed ?? start), high = Math.max(end, chart.observed ?? end);
  const sx = value => left + (right - left) * (value - low) / (high - low);
  let body = marks;
  counts.forEach((count, i) => {
    const from = sx(start + i * step), to = sx(start + (i + 1) * step);
    body += `<rect class="bar" style="--i:${i}" x="${from + 1}" width="${Math.max(1, to - from - 2)}" y="${sy(count)}" height="${base - sy(count)}" fill="${spec.fill?.(clamp(start + (i + 0.5) * step, 0, 1)) ?? QUIET}"/>`;
  });
  for (const tick of spec.ticks) if (tick >= low - step && tick <= high + step) body += text(clamp(sx(tick), left, right), base + 24, spec.x(tick), `text-anchor="${sx(tick) > right - 12 ? 'end' : 'middle'}"`);
  if (chart.observed !== undefined) {
    const x = sx(chart.observed), flip = x > width * 0.6;
    body += `<g class="late"><path d="M${x} ${base}V8" stroke="currentColor" stroke-width="2"/>${text(x + (flip ? -8 : 8), 20, `Observed ${spec.observed(chart.observed)}`, `class="bright" text-anchor="${flip ? 'end' : 'start'}"`)}</g>`;
  }
  const say = spec.say ?? ((count, middle, i) => `${many(count, 'shuffle')} between ${spec.x(start + i * step)} and ${spec.x(start + (i + 1) * step)}`);
  return {
    body, base, count: counts.length,
    at: x => Math.floor((low + (x - left) / (right - left) * (high - low) - start) / step),
    center: i => sx(start + (i + 0.5) * step),
    say: i => say(counts[i], clamp(start + (i + 0.5) * step, 0, 1), i),
  };
}

const labelOf = label => typeof label === 'number' ? clock(label) : label;

function bars(chart, spec, width, height) {
  const { labels, series } = chart;
  const top = chart.stacked && series.length > 1 ? 1 : Math.max(...series.flatMap(s => s.values)) * 1.1;
  const { left, right, base, sy, marks } = axes({ width, height, top, format: percent, ...chart });
  const slot = (right - left) / labels.length, gap = slot * (labels.length === 2 ? 0.26 : 0.16), rank = labels.length > 12 ? 6 : 1;
  let body = marks;
  labels.forEach((label, i) => {
    let floor = base;
    series.forEach((s, k) => {
      const tall = base - sy(s.values[i]), side = chart.stacked ? 0 : k, wide = (slot - 2 * gap) / (chart.stacked ? 1 : series.length);
      if (chart.stacked) floor -= tall;
      body += `<rect class="bar" style="--i:${i}" x="${left + i * slot + gap + side * wide}" width="${Math.max(1, wide - (chart.stacked ? 0 : 2))}" y="${chart.stacked ? floor : base - tall}" height="${tall}" fill="${spec.fills?.[s.name] ?? 'var(--silver)'}"/>`;
      if (labels.length === 2) body += text(left + (i + 0.5) * slot, base - tall - 8, `${(100 * s.values[i]).toFixed(1)}%`, 'class="bright late" text-anchor="middle"');
    });
    if (i % rank === 0) body += text(left + (i + 0.5) * slot, base + 24, width < 560 && labels.length === 7 ? label.slice(0, 3) : labelOf(label), 'text-anchor="middle"');
  });
  return {
    body, base, count: labels.length,
    at: x => Math.floor((x - left) / slot),
    center: i => left + (i + 0.5) * slot,
    say: i => `${labelOf(labels[i])}. ${series.map(s => `${s.name ? `${s.name} ` : ''}${(100 * s.values[i]).toFixed(1)}%`).join(', ')}`,
  };
}

function lines(chart, spec, width, height) {
  const { labels, series } = chart, axis = axes({ width, height, top: 1, format: percent, ...chart });
  const { left, base, sy, marks } = axis, right = width - 74, sx = i => left + (right - left) * i / (labels.length - 1);
  let body = marks;
  for (const i of [0, 6, 12, 18]) body += text(sx(i), base + 24, clock(i), 'text-anchor="middle"');
  const ends = series.map(s => ({ s, y: sy(s.values.at(-1)) })).sort((a, b) => a.y - b.y);
  ends.forEach((end, i) => { if (i) end.y = Math.max(end.y, ends[i - 1].y + 18); });
  for (const { s, y } of ends) {
    const path = s.values.map((v, i) => `${i ? 'L' : 'M'}${sx(i).toFixed(1)} ${sy(v).toFixed(1)}`).join('');
    body += `<path class="stroke" pathLength="1" d="${path}" fill="none" stroke="${spec.fills[s.name]}" stroke-width="${s.name === 'Sitting' ? 3.5 : 2}" stroke-linejoin="round"/>`;
    body += text(right + 10, y + 5, s.name, 'class="bright late"');
  }
  return {
    body, base, count: labels.length,
    at: x => Math.round((x - left) / (right - left) * (labels.length - 1)),
    center: sx,
    say: i => `${clock(labels[i])}. ${['Sitting', 'Sleeping', 'Walking'].map(name => `${name} ${percent(series.find(s => s.name === name).values[i])}`).join(', ')}`,
  };
}

function scatter(chart, hours, width) {
  const side = Math.min(width, 620), left = 52, base = side - 58, right = side - 10;
  const sx = v => left + (right - left) * v / 100, sy = v => base - (base - 12) * v / 100;
  const tests = hours.split.flatMap((split, i) => split === 2 ? [{ actual: hours.sitting[i], predicted: hours.predicted[i] }] : [])
    .sort((a, b) => a.actual - b.actual || a.predicted - b.predicted);
  let body = `<path class="late" d="M${sx(0)} ${sy(0)}L${sx(100)} ${sy(100)}" stroke="currentColor" stroke-opacity=".6" stroke-width="1.5" stroke-dasharray="6 7"/>`;
  for (const v of [0, 50, 100]) body += text(0, sy(v) + 5, `${v}%`) + text(sx(v), base + 24, `${v}%`, `text-anchor="${v === 100 ? 'end' : 'middle'}"`);
  body += text((left + right) / 2, side - 6, chart.x, 'text-anchor="middle"');
  body += `<g class="late" fill="none" stroke-width="1.2">${tests.map(t => `<path d="M${sx(t.actual).toFixed(1)} ${(sy(t.predicted) - 4).toFixed(1)}l3.6 6.4h-7.2z" stroke="${heat(t.actual / 100)}"/>`).join('')}</g>`;
  return {
    body, base, size: [side, side], count: tests.length,
    at: (x, y) => tests.reduce((best, t, i) => {
      const distance = Math.hypot(sx(t.actual) - x, sy(t.predicted) - y);
      return distance < best[0] ? [distance, i] : best;
    }, [Infinity, 0])[1],
    center: i => sx(tests[i].actual),
    ring: i => sy(tests[i].predicted),
    say: i => `Actual ${Math.round(tests[i].actual)}%, predicted ${Math.round(tests[i].predicted)}%`,
  };
}

const seen = new IntersectionObserver(entries => {
  for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('seen'); seen.unobserve(entry.target); }
}, { threshold: 0.3 });

export function mountChart(figure, chart, hours) {
  const spec = SPECS[figure.dataset.chart] ?? {};
  const rest = chart.kind === 'scatter' ? `${chart.y} by ${chart.x.toLowerCase()}. The dashed line is a perfect prediction.` : chart.y === 'count' ? 'Count' : chart.y;
  const legend = spec.fills && chart.kind === 'bar'
    ? `<ul class="key cap">${chart.series.map(s => `<li style="--swatch:${spec.fills[s.name]}">${s.name}</li>`).join('')}</ul>` : '';
  figure.innerHTML = `<figcaption>${chart.title}</figcaption><p class="cap read">${rest}</p>${legend}<svg tabindex="0" role="img"></svg>`;
  const svg = $('svg', figure), read = $('.read', figure);
  let view, chosen = null;

  const show = index => {
    chosen = index === null ? null : clamp(index, 0, view.count - 1);
    $('.cursor', svg).innerHTML = chosen === null ? '' : view.ring
      ? `<circle cx="${view.center(chosen)}" cy="${view.ring(chosen)}" r="9" fill="none" stroke-width="2"/>`
      : `<path d="M${view.center(chosen)} ${view.base}V4"/>`;
    read.textContent = chosen === null ? rest : view.say(chosen);
    svg.setAttribute('aria-label', `${chart.title}. ${read.textContent}`);
  };
  const render = () => {
    const width = Math.min(figure.clientWidth, spec.small ? 460 : 860), height = width < 560 ? 290 : 400;
    view = chart.kind === 'histogram' ? histogram(chart, spec, width, height)
      : chart.kind === 'line' ? lines(chart, spec, width, height)
      : chart.kind === 'scatter' ? scatter(chart, hours, width)
      : bars(chart, spec, width, height);
    const [w, h] = view.size ?? [width, height];
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.style.maxWidth = `${w}px`;
    svg.innerHTML = `${view.body}<g class="cursor"></g>`;
    show(chosen);
  };

  const follow = event => {
    const box = svg.getBoundingClientRect();
    show(view.at(event.clientX - box.left, event.clientY - box.top));
  };
  svg.addEventListener('pointermove', follow);
  svg.addEventListener('pointerdown', follow);
  svg.addEventListener('pointerleave', event => event.pointerType === 'mouse' && show(null));
  svg.addEventListener('blur', () => show(null));
  svg.addEventListener('keydown', event => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    show(chosen === null ? (step > 0 ? 0 : view.count - 1) : chosen + step);
  });

  let width = 0;
  new ResizeObserver(() => { if (figure.clientWidth !== width) { width = figure.clientWidth; render(); } }).observe(figure);
  render();
  seen.observe(figure);
}
