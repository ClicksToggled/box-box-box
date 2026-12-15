// The last-chance roulette screen: a lit wooden wheel over a dark table, with the player's places as chips
// in the tray. It knows nothing about the game: it is given the player's places and debt, asks
// decide(bet, places) for the pocket and reports the result. Spectators get the same table, hands off.
import { ORDER, BETS, colourOf, payout, justEnough } from './roulette.js';
import { helmet, sound, setVolume } from './art.js';
import { tableSound as sfx } from './roulette-sound.js';
import { waves } from './roulette-waves.js';

const num = n => Math.round(n).toLocaleString('en');
const short = n => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1).replace('.0', '')}k` : `${n}`);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const $ = (q, el) => el.querySelector(q);
const pct = x => `${(x * 100).toFixed(1).replace('.0', '')}%`;

// A spring with Apple's two dials: damping ratio (1 settles without overshoot, lower bounces) and response, roughly
// how many seconds it takes to get there. It starts from the current value and speed, so it can be stopped and
// restarted at any moment without a jump. done resolves true when it settles, false if stopped.
function spring(x, to, v, { damping = 1, response = .35 } = {}, set) {
  const k = (2 * Math.PI / response) ** 2, c = (4 * Math.PI * damping) / response;
  let raf = 0, last = performance.now(), finish;
  const done = new Promise(res => { finish = res; });
  const step = now => {
    let dt = Math.min(.05, (now - last) / 1000); last = now;
    const n = Math.max(1, Math.ceil(dt / .004)); dt /= n;
    for (let i = 0; i < n; i++) { v += (-k * (x - to) - c * v) * dt; x += v * dt; }
    if (Math.abs(x - to) < .1 && Math.abs(v) < 1) { set(to); finish(true); return; }
    set(x); raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return { done, stop() { cancelAnimationFrame(raf); finish(false); } };
}

// ---------- The wheel: polished wooden bowl, painted pockets, brass turret ----------
const C = 210, STEP = 360 / 37;
const pt = (r, a) => { const t = (a * Math.PI) / 180; return [C + r * Math.sin(t), C - r * Math.cos(t)].map(v => v.toFixed(2)); };
const arc = (r1, r2, a1, a2) => { const [p, q, s, t] = [pt(r2, a1), pt(r2, a2), pt(r1, a2), pt(r1, a1)]; return `M${p}A${r2} ${r2} 0 0 1 ${q}L${s}A${r1} ${r1} 0 0 0 ${t}Z`; };
const INK = { red: '#C3203A', black: '#141416', green: '#1F7A45' };

function wheelSVG() {
  const pockets = ORDER.map((n, k) => {
    const a1 = k * STEP - STEP / 2, a2 = a1 + STEP, c = colourOf(n), [x, y] = pt(166.5, k * STEP);
    return `<g data-n="${n}"><path d="${arc(152, 180, a1, a2)}" fill="${INK[c]}"/><path class="rl-floor" d="${arc(124, 152, a1, a2)}" fill="#1A0C07"/>
      <text x="${x}" y="${y}" transform="rotate(${(k * STEP).toFixed(2)} ${x} ${y})">${n}</text></g>`;
  }).join('');
  const frets = ORDER.map((_, k) => { const a = k * STEP - STEP / 2, [x1, y1] = pt(124, a), [x2, y2] = pt(152, a); return `M${x1} ${y1}L${x2} ${y2}`; }).join('');
  const grain = Array.from({ length: 16 }, (_, k) => { const [x1, y1] = pt(40, k * 22.5), [x2, y2] = pt(122, k * 22.5); return `M${x1} ${y1}L${x2} ${y2}`; }).join('');
  const studs = Array.from({ length: 8 }, (_, k) => { const a = k * 45 + 22.5, [x, y] = pt(187, a); return `<rect x="${(x - 3).toFixed(2)}" y="${(y - 6).toFixed(2)}" width="6" height="12" rx="2" fill="url(#rl-brass)" transform="rotate(${a} ${x} ${y})"/>`; }).join('');
  const arms = [0, 90, 180, 270].map(a => `<g transform="rotate(${a} ${C} ${C})"><rect x="${C - 3.5}" y="${C - 46}" width="7" height="34" rx="3.5" fill="url(#rl-brass)"/><circle cx="${C}" cy="${C - 48}" r="7" fill="url(#rl-knob)"/></g>`).join('');
  return `<svg class="rl-svg" viewBox="0 0 420 420" role="img" aria-label="Roulette wheel">
    <defs>
      <radialGradient id="rl-rim" r=".5"><stop offset=".86" stop-color="#2B120A"/><stop offset=".9" stop-color="#8A4426"/><stop offset=".95" stop-color="#6A2F18"/><stop offset="1" stop-color="#2A1209"/></radialGradient>
      <radialGradient id="rl-bowl" r=".5"><stop offset="0" stop-color="#7A3C22"/><stop offset=".7" stop-color="#4E2414"/><stop offset="1" stop-color="#2E140B"/></radialGradient>
      <radialGradient id="rl-dome" cx=".38" cy=".34" r=".7"><stop offset="0" stop-color="#FFF4D6"/><stop offset=".35" stop-color="#E3B04B"/><stop offset=".75" stop-color="#8A5A1C"/><stop offset="1" stop-color="#3A2408"/></radialGradient>
      <radialGradient id="rl-knob" cx=".35" cy=".35" r=".7"><stop offset="0" stop-color="#FFF4D6"/><stop offset=".6" stop-color="#C9923A"/><stop offset="1" stop-color="#4A2E0C"/></radialGradient>
      <linearGradient id="rl-brass" x1="0" x2="1"><stop offset="0" stop-color="#8A5A1C"/><stop offset=".45" stop-color="#FCE2A4"/><stop offset="1" stop-color="#8A5A1C"/></linearGradient>
      <linearGradient id="rl-sheen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD9A8" stop-opacity=".32"/><stop offset=".5" stop-color="#FFD9A8" stop-opacity="0"/></linearGradient>
    </defs>
    <circle cx="${C}" cy="${C}" r="209" fill="url(#rl-rim)"/>
    <circle cx="${C}" cy="${C}" r="192" fill="#1E0C07"/>
    <circle class="rl-track" cx="${C}" cy="${C}" r="187" fill="none" stroke="#6B321D" stroke-width="10"/>${studs}
    <g class="rl-rotor">${pockets}
      <path d="${frets}" stroke="#E3B04B" stroke-width="1.4"/>
      <circle cx="${C}" cy="${C}" r="180" fill="none" stroke="#E3B04B" stroke-opacity=".7" stroke-width="1.5"/>
      <circle cx="${C}" cy="${C}" r="152" fill="none" stroke="#E3B04B" stroke-opacity=".45" stroke-width="1"/>
      <circle cx="${C}" cy="${C}" r="124" fill="url(#rl-bowl)"/>
      <path d="${grain}" stroke="#F0BE8E" stroke-opacity=".2" stroke-width="1.2"/>
      <circle cx="${C}" cy="${C}" r="40" fill="#2A1209"/>
      ${arms}<circle cx="${C}" cy="${C}" r="22" fill="url(#rl-dome)"/><circle cx="${C}" cy="${C}" r="7" fill="url(#rl-knob)"/></g>
    <circle cx="${C}" cy="${C}" r="209" fill="url(#rl-sheen)" pointer-events="none"/>
    <g class="rl-orbit"><circle class="rl-ball" cx="${C}" cy="${C - 187}" r="7"/></g>
  </svg>`;
}

// ---------- The table ----------
// Each bet has a place on the wide table (--c, --r) and on the tall phone table (--pc, --pr).
function cells() {
  const out = [];
  const cell = (bet, label, cls, c, r, pc, pr, span = 1, pspan = 1) => out.push(`<button type="button" class="rl-cell ${cls}" data-bet="${bet}" aria-pressed="false"
    style="--c:${c} / span ${span};--r:${r};--pc:${pc} / span ${pspan};--pr:${pr}" aria-label="${esc(BETS[bet].name)}"><span>${label}</span></button>`);
  out.push(`<button type="button" class="rl-cell green" data-bet="n0" aria-pressed="false" style="--c:1;--r:1 / span 3;--pc:1 / span 3;--pr:1" aria-label="Number 0"><span>0</span></button>`);
  for (let n = 1; n <= 36; n++) cell(`n${n}`, n, colourOf(n), Math.ceil(n / 3) + 1, 3 - ((n - 1) % 3), ((n - 1) % 3) + 1, Math.ceil(n / 3) + 1);
  ['c1', 'c2', 'c3'].forEach((b, i) => cell(b, '2:1', 'out', 14, 3 - i, i + 1, 14));
  ['d1', 'd2', 'd3'].forEach((b, i) => cell(b, ['1st 12', '2nd 12', '3rd 12'][i], 'out', 2 + i * 4, 4, i + 1, 15, 4));
  [['low', '1 to 18'], ['even', 'Even'], ['red', '<i class="dot red"></i>Red'], ['black', '<i class="dot black"></i>Black'], ['odd', 'Odd'], ['high', '19 to 36']]
    .forEach(([b, l], i) => cell(b, l, `out ${b}`, 2 + i * 2, 5, (i % 3) + 1, 16 + Math.floor(i / 3), 2));
  return out.join('');
}

// opts: { debt: { to, amt, why }, cash, places: [{ i, name, color, value, note }], watchers: [{ name, color }],
//         history: [n], view: null | { name, bet, stake: [i] } for a spectator, decide(bet, stake) -> Promise<n>,
//         prize: in the game a win pays the debt off and leaves this much, whatever the bet (the prototype pays the odds),
//         until: the time the bet must be placed by, onLeave(), onDone({ n, won, paid }) }
// casino: true for the casino round, where there's no debt, cash can go on the table too and a win pays the odds.
// Returns { el, spin(n), show(bet, stake, cash), close() }.
// Cash chips: each tap puts that much of your cash on the bet.
const CASH_CHIPS = [[10, '#E9E4DA'], [50, '#C3203A'], [100, '#1E84BF'], [500, '#2A2A30']];
const cashInk = v => (CASH_CHIPS.findLast(([d]) => d <= v) ?? CASH_CHIPS[0])[1];
export function roulette(opts) {
  const spectator = !!opts.view, places = opts.places, casino = !!opts.casino;
  let bet = opts.view?.bet ?? null, stake = new Set(opts.view?.stake ?? []), cashIn = opts.view?.cash ?? 0, busy = false;
  const debt = opts.debt ?? { to: '', amt: 0 };
  const owe = debt.amt, gap = Math.max(0, owe - opts.cash), to = esc(debt.to);
  const who = spectator ? esc(opts.view.name) : 'You';
  const name = casino ? 'Casino round' : 'Last-chance roulette';
  const dlg = document.createElement('dialog');
  dlg.className = `rl${spectator ? ' rl-watching' : ''}${casino ? ' rl-casino' : ''}`;
  dlg.setAttribute('aria-label', name);
  dlg.innerHTML = `
  <header class="rl-top">
    ${spectator ? '<span></span>' : `<button type="button" class="rl-back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>${casino ? 'Sit this one out' : 'Raise the cash another way'}</button>`}
    <div class="rl-title"><h2>${name}</h2><p>${casino ? (spectator ? `${who} is placing a bet${opts.turnNote ? ` · ${esc(opts.turnNote)}` : ''}` : `Your bet${opts.turnNote ? ` · ${esc(opts.turnNote)}` : ''}`) : spectator ? `${who} owes ${to} ${num(owe)} and is betting places on one spin` : `You owe ${to} ${num(owe)}${debt.why ? ` ${esc(debt.why)}` : ''}`}<span class="rl-left"></span></p></div>
    <div class="rl-crowd"><button type="button" class="rl-mute" aria-pressed="${!sound.on}" aria-label="Table sounds"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path class="on" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/><path class="off" d="M17 9l5 6M22 9l-5 6"/></svg></button><ul>${opts.watchers.map(w => `<li title="${esc(w.name)}">${helmet(w.color)}</li>`).join('')}</ul><span>${opts.watchers.length} watching</span></div>
  </header>

  <aside class="rl-card rl-bet-card" aria-label="${spectator ? `${who}'s bet` : 'Your bet'}">
    <p class="rl-label">${spectator ? `${who}'s bet` : 'Your bet'}</p>
    <p class="rl-bet"></p>
    <div class="rl-pills"><p><span>Chance</span><b class="rl-chance">–</b></p><p><span>Pays</span><b class="rl-pays">–</b></p></div>
  </aside>

  <section class="rl-stage" aria-label="Wheel">
    <ol class="rl-marks" aria-label="Last spins">${opts.history.slice(-10).map(n => `<li class="${colourOf(n)}">${n}</li>`).join('')}</ol>
    <div class="rl-wheel">${wheelSVG()}</div>
  </section>

  <aside class="rl-card rl-side" aria-label="At the table">
    <p class="rl-label">At the table</p>
    <ul class="rl-people">${opts.watchers.map(w => `<li>${helmet(w.color)}<span>${esc(w.name)}</span><small>${w.note ?? ((w.owed ?? w.name === debt.to) && !casino ? `Owed ${num(owe)}` : 'Watching')}</small></li>`).join('')}</ul>
  </aside>

  <section class="rl-table" aria-label="Bets"><div class="rl-grid" role="group" aria-label="Bets">${cells()}</div></section>

  <footer class="rl-tray">
    <dl class="rl-sums">
      ${casino ? `<div><dt>Cash</dt><dd class="rl-cashv">${num(opts.cash)}</dd></div><div class="on"><dt>On the table</dt><dd class="rl-stakev">0</dd></div><div class="short win"><dt>A win pays</dt><dd class="rl-winv">–</dd></div>`
      : `<div><dt>Cash</dt><dd>${num(opts.cash)}</dd></div><div><dt>${spectator ? 'Owes' : 'You owe'}</dt><dd>${num(owe)}</dd></div>
      <div class="short"><dt>Short</dt><dd>${num(gap)}</dd></div><div class="on"><dt>On the table</dt><dd class="rl-stakev">0</dd></div>`}
    </dl>
    <div class="rl-rack">
      ${spectator ? '' : `<button type="button" class="rl-mini" data-q="none" aria-label="Take every chip back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></svg></button>`}
      ${casino && !spectator ? `<div class="rl-cash" role="group" aria-label="Cash chips">${CASH_CHIPS.map(([d, c]) => `<button type="button" class="rl-cashchip" data-cash="${d}" aria-label="Bet ${d} cash"><span class="chip" style="--c:${c}"><b>${d}</b></span></button>`).join('')}</div>` : ''}
      <ul class="rl-chips" aria-label="${spectator ? `${who}'s places` : 'Your places'}">${places.map(p => `<li><button type="button" class="rl-place" data-i="${p.i}" aria-pressed="false" ${spectator ? 'disabled' : ''} aria-label="${esc(p.name)}, ${num(p.value)}${p.note ? `, ${esc(p.note)}` : ''}">
        <span class="chip" style="--c:${p.color}"><b>${short(p.value)}</b></span><span class="rl-pname">${esc(p.name)}</span></button></li>`).join('')}</ul>
      ${spectator ? '' : `<div class="rl-quick">${casino ? '' : '<button type="button" data-q="enough">Just enough</button>'}<button type="button" data-q="all">All in</button></div>`}
    </div>
    ${spectator ? '<p class="rl-wait">Waiting for the spin</p>' : '<button type="button" class="rl-go" disabled>Spin</button>'}
  </footer>
  <div class="rl-result" hidden><div class="rl-ticket"><p class="rl-pocket"></p><h2></h2><p class="rl-detail"></p><div class="rl-acts"></div></div></div>`;
  document.body.append(dlg);

  const valueOf = () => places.filter(p => stake.has(p.i)).reduce((s, p) => s + p.value, 0) + cashIn;
  const winOf = (b, v) => v * (BETS[b].back - 1);
  // What a winning spin pays: the odds in the prototype, or the debt plus a fixed prize in the game.
  const payFor = (b, v) => { if (casino) return winOf(b, v); const odds = payout(b, v); return opts.prize == null || odds < gap ? odds : gap + opts.prize; };
  const grid = $('.rl-grid', dlg);
  function update() {
    const v = valueOf(), b = bet && BETS[bet], pay = b ? payFor(bet, v) : 0, odds = b ? payout(bet, v) : 0;
    dlg.querySelectorAll('.rl-place').forEach(x => x.setAttribute('aria-pressed', stake.has(+x.dataset.i)));
    dlg.classList.toggle('rl-staked', v > 0);
    grid.querySelectorAll('.rl-cell').forEach(c => {
      const on = c.dataset.bet === bet, one = BETS[c.dataset.bet].nums;
      c.setAttribute('aria-pressed', on);
      c.classList.toggle('lit', !!b && one.length === 1 && b.nums.includes(one[0]));
      $('.rl-stack', c)?.remove();
      if (on && v) c.insertAdjacentHTML('beforeend', `<span class="rl-stack" aria-hidden="true">${stackInk().map(ink => `<span class="chip" style="--c:${ink}"></span>`).join('')}<b>${short(v)}</b></span>`);
    });
    $('.rl-bet', dlg).textContent = b ? b.name : spectator ? 'No bet yet' : 'Pick a bet';
    $('.rl-chance', dlg).textContent = b ? pct(b.chance) : '–';
    $('.rl-pays', dlg).textContent = b ? `${b.back}×` : '–';
    $('.rl-stakev', dlg).textContent = num(v);
    if (casino) {
      $('.rl-winv', dlg).textContent = b && v ? num(winOf(bet, v)) : '–';
      const cv = $('.rl-cashv', dlg); if (cv) cv.textContent = num(opts.cash - cashIn);
      dlg.querySelectorAll('.rl-cashchip').forEach(x => { x.disabled = busy || cashIn + +x.dataset.cash > opts.cash; });
    }
    if (spectator) return;
    const go = $('.rl-go', dlg);
    const reason = !b ? 'Tap a number or an outside bet on the table.' : casino ? (!v ? 'Tap your cash chips or places to put them on the table.' : '') : !stake.size ? 'Tap your places in the tray to put them on the table.' : odds < gap ? `At ${b.back}× that stake covers ${num(odds)}, ${num(gap - odds)} short of your debt. Add a place or take a longer shot.` : '';
    go.disabled = !!reason || busy;
    go.textContent = reason ? 'Spin' : casino ? `Spin to win ${num(pay)}` : `Spin for ${num(pay)}`;
    go.title = reason;
  }

  if (!spectator) {
    $('.rl-chips', dlg).addEventListener('click', e => {
      const x = e.target.closest('.rl-place'); if (!x || busy) return;
      if (Date.now() < quiet) return;
      const i = +x.dataset.i;
      if (stake.has(i)) { stake.delete(i); sfx.lift(); } else { stake.add(i); sfx.chip(); }
      update();
    });
    grid.addEventListener('click', e => { const c = e.target.closest('.rl-cell'); if (!c || busy || Date.now() < quiet) return; bet = bet === c.dataset.bet ? null : c.dataset.bet; sfx.bet(); update(); });
    dlg.querySelectorAll('[data-q]').forEach(q => q.addEventListener('click', () => {
      if (busy) return;
      const k = q.dataset.q;
      if (k === 'all') { stake = new Set(places.map(p => p.i)); if (casino) cashIn = opts.cash; sfx.stack(places.length + (casino ? 1 : 0)); }
      if (k === 'none') { if (stake.size || cashIn) sfx.undo(); stake.clear(); cashIn = 0; }
      if (k === 'enough') {
        const pick = justEnough(places, bet ?? 'red', gap);
        stake = new Set(pick ?? places.map(p => p.i));
        sfx.stack(stake.size);
        if (!bet) bet = 'red';
        update();
        if (!pick) $('.rl-go', dlg).title = 'Even all your places fall short on this bet.';
        return;
      }
      update();
    }));
    dlg.querySelector('.rl-cash')?.addEventListener('click', e => {
      const x = e.target.closest('.rl-cashchip'); if (!x || busy || x.disabled) return;
      cashIn += +x.dataset.cash;
      sfx.chip(); update();
    });
    $('.rl-back', dlg).onclick = () => { close(); opts.onLeave?.(); };
    $('.rl-go', dlg).onclick = () => go();
  }
  $('.rl-mute', dlg).onclick = e => { setVolume({ on: !sound.on, vol: sound.vol || 80 }); e.currentTarget.setAttribute('aria-pressed', !sound.on); if (sound.on) sfx.chip(); };
  dlg.addEventListener('cancel', e => { e.preventDefault(); if (!busy && !spectator) { close(); opts.onLeave?.(); } });

  // ---------- The spin ----------
  let rot = 0, ballAt = 0;
  const rotor = $('.rl-rotor', dlg), orbit = $('.rl-orbit', dlg), ball = $('.rl-ball', dlg);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let score = null;
  async function go(n) {
    if (busy) return;
    busy = true; dlg.classList.add('rl-spinning'); update();
    if (spectator) $('.rl-wait', dlg).textContent = 'No more bets';
    if (n === undefined) {
      try { n = await opts.decide(bet, [...stake], cashIn); }
      catch { busy = false; dlg.classList.remove('rl-spinning'); update(); return; }
    }
    clearInterval(tick); $('.rl-left', dlg).textContent = '';
    const k = ORDER.indexOf(n), ms = still ? 900 : 6200;
    score = sfx.spin(ms);
    const rotEnd = rot + (still ? 40 : 360 * 2 + 140 + Math.random() * 80);
    // The ball runs the other way and stops in the pocket, wherever the rotor leaves it.
    const target = rotEnd + k * STEP;
    const ballEnd = target - 360 * Math.ceil((target - (ballAt - (still ? 90 : 360 * 5))) / 360);
    const ease = 'cubic-bezier(.12,.62,.2,1)';
    const a1 = rotor.animate([{ transform: `rotate(${rot}deg)` }, { transform: `rotate(${rotEnd}deg)` }], { duration: ms, easing: ease, fill: 'forwards' });
    orbit.animate([{ transform: `rotate(${ballAt}deg)` }, { transform: `rotate(${ballEnd}deg)` }], { duration: ms, easing: ease, fill: 'forwards' });
    ball.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(0)', offset: .62 }, { transform: 'translateY(30px)', offset: .74 }, { transform: 'translateY(22px)', offset: .8 }, { transform: 'translateY(49px)', offset: .9 }, { transform: 'translateY(49px)' }], { duration: ms, easing: 'ease-in', fill: 'forwards' });
    await a1.finished;
    rot = rotEnd % 360; ballAt = ballEnd % 360;
    $(`.rl-rotor [data-n="${n}"]`, dlg).classList.add('hit');
    landed(n);
  }

  function landed(n) {
    sfx.land();
    const won = BETS[bet].nums.includes(n), paid = won ? payFor(bet, valueOf()) : 0;
    grid.querySelector(`[data-bet="n${n}"]`)?.classList.add('hit');
    $('.rl-marks', dlg).insertAdjacentHTML('beforeend', `<li class="${colourOf(n)} new">${n}<small>${won ? 'Win' : 'Loss'}</small></li>`);
    setTimeout(() => result(n, won, paid), still ? 200 : 1100);
  }

  function result(n, won, paid) {
    const box = $('.rl-result', dlg), c = colourOf(n);
    (won ? sfx.win : sfx.lose)();
    box.hidden = false; box.className = `rl-result ${won ? 'won' : 'lost'}`;
    $('.rl-pocket', box).innerHTML = `<i class="${c}">${n}</i>`;
    if (casino) {
      const v = valueOf(), lost = [cashIn && `${num(cashIn)} cash`, stake.size && `${stake.size === 1 ? 'a place' : `${stake.size} places`}`].filter(Boolean).join(' and ');
      $('h2', box).textContent = won ? `${spectator ? opts.view.name : 'You'} won ${num(paid)}` : `${spectator ? opts.view.name : 'You'} lost ${num(v)}`;
      $('.rl-detail', box).textContent = won ? `The bank pays ${num(paid)} on ${BETS[bet].name}${stake.size ? `, and ${spectator ? 'they keep their' : 'you keep your'} places` : ''}.` : `The bank keeps ${lost}${stake.size ? `. The ${stake.size === 1 ? 'place goes' : 'places go'} back on sale` : ''}.`;
    } else if (spectator) {
      $('h2', box).textContent = won ? `${opts.view.name} stays in` : `${opts.view.name} is out`;
      const you = debt.to === 'you', To = debt.to.replace(/^./, c => c.toUpperCase());
      $('.rl-detail', box).textContent = won ? `The bank paid ${num(paid)}, so ${debt.to} ${you ? 'are' : 'is'} paid in full.` : `${To} ${you ? 'take' : 'takes'} everything they owned.`;
    } else {
      $('h2', box).textContent = won ? "You're still racing" : "You're out";
      $('.rl-detail', box).textContent = won ? `The bank paid ${num(paid)}. ${debt.to} gets ${num(owe)} and you're left with ${num(opts.cash + paid - owe)}.` : `${debt.to} takes everything you own. Stay and watch the rest of the race.`;
    }
    $('.rl-acts', box).innerHTML = `<button type="button" class="rl-go rl-done">${casino ? (opts.lastGo ? 'Back to the race' : 'Next player') : won || spectator ? 'Back to the race' : 'Watch the race'}</button>`;
    // The card grows out of the pocket the ball stopped in, sharpening as it arrives, and goes back the same way.
    const ticket = $('.rl-ticket', box), [px, py] = centre($(`.rl-rotor [data-n="${n}"] path`, dlg)), [tx, ty] = centre(ticket);
    let p = 0, leaving = false, motion = null;
    const paint = () => {
      const k = Math.min(1, Math.max(0, p));
      ticket.style.transform = `translate(${(px - tx) * (1 - k)}px, ${(py - ty) * (1 - k)}px) scale(${.08 + .92 * p})`;
      ticket.style.filter = k < .999 ? `blur(${(1 - k) * 14}px)` : '';
      ticket.style.opacity = Math.min(1, k * 2.2);
      box.style.setProperty('--k', k);
    };
    const to = (end, response) => { motion?.stop(); if (still) { p = end; paint(); return Promise.resolve(true); } motion = spring(p, end, 0, { response }, v => { p = v; paint(); }); return motion.done; };
    paint();
    to(1, .45);
    $('.rl-done', box).focus();
    $('.rl-done', box).onclick = async () => {
      if (leaving) return;
      leaving = true;
      await to(0, .35);
      close(); opts.onDone?.({ n, won, paid });
    };
    busy = false;
  }

  let calm = () => {}, closed = false;
  function close() { if (closed) return; closed = true; clearInterval(tick); score?.stop(); calm(); dlg.close(); dlg.remove(); }

  // The time left to bet, when there is a limit.
  const left = $('.rl-left', dlg);
  const count = () => { const sec = Math.max(0, Math.ceil((opts.until - Date.now()) / 1000)); left.textContent = ` · ${sec}s to bet`; };
  const tick = opts.until ? setInterval(count, 1000) : 0;
  if (opts.until) count();
  // A spectator learns the bet when the wheel starts.
  function show(b, ids, cash = 0) { bet = b; stake = new Set(ids); cashIn = cash; update(); }
  // The chips on the bet: the places' colours, then a cash chip.
  const stackInk = () => [...[...stake].map(i => places.find(p => p.i === i).color), ...(cashIn ? [cashInk(cashIn)] : [])].slice(0, 3);

  // ---------- Drag chips onto the table ----------
  // Press a chip in the tray (or the stack on the table) and drag. It stays where you grabbed it, and when you let
  // go your speed carries on into a spring. A flick is projected forward, so throwing toward a bet lands on it.
  // A chip still in flight can be caught again. A tap still toggles.
  let drag = null, quiet = 0;
  const chipHTML = ids => ids.slice(0, 3).map(i => `<span class="chip" style="--c:${places.find(p => p.i === i).color}"></span>`).join('');
  const centre = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const place = (g, [x, y], k) => { g.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${k})`; };
  const over = (x, y) => document.elementFromPoint(x, y)?.closest('.rl-cell');
  // Apple's momentum projection: where a flick would come to rest.
  const project = v => (v / 1000) * .99 / (1 - .99);
  function velocity(hist) {
    if (hist.length < 2 || performance.now() - hist.at(-1).t > 80) return [0, 0];
    const a = hist[0], b = hist.at(-1), dt = (b.t - a.t) / 1000 || 1;
    return [(b.x - a.x) / dt, (b.y - a.y) / dt];
  }
  // The bet a flick is heading for, if it's fast enough to mean it.
  function thrownAt([x, y], [vx, vy]) {
    if (Math.hypot(vx, vy) < 300) return null;
    const px = Math.min(innerWidth - 2, Math.max(2, x + project(vx))), py = Math.min(innerHeight - 2, Math.max(2, y + project(vy)));
    return over(px, py);
  }
  function startDrag(e) {
    const fromStack = drag.src.classList.contains('rl-stack');
    drag.ids = fromStack ? [...stake] : [+drag.src.dataset.i];
    drag.fromStack = fromStack;
    drag.live = true;
    drag.ghost = document.createElement('div');
    drag.ghost.className = 'rl-ghost';
    const v = places.filter(p => drag.ids.includes(p.i)).reduce((s, p) => s + p.value, 0) + (fromStack ? cashIn : 0);
    drag.ghost.innerHTML = `${fromStack ? stackInk().map(ink => `<span class="chip" style="--c:${ink}"></span>`).join('') : chipHTML(drag.ids)}<b>${short(v)}</b>`;
    dlg.append(drag.ghost);
    (fromStack ? drag.src.closest('.rl-cell') : drag.src).classList.add('rl-lifted');
    dlg.classList.add('rl-dragging');
    try { dlg.setPointerCapture(e.pointerId); } catch { /* the drag still works without capture */ }
    sfx.lift();
  }
  function moveDrag(e) {
    const now = performance.now();
    drag.at = [e.clientX - drag.ox, e.clientY - drag.oy];
    drag.hist.push({ x: drag.at[0], y: drag.at[1], t: now });
    while (drag.hist.length > 2 && now - drag.hist[0].t > 100) drag.hist.shift();
    place(drag.ghost, drag.at, 1.15);
    const c = over(...drag.at);
    if (c !== drag.cell) { drag.cell?.classList.remove('rl-drop'); c?.classList.add('rl-drop'); drag.cell = c; }
  }
  async function endDrag(cancelled = false) {
    const d = drag; drag = null; quiet = Date.now() + 350;
    d.cell?.classList.remove('rl-drop');
    dlg.querySelectorAll('.rl-lifted').forEach(x => x.classList.remove('rl-lifted'));
    dlg.classList.remove('rl-dragging');
    const v = cancelled ? [0, 0] : velocity(d.hist), cell = cancelled ? null : d.cell || thrownAt(d.at, v);
    let to, stack = null;
    if (cell) {
      bet = cell.dataset.bet;
      d.ids.forEach(i => stake.add(i));
      cashIn += d.cash ?? 0;
      update();
      stack = $('.rl-stack', cell);
      stack?.classList.add('rl-landing');
      sfx.stack(d.ids.length);
      to = stack ? centre($('.chip', stack)) : centre(cell);
    } else {
      if (d.fromStack) { d.ids.forEach(i => stake.delete(i)); cashIn = 0; update(); sfx.undo(); }
      to = centre($(d.ids.length ? `.rl-place[data-i="${d.ids[0]}"] .chip` : '.rl-cash, .rl-chips', dlg));
    }
    // A throw lands with a little give; going back home settles without any.
    if (!(await flight(d, to, v, cell ? .8 : 1))) return;
    stack?.classList.remove('rl-landing');
    d.ghost.remove();
  }
  // Flies the ghost home on two springs, x and y, starting at the finger's speed. Resolves false if it was caught.
  function flight(d, to, [vx, vy], damping) {
    const at = { x: d.at[0], y: d.at[1], k: 1.15 }, paint = () => place(d.ghost, [at.x, at.y], at.k);
    if (still) { at.x = to[0]; at.y = to[1]; at.k = 1; paint(); return Promise.resolve(true); }
    const sx = spring(at.x, to[0], vx, { damping }, x => { at.x = x; paint(); });
    const sy = spring(at.y, to[1], vy, { damping }, y => { at.y = y; paint(); });
    const sk = spring(1.15, 1, 0, { response: .3 }, k => { at.k = k; paint(); });
    let caught = false;
    d.ghost.style.pointerEvents = 'auto';
    d.ghost.onpointerdown = e => {
      if (busy || e.button > 0 || drag) return;
      caught = true; sx.stop(); sy.stop(); sk.stop();
      e.stopPropagation(); e.preventDefault();
      catchFlight(d, [at.x, at.y], e);
    };
    return Promise.all([sx.done, sy.done]).then(r => { if (!caught) { d.ghost.style.pointerEvents = ''; d.ghost.onpointerdown = null; } return !caught && r.every(Boolean); });
  }
  // Grabbed mid-air: the chips come off the table and the drag carries on from exactly where they are.
  function catchFlight(d, at, e) {
    d.ids.forEach(i => stake.delete(i));
    const cash = (d.cash ?? 0) + (d.fromStack ? cashIn : 0);
    if (d.fromStack) cashIn = 0;
    update();
    d.ghost.style.pointerEvents = ''; d.ghost.onpointerdown = null;
    drag = { live: true, ghost: d.ghost, ids: d.ids, cash, fromStack: true, id: e.pointerId, ox: e.clientX - at[0], oy: e.clientY - at[1], hist: [], at, cell: null };
    dlg.classList.add('rl-dragging');
    try { dlg.setPointerCapture(e.pointerId); } catch { /* the drag still works without capture */ }
    place(d.ghost, at, 1.15);
    sfx.lift();
  }
  if (!spectator) {
    dlg.addEventListener('pointerdown', e => {
      if (busy || e.button > 0 || drag) return;
      const src = e.target.closest('.rl-place, .rl-stack');
      if (!src) return;
      const [cx, cy] = centre($('.chip', src));
      drag = { src, x: e.clientX, y: e.clientY, id: e.pointerId, live: false, ox: e.clientX - cx, oy: e.clientY - cy, hist: [] };
    });
    dlg.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.live) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return; startDrag(e); }
      e.preventDefault();
      moveDrag(e);
    });
    dlg.addEventListener('pointerup', e => { if (drag?.live && e.pointerId === drag.id) endDrag(); else drag = null; });
    dlg.addEventListener('pointercancel', () => { if (drag?.live) { drag.cell = null; endDrag(true); } else drag = null; });
  }

  update();
  dlg.showModal();
  calm = waves(dlg);
  return { el: dlg, spin: n => go(n), show, close };
}
