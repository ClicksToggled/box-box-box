import { TILES, GROUPS, SIZE, WEATHER, COLORS, HELMETS, MAX_PLAYERS, TYRE_RENT, PACE, inGroup } from './board.js';
import { pl, cur, alive, tilesOf, worth, weatherOf, rentFor, cantBuild, cantSell, cantMortgage, mortgageValue, redeemCost, costFor, buyFor, cantGamble, owedBy, stakeValue, RL_PRIZE, votesNeeded, voters, GRAVEL_FEE, PASS_PAY, LAND_PAY } from './engine.js';
import { TRACKS } from './tracks.js';
import { Room, hash, BID_TIME, VOTE_TIME } from './room.js';
import { roulette as openWheel } from './roulette-ui.js';
import { TEAMS } from './teams.js';
import { wordmark } from './logo.js';
import { mountPip, pipReact } from './pip-pal.js';
import { runPrank, raceControl, PRANKS } from './prank.js';
import { cheatPane } from './cheats.js';
import { hasPitKey, pitSign, savePitKey, forgetPitKey } from './pitwall.js';
import { playAd, nextAd, watchAd, stopWatching } from './ads.js';
import { syncTable } from './blackjack-ui.js';
import { buyFx, rainLayer, setTurnLight } from './fx.js';
import { emblem, playRadio, warmRadio, setVolume, helmet, bigHelmet, lapMap, kerb, badge, trackMap, icon, dicePair, setDice, keep, sfx, sound } from './art.js';

const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const num = n => Math.round(n).toLocaleString('en');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const app = $('#app'), dialog = $('#dialog');

// Everyone on the same web address shares a lobby. A #name on the end makes a separate one.
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
const roomId = () => 'box-' + hash(location.host + location.pathname.replace(/index\.html$/, '') + location.hash.toLowerCase());

// The design preview runs where browsers can't connect to each other, so it only offers bots.
const preview = Boolean(window.BOX_PREVIEW);
let bids = { tile: -1, list: [] };
let clock = null, feedTop = 0, shownDice = '';
let room = null, view = null, me = null, status = '', screen = '';
// The design lab (demo copy only) reaches the local game through this.
if (document.querySelector('script[src$="lab.js"]')) globalThis.bbbLab = { room: () => room, me: () => me };
let queue = [], busy = false, bidAt = 0, bidKey = '', draft = null, openTile = null;
// Two levels of race control. A device holding the pit wall key (js/pitwall.js): everything, cheats included.
// Typing ADMIN in a game: just the pranks (sounds and screens), which give nobody an advantage.
let admin = hasPitKey(), lite = keep.get('box-lite', 'sessionStorage') === '1', rc = null;
function openRaceControl() {
  rc?.remove(); rc = null;
  if (!admin && !lite) return;
  rc = raceControl({
    players: () => view?.players, me: () => me, toast,
    send: (to, p) => (to === 'me' ? runPrank(p) : room?.prank(to, p)),
    cheats: admin ? cheatPane({ state: () => room?.state ?? view, me: () => me, cheat: a => room?.send({ t: 'cheat', ...a }) }) : null,
  });
  rc.update();
}
function unlockLite() {
  if (admin || lite || !room) return;
  lite = true; keep.set('box-lite', '1', 'sessionStorage');
  openRaceControl();
  toast('Race control unlocked: sounds and screens');
}
// The pit wall door: hold the logo for three seconds, then paste the key. Without the key the door opens onto nothing.
let pitHold = 0;
document.addEventListener('pointerdown', e => {
  if (!e.target.closest?.('.logo')) return;
  clearTimeout(pitHold);
  pitHold = setTimeout(async () => {
    if (hasPitKey()) {
      if (confirm('Forget the pit wall key on this device?')) { forgetPitKey(); admin = false; toast('Pit wall key removed from this device'); }
      return;
    }
    const raw = prompt('Pit wall key');
    if (!raw) return;
    if (await savePitKey(raw)) { admin = true; toast('Pit wall key saved. Race control opens in your next game.'); } else toast('That key does not fit.');
  }, 3000);
});
for (const k of ['pointerup', 'pointercancel', 'pointerleave']) document.addEventListener(k, () => clearTimeout(pitHold), true);
let pick = { name: keep.get('box-name') || '', color: Number(keep.get('box-color') ?? 1) };
const store = {
  get: () => { try { return JSON.parse(keep.get('box', 'sessionStorage')); } catch { return null; } },
  set: v => keep.set('box', JSON.stringify(v), 'sessionStorage'),
};

// Only touches the page when the markup changed, so buttons are not replaced mid-click.
const painted = new WeakMap();
function paint(el, html) {
  if (!el || painted.get(el) === html) return;
  painted.set(el, html);
  el.innerHTML = html;
}

function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), 3500);
}

// ---------- Joining ----------

async function join({ solo = false, resume = null } = {}) {
  const key = resume?.key ?? crypto.randomUUID();
  const session = { key, name: pick.name, color: pick.color, room: roomId(), solo };
  // The host only lets you cheat with a signature from the pit wall key, made for this room and this seat.
  admin = hasPitKey();
  const pass = admin ? await pitSign(`${session.room}|${key}`) : null;
  view = null; me = null; queue = [];
  room = new Room({
    id: session.room, key, name: pick.name, color: pick.color, solo,
    saved: resume?.state, hostFirst: Boolean(resume?.host), admin: pass,
    on: {
      state(s) {
        store.set({ ...session, host: room?.role !== 'guest', state: s });
        clock = s.clock && { ...s.clock, at: performance.now() };
        queue.push(s);
        run();
        rc?.update();
      },
      me(id) { me = id; },
      status(k) { status = k; if (!view) renderWaiting(); else renderStatus(); },
      error(e) { toast(e); if (wheel?.pending) { wheel.pending.reject(); wheel.pending = null; } },
      // A prank for you, or (in race control) news that your target closed one.
      // Full admins: someone else used race control.
      seen(n) { seenToast(n); },
      dm(m) { gotDm(m); },
      prank(p, from) {
        if (p?.k === 'done') rc?.report(p, from);
        else runPrank(p, how => { if (from) room?.prank(from, { k: 'done', id: p.id, how }); });
      },
    },
  });
  dms = [];
  openRaceControl();
  if (solo && !resume) { room.send({ t: 'addBot' }); room.send({ t: 'addBot' }); }
  if (!view) renderWaiting();
}

function leave() {
  room?.close();
  room = null; view = null; screen = ''; queue = [];
  keep.drop('box', 'sessionStorage');
  rc?.remove(); rc = null; admin = hasPitKey(); lite = false; keep.drop('box-lite', 'sessionStorage'); dms = [];
  dialog.close();
  renderHome();
}

// ---------- State queue and animation ----------

async function run() {
  if (busy) return;
  busy = true;
  app.classList.add('busy');
  while (queue.length) {
    const s = queue.shift();
    const skip = !view || view.phase !== 'play' || queue.length > 2 || document.hidden || calm;
    if (s.phase === 'play' || s.phase === 'over') {
      if (!skip) await animate(s);
      else if (s.fx.some(f => f.t === 'card')) showCard(s.fx.find(f => f.t === 'card').text, pl(s, s.fx.find(f => f.t === 'card').p));
    }
    const wasMine = view?.phase === 'play' && cur(view).id === me;
    const before = view;
    view = s;
    render();
    rc?.update();
    effects(s, before);
    if (s.fx.some(f => f.t === 'start') && !calm && !document.hidden) await startLights();
    if (s.phase === 'play' && cur(s).id === me && !wasMine) sfx('turn');
  }
  busy = false;
  app.classList.remove('busy');
}

async function animate(s) {
  for (const f of s.fx) {
    if (f.t === 'roll') {
      const who = pl(s, f.p), mine = f.p === me, sum = f.d[0] + f.d[1];
      sfx('dice');
      paint($('#prompt'), `<h2>${mine ? "You're rolling" : `${esc(who.name)} is rolling`}</h2>`);
      setDice($('#dice'), f.d, true);
      shownDice = f.d.join();
      await sleep(PACE.roll);
      paint($('#prompt'), `<h2>${mine ? 'You' : esc(who.name)} rolled ${sum}${f.d[0] === f.d[1] ? ', a double' : ''}</h2>`);
      await sleep(PACE.result);
    } else if (f.t === 'move') {
      await drive(f);
    } else if (f.t === 'fly') {
      // A short beat to see where the slide begins.
      await sleep(250);
      sfx('lose');
      const stuck = alive(view).filter(q => q.gravel > 0 || q.id === f.p);
      await glide(f.p, [spot(f.to, stuck.findIndex(q => q.id === f.p), stuck.length, true)], PACE.fly - 250, { spin: 360 });
    }
    else if (f.t === 'card') { showCard(f.text, pl(s, f.p)); await sleep(PACE.card - 100); }
  }
}

// One drive from space to space: the destination lights up first, then each space as the helmet passes it.
async function drive(f) {
  const n = Math.abs(f.steps), dir = Math.sign(f.steps), at = k => (f.from + dir * k + SIZE * 2) % SIZE;
  const goal = at(n), tile = i => $(`[data-tile="${i}"]`);
  // Others already there make room in seat order, so the helmet stops exactly where it will stay.
  const there = alive(view).filter(q => q.id === f.p || (q.pos === goal && !q.gravel));
  const stops = [];
  // Corners are parking bays, so a passing helmet cuts inside them and stays on the racing line.
  for (let k = 1; k < n; k++) if (!CORNERS.includes(at(k))) stops.push(spot(at(k), 0, 1));
  stops.push(spot(goal, there.findIndex(q => q.id === f.p), there.length));
  $$('.tile.here').forEach(el => el.classList.remove('here'));
  tile(goal).classList.add('goal');
  let passed = 0;
  await glide(f.p, stops, PACE.walk(n), { onway(part) {
    const k = Math.min(n, Math.round(part * n));
    while (passed < k) {
      passed++;
      sfx('step');
      if (passed < n) tile(at(passed)).animate([{ filter: 'brightness(1.7)' }, { filter: 'none' }], { duration: 700, easing: 'ease-out' });
    }
  } });
  tile(goal).classList.remove('goal');
  tile(goal).classList.add('here');
}

