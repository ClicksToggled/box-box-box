// Board effects: what a purchase looks like, how rain falls, and the backdrop behind the site.
// The look is picked on <html>: data-buyfx, data-rain and data-bg (css/fx.css).
import { TRACKS } from './tracks.js';

const html = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)');

export const LOOKS = {
  buyfx: [['tag', 'Name tag'], ['stamp', 'Sold stamp'], ['sweep', 'Colour sweep'], ['flight', 'Helmet flight'], ['chequer', 'Chequered flag'], ['spotlight', 'Spotlight'], ['badge', 'Badge flip'], ['pop', 'Today (small pop)']],
  rain: [['drops', 'Falling drops'], ['streaks', 'Fine streaks'], ['ripples', 'Puddle ripples'], ['sheen', 'Wet sheen'], ['mist', 'Spray and mist'], ['stripes', 'Today (stripes)']],
  bg: [['pitlane', 'Pit lane'], ['turn', 'Turn light'], ['circuit', 'Circuit map'], ['asphalt', 'Asphalt'], ['night', 'Night race'], ['carbon', 'Carbon'], ['today', 'Today']],
};
export const DEFAULTS = { buyfx: 'chequer', rain: 'mist', bg: 'today' };
for (const [k, v] of Object.entries(DEFAULTS)) html.dataset[k] ||= v;

// The circuit backdrop draws one of the game's own maps, very faintly.
const map = TRACKS.Silverstone.d;
html.style.setProperty('--circuit', `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='-10 -10 140 94'><path d='${map}' fill='none' stroke='white' stroke-opacity='.13' stroke-width='.7' stroke-linejoin='round'/></svg>`)}")`);

// The backdrop's light takes the colour of whoever's turn it is.
export const setTurnLight = c => html.style.setProperty('--turnlight', c);

// Raindrops: one set of marks, drawn as drops, streaks or ripples by the chosen rain look.
export function rainLayer() {
  let out = '';
  for (let n = 0; n < 56; n++) {
    const r = k => (Math.random() * k).toFixed(2);
    out += `<i style="--x:${r(100)}%;--y:${r(100)}%;--d:-${r(3)}s;--t:${(0.7 + Math.random() * 0.6).toFixed(2)};--s:${(0.6 + Math.random() * 0.8).toFixed(2)}"></i>`;
  }
  return `<div class="rainfx" aria-hidden="true">${out}</div>`;
}

const sideOf = el => ['top', 'bottom', 'left', 'right'].find(c => el.classList.contains(c)) || 'corner';
function layer(cls, r, o) {
  const el = document.createElement('div');
  el.className = `bfx ${cls}`;
  el.setAttribute('aria-hidden', 'true');
  Object.assign(el.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  el.style.setProperty('--c', o.color);
  document.body.append(el);
  return el;
}
const gone = (el, ms) => setTimeout(() => el.remove(), ms);

// Show that place i was just bought. o: { color, lid (helmet svg), who (escaped name), price, seat (standings row) }.
export function buyFx(i, o) {
  const tile = document.querySelector(`[data-tile="${i}"]`);
  if (!tile) return;
  const r = tile.getBoundingClientRect(), side = sideOf(tile);
  let kind = html.dataset.buyfx;
  if (still.matches && kind !== 'pop') kind = 'tag';
  if (kind === 'pop') return tile.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 350, easing: 'ease-out' });

  if (kind === 'tag') {
    // A small name tag slides out of the tile towards the middle, away from the rest of the board.
    const el = layer(`bfx-tag ${side}`, r, o);
    el.innerHTML = `<span>${o.lid}<b>${o.who}</b>bought it</span>`;
    return gone(el, 2600);
  }
  if (kind === 'stamp') {
    const el = layer('bfx-stamp', r, o);
    el.innerHTML = `<span>${o.lid}SOLD</span>`;
    return gone(el, 1900);
  }
  if (kind === 'sweep') {
    const el = layer(`bfx-sweep ${side}`, r, o);
    el.innerHTML = o.lid;
    return gone(el, 1600);
  }
  if (kind === 'sonar') {
    const el = layer('bfx-sonar', r, o);
    el.innerHTML = '<i></i><i></i><i></i>';
    return gone(el, 1700);
  }
  if (kind === 'chequer') {
    const el = layer('bfx-chequer', r, o);
    return gone(el, 1500);
  }
  if (kind === 'spotlight') {
    const board = tile.closest('.board').getBoundingClientRect();
    const el = layer('bfx-spot', board, o);
    el.style.setProperty('--x', `${r.left + r.width / 2 - board.left}px`);
    el.style.setProperty('--y', `${r.top + r.height / 2 - board.top}px`);
    el.style.setProperty('--r', `${Math.max(r.width, r.height) * 0.75}px`);
    tile.animate([{ boxShadow: `0 0 0 0 ${o.color}`, transform: 'none' }, { boxShadow: `0 0 0 .3cqw ${o.color}, 0 0 3cqw ${o.color}`, transform: 'translateY(-3px)', offset: 0.3 }, { boxShadow: `0 0 0 .3cqw ${o.color}, 0 0 3cqw ${o.color}`, transform: 'translateY(-3px)', offset: 0.75 }, { boxShadow: `0 0 0 0 ${o.color}`, transform: 'none' }], { duration: 1500, easing: 'ease-out' });
    return gone(el, 1600);
  }
  if (kind === 'badge') {
    const flag = tile.querySelector('.flag, .icon') || tile;
    const b = flag.getBoundingClientRect();
    flag.animate([{ transform: 'rotateY(0)' }, { transform: 'rotateY(180deg) scale(1.15)' }, { transform: 'rotateY(360deg)' }], { duration: 700, easing: 'cubic-bezier(.3,.7,.3,1)' });
    const el = layer('bfx-badge', b, o);
    el.innerHTML = o.lid;
    return gone(el, 1500);
  }
  if (kind === 'flight') {
    // The buyer's helmet flies from their row in the standings onto the place.
    const from = o.seat?.querySelector('.helmet')?.getBoundingClientRect();
    const board = tile.closest('.board').getBoundingClientRect();
    const start = from?.width ? from : { left: board.left + board.width / 2 - 20, top: board.top + board.height / 2 - 20, width: 40, height: 40 };
    const size = Math.min(r.width, r.height) * 0.8;
    const el = layer('bfx-fly', { left: start.left, top: start.top, width: size, height: size }, o);
    el.innerHTML = o.lid;
    const dx = r.left + r.width / 2 - size / 2 - start.left, dy = r.top + r.height / 2 - size / 2 - start.top;
    const a = el.animate([
      { transform: `translate(0, 0) scale(${start.width / size})`, opacity: 0 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 60}px) scale(1.3)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${dx}px, ${dy}px) scale(1)`, opacity: 1, offset: 0.8 },
      { transform: `translate(${dx}px, ${dy}px) scale(.6)`, opacity: 0 },
    ], { duration: 1100, easing: 'cubic-bezier(.4,0,.2,1)' });
    a.onfinish = () => el.remove();
    setTimeout(() => tile.animate([{ boxShadow: `0 0 0 0 ${o.color}` }, { boxShadow: `0 0 0 .35cqw ${o.color}, 0 0 2.4cqw ${o.color}` }, { boxShadow: `0 0 0 0 ${o.color}` }], { duration: 700, easing: 'ease-out' }), 850);
  }
}
