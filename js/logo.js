// The Box Box Box logo. Each O is a tyre: soft, medium, then hard.
const B = 'M0 0H62Q92 0 92 26Q92 42 80 48.500Q96 55 96 74Q96 100 66 100H0ZM27 22V38H57Q65 38 65 30T57 22ZM27 59V77H60Q69 77 69 68T60 59Z';
const X = 'M0 0H34L56 31L78 0H112L73 50L112 100H78L56 69L34 100H0L39 50Z';
const SOFT = '#F01528', MEDIUM = '#F2B90F', HARD = '#FFFFFF', RUBBER = '#17181D';

// Drawn around 0,0 with a radius of 58, so the wheel can turn on its own centre.
const tyre = (band, { edge = '', nut = true, width = 11.5 } = {}) => {
  const arm = a => `<rect x="-32" y="${nut ? -8 : -10}" width="64" height="${nut ? 16 : 20}" transform="rotate(${a})" fill="#fff"/>`;
  return `<circle r="58" fill="${RUBBER}"${edge ? ` stroke="${edge}" stroke-width="2.5"` : ''}/><g class="wheel">`
    + `<path d="M14.160 -43.580A45.820 45.820 0 0 1 14.160 43.580M-14.160 43.580A45.820 45.820 0 0 1 -14.160 -43.580" fill="none" stroke="${band}" stroke-width="${width}"/>`
    + `<circle r="33" fill="#34363F"/>${arm(52)}${arm(-52)}<circle r="33" fill="none" stroke="#fff" stroke-width="5"/>`
    + `${nut ? `<circle r="7.500" fill="${band === HARD ? RUBBER : band}"/>` : ''}</g>`;
};

export const wordmark = (ink = '#fff', edge = '#8A8C99') => `<svg viewBox="0 -10 1082 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${[SOFT, MEDIUM, HARD].map((band, i) =>
  `<g transform="translate(${i * 376} 0)"><path d="${B}" fill="${ink}" fill-rule="evenodd"/><g transform="translate(163 50)">${tyre(band, { edge })}</g><path d="${X}" transform="translate(218 0)" fill="${ink}"/></g>`).join('')}</svg>`;

// The app icon: the soft tyre on its own. The small one drops the wheel nut so it stays clear in a browser tab.
export const appIcon = ({ small = false, round = 0 } = {}) => `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" rx="${round}" fill="#fff"/><g transform="translate(50 50) scale(${small ? .83 : .74})">${tyre(SOFT, small ? { nut: false, width: 13 } : {})}</g></svg>`;
