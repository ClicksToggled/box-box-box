// Helmets, dice, badges and sounds. Circuit maps and icons come from tracks.js and icons.js.
import { GROUPS, HELMETS } from './board.js';
import { TRACKS } from './tracks.js';
import { PHOSPHOR } from './icons.js';
import { lidSheet } from './lid.js';
import { TEAMS } from './teams.js';

const INK = '#101012';
document.body.insertAdjacentHTML('beforeend', lidSheet);
const tint = i => { const [, , a, d, w, p, v, u] = HELMETS[i] ?? HELMETS[0]; return `--a:${a};--d:${d};--w:${w};--p:${p};--v:${v};--u:${u}`; };
const BY_COLOR = Object.fromEntries(HELMETS.map((h, i) => [h[1], i]));
export const helmet = (color, cls = '') => `<svg class="helmet ${cls}" style="${tint(BY_COLOR[color])}" aria-hidden="true"><use href="#lid-s"/></svg>`;
export const bigHelmet = (i, cls = '') => `<svg class="lid ${cls}" viewBox="0 0 870 780" style="${tint(i)}" aria-hidden="true"><use href="#lid"/></svg>`;

// A team's emblem. The prancing horse stands on its yellow shield.
export const emblem = i => {
  const { name, mark, box, d } = TEAMS[i] ?? TEAMS[0];
  const shape = `<path d="${d}" fill="${mark}" fill-rule="evenodd"/>`;
  if (name === 'Ferrari') return `<svg class="emblem shield" viewBox="0 0 34 44" aria-hidden="true"><path d="M1 4.500Q17-1.500 33 4.500C33.500 22 32 35 17 43.500 2 35 .5 22 1 4.500Z" fill="#FFD90F"/><path d="M1 4.500Q17-1.500 33 4.500V5.700Q17-.3 1 5.700Z" fill="#0A9A49"/><path d="M1 5.700Q17-.3 33 5.700V6.900Q17 .9 1 6.900Z" fill="#fff"/><path d="M1 6.900Q17 .9 33 6.900V8.100Q17 2.100 1 8.100Z" fill="#E30613"/><g transform="translate(5 8.500) scale(1)">${shape}</g></svg>`;
  return `<svg class="emblem ${(([, , w, h]) => (w / h > 2 ? 'wide' : ''))(box.split(' '))}" viewBox="${box}" aria-hidden="true">${shape}</svg>`;
};

// The racing line round the middle of the board, with a marker at each corner.
export const kerb = `<svg class="kerb" aria-hidden="true"><defs><linearGradient id="k-line" x1="0" y1="0" x2="1" y2="1">${['#fff 0', '#fff .14', '#F0202A .24', '#fff .36', '#fff .62', '#F0202A .74', '#fff .86'].map(x => { const [c, o] = x.split(' '); return `<stop offset="${o}" stop-color="${c}"/>`; }).join('')}</linearGradient></defs><rect class="glow"/><rect class="line"/></svg>`;