// Pulls away gently, holds a steady speed, then brakes into the stop. Takes and gives 0 to 1.
const PULL = 0.24, BRAKE = 0.36, TOP = 1 / (1 - (PULL + BRAKE) / 2);
const ease = t => (t < PULL ? (TOP * t * t) / (2 * PULL) : t < 1 - BRAKE ? TOP * (t - PULL / 2) : 1 - (TOP * (1 - t) ** 2) / (2 * BRAKE));

// Moves a helmet through the stops in one continuous curve. Points are in % of the board's width.
async function glide(id, stops, time, { spin = 0, onway } = {}) {
  const el = $(`[data-helmet="${id}"]`), end = stops.at(-1);
  if (!el) return;
  const W = $('.board').offsetWidth / 100;
  const from = { x: parseFloat(el.style.left), y: parseFloat(el.style.top) / yx(), size: parseFloat(el.style.width) };
  const p = [from, ...stops], line = [[from.x, from.y]], len = [0];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
    for (let q = 1; q <= 12; q++) {
      const t = q / 12, curve = k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
      const now = [curve('x'), curve('y')], last = line.at(-1);
      line.push(now);
      len.push(len.at(-1) + Math.hypot(now[0] - last[0], now[1] - last[1]));
    }
  }
  const whole = len.at(-1);
  // Cutting a corner is a shorter way round, so it takes less time at the same speed.
  time = Math.min(time, 420 + whole * 24.5);
  const along = part => {
    const want = part * whole, at = len.findIndex(l => l >= want - 1e-6), i = Math.max(1, at), t = (want - len[i - 1]) / (len[i] - len[i - 1] || 1);
    return [0, 1].map(k => line[i - 1][k] + (line[i][k] - line[i - 1][k]) * t);
  };
  // The helmet grows a little while it drives, so it is easy to follow.
  const frames = Array.from({ length: 91 }, (_, i) => {
    const t = i / 90, part = ease(t), [x, y] = along(part), lift = Math.min(1, t * 6, (1 - t) * 5);
    const size = (from.size + (end.size - from.size) * part) / from.size * (1 + 0.3 * lift);
    return { transform: `translate(-50%, -50%) translate(${((x - from.x) * W).toFixed(2)}px, ${((y - from.y) * W).toFixed(2)}px) rotate(${(spin * part).toFixed(1)}deg) scale(${size.toFixed(3)})` };
  });
  el.classList.add('moving');
  const anim = el.animate(frames, { duration: time, fill: 'forwards' }), t0 = performance.now();
  for (let t = 0; t < 1;) {
    await sleep(30);
    t = Math.min(1, (performance.now() - t0) / time);
    onway?.(ease(t));
  }
  // Hand over to the resting position without a second slide.
  el.style.transition = 'none';
  park(el, end);
  anim.cancel();
  el.getBoundingClientRect();
  el.style.transition = '';
  el.classList.remove('moving');
}

// Five red lights come on one by one, then all go out.
async function startLights() {
  const el = $('#lights');
  el.hidden = false;
  for (const i of $$('i', el)) { await sleep(520); i.classList.add('on'); sfx('light'); }
  await sleep(700 + Math.random() * 500);
  $$('i', el).forEach(i => i.classList.remove('on'));
  $('p', el).textContent = 'Go!';
  sfx('turn');
  await sleep(500);
  el.hidden = true;
}

function effects(s, before) {
  pipMoments(s, before);
  for (const f of s.fx) {
    if (f.t === 'pay') {
      if (f.to) floatCash(f.to, f.amt);
      if (f.from) floatCash(f.from, -f.amt);
      if (f.to === me) sfx('coin'); else if (f.from === me) sfx('lose');
    }
    if (f.t === 'buy') { sfx('buy'); bought(s, f.tile); }
    if (f.t === 'build') { sfx('buy'); pop(f.tile); }
    if (f.t === 'deal') sfx('buy');
    if (f.t === 'offer' && f.to === me) sfx('card');
    if (f.t === 'win' && before?.phase === 'play') sfx('win');
  }
}
// Pip, in the left column, reacts to what happens to you. One reaction per update: the most important wins.
const pickLine = a => a[Math.floor(Math.random() * a.length)];
function pipMoments(s, before) {
  const name = id => pl(s, id)?.name ?? 'someone', say = []; // the bubble shows plain text, so no escaping
  for (const f of s.fx) {
    if (f.t === 'win') say.push(s.winner === me ? [9, 'happy', 'We won! Champagne!'] : [9, 'wow', `${name(s.winner)} takes the win. Next race.`]);
    if (f.t === 'fly' && f.p === me && f.to === 10) say.push([8, 'wow', pickLine(['Into the gravel!', 'Beached. Again.', 'Who put gravel there?'])]);
    if (f.t === 'pay' && f.from === me && f.to && pl(s, f.to)) say.push([7, 'wow', pickLine([`Ouch. ${num(f.amt)} to ${name(f.to)}.`, `There goes ${num(f.amt)}.`, `${name(f.to)} says thanks.`])]);
    if (f.t === 'pay' && f.to === me && f.from && pl(s, f.from)) say.push([7, 'happy', pickLine([`Cha-ching! +${num(f.amt)}`, `${name(f.from)} paid up.`, 'Rent day!'])]);
    if (f.t === 'buy') {
      const o = s.own[f.tile], t = TILES[f.tile]?.name;
      if (o?.o === me) say.push([6, 'happy', pickLine([`${t} is ours.`, 'Nice buy!', `Welcome to the family, ${t}.`])]);
      else if (o) say.push([3, 'focus', `${name(o.o)} grabbed ${t}.`]);
    }
    if (f.t === 'build' && s.own[f.tile]?.o === me) say.push([5, 'happy', 'Grandstands up. More rent!']);
    if (f.t === 'offer' && f.to === me) say.push([6, 'wink', pickLine(['Ooh, a trade offer.', 'Someone wants to deal.'])]);
    if (f.t === 'roll' && f.p === me && f.d[0] === f.d[1]) say.push([4, 'happy', pickLine(['Double! Go again.', 'Doubles! Push!'])]);
  }
  const was = before && cur(before), now = cur(s);
  if (s.phase === 'play' && now?.id === me && was?.id !== me) say.push([2, 'pills', pickLine(['Your turn. Lights out!', "You're up.", 'Box box... no, stay out. Your turn.'])]);
  const top = say.sort((a, b) => b[0] - a[0])[0];
  if (top) pipReact(top[1], top[2]);
}
function floatCash(id, amt) {
  const row = $(`[data-seat="${id}"]`);
  if (!row) return;
  const el = document.createElement('span');
  el.className = `float ${amt > 0 ? 'up' : 'down'}`;
  el.textContent = (amt > 0 ? '+' : '−') + num(Math.abs(amt));
  row.append(el);
  setTimeout(() => el.remove(), 1500);
}
// A place changes hands: the effect chosen in css/fx.css, in the new owner's colours.
function bought(s, i) {
  const o = s.own[i], p = o && pl(s, o.o);
  if (!p) return pop(i);
  buyFx(i, { color: COLORS[p.color], lid: helmet(COLORS[p.color]), who: esc(p.name), mine: p.id === me, price: TILES[i].price, seat: $(`[data-seat="${p.id}"]`) });
}
function pop(i) {
  const el = $(`[data-tile="${i}"]`);
  if (!calm) el?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 350, easing: 'ease-out' });
}
// Team radio: everyone sees the message pop up from the space that was reached, in that player's colours.
// The sound opens with a call tone, leaves a gap for the message, then closes with a beep.
const BARS = [42, 66, 58, 74, 60, 60, 50, 50, 44, 44, 36, 36, 30, 30, 22, 22];
function showCard(text, p) {
  const el = $('#card');
  if (!el) return;
  const t = TEAMS[p.color] ?? TEAMS[0], name = esc(p.name), wide = Math.max(8, p.name.length);
  el.style.setProperty('--ink', t.ink);
  el.classList.toggle('pale', t.name === 'Cadillac');
  el.innerHTML = `<header><b style="font-size:${Math.min(3.3, 24 / wide).toFixed(2)}em">${name}</b><span>Radio</span></header>
    <div class="wave" aria-hidden="true">${BARS.map((h, k) => `<i style="--h:${h}%;--k:${k}"></i>`).join('')}</div>
    <strong>${t.num}</strong>${emblem(p.color)}
    <p class="${text.length > 56 ? 'long' : ''}">“${text.split(' ').map((w, k) => `<span style="--k:${k}">${esc(w)}</span>`).join(' ')}”</p>`;
  // It grows out of the helmet and stays inside the spaces, so the board around it is still readable.
  const at = $(`[data-helmet="${p.id}"]`), B = el.parentElement, W = B.offsetWidth, H = B.offsetHeight, w = el.offsetWidth, h = el.offsetHeight;
  const x = (parseFloat(at?.style.left) || 50) / 100 * W, y = (parseFloat(at?.style.top) || 50) / 100 * H;
  const rim = W * 0.12, off = W * 0.032, within = (v, size, all) => Math.max(rim, Math.min(v, all - rim - size));
  const upright = y < H * 0.22 || y > H * 0.78;
  const left = within(upright ? x - w / 2 : x < W / 2 ? x + off : x - w - off, w, W);
  const top = within(upright ? (y < H / 2 ? y + off : y - h - off) : y - h / 2, h, H);
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  el.style.transformOrigin = `${x - left}px ${y - top}px`;
  el.classList.remove('show');
  el.getBoundingClientRect();
  el.classList.add('show');
  playRadio();
  clearTimeout(showCard.t);
  showCard.t = setTimeout(() => el.classList.remove('show'), 5200);
}

// ---------- Home and lobby ----------

