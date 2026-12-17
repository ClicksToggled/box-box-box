// Race control: a secret panel, full for the device holding the pit wall key (js/pitwall.js), pranks only for ADMIN.
// A prank travels through the host to one player or to everyone. Nothing about it enters the game state,
// so the other players never see who sent it or that the panel exists.
import { wordmark } from './logo.js';

const VIDEO = 'media/let-claude-cook.mp4', AI = 'media/ai-meme.mp4', EPIC = 'media/epic-edit.mp4', CALL = 'media/incoming-call.mp4';
export const MEMES = [1, 2, 3, 4, 5, 6].map(n => `media/memes/meme-${n}.jpg`);
const SFX = name => `audio/sfx/${name}.mp3`;
const $ = (q, el = document) => el.querySelector(q);
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- Sounds ----------
// Every prank sound and video follows the player's own volume slider, on the same curve as the game's sounds.
// Every video and sound clip was evened out to the same loudness, so none is louder than another. Sound off means silent.
export function level() {
  let on = true, vol = 80;
  try { on = localStorage.getItem('box-sound') !== 'off'; vol = Number(localStorage.getItem('box-volume') ?? 80); } catch { /* defaults */ }
  return on ? (Math.min(100, Math.max(0, vol || 0)) / 100) ** 2 : 0;
}
const clip = src => { const el = new Audio(src); el.volume = level(); el.play().catch(() => {}); };


// ---------- Screens ----------
// Each screen takes o = { arg, host, onEnd }. arg is the sender's pick (which meme, which error code), so a mirror
// shows exactly what the target sees. host draws it inside race control's mirror window instead of over the page.
// onEnd(how) runs once when it goes away.
const live = new Map(), KEEP = new Set(['meme', 'adwatch']);
// Escape closes the newest screen, the same as its close button.
addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const top = [...live].reverse().find(([k]) => !KEEP.has(k));
  if (top) end(top[0], top[1], 'closed');
});
function layer(kind, html, o = {}) {
  const el = document.createElement('div');
  el.className = `prank pk-${kind}`;
  el.innerHTML = html;
  el.onEnd = o.onEnd;
  if (o.host) {
    el.mirror = true;
    el.inert = true;
    o.host.replaceChildren(el);
    return el;
  }
  const old = live.get(kind);
  if (old) end(kind, old, 'replaced');
  // Every screen gets a real close in its top-right corner, so nobody has to sit through one. Memes have their own,
  // and the sponsor ad in the gravel has its own rules.
  if (!KEEP.has(kind)) {
    const shut = document.createElement('button');
    shut.type = 'button'; shut.className = 'pk-close pk-quit'; shut.setAttribute('aria-label', 'Close');
    shut.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    shut.onclick = () => end(kind, el, 'closed');
    ($('.pk-media', el) ?? el).append(shut);
  }
  // A popover sits above everything, open dialogs included.
  el.popover = 'manual';
  document.body.append(el);
  try { el.showPopover(); } catch { el.classList.add('flat'); }
  live.set(kind, el);
  return el;
}
// A card over the game, which stays visible behind it, blurred. Used by ads, memes and the videos.
export function framed(kind, head, body, foot = '', o = {}) {
  const el = layer(kind, `<div class="pk-frame" role="dialog" aria-label="${head.replace(/<[^>]+>/g, '')}"><header><i class="pk-live"></i><span>${head}</span></header><div class="pk-media">${body}</div>${foot}</div>`, o);
  el.classList.add('pk-blur');
  return el;
}
export function closeLayer(kind, el) { end(kind, el, 'watched'); }
function end(kind, el, how = 'ended') {
  if (el.ended || (!el.mirror && live.get(kind) !== el)) return;
  el.ended = true;
  el.querySelector('video')?.pause();
  if (!el.mirror) live.delete(kind);
  el.classList.add('out');
  setTimeout(() => el.remove(), 260);
  try { el.onEnd?.(how); } catch { /* reporting never breaks the game */ }
}

