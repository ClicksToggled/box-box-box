// Plays full games between bots and checks the books after every move.
import assert from 'node:assert/strict';
import { newGame, addPlayer, act, endAuction, alive, pl } from '../js/engine.js';
import { autoMove } from '../js/bot.js';
import { TILES, inGroup } from '../js/board.js';

const GAMES = 400, rounds = [];
let unfinished = 0, trades = 0, piers = 0;

function start(n, set = {}) {
  const s = newGame();
  for (let i = 0; i < n; i++) addPlayer(s, { name: 'Bot' + i, bot: true });
  s.hostId = s.players[0].id;
  Object.assign(s.settings, set);
  assert.equal(act(s, s.hostId, { t: 'start' }), null);
  return s;
}
function check(s) {
  for (const p of s.players) {
    assert(Number.isSafeInteger(p.cash) && p.cash >= 0, `cash ${p.cash}`);
    assert(p.pos >= 0 && p.pos < 36);
  }
  for (const i in s.own) {
    const o = s.own[i];
    assert(!pl(s, o.o).out && o.h >= 0 && o.h <= 5);
    if (o.h) {
      const hs = inGroup[TILES[i].g].map(j => s.own[j].h);
      assert(Math.max(...hs) - Math.min(...hs) <= 1);
    }
  }
}

for (let g = 0; g < GAMES; g++) {
  const s = start(2 + (g % 5), { rounds: g % 4 ? 0 : 25, auctions: g % 3 > 0, weather: g % 7 > 0 });
  const memo = {};
  let n = 0;
  while (s.phase === 'play' && n++ < 30000) {
    const m = autoMove(s, () => true, memo);
    if (!m) { assert(s.auction, 'stuck'); endAuction(s); continue; }
    const e = act(s, m.p.id, m.a);
    assert.equal(e, null, `${JSON.stringify(m.a)}: ${e}`);
    if (s.fx.some(f => f.t === 'deal')) trades++;
    if (m.a.t === 'build' && s.own[m.a.i].h === 5) piers++;
    check(s);
  }
  if (s.phase === 'over') { assert(!pl(s, s.winner).out); rounds.push(s.round); } else unfinished++;
}

// Bad input from a tampered client must be refused, never thrown.
{
  const s = start(3), [a, b] = s.players, side = { cash: 0, tows: 0, tiles: [] };
  const bad = [
    [b.id, { t: 'roll' }], [a.id, { t: 'constructor' }], [a.id, { t: 'buy' }], [a.id, { t: 'build', i: 1 }], [a.id, { t: 'build', i: 999 }],
    [a.id, { t: 'mortgage', i: '__proto__' }], [a.id, { t: 'offer', to: b.id, give: { ...side, cash: -50 }, get: side }],
    [a.id, { t: 'offer', to: b.id, give: { ...side, cash: 1e9 }, get: side }], [a.id, { t: 'offer', to: b.id }], ['nobody', { t: 'roll' }], [a.id, null],
  ];
  for (const [id, m] of bad) assert(act(s, id, m), `accepted ${JSON.stringify(m)}`);
  assert.equal(alive(s).length, 3);
}

rounds.sort((x, y) => x - y);
console.log(`${GAMES} games, ${unfinished} unfinished, median ${rounds[rounds.length >> 1]} rounds, longest ${rounds.at(-1)}, ${trades} trades, ${piers} pit complexes. All checks passed.`);
