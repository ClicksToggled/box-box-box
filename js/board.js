// The Box Box Box board: 36 spaces clockwise from the top-left corner.
// Sets are racing towns and places. Those marked `street` change with the weather.
export const GROUPS = {
  night:   { name: 'Night Streets',   color: '#46566B', build: 50,  street: true },
  city:    { name: 'City Streets',    color: '#1E84BF', build: 50,  street: true },
  park:    { name: 'Park Streets',    color: '#DD5A92', build: 100, street: true },
  desert:  { name: 'Desert Circuits', color: '#C2610C', build: 100 },
  america: { name: 'The Americas',    color: '#1F8A4C', build: 150 },
  classic: { name: 'The Classics',    color: '#C4122B', build: 150 },
  base:    { name: 'Team Towns',      color: '#E3B400', build: 200 },
  crown:   { name: 'The Crown',       color: '#1F3FA6', build: 200 },
};

const lot = (name, g, price) => {
  const k = (price - 70) / 350;
  const lerp = (a, b) => a + (b - a) * k;
  const base = Math.max(6, Math.round(price * 0.09));
  const mult = [1, lerp(5, 4.5), lerp(14, 12), lerp(36, 28), lerp(58, 34), lerp(80, 40)];
  const rent = mult.map((m, i) => (i ? Math.round((base * m) / 5) * 5 : base));
  return { type: 'lot', name, g, price, rent };
};
const tyres = (name, ring) => ({ type: 'tyres', name, ring, price: 200 });
const lab = (name, icon) => ({ type: 'lab', name, icon, price: 160 });
const radio = () => ({ type: 'radio', name: 'Team Radio' });

export const TILES = [
  { type: 'home', name: 'Start Line' },
  lot('Jeddah', 'night', 70),
  radio(),
  lot('Las Vegas', 'night', 80),
  { type: 'stewards', name: 'Stewards', amount: 150 },
  tyres('Soft Tyres', '#E10600'),
  lot('Baku', 'city', 110),
  lot('Miami', 'city', 110),
  lab('Wind Tunnel', 'wind'),
  lot('Singapore', 'city', 130),
  { type: 'gravel', name: 'Gravel Trap' },
  lot('Montreal', 'park', 150),
  lot('Melbourne', 'park', 150),
  lot('Madrid', 'park', 170),
  tyres('Medium Tyres', '#F2C200'),
  lot('Sakhir', 'desert', 190),
  lot('Lusail', 'desert', 190),
  lot('Abu Dhabi', 'desert', 210),
  { type: 'podium', name: 'Podium' },
  lot('Mexico City', 'america', 230),
  radio(),
  lot('Austin', 'america', 230),
  lot('São Paulo', 'america', 250),
  tyres('Hard Tyres', '#B9BEC4'),
  lot('Silverstone', 'classic', 270),
  lot('Suzuka', 'classic', 270),
  lab('Engine Lab', 'engine'),
  lot('Monza', 'classic', 290),
  { type: 'spin', name: 'Spin Out' },
  lot('Woking', 'base', 310),
  lot('Brackley', 'base', 310),
  radio(),
  lot('Maranello', 'base', 330),
  tyres('Wet Tyres', '#2F7DE1'),
  lot('Spa', 'crown', 370),
  lot('Monaco', 'crown', 420),
];

export const SIZE = TILES.length;
export const GRAVEL = 10;
export const TYRE_RENT = [0, 30, 60, 110, 200];
export const inGroup = {};
TILES.forEach((t, i) => { if (t.g) (inGroup[t.g] ||= []).push(i); });
export const DEPOTS = TILES.flatMap((t, i) => (t.type === 'tyres' ? [i] : []));
export const LABS = TILES.flatMap((t, i) => (t.type === 'lab' ? [i] : []));

export const WEATHER = [
  { name: 'Dry track',     note: 'Street circuits charge 50% more. Tyre depots charge half.' },
  { name: 'Clouds coming', note: 'All rents are normal.' },
  { name: 'Wet track',     note: 'Tyre depots charge double. Street circuits charge half.' },
  { name: 'Drying out',    note: 'All rents are normal.' },
];

