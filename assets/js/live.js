import { $, allowMotion, calm, heat, percent } from './util.js';

const GRAVITY = 9.80665;
// shortcut: the study summed up 20 s at a time; 5 s answers sooner but reads slow swings a little low. Lengthen it if accuracy matters more than response.
const WINDOW = 5000;
const WARMUP = 1000;
const REFRESH = 250;

/** How much a phone shakes: the standard deviation of its acceleration, in g, as the study measured it. */
export function motionLevel(samples) {
  const mean = samples.reduce((sum, { force }) => sum + force, 0) / samples.length;
  return Math.sqrt(samples.reduce((sum, { force }) => sum + (force - mean) ** 2, 0) / samples.length);
}

/** The share of study minutes spent sitting at this level of motion, between the measured points. */
export function sittingShare(value, { level, sitting }) {
  const next = level.findIndex(point => point > value);
  if (next === 0) return sitting[0];
  if (next < 0) return sitting.at(-1);
  const along = Math.log(value / level[next - 1]) / Math.log(level[next] / level[next - 1]);
  return sitting[next - 1] + (sitting[next] - sitting[next - 1]) * along;
}

/** Fills the panel, and returns a function that turns the sensor on while the panel is showing. */
export function mountLive(section, curve) {
  const play = $('.play', section);
  let samples = [], started = false, showing = false, listening = false, written = 0, place = null, silence = 0;

  play.innerHTML = `<div><button class="label btn" type="button">Use phone motion</button></div>
    <p class="cap says" role="status">Your readings stay on this phone.</p>
    <div class="reading" hidden><p class="share"></p><p class="cap">estimated chance you are sitting</p>
    <div class="track" aria-hidden="true"><div class="slider"><div class="mark"><svg width="26" height="24" viewBox="0 0 12 11"><path d="M6 1L11 10H1Z" fill="var(--ground)" stroke="currentColor" stroke-width="1.8"/></svg></div></div></div>
    <p class="cap ends" aria-hidden="true"><span>Moving</span><span>Sitting</span></p></div>`;
  const button = $('button', play), says = $('.says', play), reading = $('.reading', play), slider = $('.slider', play), mark = $('.mark', play);

  const show = now => {
    const share = sittingShare(motionLevel(samples), curve), fresh = now - written >= REFRESH;
    place = place === null || calm.matches ? share : place + (share - place) * 0.12;
    if (fresh) {
      written = now;
      $('.share', play).textContent = percent(share);
      mark.style.color = heat(share);
    }
    if (fresh || !calm.matches) slider.style.transform = `translateX(${100 * place}%)`;
  };

  const read = ({ accelerationIncludingGravity: a }) => {
    if (a?.x == null) return;
    const now = performance.now();
    samples.push({ now, force: Math.hypot(a.x, a.y, a.z) / GRAVITY });
    while (samples[0].now < now - WINDOW) samples.shift();
    if (now - samples[0].now < WARMUP) return;
    if (reading.hidden) {
      reading.hidden = false;
      says.textContent = 'Hold still, then walk or shake your phone. Standing still looks the same as sitting still.';
    }
    show(now);
  };

  const listen = () => {
    const wanted = started && showing;
    if (wanted === listening) return;
    listening = wanted;
    samples = [];
    clearTimeout(silence);
    if (!wanted) return removeEventListener('devicemotion', read);
    addEventListener('devicemotion', read);
    silence = setTimeout(() => {
      if (!samples.length) says.textContent = 'No motion readings are coming from this device. Try another phone or browser.';
    }, WARMUP);
  };

  button.addEventListener('click', async () => {
    if (!await allowMotion()) {
      says.textContent = 'Motion access is off for this page. Close the tab, open the page again, and choose Allow.';
      return;
    }
    button.parentElement.remove();
    says.textContent = 'Reading motion.';
    started = true;
    listen();
  });

  section.hidden = false;
  return visible => { showing = visible; listen(); };
}