// The home screen's map: a lap of the featured circuit, numbered corners as dots and a car going round.
export const lapMap = (t, moving) => {
  const d = TRACKS[t.name].d, p = [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])]), n = p.length;
  // Corners are where the line turns most, kept apart so the dots never touch.
  const bend = p.map(([x, y], i) => { const [a, b] = p[(i - 3 + n) % n], [c, e] = p[(i + 3) % n]; const v = Math.abs(Math.atan2(e - y, c - x) - Math.atan2(y - b, x - a)); return [Math.min(v, Math.PI * 2 - v), x, y]; }).sort((q, w) => w[0] - q[0]);
  const dots = [];
  for (const [, x, y] of bend) { if (dots.length < 11 && dots.every(([a, b]) => Math.hypot(a - x, b - y) > 9)) dots.push([x, y]); }
  const cx = p.reduce((m, q) => m + q[0], 0) / n, cy = p.reduce((m, q) => m + q[1], 0) / n;
  return `<svg class="lapmap" viewBox="-8 -8 136 90" role="img" aria-label="Map of ${TRACKS[t.name].circuit}">
    <defs><radialGradient id="m-glow"><stop offset="0" stop-color="#FF1522" stop-opacity=".95"/><stop offset=".35" stop-color="#D4101C" stop-opacity=".45"/><stop offset="1" stop-color="#D4101C" stop-opacity="0"/></radialGradient>
    <linearGradient id="m-line" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="120" y2="74"><stop offset=".1" stop-color="#fff"/><stop offset=".3" stop-color="#FF3540"/><stop offset=".45" stop-color="#fff"/><stop offset=".7" stop-color="#fff"/><stop offset=".82" stop-color="#FF3540"/><stop offset=".95" stop-color="#fff"/></linearGradient></defs>
    <path d="${d}" fill="none" stroke="url(#m-line)" stroke-width="1.100" stroke-linejoin="round"/>
    ${dots.map(([x, y]) => { const a = Math.atan2(y - cy, x - cx); return `<circle cx="${(x + Math.cos(a) * 4).toFixed(1)}" cy="${(y + Math.sin(a) * 4).toFixed(1)}" r="1.500" fill="#fff"/>`; }).join('')}
    <g ${moving ? '' : `transform="translate(${p[0].join(' ')})"`}><circle r="13" fill="url(#m-glow)"/><path d="M-3.400 -1.500h1v.8h1.600l1.400-.5h2.600v-.9h.7v4.200h-.7v-.9H.6l-1.400-.5h-1.600v.8h-1z" fill="#0B0C10"/>${moving ? `<animateMotion dur="14s" repeatCount="indefinite" rotate="auto" path="${d}"/>` : ''}</g></svg>`;
};

const glyph = name => `<svg class="icon" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">${PHOSPHOR[name]}</svg>`;

// A place's badge: its real circuit on the set colour, or a garage for the team towns.
export const flag = t => `<svg class="flag" viewBox="0 0 120 74" style="--g:${GROUPS[t.g].color}" aria-hidden="true">${TRACKS[t.name]
  ? `<path class="lap" d="${TRACKS[t.name].d}"/>`
  : `<g transform="translate(28 5) scale(.25)" fill="${INK}">${PHOSPHOR.garage}</g>`}</svg>`;
// The large map on a place's card.
export const trackMap = t => TRACKS[t.name] ? `<figure class="map" style="--c:${GROUPS[t.g].color}"><svg viewBox="0 0 120 74" role="img" aria-label="Map of ${t.name}"><path class="edge" d="${TRACKS[t.name].d}"/><path class="lap" d="${TRACKS[t.name].d}"/></svg><figcaption>${TRACKS[t.name].circuit}, ${TRACKS[t.name].km.toFixed(3)} km</figcaption></figure>` : '';
const tyre = ring => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#17181B"/><circle cx="12" cy="12" r="8" fill="none" stroke="${ring}" stroke-width="2.600"/><circle cx="12" cy="12" r="4.500" fill="#6B7178"/><circle cx="12" cy="12" r="1.600" fill="#17181B"/></svg>`;
export const badge = t => (t.g ? flag(t) : t.ring ? tyre(t.ring) : icon[t.icon ?? t.type]);

export const icon = {
  wind: glyph('wind'), engine: glyph('engine'), radio: glyph('headset'), stewards: glyph('scales'),
  home: glyph('flag-checkered'), gravel: glyph('traffic-cone'), podium: glyph('trophy'), spin: glyph('spiral'),
  sky: ['sun', 'cloud', 'cloud-rain', 'cloud-sun'].map(glyph),
  sound: glyph('speaker-high'), quiet: glyph('speaker-low'), mute: glyph('speaker-slash'), help: glyph('question'), leave: glyph('sign-out'), close: glyph('x'),
  swap: glyph('arrows-left-right'), gavel: glyph('gavel'), coins: glyph('coins'), dice: glyph('dice-five'), send: glyph('paper-plane-right'),
};

