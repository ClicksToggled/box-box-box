// Pure game rules. The state is plain JSON; only the hosting browser runs act().
import { TILES, SIZE, GRAVEL, TYRE_RENT, GROUPS, inGroup, DEPOTS, LABS, CARDS, COLORS, MAX_PLAYERS, WEATHER } from './board.js';
import { BETS, ORDER, payout, wins } from './roulette.js';

export const DEFAULTS = { cash: 1500, auctions: true, weather: true, pot: true, roulette: true, rounds: 0, timer: 75 };
const ALLOWED = { cash: [1000, 1500, 2000, 2500], auctions: [true, false], weather: [true, false], pot: [true, false], roulette: [true, false], rounds: [0, 15, 25, 40], timer: [0, 45, 75, 120] };
export const GRAVEL_FEE = 50;
export const PASS_PAY = 200;
export const LAND_PAY = 300;
// A winning roulette spin pays the debt off and leaves the player this much, whatever the bet.
export const RL_PRIZE = 200;

const rnd = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const isInt = n => Number.isSafeInteger(n) && n >= 0;

export function newGame() {
  return { phase: 'lobby', settings: { ...DEFAULTS }, hostId: null, players: [], own: {}, log: [], logN: 0, fx: [], seq: 0, nextId: 1, trades: [], debts: [], cheats: { admins: [], perks: {}, rig: {} } };
}
export const pl = (s, id) => s.players.find(p => p.id === id);
export const cur = s => s.players[s.turn];
export const alive = s => s.players.filter(p => !p.out);
export const ownerOf = (s, i) => s.own[i]?.o;
export const tilesOf = (s, id) => Object.keys(s.own).map(Number).filter(i => s.own[i].o === id);
export const hasSet = (s, id, g) => inGroup[g].every(i => ownerOf(s, i) === id);
export const mortgageValue = i => TILES[i].price / 2;
export const redeemCost = i => Math.ceil(TILES[i].price * 0.55);
export const weatherOf = s => (s.settings.weather ? (s.round - 1) % 4 : 1);

// Race control's cheats. Only players who joined through the secret door are in admins.
const cheats = s => (s.cheats ||= { admins: [], perks: {}, rig: {} });
export const perk = (s, id, k) => Boolean(s.cheats?.perks?.[id]?.[k]);
export const isAdmin = (s, id) => Boolean(s.cheats?.admins?.includes(id));
export function makeAdmin(s, id) { const c = cheats(s); if (id && !c.admins.includes(id)) c.admins.push(id); }
// What something really costs this player: 20% less with the discount cheat on.
export const costFor = (s, id, amt) => (perk(s, id, 'disc') ? Math.round(amt * 0.8) : amt);
// What buying a place costs: the discount cheat above, then the buying discount cheat (0 to 100% off).
export const BUY_OFF = [0, 25, 50, 75, 100];
export const buyFor = (s, id, price) => Math.round(costFor(s, id, price) * (1 - (s.cheats?.perks?.[id]?.buy ?? 0) / 100));
// Two dice that add up to n, avoiding a double where the total allows it (a double means rolling again).
export function diceFor(n, double = false) {
  if (double) return n % 2 ? null : [n / 2, n / 2];
  if (n === 2 || n === 12) return [n / 2, n / 2];
  return n % 2 ? [(n - 1) / 2, (n + 1) / 2] : [n / 2 - 1, n / 2 + 1];
}

export function say(s, k, text, p) {
  s.log.push({ n: ++s.logN, k, text, p });
  if (s.log.length > 70) s.log.shift();
}

export function addPlayer(s, { name, color, bot = false, auth = null }) {
  if (s.phase !== 'lobby' || s.players.length >= MAX_PLAYERS) return null;
  const free = COLORS.map((_, i) => i).filter(i => !s.players.some(p => p.color === i));
  const p = { id: 'p' + s.nextId++, name, auth, bot, away: false, color: free.includes(color) ? color : free[0], cash: 0, pos: 0, gravel: 0, tows: 0, out: false };
  s.players.push(p);
  return p;
}

export function rentFor(s, i, dice = 7) {
  const t = TILES[i], o = s.own[i];
  if (!o || o.m) return 0;
  const weather = weatherOf(s);
  if (t.type === 'tyres') {
    const n = DEPOTS.filter(f => ownerOf(s, f) === o.o && !s.own[f].m).length;
    return TYRE_RENT[n] * (weather === 2 ? 2 : weather === 0 ? 0.5 : 1);
  }
  if (t.type === 'lab') return dice * (LABS.every(w => ownerOf(s, w) === o.o) ? 12 : 5);
  let r = t.rent[o.h];
  if (!o.h && hasSet(s, o.o, t.g)) r *= 2;
  if (GROUPS[t.g].street) r *= weather === 0 ? 1.5 : weather === 2 ? 0.5 : 1;
  return Math.round(r);
}

export function worth(s, id) {
  const p = pl(s, id);
  if (p.out) return 0;
  return tilesOf(s, id).reduce((sum, i) => {
    const o = s.own[i];
    return sum + (o.m ? TILES[i].price / 2 : TILES[i].price) + (o.h ? o.h * GROUPS[TILES[i].g].build : 0);
  }, p.cash);
}

// ---------- Last-chance roulette ----------
// A player who can't pay even after selling and mortgaging everything may bet places on one spin, once a game.
// The stake times the bet's multiple has to cover what they're short, so a long shot needs fewer places.
// Win: the bank pays the debt off, leaves them RL_PRIZE and takes the staked places back on sale.
// Miss: the same as giving up, so the creditor never gets less than they would have.
export const owedBy = (s, id) => s.debts.reduce((sum, d) => sum + (d.from === id ? d.amt : 0), 0);
// What a place is worth on the table: its price, half if mortgaged, plus its grandstands at cost.
export function stakeValue(s, i) {
  const t = TILES[i], o = s.own[i];
  return (o.m ? t.price / 2 : t.price) + (o.h ? o.h * GROUPS[t.g].build : 0);
}
// All the cash a player could still raise: sell every grandstand at half and mortgage every place.
export function raisable(s, id) {
  return tilesOf(s, id).reduce((sum, i) => {
    const o = s.own[i];
    return sum + (o.h ? (o.h * GROUPS[TILES[i].g].build) / 2 : 0) + (o.m ? 0 : mortgageValue(i));
  }, pl(s, id).cash);
}
// Why this player can't open the roulette table now, or null if they can.
export function cantGamble(s, id) {
  const p = pl(s, id);
  if (!s.settings.roulette) return 'Roulette is off in this game.';
  if (s.phase !== 'play' || !p || p.out) return "You can't do that right now.";
  if (s.casino || s.vote) return 'Wait for the casino round to finish.';
  if (s.debts[0]?.from !== id) return "The roulette is only for a debt you can't pay.";
  if (s.auction) return 'Wait for the auction to finish.';
  const owed = owedBy(s, id);
  if (raisable(s, id) >= owed) return 'You can still raise it by selling or mortgaging.';
  const all = tilesOf(s, id).reduce((sum, i) => sum + stakeValue(s, i), 0);
  if (!all || payout('n0', all) < owed - p.cash) return "Your places aren't worth enough to cover it, even on one number.";
  return null;
}
// The bet window ran out. In the casino that's sitting it out; for a debt it counts as giving up.
export function rouletteTimeUp(s) {
  const r = s.roulette;
  if (!r || r.step !== 'bet') return;
  s.fx = [];
  if (r.mode === 'casino') { say(s, 'info', 'runs out of time and sits this one out.', r.by); nextGo(s); return; }
  s.roulette = null;
  say(s, 'bad', 'runs out of time at the roulette table.', r.by);
  bust(s, pl(s, r.by));
}

