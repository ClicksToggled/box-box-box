// Sponsor ads: watch one to the end and the sponsor pays for your push out of the gravel.
// To add your own, put the MP4 files in media/ads/ and list them here. One is picked at random.
import { framed, closeLayer, level } from './prank.js';

export const ADS = [1, 2, 3, 4, 5, 6, 7].map(n => `media/ads/ad-${n}.mp4`);

export function playAd(done) {
  const src = ADS[Math.floor(Math.random() * ADS.length)];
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
