// The blackjack table in the gravel. The host's state holds the hand; this draws it for the player, who hits or
// stands, and for everyone else, who watches the same cards land. New cards deal in one after another, so the
// dealer's draw plays out like a real one even though the host settled it in a single move.
import { handValue } from './engine.js';
import { tableSound as sfx } from './roulette-sound.js';

const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };
const RANK = { T: '10' };
const DEAL = 420; // ms between cards
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const face = (c, i, from) => {
  const r = RANK[c[0]] ?? c[0], red = 'hd'.includes(c[1]);
  return `<div class="bj-card${red ? ' red' : ''}" style="--d:${Math.max(0, i - from) * DEAL}ms" aria-label="${r} of ${{ s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' }[c[1]]}">
    <b>${r}</b><i aria-hidden="true">${SUIT[c[1]]}</i><b class="flip" aria-hidden="true">${r}</b></div>`;
};
const back = '<div class="bj-card back" aria-label="Face-down card"></div>';
const total = cards => { const n = handValue(cards); return n > 21 ? `${n}, bust` : String(n); };

let table = null;

// s: the game state. me: this screen's player id. name(id): a player's name. send(move).
export function syncTable(s, me, name, send) {
  const b = s.phase === 'play' ? s.bj : null;
  if (table && table.k !== b?.k) { close(); }
  if (!b) return;
  const mine = b.id === me, who = mine ? 'You' : esc(name(b.id));
  if (!table) {
    const el = document.createElement('div');
    el.className = `bj${mine ? '' : ' bj-watching'}`;
    el.popover = 'manual';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Blackjack');
    el.innerHTML = `<div class="bj-table">
      <header><span class="bj-tag">Blackjack</span><p>${mine ? 'Beat the dealer for a push out of the gravel' : `${who} is playing for a push out of the gravel`}</p></header>
      <section class="bj-hand bj-dealer"><h3>Dealer <span class="bj-n"></span></h3><div class="bj-cards"></div></section>
      <section class="bj-hand bj-me"><h3>${who} <span class="bj-n"></span></h3><div class="bj-cards"></div></section>
      <div class="bj-foot"></div>
      <p class="bj-rules">Dealer stands on 17 · A tie goes to the dealer</p>
    </div>`;
    document.body.append(el);
    el.showPopover();
    el.addEventListener('click', e => {
      const a = e.target.closest('[data-bj]')?.dataset.bj;
      if (!a) return;
      e.target.closest('.bj-foot').querySelectorAll('button').forEach(x => { x.disabled = true; });
      send({ t: a });
    });
    table = { k: b.k, el, me: 0, dealer: 0, step: null, timer: null };
  }
  const t = table, el = t.el;
  // Deal what's new: the player's cards first, then the dealer's, one at a time.
  const newMe = b.me.length - t.me, newDealer = b.dealer.length - t.dealer;
  if (newMe > 0 || newDealer > 0) {
    const meRow = el.querySelector('.bj-me .bj-cards'), dRow = el.querySelector('.bj-dealer .bj-cards');
    meRow.innerHTML = b.me.map((c, i) => face(c, i, t.me)).join('');
    const hidden = b.step === 'play' ? back : '';
    dRow.innerHTML = b.dealer.map((c, i) => face(c, i, t.dealer - Math.max(0, newMe))).join('') + hidden;
    // Cards already on the table don't deal again.
    meRow.querySelectorAll('.bj-card').forEach((c, i) => { if (i < t.me) c.classList.add('still'); });
    dRow.querySelectorAll('.bj-card:not(.back)').forEach((c, i) => { if (i < t.dealer) c.classList.add('still'); });
    const n = Math.max(0, newMe) + Math.max(0, newDealer);
    for (let i = 0; i < n; i++) setTimeout(() => sfx.lift(), i * DEAL + 60);
    t.me = b.me.length; t.dealer = b.dealer.length;
    t.settle = Date.now() + n * DEAL + 250;
  }
  const lag = Math.max(0, (t.settle ?? 0) - Date.now());
  clearTimeout(t.timer);
  t.timer = setTimeout(() => totals(b), lag);
  if (t.step !== b.step) {
    t.step = b.step;
    const foot = el.querySelector('.bj-foot');
    if (b.step === 'play') {
      foot.innerHTML = mine
        ? '<button type="button" class="btn" data-bj="bjStand">Stand</button><button type="button" class="btn main" data-bj="bjHit">Hit</button>'
        : `<p>${who} is deciding</p>`;
    } else foot.innerHTML = '';
    setTimeout(() => result(b, mine, who), lag);
  } else if (b.step === 'play' && mine) {
    el.querySelectorAll('.bj-foot button').forEach(x => { x.disabled = false; });
  }
}

function totals(b) {
  if (!table) return;
  const el = table.el;
  el.querySelector('.bj-me .bj-n').textContent = total(b.me);
  el.querySelector('.bj-dealer .bj-n').textContent = total(b.dealer);
}

function result(b, mine, who) {
  if (!table || b.step !== 'done' || table.k !== b.k) return;
  const me = handValue(b.me), dl = handValue(b.dealer), won = b.result === 'win';
  const head = won ? (mine ? 'You beat the dealer' : `${who} beats the dealer`) : me > 21 ? `Bust at ${me}` : me === dl ? `Tie at ${me} goes to the dealer` : `Dealer wins with ${dl}`;
  const sub = won ? (dl > 21 ? `Dealer busts at ${dl}. ` : '') + (mine ? "You're out of the gravel. Roll when the table closes." : `${who} is out of the gravel.`)
    : mine ? 'You sit this turn out in the gravel.' : `${who} sits this turn out.`;
  const foot = table.el.querySelector('.bj-foot');
  foot.innerHTML = `<div class="bj-result ${won ? 'win' : 'lose'}" role="status"><strong>${head}</strong><p>${sub}</p></div>${mine ? '<button type="button" class="btn main" data-bj="bjEnd">Continue</button>' : ''}`;
  table.el.classList.add(won ? 'won' : 'lost');
  (won ? sfx.win : sfx.lose)();
}

function close() {
  if (!table) return;
  const el = table.el;
  clearTimeout(table.timer);
  table = null;
  el.classList.add('out');
  setTimeout(() => el.remove(), 260);
}