// The circuit shown on the home screen changes with each visit.
const COUNTRY = { Jeddah: 'Saudi Arabia', 'Las Vegas': 'United States', Baku: 'Azerbaijan', Miami: 'United States', Singapore: 'Singapore', Montreal: 'Canada', Melbourne: 'Australia', Madrid: 'Spain', Sakhir: 'Bahrain', Lusail: 'Qatar', 'Abu Dhabi': 'Emirates', Monaco: 'Monte Carlo', Spa: 'Belgium', Monza: 'Italy', Suzuka: 'Japan', Silverstone: 'England', 'São Paulo': 'Brazil', Austin: 'Texas', 'Mexico City': 'Mexico' };
const tall = t => { const y = [...TRACKS[t.name].d.matchAll(/-?\d+\.?\d*/g)].map(Number).filter((_, i) => i % 2); return Math.max(...y) - Math.min(...y) > 36; };
const shown = TILES.filter(t => COUNTRY[t.name] && tall(t));
const featured = shown[Math.floor(Math.random() * shown.length)];
// Mute on the left, louder on the right, and a slider that shows where a click would land. On phones one speaker button opens it.
const volume = `<div class="vol"><button class="iconbtn opens" data-do="volume" aria-label="Volume" aria-expanded="false"></button><div class="slide"><button class="iconbtn" data-do="mute">${icon.mute}</button><input type="range" min="0" max="100" step="1" data-volume aria-label="Volume"><button class="iconbtn" data-do="louder">${icon.sound}</button></div></div>`;
const logo = `<strong class="logo" role="img" aria-label="Box Box Box">${wordmark()}</strong>`;
// The home page buttons: the arrow leaves on the right and comes back in on the left (see .flow in the styles).
const arrow = side => `<svg class="arrow ${side}" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg>`;
const flow = (text, attrs, look = '', extra = '') => `<button class="flow ${look}" ${attrs}>${arrow('in')}${extra}<span>${text}</span>${arrow('out')}</button>`;
const topbar = right => `<header class="masthead">${logo}<nav>${right}</nav></header>`;
const pickedHelmet = () => `<span class="ghost">${TEAMS[pick.color].num}</span>${bigHelmet(pick.color)}`;
const showPick = () => { paint($('.hero'), pickedHelmet()); const el = $('#team'); if (el) paint(el, `${emblem(pick.color)}${HELMETS[pick.color][0]}`); };

function renderHome() {
  screen = 'home';
  if (!HELMETS[pick.color]) pick.color = 0;
  const t = featured, rents = [t.rent[0], t.rent[3], t.rent[5]];
  app.innerHTML = `<main class="home">
    <div class="hero" aria-hidden="true"></div>
    ${topbar(`${flow('How to play', 'data-do="help"', 'how', icon.help)}${volume}`)}
    <section class="spot"><p>${esc(TRACKS[t.name].circuit)}</p><h2>${esc(t.name)}<br>${COUNTRY[t.name]}</h2></section>
    ${lapMap(t, !calm)}
    <section class="pitch">
      <form id="join">
        <fieldset><legend>Your helmet <b id="team"></b></legend><div class="helmets">${COLORS.map((c, i) => `
          <label title="${HELMETS[i][0]}"><input type="radio" name="color" value="${i}" aria-label="${HELMETS[i][0]}" ${i === pick.color ? 'checked' : ''}>${helmet(c)}</label>`).join('')}</div></fieldset>
        <h1>Own every<br>circuit</h1>
        <p class="lead">A property board game for two to six friends. Buy the tracks, build grandstands and charge everyone who stops.</p>
        <div class="entry"><label for="name">Your name</label><input id="name" maxlength="20" autocomplete="nickname" required placeholder="Your name" value="${esc(pick.name)}">
          ${preview ? '' : flow('Join the lobby', 'value="online"', 'main')}
          ${flow('Practise against bots', 'value="solo"')}</div>
      </form>
    </section>
    <section class="tally"><p>Rent at ${esc(t.name)}</p><ol><li>${num(rents[0])}</li><li>${num(rents[1])}</li><li>${num(rents[2])}</li></ol></section>
  </main>`;
  showPick(); soundButton();
}

