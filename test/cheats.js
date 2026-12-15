// The admin's dice and discount cheats.
import assert from 'node:assert/strict';
import { newGame, addPlayer, act, makeAdmin, buyFor, diceFor } from '../js/engine.js';
import { TILES, SIZE } from '../js/board.js';

function game() {
  const s = newGame();
  for (const name of ['Ana', 'Bo']) addPlayer(s, { name });
  s.hostId = s.players[0].id;
  assert.equal(act(s, s.hostId, { t: 'start' }), null);
  const ana = s.players.find(p => p.name === 'Ana'), bo = s.players.find(p => p.name === 'Bo');
  makeAdmin(s, ana.id);
  s.turn = s.players.indexOf(ana);
  return { s, ana, bo };
}
const cheat = (s, p, a) => act(s, p.id, { t: 'cheat', ...a });

// Dice for a total: never a double unless the total needs one or the gravel does.
for (let n = 2; n <= 12; n++) { const d = diceFor(n); assert.equal(d[0] + d[1], n); assert(d.every(x => x >= 1 && x <= 6)); if (n !== 2 && n !== 12) assert.notEqual(d[0], d[1]); }
assert.deepEqual(diceFor(8, true), [4, 4]); assert.equal(diceFor(7, true), null);

// Only the admin can cheat.
{ const { s, bo } = game(); assert(cheat(s, bo, { c: 'total', id: bo.id, n: 7 })); }

// Land on: rig your roll onto a place 2 to 12 ahead, then buy it.
{
  const { s, ana } = game();
  const target = TILES.findIndex((t, i) => i > ana.pos + 1 && i <= ana.pos + 12 && t.price);
  assert.match(cheat(s, ana, { c: 'aim', i: (ana.pos + 13) % SIZE }), /2 to 12/);
  assert.match(cheat(s, ana, { c: 'aim', i: (ana.pos + 1) % SIZE }), /2 to 12/);
  assert.equal(cheat(s, ana, { c: 'aim', i: target }), null);
  assert.equal(act(s, ana.id, { t: 'roll' }), null);
  assert.equal(ana.pos, target);
  assert.equal(s.step, 'buy');
  assert.equal(act(s, ana.id, { t: 'buy' }), null);
  assert.equal(s.own[target].o, ana.id);
}
// Exact roll, on anyone: Bo's next roll comes out at 9.
{
  const { s, ana, bo } = game();
  assert.match(cheat(s, ana, { c: 'total', id: bo.id, n: 13 }), /2 to 12/);
  assert.equal(cheat(s, ana, { c: 'total', id: bo.id, n: 9 }), null);
  s.turn = s.players.indexOf(bo);
  const from = bo.pos;
  assert.equal(act(s, bo.id, { t: 'roll' }), null);
  assert.equal((bo.pos - from + SIZE) % SIZE, 9);
}
// Buying discount: 25, 50, 75% off or free, only on buying, stacking with the 20% perk.
{
  const { s, ana, bo } = game();
  const i = TILES.findIndex((t, k) => k > ana.pos + 1 && k <= ana.pos + 12 && t.price), price = TILES[i].price;
  assert.match(cheat(s, ana, { c: 'perk', k: 'buy', pct: 30 }), /discount/);
  assert.equal(cheat(s, ana, { c: 'perk', k: 'buy', pct: 50 }), null);
  assert.equal(buyFor(s, ana.id, price), Math.round(price / 2));
  assert.equal(buyFor(s, bo.id, price), price, 'only for the admin');
  cheat(s, ana, { c: 'perk', k: 'disc', on: true });
  assert.equal(buyFor(s, ana.id, price), Math.round(Math.round(price * .8) / 2));
  cheat(s, ana, { c: 'perk', k: 'disc', on: false });
  cheat(s, ana, { c: 'perk', k: 'buy', pct: 100 });
  const cash = ana.cash;
  cheat(s, ana, { c: 'aim', i }); act(s, ana.id, { t: 'roll' }); act(s, ana.id, { t: 'buy' });
  assert.equal(s.own[i].o, ana.id); assert.equal(ana.cash, cash + (ana.pos < (i - 12) ? 0 : 0), 'free');
}
console.log('Cheats: land on, exact roll and buying discount all work.');

// Land on, for another player: rig their next roll onto one of your places in reach.
{
  const { s, ana, bo } = game();
  bo.pos = 3; const target = (bo.pos + 6) % SIZE;
  s.own[target] = { o: ana.id, h: 0, m: false };
  assert.equal(cheat(s, ana, { c: 'aim', i: target, id: bo.id }), null);
  assert.equal(s.cheats.rig[bo.id][0] + s.cheats.rig[bo.id][1], 6);
  assert.match(cheat(s, ana, { c: 'aim', i: (bo.pos + 20) % SIZE, id: bo.id }), /2 to 12 ahead of Bo/);
  assert(cheat(s, bo, { c: 'aim', i: target, id: ana.id }), 'only the admin');
  s.turn = s.players.indexOf(bo);
  act(s, bo.id, { t: 'roll' });
  assert.equal(bo.pos, target, 'Bo lands on Ana\'s place');
}
console.log('Cheats: land on works for other players too.');
