// Packs the roulette test page into one file: node tools/lab.js -> preview/roulette.html
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const pack = (name, path) => {
  const names = [];
  const code = read(path)
    .replace(/^import (\{[^}]+\}) from '(?:\.\.\/js|\.)\/([\w-]+)\.js';/gm, (_, list, m) => `const ${list.replace(/ as /g, ': ')} = M['${m}'];`)
    .replaceAll('import.meta.url', 'location.href')
    .replace(/^export (const|function|class|async function) (\w+)/gm, (_, kind, id) => { names.push(id); return `${kind} ${id}`; });
  return `M['${name}'] = (() => {\n${code}\nreturn { ${names.join(', ')} };\n})();`;
};
const mods = ['board', 'tracks', 'icons', 'lid', 'teams', 'art', 'roulette', 'roulette-sound', 'roulette-waves', 'roulette-ui'].map(n => pack(n, `js/${n}.js`));
mods.push(pack('lab', 'lab/roulette-lab.js'));
const page = read('lab/roulette.html')
  .replace('<link rel="stylesheet" href="../css/style.css">', () => `<style>\n${read('css/style.css')}</style>`)
  .replace('<link rel="stylesheet" href="../css/roulette.css">', () => `<style>\n${read('css/roulette.css')}</style>`)
  .replace('<script type="module" src="roulette-lab.js"></script>', () => `<script>\n{\nconst M = {};\n${mods.join('\n')}\n}\n</script>`);
mkdirSync(new URL('../preview/', import.meta.url), { recursive: true });
writeFileSync(new URL('../preview/roulette.html', import.meta.url), page);
console.log(`preview/roulette.html, ${Math.round(page.length / 1024)} KB`);