function renderWaiting() {
  if (status === 'solo') return;
  screen = 'waiting';
  app.innerHTML = `<main class="home waiting"><div class="hero" aria-hidden="true"></div>${topbar('')}<section class="pitch">${status === 'blocked'
    ? `<h1>No signal</h1><p class="lead">The connection service can't be reached. Check your internet, or turn off any blocker for this page, then try again. You can still practise against bots.</p><div class="entry"><button class="btn main" data-do="reload">Try again</button><button class="btn" data-do="leave">Back</button></div>`
    : `<h1>Joining<br>the lobby</h1><p class="lead">This usually takes a few seconds.</p><div class="entry"><button class="btn" data-do="leave">Cancel</button></div>`}</section></main>`;
  showPick();
}

const RULES = [
  ['cash', 'Starting cash', [[1000, '1,000'], [1500, '1,500'], [2000, '2,000'], [2500, '2,500']]],
  ['rounds', 'Game length', [[0, 'Last one racing'], [15, '15 rounds'], [25, '25 rounds'], [40, '40 rounds']]],
  ['timer', 'Turn timer', [[0, 'Off'], [45, '45 seconds'], [75, '75 seconds'], [120, '2 minutes']]],
  ['auctions', 'Auction unsold places', [[true, 'On'], [false, 'Off']]],
  ['weather', 'Weather changes rents', [[true, 'On'], [false, 'Off']]],
  ['pot', 'Podium prize pot', [[true, 'On'], [false, 'Off']]],
  ['roulette', 'Last-chance roulette', [[true, 'On'], [false, 'Off']]],
];

const rulesList = (s, host) => `<dl class="rules">${RULES.map(([k, label, opts]) => `<div><dt><label for="r-${k}">${label}</label></dt><dd>${host
  ? `<select id="r-${k}" data-rule="${k}">${opts.map(([v, t]) => `<option value="${v}" ${s.settings[k] === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`
  : (opts.find(([v]) => v === s.settings[k]) ?? opts[0])[1]}</dd></div>`).join('')}</dl>`;

// The lobby stays on the home page: your helmet and name on the left, everyone waiting on the right.
// The first player in is the leader and starts the race for everyone.
function renderLobby() {
  const s = view, host = s.hostId === me, n = s.players.length, mine = pl(s, me);
  if (mine) pick.color = mine.color;
  if (screen !== 'lobby') {
    screen = 'lobby';
    app.innerHTML = `<main class="home lobby"><div class="hero" aria-hidden="true"></div>${topbar(`${flow('How to play', 'data-do="help"', 'how', icon.help)}${volume}`)}<div id="lobby"></div></main>`;
    soundButton();
  }
  showPick();
  const leader = pl(s, s.hostId);
  paint($('#lobby'), `
    <section class="pitch">
      ${mine ? `<fieldset><legend>Your helmet <b id="team">${emblem(mine.color)}${HELMETS[mine.color][0]}</b></legend><div class="helmets">${COLORS.map((c, i) => {
        const taken = s.players.some(p => p.color === i && p.id !== me);
        return `<button data-act="color" data-c="${i}" aria-label="${HELMETS[i][0]}" title="${HELMETS[i][0]}${taken ? ', taken' : ''}" aria-pressed="${mine.color === i}" ${taken ? 'disabled' : ''}>${helmet(c)}</button>`;
      }).join('')}</div></fieldset>` : ''}
      <h1>${host ? 'Your<br>lobby' : 'On the<br>grid'}</h1>
      <p class="lead">${mine
        ? host ? `You're the leader. Start the race when everyone is in.${status === 'solo' ? '' : ' Send friends the invite link to bring them here.'}` : `You're ready. ${esc(leader?.name ?? 'The leader')} starts the race when everyone is in.`
        : 'The lobby is full, so you are watching.'}</p>
      <div class="entry"><p class="you">${mine ? `<b>${esc(mine.name)}</b><span>${host ? 'Leader' : 'Ready'}</span>` : '<b>Watching</b>'}</p>${flow('Leave the lobby', 'type="button" data-do="leave"')}</div>
    </section>
    <aside class="grid-panel" aria-label="Players in the lobby">
      <header><h2>Starting grid</h2><span>${n} of ${MAX_PLAYERS}</span></header>
      <ol class="grid">${s.players.map((p, i) => {
        const tag = [p.id === s.hostId && 'Leader', p.id === me && 'You', p.bot && 'Bot'].filter(Boolean).join(', ') || 'Ready';
        return `<li><i>${i + 1}</i>${helmet(COLORS[p.color])}<b>${esc(p.name)}</b><span>${tag}</span>${host && p.id !== me ? `<button class="iconbtn" data-act="kick" data-id="${p.id}" aria-label="Remove ${esc(p.name)}">${icon.close}</button>` : ''}</li>`;
      }).join('')}${n < MAX_PLAYERS ? `<li class="empty"><i>${n + 1}</i>${host ? '<button class="btn quiet" data-act="addBot">Add a bot</button>' : 'Open grid slot'}</li>` : ''}</ol>
      <div class="panel-acts"><button class="btn quiet" data-do="rules">House rules</button>${status === 'solo' ? '' : '<button class="btn quiet" data-do="copy">Copy invite link</button>'}</div>
      <footer>${host
        ? `<button class="btn main big" data-act="start" ${n < 2 ? 'disabled' : ''}>Start game</button><p class="fine">${n < 2 ? 'Waiting for a second player. You can also add a bot.' : `Starts the race for all ${n} players.`}</p>`
        : `<p class="wait"><span class="dot"></span>Waiting for ${esc(leader?.name ?? 'the leader')} to start</p>`}</footer>
    </aside>`);
}

// ---------- Board ----------

const COLS = [1.35, ...Array(9).fill(1), 1.35], ROWS = [1.35, ...Array(7).fill(1), 1.35];
const total = a => a.reduce((x, y) => x + y, 0);
const mid = (a, k) => ((total(a.slice(0, k)) + a[k] / 2) / total(a)) * 100;
function cell(i) {
  if (i <= 10) return [i, 0, 'top'];
  if (i < 18) return [10, i - 10, 'right'];
  if (i <= 28) return [28 - i, 8, 'bottom'];
  return [0, 36 - i, 'left'];
}

function buildBoard() {
  screen = 'game';
  warmRadio();
  app.innerHTML = `<div class="game">
    <header class="bar">${logo}<div id="sky"></div><div id="status"></div>
      <nav class="tools">${volume}<button class="iconbtn" data-do="help" aria-label="How to play">${icon.help}</button><button class="iconbtn" data-do="leave?" aria-label="Leave game">${icon.leave}</button></nav></header>
    <div class="rail"><div class="pip-pen"></div></div>
    <div class="stage"><div class="board">
      ${rainLayer()}<div class="infield">${kerb}</div>
      ${TILES.map((t, i) => {
        const [c, r, side] = cell(i), corner = [0, 10, 18, 28].includes(i);
        return `<button class="tile ${side} ${corner ? 'corner' : ''}" data-tile="${i}" style="grid-area:${r + 1}/${c + 1}${t.g ? `;--g:${GROUPS[t.g].color}` : ''}"></button>`;
      }).join('')}
      <div id="helmets"></div>
    </div><div class="over"><div id="card" role="status" aria-live="polite"></div></div><div id="lights" hidden><p>Get ready</p><div>${'<i><b></b><b></b></i>'.repeat(5)}</div></div><section id="panel" aria-label="Current turn"><div id="clock" role="timer"></div><div id="dice" class="dice" role="img">${dicePair}</div><div id="prompt" aria-live="polite"></div><ol id="feed" tabindex="0" aria-label="What has happened"></ol></section></div>
    <aside data-tab="seats"><nav class="tabs" role="tablist" aria-label="Race info"><button type="button" role="tab" data-tab="seats" aria-selected="true">Standings</button><button type="button" role="tab" data-tab="places" aria-selected="false">Your places</button><button type="button" role="tab" data-tab="talk" aria-selected="false">Chat</button></nav><section id="seats"></section><section id="offers"></section><section id="places"></section>
      <section class="talk"><h3>Chat</h3><div id="log" tabindex="0" aria-label="Chat messages"></div>
      <form id="chat"><input maxlength="200" aria-label="Message" placeholder="Say something" autocomplete="off"><button class="iconbtn" aria-label="Send">${icon.send}</button></form></section></aside>
  </div>`;
  feedTop = 0; shownDice = '';
  setDice($('#dice'), [5, 2]);
  soundButton();
  arrange();
}

// On a wide screen the logo, the buttons and the chat move to a column left of the board (css/rig.css);
// the top bar keeps the round and the weather, and slides down when the pointer reaches the top edge.
const roomy = matchMedia('(min-width: 1200px)');
function arrange() {
  const g = $('.game');
  if (!g) return;
  const rail = $('.rail', g), bar = $('.bar', g), side = $('aside', g), parts = [$('.logo', g), $('nav.tools', g)], talk = $('.talk', g);
  if (roomy.matches) { rail.append(...parts, $('.pip-pen', rail), talk); mountPip($('.pip-pen', rail)); }
  else { bar.prepend(parts[0]); bar.append(parts[1]); side.append(talk); }
  g.classList.toggle('roomy', roomy.matches);
}
roomy.addEventListener('change', arrange);
// The board is styled as Paddock Glow (css/boards.css).
document.documentElement.dataset.board = 'paddock-glow';
document.documentElement.classList.add('calm', 'pro'); // pro: the quieter game screen (css/pro.css)

function soundButton() {
  const bar = $('[data-volume]'), v = sound.on ? sound.vol : 0;
  if (!bar) return;
  paint($('[data-do="volume"]'), v === 0 ? icon.mute : v < 50 ? icon.quiet : icon.sound);
  $('[data-do="mute"]').setAttribute('aria-label', v ? 'Mute' : 'Turn sound on');
  $('[data-do="louder"]').setAttribute('aria-label', v ? 'Louder' : 'Turn sound on');
  bar.value = v;
  bar.style.setProperty('--v', v / 100);
}
const turnSoundOn = () => setVolume({ on: true, vol: sound.vol || 80 });

// Black or white text, whichever reads better on a colour.
const inkOn = c => {
  const [r, g, b] = [1, 3, 5].map(k => (parseInt(c.slice(k, k + 2), 16) / 255) ** 2.2);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? '#101012' : '#fff';
};

// A name with one long word gets a slightly smaller size, so it never breaks mid-word.
const longName = name => (Math.max(...name.split(' ').map(w => w.length)) >= 10 ? ' class="long"' : '');

function tileFace(s, i) {
  const t = TILES[i], o = s.own[i];
  const art = badge(t);
  let sub = '';
  if (o) sub = o.m ? 'Mortgaged' : t.type === 'lab' ? `Dice ×${rentFor(s, i, 1)}` : `Rent ${num(rentFor(s, i))}`;
  else if (t.price) sub = num(t.price);
  else if (t.type === 'stewards') sub = `Pay ${t.amount}`;
  else if (t.type === 'home') sub = `Collect ${PASS_PAY}`;
  else if (t.type === 'podium' && s.settings.pot) sub = `Pot ${num(s.pot)}`;
  else if (t.type === 'spin') sub = 'Into the gravel';
  if (!o) return `${art}<b${longName(t.name)}>${esc(t.name)}</b><small>${sub}</small>${['home', 'gravel', 'podium'].includes(t.type) ? `<i class="bay ${t.type}"></i>` : ''}`;
  // An owned place shows a strip in its owner's colour (css/fx.css); what they paid stays on the tile, rent is on its card.
  return `<i class="own-band" aria-hidden="true"></i>${art}${o.h ? `<span class="stands">${o.h === 5 ? '<i class="complex">PITS</i>' : '<i></i>'.repeat(o.h)}</span>` : ''}<b${longName(t.name)}>${esc(t.name)}</b><span class="own-sr">, owned by ${esc(pl(s, o.o).name)}</span><small class="paid">${num(t.price)}</small>`;
}

// Lays n helmets out in a box without overlap, as large as they fit. Sizes are in % of the board's width.
function fit(n, w, h, max) {
  let best = { size: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols), size = Math.min(max, w / cols, h / rows);
    if (size > best.size + 0.01) best = { size, cols, rows };
  }
  return best;
}
const CORNERS = [0, 10, 18, 28], small = matchMedia('(max-width: 640px)');
// From 941px wide the board is nearly square (css/rig.css): the side spaces are taller, and helmets sit on the space itself.
const square = matchMedia('(min-width: 941px)'), ROWS_SQ = [1.35, ...Array(7).fill(1.2), 1.35];
const rowsNow = () => (square.matches ? ROWS_SQ : ROWS), yx = () => total(COLS) / total(rowsNow());
square.addEventListener('change', () => { if (screen === 'game' && view) render(); });

// Helmets keep to the racing line beside their space, or the parking bay of a corner, so names and prices stay readable.
// Gives the place of the k-th of n helmets on a space, in % of the board's width.
function spot(pos, k, n, stuck = false) {
  const [c, r, side] = cell(pos), corner = CORNERS.includes(pos), max = small.matches ? 4.4 : 3.4;
  if (square.matches) {
    // On the space, in a short row that overlaps a little; a crowd wraps onto a second row.
    let x = mid(COLS, c), y = mid(ROWS_SQ, r) / yx();
    if (TILES[pos].type === 'gravel') { if (stuck) { x -= 1.9; y += 2.3; } else { x += 2.6; y -= 3.4; } }
    else if (corner) y += 1.2;
    const size = n > 3 ? 3.5 : 4.2, per = Math.min(n, 3), lines = Math.ceil(n / per), line = Math.floor(k / per);
    const inLine = line === lines - 1 ? n - line * per : per, step = size * 0.62;
    return { x: x + (k % per - (inLine - 1) / 2) * step, y: y + (line - (lines - 1) / 2) * step * 0.78, size };
  }
  let x = mid(COLS, c), y = mid(ROWS, r) / yx(), w, h, lengthways = true;
  if (corner) {
    y += 2.95; w = 10; h = 4.3;
    if (TILES[pos].type === 'gravel') { x += stuck ? -2.1 : 3.4; w = stuck ? 5.8 : 3.2; }
  } else {
    const sides = side === 'left' || side === 'right', at = sides ? r : c, last = sides ? 7 : 9;
    // The first and last space of each side lean away from the corner, where two lanes meet.
    const lean = at === 1 ? 1.4 : at === last ? -1.4 : 0, reach = 7.95;
    w = 8.3; h = small.matches ? 5.2 : 4.1;
    if (sides) { x += side === 'left' ? reach : -reach; y += lean; lengthways = false; }
    else { y += side === 'top' ? reach : -reach; x += lean; }
  }
  const { size, cols, rows } = fit(n, w, h, max), row = Math.floor(k / cols);
  const inRow = row === rows - 1 ? n - row * cols : cols;
  const along = (k % cols - (inRow - 1) / 2) * size, across = (row - (rows - 1) / 2) * size;
  x += lengthways ? along : across; y += lengthways ? across : along;
  // The drawing has a little air around it, so a slightly larger box still leaves the helmets apart.
  return { x, y, size: size * 1.15 };
}
function park(el, { x, y, size }) {
  el.style.width = `${size}%`;
  el.style.left = `${x}%`;
  el.style.top = `${y * yx()}%`;
}

function render() {
  const s = view;
  if (s.phase === 'lobby') { dialog.close(); renderLobby(); return; }
  if (screen !== 'game') buildBoard();
  const weather = weatherOf(s);
  app.dataset.weather = weather;
  if (s.phase === 'play') setTurnLight(COLORS[cur(s)?.color ?? 0]);
  paint($('#sky'), `<span class="round">Round ${s.round}${s.settings.rounds ? ` of ${s.settings.rounds}` : ''}</span>${s.settings.weather ? `${icon.sky[weather]}<span class="skyname" title="${WEATHER[weather].note}">${WEATHER[weather].name}</span><span class="skynote">${WEATHER[weather].note}</span>` : ''}`);

  const turn = cur(s);
  TILES.forEach((t, i) => {
    const el = $(`[data-tile="${i}"]`), o = s.own[i];
    paint(el, tileFace(s, i));
    el.classList.toggle('mortgaged', Boolean(o?.m));
    el.classList.toggle('owned', Boolean(o));
    if (o) { const col = COLORS[pl(s, o.o).color]; el.style.setProperty('--o', col); el.style.setProperty('--oi', inkOn(col)); } else { el.style.removeProperty('--o'); el.style.removeProperty('--oi'); }
    el.classList.toggle('here', s.phase === 'play' && turn.pos === i);
    el.classList.toggle('lot', s.auction?.tile === i);
    el.classList.toggle('picked', dialog.open && openTile === i);
  });
  paint($('#helmets'), s.players.map(p => `<span data-helmet="${p.id}">${helmet(COLORS[p.color])}</span>`).join(''));
  for (const p of s.players) {
    const same = alive(s).filter(q => q.pos === p.pos && q.gravel > 0 === p.gravel > 0);
    const el = $(`[data-helmet="${p.id}"]`);
    el.hidden = p.out;
    el.classList.toggle('active', p === turn && s.phase === 'play');
    el.classList.toggle('stuck', p.gravel > 0);
    if (!p.out) park(el, spot(p.pos, same.indexOf(p), same.length, p.gravel > 0));
  }
  // Measure before the sections above the log change its height.
  const log = $('#log'), atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  renderPanel(); renderSeats(); renderOffers(); renderPlaces(); renderLog(atEnd); renderFeed(); renderStatus(); renderClock();
  if (openTile !== null && dialog.open) showTile(openTile);
  syncWheel(s);
  syncVote(s);
  syncAd(s);
  syncTable(s, me, id => pl(s, id)?.name ?? 'A driver', send);
}

// ---------- Last-chance roulette ----------
// The host's state says who sits at the wheel. Their screen takes the bet; everyone else watches the same table
// and sees the bet when the wheel starts. A spin already under way plays to the end on every screen.
let wheel = null;
const CHIP_INK = { tyres: '#4B4F58', lab: '#7B6A52' };
function syncWheel(s) {
  const r = s.phase === 'play' ? s.roulette : null;
  if (wheel && r?.k !== wheel.k) {
    // In the casino the next player's table replaces this one; a debt spin leaves its result up until dismissed.
    if (!wheel.spun || wheel.casino) wheel.ui.close();
    wheel.pending?.reject();
    wheel = null;
  }
  if (!r) return;
  if (!wheel) {
    const p = pl(s, r.by), debt = s.debts.find(d => d.from === r.by);
    const places = tilesOf(s, r.by).sort((a, b) => a - b).map(i => {
      const t = TILES[i], o = s.own[i];
      return { i, name: t.name, color: t.g ? GROUPS[t.g].color : CHIP_INK[t.type], value: stakeValue(s, i),
        note: o.m ? 'Mortgaged, half value' : o.h ? (o.h === 5 ? 'Pit complex' : `${o.h} grandstand${o.h > 1 ? 's' : ''}`) : '' };
    });
    dialog.close();
    const k = r.k, casino = r.mode === 'casino', c = s.casino;
    const at = casino ? c.order.indexOf(r.by) : -1;
    const ui = openWheel({
      casino,
      debt: casino ? null : { to: !debt?.to ? 'the stewards' : debt.to === me ? 'you' : pl(s, debt.to).name, amt: owedBy(s, r.by), why: '' },
      turnNote: casino ? `player ${at + 1} of ${c.order.length}` : '', lastGo: casino && at === c.order.length - 1,
      cash: p.cash, places, prize: casino ? null : RL_PRIZE, history: s.spins ?? [], until: null,
      watchers: alive(s).filter(q => q.id !== r.by).map(q => ({ name: q.name, color: COLORS[q.color], owed: q.id === debt?.to,
        note: casino ? (c.order.indexOf(q.id) < 0 ? 'Watching' : c.order.indexOf(q.id) < at ? 'Has bet' : 'Up next') : undefined })),
      view: r.by === me ? null : { name: p.name, bet: null, stake: [] },
      decide: (bet, stake, cash) => new Promise((resolve, reject) => { if (wheel?.k === k) wheel.pending = { resolve, reject }; send({ t: 'rlSpin', bet, stake, cash }); }),
      onLeave: () => send({ t: 'rlLeave' }),
    });
    wheel = { k, ui, spun: false, pending: null, casino };
  }
  if (r.step === 'spin' && !wheel.spun) {
    wheel.spun = true;
    if (wheel.pending) { wheel.pending.resolve(r.n); wheel.pending = null; }
    else { wheel.ui.show(r.bet, r.stake, r.cash ?? 0); wheel.ui.spin(r.n); }
  }
}

// ---------- Someone else's ad break ----------
// While a player in the gravel watches an ad, everyone else gets the same ad, which they may close.
let adSeen = 0;
function syncAd(s) {
  const id = s.phase === 'play' ? s.watching : null;
  if (!id || id === me || !s.adSrc) { stopWatching(); return; }
  if (!adSeen || adSeen.id !== id || adSeen.src !== s.adSrc) adSeen = { id, src: s.adSrc, k: `${id}:${s.adSrc}:${Date.now()}` };
  watchAd(adSeen.k, s.adSrc, esc(pl(s, id)?.name ?? 'A driver'));
}

// ---------- The casino vote ----------
// A card over the race while the table votes. Typing G-A-M-B-L-E anywhere (or "gamble" in chat) calls it.
let voteCard = null;
function syncVote(s) {
  const v = s.phase === 'play' ? s.vote : null;
  if (!v) { voteCard?.el.remove(); voteCard = null; return; }
  if (voteCard?.k !== v.k) {
    voteCard?.el.remove();
    const el = document.createElement('div');
    el.className = 'vote-card'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Casino vote');
    document.body.append(el);
    voteCard = { k: v.k, el, until: Date.now() + VOTE_TIME };
    el.addEventListener('click', e => { const b = e.target.closest('[data-vote]'); if (b) send({ t: 'vote', yes: b.dataset.vote === 'yes' }); });
  }
  const need = votesNeeded(s), n = voters(s).length, mine = voters(s).some(q => q.id === me), voted = v.yes.includes(me) || v.no.includes(me);
  const by = v.by === me ? 'You want' : `${esc(pl(s, v.by).name)} wants`;
  voteCard.el.innerHTML = `<h3>Open the casino?</h3>
    <p>${by} a casino round: everyone bets cash or places on one spin, then the race carries on where it stopped.</p>
    <div class="bar"><i style="width:${(100 * v.yes.length) / need}%"></i></div>
    <div class="tally"><span>${v.yes.length} of ${need} yes votes needed</span><span>${v.no.length} no · ${n - v.yes.length - v.no.length} to vote</span></div>
    ${mine && !voted ? '<div class="acts"><button type="button" class="no" data-vote="no">Keep racing</button><button type="button" class="yes" data-vote="yes">Gamble</button></div>' : `<p>${voted ? 'You voted. ' : ''}Waiting for the others.</p>`}`;
}
// Letters typed outside a text box, kept just long enough to spell the code.
let typed = '', caps = '';
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, [contenteditable]')) return;
  if (e.key === ' ') return;
  if (!/^[a-z]$/i.test(e.key)) { typed = ''; caps = ''; return; }
  caps = (caps + e.key).slice(-5);
  if (caps === 'ADMIN' && view?.phase && pl(view, me)) { caps = ''; unlockLite(); return; }
  typed = (typed + e.key.toLowerCase()).slice(-9);
  const playing = view?.phase === 'play' && pl(view, me) && !pl(view, me).out;
  if (typed.endsWith('gamble') && playing) { typed = ''; send({ t: 'gamble' }); }
  if (typed === 'blackjack' && playing) { typed = ''; send({ t: 'bjCash' }); }
});