// ---------- The casino ----------
// Typing GAMBLE calls a vote, as often as anyone likes. If most of the players who are here agree, each of
// them gets one bet, in seat order from whoever's turn it is, with cash and places at the normal odds. Then the
// race carries on from exactly where it stopped. Bots don't vote or bet.
export const CASINO_GAP = 0; // no wait between casino rounds
export const voters = s => alive(s).filter(q => !q.bot && !q.away);
export const votesNeeded = s => Math.floor(voters(s).length / 2) + 1;
function settleVote(s) {
  const v = s.vote, n = voters(s).length, need = votesNeeded(s);
  if (v.yes.length >= need) openCasino(s);
  else if (v.no.length > n - need) { s.vote = null; say(s, 'info', 'The table votes to keep racing.'); }
}
export function voteTimeUp(s) {
  if (!s.vote) return;
  s.fx = [];
  s.vote = null;
  say(s, 'info', 'Not enough votes for the casino. The race carries on.');
}
function openCasino(s) {
  s.vote = null;
  const order = [];
  for (let k = 0; k < s.players.length; k++) {
    const q = s.players[(s.turn + k) % s.players.length];
    if (!q.out && !q.bot && !q.away) order.push(q.id);
  }
  s.casino = { order, at: -1 };
  say(s, 'good', 'The casino is open. Everyone gets one bet, then the race carries on.');
  s.fx.push({ t: 'casino' });
  nextGo(s);
}
// Hands the wheel to the next player in the round, or closes the casino after the last.
function nextGo(s) {
  const c = s.casino;
  s.roulette = null;
  if (!c) return;
  while (++c.at < c.order.length) {
    const q = pl(s, c.order[c.at]);
    if (q && !q.out) { s.roulette = { k: s.nextId++, mode: 'casino', by: q.id, step: 'bet', bet: null, stake: [], cash: 0, n: null }; return; }
  }
  s.casino = null;
  say(s, 'info', 'The casino closes. Back to the race.');
}

// Debts are paid in order as soon as the debtor can cover them.
function settle(s) {
  while (s.debts.length) {
    const d = s.debts[0], p = pl(s, d.from);
    if (p.cash < d.amt) return;
    p.cash -= d.amt;
    if (d.to) pl(s, d.to).cash += d.amt;
    else if (d.pot && s.settings.pot) s.pot += d.amt;
    s.fx.push({ t: 'pay', from: d.from, to: d.to, amt: d.amt });
    s.debts.shift();
  }
}
function owe(s, from, to, amt, pot = false) {
  amt = costFor(s, from, amt);
  if (amt <= 0) return;
  s.debts.push({ from, to, amt, pot });
  settle(s);
}
function gain(s, p, amt) {
  p.cash += amt;
  s.fx.push({ t: 'pay', from: null, to: p.id, amt });
  settle(s);
}

function toGravel(s, p) {
  s.fx.push({ t: 'fly', p: p.id, to: GRAVEL });
  p.pos = GRAVEL; p.gravel = 3; s.again = false; s.step = 'end';
  say(s, 'bad', 'is stuck in the gravel.', p.id);
}

function move(s, p, steps, dice) {
  const from = p.pos, raw = from + steps;
  p.pos = (raw + SIZE) % SIZE;
  s.fx.push({ t: 'move', p: p.id, from, steps });
  if (raw > SIZE) { say(s, 'good', `crosses the line and collects ${PASS_PAY}.`, p.id); gain(s, p, PASS_PAY); }
  land(s, p, dice);
}

function land(s, p, dice) {
  const t = TILES[p.pos], o = s.own[p.pos];
  if (t.price) {
    if (!o) { s.step = 'buy'; return; }
    if (o.o === p.id) return;
    if (o.m) { say(s, 'info', `visits ${t.name}. It's mortgaged, so no rent.`, p.id); return; }
    if (perk(s, p.id, 'ghost')) { say(s, 'info', `visits ${t.name}.`, p.id); return; }
    const r = rentFor(s, p.pos, dice) * (perk(s, o.o, 'toll') ? 2 : 1);
    say(s, 'bad', `owes ${pl(s, o.o).name} ${r} for ${t.name}.`, p.id);
    owe(s, p.id, o.o, r);
  } else if (t.type === 'home') {
    say(s, 'good', `stops right on the start line and collects ${LAND_PAY}.`, p.id);
    gain(s, p, LAND_PAY);
  } else if (t.type === 'stewards') {
    say(s, 'bad', `is fined ${t.amount} by the stewards.`, p.id);
    owe(s, p.id, null, t.amount, true);
  } else if (t.type === 'podium') {
    if (s.settings.pot && s.pot) {
      const won = s.pot;
      s.pot = 0;
      say(s, 'good', `takes the podium prize of ${won}!`, p.id);
      gain(s, p, won);
    } else say(s, 'info', 'waves from the podium.', p.id);
  } else if (t.type === 'spin') toGravel(s, p);
  else if (t.type === 'radio') draw(s, p, dice);
}

