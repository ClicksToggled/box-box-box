// Pip in the left column of the game screen: hover for a word, poke it, poke it far too much,
// or pick it up and drop it anywhere; it rolls back to its pit box like the tyre it is.
import { pip } from './mascot.js';

const LINES = {
  hover: ['Box box box!', 'Tyres feel good.', 'Is it lights out yet?', 'Copy that.', "I'm on the soft compound.", 'Push now, push now.', 'Keep it on the black stuff.', 'Who parked on Monza?', 'Deploy, deploy, deploy.', "I'm not a donut. I'm a tyre."],
  poke: ['Hey!', 'Easy!', 'That tickles.', 'Boop.', 'Pit lane speed, please.', 'Careful, fresh rubber.'],
  grab: ['Wheee!', 'Put me down!', 'Is this a pit stop?', 'Higher!'],
  board: ['Nice track.', "Drop me on Monaco.", 'I can see my house from here.'],
  home: ['Back in my box.', 'Parked.', 'Did you see that lap?'],
};
const pick = a => a[Math.floor(Math.random() * a.length)];
const still = matchMedia('(prefers-reduced-motion: reduce)');
let current = null;
// Pip reacts to the game: a face, a line in its bubble and a little hop. Quiet while you're dragging or teasing it.
export const pipReact = (face, text, ms) => current?.(face, text, ms);

export function mountPip(pen) {
  if (!pen || pen.firstChild) return;
  pen.innerHTML = `<button class="pip-me idle" type="button" aria-label="Pip, the mascot. Poke or drag."><span class="pip-face"></span><span class="pip-bubble" aria-hidden="true"></span></button><span class="sr-only" aria-live="polite"></span>`;
  const me = pen.querySelector('.pip-me'), face = me.querySelector('.pip-face'), bubble = me.querySelector('.pip-bubble'), live = pen.querySelector('[aria-live]');
  let mood = 'pills', busy = false, hush = 0, pokes = [], drag = null, sulking = false;

  const draw = f => { face.innerHTML = pip({ face: f, hat: 'radio', label: '' }); };
  const setMood = (f, ms) => { mood = f; draw(f); if (ms) setTimeout(() => { if (mood === f) setMood('pills'); }, ms); };
  const say = (text, ms = 1800) => {
    bubble.textContent = text; bubble.classList.add('on'); live.textContent = text;
    clearTimeout(hush); hush = setTimeout(() => bubble.classList.remove('on'), ms);
  };
  const body = () => me.querySelector('.pip');
  const squish = () => body()?.animate([{ scale: '1 1' }, { scale: '1.18 .8' }, { scale: '.92 1.1' }, { scale: '1 1' }], { duration: still.matches ? 1 : 420, easing: 'cubic-bezier(.3,1.4,.5,1)' });
  draw('pills');

  // A blink now and then, while nobody is bothering it.
  (function blink() {
    setTimeout(() => {
      if (!pen.isConnected) return;
      if (mood === 'pills' && !drag && !busy) { draw('focus'); setTimeout(() => mood === 'pills' && draw('pills'), 140); }
      blink();
    }, 2800 + Math.random() * 3200);
  })();

  const hop = () => body()?.animate([{ translate: '0 0' }, { translate: '0 -16%' }, { translate: '0 0' }], { duration: still.matches ? 1 : 520, easing: 'cubic-bezier(.3,1.5,.5,1)' });
  current = (f, text, ms = 2400) => {
    if (!pen.isConnected || drag || sulking) return;
    setMood(f, ms); say(text, ms); hop();
  };

  me.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !drag && !busy && !bubble.classList.contains('on')) say(pick(LINES.hover)); });

  // Poking: a squish and a word. Keep going and it gets cross, then dizzy, then it leaves for a bit.
  function poke() {
    if (sulking) return;
    const now = performance.now();
    pokes = [...pokes.filter(t => now - t < 1600), now];
    const n = pokes.length;
    if (n >= 14) return sulk();
    if (n >= 10) {
      setMood('wow', 1600); say("Stop! I'm getting dizzy.");
      body()?.animate([{ rotate: '0deg' }, { rotate: '720deg' }], { duration: still.matches ? 1 : 900, easing: 'cubic-bezier(.2,.8,.2,1)' });
      return;
    }
    if (n >= 6) { setMood('focus', 1400); say('Easy on the throttle!'); squish(); return; }
    setMood(n > 2 ? 'wink' : 'happy', 900); say(pick(LINES.poke), 1200); squish();
  }
  async function sulk() {
    sulking = true; busy = true; pokes = [];
    setMood('focus'); say("That's it. I'm calling the stewards.", 1600);
    await new Promise(r => setTimeout(r, 1300));
    const off = pen.getBoundingClientRect().width;
    await me.animate([{ translate: '0 0', rotate: '0deg' }, { translate: `${-off}px 0`, rotate: '-360deg', opacity: 0 }], { duration: still.matches ? 1 : 700, easing: 'ease-in', fill: 'forwards' }).finished;
    await new Promise(r => setTimeout(r, 2200));
    setMood('wink');
    await me.animate([{ translate: `${off}px 0`, rotate: '360deg', opacity: 0 }, { translate: '0 0', rotate: '0deg', opacity: 1 }], { duration: still.matches ? 1 : 800, easing: 'cubic-bezier(.2,.9,.3,1.15)', fill: 'forwards' }).finished;
    me.getAnimations().forEach(a => a.cancel());
    say("...okay, I'm back.", 1600); setMood('pills', 0);
    sulking = false; busy = false;
  }

  // Dragging: pick it up anywhere, and it rolls home along the way back.
  me.addEventListener('pointerdown', e => {
    if (sulking || e.button) return;
    const r = me.getBoundingClientRect();
    drag = { x0: e.clientX, y0: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false, id: e.pointerId };
    me.setPointerCapture(e.pointerId);
  });
  me.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
      drag.moved = true; drag.over = false;
      me.classList.remove('idle'); me.classList.add('dragging');
      setMood('wow'); say(pick(LINES.grab), 1400);
    }
    me.style.left = `${e.clientX - drag.dx}px`; me.style.top = `${e.clientY - drag.dy}px`;
    const onBoard = Boolean(document.elementsFromPoint(e.clientX, e.clientY).find(el => el.classList?.contains('board')));
    if (onBoard && !drag.over) { drag.over = true; setMood('happy'); say(pick(LINES.board), 1500); }
    if (!onBoard) drag.over = false;
  });
  const drop = async e => {
    if (!drag || e.pointerId !== drag.id) return;
    const was = drag; drag = null;
    if (!was.moved) { poke(); return; }
    const from = me.getBoundingClientRect();
    me.classList.remove('dragging'); me.style.left = me.style.top = '';
    const home = me.getBoundingClientRect(), dx = from.left - home.left, dy = from.top - home.top;
    const dist = Math.hypot(dx, dy), turns = (-dx / (Math.PI * home.width)) * 360;
    busy = true; setMood('pills');
    await me.animate([{ translate: `${dx}px ${dy}px`, rotate: '0deg' }, { translate: '0 0', rotate: `${turns}deg` }],
      { duration: still.matches ? 1 : Math.min(1100, 420 + dist * 0.6), easing: 'cubic-bezier(.25,1,.4,1.08)' }).finished;
    busy = false; me.classList.add('idle');
    if (dist > 40) { squish(); say(pick(LINES.home), 1400); }
  };
  me.addEventListener('pointerup', drop);
  me.addEventListener('pointercancel', drop);
  // The keyboard pokes too.
  me.addEventListener('click', e => { if (e.detail === 0) poke(); });
}