function renderStatus() {
  const el = $('#status');
  if (!el || !view) return;
  const lost = room && !room.role;
  el.classList.toggle('lost', Boolean(lost));
  paint(el, lost ? 'Reconnecting…' : status === 'solo' ? 'Practice game' : pl(view, me) ? '' : 'Watching');
}

const btn = (t, label, main, off, art = '') => `<button class="btn ${main ? 'main' : ''}" data-act="${t}" ${off ? 'disabled' : ''}>${art}${label}</button>`;
const lotName = i => `${badge(TILES[i])}${esc(TILES[i].name)}`;

// What the player in the middle of the board is asked to do, or who everyone is waiting for.
function renderPanel() {
  const s = view, p = pl(s, me), c = cur(s), t = TILES[c.pos], mine = c.id === me;
  let head, body = '', acts = '';
  const debt = s.debts[0], a = s.auction;
  if (s.dice && s.dice.join() !== shownDice) { shownDice = s.dice.join(); setDice($('#dice'), s.dice); }

  if (s.phase === 'over') {
    const rank = [...s.players].sort((x, y) => (y.id === s.winner) - (x.id === s.winner) || worth(s, y.id) - worth(s, x.id));
    head = s.winner === me ? "You're the champion!" : `${esc(pl(s, s.winner).name)} is the champion`;
    body = `<ol class="ranks">${rank.map(q => `<li>${helmet(COLORS[q.color])}<span>${esc(q.name)}</span><b>${q.out ? 'Retired' : num(worth(s, q.id))}</b></li>`).join('')}</ol>`;
    acts = s.hostId === me ? btn('rematch', 'Back to lobby', true) : '<p>The host can open a new game.</p>';
  } else if (s.vote) {
    head = 'The table is voting';
    body = '<p>On a casino round. The race waits until the vote is in.</p>';
  } else if (s.roulette?.mode === 'casino') {
    const who = pl(s, s.roulette.by);
    head = 'Casino round';
    body = `<p>${who.id === me ? "It's your bet" : `${esc(who.name)} is betting`}. Everyone gets one go, then the race carries on.</p>`;
  } else if (s.roulette) {
    const who = pl(s, s.roulette.by);
    head = who.id === me ? "You're at the roulette table" : `${esc(who.name)} is at the roulette table`;
    body = '<p>One spin decides whether they stay in the race.</p>';
  } else if (debt) {
    const to = debt.to ? (debt.to === me ? 'you' : esc(pl(s, debt.to).name)) : 'the stewards';
    if (debt.from === me) {
      head = `You owe ${to} ${num(debt.amt)}`;
      const last = !cantGamble(s, me);
      body = last
        ? `<p>You're ${num(debt.amt - p.cash)} short, more than selling and mortgaging everything would raise. Trade for it, give up, or bet your places on one roulette spin.</p>`
        : `<p>You're ${num(debt.amt - p.cash)} short. Open your places to sell grandstands or mortgage, or offer a trade. It's paid as soon as you have enough.</p>`;
      acts = btn('bust?', 'Give up') + (last ? btn('rlOpen', 'Last-chance roulette', true) : '');
    } else { head = `${esc(pl(s, debt.from).name)} owes ${to} ${num(debt.amt)}`; body = '<p>They are raising the cash.</p>'; }
  } else if (a) {
    const key = `${s.round}:${s.turn}:${a.tile}:${a.n}`;
    if (key !== bidKey) {
      bidKey = key; bidAt = performance.now();
      if (a.tile !== bids.tile || !a.by) bids = { tile: a.tile, list: [] };
      if (a.by && bids.list.at(-1) !== a.bid) bids.list.push(a.bid);
    }
    head = `${lotName(a.tile)}`;
    body = `${a.by ? `<ol class="bids">${bids.list.slice(-3).map(x => `<li>${num(x)}</li>`).join('')}</ol><p>${a.by === me ? 'You lead' : `${esc(pl(s, a.by).name)} leads`}</p>` : `<p>No bids yet. Usual price <b class="sum">${num(TILES[a.tile].price)}</b></p>`}
      <ul class="bidders">${alive(s).map(q => {
        const is = q.id === a.by ? 'leads' : a.passed.includes(q.id) ? 'passed' : 'in';
        return `<li class="${is}">${helmet(COLORS[q.color])}<span>${q.id === me ? 'You' : esc(q.name)}<small>${is === 'leads' ? 'Top bid' : is === 'passed' ? 'Passed' : 'Still in'}</small></span></li>`;
      }).join('')}</ul>`;
    if (p && !p.out) {
      if (a.by === me || a.passed.includes(me)) acts = `<p>${a.by === me ? 'Waiting to see if anyone bids higher.' : 'You passed on this one.'}</p>`;
      else acts = [10, 50, 100].map(x => `<button class="btn main" data-act="bid" data-amt="${a.bid + x}" ${p.cash < a.bid + x ? 'disabled' : ''}>Bid ${num(a.bid + x)}</button>`).join('') + btn('pass', 'Pass');
    }
  } else if (mine && p) {
    if (s.step === 'buy') {
      const price = buyFor(s, me, t.price), short = price - p.cash;
      head = lotName(c.pos);
      body = `<p>${short > 0 ? `You're ${num(short)} short. Mortgage or trade to raise it, or ${s.settings.auctions ? 'send it to auction or end your turn' : 'end your turn'}.` : t.g ? `${GROUPS[t.g].name}. Base rent ${t.rent[0]}.` : t.type === 'tyres' ? `Rent ${TYRE_RENT.slice(1).join(', ')} as you own more depots.` : 'Rent is 5 times the dice, or 12 times with both.'}</p>`;
      acts = (s.settings.auctions ? btn('skip', 'Auction', false, false, icon.gavel) : '') + btn('walkAway', s.again ? 'Skip it' : 'End turn') + btn('buy', `Buy for ${num(price)}`, true, short > 0, icon.coins);
    } else if (s.step === 'roll') {
      head = s.again ? 'Doubles! Roll again' : 'Your turn';
      if (p.gravel) {
        head = 'Stuck in the gravel';
        body = `<p>Roll a double, watch a sponsor's ad, or beat the dealer at blackjack for a free push. ${p.gravel === 1 ? `Otherwise you pay ${GRAVEL_FEE} after this roll.` : `${p.gravel} tries left.`}</p>`;
        acts = (p.tows ? btn('tow', 'Use tow pass') : btn('marshals', `Pay ${costFor(s, me, GRAVEL_FEE)}`, false, p.cash < costFor(s, me, GRAVEL_FEE))) + btn('ad', 'Watch an ad') + btn('bjStart', 'Play a hand') + btn('roll', 'Try a roll', true, false, icon.dice);
      } else acts = btn('roll', 'Roll dice', true, false, icon.dice);
    } else { head = 'Your turn'; body = '<p>Build, trade or end your turn.</p>'; acts = btn('end', 'End turn', true); }
  } else {
    head = `${esc(c.name)}'s turn`;
    body = `<p>${c.away ? 'Disconnected, so the car will drive itself.' : s.step === 'buy' ? `Deciding whether to buy ${esc(t.name)} for ${num(t.price)}.` : s.step === 'roll' ? 'About to roll.' : 'Finishing up.'}</p>`;
  }
  paint($('#prompt'), `<h2>${head}</h2>${body}<div class="acts">${acts}</div>`);
}