function draw(s, p, dice) {
  if (s.used.length >= CARDS.length) s.used = [];
  const left = CARDS.map((_, i) => i).filter(i => !s.used.includes(i));
  const i = left[rnd(left.length)], c = CARDS[i];
  s.used.push(i);
  s.fx.push({ t: 'card', p: p.id, text: c.text });
  say(s, 'card', `hears on the radio: “${c.text}”`, p.id);
  if (c.cash > 0) gain(s, p, c.cash);
  else if (c.cash < 0) owe(s, p.id, null, -c.cash, true);
  else if (c.each) {
    for (const q of alive(s)) if (q !== p) c.each > 0 ? owe(s, q.id, p.id, c.each) : owe(s, p.id, q.id, -c.each);
  } else if (c.to !== undefined) move(s, p, (c.to - p.pos + SIZE) % SIZE, dice);
  else if (c.next) {
    let n = 1;
    while (TILES[(p.pos + n) % SIZE].type !== c.next) n++;
    move(s, p, n, dice);
  } else if (c.back) move(s, p, -c.back, dice);
  else if (c.gravel) toGravel(s, p);
  else if (c.tow) p.tows++;
  else if (c.repair) {
    const built = tilesOf(s, p.id).map(t => s.own[t].h);
    owe(s, p.id, null, built.reduce((a, h) => a + (h === 5 ? c.repair[1] : h * c.repair[0]), 0), true);
  }
}

const rest = s => { s.step = s.again ? 'roll' : 'end'; };

function nextTurn(s) {
  if (s.phase !== 'play') return;
  s.doubles = 0; s.again = false; s.step = 'roll'; s.dice = null; s.watching = null; s.adSrc = null; s.bj = null;
  do {
    s.turn++;
    if (s.turn >= s.players.length) {
      s.turn = 0; s.round++;
      if (s.settings.rounds && s.round > s.settings.rounds) { s.round--; finish(s); return; }
      if (s.settings.weather) {
        const t = WEATHER[weatherOf(s)];
        say(s, 'weather', `${t.name}. ${t.note}`);
        s.fx.push({ t: 'weather' });
      }
    }
  } while (cur(s).out);
}

function finish(s) {
  s.phase = 'over'; s.auction = null; s.trades = []; s.debts = [];
  s.winner = alive(s).sort((a, b) => worth(s, b.id) - worth(s, a.id))[0].id;
  s.fx.push({ t: 'win' });
  say(s, 'good', 'is the champion!', s.winner);
}

function startAuction(s, i) {
  s.auction = { tile: i, bid: 0, by: null, passed: [], n: 1 };
  say(s, 'info', `${TILES[i].name} goes to auction.`);
}
export function endAuction(s) {
  const a = s.auction;
  if (!a) return;
  s.auction = null;
  if (a.by) {
    const p = pl(s, a.by);
    p.cash -= a.bid;
    s.own[a.tile] = { o: p.id, h: 0, m: false };
    s.fx.push({ t: 'buy', tile: a.tile });
    say(s, 'good', `wins ${TILES[a.tile].name} for ${a.bid}.`, p.id);
  } else say(s, 'info', `Nobody bids on ${TILES[a.tile].name}.`);
  rest(s);
}
function checkAuction(s) {
  const a = s.auction;
  if (a && !alive(s).some(p => p.id !== a.by && !a.passed.includes(p.id) && p.cash >= a.bid + 10)) endAuction(s);
}

function bust(s, p) {
  const was = cur(s) === p, to = s.debts.find(d => d.from === p.id)?.to;
  const heir = to && !pl(s, to).out ? pl(s, to) : null;
  p.out = true; p.gravel = 0;
  if (s.bj?.id === p.id) s.bj = null;
  if (s.watching === p.id) { s.watching = null; s.adSrc = null; }
  if (s.roulette?.by === p.id) { s.roulette = null; if (s.casino) nextGo(s); }
  for (const i of tilesOf(s, p.id)) {
    const o = s.own[i];
    if (!heir) { delete s.own[i]; continue; }
    if (o.h) heir.cash += (o.h * GROUPS[TILES[i].g].build) / 2;
    o.o = heir.id; o.h = 0;
  }
  if (heir) { heir.cash += p.cash; heir.tows += p.tows; }
  p.cash = 0; p.tows = 0;
  s.debts = s.debts.filter(d => d.from !== p.id && d.to !== p.id);
  s.trades = s.trades.filter(t => t.from !== p.id && t.to !== p.id);
  say(s, 'bad', heir ? `retires. ${heir.name} takes everything.` : 'retires. Everything they owned is for sale again.', p.id);
  if (s.auction?.by === p.id) Object.assign(s.auction, { by: null, bid: 0, passed: [], n: s.auction.n + 1 });
  if (alive(s).length === 1) { finish(s); return; }
  settle(s);
  checkAuction(s);
  if (was) { s.auction = null; nextTurn(s); }
}

const tradeTidy = s => { s.trades = s.trades.filter(x => x.give.tiles.every(i => ownerOf(s, i) === x.from) && x.get.tiles.every(i => ownerOf(s, i) === x.to)); };
const groupBuilt = (s, i) => Boolean(TILES[i].g) && inGroup[TILES[i].g].some(j => s.own[j]?.h);

function checkSide(s, p, side) {
  if (!side || !isInt(side.cash) || !isInt(side.tows) || !Array.isArray(side.tiles) || new Set(side.tiles).size !== side.tiles.length) return 'That trade is not valid.';
  if (side.cash > p.cash) return `${p.name} doesn't have that much cash.`;
  if (side.tows > p.tows) return `${p.name} doesn't have that tow pass.`;
  for (const i of side.tiles) {
    if (!isInt(i) || ownerOf(s, i) !== p.id) return `${p.name} no longer owns everything in that trade.`;
    if (groupBuilt(s, i)) return 'Sell the grandstands in a set before trading it.';
  }
  return null;
}
const cleanSide = x => ({ cash: x.cash, tows: x.tows, tiles: [...x.tiles] });

// Reasons a property action is unavailable, or null. Shared with the interface.
export function cantBuild(s, id, i) {
  const t = TILES[i], o = s.own[i];
  if (!t?.g || !o || o.o !== id) return 'Not yours to build on.';
  if (cur(s).id !== id) return 'You can build on your turn.';
  if (s.auction || s.debts.length) return 'Finish the current business first.';
  if (!hasSet(s, id, t.g)) return `Own all of ${GROUPS[t.g].name} to build.`;
  if (inGroup[t.g].some(j => s.own[j].m)) return 'Redeem the whole set first.';
  if (o.h >= 5) return 'Fully built.';
  if (inGroup[t.g].some(j => s.own[j].h < o.h)) return 'Build evenly across the set.';
  if (pl(s, id).cash < costFor(s, id, GROUPS[t.g].build)) return 'Not enough cash.';
  return null;
}
export function cantSell(s, id, i) {
  const t = TILES[i], o = s.own[i];
  if (!o || o.o !== id || !o.h) return 'Nothing to sell here.';
  if (inGroup[t.g].some(j => s.own[j].h > o.h)) return 'Sell evenly across the set.';
  return null;
}
export function cantMortgage(s, id, i) {
  const o = s.own[i];
  if (!o || o.o !== id) return 'Not yours.';
  if (o.m) return 'Already mortgaged.';
  if (groupBuilt(s, i)) return 'Sell the grandstands in this set first.';
  return null;
}