const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const face = n => `<i class="face f${n}">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `<b${PIPS[n].includes(k) ? ' class="on"' : ''}></b>`).join('')}</i>`;
const die = () => `<span class="hop"><span class="cube">${[1, 2, 3, 4, 5, 6].map(n => `<i class="core f${n}"></i>`).join('')}${[1, 2, 3, 4, 5, 6].map(face).join('')}</span></span><span class="shade"></span>`;
export const dicePair = `<span class="die">${die()}</span><span class="die">${die()}</span>`;

// The turn that brings each number to the top, and where each face points.
const UP = { 1: [90, 0], 2: [0, 0], 3: [0, -90], 4: [0, 90], 5: [180, 0], 6: [-90, 0] };
const FACING = { 1: [0, 0, 1], 2: [0, -1, 0], 3: [1, 0, 0], 4: [-1, 0, 0], 5: [0, 1, 0], 6: [0, 0, -1] };
const CAMERA = [[-46, 36], [-46, -38]];
const pose = (k, n, spin = [0, 0, 0, 0]) => `rotateX(${CAMERA[k][0] + spin[0]}deg) rotateY(${CAMERA[k][1] + spin[1]}deg) rotateX(${UP[n][0] + spin[2]}deg) rotateZ(${UP[n][1] + spin[3]}deg)`;

export function setDice(box, values, roll = false) {
  box.setAttribute('aria-label', `Dice: ${values[0]} and ${values[1]}`);
  box.querySelectorAll('.die').forEach((el, k) => {
    const n = values[k], cube = el.querySelector('.cube'), end = pose(k, n);
    cube.style.transform = end;
    // Light falls from the upper left, so each face is shaded by where it ends up pointing.
    const m = new DOMMatrix(end);
    for (const f in FACING) {
      const v = m.transformPoint(new DOMPoint(...FACING[f], 0));
      const light = Math.max(0, -0.42 * v.x - 0.72 * v.y + 0.55 * v.z);
      for (const i of el.querySelectorAll(`.f${f}`)) i.style.setProperty('--light', `${Math.round(70 + Math.min(1, light) * 30)}%`);
    }
    if (!roll) return;
    const d = el.offsetWidth, dir = k ? -1 : 1, time = 1480 + k * 160;
    cube.animate([{ transform: pose(k, n, [400, 200 * dir, 180, -180 * dir]) }, { transform: end }], { duration: time, easing: 'cubic-bezier(.25,.55,.3,1)' });
    el.querySelector('.hop').animate([
      { transform: 'translate(0, 0)', easing: 'cubic-bezier(.2,.7,.5,1)' },
      { transform: `translate(${-0.15 * d * dir}px, ${-0.55 * d}px)`, offset: 0.34, easing: 'cubic-bezier(.5,0,.9,.5)' },
      { transform: 'translate(0, 0)', offset: 0.66, easing: 'cubic-bezier(.2,.7,.5,1)' },
      { transform: `translate(0, ${-0.12 * d}px)`, offset: 0.8, easing: 'cubic-bezier(.5,0,.9,.5)' },
      { transform: 'translate(0, 0)' }], { duration: time });
    el.querySelector('.shade').animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(.6)', opacity: 0.35, offset: 0.34 }, { transform: 'scale(1)', opacity: 1, offset: 0.66 }, { transform: 'scale(1)', opacity: 1 }], { duration: time });
  });
}

// Browser storage can be switched off, so every use goes through here.
export const keep = {
  get: (k, at = 'localStorage') => { try { return window[at].getItem(k); } catch { return null; } },
  set: (k, v, at = 'localStorage') => { try { window[at].setItem(k, v); } catch { /* play on without it */ } },
  drop: (k, at = 'localStorage') => { try { window[at].removeItem(k); } catch { /* nothing to remove */ } },
};

