// Last-chance roulette: the rules, with no screen. A player who can't pay a debt may put places up as chips
// and make one bet on a single-zero wheel. The places go to the bank either way. If the ball lands on the bet,
// the bank pays the places' value times the bet's multiple in cash. If it misses, the player is out.

// The pockets in the order they sit round the wheel.
export const ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const colourOf = n => (n === 0 ? 'green' : REDS.has(n) ? 'red' : 'black');

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const where = f => range(1, 36).filter(f);

// Every bet: its name, the numbers it covers and what it pays back for each 1 staked.
// back = 36 / numbers covered, so the zero is the bank's only edge.
export const BETS = {
  red:   { name: 'Red', nums: where(n => REDS.has(n)) },
  black: { name: 'Black', nums: where(n => !REDS.has(n)) },
  odd:   { name: 'Odd', nums: where(n => n % 2) },
  even:  { name: 'Even', nums: where(n => !(n % 2)) },
  low:   { name: '1 to 18', nums: range(1, 18) },
  high:  { name: '19 to 36', nums: range(19, 36) },
  d1:    { name: '1st 12', nums: range(1, 12) },
  d2:    { name: '2nd 12', nums: range(13, 24) },
  d3:    { name: '3rd 12', nums: range(25, 36) },
  c1:    { name: 'Bottom row', nums: where(n => n % 3 === 1) },
  c2:    { name: 'Middle row', nums: where(n => n % 3 === 2) },
  c3:    { name: 'Top row', nums: where(n => n % 3 === 0) },
};
for (const n of range(0, 36)) BETS[`n${n}`] = { name: `Number ${n}`, nums: [n] };
for (const b of Object.values(BETS)) { b.back = 36 / b.nums.length; b.chance = b.nums.length / 37; }

export const wins = (bet, n) => BETS[bet].nums.includes(n);
// Cash the bank pays for a winning stake, rounded down to a whole 10.
export const payout = (bet, stake) => Math.floor((stake * BETS[bet].back) / 10) * 10;
// A pocket, chosen by the host. rnd is Math.random or a seeded stand-in.
export const spin = (rnd = Math.random) => ORDER[Math.floor(rnd() * 37)];

// The cheapest set of places whose payout on this bet clears the shortfall, or null if all of them can't.
// places: [{ i, value }]
export function justEnough(places, bet, short) {
  const back = BETS[bet].back, pick = [];
  let stake = 0;
  for (const p of [...places].sort((a, b) => a.value - b.value)) {
    if (payout(bet, stake) >= short) break;
    pick.push(p.i); stake += p.value;
  }
  if (payout(bet, stake) < short) return null;
  // Drop any cheap place the bigger ones already cover.
  for (const i of [...pick]) {
    const v = places.find(p => p.i === i).value;
    if (Math.floor(((stake - v) * back) / 10) * 10 >= short) { pick.splice(pick.indexOf(i), 1); stake -= v; }
  }
  return pick;
}