async function loading(o) {
  const el = layer('load', `<div class="pk-card"><div class="pk-mark">${wordmark()}</div>
    <p class="pk-title">Installing an update</p><div class="pk-bar"><i></i></div>
    <p class="pk-small"><span class="pk-pct">0%</span> · Don't close this tab</p></div>`, o);
  const bar = $('i', el), pct = $('.pk-pct', el);
  const set = n => { bar.style.width = `${n}%`; pct.textContent = `${n}%`; };
  for (let n = 0; n <= 99 && el.isConnected; n += n < 60 ? 7 : n < 90 ? 3 : 1) { set(Math.min(n, 99)); await wait(n < 60 ? 180 : n < 90 ? 380 : 700); }
  set(99);
  await wait(3200);
  end('load', el, 'finished');
}

const wifiOff = `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round">
  <path d="M8 24a34 34 0 0 1 48 0M16 33a22 22 0 0 1 32 0M24 42a11 11 0 0 1 16 0"/><circle cx="32" cy="51" r="2.6" fill="currentColor" stroke="none"/><path d="M10 8l44 48" stroke="#E10614"/></svg>`;
async function offline(o) {
  const el = layer('offline', `<div class="pk-card">${wifiOff}<p class="pk-title">No connection</p>
    <p class="pk-text">You're offline. Your car keeps its seat while we reconnect.</p>
    <p class="pk-small">Trying again in <b class="pk-n">5</b></p><button type="button" class="pk-btn">Try again</button></div>`, o);
  const n = $('.pk-n', el);
  let left = 5;
  $('button', el).onclick = () => { left = 6; };
  for (let i = 0; i < 12 && el.isConnected; i++) {
    await wait(1000);
    left = left <= 1 ? 5 : left - 1;
    n.textContent = left;
  }
  end('offline', el, 'finished');
}

const crashCode = () => `0x${Math.floor(Math.random() * 0xffffff).toString(16).toUpperCase().padStart(6, '0')}`;
function crash(o) {
  const code = /^0x[0-9A-F]{6}$/.test(o.arg) ? o.arg : crashCode();
  const el = layer('crash', `<div class="pk-card"><p class="pk-face" aria-hidden="true">:(</p><p class="pk-title">Box Box Box stopped working</p>
    <p class="pk-text">Something went wrong with your save. Progress since the last lap may be lost.</p>
    <p class="pk-code">Error ${code} · TYRE_PRESSURE_CRITICAL</p><button type="button" class="pk-btn">Restart game</button></div>`, o);
  const btn = $('button', el);
  btn.onclick = async () => { btn.disabled = true; btn.textContent = 'Restarting'; await wait(1600); end('crash', el, 'restarted'); };
  setTimeout(() => end('crash', el, 'finished'), 20000);
}

function advert(o) {
  const el = layer('ad', `<div class="pk-ad" role="dialog" aria-label="Advertisement">
    <button type="button" class="pk-x" aria-label="Close advert">✕</button>
    <p class="pk-tag">Sponsored · Pitlane Jackpot</p>
    <p class="pk-win">WINNER!</p>
    <p class="pk-lead">You are today's <b>1,000,000th</b> racer</p>
    <div class="pk-reels" aria-hidden="true"><span>7</span><span>7</span><span>7</span></div>
    <p class="pk-offer">Claim <b>50,000</b> free pit coins</p>
    <button type="button" class="pk-claim">CLAIM NOW</button>
    <p class="pk-timer">Offer ends in <b>00:59</b></p>
    <p class="pk-fine">Pitlane Jackpot is not real. The house always wins.</p></div>`, o);
  const ad = $('.pk-ad', el), x = $('.pk-x', el), claim = $('.pk-claim', el), reels = [...el.querySelectorAll('.pk-reels span')];
  let dodges = 3, secs = 59;
  const timer = setInterval(() => { secs = secs > 1 ? secs - 1 : 59; const b = $('.pk-timer b', el); if (b && el.isConnected) b.textContent = `00:${String(secs).padStart(2, '0')}`; else clearInterval(timer); }, 1000);
  // The close button runs away a few times before it gives up.
  const dodge = e => {
    if (dodges-- <= 0) return false;
    e?.preventDefault();
    x.style.left = `${10 + Math.random() * (ad.offsetWidth - 64)}px`;
    x.style.top = `${10 + Math.random() * (ad.offsetHeight - 64)}px`;
    return true;
  };
  x.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') dodge(e); });
  x.onclick = e => { if (!dodge(e)) { clearInterval(timer); end('ad', el, 'closed'); } };
  claim.onclick = async () => {
    claim.disabled = true; claim.textContent = 'SPINNING';
    const faces = ['7', 'BAR', '$', '7', 'X'];
    for (let i = 0; i < 18; i++) { reels.forEach((r, j) => { if (i < 10 + j * 4) r.textContent = faces[(i + j * 2) % faces.length]; }); await wait(90); }
    reels[0].textContent = '7'; reels[1].textContent = '7'; reels[2].textContent = 'X';
    $('.pk-offer', el).innerHTML = 'So close. You won <b>0</b> pit coins.';
    claim.textContent = 'TRY AGAIN';
    await wait(2400);
    clearInterval(timer);
    end('ad', el, 'claimed');
  };
}

