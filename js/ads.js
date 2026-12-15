// Sponsor ads: watch one to the end and the sponsor pays for your push out of the gravel.
// To add your own, put the MP4 files in media/ads/ and raise the count below.
// Each player sees every ad once, in random order, before any of them comes round again.
import { framed, closeLayer, level } from './prank.js';

export const ADS = Array.from({ length: 8 }, (_, i) => `media/ads/ad-${i + 1}.mp4`);

// The ads this browser has already shown, kept between visits.
const SEEN = 'box-ads-seen';
function nextAd() {
  let seen = [];
  try { seen = JSON.parse(localStorage.getItem(SEEN)) || []; } catch { /* start fresh */ }
  seen = seen.filter(src => ADS.includes(src));
  let left = ADS.filter(src => !seen.includes(src));
  if (!left.length) {
    // All seen: start a new round, but never open it with the ad that just played.
    left = ADS.length > 1 ? ADS.filter(src => src !== seen.at(-1)) : ADS;
    seen = [];
  }
  const src = left[Math.floor(Math.random() * left.length)];
  try { localStorage.setItem(SEEN, JSON.stringify([...seen, src])); } catch { /* still plays */ }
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
