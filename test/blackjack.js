// Blackjack in the gravel: totals, the dealer's rule, and what a win or a loss does to the turn.
import assert from 'node:assert/strict';
import { newGame, addPlayer, act, handValue } from '../js/engine.js';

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
console.log(`Blackjack: ${wins} wins, ${losses} losses (${ties} ties to the dealer) in 3000 hands; the rules hold.`);
