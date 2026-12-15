// Packs the game into one page for design previews: node tools/preview.js
// The preview plays against bots only; the real site is the files themselves.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const modules = ['board', 'engine', 'bot', 'room', 'tracks', 'icons', 'lid', 'teams', 'logo', 'prank', 'cheats', 'ads', 'art', 'app'].map(name => {
  const names = [];
  const code = read(`js/${name}.js`)
    .replace(/^import (\{[^}]+\}) from '\.\/(\w+)\.js';/gm, 'const $1 = M.$2;')
    .replaceAll('import.meta.url', 'location.href')
    .replace(/^export async function (\w+)/gm, (_, id) => { names.push(id); return `async function ${id}`; })
    .replace(/^export (const|function|class) (\w+)/gm, (_, kind, id) => { names.push(id); return `${kind} ${id}`; });
  return `M.${name} = (() => {\n${code}\nreturn { ${names.join(', ')} };\n})();`;
});

const radio = readFileSync(new URL('../audio/team-radio.mp3', import.meta.url)).toString('base64');
const credits = ['circuit-maps', 'phosphor-icons', 'team-logos'].map(n => `${n}\n${read(`licenses/${n}.txt`)}`).join('\n').replaceAll('*/', '');

const about = 'A playable preview of Box Box Box, an original motor-racing property board game. Roll 3D dice, buy circuits and team towns or bid for them at auction, build grandstands, trade and charge rent against computer players while the weather changes the rents. Players are racing helmets on a black, red and white track. Also known as a board game, economic strategy game or family game.';
const page = read('index.html')
  .replace('<title>Box Box Box</title>', `<title>Box Box Box</title>\n<meta name="claude:search" content="${about}">`)
  .replace(/\n<link rel="apple-touch-icon"[^>]*>/, '')
  .replace('<link rel="stylesheet" href="css/style.css">', () => `<style>\n${read('css/style.css')}</style>`)
  .replace('<script type="module" src="js/app.js"></script>', () => `<script>\n/*\n${credits}\n*/\nwindow.BOX_PREVIEW = true;\nwindow.BOX_RADIO = '${radio}';\n{\nconst M = {};\n${modules.join('\n')}\n}\n</script>`);

mkdirSync(new URL('../preview/', import.meta.url), { recursive: true });
writeFileSync(new URL('../preview/index.html', import.meta.url), page);
console.log(`preview/index.html, ${Math.round(page.length / 1024)} KB`);