// Every sound is one family: the same soft tone, kept between 330 and 880 Hz, each note as [pitch, start, length].
const TUNES = {
  step: () => [[392 + Math.random() * 30, 0, 0.12]],
  dice: () => Array.from({ length: 7 }, (_, i) => [[392, 440, 494, 523][Math.floor(Math.random() * 4)], i * 0.085, 0.08]),
  light: () => [[440, 0, 0.3]],
  coin: () => [[659, 0, 0.18], [880, 0.09, 0.3]],
  lose: () => [[440, 0, 0.18], [349, 0.12, 0.32]],
  buy: () => [[523, 0, 0.18], [659, 0.09, 0.18], [784, 0.18, 0.34]],
  turn: () => [[587, 0, 0.25], [784, 0.14, 0.4]],
  card: () => [[587, 0, 0.2], [740, 0.11, 0.34]],
  win: () => [[440, 0, 0.5], [554, 0.14, 0.5], [659, 0.28, 0.5], [880, 0.42, 0.7]],
};
// How much each sound is turned up or down so that all of them measure equally loud (-20 dB, K-weighted, loudest 200 ms).
export const LEVEL = { step: 0.95, dice: 0.68, light: 0.61, coin: 0.46, lose: 0.47, buy: 0.43, turn: 0.41, card: 0.44, win: 0.32, radio: 0.39 };

// Plays one sound into any audio output.
function play(name, ac, out, clip) {
  const g = ac.createGain();
  g.gain.value = LEVEL[name];
  g.connect(out);
  if (name === 'radio') {
    const b = ac.createBufferSource();
    b.buffer = clip;
    b.connect(g);
    b.start();
    return b;
  }
  for (const [freq, at, len] of TUNES[name]()) {
    const o = ac.createOscillator(), e = ac.createGain(), t = ac.currentTime + at;
    o.type = 'triangle';
    o.frequency.value = freq;
    e.gain.setValueAtTime(0.0001, t);
    e.gain.exponentialRampToValueAtTime(1, t + 0.008);
    e.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(e).connect(g);
    o.start(t); o.stop(t + len);
  }
}

// The volume goes from 0 to 100. Hearing is not linear, so the output follows the square of it.
let ctx, main;
export const sound = { on: keep.get('box-sound') !== 'off', vol: Math.min(100, Math.max(0, Number(keep.get('box-volume') ?? 80) || 0)) };
const loud = () => (sound.on ? (sound.vol / 100) ** 2 : 0);
const wake = () => {
  if (!ctx) { ctx = new AudioContext(); main = ctx.createGain(); main.gain.value = loud(); main.connect(ctx.destination); }
  return ctx;
};
export function setVolume({ on = sound.on, vol = sound.vol }) {
  sound.vol = vol;
  sound.on = on && vol > 0;
  keep.set('box-sound', sound.on ? 'on' : 'off');
  keep.set('box-volume', vol);
  main?.gain.setTargetAtTime(loud(), ctx.currentTime, 0.02);
}
const silent = () => !sound.on || document.hidden || !navigator.userActivation?.hasBeenActive;

// The team radio sound is a recording. The preview page carries it inside the page itself.
let radio = null, playing = null;
const radioReady = () => (radio ??= (async () => {
  const bytes = window.BOX_RADIO
    ? Uint8Array.from(atob(window.BOX_RADIO), c => c.charCodeAt(0)).buffer
    : await (await fetch(new URL('../audio/team-radio.mp3', import.meta.url))).arrayBuffer();
  return wake().decodeAudioData(bytes);
})().catch(() => null));
export function warmRadio() { radioReady(); }
export async function playRadio() {
  if (silent()) return;
  wake().resume();
  const clip = await radioReady();
  playing?.stop();
  playing = clip ? play('radio', ctx, main, clip) : play('card', ctx, main) ?? null;
}
export function sfx(name) {
  if (silent()) return;
  wake().resume();
  play(name, ctx, main);
}
// Used by the loudness check, which plays a sound into a file instead of the speakers.
export async function renderSound(name, ac) {
  play(name, ac, ac.destination, name === 'radio' ? await radioReady() : null);
}
