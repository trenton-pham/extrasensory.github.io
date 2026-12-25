import { $, clock, heat } from './util.js';

const LENGTH = 5;
const more = (device, rank) => rank >= 50 ? `More ${device} motion than ${rank}% of hours` : `Less ${device} motion than ${100 - rank}% of hours`;
const MARKS = {
  You: () => '<svg width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="currentColor"/></svg>',
  Model: () => '<svg width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="var(--ground)" stroke="currentColor" stroke-width="2.5"/></svg>',
  Actual: value => `<svg width="26" height="24" viewBox="0 0 12 11" aria-hidden="true"><path d="M6 1L11 10H1Z" fill="var(--ground)" stroke="${heat(value / 100)}" stroke-width="1.8"/></svg>`,
};

/** Which way a label leans so it stays on the track and clear of its neighbor. */
const lean = (value, neighbor) => {
  if (value < 9) return 'start';
  if (value > 91) return 'finish';
  if (neighbor === undefined || Math.abs(value - neighbor) > 24) return '';
  return value < neighbor ? 'finish' : 'start';
};
const mark = (name, value, neighbor) => `<div class="mark ${name === 'Actual' ? 'up' : ''} ${lean(value, neighbor)}" style="left:${value}%">${MARKS[name](value)}<span>${name} ${value}%</span></div>`;

export function mountGame(section, rounds) {
  const play = $('.play', section);
  let played = 0, yours = 0, models = 0;

  const ask = () => {
    const round = rounds[played % rounds.length];
    play.innerHTML = `<p class="label">Hour ${played % LENGTH + 1} of ${LENGTH}</p>
      <p class="clues">${clock(round.hour)} on a ${round.weekday ? 'weekday' : 'weekend'}<br>${more('wrist', round.wrist)}<br>${more('phone', round.phone)}</p>
      <label class="cap">Your guess: <b>50%</b><input type="range" min="0" max="100" value="50"></label>
      <div><button class="label btn" type="button">Lock in guess</button></div>`;
    const input = $('input', play);
    input.addEventListener('input', () => { $('b', play).textContent = `${input.value}%`; });
    $('button', play).addEventListener('click', () => reveal(round, +input.value));
  };

  const reveal = (round, guess) => {
    const actual = Math.round(round.sitting), predicted = Math.round(round.predicted);
    const you = Math.abs(guess - actual), model = Math.abs(predicted - actual);
    yours += you;
    models += model;
    played += 1;
    const done = played % LENGTH === 0;
    play.innerHTML = `<p class="label">Hour ${(played - 1) % LENGTH + 1} of ${LENGTH}</p>
      <p class="clues" role="status">You missed by ${you} points. The model missed by ${model}.</p>
      <div class="track">${mark('Model', predicted, guess)}${mark('You', guess, predicted === guess ? guess + 1 : predicted)}${mark('Actual', actual)}</div>
      ${done ? `<p class="clues">After five hours, you missed by ${Math.round(yours / LENGTH)} points on average and the model by ${Math.round(models / LENGTH)}.</p>` : ''}
      <div><button class="label btn" type="button">${done ? 'Play again' : 'Next hour'}</button></div>`;
    const next = $('button', play);
    next.focus({ preventScroll: true });
    next.addEventListener('click', () => {
      if (done) yours = models = 0;
      ask();
      $('input', play).focus({ preventScroll: true });
    });
  };

  section.hidden = false;
  ask();
}