// Team radio messages.
export const CARDS = [
  { text: 'Fastest lap of the day. The sponsors are happy. Collect 100.', cash: 100 },
  { text: 'You left your lucky gloves at the hotel. A courier costs 30.', cash: -30 },
  { text: 'A new sponsor wants its name on your rear wing. Collect 150.', cash: 150 },
  { text: 'You clipped the wall. A new front wing costs 80.', cash: -80 },
  { text: 'Quickest pit stop of the weekend. Collect 120.', cash: 120 },
  { text: 'Gearbox trouble. The mechanics need 120 for parts.', cash: -120 },
  { text: 'A collector buys your old race boots. Collect 60.', cash: 60 },
  { text: 'You buy pizza for the whole paddock. Pay 25 to every player.', each: -25 },
  { text: 'You won the paddock sweepstake. Every player gives you 30.', each: 30 },
  { text: 'Formation lap. Return to the start line.', to: 0 },
  { text: 'The crowd wants you on the podium. Go there now.', to: 18 },
  { text: 'You have been invited to race in Monaco. Go there now.', to: 35 },
  { text: 'Box this lap. Go to the next tyre depot.', next: 'tyres' },
  { text: 'You missed the braking point. Go back 3 spaces.', back: 3 },
  { text: 'Cold tyres, big slide. Straight into the gravel.', gravel: true },
  { text: 'The marshals owe you one. Keep this tow pass to leave the gravel for free.', tow: true },
  { text: 'Safety inspection. Pay 30 for each grandstand and 110 for each pit complex you own.', repair: [30, 110] },
];

// Helmets in the colours of the 2026 grid. The design is our own; only the colours follow the teams.
// Team, marker colour on the board, then helmet colours: main, dark, light shell, fine line, visor tint (two).
export const HELMETS = [
  ['McLaren', '#FF8000', '#FF8000', '#1A1B1E', '#F2F2F0', '#FF2B2B', '#FF9A3D', '#FFD2A0'],
  ['Ferrari', '#E30613', '#E30613', '#4A0208', '#FFFFFF', '#FFD400', '#C9101C', '#FF9A80'],
  ['Red Bull', '#2B4BB5', '#24419F', '#0A1430', '#E9EEF8', '#FF2D3A', '#FFC400', '#FF7A2E'],
  ['Mercedes', '#00C9B1', '#00BFA9', '#0B0D0F', '#D3D8DC', '#00F0D4', '#37D9C6', '#CFEFEA'],
  ['Aston Martin', '#00795F', '#00795F', '#00302A', '#E4ECE8', '#CEF000', '#A9CC12', '#ECFF9A'],
  ['Alpine', '#FF7EBB', '#FF7EBB', '#0A3F9E', '#F6F7FB', '#1F7BFF', '#2F86FF', '#FFB7DA'],
  ['Williams', '#1C6CFF', '#1C6CFF', '#071E4D', '#FFFFFF', '#FF3A44', '#4FB6FF', '#CBEBFF'],
  ['Racing Bulls', '#A9BEFF', '#F2F5FF', '#0C1C6E', '#2F52F0', '#FF2B3A', '#3D63FF', '#C4D0FF'],
  ['Haas', '#F1F1F1', '#EDEEF0', '#17181B', '#D6102C', '#FFFFFF', '#D4122F', '#FFB0B0'],
  ['Audi', '#8C8782', '#B3ADA6', '#0E0E10', '#2B2B2E', '#FF2A1A', '#F5301C', '#FFB49E'],
  ['Cadillac', '#17181C', '#2A2C31', '#08090A', '#F4F3EF', '#C9A45A', '#8E939B', '#F0F2F4'],
];
export const COLORS = HELMETS.map(h => h[1]);
export const MAX_PLAYERS = 6;

// How long things take on screen, in milliseconds. The host waits for these before a bot moves on.
export const PACE = { roll: 1450, result: 480, card: 3500, fly: 1800, start: 4200, walk: steps => 420 + Math.abs(steps) * 205 };
