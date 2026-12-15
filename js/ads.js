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
function nextAd() {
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

export function playAd(done) {
  const src = nextAd();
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
