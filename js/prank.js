// Race control: a secret panel for whoever joins with six spaces after their name.
// A prank travels through the host to one player or to everyone. Nothing about it enters the game state,
// so the other players never see who sent it or that the panel exists.
import { wordmark } from './logo.js';

const VIDEO = 'media/let-claude-cook.mp4', AI = 'media/ai-meme.mp4', EPIC = 'media/epic-edit.mp4', CALL = 'media/incoming-call.mp4';
export const MEMES = [1, 2, 3, 4, 5, 6].map(n => `media/memes/meme-${n}.jpg`);
const RADIO = 'audio/team-radio.mp3';
const $ = (q, el = document) => el.querySelector(q);
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- Sounds ----------
// Every prank sound and video follows the player's own volume slider, on the same curve as the game's sounds.
// The videos were all evened out to the same loudness, so none is louder than another. Sound off means silent.
export function level() {
  let on = true, vol = 80;
  try { on = localStorage.getItem('box-sound') !== 'off'; vol = Number(localStorage.getItem('box-volume') ?? 80); } catch { /* defaults */ }
  return on ? (Math.min(100, Math.max(0, vol || 0)) / 100) ** 2 : 0;
}
let ac, out, gain;
function audio() {
  if (!ac) {
    ac = new AudioContext();
    out = ac.createDynamicsCompressor();
    gain = ac.createGain();
    out.connect(gain).connect(ac.destination);
  }
  gain.gain.value = 0.7 * level();
  ac.resume();
  return ac;
}
// notes: [frequency, start, length, end frequency]
function tones(notes, type, vol = 0.3) {
  const a = audio();
  for (const [f, at, len, to] of notes) {
    const o = a.createOscillator(), e = a.createGain(), t = a.currentTime + at;
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.linearRampToValueAtTime(to, t + len);
    e.gain.setValueAtTime(0.0001, t);
    e.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    e.gain.setValueAtTime(vol, t + len - 0.05);
    e.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(e).connect(out);
    o.start(t); o.stop(t + len + 0.02);
  }
}
const clip = src => { const el = new Audio(src); el.volume = level(); el.play().catch(() => {}); };

const horn = () => {
  const blasts = [[0, 0.26], [0.34, 0.26], [0.68, 0.26], [1.02, 1.1]];
  tones(blasts.flatMap(([at, len]) => [466, 587, 698, 233].map((f, i) => [f * (1 + i * 0.002), at, len])), 'sawtooth', 0.14);
};
const siren = () => tones(Array.from({ length: 6 }, (_, i) => [i % 2 ? 1300 : 650, i * 0.5, 0.5, i % 2 ? 650 : 1300]), 'sine', 0.35);
const buzzer = () => tones([[92, 0, 1.1], [98, 0, 1.1], [46, 0, 1.1]], 'square', 0.12);

// ---------- Screens ----------
const live = new Map();
function layer(kind, html) {
  live.get(kind)?.remove();
  const el = document.createElement('div');
  el.className = `prank pk-${kind}`;
  el.innerHTML = html;
  // A popover sits above everything, open dialogs included.
  el.popover = 'manual';
  document.body.append(el);
  try { el.showPopover(); } catch { el.classList.add('flat'); }
  live.set(kind, el);
  return el;
}
// A card over the game, which stays visible behind it, blurred. Used by ads, memes and the video.
export function framed(kind, head, body, foot = '') {
  const el = layer(kind, `<div class="pk-frame" role="dialog" aria-label="${head.replace(/<[^>]+>/g, '')}"><header><i class="pk-live"></i><span>${head}</span></header><div class="pk-media">${body}</div>${foot}</div>`);
  el.classList.add('pk-blur');
  return el;
}
export function closeLayer(kind, el) { end(kind, el); }
function end(kind, el) {
  if (live.get(kind) !== el) return;
  live.delete(kind);
  el.classList.add('out');
  setTimeout(() => el.remove(), 260);
}

async function loading() {
  const el = layer('load', `<div class="pk-card"><div class="pk-mark">${wordmark()}</div>
    <p class="pk-title">Installing an update</p><div class="pk-bar"><i></i></div>
    <p class="pk-small"><span class="pk-pct">0%</span> · Don't close this tab</p></div>`);
  const bar = $('i', el), pct = $('.pk-pct', el);
  const set = n => { bar.style.width = `${n}%`; pct.textContent = `${n}%`; };
  for (let n = 0; n <= 99 && el.isConnected; n += n < 60 ? 7 : n < 90 ? 3 : 1) { set(Math.min(n, 99)); await wait(n < 60 ? 180 : n < 90 ? 380 : 700); }
  set(99);
  await wait(3200);
  end('load', el);
}

const wifiOff = `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round">
  <path d="M8 24a34 34 0 0 1 48 0M16 33a22 22 0 0 1 32 0M24 42a11 11 0 0 1 16 0"/><circle cx="32" cy="51" r="2.6" fill="currentColor" stroke="none"/><path d="M10 8l44 48" stroke="#E10614"/></svg>`;