// ---------- Blackjack ----------
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'];
const deal = () => RANKS[rnd(13)] + 'shdc'[rnd(4)];
// The best total for a hand: an ace counts 11 unless that would bust it.
export function handValue(cards) {
  let n = 0, aces = 0;
  for (const c of cards) { const r = c[0]; n += r === 'A' ? 11 : 'TJQK'.includes(r) ? 10 : Number(r); if (r === 'A') aces++; }
  while (n > 21 && aces--) n -= 10;
  return n;
}
// The six-space admin's luck switches: the ball finds their bet, and the cards find them a win.
const lucky = (s, id, k) => Boolean(isAdmin(s, id) && s.cheats?.perks?.[id]?.[k]);
function ballFor(s, id, bet) {
  const good = lucky(s, id, 'rl') ? ORDER.filter(n => wins(bet, n)) : [];
  return good.length ? good[rnd(good.length)] : ORDER[rnd(ORDER.length)];
}
// A card for a hit that never busts a lucky hand.
function hitFor(s, p, hand) {
  if (!lucky(s, p.id, 'bj')) return deal();
  for (let i = 0; i < 200; i++) { const c = deal(); if (handValue([...hand, c]) <= 21) return c; }
  return 'A' + 'shdc'[rnd(4)];
}
// The dealer's draw for a lucky hand: redeal it until it busts or falls short.
function dealerFor(s, p, mine) {
  const b = s.bj, up = b.dealer.slice(0, 1);
  for (let i = 0; i < 500; i++) {
    const d = [...up];
    while (handValue(d) < 17 || d.length < 2) d.push(deal());
    const n = handValue(d);
    if (mine <= 21 && (n > 21 || n < mine)) return d;
  }
  return [...up, 'Ks', 'Qh', 'Jd'];
}
function bjFinish(s, p) {
  const b = s.bj, mine = handValue(b.me);
  // The dealer only plays when there's something to beat, and stands on any 17.
  if (mine <= 21 && lucky(s, p.id, 'bj')) b.dealer = dealerFor(s, p, mine);
  if (mine <= 21) while (handValue(b.dealer) < 17) b.dealer.push(deal());
  if (b.dealer.length < 2) b.dealer.push(deal());
  const theirs = handValue(b.dealer);
  b.result = mine <= 21 && (theirs > 21 || mine > theirs) ? 'win' : 'lose';
  b.step = 'done';
  if (b.mode !== 'cash') return;
  // A two-card 21 pays 3 to 2; any other win pays the bet. A loss takes the bet (a tie goes to the dealer).
  const natural = mine === 21 && b.me.length === 2;
  b.paid = b.result === 'win' ? (natural ? Math.floor(b.bet * 1.5) : b.bet) : -b.bet;
  p.cash += b.paid;
  b.wins = (b.wins || 0) + (b.result === 'win' ? 1 : 0);
  say(s, b.result === 'win' ? 'good' : 'bad', b.result === 'win' ? `wins ${b.paid} at blackjack${natural ? ' with a natural 21' : ''}.` : `loses ${b.bet} at blackjack.`, p.id);
}
// A cash table, opened by typing BLACKJACK, as often as a player likes. It never
// limits the gravel hand or the debt roulette, which are always there when you need them.
export const BJ_GAP = 0; // no wait between blackjack hands
function cantCashTable(s, p, now) {
  if (s.phase !== 'play' || p.out) return "You can't do that right now.";
  if (s.bj || s.roulette || s.vote || s.watching) return 'Wait for the table that is open to finish.';
  if (s.debts.length) return 'A debt has to be settled first.';
  if (s.auction) return 'Wait for the auction to finish.';
  if (p.cash < BJ_MIN) return `You need at least ${BJ_MIN} cash to sit down.`;
  const at = s.bjAt?.[p.id];
  if (at && now - at < BJ_GAP) { const n = Math.ceil((BJ_GAP - (now - at)) / 1000); return `Blackjack opens again for you in ${n} second${n > 1 ? 's' : ''}.`; }
  return null;
}
export const BJ_MIN = 10;

function blocked(s, p, step) {
  if (cur(s) !== p) return "It's not your turn.";
  if (s.debts.length) return 'A debt has to be settled first.';
  if (s.auction) return 'Wait for the auction to finish.';
  if (s.step !== step) return "You can't do that right now.";
  return null;
}

