// Packs a test bench for race control and the gravel-trap ads: node tools/testbench.js
// Everything runs on your own screen. The videos and radio clip sit beside the page in media/ and audio/.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const modules = ['logo', 'prank', 'ads'].map(name => {
  const names = [];
  const code = read(`js/${name}.js`)
    .replace(/^import (\{[^}]+\}) from '\.\/(\w+)\.js';/gm, 'const $1 = M.$2;')
    .replace(/^export (const|function|class) (\w+)/gm, (_, kind, id) => { names.push(id); return `${kind} ${id}`; });
  return `M.${name} = (() => {\n${code}\nreturn { ${names.join(', ')} };\n})();`;
});

const bench = `
const { PRANKS, runPrank } = M.prank, { playAd } = M.ads, { wordmark } = M.logo;
const $ = q => document.querySelector(q);
$('.logo').innerHTML = wordmark();
const groups = [...new Set(Object.values(PRANKS).map(p => p.group))];
$('#pranks').innerHTML = groups.map(g => \`<h3>\${g}</h3><div class="rc-grid">\${Object.entries(PRANKS).filter(([, p]) => p.group === g)
  .map(([k, p]) => \`<button type="button" data-prank="\${k}"><b>\${p.name}</b><span>\${p.note}</span></button>\`).join('')}</div>\`).join('');
// Screens also open race control's mirror window, the same one the admin sees in a real game.
const view = M.prank.mirror();
$('#pranks').onclick = e => {
  const b = e.target.closest('[data-prank]');
  if (!b) return;
  const k = b.dataset.prank, def = PRANKS[k], p = { k, id: Math.random().toString(36).slice(2, 10), ...(def.pick ? { arg: def.pick() } : {}) };
  if (def.group === 'Screens') view.show(p, 'You', ['me']);
  runPrank(p, how => view.report(p.id, 'You', how, 'me'));
};

// A pretend turn in the gravel, with the same buttons and clock rules as the game.
let cash = 1500, stuck = true, left = 75, paused = false;
const draw = () => {
  $('#clock').textContent = \`\${Math.floor(left / 60)}:\${String(left % 60).padStart(2, '0')}\${paused ? ' · paused' : ''}\`;
  $('#cash').textContent = cash.toLocaleString('en');
  $('#head').textContent = stuck ? 'Stuck in the gravel' : 'Back on track';
  $('#body').textContent = stuck ? "Roll a double, or watch a sponsor's ad for a free push." : 'Your turn: roll the dice.';
  $('#acts').hidden = !stuck; $('#reset').hidden = stuck;
};
const say = t => { const li = document.createElement('li'); li.textContent = t; $('#log').prepend(li); };
setInterval(() => { if (!paused && stuck && left > 0) { left--; draw(); } }, 1000);
$('#acts').onclick = e => {
  const a = e.target.closest('button')?.dataset.a;
  if (a === 'pay') { cash -= 50; stuck = false; say('You pay the marshals 50 for a push.'); }
  if (a === 'roll') { const d = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]; if (d[0] === d[1]) stuck = false; say(\`You roll \${d[0]} and \${d[1]}\${d[0] === d[1] ? ' and drive out.' : '. Still stuck.'}\`); }
  if (a === 'ad') {
    paused = true; draw();
    playAd(ok => { paused = false; if (ok) { stuck = false; say('You watch an ad and the sponsor pays for a push out of the gravel.'); } else say("The ad couldn't play, so you're still stuck."); draw(); });
  }
  draw();
};
$('#reset').onclick = () => { stuck = true; left = 75; draw(); say('Back in the gravel.'); };
draw();
// The same volume setting the game keeps. Every prank sound, video and ad follows it.
const vol = $('#tvol'), shown = () => { $('#tvoln').textContent = vol.value + '%'; };
let saved = 80; try { saved = Number(localStorage.getItem('box-volume') ?? 80); } catch {}
vol.value = saved; shown();
vol.oninput = () => { try { localStorage.setItem('box-volume', vol.value); localStorage.setItem('box-sound', vol.value > 0 ? 'on' : 'off'); } catch {} shown(); };`;

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Box Box Box test bench</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400..800&family=Saira:ital,wdth,wght@0,50..125,400..900;1,50..125,400..900&display=swap">
<style>
${read('css/style.css')}
body { min-height: 100dvh; background: radial-gradient(70% 60% at 20% 0%, #3a0a12, transparent 70%), var(--black); }
.bench { max-width: 1080px; margin: 0 auto; padding: 32px 24px 48px; }
.bench .logo { display: block; width: 260px; }
.bench h1 { font-size: clamp(34px, 5vw, 56px); letter-spacing: -.05em; line-height: 1; margin: 28px 0 10px; }
.bench > p { color: var(--muted); max-width: 60ch; }
.cols2 { display: grid; grid-template-columns: 1.2fr 1fr; gap: 20px; margin-top: 28px; align-items: start; }
.card { padding: 22px; border-radius: 18px; background: rgb(11 10 16 / .8); box-shadow: 0 0 0 1px var(--line); }
.card h2 { font-size: 24px; letter-spacing: -.03em; } .card > p { color: var(--muted); font-size: 14px; margin-top: 4px; }
.card h3 { font-size: 12px; font-weight: 600; color: var(--muted); margin: 16px 0 8px; }
.turn { margin-top: 16px; padding: 22px; border-radius: 16px; text-align: center; background: linear-gradient(#2a0a12, #12080c); box-shadow: inset 0 0 0 2px rgb(225 6 20 / .6); }
.turn .tclock { display: inline-block; padding: 4px 12px; border-radius: 4px; background: rgb(255 255 255 / .08); font-weight: 600; font-variant-numeric: tabular-nums; }
.turn h4 { font-size: 30px; letter-spacing: -.04em; margin: 12px 0 4px; } .turn p { color: var(--muted); }
.turn .acts { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; margin-top: 16px; }
.cashline { margin-top: 12px; font-size: 14px; color: var(--muted); } .cashline b { color: var(--text); }
#log { margin-top: 14px; display: grid; gap: 6px; font-size: 14px; color: var(--muted); }

.tvol { display: flex; align-items: center; gap: 12px; margin-top: 18px; font-weight: 600; }
.tvol input { width: 200px; padding: 0; min-height: 0; accent-color: var(--red); } .tvol b { font-variant-numeric: tabular-nums; min-width: 4ch; }
@media (max-width: 820px) { .cols2 { grid-template-columns: 1fr; } }
</style>
</head>
<body>
<main class="bench">
  <strong class="logo" role="img" aria-label="Box Box Box"></strong>
  <h1>Test bench</h1>
  <p>Try every prank and the gravel-trap ad on your own screen. In the real game, race control sends these to the player you choose.</p>
  <label class="tvol">Your volume <input type="range" id="tvol" min="0" max="100" step="5"> <b id="tvoln"></b></label>
  <div class="cols2">
    <section class="card"><h2>Race control</h2><p>Each button plays the prank here, as your target would see it.</p><div id="pranks"></div></section>
    <section class="card"><h2>Gravel trap</h2><p>A pretend turn. The clock pauses while the ad plays.</p>
      <div class="turn"><span class="tclock" id="clock"></span><h4 id="head"></h4><p id="body"></p>
        <div class="acts" id="acts"><button class="btn" data-a="pay">Pay 50</button><button class="btn" data-a="ad">Watch an ad</button><button class="btn main" data-a="roll">Try a roll</button></div>
        <button class="btn main" id="reset" hidden>Back into the gravel</button></div>
      <p class="cashline">Cash <b id="cash"></b></p><ul id="log"></ul></section>
  </div>
</main>
<div id="toast" role="status"></div>
<script>
{
const M = {};
${modules.join('\n')}
${bench}
}
</script>
</body>
</html>`;

mkdirSync(new URL('../preview/test/', import.meta.url), { recursive: true });
writeFileSync(new URL('../preview/test/index.html', import.meta.url), html);
console.log(`preview/test/index.html, ${Math.round(html.length / 1024)} KB`);