async function offline() {
  const el = layer('offline', `<div class="pk-card">${wifiOff}<p class="pk-title">No connection</p>
    <p class="pk-text">You're offline. Your car keeps its seat while we reconnect.</p>
    <p class="pk-small">Trying again in <b class="pk-n">5</b></p><button type="button" class="pk-btn">Try again</button></div>`);
  const n = $('.pk-n', el);
  let left = 5;
  $('button', el).onclick = () => { left = 6; n.parentElement.firstChild.textContent = 'Trying again in '; };
  for (let i = 0; i < 12 && el.isConnected; i++) {
    await wait(1000);
    left = left <= 1 ? 5 : left - 1;
    n.textContent = left;
  }
  end('offline', el);
}

function crash() {
  const code = `0x${Math.floor(Math.random() * 0xffffff).toString(16).toUpperCase().padStart(6, '0')}`;
  const el = layer('crash', `<div class="pk-card"><p class="pk-face" aria-hidden="true">:(</p><p class="pk-title">Box Box Box stopped working</p>
    <p class="pk-text">Something went wrong with your save. Progress since the last lap may be lost.</p>
    <p class="pk-code">Error ${code} · TYRE_PRESSURE_CRITICAL</p><button type="button" class="pk-btn">Restart game</button></div>`);
  const btn = $('button', el);
  btn.onclick = async () => { btn.disabled = true; btn.textContent = 'Restarting'; await wait(1600); end('crash', el); };
  setTimeout(() => end('crash', el), 20000);
}

function advert() {
  const el = layer('ad', `<div class="pk-ad" role="dialog" aria-label="Advertisement">
    <button type="button" class="pk-x" aria-label="Close advert">✕</button>
    <p class="pk-tag">Sponsored · Pitlane Jackpot</p>
    <p class="pk-win">WINNER!</p>
    <p class="pk-lead">You are today's <b>1,000,000th</b> racer</p>
    <div class="pk-reels" aria-hidden="true"><span>7</span><span>7</span><span>7</span></div>
    <p class="pk-offer">Claim <b>50,000</b> free pit coins</p>
    <button type="button" class="pk-claim">CLAIM NOW</button>
    <p class="pk-timer">Offer ends in <b>00:59</b></p>
    <p class="pk-fine">Pitlane Jackpot is not real. The house always wins.</p></div>`);
  const ad = $('.pk-ad', el), x = $('.pk-x', el), claim = $('.pk-claim', el), reels = [...el.querySelectorAll('.pk-reels span')];
  let dodges = 3, secs = 59;
  const timer = setInterval(() => { secs = secs > 1 ? secs - 1 : 59; const b = $('.pk-timer b', el); if (b) b.textContent = `00:${String(secs).padStart(2, '0')}`; else clearInterval(timer); }, 1000);
  // The close button runs away a few times before it gives up.
  const dodge = e => {
    if (dodges-- <= 0) return false;
    e?.preventDefault();
    x.style.left = `${10 + Math.random() * (ad.offsetWidth - 64)}px`;
    x.style.top = `${10 + Math.random() * (ad.offsetHeight - 64)}px`;
    return true;
  };
  x.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') dodge(e); });
  x.onclick = e => { if (!dodge(e)) { clearInterval(timer); end('ad', el); } };
  claim.onclick = async () => {
    claim.disabled = true; claim.textContent = 'SPINNING';
    const faces = ['7', 'BAR', '$', '7', 'X'];
    for (let i = 0; i < 18; i++) { reels.forEach((r, j) => { if (i < 10 + j * 4) r.textContent = faces[(i + j * 2) % faces.length]; }); await wait(90); }
    reels[0].textContent = '7'; reels[1].textContent = '7'; reels[2].textContent = 'X';
    $('.pk-offer', el).innerHTML = 'So close. You won <b>0</b> pit coins.';
    claim.textContent = 'TRY AGAIN';
    await wait(2400);
    clearInterval(timer);
    end('ad', el);
  };
}

const thumb = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M2 21h4V9H2v12Zm20-11a2 2 0 0 0-2-2h-6.3l1-4.6v-.3c0-.4-.2-.8-.4-1.1L13.2 1 6.6 7.6c-.4.3-.6.8-.6 1.4v10a2 2 0 0 0 2 2h9a2 2 0 0 0 1.8-1.2l3-7.1c.1-.2.2-.5.2-.7v-2Z"/></svg>`;
function meme() {
  const src = MEMES[Math.floor(Math.random() * MEMES.length)];
  const el = framed('meme', 'Special delivery', `<img src="${src}" alt="A meme">`, `<footer><button type="button" class="pk-thumb">${thumb}<span>Thumbs up</span></button></footer>`);
  const b = $('.pk-thumb', el);
  b.onclick = () => end('meme', el);
  setTimeout(() => b.focus({ preventScroll: true }), 50);
}