// Counts down the turn, or the current bid during an auction.
function renderClock() {
  const el = $('#clock');
  if (!el || !view) return;
  const a = view.phase === 'play' && view.auction, on = view.phase === 'play' && (a || clock);
  el.classList.toggle('off', !on);
  if (!on) return;
  const total = a ? BID_TIME : clock.total;
  const left = Math.max(0, a ? BID_TIME - (performance.now() - bidAt) : clock.left - (performance.now() - clock.at));
  if (!el.firstChild) el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle class="left" cx="12" cy="12" r="9" pathLength="100"/></svg><b></b><span></span>';
  const sec = Math.ceil(left / 1000);
  $('.left', el).style.strokeDashoffset = 100 - (left / total) * 100;
  $('b', el).textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  $('span', el).textContent = a ? 'to bid' : '';
  el.classList.toggle('low', left < (a ? 4000 : 10000));
}
setInterval(renderClock, 200);

// Newest first. Dice rolls and chat have their own places, so they stay out of the feed.
function feedText(text) {
  const t = TILES.find(x => x.price && text.includes(x.name));
  const plain = part => part.split(/(\d+)/).map((x, i) => (i % 2 ? `<em>${num(x)}</em>` : esc(x))).join('');
  if (!t) return plain(text);
  const at = text.indexOf(t.name);
  return `${plain(text.slice(0, at))}<span class="lotname">${badge(t)}${esc(t.name)}</span>${plain(text.slice(at + t.name.length))}`;
}
function renderFeed() {
  const s = view, el = $('#feed');
  const items = s.log.filter(l => l.k !== 'roll' && l.k !== 'chat').reverse();
  paint(el, items.map(l => {
    const p = l.p && pl(s, l.p);
    return `<li class="${l.k}" data-n="${l.n}">${p ? `${helmet(COLORS[p.color])}<b>${esc(p.name)}</b> ` : ''}${feedText(l.text)}</li>`;
  }).join(''));
  const top = items[0]?.n ?? 0;
  if (top > feedTop && feedTop && !calm) {
    for (const li of el.children) {
      if (Number(li.dataset.n) <= feedTop) break;
      li.animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'ease-out' });
    }
  }
  if (top !== feedTop) el.scrollTop = 0;
  feedTop = top;
}

// The standings, richest first. The top three get tall rows with their helmets.
function renderSeats() {
  const s = view, c = cur(s), meIn = pl(s, me) && !pl(s, me).out, el = $('#seats');
  const rank = [...s.players].sort((x, y) => x.out - y.out || y.cash - x.cash);
  const was = new Map($$('.seat', el).map(li => [li.dataset.seat, li.offsetTop]));
  paint(el, `<ol>${rank.map((p, k) => {
    const tag = p.out ? 'Retired' : p.away ? 'Away' : p.gravel ? 'Gravel' : p.id === me ? 'You' : '', col = COLORS[p.color];
    const sets = Object.keys(inGroup).map(g => [g, inGroup[g].filter(i => s.own[i]?.o === p.id).length]).filter(x => x[1]);
    const tall = k < 3;
    return `<li data-seat="${p.id}" class="seat ${tall ? 'tall' : ''} ${p === c && s.phase === 'play' ? 'turn' : ''} ${p.out ? 'out' : ''}" style="--c:${col};--on:${inkOn(col)};--n:${Math.max(7, p.name.length + (tag ? tag.length * 0.7 + 1.5 : 0))}">
      <em class="rank">${k + 1}</em>${tall ? helmet(col, 'mug') : ''}<span class="crest">${emblem(p.color)}</span>
      <div class="who"><p><b>${esc(p.name)}</b>${tag ? `<span>${tag}</span>` : ''}</p>${sets.length ? `<div class="sets">${sets.map(([g, n]) => `<i style="--c:${GROUPS[g].color}" class="${n === inGroup[g].length ? 'full' : ''}" title="${esc(GROUPS[g].name)}: ${n} of ${inGroup[g].length}">${n}</i>`).join('')}</div>` : ''}</div>
      <div class="purse"><strong>${num(p.cash)}<small>Cash</small></strong>
      ${s.phase === 'play' && meIn && !p.out && p.id !== me ? `<button class="iconbtn" data-trade="${p.id}" aria-label="Trade with ${esc(p.name)}" title="Trade">${icon.swap}</button>` : '<span class="gap"></span>'}</div>
    </li>`;
  }).join('')}</ol>`);
  // A player who gains or loses a place slides there.
  if (!calm) $$('.seat', el).forEach(li => {
    const d = (was.get(li.dataset.seat) ?? li.offsetTop) - li.offsetTop;
    if (d) li.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 600, easing: 'cubic-bezier(.3, 0, .1, 1)' });
  });
}

const sideText = x => [x.cash && num(x.cash), ...x.tiles.map(i => esc(TILES[i].name)), x.tows && 'Tow pass'].filter(Boolean).join(', ') || 'Nothing';
function renderOffers() {
  const s = view;
  paint($('#offers'), s.trades.filter(t => t.to === me || t.from === me).map(t => {
    const inbound = t.to === me, other = esc(pl(s, inbound ? t.from : t.to).name);
    return `<article><b>${inbound ? `${other} offers a trade` : `Your offer to ${other}`}</b>
      <dl><dt>You get</dt><dd>${sideText(inbound ? t.give : t.get)}</dd><dt>You give</dt><dd>${sideText(inbound ? t.get : t.give)}</dd></dl>
      <div class="acts">${inbound ? `<button class="btn main" data-answer="${t.id}" data-yes="1">Accept</button><button class="btn" data-counter="${t.id}">Counter</button><button class="btn" data-answer="${t.id}">Decline</button>` : `<button class="btn" data-answer="${t.id}">Withdraw</button>`}</div></article>`;
  }).join(''));
}

const chip = (s, i, extra = '') => {
  const t = TILES[i], o = s.own[i];
  return `<button type="button" class="chip ${o?.m ? 'mortgaged' : ''}" ${extra}>${badge(t)}<span>${esc(t.name)}</span>${o?.h ? `<em>${o.h === 5 ? 'Pits' : o.h}</em>` : ''}</button>`;
};
function renderPlaces() {
  const s = view, p = pl(s, me);
  if (!p) { paint($('#places'), ''); return; }
  const own = tilesOf(s, me).sort((a, b) => a - b);
  paint($('#places'), `<h3>Your places</h3>${own.length ? `<div class="chips">${own.map(i => chip(s, i, `data-tile="${i}"`)).join('')}</div>` : '<p class="fine">Nothing yet. Land on an unowned place to buy it.</p>'}${p.tows ? `<p class="fine">Tow passes: ${p.tows}</p>` : ''}`);
}

