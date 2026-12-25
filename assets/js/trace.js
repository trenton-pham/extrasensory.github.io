import { $, calm, onCalmChange } from './util.js';

const LENGTH = 150;
const AXES = [['x', '--bone'], ['y', '--silver'], ['z', '--ash']];

/** Turns pointer positions into acceleration, in pixels per second squared. */
export function pointerSensor() {
  let last = null;
  return (time, x, y) => {
    const gap = (time - last?.time) / 1000;
    // After a pause there is no speed to compare with, so start over.
    if (!(gap > 0 && gap < 0.1)) { last = { time, x, y, vx: 0, vy: 0 }; return [0, 0]; }
    const vx = last.vx + ((x - last.x) / gap - last.vx) * 0.5, vy = last.vy + ((y - last.y) / gap - last.vy) * 0.5;
    const pull = [(vx - last.vx) / gap, (vy - last.vy) / gap];
    last = { time, x, y, vx, vy };
    return pull;
  };
}

/** Draws the acceleration of the visitor's cursor, or of their phone, above the hero's desk. */
export function mountTrace(stage, deck) {
  const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!mouse && !window.DeviceMotionEvent) return;
  const box = document.createElement('div');
  box.className = 'trace';
  box.innerHTML = `<canvas aria-hidden="true"></canvas><p class="cap">Your ${mouse ? 'cursor' : 'phone'}'s acceleration</p>`;
  const canvas = $('canvas', box), pen = canvas.getContext('2d'), style = getComputedStyle(document.documentElement);
  const axes = AXES.slice(0, mouse ? 2 : 3).map(([name, color]) => ({ name, color: style.getPropertyValue(color), values: Array(LENGTH).fill(0) }));
  const sense = pointerSensor();
  let point = null, phone = [0, 0, 0], running = false;

  const draw = () => {
    const ratio = Math.min(devicePixelRatio, 2), width = canvas.clientWidth, height = canvas.clientHeight, row = height / axes.length;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, width, height);
    pen.font = '400 14px "Hanken Grotesk", sans-serif';
    pen.textBaseline = 'middle';
    pen.lineWidth = 1.5;
    axes.forEach(({ name, color, values }, i) => {
      const middle = row * (i + 0.5);
      pen.fillStyle = pen.strokeStyle = color;
      pen.fillText(name, 0, middle);
      pen.beginPath();
      values.forEach((value, k) => pen.lineTo(16 + (width - 17) * k / (LENGTH - 1), middle - value * (row / 2 - 1)));
      pen.stroke();
    });
  };
  const frame = now => {
    running = box.isConnected && deck.index === 0 && !calm.matches;
    if (!running) return;
    const pull = !mouse ? phone.map(v => v / 10) : point ? sense(now, ...point).map(v => v / 60000) : [0, 0];
    axes.forEach(({ values }, i) => { values.shift(); values.push(Math.tanh(pull[i])); });
    draw();
    requestAnimationFrame(frame);
  };
  const start = () => { if (!running) { running = true; requestAnimationFrame(frame); } };

  if (mouse) {
    addEventListener('pointermove', event => { if (event.pointerType === 'mouse') point = [event.clientX, event.clientY]; }, { passive: true });
    stage.append(box);
  } else {
    const listen = () => addEventListener('devicemotion', ({ acceleration: a }) => {
      if (a?.x == null) return;
      phone = [a.x, a.y, a.z];
      if (!box.isConnected) { stage.append(box); start(); }
    });
    if (DeviceMotionEvent.requestPermission) {
      const ask = document.createElement('button');
      ask.className = 'link trace';
      ask.type = 'button';
      ask.textContent = 'Use phone motion';
      ask.addEventListener('click', async () => {
        const answer = await DeviceMotionEvent.requestPermission().catch(() => 'denied');
        ask.remove();
        if (answer === 'granted') listen();
      });
      stage.append(ask);
    } else listen();
  }
  deck.onChange(start);
  onCalmChange(start);
}
