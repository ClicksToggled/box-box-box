// Plays for bots, and for friends who have dropped out until they return.
import { TILES, GROUPS, inGroup } from './board.js';
import { cur, pl, alive, tilesOf, hasSet, ownerOf, cantBuild, cantSell, cantMortgage, redeemCost } from './engine.js';

const completes = (s, id, i) => Boolean(TILES[i].g) && inGroup[TILES[i].g].every(j => j === i || ownerOf(s, j) === id);
const family = i => (TILES[i].g ? inGroup[TILES[i].g] : TILES.flatMap((t, j) => (t.type === TILES[i].type ? [j] : [])));
const started = (s, id, i) => family(i).some(j => j !== i && ownerOf(s, j) === id);

function value(s, id, i) {
  const base = TILES[i].price * (s.own[i]?.m ? 0.55 : 1);
  return base * (completes(s, id, i) ? 2 : started(s, id, i) ? 1.25 : 1);
}

function likes(s, me, t) {
  let get = t.give.cash + t.give.tows * 40, lose = t.get.cash + t.get.tows * 40;
  for (const i of t.give.tiles) get += value(s, me, i);
  for (const i of t.get.tiles) {
    const breaksSet = TILES[i].g && hasSet(s, me, TILES[i].g) ? TILES[i].price * 2.5 : 0;
    lose += Math.max(value(s, me, i), breaksSet, value(s, t.from, i) * 0.85);
  }
  return get >= lose * 1.05;
}

function raise(s, p) {
  const tiles = tilesOf(s, p.id);
  const spare = tiles.filter(i => !cantMortgage(s, p.id, i)).sort((a, b) => value(s, p.id, a) - value(s, p.id, b))[0];
  if (spare !== undefined) return { t: 'mortgage', i: spare };
  const sell = tiles.filter(i => !cantSell(s, p.id, i)).sort((a, b) => TILES[a].price - TILES[b].price)[0];
  return sell !== undefined ? { t: 'sell', i: sell } : { t: 'bust' };
}

function wantsTrade(s, p) {
  for (const g in inGroup) {
    const missing = inGroup[g].filter(i => ownerOf(s, i) !== p.id), i = missing[0], o = ownerOf(s, i);
    if (missing.length !== 1 || !o || inGroup[g].some(j => s.own[j].h) || s.trades.some(x => x.from === p.id)) continue;
    const cash = Math.floor(Math.min(p.cash - 150, TILES[i].price * 1.9) / 10) * 10;
    if (cash >= TILES[i].price * 1.2) return { t: 'offer', to: o, give: { cash, tows: 0, tiles: [] }, get: { cash: 0, tows: 0, tiles: [i] } };
  }
  return null;
}

// The next player to be played automatically, with their move. `memo` remembers when each bot last asked to trade.
export function autoMove(s, isAuto, memo) {
  if (s.phase !== 'play') return null;
  const auto = p => p && !p.out && isAuto(p);
  // Bots never gamble. A friend who drops out mid-bet walks away from the table; a spin in progress settles itself.
  if (s.vote || s.bj) return null;
  if (s.roulette) { const p = pl(s, s.roulette.by); return s.roulette.step === 'bet' && auto(p) ? { p, a: { t: 'rlLeave' } } : null; }
  if (s.auction) {
    const a = s.auction;
    const p = alive(s).find(q => auto(q) && q.id !== a.by && !a.passed.includes(q.id));
    if (!p) return null;
    const cap = p.bot ? Math.min(p.cash - 40, value(s, p.id, a.tile) * 0.92) : 0;
    const step = a.bid < cap * 0.5 ? 50 : 10;
    return { p, a: a.bid + step <= cap ? { t: 'bid', amt: a.bid + step } : { t: 'pass' } };
  }
  const t = s.trades.find(x => auto(pl(s, x.to)));
  if (t) { const p = pl(s, t.to); return { p, a: { t: 'answer', id: t.id, yes: p.bot && likes(s, p.id, t) } }; }
  if (s.debts.length) { const p = pl(s, s.debts[0].from); return auto(p) ? { p, a: raise(s, p) } : null; }

  const p = cur(s);
  if (!auto(p)) return null;
  if (s.step === 'buy') {
    const keep = completes(s, p.id, p.pos) ? 0 : 80;
    return { p, a: { t: p.cash - TILES[p.pos].price >= keep ? 'buy' : 'skip' } };
  }
  if (s.step === 'roll' && p.gravel) {
    if (p.tows) return { p, a: { t: 'tow' } };
    if (p.cash > 400 && s.round < 20) return { p, a: { t: 'marshals' } };
  }
  if (p.bot) {
    const tiles = tilesOf(s, p.id);
    const site = tiles.filter(i => !cantBuild(s, p.id, i) && p.cash - GROUPS[TILES[i].g].build > 220)
      .sort((a, b) => s.own[a].h - s.own[b].h || TILES[b].price - TILES[a].price)[0];
    if (site !== undefined) return { p, a: { t: 'build', i: site } };
    const back = tiles.find(i => s.own[i].m && p.cash - redeemCost(i) > 350);
    if (back !== undefined) return { p, a: { t: 'redeem', i: back } };
    if (s.step === 'end' && (memo[p.id] ?? -9) + 4 <= s.round) {
      const a = wantsTrade(s, p);
      memo[p.id] = s.round;
      if (a) return { p, a };
    }
  }
  return { p, a: { t: s.step } };
}