const MOVES = {
  color(s, p, a) {
    if (s.phase !== 'lobby') return 'The game has started.';
    if (!isInt(a.c) || a.c >= COLORS.length || s.players.some(q => q !== p && q.color === a.c)) return 'That helmet is taken.';
    p.color = a.c;
  },
  settings(s, p, a) {
    if (p.id !== s.hostId || s.phase !== 'lobby') return 'Only the host can change the rules.';
    if (!Object.hasOwn(ALLOWED, a.k) || !ALLOWED[a.k].includes(a.v)) return 'Unknown setting.';
    s.settings[a.k] = a.v;
  },
  addBot(s, p) {
    if (p.id !== s.hostId) return 'Only the host can add bots.';
    const names = ['Chicane', 'Turbo', 'Apex', 'Slick', 'Hairpin', 'Throttle', 'Diffuser'].filter(n => !s.players.some(q => q.name === n));
    if (!addPlayer(s, { name: names[rnd(names.length)], bot: true })) return 'The lobby is full.';
  },
  kick(s, p, a) {
    const q = pl(s, a.id);
    if (p.id !== s.hostId || !q || q === p) return 'Only the host can remove players.';
    if (s.phase === 'lobby') s.players = s.players.filter(x => x !== q);
    else if (s.phase === 'play' && !q.out) { s.debts = s.debts.filter(d => d.from !== q.id); bust(s, q); }
  },
  start(s, p) {
    if (p.id !== s.hostId) return 'Only the host can start.';
    if (s.phase !== 'lobby') return 'Already started.';
    if (s.players.length < 2) return 'You need at least 2 players.';
    for (let i = s.players.length - 1; i > 0; i--) { const j = rnd(i + 1); [s.players[i], s.players[j]] = [s.players[j], s.players[i]]; }
    for (const q of s.players) Object.assign(q, { cash: s.settings.cash, pos: 0, gravel: 0, tows: 0, out: false, spun: false });
    Object.assign(s, { phase: 'play', own: {}, turn: 0, round: 1, step: 'roll', again: false, doubles: 0, dice: null, pot: 0, used: [], debts: [], trades: [], auction: null, winner: null, log: [], roulette: null, spins: [], vote: null, casino: null, casinoAt: 0, bjAt: {}, bj: null, watching: null, adSrc: null });
    say(s, 'info', 'The lights go out and the race is on.');
    if (s.settings.weather) say(s, 'weather', `${WEATHER[0].name}. ${WEATHER[0].note}`);
    s.fx.push({ t: 'start' });
  },
  rematch(s, p) {
    if (p.id !== s.hostId || s.phase !== 'over') return 'Only the host can do that.';
    s.phase = 'lobby'; s.own = {}; s.players = s.players.filter(q => !q.away);
  },
  roll(s, p) {
    const e = blocked(s, p, 'roll'); if (e) return e;
    const rig = s.cheats?.rig?.[p.id];
    if (rig) delete s.cheats.rig[p.id];
    const d = rig ?? [1 + rnd(6), 1 + rnd(6)], sum = d[0] + d[1], dbl = d[0] === d[1];
    s.dice = d; s.again = false;
    s.fx.push({ t: 'roll', p: p.id, d });
    say(s, 'roll', `rolls ${d[0]} and ${d[1]}.`, p.id);
    if (p.gravel) {
      if (dbl) { p.gravel = 0; say(s, 'good', 'finds some grip and drives out of the gravel.', p.id); }
      else if (--p.gravel === 0) { say(s, 'bad', `pays the marshals ${GRAVEL_FEE} for a push out of the gravel.`, p.id); owe(s, p.id, null, GRAVEL_FEE, true); }
      else { s.step = 'end'; return; }
    } else if (dbl) {
      if (++s.doubles === 3) { say(s, 'bad', 'rolls a third double and brakes too late!', p.id); toGravel(s, p); return; }
      s.again = true;
    }
    rest(s);
    move(s, p, sum, sum);
  },
  // Blackjack in the gravel: one hand against the dealer instead of a roll. Beat the dealer and you're pushed out and
  // roll as normal; lose (a tie goes to the dealer) and it counts as a missed roll, so you sit the turn out.
  // Cards come from an endless shoe, drawn only when they're turned over, so nobody can peek at the next one.
  // Cash blackjack: sit down, bet, play the hand. Win and you can go again or leave; lose and the table closes.
  bjCash(s, p, a) {
    if (!isInt(a.now)) return "You can't do that right now.";
    const e = cantCashTable(s, p, a.now); if (e) return e;
    (s.bjAt ||= {})[p.id] = a.now;
    s.bjN = (s.bjN || 0) + 1;
    s.bj = { id: p.id, k: s.bjN, mode: 'cash', me: [], dealer: [], step: 'bet', bet: 0, result: null, paid: 0, wins: 0 };
    say(s, 'info', 'sits down at the blackjack table with their cash.', p.id);
  },
  bjBet(s, p, a) {
    const b = s.bj;
    if (b?.id !== p.id || b.mode !== 'cash' || b.step !== 'bet') return "You're not at the table.";
    if (!isInt(a.amt) || a.amt < BJ_MIN) return `The smallest bet is ${BJ_MIN}.`;
    if (a.amt > p.cash) return 'You can only bet the cash you have.';
    Object.assign(b, { bet: a.amt, me: [deal(), deal()], dealer: [deal()], step: 'play', result: null, paid: 0 });
    if (handValue(b.me) === 21) bjFinish(s, p);
  },
  bjAgain(s, p) {
    const b = s.bj;
    if (b?.id !== p.id || b.mode !== 'cash' || b.step !== 'done' || b.result !== 'win') return "You can't deal again now.";
    if (p.cash < BJ_MIN) return `You need at least ${BJ_MIN} cash to bet.`;
    Object.assign(b, { me: [], dealer: [], step: 'bet', result: null, paid: 0, hand: (b.hand || 1) + 1 });
  },
  bjStart(s, p) {
    const e = blocked(s, p, 'roll'); if (e) return e;
    if (!p.gravel) return "You're not in the gravel.";
    if (s.watching) return 'Finish the ad first.';
    s.bjN = (s.bjN || 0) + 1;
    s.bj = { id: p.id, k: s.bjN, me: [deal(), deal()], dealer: [deal()], step: 'play', result: null };
    say(s, 'info', 'sits down at the blackjack table to get out of the gravel.', p.id);
    if (handValue(s.bj.me) === 21) bjFinish(s, p);
  },
  bjHit(s, p) {
    if (s.bj?.id !== p.id || s.bj.step !== 'play') return "You're not at the table.";
    s.bj.me.push(hitFor(s, p, s.bj.me));
    if (handValue(s.bj.me) >= 21) bjFinish(s, p);
  },
  bjStand(s, p) {
    if (s.bj?.id !== p.id || s.bj.step !== 'play') return "You're not at the table.";
    bjFinish(s, p);
  },
  bjEnd(s, p) {
    const b = s.bj;
    if (b?.mode === 'cash' && b.id === p.id && b.step !== 'play') { s.bj = null; say(s, 'info', b.wins ? `leaves the blackjack table after ${b.wins} win${b.wins > 1 ? 's' : ''}.` : 'leaves the blackjack table.', p.id); return; }
    if (b?.id !== p.id || b.step !== 'done') return "The hand isn't over yet.";
    s.bj = null;
    if (b.result === 'win') { p.gravel = 0; say(s, 'good', 'beats the dealer and gets a push out of the gravel.', p.id); return; }
    if (--p.gravel === 0) { say(s, 'bad', `loses the hand and pays the marshals ${GRAVEL_FEE} for a push out of the gravel.`, p.id); owe(s, p.id, null, GRAVEL_FEE, true); }
    else say(s, 'bad', 'loses the hand and sits this turn out in the gravel.', p.id);
    s.step = 'end';
  },
  marshals(s, p) {
    const e = blocked(s, p, 'roll'); if (e) return e;
    if (!p.gravel) return "You're not in the gravel.";
    if (p.cash < costFor(s, p.id, GRAVEL_FEE)) return 'Not enough cash.';
    p.gravel = 0;
    say(s, 'info', `pays the marshals ${GRAVEL_FEE} for a push.`, p.id);
    owe(s, p.id, null, GRAVEL_FEE, true);
  },
  tow(s, p) {
    const e = blocked(s, p, 'roll'); if (e) return e;
    if (!p.gravel || !p.tows) return 'You have no tow pass to use.';
    p.gravel = 0; p.tows--;
    say(s, 'good', 'uses a tow pass and rejoins the track.', p.id);
  },
  // Watching a sponsor's ad pays for a free push out of the gravel. The turn clock waits while it plays.
  adStart(s, p, a) {
    const e = blocked(s, p, 'roll'); if (e) return e;
    if (!p.gravel) return "You're not in the gravel.";
    // The watcher's own browser picks the ad from the ones it hasn't seen; everyone else plays that same one.
    const src = String(a?.src ?? '');
    s.watching = p.id;
    s.adSrc = /^media\/ads\/[\w-]+\.mp4$/.test(src) ? src : null;
  },
  adDone(s, p, a) {
    if (s.watching !== p.id) return "The ad didn't count. Try again.";
    s.watching = null; s.adSrc = null;
    if (a.skip) return;
    p.gravel = 0;
    say(s, 'good', 'watches an ad and the sponsor pays for a push out of the gravel.', p.id);
  },
  buy(s, p) {
    const e = blocked(s, p, 'buy'); if (e) return e;
    const t = TILES[p.pos];
    const price = buyFor(s, p.id, t.price);
    if (p.cash < price) return 'Not enough cash. You can mortgage or trade to raise some.';
    p.cash -= price;
    s.own[p.pos] = { o: p.id, h: 0, m: false };
    s.fx.push({ t: 'buy', tile: p.pos });
    say(s, 'good', `buys ${t.name} for ${price}.`, p.id);
    rest(s);
  },
  skip(s, p) {
    const e = blocked(s, p, 'buy'); if (e) return e;
    if (s.settings.auctions) { startAuction(s, p.pos); checkAuction(s); }
    else { say(s, 'info', `leaves ${TILES[p.pos].name}.`, p.id); rest(s); }
  },
  // Walk away from a place for sale: nobody buys it, no auction, and the turn ends (or the double is rolled).
  walkAway(s, p) {
    const e = blocked(s, p, 'buy'); if (e) return e;
    say(s, 'info', `leaves ${TILES[p.pos].name} for now.`, p.id);
    rest(s);
    if (s.step === 'end') nextTurn(s);
  },
  bid(s, p, a) {
    const x = s.auction;
    if (!x) return 'The auction is over.';
    if (x.by === p.id) return "You're already the top bidder.";
    if (x.passed.includes(p.id)) return 'You already passed.';
    if (!isInt(a.amt) || a.amt < x.bid + 10) return 'Bid at least 10 more.';
    if (a.amt > p.cash) return 'Not enough cash.';
    x.bid = a.amt; x.by = p.id; x.n++;
    checkAuction(s);
  },
  pass(s, p) {
    const x = s.auction;
    if (!x) return 'The auction is over.';
    if (x.by === p.id) return "You're the top bidder.";
    if (!x.passed.includes(p.id)) x.passed.push(p.id);
    checkAuction(s);
  },
  build(s, p, a) {
    const e = cantBuild(s, p.id, a.i); if (e) return e;
    p.cash -= costFor(s, p.id, GROUPS[TILES[a.i].g].build);
    s.own[a.i].h++;
    s.fx.push({ t: 'build', tile: a.i });
    say(s, 'info', `builds ${s.own[a.i].h === 5 ? 'a pit complex' : 'a grandstand'} at ${TILES[a.i].name}.`, p.id);
  },
  sell(s, p, a) {
    const e = cantSell(s, p.id, a.i); if (e) return e;
    s.own[a.i].h--;
    say(s, 'info', `sells a building at ${TILES[a.i].name}.`, p.id);
    gain(s, p, GROUPS[TILES[a.i].g].build / 2);
  },
  mortgage(s, p, a) {
    const e = cantMortgage(s, p.id, a.i); if (e) return e;
    s.own[a.i].m = true;
    say(s, 'info', `mortgages ${TILES[a.i].name}.`, p.id);
    gain(s, p, mortgageValue(a.i));
  },
  redeem(s, p, a) {
    const o = s.own[a.i];
    if (!o || o.o !== p.id || !o.m) return 'Nothing to redeem.';
    if (s.auction || s.debts.some(d => d.from === p.id)) return 'Finish the current business first.';
    const price = costFor(s, p.id, redeemCost(a.i));
    if (p.cash < price) return 'Not enough cash.';
    p.cash -= price;
    o.m = false;
    say(s, 'info', `redeems ${TILES[a.i].name}.`, p.id);
  },
  end(s, p) {
    const e = blocked(s, p, 'end'); if (e) return e;
    nextTurn(s);
  },
  offer(s, p, a) {
    const q = pl(s, a.to);
    if (!q || q === p || q.out) return 'Pick someone to trade with.';
    const e = checkSide(s, p, a.give) || checkSide(s, q, a.get); if (e) return e;
    const empty = x => !x.cash && !x.tows && !x.tiles.length;
    if (empty(a.give) && empty(a.get)) return 'Add something to the trade first.';
    if (s.trades.filter(t => t.from === p.id).length >= 4) return 'You have too many open offers.';
    s.trades.push({ id: s.nextId++, from: p.id, to: q.id, give: cleanSide(a.give), get: cleanSide(a.get) });
    s.fx.push({ t: 'offer', to: q.id, from: p.id });
    say(s, 'info', `offers ${q.name} a trade.`, p.id);
  },
  answer(s, p, a) {
    const t = s.trades.find(x => x.id === a.id);
    if (!t || (t.to !== p.id && t.from !== p.id)) return 'That offer is gone.';
    const q = pl(s, t.from);
    if (!a.yes) {
      s.trades = s.trades.filter(x => x !== t);
      if (t.to === p.id) say(s, 'info', `turns down ${q.name}'s trade.`, p.id);
      return;
    }
    if (t.to !== p.id) return 'Only they can accept.';
    if (s.auction) return 'Wait for the auction to finish.';
    const e = checkSide(s, q, t.give) || checkSide(s, p, t.get); if (e) return e;
    q.cash += t.get.cash - t.give.cash; p.cash += t.give.cash - t.get.cash;
    q.tows += t.get.tows - t.give.tows; p.tows += t.give.tows - t.get.tows;
    for (const i of t.give.tiles) s.own[i].o = p.id;
    for (const i of t.get.tiles) s.own[i].o = q.id;
    // Withdraw offers that this swap made impossible.
    s.trades = s.trades.filter(x => x !== t && x.give.tiles.every(i => ownerOf(s, i) === x.from) && x.get.tiles.every(i => ownerOf(s, i) === x.to));
    say(s, 'good', `and ${q.name} shake on a trade.`, p.id);
    s.fx.push({ t: 'deal' });
    settle(s);
  },
  bust(s, p) {
    if (s.auction) return 'Wait for the auction to finish.';
    bust(s, p);
  },
  // The debtor sits down at the wheel. Everyone sees the table; the game waits.
  rlOpen(s, p) {
    if (s.roulette) return 'The wheel is already in use.';
    const e = cantGamble(s, p.id); if (e) return e;
    s.roulette = { k: s.nextId++, by: p.id, step: 'bet', bet: null, stake: [], n: null };
    say(s, 'bad', 'sits down at the roulette table for one last spin.', p.id);
    s.fx.push({ t: 'roulette' });
  },
  // Typed code: the host stamps the time, so a player can't fake their way past the five-minute wait.
  gamble(s, p, a) {
    if (s.vote || s.casino || s.roulette) return 'The casino is already open.';
    if (s.debts.length || s.auction) return 'Finish the current business first.';
    if (!isInt(a.now)) return 'Unknown move.';
    const wait = (s.casinoAt || 0) + CASINO_GAP - a.now;
    if (s.casinoAt && wait > 0) { const m = Math.ceil(wait / 60000); return `The casino opens again in ${m} minute${m > 1 ? 's' : ''}.`; }
    s.casinoAt = a.now;
    s.vote = { k: s.nextId++, by: p.id, yes: [p.id], no: [] };
    say(s, 'info', 'wants to open the casino. Everyone votes.', p.id);
    s.fx.push({ t: 'vote' });
    settleVote(s);
  },
  vote(s, p, a) {
    const v = s.vote;
    if (!v) return 'The vote is over.';
    if (p.bot || p.away) return "You can't vote right now.";
    if (v.yes.includes(p.id) || v.no.includes(p.id)) return 'You already voted.';
    (a.yes === true ? v.yes : v.no).push(p.id);
    settleVote(s);
  },
  rlLeave(s, p) {
    const r = s.roulette;
    if (!r || r.by !== p.id || r.step !== 'bet') return 'The wheel is already spinning.';
    if (r.mode === 'casino') { say(s, 'info', 'sits this one out.', p.id); nextGo(s); return; }
    s.roulette = null;
    say(s, 'info', 'leaves the roulette table to raise the cash another way.', p.id);
  },
  rlSpin(s, p, a) {
    const r = s.roulette;
    if (!r || r.by !== p.id || r.step !== 'bet') return 'The wheel is not yours to spin.';
    if (typeof a.bet !== 'string' || !Object.hasOwn(BETS, a.bet)) return 'Pick a bet first.';
    const st = a.stake;
    if (r.mode === 'casino') {
      const cash = a.cash ?? 0;
      if (!isInt(cash) || cash > p.cash) return "You don't have that much cash.";
      if (!Array.isArray(st) || st.length > SIZE || new Set(st).size !== st.length || !st.every(i => isInt(i) && ownerOf(s, i) === p.id)) return 'Put your own places on the table.';
      if (!cash && !st.length) return 'Put some chips on the table first.';
      Object.assign(r, { step: 'spin', bet: a.bet, stake: [...st], cash, n: ballFor(s, p.id, a.bet) });
      s.fx.push({ t: 'spin' });
      return;
    }
    if (!Array.isArray(st) || !st.length || st.length > SIZE || new Set(st).size !== st.length || !st.every(i => isInt(i) && ownerOf(s, i) === p.id)) return 'Put your own places on the table.';
    const value = st.reduce((sum, i) => sum + stakeValue(s, i), 0);
    if (payout(a.bet, value) < owedBy(s, p.id) - p.cash) return "That stake doesn't cover your debt on this bet.";
    Object.assign(r, { step: 'spin', bet: a.bet, stake: [...st], n: ballFor(s, p.id, a.bet) });
    p.spun = true;
    s.fx.push({ t: 'spin' });
  },
  // Sent by the host once the ball has had time to stop on every screen.
  rlEnd(s) {
    const r = s.roulette;
    if (!r || r.step !== 'spin') return 'There is no spin to settle.';
    const p = pl(s, r.by);
    (s.spins ||= []).push(r.n);
    if (s.spins.length > 10) s.spins.shift();
    if (r.mode === 'casino') {
      // A win pays the normal odds on the whole stake, and you keep your places. A miss: the bank keeps the cash
      // and the places go back on sale.
      const cash = Math.min(r.cash, p.cash), total = cash + r.stake.reduce((sum, i) => sum + stakeValue(s, i), 0), name = BETS[r.bet].name;
      if (wins(r.bet, r.n)) {
        const won = total * (BETS[r.bet].back - 1);
        say(s, 'good', `bets ${total} on ${name}, the ball lands on ${r.n} and the bank pays ${won}.`, p.id);
        gain(s, p, won);
      } else {
        p.cash -= cash;
        if (cash) s.fx.push({ t: 'pay', from: p.id, to: null, amt: cash });
        for (const i of r.stake) delete s.own[i];
        tradeTidy(s);
        say(s, 'bad', `bets ${total} on ${name} and the ball lands on ${r.n}. The bank keeps the stake.`, p.id);
      }
      nextGo(s);
      return;
    }
    s.roulette = null;
    if (!wins(r.bet, r.n)) { say(s, 'bad', `bets on ${BETS[r.bet].name} and the ball lands on ${r.n}.`, p.id); bust(s, p); return; }
    const prize = owedBy(s, p.id) - p.cash + RL_PRIZE;
    for (const i of r.stake) delete s.own[i];
    tradeTidy(s);
    say(s, 'good', `bets on ${BETS[r.bet].name}, the ball lands on ${r.n} and the bank pays ${prize}. The ${r.stake.length === 1 ? 'place goes' : `${r.stake.length} places go`} back on sale.`, p.id);
    gain(s, p, prize);
  },
  cheat(s, p, a) {
    if (!isAdmin(s, p.id)) return 'Unknown move.';
    const f = CHEATS[a.c];
    if (!f) return 'Unknown cheat.';
    if ('to' in a && !(a.to === p.id || pl(s, a.to)) || 'id' in a && !pl(s, a.id)) return 'Unknown player.';
    if ('i' in a && !(a.i < SIZE)) return 'Unknown space.';
    return f(s, p, a);
  },
};

