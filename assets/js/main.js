import { mountChart } from './charts.js';
import { mountDial } from './dial.js';
import { mountExplorer } from './explorer.js';
import { mountGame } from './game.js';
import { fitStage, startJourney } from './journey.js';
import { $, $$ } from './util.js';

const load = name => fetch(new URL(`../data/${name}.json`, import.meta.url)).then(response => {
  if (!response.ok) throw new Error(`${name}.json returned ${response.status}`);
  return response.json();
});

function wrapTables() {
  for (const table of $$('.prose table')) {
    const wrapper = document.createElement('div');
    wrapper.className = 'scroller';
    table.replaceWith(wrapper);
    wrapper.append(table);
    wrapper.tabIndex = 0;
    if (table.rows[0].cells.length <= 4) continue;
    const cells = [...table.rows].map(row => [...row.cells].map(cell => cell.innerHTML));
    const row = (i, tag) => `<tr>${cells.map((line, k) => `<${k ? tag : 'th'}>${line[i]}</${k ? tag : 'th'}>`).join('')}</tr>`;
    wrapper.classList.add('flips');
    wrapper.insertAdjacentHTML('afterbegin', `<table class="flipped">${cells.length > 2 ? `<thead>${row(0, 'th')}</thead>` : row(0, 'td')}${cells[0].slice(1).map((_, i) => row(i + 1, 'td')).join('')}</table>`);
  }
}

function wireNavigation() {
  const menu = $('nav details'), sections = $$('[data-nav]'), links = $$('nav .links a, nav details a');
  menu.addEventListener('click', event => { if (event.target.closest('a')) menu.open = false; });
  menu.addEventListener('keydown', event => { if (event.key === 'Escape') { menu.open = false; $('summary', menu).focus(); } });
  const follow = () => {
    const current = sections.filter(section => section.getBoundingClientRect().top < innerHeight * 0.45).at(-1) ?? sections[0];
    for (const link of links) {
      if (link.hash === `#${current.id}`) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  };
  addEventListener('scroll', follow, { passive: true });
  follow();
}

function drawPredictionGuides(stage) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  stage.prepend(svg);
  stage.addEventListener('fit', ({ detail: { scale, ox, oy } }) => {
    const x = v => stage.clientWidth / 2 + (ox + v) * scale, y = v => stage.clientHeight / 2 - (oy + v) * scale;
    const median = (side, share) => `<path d="M${x(side - 0.06)} ${y(1.7 * share - 0.85)}H${x(side + 0.06)}" stroke="#fff" stroke-width="3"/>`;
    svg.innerHTML = `<path d="M${x(-0.85)} ${y(-0.85)}L${x(0.85)} ${y(0.85)}" stroke="#fff" stroke-opacity=".6" stroke-width="1.5" stroke-dasharray="6 7"/>${median(-0.85, 0.169)}${median(0.85, 0.733)}`;
  });
}

/** Charts change the page height, so the browser's own first jump lands in the wrong place. */
function keepPlace() {
  const [visit] = performance.getEntriesByType('navigation'), saved = sessionStorage.getItem('scroll');
  addEventListener('pagehide', () => sessionStorage.setItem('scroll', scrollY));
  return () => {
    if (visit?.type !== 'navigate' && saved !== null) scrollTo(0, +saved);
    else if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  };
}

function goStill(reason) {
  console.warn('The particle field is off:', reason);
  document.documentElement.classList.add('no-gl');
  const fit = () => { for (const scene of $$('[data-scene]')) fitStage($('.stage', scene), scene.dataset.scene); };
  addEventListener('resize', fit);
  fit();
}

const returnToPlace = keepPlace();
wrapTables();
wireNavigation();
const [hours, charts, rounds] = (await Promise.allSettled(['hours', 'charts', 'game'].map(load))).map(result => result.value);
if (charts) {
  for (const figure of $$('.chart')) {
    const chart = charts[figure.dataset.chart];
    if (chart.kind === 'heatmap') mountExplorer(figure, chart);
    else if (chart.kind !== 'scatter' || hours) mountChart(figure, chart, hours);
  }
  mountDial($('[data-scene="ring"] .stage'), charts['activity-by-hour']);
}
drawPredictionGuides($('[data-scene="scatter"] .stage'));
if (rounds) mountGame($('#game'), rounds);
try {
  if (!hours) throw new Error('hours.json did not load');
  startJourney(hours);
} catch (error) {
  goStill(error.message);
}
await document.fonts.ready;
returnToPlace();
