// Race control's Cheats tab. Every cheat is a move the host checks: only the secret admin may make one.
import { TILES, SIZE, GROUPS } from './board.js';
import { BUY_OFF } from './engine.js';

const $ = (q, el = document) => el.querySelector(q);
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const num = n => Math.round(n).toLocaleString('en');
const PLACES = TILES.map((t, i) => ({ ...t, i })).filter(t => t.price);
const AMOUNTS = [100, 250, 500, 1000, 5000];
const PERKS = [
  ['disc', '20% off everything', 'Buying, building, rent and fines'],
  ['ghost', 'Ghost car', 'You never pay rent'],
  ['toll', 'Toll booth', 'Everyone pays you double rent'],
];
const LUCK = [
  ['rl', 'Roulette always wins', 'The ball lands on your bet'],
  ['bj', 'Blackjack always wins', 'You never bust and the dealer never beats you'],
];
const pips = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const die = n => `<i class="ch-die" aria-hidden="true">${Array.from({ length: 9 }, (_, k) => `<b${pips[n].includes(k) ? ' class="on"' : ''}></b>`).join('')}</i>`;

// state(): the game, me(): your id, cheat(a): send one to the host.
export function cheatPane({ state, me, cheat }) {
  let who = null, amt = 500, place = null, dice = [6, 6], aim = null, tot = 7;
  const flippedOff = { at: 0 };
  const flipped = {}; // a switch you just flipped keeps its place until the host answers
  const el = document.createElement('div');
  el.className = 'ch';
  el.innerHTML = `<p class="ch-wait">Cheats unlock when the race starts.</p>
    <div class="ch-body">
      <fieldset class="rc-to"><legend>Player</legend><div class="rc-chips ch-who"></div></fieldset>

      <h3><label for="ch-aim">Land on</label></h3>
      <select id="ch-aim" class="ch-select"></select>
      <button type="button" data-c="aim" class="ch-rigbtn ch-wide"><b class="ch-aimb">Rig my roll to land here</b><span class="ch-aimn">Pick a space ahead</span></button>

      <h3>Exact roll</h3>
      <div class="rc-chips ch-tot">${Array.from({ length: 11 }, (_, k) => k + 2).map(n => `<label><input type="radio" name="ch-tot" value="${n}" ${n === 7 ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div>
      <button type="button" data-c="total" class="ch-rigbtn ch-wide"><b class="ch-totb">Make you roll 7</b><span>On the next roll</span></button>

      <h3>Dice</h3>
      <div class="ch-rig">
        <div class="ch-dice">${[0, 1].map(k => `<button type="button" class="ch-dbtn" data-die="${k}" aria-label="Die ${k + 1}"></button>`).join('')}</div>
        <button type="button" data-c="rig" class="ch-rigbtn"><b>Rig my next roll</b><span class="ch-sum">Tap a die to change it</span></button>
      </div>

      <h3>Tables</h3>
      <div class="ch-perks">${LUCK.map(([k, t, n]) => `<label class="ch-switch"><span><b>${t}</b><small>${n}</small></span><input type="checkbox" role="switch" data-perk="${k}"><i aria-hidden="true"></i></label>`).join('')}</div>

      <h3>Your perks</h3>
      <p class="ch-sub">Buying discount</p>
      <div class="rc-chips ch-off">${BUY_OFF.map(v => `<label><input type="radio" name="ch-off" value="${v}" ${v ? '' : 'checked'}><span>${v === 0 ? 'Off' : v === 100 ? 'Free' : `${v}% off`}</span></label>`).join('')}</div>
      <div class="ch-perks">${PERKS.map(([k, t, n]) => `<label class="ch-switch"><span><b>${t}</b><small>${n}</small></span><input type="checkbox" role="switch" data-perk="${k}"><i aria-hidden="true"></i></label>`).join('')}</div>

      <h3>Money</h3>
      <div class="rc-chips ch-amts">${AMOUNTS.map(a => `<label><input type="radio" name="ch-amt" value="${a}" ${a === amt ? 'checked' : ''}><span>${num(a)}</span></label>`).join('')}</div>
      <div class="ch-row">
        <button type="button" data-c="give"><b>Give</b><span class="ch-n">500 to them</span></button>
        <button type="button" data-c="take"><b>Burn</b><span>Gone from their cash</span></button>
        <button type="button" data-c="steal"><b>Pickpocket</b><span>Straight into yours</span></button>
        <button type="button" data-c="swap"><b>Swap cash</b><span>Your cash for theirs</span></button>
      </div>

      <h3><label for="ch-place">Places</label></h3>
      <select id="ch-place" class="ch-select"></select>
      <div class="ch-row">
        <button type="button" data-c="grab"><b>Force buy</b><span class="ch-price">Pay the owner</span></button>
        <button type="button" data-c="hand"><b>Hand over</b><span class="ch-to">Free, to the player</span></button>
        <button type="button" data-c="stand"><b>Free grandstand</b><span>No set needed</span></button>
        <button type="button" data-c="warp"><b>Teleport here</b><span>Your car, no landing</span></button>
      </div>

      <h3>Race</h3>
      <div class="ch-row">
        <button type="button" data-c="gravel"><b>Into the gravel</b><span class="ch-pn">The player</span></button>
        <button type="button" data-c="free"><b>Free push</b><span>Out of the gravel</span></button>
        <button type="button" data-c="tow"><b>Tow pass</b><span>One more for them</span></button>
        <button type="button" data-c="pot"><b>Empty the pot</b><span class="ch-pot">Into your cash</span></button>
      </div>
    </div>`;

  const s = () => state(), name = id => (id === me() ? 'you' : s()?.players.find(p => p.id === id)?.name ?? 'them');
  const showDice = () => {
    el.querySelectorAll('.ch-dbtn').forEach((b, k) => { b.innerHTML = die(dice[k]); b.setAttribute('aria-label', `Die ${k + 1}: ${dice[k]}`); });
    $('.ch-sum', el).textContent = `${dice[0]} and ${dice[1]}${dice[0] === dice[1] ? ', a double' : ''}`;
  };
  showDice();

  el.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.perk) { flipped[t.dataset.perk] = Date.now(); cheat({ c: 'perk', k: t.dataset.perk, on: t.checked }); }
    else if (t.name === 'ch-who') who = t.value;
    else if (t.name === 'ch-amt') amt = Number(t.value);
    else if (t.id === 'ch-place') place = Number(t.value);
    else if (t.id === 'ch-aim') aim = Number(t.value);
    else if (t.name === 'ch-tot') tot = Number(t.value);
    else if (t.name === 'ch-off') { flippedOff.at = Date.now(); cheat({ c: 'perk', k: 'buy', pct: Number(t.value) }); }
    update();
  });
  el.addEventListener('click', e => {
    const d = e.target.closest('[data-die]');
    if (d) { const k = Number(d.dataset.die); dice[k] = dice[k] % 6 + 1; showDice(); return; }
    const b = e.target.closest('[data-c]');
    if (!b || b.disabled) return;
    const c = b.dataset.c;
    const a = {
      give: { id: who, amt }, take: { id: who, amt }, steal: { c: 'take', id: who, amt, keep: true }, swap: { id: who },
      grab: { i: place }, hand: { i: place, to: who }, stand: { i: place }, warp: { i: place },
      rig: { d: [...dice] }, aim: { i: aim, id: who }, total: { id: who, n: tot }, gravel: { id: who }, free: { id: who }, tow: { id: who }, pot: {},
    }[c];
    cheat({ c, ...a });
    b.classList.remove('done'); void b.offsetWidth; b.classList.add('done');
  });

  let chips = '', opts = '';
  function update() {
    const g = s(), my = me();
    const on = g?.phase === 'play' && g.cheats;
    el.classList.toggle('off', !on);
    if (!on) return;
    const live = g.players.filter(p => !p.out).sort((a, b) => (b.id === my) - (a.id === my));
    if (!live.some(p => p.id === who)) who = my;
    // Player chips, with each player's cash.
    const html = live.map(p => `<label><input type="radio" name="ch-who" value="${esc(p.id)}" ${p.id === who ? 'checked' : ''}><span>${p.id === my ? 'You' : esc(p.name)}<em>${num(p.cash)}</em></span></label>`).join('');
    if (html !== chips) { $('.ch-who', el).innerHTML = html; chips = html; }
    const perks = g.cheats.perks?.[my] ?? {}, buyOff = perks.buy ?? 0;
    el.querySelectorAll('[data-perk]').forEach(i => { if (Date.now() - (flipped[i.dataset.perk] ?? 0) > 2500) i.checked = Boolean(perks[i.dataset.perk]); });
    // Places, grouped by who owns them, each with its owner.
    const owner = i => g.own[i]?.o;
    const by = [...live.map(p => [p.id, p.id === my ? 'Yours' : p.name]), [undefined, 'For sale']];
    const o = by.map(([id, label]) => {
      const list = PLACES.filter(t => owner(t.i) === id);
      return list.length ? `<optgroup label="${esc(label)}">${list.map(t => `<option value="${t.i}">${esc(t.name)} · ${num(t.price)}${g.own[t.i]?.h ? ` · ${g.own[t.i].h === 5 ? 'pit complex' : `${g.own[t.i].h} stands`}` : ''}</option>`).join('')}</optgroup>` : '';
    }).join('');
    const sel = $('#ch-place', el);
    if (o !== opts) { sel.innerHTML = o; opts = o; }
    if (place == null || !PLACES.some(t => t.i === place)) place = Number(sel.value);
    sel.value = String(place);
    const t = TILES[place], mine = owner(place) === my, theirs = owner(place) && !mine;
    const price = Math.round((g.cheats.perks?.[my]?.disc ? Math.round(t.price * 0.8) : t.price) * (1 - buyOff / 100));
    $('.ch-price', el).textContent = mine ? 'Already yours' : `${num(price)} to ${theirs ? name(owner(place)) : 'the bank'}`;
    $('.ch-to', el).textContent = `Free, to ${name(who)}`;
    $('.ch-n', el).textContent = `${num(amt)} to ${name(who)}`;
    $('.ch-pn', el).textContent = `Send ${name(who)}`;
    $('.ch-pot', el).textContent = g.pot ? `${num(g.pot)} into your cash` : 'The pot is empty';
    // Land on: the eleven spaces a roll can reach, with what's there.
    const tgt = live.find(p => p.id === who) ?? live.find(p => p.id === my), forMe = tgt?.id === my;
    const pos = tgt?.pos ?? 0, stuck = tgt?.gravel > 0;
    const reach = Array.from({ length: 11 }, (_, k) => { const i = (pos + k + 2) % SIZE; return { i, n: k + 2 }; }).filter(r => !stuck || r.n % 2 === 0);
    const mineIn = gname => PLACES.filter(t => t.g === gname && owner(t.i) === my).length;
    const tag = r => { const t = TILES[r.i], o = owner(r.i);
      return `+${r.n} · ${esc(t.name)}${t.price ? ` · ${o ? (o === my ? 'yours' : esc(name(o))) : `for sale ${num(t.price)}`}` : ''}${t.g && !o && mineIn(t.g) ? ' · completes your set' : ''}`; };
    const aimHtml = reach.map(r => `<option value="${r.i}">${tag(r)}</option>`).join('');
    const asel = $('#ch-aim', el);
    if (asel.dataset.h !== aimHtml || asel.dataset.who !== who) {
      asel.innerHTML = aimHtml; asel.dataset.h = aimHtml;
      // For you: a place for sale that helps a set you've begun, else any place for sale.
      // For someone else: one of your places in their reach, so they pay you rent.
      if (!reach.some(r => r.i === aim) || asel.dataset.who !== who) {
        const best = forMe
          ? reach.find(r => TILES[r.i].g && !owner(r.i) && mineIn(TILES[r.i].g)) ?? reach.find(r => TILES[r.i].price && !owner(r.i))
          : reach.find(r => owner(r.i) === my);
        aim = (best ?? reach[0])?.i ?? null;
      }
      asel.dataset.who = who;
    }
    if (aim != null) asel.value = String(aim);
    const ar = reach.find(r => r.i === aim);
    $('.ch-aimb', el).textContent = forMe ? 'Rig my roll to land here' : `Make ${name(who)} land here`;
    $('.ch-aimn', el).textContent = ar ? `${forMe ? "You'll" : `${name(who)} will`} roll ${ar.n}${stuck ? ', a double out of the gravel' : ''}${!forMe && owner(ar.i) === my ? ' and pay you rent' : ''}` : 'Nothing in reach';
    $('.ch-totb', el).textContent = `Make ${name(who)} roll ${tot}`;
    if (Date.now() - flippedOff.at > 2500) el.querySelectorAll('[name=ch-off]').forEach(i => { i.checked = Number(i.value) === buyOff; });
    const me_ = who === my, q = live.find(p => p.id === who);
    const off = {
      swap: me_, steal: me_, grab: mine, hand: owner(place) === who, stand: !t.g || !owner(place) || g.own[place].h >= 5,
      warp: g.players[g.turn]?.id === my && g.step === 'buy', free: !q?.gravel, pot: !g.pot, aim: !ar,
    };
    el.querySelectorAll('[data-c]').forEach(b => { b.disabled = Boolean(off[b.dataset.c]); });
  }
  return { el, update };
}
