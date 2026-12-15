// The last-chance roulette's fairness rules, one by one.
import assert from 'node:assert/strict';
import { newGame, addPlayer, act, pl, tilesOf, cantGamble, rouletteTimeUp, RL_PRIZE } from '../js/engine.js';
import { autoMove } from '../js/bot.js';
import { TILES } from '../js/board.js';
import { BETS, ORDER } from '../js/roulette.js';

const at = name => TILES.findIndex(t => t.name === name);
const [JEDDAH, BAKU, MIAMI, SPA, MONZA, SUZUKA] = ['Jeddah', 'Baku', 'Miami', 'Spa', 'Monza', 'Suzuka'].map(at);

// Ana is owed 640 by Bo, who has 20 in cash and four mortgaged places, so selling everything can't cover it.
function table({ mortgaged = true, to = 'ana', set = {} } = {}) {
  const s = newGame();
  for (const name of ['Ana', 'Bo', 'Cy']) addPlayer(s, { name });
  s.hostId = s.players[0].id;
  Object.assign(s.settings, set);
  assert.equal(act(s, s.hostId, { t: 'start' }), null);
  const ana = s.players.find(p => p.name === 'Ana'), bo = s.players.find(p => p.name === 'Bo'), cy = s.players.find(p => p.name === 'Cy');
  bo.cash = 20; ana.cash = 500;
  for (const i of [JEDDAH, BAKU, MIAMI, SPA]) s.own[i] = { o: bo.id, h: 0, m: mortgaged };
  s.own[MONZA] = { o: ana.id, h: 0, m: false };
  s.debts = [{ from: bo.id, to: to === 'ana' ? ana.id : null, amt: 640, pot: false }];
  return { s, ana, bo, cy };
}
// Forces where the ball lands, as the test can't steer the host's dice.
const land = (s, n) => { s.roulette.n = n; return act(s, s.roulette.by, { t: 'rlEnd' }); };
const miss = bet => ORDER.find(n => !BETS[bet].nums.includes(n));
const value = s => [JEDDAH, BAKU, MIAMI, SPA].reduce((v, i) => v + TILES[i].price / 2, 0);