// ---------- Direct messages ----------
// /msg Name message reaches only that player. The host passes it to the two of you and keeps no copy.
let dms = [];
function gotDm(m) {
  if (!view) return;
  const last = view.log.filter(l => l.k === 'chat').at(-1)?.n ?? -1;
  dms.push({ ...m, after: last });
  if (dms.length > 100) dms.shift();
  const log = $('#log');
  if (log) renderLog(true);
  const tab = $('aside .tabs [data-tab=talk]');
  if (m.from !== me && tab && $('aside').dataset.tab !== 'talk') tab.classList.add('new');
  if (m.from !== me) { const f = pl(view, m.from); toast(`Message from ${f?.name ?? 'a player'}`); }
}
// Who a /msg is for: the longest player name it starts with.
const dmPeople = () => (view?.players ?? []).filter(p => p.id !== me && !p.bot && !p.out);
function dmTarget(text) {
  return dmPeople().filter(p => text.startsWith(`/msg ${p.name} `) || text === `/msg ${p.name}`).sort((a, b) => b.name.length - a.name.length)[0] ?? null;
}
let mention = null;
function hideMention() { mention?.remove(); mention = null; }
function showMention(box) {
  const typed = box.value.slice(5).toLowerCase();
  const list = dmPeople().filter(p => p.name.toLowerCase().startsWith(typed.trim()));
  hideMention();
  if (!list.length) return;
  mention = document.createElement('ul');
  mention.className = 'mention'; mention.setAttribute('role', 'listbox'); mention.setAttribute('aria-label', 'Message who');
  mention.innerHTML = list.map(p => `<li><button type="button" role="option" data-dm="${esc(p.id)}">${helmet(COLORS[p.color])}<span>${esc(p.name)}</span>${p.away ? '<small>Away</small>' : ''}</button></li>`).join('');
  box.closest('form').append(mention);
}
document.addEventListener('input', e => {
  if (e.target.closest?.('#chat')) {
    const v = e.target.value;
    if (/^\/msg /i.test(v) && !dmTarget(v)) showMention(e.target); else hideMention();
  }
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-dm]');
  if (b) { const p = pl(view, b.dataset.dm), box = $('#chat input'); box.value = `/msg ${p.name} `; hideMention(); box.focus(); return; }
  if (mention && !e.target.closest('#chat')) hideMention();
});

// ---------- Race control activity (full admins only) ----------
let feedBox = null;
function seenToast(n) {
  const s = room?.state ?? view, name = id => (id === me ? 'You' : pl(s, id)?.name ?? 'Someone');
  const def = PRANKS[n.k];
  if (!def) return;
  const to = n.to === 'all' ? 'everyone' : n.to === n.from ? 'themselves' : n.to === me ? 'you' : name(n.to);
  const text = def.group === 'Sounds' ? `${name(n.from)} played ${def.name} for ${to}` : `${name(n.from)} showed ${to} ${def.name}`;
  feedBox ||= Object.assign(document.createElement('div'), { className: 'spy', popover: 'manual' });
  if (!feedBox.isConnected) document.body.append(feedBox);
  const el = Object.assign(document.createElement('p'), { textContent: text });
  feedBox.append(el);
  // Prank screens are popovers too; showing this one again puts it back on top of them.
  try { if (feedBox.matches(':popover-open')) feedBox.hidePopover(); feedBox.showPopover(); } catch { /* older browsers: a plain fixed layer */ }
  while (feedBox.children.length > 4) feedBox.firstChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.remove(); if (!feedBox.children.length) try { feedBox.hidePopover(); } catch { /* not open */ } }, 300); }, 4500);
}

// On a phone the standings, places and chat share one space under the board, one tab at a time.
let chatSeen = -1;
document.addEventListener('click', e => {
  const t = e.target.closest('.tabs [data-tab]'); if (!t) return;
  const aside = t.closest('aside'); aside.dataset.tab = t.dataset.tab;
  aside.querySelectorAll('.tabs [data-tab]').forEach(b => b.setAttribute('aria-selected', b === t));
  if (t.dataset.tab === 'talk') { t.classList.remove('new'); const log = $('#log'); log.scrollTop = log.scrollHeight; }
});
function renderLog(atEnd) {
  const el = $('#log'), s = view;
  const said = s.log.filter(l => l.k === 'chat').length, tab = $('aside .tabs [data-tab=talk]');
  if (tab && chatSeen >= 0 && said > chatSeen && $('aside').dataset.tab !== 'talk') tab.classList.add('new');
  chatSeen = said;
  const chats = s.log.filter(l => l.k === 'chat'), who = id => pl(s, id);
  const dmLine = d => { const f = who(d.from), t = who(d.to);
    return `<p class="dm"><span class="dm-tag">${d.from === me ? `To ${esc(t?.name ?? 'them')}` : `From ${esc(f?.name ?? 'them')}`}</span> ${esc(d.m)}</p>`; };
  // Each DM sits after the chat line that was newest when it arrived.
  const lines = [...dms.filter(d => d.after < 0).map(dmLine)];
  for (const l of chats) {
    const p = pl(s, l.p);
    lines.push(`<p><b style="--c:${COLORS[p?.color ?? 0]}">${esc(p?.name ?? 'Rookie')}</b> ${esc(l.text)}</p>`, ...dms.filter(d => d.after === l.n).map(dmLine));
  }
  paint(el, lines.join('') || '<p class="fine">No messages yet. Type /msg to message one player.</p>');
  if (atEnd) el.scrollTop = el.scrollHeight;
}

// ---------- Dialogs ----------

const closeBtn = `<button class="iconbtn close" data-do="close" aria-label="Close">${icon.close}</button>`;
function open(html) {
  paint(dialog, html);
  if (!dialog.open) dialog.showModal();
  $$('.picked').forEach(el => el.classList.remove('picked'));
  const tile = openTile !== null && innerWidth > 940 && $(`.board [data-tile="${openTile}"]`);
  dialog.classList.toggle('beside', Boolean(tile));
  dialog.style.left = dialog.style.top = '';
  if (!tile) return;
  // A place's card opens next to its space, so the rest of the board stays in view.
  tile.classList.add('picked');
  const t = tile.getBoundingClientRect(), w = dialog.offsetWidth, h = dialog.offsetHeight, gap = 12;
  const side = ['top', 'right', 'bottom', 'left'].find(k => tile.classList.contains(k));
  const x = side === 'left' ? t.right + gap : side === 'right' ? t.left - w - gap : t.left + t.width / 2 - w / 2;
  const y = side === 'top' ? t.bottom + gap : side === 'bottom' ? t.top - h - gap : t.top + t.height / 2 - h / 2;
  dialog.style.left = `${Math.max(12, Math.min(x, innerWidth - w - 12))}px`;
  dialog.style.top = `${Math.max(12, Math.min(y, innerHeight - h - 12))}px`;
}
dialog.addEventListener('close', () => $$('.picked').forEach(el => el.classList.remove('picked')));

const ABOUT = {
  home: `Collect ${PASS_PAY} each time you pass, or ${LAND_PAY} for landing here exactly.`,
  radio: 'A message from your team. It could be money, a bill or a change of plan.',
  stewards: 'The stewards fine you 150. With the podium prize on, it goes into the pot.',
  gravel: `Just passing is safe. If you're stuck here, roll a double, pay ${GRAVEL_FEE} or use a tow pass to leave.`,
  podium: 'With the podium prize on, land here to win all the fines and fees paid so far.',
  spin: 'You lose the rear end and slide straight into the gravel.',
};

function showTile(i) {
  openTile = i;
  const s = view, t = TILES[i], o = s.own[i], g = t.g && GROUPS[t.g], mine = o?.o === me && s.phase === 'play' && !pl(s, me).out;
  let rows = '';
  if (t.type === 'lot') rows = t.rent.map((r, h) => `<tr class="${o && o.h === h ? 'now' : ''}"><th>${['No stands', '1 grandstand', '2 grandstands', '3 grandstands', '4 grandstands', 'Pit complex'][h]}</th><td>${num(r)}</td></tr>`).join('');
  if (t.type === 'tyres') rows = [1, 2, 3, 4].map(n => `<tr><th>${n} ${n > 1 ? 'depots' : 'depot'}</th><td>${TYRE_RENT[n]}</td></tr>`).join('');
  if (t.type === 'lab') rows = '<tr><th>One lab</th><td>5 × dice</td></tr><tr><th>Both labs</th><td>12 × dice</td></tr>';
  const act = (k, label, why) => `<div><button class="btn" data-act="${k}" data-i="${i}" ${why ? 'disabled' : ''}>${label}</button>${why ? `<small>${why}</small>` : ''}</div>`;
  let acts = '';
  if (mine) {
    if (g) acts += act('build', `${o.h === 4 ? 'Build pit complex' : 'Build grandstand'} for ${costFor(s, me, g.build)}`, cantBuild(s, me, i));
    if (o.h) acts += act('sell', `Sell one for ${g.build / 2}`, cantSell(s, me, i));
    if (o.m) acts += act('redeem', `Redeem for ${costFor(s, me, redeemCost(i))}`, pl(s, me).cash < costFor(s, me, redeemCost(i)) ? 'Not enough cash.' : null);
    else if (!o.h) acts += act('mortgage', `Mortgage for ${mortgageValue(i)}`, cantMortgage(s, me, i));
  }
  open(`${closeBtn}<div class="deed"><div class="deedhead">${badge(t)}<div><h2>${esc(t.name)}</h2><p>${g ? g.name : t.price ? (t.type === 'tyres' ? 'Tyre depot' : 'Team lab') : ''}</p></div></div>
    ${t.g ? trackMap(t) : ''}${t.price ? `<p>${o ? `Owned by <b>${esc(pl(s, o.o).name)}</b>${o.m ? ', mortgaged' : t.type === 'lab' ? '' : `. Rent right now: <b>${num(rentFor(s, i))}</b>`}` : `For sale at <b>${num(t.price)}</b>`}</p>
    <table>${rows}</table>${g ? `<p class="fine">Own all ${inGroup[t.g].length} for double base rent and to build.${g.street ? ' This is a street circuit, so the weather changes its rent.' : ''}</p>` : ''}` : `<p>${ABOUT[t.type]}</p>`}
    <div class="deedacts">${acts}</div></div>`);
}