function meme(o) {
  const src = MEMES[Number.isInteger(o.arg) && MEMES[o.arg] ? o.arg : Math.floor(Math.random() * MEMES.length)];
  const el = framed('meme', 'Special delivery', `<img src="${src}" alt="A meme"><button type="button" class="pk-close" aria-label="Close">
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`, '', o);
  if (el.mirror) return;
  const close = () => { removeEventListener('keydown', esc); end('meme', el, 'closed'); };
  const esc = e => { if (e.key === 'Escape') close(); };
  $('.pk-close', el).onclick = close;
  addEventListener('keydown', esc);
}

function video(src, o) {
  const el = framed('video', 'Now playing', `<video src="${src}" playsinline preload="auto"></video>`, '', o);
  const v = $('video', el);
  // The mirror copy stays silent; only the target hears it.
  if (el.mirror) v.muted = true; else v.volume = level();
  const done = how => end('video', el, how);
  v.onended = () => setTimeout(() => done('watched'), 250);
  v.onerror = () => done('ended');
  v.play().catch(() => { v.muted = true; v.play().catch(() => done('ended')); });
  setTimeout(() => done('watched'), 30000);
}

// Everything the panel can send, in the order it shows them. pick() is chosen by the sender.
export const PRANKS = {
  sad: { group: 'Sounds', name: 'SpongeBob sad', note: 'Three sad seconds', run: () => clip(SFX('spongebob-sad')) },
  huss: { group: 'Sounds', name: 'Huss huss huss', note: 'Three seconds', run: () => clip(SFX('huss-huss-huss')) },
  death: { group: 'Sounds', name: 'Fortnite death', note: 'Eliminated', run: () => clip(SFX('fortnite-death')) },
  ping: { group: 'Sounds', name: 'Discord ping', note: 'Someone wants you', run: () => clip(SFX('discord-ping')) },
  notify: { group: 'Sounds', name: 'Discord notification', note: 'New message', run: () => clip(SFX('discord-notification')) },
  leave: { group: 'Sounds', name: 'Discord leave', note: 'Someone left the call', run: () => clip(SFX('discord-leave')) },
  join: { group: 'Sounds', name: 'Discord join', note: 'Someone joined the call', run: () => clip(SFX('discord-join')) },
  cook: { group: 'Sounds', name: 'Let him cook', note: 'Just the audio', run: () => clip(VIDEO) },
  meme: { group: 'Screens', name: 'Random meme', note: 'Until they close it', run: meme, pick: () => Math.floor(Math.random() * MEMES.length) },
  video: { group: 'Screens', name: 'Let him cook video', note: 'Pops up with sound', run: o => video(VIDEO, o) },
  ai: { group: 'Screens', name: 'AI meme video', note: 'Pops up with sound', run: o => video(AI, o) },
  epic: { group: 'Screens', name: 'Epic edit video', note: '20 seconds of battle', run: o => video(EPIC, o) },
  call: { group: 'Screens', name: 'Incoming call video', note: 'Six seconds, with sound', run: o => video(CALL, o) },
  loading: { group: 'Screens', name: 'Fake update', note: 'Stuck at 99% for a while', run: loading },
  offline: { group: 'Screens', name: 'No connection', note: '12 seconds offline', run: offline },
  crash: { group: 'Screens', name: 'Fake crash', note: 'Until they press restart', run: crash, pick: crashCode },
  ad: { group: 'Screens', name: 'Jackpot ad', note: 'Pop-up with a runaway close', run: advert },
};

