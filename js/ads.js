// Sponsor ads: watch one to the end and the sponsor pays for your push out of the gravel.
// To add your own, put the MP4 files in media/ads/ and list them here. One is picked at random.
export const ADS = [
  'media/ads/pitlane-jackpot.mp4',
];

export function playAd(done) {
  const el = document.createElement('div');
  el.className = 'prank pk-video pk-adbreak';
  el.innerHTML = `<video src="${ADS[Math.floor(Math.random() * ADS.length)]}" playsinline preload="auto"></video>
    <p class="adbreak-tag">Ad · your push out of the gravel in <b>…</b></p>`;
  el.popover = 'manual';
  document.body.append(el);
  try { el.showPopover(); } catch { el.classList.add('flat'); }
  const v = el.querySelector('video'), left = el.querySelector('b');
  let over = false;
  const finish = ok => {
    if (over) return;
    over = true;
    el.classList.add('out');
    setTimeout(() => el.remove(), 260);
    done(ok);
  };
  v.ontimeupdate = () => { if (v.duration) left.textContent = `${Math.ceil(v.duration - v.currentTime)}s`; };
  v.onended = () => finish(true);
  v.onerror = () => finish(false);
  // No controls, so it can't be skipped. If the tab hides, the ad waits for you.
  v.play().catch(() => { v.muted = true; v.play().catch(() => finish(false)); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !over) v.play().catch(() => {}); });
}
