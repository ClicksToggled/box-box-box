// Sponsor ads: watch one to the end and the sponsor pays for your push out of the gravel.
// To add your own, put the MP4 in media/ads/ and add its name to the list.
// Each player works through every ad once, in a shuffled order, before any comes round again.
import { framed, closeLayer, level } from './prank.js';

export const ADS = ['netanyahu-edit', 'adapt-or-die', 'small-streamer', 'jolly-individual', 'scooter-order', 'unathletic-bro', 'doomsday']
  .map(name => `media/ads/${name}.mp4`);

// This browser's shuffled round of ads still to show, and the ones shown most recently, kept between visits.
const DECK = 'box-ads-deck', RECENT = 'box-ads-recent';
const read = k => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v : []; } catch { return []; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* still plays */ } };
function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Only the watcher's deck moves: what someone else has seen never changes what you get next.
export function nextAd() {
  const recent = read(RECENT);
  let deck = read(DECK).filter(src => ADS.includes(src));
  if (!deck.length) {
    // A new round. The ads seen most recently go to the back, so a repeat is always at least half a round away.
    const late = recent.slice(-Math.floor(ADS.length / 2));
    const fresh = shuffle(ADS);
    deck = [...fresh.filter(src => !late.includes(src)), ...fresh.filter(src => late.includes(src))];
  }
  const src = deck.shift();
  write(DECK, deck);
  write(RECENT, [...recent, src].slice(-ADS.length));
  return src;
}

export function playAd(src, done) {
  const el = framed('adbreak', 'Ad · your free push in <b class="pk-left">…</b>', `<video src="${src}" playsinline preload="auto"></video>`);
  const v = el.querySelector('video'), left = el.querySelector('.pk-left');
  v.volume = level();
  let over = false;
  const finish = ok => {
    if (over) return;
    over = true;
    closeLayer('adbreak', el);
    done(ok);
  };
  v.ontimeupdate = () => { if (v.duration) left.textContent = `${Math.ceil(v.duration - v.currentTime)}s`; };
  v.onended = () => finish(true);
  v.onerror = () => finish(false);
  // No controls, so it can't be skipped. If the tab hides, the ad waits for you.
  v.play().catch(() => { v.muted = true; v.play().catch(() => finish(false)); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !over) v.play().catch(() => {}); });
}

// Everyone else sees the same ad, muted at first, with a Close button. Closing it leaves the "We'll be right back"
// card while the ad keeps running underneath, so the countdown stays right and Watch along picks it back up.
const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
let watch = null;
export function watchAd(key, src, name) {
  if (watch?.key === key) return;
  stopWatching();
  const el = framed('adwatch', `<span class="pk-adtag">Ad break</span> ${name} is back in <b class="pk-left">…</b>`,
    `<video src="${src}" playsinline muted autoplay preload="auto"></video>
     <button type="button" class="pk-sound" aria-pressed="false">Sound on</button>
     <button type="button" class="pk-close" aria-label="Close the ad">${X}</button>`,
    `<div class="pk-slate"><span class="pk-adtag">Ad break</span><strong>We'll be right back</strong>
     <p>${name} is watching a sponsor's ad · back in <b class="pk-left">…</b></p>
     <button type="button" class="btn pk-along">Watch along</button></div>`);
  const v = el.querySelector('video'), sound = el.querySelector('.pk-sound');
  v.volume = level();
  v.ontimeupdate = () => { if (v.duration) el.querySelectorAll('.pk-left').forEach(b => { b.textContent = `${Math.max(0, Math.ceil(v.duration - v.currentTime))}s`; }); };
  v.onended = () => el.querySelectorAll('.pk-left').forEach(b => { b.textContent = 'a moment'; });
  v.play().catch(() => {});
  el.querySelector('.pk-close').onclick = () => { el.classList.add('pk-closed'); el.querySelector('.pk-along').focus(); };
  el.querySelector('.pk-along').onclick = () => { el.classList.remove('pk-closed'); v.play().catch(() => {}); };
  sound.onclick = () => { v.muted = !v.muted; sound.setAttribute('aria-pressed', String(!v.muted)); sound.textContent = v.muted ? 'Sound on' : 'Sound off'; };
  watch = { key, el };
}
export function stopWatching() {
  if (!watch) return;
  closeLayer('adwatch', watch.el);
  watch = null;
}
