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
const total = cards => { if (!cards.length) return ''; const n = handValue(cards); return n > 21 ? `${n}, bust` : String(n); };

let table = null;

// s: the game state. me: this screen's player id. name(id): a player's name. send(move).
export function syncTable(s, me, name, send) {
  const b = s.phase === 'play' ? s.bj : null;
  if (table && table.k !== b?.k) { close(); }
  if (!b) return;
  const mine = b.id === me, who = mine ? 'You' : esc(name(b.id)), cash = b.mode === 'cash';
  const wallet = () => s.players.find(q => q.id === b.id)?.cash ?? 0;
  if (!table) {
    const el = document.createElement('div');
    el.className = `bj${mine ? '' : ' bj-watching'}`;
    el.popover = 'manual';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Blackjack');
    el.innerHTML = `<div class="bj-table">
      <header><span class="bj-tag">Blackjack</span><p>${cash ? (mine ? 'Bet your cash against the dealer' : `${who} is betting cash against the dealer`) : mine ? 'Beat the dealer for a push out of the gravel' : `${who} is playing for a push out of the gravel`}</p></header>
      ${cash ? '<div class="bj-stakes"><span>Bet <b class="bj-bet">0</b></span><span>Cash <b class="bj-cash">0</b></span></div>' : ''}
      <section class="bj-hand bj-dealer"><h3>Dealer <span class="bj-n"></span></h3><div class="bj-cards"></div></section>
      <section class="bj-hand bj-me"><h3>${who} <span class="bj-n"></span></h3><div class="bj-cards"></div></section>
      <div class="bj-foot"></div>
      <p class="bj-rules">Dealer stands on 17 · A tie goes to the dealer${cash ? ' · Blackjack pays 3 to 2' : ''}</p>
    </div>`;
    document.body.append(el);
    el.showPopover();
    el.addEventListener('click', e => {
      const chip = e.target.closest('[data-chip]')?.dataset.chip;
      if (chip && table) {
        const most = table.wallet();
        table.pick = chip === 'clear' ? 0 : chip === 'all' ? most : Math.min(most, table.pick + Number(chip));
        sfx[chip === 'clear' ? 'undo' : 'chip']();
        betBar();
        return;
      }
      const a = e.target.closest('[data-bj]')?.dataset.bj;
      if (!a) return;
      e.target.closest('.bj-foot').querySelectorAll('button').forEach(x => { x.disabled = true; });
      send(a === 'bjBet' ? { t: a, amt: table.pick } : { t: a });
    });
    table = { k: b.k, el, me: 0, dealer: 0, step: null, timer: null, hand: b.hand ?? 1, pick: 0 };
  }
  const t = table, el = t.el;
  t.wallet = wallet;
  // Deal again: clear the felt for the next hand.
  if ((b.hand ?? 1) !== t.hand) {
    t.hand = b.hand ?? 1; t.me = 0; t.dealer = 0; t.step = null;
    el.querySelectorAll('.bj-cards').forEach(r => { r.innerHTML = ''; });
    el.querySelectorAll('.bj-n').forEach(n => { n.textContent = ''; });
    el.classList.remove('won', 'lost');
  }
  if (cash) {
    el.querySelector('.bj-bet').textContent = b.step !== 'bet' ? b.bet.toLocaleString() : mine ? t.pick.toLocaleString() : 'choosing';
    el.querySelector('.bj-cash').textContent = wallet().toLocaleString();
  }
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
    if (b.step === 'bet') {
      t.pick = Math.min(t.pick || b.bet || 50, wallet());
      foot.innerHTML = mine
        ? `<div class="bj-chips">${[10, 50, 100, 500].map(v => `<button type="button" class="bj-chip c${v}" data-chip="${v}" aria-label="Add ${v}">${v}</button>`).join('')}<button type="button" class="bj-chip all" data-chip="all">All in</button><button type="button" class="bj-chip clear" data-chip="clear">Clear</button></div>
           <button type="button" class="btn" data-bj="bjEnd">Leave table</button><button type="button" class="btn main bj-deal" data-bj="bjBet">Deal</button>`
        : `<p>${who} is choosing a bet</p>`;
      betBar();
    } else if (b.step === 'play') {
      foot.innerHTML = mine
        ? '<button type="button" class="btn" data-bj="bjStand">Stand</button><button type="button" class="btn main" data-bj="bjHit">Hit</button>'
        : `<p>${who} is deciding</p>`;
    } else foot.innerHTML = '';
    setTimeout(() => result(b, mine, who), lag);
  } else if (b.step === 'play' && mine) {
    el.querySelectorAll('.bj-foot button').forEach(x => { x.disabled = false; });
  }
}

// Keep the Deal button and the bet shown in step with the chips picked.
function betBar() {
  if (!table) return;
  const el = table.el, n = table.pick, b = el.querySelector('.bj-bet'), go = el.querySelector('.bj-deal');
  if (!go) return; // Only the player's own screen shows the bet being picked.
  if (b) b.textContent = n.toLocaleString();
  { go.disabled = n < 10; go.textContent = n < 10 ? 'Pick a bet' : `Deal for ${n.toLocaleString()}`; }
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
  const why = me > 21 ? `Bust at ${me}` : me === dl ? `Tie at ${me} goes to the dealer` : `Dealer wins with ${dl}`;
  if (b.mode === 'cash') {
    const natural = me === 21 && b.me.length === 2;
    const head = won ? `${mine ? 'You win' : `${who} wins`} ${b.paid.toLocaleString()}` : `${mine ? 'You lose' : `${who} loses`} ${b.bet.toLocaleString()}`;
    const sub = won ? (natural ? 'Blackjack pays 3 to 2.' : dl > 21 ? `Dealer busts at ${dl}.` : `${me} beats the dealer's ${dl}.`) + (mine ? ' Deal again or take the cash.' : '') : `${why}. The table closes.`;
    const again = mine && won && (table.wallet() >= 10);
    table.el.querySelector('.bj-foot').innerHTML = `<div class="bj-result ${won ? 'win' : 'lose'}" role="status"><strong>${head}</strong><p>${sub}</p></div>${mine && won ? `<button type="button" class="btn" data-bj="bjEnd">Leave table</button>${again ? '<button type="button" class="btn main" data-bj="bjAgain">Deal again</button>' : ''}` : ''}`;
    table.el.classList.add(won ? 'won' : 'lost');
    (won ? sfx.win : sfx.lose)();
    return;
  }
  const head = won ? (mine ? 'You beat the dealer' : `${who} beats the dealer`) : why;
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