function video(src = VIDEO) {
  const el = framed('video', 'Now playing', `<video src="${src}" playsinline preload="auto"></video>`);
  const v = $('video', el);
  v.volume = level();
  const done = () => end('video', el);
  v.onended = () => setTimeout(done, 250);
  v.onerror = done;
  v.play().catch(() => { v.muted = true; v.play().catch(done); });
  setTimeout(done, 30000);
}

// Everything the panel can send, in the order it shows them.
export const PRANKS = {
  horn: { group: 'Sounds', name: 'Air horn', note: 'Three blasts and a long one', run: horn },
  siren: { group: 'Sounds', name: 'Siren', note: 'Three seconds of panic', run: siren },
  buzzer: { group: 'Sounds', name: 'Wrong buzzer', note: 'Game show fail', run: buzzer },
  radio: { group: 'Sounds', name: 'Team radio', note: 'The box box clip', run: () => clip(RADIO) },
  cook: { group: 'Sounds', name: 'Let him cook', note: 'Just the audio', run: () => clip(VIDEO) },
  meme: { group: 'Screens', name: 'Random meme', note: 'Until they give it a thumbs up', run: meme },
  video: { group: 'Screens', name: 'Let him cook video', note: 'Pops up with sound', run: () => video(VIDEO) },
  ai: { group: 'Screens', name: 'AI meme video', note: 'Pops up with sound', run: () => video(AI) },
  epic: { group: 'Screens', name: 'Epic edit video', note: '20 seconds of battle', run: () => video(EPIC) },
  call: { group: 'Screens', name: 'Incoming call video', note: 'Six seconds, with sound', run: () => video(CALL) },
  loading: { group: 'Screens', name: 'Fake update', note: 'Stuck at 99% for a while', run: loading },
  offline: { group: 'Screens', name: 'No connection', note: '12 seconds offline', run: offline },
  crash: { group: 'Screens', name: 'Fake crash', note: 'Until they press restart', run: crash },
  ad: { group: 'Screens', name: 'Jackpot ad', note: 'Pop-up with a runaway close', run: advert },
};

export function runPrank(kind) {
  try { PRANKS[kind]?.run(); } catch { /* a prank never breaks the game */ }
}

// ---------- The panel ----------
const gear = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg>`;

// players(): the current list, me(): your id, send(to, kind): deliver it. to is 'all', 'me' or a player id.
export function raceControl({ players, me, send, toast }) {
  let to = 'all';
  const fab = Object.assign(document.createElement('button'), { type: 'button', className: 'rc-fab', innerHTML: `${gear}<span>Race control</span>` });
  fab.setAttribute('aria-expanded', 'false');
  const box = document.createElement('section');
  box.className = 'rc';
  box.hidden = true;
  box.setAttribute('aria-label', 'Race control');
  const groups = [...new Set(Object.values(PRANKS).map(p => p.group))];
  box.innerHTML = `<header><div><h2>Race control</h2><p>Only you can see this panel</p></div><button type="button" class="rc-close" aria-label="Close race control">✕</button></header>
    <fieldset class="rc-to"><legend>Send to</legend><div class="rc-chips"></div></fieldset>
    ${groups.map(g => `<h3>${g}</h3><div class="rc-grid">${Object.entries(PRANKS).filter(([, p]) => p.group === g)
      .map(([k, p]) => `<button type="button" data-prank="${k}"><b>${p.name}</b><span>${p.note}</span></button>`).join('')}</div>`).join('')}`;
  document.body.append(box, fab);

  const show = open => { box.hidden = !open; fab.setAttribute('aria-expanded', open); if (open) update(); };
  fab.onclick = () => show(box.hidden);
  $('.rc-close', box).onclick = () => { show(false); fab.focus(); };
  box.addEventListener('keydown', e => { if (e.key === 'Escape') { show(false); fab.focus(); } });
  box.addEventListener('change', e => { if (e.target.name === 'rc-to') to = e.target.value; });
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-prank]');
    if (!b) return;
    const list = players() ?? [], who = to === 'all' ? 'everyone' : to === 'me' ? 'you' : list.find(p => p.id === to)?.name ?? 'them';
    if (to !== 'all' && to !== 'me' && !list.some(p => p.id === to)) { toast('That player has left'); to = 'all'; update(); return; }
    send(to, b.dataset.prank);
    toast(`${PRANKS[b.dataset.prank].name} sent to ${who}`);
  });

  let shown = '';
  function update() {
    if (box.hidden) return;
    const others = (players() ?? []).filter(p => !p.bot && p.id !== me());
    if (to !== 'all' && to !== 'me' && !others.some(p => p.id === to)) to = 'all';
    const opts = [['all', 'Everyone'], ...others.map(p => [p.id, p.name]), ['me', 'Me (test)']];
    const html = opts.map(([v, t]) => `<label><input type="radio" name="rc-to" value="${esc(v)}" ${v === to ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('');
    if (html !== shown) { $('.rc-chips', box).innerHTML = html; shown = html; }
  }
  return { update, remove() { box.remove(); fab.remove(); } };
}
