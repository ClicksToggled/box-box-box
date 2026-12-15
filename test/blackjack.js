// Blackjack in the gravel: totals, the dealer's rule, and what a win or a loss does to the turn.
import assert from 'node:assert/strict';
import { newGame, addPlayer, act, handValue, BJ_GAP, makeAdmin } from '../js/engine.js';

assert.equal(handValue(['As', 'Kd']), 21);
assert.equal(handValue(['As', 'As', '9c']), 21);
assert.equal(handValue(['Ts', '9d', '5c']), 24);
assert.equal(handValue(['As', '6d', 'Th']), 17);

function table() {
  const s = newGame();
  for (const name of ['Ana', 'Bo']) addPlayer(s, { name });
  s.hostId = s.players[0].id;
  assert.equal(act(s, s.hostId, { t: 'start' }), null);
  const p = s.players[s.turn], q = s.players.find(x => x !== p);
  p.gravel = 3;
  return { s, p, q };
}
let wins = 0, losses = 0, ties = 0;
for (let i = 0; i < 3000; i++) {
  const { s, p, q } = table();
  assert.equal(act(s, q.id, { t: 'bjStart' }), "It's not your turn.");
  assert.equal(act(s, p.id, { t: 'bjStart' }), null);
  assert.ok(s.bj && s.bj.me.length === 2 && s.bj.dealer.length >= 1);
  assert.equal(act(s, p.id, { t: 'roll' }), 'Wait for the blackjack hand to finish.');
  if (s.bj.step === 'play') assert.equal(act(s, p.id, { t: 'bjEnd' }), "The hand isn't over yet.");
  // Hit below 15, then stand.
  while (s.bj.step === 'play' && handValue(s.bj.me) < 15) act(s, p.id, { t: 'bjHit' });
  if (s.bj.step === 'play') act(s, p.id, { t: 'bjStand' });
  const b = s.bj, me = handValue(b.me), dl = handValue(b.dealer);
  assert.equal(b.step, 'done');
  if (me <= 21) assert.ok(dl >= 17, 'dealer draws to 17');
  const should = me <= 21 && (dl > 21 || me > dl) ? 'win' : 'lose';
  assert.equal(b.result, should);
  if (me <= 21 && me === dl) ties++;
  assert.equal(act(s, p.id, { t: 'bjEnd' }), null);
  assert.equal(s.bj, null);
  if (should === 'win') { wins++; assert.equal(p.gravel, 0); assert.equal(s.step, 'roll'); assert.equal(act(s, p.id, { t: 'roll' }), null); }
  else { losses++; assert.equal(p.gravel, 2); assert.equal(s.step, 'end'); assert.equal(act(s, p.id, { t: 'bjStart' }), "You can't do that right now."); }
}
assert.ok(wins > 900 && losses > 1200 && ties > 50, `wins ${wins} losses ${losses} ties ${ties}`);
// A loss on the last try pays the marshals and still ends the turn.
{
  const { s, p } = table(); p.gravel = 1;
  act(s, p.id, { t: 'bjStart' });
  while (s.bj.step === 'play') act(s, p.id, { t: 'bjHit' });
  if (s.bj.result === 'lose') { const cash = p.cash; act(s, p.id, { t: 'bjEnd' }); assert.equal(p.gravel, 0); assert.equal(s.step, 'end'); assert.ok(p.cash < cash || s.debts.length); }
}
// Not in the gravel, no table.
{ const { s, p } = table(); p.gravel = 0; assert.equal(act(s, p.id, { t: 'bjStart' }), "You're not in the gravel."); }
// Cash table: typed BLACKJACK, once every thirty seconds per player, never blocking the gravel hand.
{
  const T = 1_000_000;
  const { s, p, q } = table(); p.gravel = 0;
  assert.equal(act(s, p.id, { t: 'bjCash' }), "You can't do that right now.", 'needs the host clock');
  assert.equal(act(s, q.id, { t: 'bjCash', now: T }), null, 'anyone can sit down, not only on their turn');
  assert.match(act(s, p.id, { t: 'bjCash', now: T }), /^Wait for/);
  assert.equal(act(s, p.id, { t: 'roll' }), 'Wait for the blackjack hand to finish.');
  assert.equal(act(s, q.id, { t: 'bjBet', amt: q.cash + 1 }), 'You can only bet the cash you have.');
  assert.equal(act(s, q.id, { t: 'bjBet', amt: 5 }), 'The smallest bet is 10.');
  let hands = 0, lost = false;
  while (!lost && hands < 60) {
    const before = q.cash;
    assert.equal(act(s, q.id, { t: 'bjBet', amt: 100 }), null); hands++;
    while (s.bj.step === 'play') act(s, q.id, { t: handValue(s.bj.me) < 15 ? 'bjHit' : 'bjStand' });
    const b = s.bj, natural = handValue(b.me) === 21 && b.me.length === 2;
    if (b.result === 'win') { assert.equal(q.cash, before + (natural ? 150 : 100)); assert.equal(act(s, q.id, { t: 'bjAgain' }), null); assert.equal(s.bj.step, 'bet'); }
    else { assert.equal(q.cash, before - 100); assert.equal(act(s, q.id, { t: 'bjAgain' }), "You can't deal again now."); lost = true; }
  }
  assert.ok(lost);
  assert.equal(act(s, q.id, { t: 'bjEnd' }), null); assert.equal(s.bj, null);
  // Thirty-second wait for the cash table.
  assert.match(act(s, q.id, { t: 'bjCash', now: T + 10_000 }), /opens again for you in 20 seconds/);
  // ...but the gravel hand is still there for the same player, seconds later.
  s.turn = s.players.indexOf(q); s.step = 'roll'; q.gravel = 3;
  assert.equal(act(s, q.id, { t: 'bjStart' }), null, 'gravel blackjack ignores the cash-table wait');
  while (s.bj.step === 'play') act(s, q.id, { t: 'bjStand' });
  act(s, q.id, { t: 'bjEnd' });
  assert.equal(act(s, q.id, { t: 'bjCash', now: T + BJ_GAP }), null, 'open again after thirty seconds');
  // Leaving while choosing a bet costs nothing.
  const cash = q.cash; assert.equal(act(s, q.id, { t: 'bjEnd' }), null); assert.equal(q.cash, cash); assert.equal(s.bj, null);
}
// The six-space admin's blackjack luck: never bust, never beaten, in both kinds of hand. Others play it straight.
{
  let wins = 0;
  for (let i = 0; i < 400; i++) {
    const { s, p, q } = table(); p.gravel = 0;
    makeAdmin(s, q.id);
    assert.equal(act(s, q.id, { t: 'cheat', c: 'perk', k: 'bj', on: true }), null);
    // The same switch for a player who isn't an admin does nothing.
    assert.equal(act(s, p.id, { t: 'cheat', c: 'perk', k: 'bj', on: true }), 'Unknown move.');
    act(s, q.id, { t: 'bjCash', now: 1 }); act(s, q.id, { t: 'bjBet', amt: 50 });
    // Hit until 21 or five cards, a hand that would normally bust.
    while (s.bj.step === 'play' && s.bj.me.length < 5) act(s, q.id, { t: 'bjHit' });
    if (s.bj.step === 'play') act(s, q.id, { t: 'bjStand' });
    assert.ok(handValue(s.bj.me) <= 21, 'never busts'); assert.equal(s.bj.result, 'win'); wins++;
  }
  // Gravel hand too, standing on whatever was dealt.
  for (let i = 0; i < 200; i++) {
    const { s, p } = table(); makeAdmin(s, p.id); act(s, p.id, { t: 'cheat', c: 'perk', k: 'bj', on: true });
    act(s, p.id, { t: 'bjStart' }); if (s.bj.step === 'play') act(s, p.id, { t: 'bjStand' });
    assert.equal(s.bj.result, 'win');
  }
  assert.equal(wins, 400);
}
console.log(`Blackjack: ${wins} wins, ${losses} losses (${ties} ties to the dealer) in 3000 hands; the rules hold. Cash table, its thirty-second wait and the gravel exception work.`);