// 1. Only a true last resort: not while selling or mortgaging could still cover the debt.
{
  const { s, bo } = table({ mortgaged: false });
  bo.cash = 400; // 400 + 330 from mortgaging covers 640
  assert.match(cantGamble(s, bo.id), /still raise/);
  assert(act(s, bo.id, { t: 'rlOpen' }));
}
{
  const { s, bo, ana } = table();
  assert.equal(cantGamble(s, bo.id), null);
  assert.match(cantGamble(s, ana.id), /debt you can't pay/);
  assert(act(s, ana.id, { t: 'rlOpen' }), 'only the debtor can sit down');
}
// The host can turn it off.
{
  const { s, bo } = table({ set: { roulette: false } });
  assert.match(cantGamble(s, bo.id), /off/);
  assert(act(s, bo.id, { t: 'rlOpen' }));
}

// 2. While the wheel is open the game waits, and a stake has to cover what's short at the bet's odds.
{
  const { s, bo, ana } = table();
  assert.equal(act(s, bo.id, { t: 'rlOpen' }), null);
  assert(act(s, ana.id, { t: 'offer', to: bo.id, give: { cash: 700, tows: 0, tiles: [] }, get: { cash: 0, tows: 0, tiles: [] } }));
  assert(act(s, bo.id, { t: 'bust' }));
  assert(act(s, bo.id, { t: 'redeem', i: JEDDAH }));
  const bad = [{ bet: 'nope', stake: [JEDDAH] }, { bet: '__proto__', stake: [JEDDAH] }, { bet: 'red', stake: [] }, { bet: 'red', stake: [MONZA] },
    { bet: 'red', stake: [JEDDAH, JEDDAH] }, { bet: 'red', stake: 'all' }, { bet: 'red', stake: [JEDDAH] }, { bet: 'n7', stake: [-1] }, {}];
  for (const a of bad) assert(act(s, bo.id, { t: 'rlSpin', ...a }), `accepted ${JSON.stringify(a)}`);
  assert(act(s, ana.id, { t: 'rlSpin', bet: 'n7', stake: [JEDDAH] }), 'only the debtor spins');
  assert.equal(s.roulette.step, 'bet');
  // Short 620: one number at 36x needs a stake of at least 18 (Jeddah alone, 30, does it); red at 2x needs 310.
  assert.equal(act(s, bo.id, { t: 'rlSpin', bet: 'n7', stake: [JEDDAH] }), null);
  assert.equal(s.roulette.step, 'spin');
  assert(act(s, bo.id, { t: 'rlLeave' }), "can't walk away mid-spin");
}

// 3. A win pays the debt in full and leaves the prize, whatever the bet; the stake goes back on sale.
{
  const { s, bo, ana } = table(), bet = 'n17', stake = [JEDDAH];
  act(s, bo.id, { t: 'rlOpen' });
  assert.equal(act(s, bo.id, { t: 'rlSpin', bet, stake }), null);
  assert.equal(land(s, BETS[bet].nums[0]), null);
  assert.equal(ana.cash, 500 + 640, 'creditor paid in full');
  assert.equal(bo.cash, RL_PRIZE, 'left with the prize');
  assert(!bo.out && !s.debts.length && !s.roulette);
  for (const i of stake) assert.equal(s.own[i], undefined, 'staked places back on sale');
  assert.equal(tilesOf(s, bo.id).length, 4 - stake.length, 'unstaked places kept');
  // 4. One spin per game.
  s.debts = [{ from: bo.id, to: ana.id, amt: 2000, pot: false }];
  assert.match(cantGamble(s, bo.id), /one spin/);
}
// Red needs a bigger stake: 795 of places at 2x covers 1,200, and still only the prize is left over.
{
  const { s, bo, ana } = table();
  for (const i of [JEDDAH, BAKU, MIAMI, SPA]) s.own[i].m = false;
  s.own[SUZUKA] = { o: bo.id, h: 0, m: true };
  bo.cash = 0; s.debts[0].amt = 1200;
  assert.equal(cantGamble(s, bo.id), null);
  act(s, bo.id, { t: 'rlOpen' });
  assert.equal(act(s, bo.id, { t: 'rlSpin', bet: 'red', stake: [JEDDAH, BAKU, MIAMI, SPA, SUZUKA] }), null);
  land(s, 1);
  assert.equal(ana.cash, 500 + 1200);
  assert.equal(bo.cash, RL_PRIZE, 'same prize on an even-money bet');
}

// 5. A miss is exactly the same as giving up.
for (const to of ['ana', 'bank']) {
  const a = table({ to }), b = table({ to });
  act(a.s, a.bo.id, { t: 'rlOpen' });
  act(a.s, a.bo.id, { t: 'rlSpin', bet: 'n7', stake: [JEDDAH] });
  assert.equal(land(a.s, miss('n7')), null);
  assert.equal(act(b.s, b.bo.id, { t: 'bust' }), null);
  assert(a.bo.out && !a.s.roulette);
  assert.deepEqual(a.s.own, b.s.own, `${to}: same places`);
  assert.equal(a.ana.cash, b.ana.cash, `${to}: creditor gets the same`);
  if (to === 'bank') for (const i of [JEDDAH, BAKU, MIAMI, SPA]) assert.equal(a.s.own[i], undefined, 'back on sale');
}

// 6. Walking away, running out of time, being removed.
{
  const { s, bo } = table();
  act(s, bo.id, { t: 'rlOpen' });
  assert.equal(act(s, bo.id, { t: 'rlLeave' }), null);
  assert(!s.roulette && !bo.out);
  assert.equal(cantGamble(s, bo.id), null, 'can come back: no spin used');
  act(s, bo.id, { t: 'rlOpen' });
  rouletteTimeUp(s);
  assert(bo.out && !s.roulette, 'running out of time counts as giving up');
}
{
  const { s, bo, ana } = table();
  act(s, bo.id, { t: 'rlOpen' });
  assert.equal(act(s, ana.id, { t: 'kick', id: bo.id }), null);
  assert(bo.out && !s.roulette, 'removing the player closes the wheel');
}

// 7. Bots and dropped players: a waiting bet is abandoned, a spin settles on the host's clock.
{
  const { s, bo } = table();
  act(s, bo.id, { t: 'rlOpen' });
  assert.equal(autoMove(s, p => p === bo, {}).a.t, 'rlLeave');
  assert.equal(autoMove(s, () => false, {}), null, 'nothing else moves while the wheel is open');
  act(s, bo.id, { t: 'rlSpin', bet: 'n7', stake: [JEDDAH] });
  assert.equal(autoMove(s, () => true, {}), null);
}

console.log('Roulette: every fairness rule holds.');
