// A test page for the last-chance roulette. Made-up players and debts; the outcome can be forced.
import { TILES, GROUPS, COLORS } from '../js/board.js';
import { BETS, ORDER, spin } from '../js/roulette.js';
import { roulette } from '../js/roulette-ui.js';

const place = (i, note = '', h = 0, m = false) => {
  const t = TILES[i], value = (m ? t.price / 2 : t.price) + h * GROUPS[t.g].build;
  return { i, name: t.name, color: GROUPS[t.g].color, value, note: m ? 'Mortgaged, half value' : h ? `${h} grandstand${h > 1 ? 's' : ''}` : note };
};
const at = name => TILES.findIndex(t => t.name === name);
const ME = { debt: { to: 'Ana', amt: 640, why: 'for rent at Silverstone' }, cash: 120, prize: 200,
  places: [place(at('Jeddah')), place(at('Las Vegas'), '', 0, true), place(at('Baku')), place(at('Miami'), '', 1), place(at('Sakhir')), place(at('Spa'))] };
const CY = { name: 'Cy', bet: 'd2', debt: { to: 'Ana', amt: 900 }, cash: 60, prize: 200,
  places: [place(at('Montreal')), place(at('Melbourne')), place(at('Austin')), place(at('Woking'))] };
CY.stake = [CY.places[0].i, CY.places[2].i, CY.places[3].i];
const helm = n => COLORS[n];
const history = Array.from({ length: 9 }, () => spin());

let outcome = 'random', view = 'me', shown = false;
function pick(bet) {
  if (outcome === 'random') return spin();
  const hit = BETS[bet].nums, miss = ORDER.filter(n => !hit.includes(n));
  const from = outcome === 'win' ? hit : miss;
  return from[Math.floor(Math.random() * from.length)];
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const msg = document.querySelector('.lab-msg');

function open() {
  const watching = view === 'cy';
  const r = roulette(watching
    ? { debt: CY.debt, cash: CY.cash, places: CY.places, prize: CY.prize, history, view: CY,
        watchers: [{ name: 'Ana', color: helm(1) }, { name: 'You', color: helm(2) }, { name: 'Dee', color: helm(3) }],
        onDone: ({ won }) => { msg.textContent = won ? 'Cy won the spin and is still racing.' : 'Cy is out. Three of you left.'; } }
    : { ...ME, history,
        watchers: [{ name: 'Ana', color: helm(1) }, { name: 'Cy', color: helm(0) }, { name: 'Dee', color: helm(3) }],
        decide: async bet => { await wait(250); return pick(bet); },
        onLeave: () => { msg.textContent = 'You went back to the board to sell or trade instead.'; },
        onDone: ({ won }) => { msg.textContent = won ? 'You paid Ana and are back in the race.' : "You're out. In the game you'd now watch the race as a spectator."; } });
  r.el.append(tools(r));
  if (watching) setTimeout(() => r.spin(pick(CY.bet)), 1600);
}

function tools(r) {
  const box = document.createElement('aside');
  const small = true;
  box.className = `lab-tools${small ? ' min' : ''}`;
  box.setAttribute('aria-label', 'Prototype controls');
  const seg = (name, opts, cur) => `<fieldset><legend>${name}</legend><div class="seg">${opts.map(([v, t]) => `<button type="button" data-${name === 'Next spin' ? 'o' : 'v'}="${v}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div></fieldset>`;
  box.innerHTML = `<div class="lab-head"><b>Prototype</b><button type="button" data-min>${small ? 'Show' : 'Hide'}</button></div>
    ${seg('Next spin', [['random', 'Random'], ['win', 'Land it'], ['lose', 'Miss']], outcome)}
    ${seg('Seen by', [['me', 'The player'], ['cy', 'Spectator']], view)}`;
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.min !== undefined) { box.classList.toggle('min'); b.textContent = box.classList.contains('min') ? 'Show' : 'Hide'; return; }
    if (b.dataset.o) { outcome = b.dataset.o; box.querySelectorAll('[data-o]').forEach(x => x.setAttribute('aria-pressed', x === b)); }
    if (b.dataset.v && b.dataset.v !== view) { view = b.dataset.v; r.close(); open(); }
  });
  return box;
}
document.getElementById('again').onclick = open;
open();