// p is { k, arg, id } (or just the kind). report(how) tells the sender when a screen goes away.
export function runPrank(p, report) {
  const { k, arg, id } = typeof p === 'string' ? { k: p } : p ?? {};
  const def = Object.hasOwn(PRANKS, k) ? PRANKS[k] : null;
  if (!def) return;
  try { def.run({ arg, onEnd: def.group === 'Screens' && report && id ? report : null }); } catch { /* a prank never breaks the game */ }
}

// ---------- The mirror ----------
// A small window for the sender: the same screen, shrunk and silent, until the target closes it.
const SAID = { closed: 'closed it', restarted: 'pressed restart', claimed: 'pressed claim', watched: 'watched it to the end', finished: 'saw it to the end', ended: 'is back in the game', replaced: 'got a new one' };
export function mirror() {
  const box = document.createElement('section');
  box.className = 'rc-mirror';
  box.hidden = true;
  box.setAttribute('aria-label', 'What they are seeing');
  box.innerHTML = `<header><i class="pk-live"></i><div><b class="rc-m-who"></b><span class="rc-m-state"></span></div><button type="button" class="rc-m-x" aria-label="Hide this window">✕</button></header>
    <div class="rc-m-view"><div class="rc-m-stage"><div class="rc-m-game" aria-hidden="true"><span></span><span></span><span></span></div><div class="rc-m-host"></div></div></div>`;
  document.body.append(box);
  const host = $('.rc-m-host', box), who = $('.rc-m-who', box), state = $('.rc-m-state', box);
  // Shrink the 1280 x 800 stage to whatever width the window has.
  const stage = $('.rc-m-stage', box), fit = () => { stage.style.transform = `scale(${$('.rc-m-view', box).clientWidth / 1280})`; };
  new ResizeObserver(fit).observe($('.rc-m-view', box));
  let cur = null, hide;
  $('.rc-m-x', box).onclick = () => { box.hidden = true; cur = null; host.replaceChildren(); };
  const finish = () => {
    const el = host.firstElementChild;
    if (el && !el.ended) { el.ended = true; el.classList.add('out'); setTimeout(() => el.remove(), 260); }
    box.classList.add('over');
    clearTimeout(hide);
    hide = setTimeout(() => { if (cur?.over) box.hidden = true; }, 6000);
  };
  return {
    show(p, label, targets) {
      clearTimeout(hide);
      cur = { id: p.id, waiting: new Set(targets), notes: [], over: false };
      box.hidden = false;
      box.classList.remove('over');
      fit();
      who.textContent = `${label} ${label === 'You' ? 'are' : 'is'} seeing ${PRANKS[p.k].name.toLowerCase()}`;
      state.textContent = 'Live';
      PRANKS[p.k].run({ arg: p.arg, host, onEnd: () => {} });
    },
    // A target's game says the screen went away.
    report(id, name, how, pid) {
      if (!cur || cur.id !== id || !cur.waiting.has(pid)) return;
      cur.waiting.delete(pid);
      cur.notes.push(`${name} ${SAID[how] ?? SAID.ended}`);
      state.textContent = cur.notes.join(' · ');
      if (!cur.waiting.size) { cur.over = true; finish(); }
    },
    remove() { box.remove(); },
  };
}