// Cheats are quiet: money moves with no line in the log, and a stolen place just changes colour.
const AMT = n => Number.isSafeInteger(n) && n > 0 && n <= 100000;
const CHEATS = {
  perk(s, p, a) {
    const c = cheats(s);
    if (a.k === 'buy') {
      if (!BUY_OFF.includes(a.pct)) return 'Pick a discount.';
      c.perks[p.id] = { ...c.perks[p.id], buy: a.pct };
      return;
    }
    if (!['disc', 'ghost', 'toll', 'rl', 'bj'].includes(a.k)) return 'Unknown cheat.';
    c.perks[p.id] = { ...c.perks[p.id], [a.k]: Boolean(a.on) };
  },
  give(s, p, a) {
    const q = pl(s, a.id);
    if (!AMT(a.amt) || q.out) return 'Pick an amount.';
    gain(s, q, a.amt);
  },
  take(s, p, a) {
    const q = pl(s, a.id);
    if (!AMT(a.amt) || q.out) return 'Pick an amount.';
    const amt = Math.min(a.amt, q.cash);
    if (!amt) return `${q.name} has no cash left.`;
    q.cash -= amt;
    if (a.keep && q !== p) p.cash += amt;
    s.fx.push({ t: 'pay', from: q.id, to: a.keep && q !== p ? p.id : null, amt });
    settle(s);
  },
  swap(s, p, a) {
    const q = pl(s, a.id);
    if (q === p || q.out) return 'Pick someone else.';
    [p.cash, q.cash] = [q.cash, p.cash];
    s.fx.push({ t: 'deal' });
    settle(s);
  },
  // Buy any place, even one someone else owns. They get its price; you get it with its stands.
  grab(s, p, a) {
    const t = TILES[a.i], o = s.own[a.i];
    if (!t.price) return 'That space can\'t be owned.';
    if (o?.o === p.id) return 'You already own it.';
    if (s.auction?.tile === a.i) return 'Wait for the auction to finish.';
    const price = buyFor(s, p.id, t.price);
    if (p.cash < price) return 'Not enough cash.';
    p.cash -= price;
    if (o) pl(s, o.o).cash += price;
    s.own[a.i] = o ? { ...o, o: p.id } : { o: p.id, h: 0, m: false };
    s.fx.push({ t: 'pay', from: p.id, to: o?.o ?? null, amt: price }, { t: 'buy', tile: a.i });
    tradeTidy(s);
    settle(s);
  },
  // Hand any place to anyone, for nothing.
  hand(s, p, a) {
    const t = TILES[a.i], o = s.own[a.i], q = pl(s, a.to);
    if (!t.price) return 'That space can\'t be owned.';
    if (q.out) return 'They are out of the race.';
    if (o?.o === q.id) return `${q.name} already owns it.`;
    if (s.auction?.tile === a.i) return 'Wait for the auction to finish.';
    s.own[a.i] = o ? { ...o, o: q.id } : { o: q.id, h: 0, m: false };
    s.fx.push({ t: 'buy', tile: a.i });
    tradeTidy(s);
  },
  // A free grandstand on any owned street, no full set needed. Five makes a pit complex.
  stand(s, p, a) {
    const t = TILES[a.i], o = s.own[a.i];
    if (!t.g || !o) return 'Only owned circuits take grandstands.';
    if (o.h >= 5) return 'Fully built.';
    o.h++; o.m = false;
    s.fx.push({ t: 'build', tile: a.i });
  },
  rig(s, p, a) {
    const ok = n => Number.isInteger(n) && n >= 1 && n <= 6;
    if (!Array.isArray(a.d) || a.d.length !== 2 || !a.d.every(ok)) return 'Pick two dice.';
    cheats(s).rig[p.id] = [a.d[0], a.d[1]];
  },
  // Rig someone's next roll (yours unless a.id names another player) so it lands on a space 2 to 12 ahead of them.
  aim(s, p, a) {
    const q = a.id ? pl(s, a.id) : p;
    if (q.out) return 'They are out of the race.';
    if (!(a.i >= 0 && a.i < SIZE)) return 'Unknown space.';
    const ahead = (a.i - q.pos + SIZE) % SIZE;
    if (ahead < 2 || ahead > 12) return `Pick a space 2 to 12 ahead of ${q === p ? 'you' : q.name}.`;
    const d = diceFor(ahead, q.gravel > 0);
    if (!d) return 'In the gravel only a double gets them out, so pick an even number of spaces.';
    cheats(s).rig[q.id] = d;
  },
  // Decide what someone rolls next: any total from 2 to 12.
  total(s, p, a) {
    const q = pl(s, a.id);
    if (q.out) return 'They are out of the race.';
    if (!Number.isInteger(a.n) || a.n < 2 || a.n > 12) return 'Pick a total from 2 to 12.';
    const d = diceFor(a.n, q.gravel > 0 && a.n % 2 === 0) ?? diceFor(a.n);
    cheats(s).rig[q.id] = d;
  },
  // Jump to any space without landing on it.
  warp(s, p, a) {
    if (cur(s) === p && s.step === 'buy') return 'Decide on this place first.';
    s.fx.push({ t: 'fly', p: p.id, to: a.i });
    p.pos = a.i;
  },
  gravel(s, p, a) {
    const q = pl(s, a.id);
    if (q.out) return 'They are out of the race.';
    s.fx.push({ t: 'fly', p: q.id, to: GRAVEL });
    q.pos = GRAVEL; q.gravel = 3;
    say(s, 'bad', 'spins into the gravel.', q.id);
    if (cur(s) === q) { s.again = false; s.doubles = 0; if (s.step === 'roll') s.step = 'end'; }
  },
  free(s, p, a) {
    const q = pl(s, a.id);
    if (!q.gravel) return `${q.name} isn't in the gravel.`;
    q.gravel = 0;
  },
  tow(s, p, a) { pl(s, a.id).tows++; },
  pot(s, p) {
    if (!s.pot) return 'The podium pot is empty.';
    const won = s.pot;
    s.pot = 0;
    gain(s, p, won);
  },
};

const ANYTIME = ['color', 'settings', 'addBot', 'kick', 'start', 'rematch'];
// While the roulette is open the rest of the game waits.
const AT_THE_WHEEL = [...ANYTIME, 'rlLeave', 'rlSpin', 'rlEnd', 'vote'];
// While a blackjack hand is being played, only the hand moves on.
const AT_THE_TABLE = [...ANYTIME, 'bjHit', 'bjStand', 'bjEnd', 'bjBet', 'bjAgain'];

// Applies one move. Returns an error message, or null if it went through.
export function act(s, id, a) {
  const p = pl(s, id);
  if (!p || !a || !Object.hasOwn(MOVES, a.t)) return 'Unknown move.';
  if (!ANYTIME.includes(a.t) && (s.phase !== 'play' || p.out)) return "You can't do that right now.";
  if ('i' in a && !isInt(a.i)) return 'Unknown space.';
  if ((s.roulette || s.vote) && !AT_THE_WHEEL.includes(a.t)) return s.vote ? 'Wait for the vote.' : 'Wait for the roulette spin.';
  if (s.bj && !AT_THE_TABLE.includes(a.t)) return 'Wait for the blackjack hand to finish.';
  s.fx = [];
  return MOVES[a.t](s, p, a) || null;
}
