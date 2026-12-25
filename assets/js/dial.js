import { $, clock, onDrag, percent } from './util.js';

/** Turns the 24-hour ring into a dial that reads out the activity chart. */
export function mountDial(stage, activity) {
  const values = Object.fromEntries(activity.series.map(s => [s.name, s.values]));
  stage.classList.add('dial');
  stage.insertAdjacentHTML('beforeend', `
    <input class="sr" type="range" min="0" max="23" value="14" aria-label="Hour of day">
    <svg aria-hidden="true"><g stroke="currentColor" stroke-opacity=".55"></g><line stroke="currentColor" stroke-width="1.5"/><circle r="12" fill="currentColor"/></svg>
    <div class="pt dial-read cap" style="--x:0;--y:0"></div>`);
  const input = $('input', stage), line = $('line', stage), knob = $('circle', stage), ticks = $('g', stage), read = $('.dial-read', stage);
  let scale = 0;

  const at = (turn, radius) => [stage.clientWidth / 2 + Math.sin(turn * Math.PI * 2) * radius * scale, stage.clientHeight / 2 - Math.cos(turn * Math.PI * 2) * radius * scale];
  const show = () => {
    const hour = +input.value, turn = (hour + 0.5) / 24, [x1, y1] = at(turn, 0.36), [x2, y2] = at(turn, 1.02);
    for (const [name, value] of Object.entries({ x1, y1, x2, y2 })) line.setAttribute(name, value);
    knob.setAttribute('cx', x2);
    knob.setAttribute('cy', y2);
    read.innerHTML = `<b>${clock(hour)}</b><span class="on">Sitting ${percent(values.Sitting[hour])}</span><span class="roomy"><br>Sleeping ${percent(values.Sleeping[hour])}<br>Walking ${percent(values.Walking[hour])}<span class="hint"><br>Drag to change<br>the hour</span></span>`;
    input.setAttribute('aria-valuetext', `${clock(hour)}. Sitting ${percent(values.Sitting[hour])}, sleeping ${percent(values.Sleeping[hour])}, walking ${percent(values.Walking[hour])}`);
  };
  stage.addEventListener('fit', event => {
    scale = event.detail.scale;
    ticks.innerHTML = Array.from({ length: 24 }, (_, i) => `<path d="M${at(i / 24, 0.965)}L${at(i / 24, i % 6 ? 0.985 : 1.02)}"/>`).join('');
    show();
  });
  input.addEventListener('input', show);
  onDrag(stage, event => {
    const box = stage.getBoundingClientRect();
    const angle = Math.atan2(event.clientX - box.left - box.width / 2, box.top + box.height / 2 - event.clientY);
    input.value = Math.floor((angle / (Math.PI * 2) + 1) % 1 * 24);
    show();
  });
}
