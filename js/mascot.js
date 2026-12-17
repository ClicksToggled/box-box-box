// Pip, the Box Box Box mascot: a soft, squishy racing tyre with tread bumps round its edge,
// two pill eyes, and something from the paddock on its head. Drawn as one SVG, any colour.
let n = 0;

// The tread: a circle whose edge rises and falls in soft bumps.
function tread(r, bumps, depth, cx = 100, cy = 106) {
  const pts = [];
  for (let i = 0; i < 180; i++) {
    const a = (i / 180) * Math.PI * 2, k = r + depth * Math.cos(a * bumps);
    pts.push([cx + Math.cos(a) * k, cy + Math.sin(a) * k * 0.94]);
  }
  return `M${pts.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}Z`;
}

const FACES = {
  pills: ink => `<rect x="78" y="88" width="11" height="26" rx="5.5" fill="${ink}"/><rect x="111" y="88" width="11" height="26" rx="5.5" fill="${ink}"/>`,
  happy: ink => `<path d="M74 104q10-14 20 0M106 104q10-14 20 0" fill="none" stroke="${ink}" stroke-width="7" stroke-linecap="round"/>`,
  wink: ink => `<rect x="78" y="88" width="11" height="26" rx="5.5" fill="${ink}" transform="rotate(-14 83 101)"/><path d="M125 92l-14 10 14 10" fill="none" stroke="${ink}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`,
  wow: ink => `<ellipse cx="84" cy="100" rx="8" ry="11" fill="${ink}"/><ellipse cx="116" cy="100" rx="8" ry="11" fill="${ink}"/><ellipse cx="100" cy="124" rx="6" ry="7" fill="${ink}"/>`,
  focus: ink => `<rect x="76" y="96" width="15" height="9" rx="4.5" fill="${ink}"/><rect x="109" y="96" width="15" height="9" rx="4.5" fill="${ink}"/>`,
};

// Things Pip wears. Each is drawn over the body.
const HATS = {
  none: () => '',
  radio: () => `<path d="M46 98a54 54 0 0 1 108 0" fill="none" stroke="#17181F" stroke-width="9" stroke-linecap="round"/>
    <rect x="34" y="88" width="22" height="36" rx="10" fill="#17181F"/><rect x="144" y="88" width="22" height="36" rx="10" fill="#17181F"/>
    <rect x="38" y="94" width="8" height="24" rx="4" fill="#E10614"/>
    <path d="M45 122q6 26 36 24" fill="none" stroke="#17181F" stroke-width="5" stroke-linecap="round"/><rect x="78" y="140" width="16" height="10" rx="5" fill="#17181F"/>`,
  cap: () => `<path d="M52 64q48-44 96 0v8H52z" fill="#fff"/>
    <g fill="#17181F">${[0, 1, 2, 3, 4, 5].map(i => `<rect x="${58 + i * 14}" y="${i % 2 ? 46 : 60}" width="14" height="12"/>`).join('')}</g>
    <path d="M140 64q38-2 42 10-26 4-46-2z" fill="#17181F"/>`,
  visor: () => `<path d="M56 86q44-22 88 0v20q-44-14-88 0z" fill="#0F1016" opacity=".92"/><path d="M64 88q20-8 40-8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".5"/>`,
  laurel: () => `<g fill="#F0B90B">${[-1, 1].map(s => [0, 1, 2, 3].map(i => `<ellipse cx="${100 + s * (26 + i * 13)}" cy="${48 + i * 8}" rx="9" ry="5" transform="rotate(${s * (30 + i * 14)} ${100 + s * (26 + i * 13)} ${48 + i * 8})"/>`).join('')).join('')}</g>`,
  flag: () => `<path d="M150 40v70" stroke="#17181F" stroke-width="5" stroke-linecap="round"/><g>${[0, 1, 2].map(r => [0, 1, 2, 3].map(c => `<rect x="${152 + c * 9}" y="${40 + r * 9}" width="9" height="9" fill="${(r + c) % 2 ? '#17181F' : '#fff'}"/>`).join('')).join('')}</g>`,
};

// Pip in a colour, with a face and a hat. soft: true gives the fuzzy, glowing edge.
export function pip({ color = '#E10614', face = 'pills', hat = 'radio', ink = '#fff', soft = true, size = 200, label = 'Pip, the Box Box Box mascot' } = {}) {
  const id = `pip${++n}`;
  return `<svg class="pip" viewBox="0 0 200 200" width="${size}" height="${size}" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="${id}g" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></radialGradient>
    <filter id="${id}f" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${soft ? 1.6 : 0}"/></filter>
  </defs>
  <ellipse cx="100" cy="186" rx="52" ry="7" fill="#000" opacity=".28"/>
  <g filter="url(#${id}f)"><path d="${tread(70, 10, 6.5)}" fill="${color}"/><path d="${tread(70, 10, 6.5)}" fill="url(#${id}g)"/></g>
  <path d="${tread(46, 10, 0)}" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="3"/>
  ${FACES[face](ink)}
  ${HATS[hat]()}
</svg>`;
}

export const PIP_FACES = Object.keys(FACES), PIP_HATS = Object.keys(HATS);
