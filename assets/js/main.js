import { mountChart } from './charts.js';
import { startDeck } from './deck.js';
import { mountDial } from './dial.js';
import { mountExplorer } from './explorer.js';
import { mountGame } from './game.js';
import { fitStage, startJourney } from './journey.js';
import { mountLive } from './live.js';
import { mountTrace } from './trace.js';
import { $, $$, calm } from './util.js';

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

function wireNavigation(deck) {
  const menu = $('nav details'), links = $$('nav .links a, nav details a');
  menu.addEventListener('click', event => { if (event.target.closest('a')) menu.open = false; });
  menu.addEventListener('keydown', event => { if (event.key === 'Escape') { menu.open = false; $('summary', menu).focus(); } });
  deck.onChange(() => {
    const passed = deck.panels.slice(0, deck.index + 1).map(panel => panel.closest('[data-nav]')?.id).filter(Boolean);
    const current = `#${passed.at(-1) ?? $('[data-nav]').id}`;
    for (const link of links) {
      if (link.hash === current) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  });
}

function drawPredictionGuides(stage) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  stage.prepend(svg);
  stage.addEventListener('fit', ({ detail: { scale, ox, oy } }) => {
    const x = v => stage.clientWidth / 2 + (ox + v) * scale, y = v => stage.clientHeight / 2 - (oy + v) * scale;
    const median = (side, share) => `<path d="M${x(side - 0.06)} ${y(1.7 * share - 0.85)}H${x(side + 0.06)}" stroke="currentColor" stroke-width="3"/>`;
    svg.innerHTML = `<path d="M${x(-0.85)} ${y(-0.85)}L${x(0.85)} ${y(0.85)}" stroke="currentColor" stroke-opacity=".6" stroke-width="1.5" stroke-dasharray="6 7"/>${median(-0.85, 0.169)}${median(0.85, 0.733)}`;
  });
}

/** Opens the linked panel, or after a reload the one the visitor was reading. */
function openPlace(deck, moved) {
  const [visit] = performance.getEntriesByType('navigation'), saved = JSON.parse(sessionStorage.getItem('place'));
  // A visitor who started reading before the page was ready stays where they are.
  if (!moved && visit?.type !== 'navigate' && saved && deck.panels[saved.index]) {
    deck.cut(saved.index, saved.depth);
    if (calm.matches) scrollTo(0, saved.page);
  } else if (!moved && location.hash) {
    deck.cut(Math.max(0, deck.panelOf(location.hash)));
  }
  addEventListener('pagehide', () => sessionStorage.setItem('place', JSON.stringify({ index: deck.index, depth: deck.panel.scrollTop, page: scrollY })));
}

function goStill(reason) {
  console.warn('The particle field is off:', reason);
  document.documentElement.classList.add('no-gl');
  const fit = () => { for (const scene of $$('[data-scene]')) fitStage($('.stage', scene), scene.dataset.scene); };
  addEventListener('resize', fit);
  fit();
}

wrapTables();
let moved = false;
for (const input of ['wheel', 'touchmove', 'keydown']) addEventListener(input, () => { moved = true; }, { once: true, passive: true });
const [hours, charts, rounds, motion] = (await Promise.allSettled(['hours', 'charts', 'game', 'motion'].map(load))).map(result => result.value);
if (charts) {
  for (const figure of $$('.chart')) {
    const chart = charts[figure.dataset.chart];
    if (chart.kind === 'heatmap') mountExplorer(figure, chart);
    else if (chart.kind !== 'scatter' || hours) mountChart(figure, chart, hours);
  }
  mountDial($('[data-scene="ring"] .stage'), charts['activity-by-hour']);
}
drawPredictionGuides($('[data-scene="scatter"] .stage'));
if (rounds) {
  mountGame($('#game'), rounds);
  const link = $('#final-model .next');
  link.hash = '#game';
  link.firstChild.data = $('#game h2').textContent;
}
const live = motion && window.DeviceMotionEvent && !matchMedia('(hover: hover) and (pointer: fine)').matches && mountLive($('#live'), motion);
await document.fonts.ready;
const deck = startDeck();
if (live) deck.onChange(() => live(deck.panel.id === 'live'));
wireNavigation(deck);
openPlace(deck, moved);
try {
  if (!hours) throw new Error('hours.json did not load');
  startJourney(hours, deck);
  mountTrace($('.hero .stage'), deck);
} catch (error) {
  goStill(error.message);
}
