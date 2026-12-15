// Table sounds for the roulette screen, made in the browser from the materials that really touch:
// clay chips on clay and on felt, a resin ball in a wooden track, on brass diamonds and frets, and the
// rotor's bearing. Each sound is layered (attack, body, tail) and sent through a small room.
// The spin is scored in one go, timed to the wheel's own animation. It follows the game's sound switch.
import { sound } from './art.js';

let ac, out, room, hiss;
const level = () => (sound.on ? (sound.vol / 100) ** 2 : 0);
const rnd = (a, b) => a + Math.random() * (b - a);

// A short room: a decaying stereo noise tail, dark like a carpeted hall.
function makeRoom(ctx) {
  const len = Math.round(ctx.sampleRate * 0.9), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) { lp += 0.35 * ((Math.random() * 2 - 1) - lp); d[i] = lp * Math.exp(-i / (ctx.sampleRate * 0.22)); }
  }
  const cv = ctx.createConvolver(); cv.buffer = ir; return cv;
}

// Everything is built on a context, so the same score can be rendered offline for checking.
export function build(ctx, dest = ctx.destination) {
  ac = ctx;
  // One limiter at the end keeps a busy moment (a stack, the frets) from distorting; the levels are set by hand.
  const lim = ac.createDynamicsCompressor();
  lim.threshold.value = -2; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.06;
  lim.connect(dest);
  const trim = ac.createGain(); trim.gain.value = 0.6; trim.connect(lim);
  out = ac.createGain();
  out.connect(trim);
  room = ac.createGain(); room.gain.value = 0.22;
  room.connect(makeRoom(ac)).connect(trim);
  hiss = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = hiss.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
// For offline checks: play without the page's sound switch.
let forced = false;
export const force = on => { forced = on; };
const wake = () => {
  if (forced) return ac;
  if (!sound.on || !navigator.userActivation?.hasBeenActive) return null;
  if (!ac) build(new AudioContext());
  ac.resume();
  out.gain.value = level();
  return ac;
};

// One voice: a source through its own gain and pan, to the dry mix and a little to the room.
function voice(src, pan = 0, wet = 1) {
  const g = ac.createGain(), p = ac.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  src.connect(g).connect(p);
  p.connect(out);
  const s = ac.createGain(); s.gain.value = wet; p.connect(s).connect(room);
  return g;
}
function noise(t, len) {
  const s = ac.createBufferSource(); s.buffer = hiss; s.loop = true;
  s.start(t, Math.random() * 1.5); s.stop(t + len + 0.05);
  return s;
}

// The impact itself: a short, shaped pulse with a little grit, the same strength every time.
const pulses = new Map();
function pulse(t, len) {
  const key = `${ac.sampleRate}:${len}`;
  if (!pulses.has(key) || pulses.get(key).ctx !== ac) {
    const n = Math.max(8, Math.round(ac.sampleRate * len)), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.sin(Math.PI * i / n) ** 2 * (0.8 + 0.2 * (Math.random() * 2 - 1)) * (i < n / 2 ? 1 : -0.6);
    pulses.set(key, { ctx: ac, b });
  }
  const s = ac.createBufferSource(); s.buffer = pulses.get(key).b; s.start(t);
  return s;
}

// A struck object: an impact ringing through the object's own resonances.
// modes: [freq, Q, gain]; decay: how long the ring lasts; body: a thump of the wood or felt beneath.
function strike(t, { modes, decay, gain = 1, pan = 0, body = 0, bodyF = 180, wet = 1, len = 0.004 }) {
  const e = ac.createGain();
  pulse(t, len).connect(e);
  const v = voice(e, pan, wet), mix = ac.createGain();
  mix.connect(v);
  const g0 = gain * (NORM.get(modes) ?? 1);
  v.gain.setValueAtTime(g0, t);
  v.gain.setTargetAtTime(0.0001, t + 0.002, decay / 4);
  for (const [f, q, g] of modes) {
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.value = f * rnd(0.97, 1.03); bp.Q.value = q;
    const mg = ac.createGain(); mg.gain.value = g * Math.sqrt(q);
    e.connect(bp).connect(mg).connect(mix);
  }
  e.disconnect(v); // the strike is heard only through its resonances
  if (body) {
    const o = ac.createOscillator(), og = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(bodyF * 1.4, t); o.frequency.exponentialRampToValueAtTime(bodyF, t + 0.03);
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(body * gain, t + 0.003); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(og); voice(og, pan, wet * 0.5);
    o.start(t); o.stop(t + 0.1);
  }
}
// A swish of air or cloth: filtered noise with a moving centre.
function swish(t, { len, from, to, q = 1, gain = 0.3, pan = 0, wet = 0.6 }) {
  const s = noise(t, len), f = ac.createBiquadFilter();
  f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  s.connect(f);
  const v = voice(f, pan, wet);
  v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(gain, t + len * 0.35); v.gain.exponentialRampToValueAtTime(0.0001, t + len);
}
// A soft bell, for the result only: inharmonic partials, slow decay.
function bell(t, f, gain, len = 1.6, pan = 0) {
  for (const [r, g] of [[1, 1], [2.01, 0.35], [2.76, 0.18], [5.4, 0.06]]) {
    const o = ac.createOscillator(); o.frequency.value = f * r;
    const v = voice(o, pan, 1.4);
    v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(gain * g, t + 0.006); v.gain.exponentialRampToValueAtTime(0.0001, t + len / r ** 0.5);
    o.start(t); o.stop(t + len + 0.05);
  }
}

// The materials.
const CLAY = [[2650, 9, 1], [4150, 11, 0.7], [6100, 12, 0.35]];       // chip on chip
const FELT = [[420, 1.2, 1], [1300, 2, 0.25]];                           // chip or finger on felt
const FRET = [[1850, 22, 1], [3350, 28, 0.6], [5200, 30, 0.3]];         // resin ball on a brass fret
const DIAMOND = [[1250, 30, 1], [2950, 34, 0.55], [4700, 36, 0.25]];    // ball on a brass diamond
const WOOD = [[700, 4, 1], [1650, 6, 0.4]];                              // ball on the wooden cone
// Each material scaled so a full-strength hit peaks near the same level (measured offline).
const NORM = new Map([[CLAY, 4.5], [FELT, 6.2], [FRET, 5.5], [DIAMOND, 9.1], [WOOD, 6.2]]);

const clack = (t, g = 0.8, pan = rnd(-0.2, 0.2)) => strike(t, { modes: CLAY, decay: 0.05, gain: g, pan });
const thud = (t, g = 0.7, pan = 0) => strike(t, { modes: FELT, decay: 0.05, gain: g, pan, len: 0.012, wet: 0.3 });

// The ball's speed through the spin: the wheel animates with cubic-bezier(.12,.62,.2,1).
function bez(x1, y1, x2, y2) {
  const B = (a, b, s) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  return x => { let lo = 0, hi = 1; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (B(x1, x2, m) < x) lo = m; else hi = m; } return B(y1, y2, (lo + hi) / 2); };
}
const EASE = bez(0.12, 0.62, 0.2, 1);
const speedAt = u => (EASE(Math.min(1, u + 0.005)) - EASE(Math.max(0, u - 0.005))) / 0.01;