function showHelp() {
  openTile = null;
  open(`${closeBtn}<h2>How to play</h2><ul class="help">
    <li><b>Roll and race.</b> Land on an unowned place to buy it, send it to auction, or end your turn and leave it for later. Roll a double and you go again, but three in a row puts you in the gravel. To get out, roll a double, pay the marshals, watch a sponsor's ad, or beat the dealer at blackjack (lose the hand and you sit the turn out).</li>
    <li><b>Charge rent.</b> Others pay you when they land on your places. Own a whole set and the base rent doubles.</li>
    <li><b>Build.</b> With a full set, add up to four grandstands and then a pit complex. Select any of your places to build, sell or mortgage.</li>
    <li><b>Watch the weather.</b> It changes every round. On a dry track, street circuits (Night, City and Park Streets) charge 50% more and tyre depots charge half. On a wet track, tyre depots charge double and street circuits half.</li>
    <li><b>Trade.</b> Use the arrows next to a player to swap places, cash or tow passes at any time.</li>
    <li><b>Stay in the race.</b> If you can't pay a debt, you retire. The last one racing wins, or the richest when the rounds run out.</li>
    <li><b>Casino round.</b> Type G-A-M-B-L-E (or say "gamble" in chat) to call a vote, as often as you like. If most players agree, everyone gets one bet with cash or places at the normal odds: win and you keep your stake and collect the winnings, miss and the bank keeps the cash and the places go back on sale. Then the race carries on where it stopped.</li>
    <li><b>Blackjack table.</b> Type B-L-A-C-K-J-A-C-K (or say "blackjack" in chat) to bet your cash against the dealer as often as you like, while everyone watches. Win and you can deal again or walk away with it; lose and the table closes. A natural 21 pays 3 to 2, and a tie goes to the dealer.</li>
    <li><b>Last-chance roulette.</b> Whenever a debt is more than selling and mortgaging everything would raise, you can bet your places on one spin. Your stake times the bet's odds must cover what you're short. Land it and the bank pays the debt, leaves you ${RL_PRIZE} and takes the staked places back on sale. Miss and you're out, just as if you gave up.</li></ul><p class="fine credit">Circuit maps by Tomislav Bacinger. Icons by Phosphor. Both MIT licensed. Team names, emblems and the radio sound belong to their owners. Made for private play; not linked to Formula 1 or any team.</p>`);
}

function startTrade(to, give = { cash: 0, tows: 0, tiles: [] }, get = { cash: 0, tows: 0, tiles: [] }, replaces = null) {
  openTile = null;
  draft = { to, give: structuredClone(give), get: structuredClone(get), replaces };
  showTrade();
}
function showTrade() {
  const s = view, q = pl(s, draft.to), p = pl(s, me);
  const side = (k, who, title) => {
    const x = draft[k], own = tilesOf(s, who.id).sort((a, b) => a - b);
    return `<section><h3>${title}</h3><label>Cash <input type="number" inputmode="numeric" min="0" max="${who.cash}" step="10" value="${x.cash}" data-cash="${k}"></label><small>Has ${num(who.cash)}</small>
      <div class="chips">${own.map(i => {
        const built = TILES[i].g && inGroup[TILES[i].g].some(j => s.own[j]?.h);
        return chip(s, i, `data-side="${k}" data-pick="${i}" aria-pressed="${x.tiles.includes(i)}" ${built ? 'disabled title="Sell the grandstands first"' : ''}`);
      }).join('') || '<p class="fine">No places</p>'}
      ${who.tows ? `<button type="button" class="chip" data-side="${k}" data-tow aria-pressed="${x.tows > 0}">Tow pass</button>` : ''}</div></section>`;
  };
  open(`${closeBtn}<h2>Trade with ${esc(q.name)}</h2><div class="trade">${side('give', p, 'You give')}${side('get', q, 'You get')}</div><button class="btn main" data-do="offer">Send offer</button>`);
}

function confirmBox(text, label, go) {
  openTile = null;
  open(`<h2>${text}</h2><div class="acts"><button class="btn main" data-do="yes">${label}</button><button class="btn" data-do="close">Cancel</button></div>`);
  confirmBox.go = go;
}

// ---------- Input ----------

const send = a => room?.send(a);
const DO = {
  leave,
  'leave?': () => (view.phase === 'over' ? leave() : confirmBox('Leave this game?', 'Leave', leave)),
  reload: () => location.reload(),
  close: () => dialog.close(),
  help: showHelp,
  rules: () => { openTile = null; open(`${closeBtn}<h2>House rules</h2>${rulesList(view, view.hostId === me)}${view.hostId === me ? '' : '<p class="fine">The leader sets these.</p>'}`); },
  yes: () => { dialog.close(); confirmBox.go(); },
  volume() { const open = $('.vol').classList.toggle('open'); $('[data-do="volume"]').setAttribute('aria-expanded', open); },
  mute() { if (sound.on) setVolume({ on: false }); else turnSoundOn(); soundButton(); sfx('coin'); },
  louder() { if (sound.on) setVolume({ vol: Math.min(100, sound.vol + 10) }); else turnSoundOn(); soundButton(); sfx('coin'); },
  copy: () => navigator.clipboard.writeText(location.href).then(() => toast('Invite link copied'), () => toast(location.href)),
  offer() {
    if (draft.replaces) send({ t: 'answer', id: draft.replaces });
    send({ t: 'offer', to: draft.to, give: draft.give, get: draft.get });
    dialog.close();
  },
};

document.addEventListener('click', e => {
  if (!e.target.closest('.vol') && $('.vol.open')) DO.volume();
  if (e.target === dialog) { dialog.close(); return; }
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.do) DO[d.do]();
  else if (d.act === 'ad') { const src = nextAd(); send({ t: 'adStart', src }); playAd(src, ok => send({ t: 'adDone', skip: !ok })); }
  else if (d.act === 'bust?') confirmBox('Give up and leave the game to the others?', 'Give up', () => send({ t: 'bust' }));
  else if (d.act) {
    if (busy && !view?.auction && screen === 'game') return;
    const a = { t: d.act };
    if (d.id) a.id = d.id;
    for (const k of ['i', 'c', 'amt']) if (d[k]) a[k] = Number(d[k]);
    send(a);
  } else if (d.pick) {
    const list = draft[d.side].tiles, i = Number(d.pick), at = list.indexOf(i);
    at < 0 ? list.push(i) : list.splice(at, 1);
    b.setAttribute('aria-pressed', at < 0);
  } else if ('tow' in d) { const x = draft[d.side]; x.tows = x.tows ? 0 : 1; b.setAttribute('aria-pressed', x.tows > 0); }
  else if (d.tile) showTile(Number(d.tile));
  else if (d.trade) startTrade(d.trade);
  else if (d.answer) send({ t: 'answer', id: Number(d.answer), yes: Boolean(d.yes) });
  else if (d.counter) { const t = view.trades.find(x => x.id === Number(d.counter)); if (t) startTrade(t.from, t.get, t.give, t.id); }
});
// The stretch between the handle and the pointer lights up, so you can see where a click would set the volume.
document.addEventListener('pointermove', e => {
  const bar = e.target.closest?.('[data-volume]');
  if (!bar || e.pointerType !== 'mouse') { $('[data-volume].aim')?.classList.remove('aim'); return; }
  const r = bar.getBoundingClientRect(), handle = 16;
  bar.style.setProperty('--p', Math.max(0, Math.min(1, (e.clientX - r.left - handle / 2) / (r.width - handle))).toFixed(2));
  bar.classList.add('aim');
});
document.addEventListener('input', e => {
  if ('volume' in e.target.dataset) { setVolume({ on: true, vol: Number(e.target.value) }); soundButton(); return; }
  const k = e.target.dataset.cash;
  if (k) draft[k].cash = Math.max(0, Math.floor(Number(e.target.value) || 0));
});
document.addEventListener('change', e => {
  // Let go of the handle and a short sound plays at the new volume.
  if ('volume' in e.target.dataset) { sfx('coin'); return; }
  if (e.target.name === 'color') { pick.color = Number(e.target.value); showPick(); }
  const k = e.target.dataset.rule;
  if (k) send({ t: 'settings', k, v: JSON.parse(e.target.value) });
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'join') {
    pick = { name: $('#name').value.trim().slice(0, 14), color: Number(new FormData(e.target).get('color') ?? 0) };
    if (!pick.name) { toast('Enter your name first'); return; }
    keep.set('box-name', pick.name);
    keep.set('box-color', pick.color);
    status = e.submitter?.value === 'solo' ? 'solo' : '';
    join({ solo: status === 'solo' });
  } else if (e.target.id === 'chat') {
    const box = $('input', e.target), text = box.value;
    hideMention();
    // Typed into chat, ADMIN unlocks race control instead of being sent (handy on a phone).
    if (text.trim() === 'ADMIN') { box.value = ''; unlockLite(); return; }
    if (/^\/msg\b/i.test(text)) {
      const to = dmTarget(text);
      if (!to) { toast('Pick who to message from the list'); showMention(box); return; }
      const body = text.slice(`/msg ${to.name} `.length).trim();
      if (!body) { toast(`Type a message for ${to.name}`); return; }
      room?.dm(to.id, body);
      box.value = `/msg ${to.name} `;
      return;
    }
    if (text.trim()) send({ t: 'chat', m: text });
    box.value = '';
  }
});
dialog.addEventListener('close', () => { openTile = null; });
addEventListener('pagehide', () => room?.close());
addEventListener('hashchange', () => { if (room) { room.close(); room = null; } rc?.remove(); rc = null; keep.drop('box', 'sessionStorage'); view = null; renderHome(); });
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });

// A refresh puts you straight back in your seat.
const saved = store.get();
if (saved && saved.room === roomId()) {
  pick = { name: saved.name, color: saved.color };
  status = saved.solo ? 'solo' : '';
  join({ solo: saved.solo, resume: saved });
} else renderHome();
