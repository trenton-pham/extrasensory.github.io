import { $, clamp, onDrag, percent } from './util.js';

/** The missing-label heatmap, with both assumed rates under the visitor's control. */
export function mountExplorer(figure, chart) {
  const { z, marker } = chart;
  // The gap is linear in both rates, so three corners define the whole surface.
  const origin = z[0][0], perWork = z[0][10] - origin, perEvening = z[10][0] - origin;
  const gapAt = (work, evening) => origin + perWork * work + perEvening * evening;
  let [work, evening] = marker;

  figure.innerHTML = `<figcaption>${chart.title}</figcaption>
    <div class="explorer"><svg role="img" aria-label="Grid of the work minus evening sitting gap for each pair of assumed rates"></svg>
    <div><div aria-live="polite" aria-atomic="true"><p class="gap"></p><p class="cap says"></p></div>
    <label class="cap">${chart.x}: <b></b><input type="range" min="0" max="100"></label>
    <label class="cap">${chart.y}: <b></b><input type="range" min="0" max="100"></label>
    <button class="link" type="button">Reset to labeled rates</button></div></div>`;
  const svg = $('svg', figure), [workInput, eveningInput] = figure.querySelectorAll('input'), [workText, eveningText] = figure.querySelectorAll('b');
  let cell = 0;
  const left = 28, x = rate => left + (rate * 10 + 0.5) * cell, y = rate => (10.5 - rate * 10) * cell;

  const show = () => {
    const gap = Math.round(gapAt(work, evening) * 10) / 10;
    $('.gap', figure).textContent = `${Math.abs(gap).toFixed(1)} points`;
    $('.says', figure).textContent = gap === 0 ? 'No gap between work and evening' : `More sitting ${gap > 0 ? 'during work hours than in the evening' : 'in the evening than during work hours'}`;
    workInput.value = 100 * work;
    eveningInput.value = 100 * evening;
    workText.textContent = percent(work);
    eveningText.textContent = percent(evening);
    const handle = $('.handle', svg);
    handle.setAttribute('cx', x(work));
    handle.setAttribute('cy', y(evening));
  };
  const render = () => {
    const width = svg.clientWidth;
    cell = (width - left) / 11;
    svg.setAttribute('viewBox', `0 0 ${width} ${cell * 11 + 30}`);
    let body = '';
    z.forEach((row, i) => row.forEach((value, j) => {
      body += `<rect x="${left + j * cell + 1}" y="${(10 - i) * cell + 1}" width="${cell - 2}" height="${cell - 2}" rx="3" fill="${value >= 0 ? 'var(--sitting)' : 'var(--none)'}" fill-opacity="${(0.07 + 0.5 * Math.min(1, Math.abs(value) / 30)).toFixed(2)}"/>`;
    }));
    const zero = rate => -(origin + perWork * rate) / perEvening, edge = (1.05 * -perEvening - origin) / perWork;
    body += `<path d="M${x(-0.05)} ${y(zero(-0.05))}L${x(edge)} ${y(1.05)}" stroke="currentColor" stroke-width="2"/>`;
    for (const [w, e] of [[0, 0], [1, 0], [0, 1], [1, 1]]) body += `<text class="bright" x="${x(w)}" y="${y(e) + 5}" text-anchor="middle">${gapAt(w, e).toFixed(0)}</text>`;
    body += `<text class="bright" x="${x(0.12)}" y="${y(0.8) + 5}">Evening higher</text><text class="bright" x="${x(0.55)}" y="${y(0.2) + 5}">Work higher</text>`;
    body += `<text x="${x(0.5)}" y="${cell * 11 + 24}" text-anchor="middle">Work minutes</text><text transform="translate(14 ${y(0.5)}) rotate(-90)" text-anchor="middle">Evening minutes</text>`;
    const [mx, my] = [x(marker[0]), y(marker[1])];
    body += `<path d="M${mx - 5} ${my - 5}l10 10m0 -10l-10 10" stroke="currentColor" stroke-width="2"/><circle class="handle" r="13" fill="none" stroke="currentColor" stroke-width="2.5"/>`;
    svg.innerHTML = body;
    show();
  };

  workInput.addEventListener('input', () => { work = workInput.value / 100; show(); });
  eveningInput.addEventListener('input', () => { evening = eveningInput.value / 100; show(); });
  $('button', figure).addEventListener('click', () => { [work, evening] = marker; show(); });
  onDrag(svg, event => {
    const box = svg.getBoundingClientRect();
    work = clamp(((event.clientX - box.left - left) / cell - 0.5) / 10, 0, 1);
    evening = clamp((10.5 - (event.clientY - box.top) / cell) / 10, 0, 1);
    show();
  });
  let width = 0;
  new ResizeObserver(() => { if (figure.clientWidth !== width) { width = figure.clientWidth; render(); } }).observe(figure);
  render();
}
