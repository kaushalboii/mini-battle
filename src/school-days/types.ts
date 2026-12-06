export type MiniGameId = 'pen-fight' | 'pen-paper' | 'pen-cap';
export type PlayMode = 'single' | 'two-player' | 'classic';
export type PaperSubGame = 'dots-and-boxes' | 'tic-tac-toe';
export type CameraAngle = 'bench' | 'top' | 'side';

export interface PenSkinDef {
  id: string;
  name: string;
  subtitle: string;
  style: 'bic' | 'pencil' | 'gel' | 'fountain' | 'marker';
  bodyColor: number;
  accentColor: number;
  tipColor: number;
  cssColor: string;
  mass: number;
  power: number;
  grip: number;
  length: number;
  radius: number;
  unlockStars: number;
}

export interface CapSkinDef {
  id: string;
  name: string;
  color: number;
  trimColor: number;
  cssColor: string;
  mass: number;
  slideFactor: number;
  unlockStars: number;
}

export const PEN_SKINS: PenSkinDef[] = [
  {
    id: 'bic-blue',
    name: 'BIC Cristal Blue',
    subtitle: 'Classic hexagonal classroom legend',
    style: 'bic',
    bodyColor: 0xdbeafe,
    accentColor: 0x1d4ed8,
    tipColor: 0xd4a338,
    cssColor: '#2563eb',
    mass: 1.0,
    power: 1.0,
    grip: 1.0,
    length: 0.24,
    radius: 0.011,
    unlockStars: 0,
  },
  {
    id: 'bic-red',
    name: 'BIC Cristal Red',
    subtitle: 'Teacher-grade crimson striker',
    style: 'bic',
    bodyColor: 0xfee2e2,
    accentColor: 0xdc2626,
    tipColor: 0xd4a338,
    cssColor: '#dc2626',
    mass: 1.0,
    power: 1.04,
    grip: 0.98,
    length: 0.24,
    radius: 0.011,
    unlockStars: 0,
  },
  {
    id: 'hb-pencil',
    name: 'HB #2 Cedar Pencil',
    subtitle: 'High-grip wooden classic with eraser',
    style: 'pencil',
    bodyColor: 0xfacc15,
    accentColor: 0xf472b6,
    tipColor: 0x334155,
    cssColor: '#eab308',
    mass: 0.92,
    power: 0.96,
    grip: 1.15,
    length: 0.25,
    radius: 0.0115,
    unlockStars: 0,
  },
  {
    id: 'gel-cyan',
    name: 'Aero Gel 0.5mm',
    subtitle: 'Sleek rubber-grip precision striker',
    style: 'gel',
    bodyColor: 0x0ea5e9,
    accentColor: 0xe2e8f0,
    tipColor: 0x94a3b8,
    cssColor: '#0284c7',
    mass: 1.12,
    power: 1.08,
    grip: 1.08,
    length: 0.245,
    radius: 0.0125,
    unlockStars: 2,
  },
  {
    id: 'fountain-gold',
    name: 'Principal Gold Nib',
    subtitle: 'Weighted brass-core vintage powerhouse',
    style: 'fountain',
    bodyColor: 0x450a0a,
    accentColor: 0xf59e0b,
    tipColor: 0xfbbf24,
    cssColor: '#b45309',
    mass: 1.32,
    power: 1.15,
    grip: 0.92,
    length: 0.255,
    radius: 0.0135,
    unlockStars: 4,
  },
  {
    id: 'neon-marker',
    name: 'Chisel Heavy Marker',
    subtitle: 'Wide-barrel desk bulldozer',
    style: 'marker',
    bodyColor: 0x22c55e,
    accentColor: 0x1e293b,
    tipColor: 0x4ade80,
    cssColor: '#16a34a',
    mass: 1.45,
    power: 1.18,
    grip: 1.05,
    length: 0.23,
    radius: 0.0165,
    unlockStars: 6,
  },
];

export const CAP_SKINS: CapSkinDef[] = [
  {
    id: 'cap-blue',
    name: 'Classic Blue Cap',
    color: 0x2563eb,
    trimColor: 0x93c5fd,
    cssColor: '#2563eb',
    mass: 1.0,
    slideFactor: 1.0,
    unlockStars: 0,
  },
  {
    id: 'cap-red',
    name: 'Ruby Red Cap',
    color: 0xdc2626,
    trimColor: 0xfca5a5,
    cssColor: '#dc2626',
    mass: 1.0,
    slideFactor: 1.02,
    unlockStars: 0,
  },
  {
    id: 'cap-green',
    name: 'Emerald Cap',
    color: 0x16a34a,
    trimColor: 0x86efac,
    cssColor: '#16a34a',
    mass: 0.96,
    slideFactor: 1.04,
    unlockStars: 0,
  },
  {
    id: 'cap-orange',
    name: 'Neon Orange Cap',
    color: 0xf97316,
    trimColor: 0xfed7aa,
    cssColor: '#f97316',
    mass: 1.05,
    slideFactor: 0.98,
    unlockStars: 2,
  },
  {
    id: 'cap-gold',
    name: 'Golden Honor Cap',
    color: 0xeab308,
    trimColor: 0xfef08a,
    cssColor: '#eab308',
    mass: 1.15,
    slideFactor: 0.95,
    unlockStars: 4,
  },
];

export interface SchoolProgressData {
  stars: number;
  penFightWins: number;
  paperWins: number;
  capBestScore: number;
  classicTrophies: number;
}

export interface ClassicSeriesState {
  active: boolean;
  stageIndex: number; // 0: pen-fight, 1: pen-paper, 2: pen-cap
  p1Points: number;
  p2Points: number;
}