export const tableSound = {
  // A chip set down on the felt, and one picked up off it.
  chip() { if (!wake()) return; const t = ac.currentTime; thud(t, 1.2); clack(t + 0.004, 0.8); },
  lift() { if (!wake()) return; const t = ac.currentTime; swish(t, { len: 0.09, from: 1800, to: 3200, q: 1.4, gain: 0.12 }); clack(t + 0.02, 0.22); },
  // Chips dropping onto a stack: quick, uneven clicks that get quieter.
  stack(n = 3) {
    if (!wake()) return;
    const t = ac.currentTime; let at = 0;
    thud(t, 0.5);
    for (let i = 0; i < Math.min(n + 1, 6); i++) { at += rnd(0.028, 0.055); clack(t + at, 0.5 * 0.8 ** i); }
  },
  // A finger on the felt, choosing where to bet.
  bet() { if (!wake()) return; thud(ac.currentTime, 0.9); },
  // The chips swept back to the player.
  undo() { if (!wake()) return; const t = ac.currentTime; swish(t, { len: 0.28, from: 700, to: 1600, q: 0.9, gain: 0.22 }); clack(t + 0.16, 0.4); clack(t + 0.2, 0.3); },

  // The whole spin, scored ahead to match the wheel. ms is its length; drop, hit and settle are the
  // moments (0 to 1) the ball leaves the track, reaches the frets and lies still, as in the wheel's keyframes.
  spin(ms, { drop = 0.62, hit = 0.74, settle = 0.9 } = {}) {
    if (!wake()) return { stop() {} };
    const t0 = ac.currentTime + 0.02, T = ms / 1000, nodes = [];
    const at = u => t0 + u * T;
    // 1. The flick: a hand, a whoosh, the ball biting the track.
    swish(t0, { len: 0.45, from: 400, to: 2600, q: 0.8, gain: 0.2, pan: -0.3 });
    strike(t0 + 0.05, { modes: WOOD, decay: 0.06, gain: 0.35, pan: -0.3 });
    // 2. The ball in the track: a hollow whirr (two resonances of the wooden bowl) that swells once a
    //    lap and pans round with the ball, plus the fine rattle of the ball on the track. Both slow with it.
    const roll = noise(t0, T), r1 = ac.createBiquadFilter(), r2 = ac.createBiquadFilter(), am = ac.createGain(), lfo = ac.createOscillator(), depth = ac.createGain();
    r1.type = r2.type = 'bandpass'; r1.Q.value = 5; r2.Q.value = 7;
    const r2g = ac.createGain(); r2g.gain.value = 0.6;
    roll.connect(r1).connect(am); roll.connect(r2).connect(r2g).connect(am);
    am.gain.value = 0.55; lfo.connect(depth).connect(am.gain); depth.gain.value = 0.45;
    const rv = voice(am, 0, 0.6), orbit = ac.createStereoPanner(), panDepth = ac.createGain();
    rv.disconnect(); rv.connect(orbit); orbit.connect(out); const ws = ac.createGain(); ws.gain.value = 0.6; orbit.connect(ws).connect(room);
    panDepth.gain.value = 0.55; lfo.connect(panDepth).connect(orbit.pan);
    // 3. The rotor's bearing: a low, steady rumble under it all.
    const hum = noise(t0, T + 1), h1 = ac.createBiquadFilter(), h2 = ac.createBiquadFilter();
    h1.type = h2.type = 'lowpass'; h1.frequency.value = h2.frequency.value = 110; h1.Q.value = 2;
    hum.connect(h1).connect(h2);
    const hv = voice(h2, 0, 0.15);
    const N = 96, gRoll = new Float32Array(N), f1 = new Float32Array(N), f2 = new Float32Array(N), lapHz = new Float32Array(N), gHum = new Float32Array(N);
    const sp = u => Math.min(1, speedAt(u) / speedAt(0.03));
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1), s = sp(u), inTrack = u < drop ? 1 : Math.max(0, 1 - (u - drop) / 0.03);
      gRoll[i] = Math.max(0.0001, 0.95 * s ** 1.1 * inTrack * Math.min(1, u * T / 0.2));
      f1[i] = 380 + 900 * s; f2[i] = 1100 + 1900 * s;
      lapHz[i] = Math.max(0.3, 4.2 * s);
      gHum[i] = Math.max(0.0001, 1.6 * (0.3 + 0.7 * s) * Math.min(1, u * T / 0.4) * (u > 0.96 ? Math.max(0, (1 - u) / 0.04) : 1));
    }
    rv.gain.setValueCurveAtTime(gRoll, t0, T);
    r1.frequency.setValueCurveAtTime(f1, t0, T); r2.frequency.setValueCurveAtTime(f2, t0, T);
    lfo.frequency.setValueCurveAtTime(lapHz, t0, T);
    hv.gain.setValueCurveAtTime(gHum, t0, T);
    lfo.start(t0); lfo.stop(t0 + T);
    nodes.push(roll, hum, lfo);
    // The rattle: tiny taps of the ball on the track, quick while it races, sparse as it slows.
    for (let u = 0.01; u < drop; ) {
      const s = sp(u);
      strike(at(u), { modes: WOOD, decay: 0.02, gain: 0.07 + 0.1 * s * Math.random(), pan: Math.sin(u * 40) * 0.5, wet: 0.4 });
      u += (1 / (8 + 34 * s)) * rnd(0.6, 1.4) / T;
    }
    // 4. Off the track, down the cone, onto a diamond.
    strike(at(drop + 0.035), { modes: WOOD, decay: 0.05, gain: 0.3, pan: 0.2 });
    strike(at((drop + hit) / 2 + 0.01), { modes: DIAMOND, decay: 0.14, gain: 0.7, pan: 0.25, body: 0.3, bodyF: 220 });
    // 5. Across the frets: hard clacks, a bounce, then quicker, smaller ones as it settles into the pocket.
    const fret = (u, g) => strike(at(u), { modes: FRET, decay: 0.07, gain: g, pan: rnd(-0.25, 0.35), body: 0.25, bodyF: 170 });
    fret(hit, 0.8);
    fret(hit + 0.012, 0.4);
    fret(0.8, 0.75);
    let u = 0.8, g = 0.6, gap = 0.028;
    while (u + gap < settle) { u += gap * rnd(0.7, 1.2); fret(u, g); g *= 0.8; gap *= 0.78; }
    // A rattle in the pocket, then the ball rides round with the rotor in near silence.
    for (let i = 0; i < 5; i++) fret(settle + i * 0.006 + rnd(0, 0.004), 0.28 * 0.75 ** i);
    strike(at(settle + 0.05), { modes: WOOD, decay: 0.05, gain: 0.18 });
    return { stop() { for (const n of nodes) { try { n.stop(); } catch { /* already done */ } } } };
  },
  // Kept quiet: the spin's own score already lands the ball.
  land() {},
  // A win: the bank's chips counted onto the stack, under one warm chime.
  win() {
    if (!wake()) return;
    const t = ac.currentTime;
    bell(t, 659.3, 0.09, 1.8, -0.15); bell(t + 0.11, 987.8, 0.07, 1.8, 0.15);
    let at = 0.15;
    for (let i = 0; i < 9; i++) { at += rnd(0.045, 0.075) * (i < 6 ? 1 : 1.4); clack(t + at, 0.5 - i * 0.035, rnd(-0.4, 0.4)); }
  },
  // A loss: the croupier's rake drags the chips away, and the room goes low.
  lose() {
    if (!wake()) return;
    const t = ac.currentTime;
    swish(t, { len: 0.7, from: 500, to: 1400, q: 0.8, gain: 0.28, pan: 0.3 });
    clack(t + 0.25, 0.35, 0.3); clack(t + 0.31, 0.3, 0.35); clack(t + 0.4, 0.22, 0.4);
    bell(t + 0.15, 196, 0.07, 1.4); bell(t + 0.15, 233.1, 0.05, 1.4);
  },
};
// For offline checks only.
export const _test = { strike: (m, o) => strike(0.01, { ...o, modes: { CLAY, FELT, FRET, DIAMOND, WOOD }[m] }) };