// ---------- The panel ----------
const gear = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg>`;

// players(): the current list, me(): your id, send(to, p): deliver it. to is 'all', 'me' or a player id.
// cheats, if given, is a second tab: { el, update }.
export function raceControl({ players, me, send, toast, cheats }) {
  let to = 'all';
  const fab = Object.assign(document.createElement('button'), { type: 'button', className: 'rc-fab', innerHTML: `${gear}<span>Race control</span>` });
  fab.setAttribute('aria-expanded', 'false');
  const box = document.createElement('section');
  box.className = 'rc';
  box.hidden = true;
  box.setAttribute('aria-label', 'Race control');
  const groups = [...new Set(Object.values(PRANKS).map(p => p.group))];
  box.innerHTML = `<header><div><h2>Race control</h2><p>Only you can see this panel</p></div><button type="button" class="rc-close" aria-label="Close race control">✕</button></header>
    ${cheats ? `<div class="rc-tabs" role="tablist" aria-label="Race control"><button type="button" role="tab" id="rc-t-cheats" aria-controls="rc-p-cheats" aria-selected="true">Cheats</button><button type="button" role="tab" id="rc-t-pranks" aria-controls="rc-p-pranks" aria-selected="false" tabindex="-1">Pranks</button></div>` : ''}
    <div class="rc-pane" id="rc-p-pranks" role="tabpanel" aria-labelledby="rc-t-pranks">
    <fieldset class="rc-to"><legend>Send to</legend><div class="rc-chips rc-send"></div></fieldset>
    ${groups.map(g => `<h3>${g}</h3><div class="rc-grid">${Object.entries(PRANKS).filter(([, p]) => p.group === g)
      .map(([k, p]) => `<button type="button" data-prank="${k}"><b>${p.name}</b><span>${p.note}</span></button>`).join('')}</div>`).join('')}</div>`;
  if (cheats) {
    const pane = Object.assign(document.createElement('div'), { className: 'rc-pane', id: 'rc-p-cheats', hidden: true });
    pane.setAttribute('role', 'tabpanel'); pane.setAttribute('aria-labelledby', 'rc-t-cheats');
    pane.append(cheats.el);
    box.append(pane);
    const tabs = [...box.querySelectorAll('[role=tab]')];
    const pick = t => {
      tabs.forEach(x => { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; $(`#${x.getAttribute('aria-controls')}`, box).hidden = !on; });
      box.classList.toggle('rc-cheating', t.id === 'rc-t-cheats');
      cheats.update();
    };
    tabs.forEach(t => { t.onclick = () => pick(t); });
    // The full admin's panel opens on Cheats, dice first.
    pick(tabs[0]);
    $('.rc-tabs', box).addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const t = tabs[(tabs.indexOf(document.activeElement) + 1) % 2];
      pick(t); t.focus();
    });
  }
  document.body.append(box, fab);
  const view = mirror();

  const show = open => { box.hidden = !open; fab.setAttribute('aria-expanded', open); if (open) update(); };
  fab.onclick = () => show(box.hidden);
  $('.rc-close', box).onclick = () => { show(false); fab.focus(); };
  box.addEventListener('keydown', e => { if (e.key === 'Escape') { show(false); fab.focus(); } });
  box.addEventListener('change', e => { if (e.target.name === 'rc-to') to = e.target.value; });
  // (the Cheats tab handles its own clicks and changes)
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-prank]');
    if (!b) return;
    const list = players() ?? [], who = to === 'all' ? 'everyone' : to === 'me' ? 'you' : list.find(p => p.id === to)?.name ?? 'them';
    if (to !== 'all' && to !== 'me' && !list.some(p => p.id === to)) { toast('That player has left'); to = 'all'; update(); return; }
    const k = b.dataset.prank, def = PRANKS[k];
    const p = { k, id: Math.random().toString(36).slice(2, 10), ...(def.pick ? { arg: def.pick() } : {}) };
    // Sent to yourself, it runs here and reports straight to the mirror.
    // Everyone includes you: it also runs here.
    if (to === 'me' || to === 'all') runPrank(p, how => report({ id: p.id, how }, me()));
    if (to !== 'me') send(to, p);
    toast(`${def.name} sent to ${who}`);
    // For screens, a small window shows you what they're seeing.
    const targets = to === 'all' ? [{ id: me() }, ...list.filter(q => !q.bot && !q.away && q.id !== me())] : to === 'me' ? [{ id: me() }] : list.filter(q => q.id === to);
    if (def.group === 'Screens' && targets.length) view.show(p, to === 'me' ? 'You' : to === 'all' ? 'Everyone' : who, targets.map(q => q.id));
  });

  let shown = '';
  function update() {
    if (box.hidden) return;
    const others = (players() ?? []).filter(p => !p.bot && p.id !== me());
    if (to !== 'all' && to !== 'me' && !others.some(p => p.id === to)) to = 'all';
    const opts = [['all', 'Everyone'], ...others.map(p => [p.id, p.name]), ['me', 'Me (test)']];
    const html = opts.map(([v, t]) => `<label><input type="radio" name="rc-to" value="${esc(v)}" ${v === to ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('');
    if (html !== shown) { $('.rc-send', box).innerHTML = html; shown = html; }
    cheats?.update();
  }
  // A target's game reporting that a screen went away.
  const report = (p, from) => view.report(p.id, from === me() ? 'You' : (players() ?? []).find(q => q.id === from)?.name ?? 'They', p.how, from);
  return { update, report, remove() { box.remove(); fab.remove(); view.remove(); } };
}
