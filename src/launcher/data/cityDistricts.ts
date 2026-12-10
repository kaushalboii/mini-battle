import { GAME_BY_ID, type ArcadeGameId, type GameCategory } from '../../shared/arcade/GameRegistry';

export type DistrictCategoryKey =
  | '3d-worlds'
  | 'action'
  | 'arcade'
  | 'sports'
  | 'puzzle'
  | 'multiplayer';

export interface DistrictCategoryMeta {
  key: DistrictCategoryKey;
  label: Exclude<GameCategory, 'All'>;
  color: string;
}

export const DISTRICT_CATEGORIES: DistrictCategoryMeta[] = [
  { key: '3d-worlds', label: '3D Worlds', color: '#D98B70' },
  { key: 'arcade', label: 'Arcade', color: '#E7C96D' },
  { key: 'action', label: 'Action', color: '#8EAD83' },
  { key: 'puzzle', label: 'Puzzle', color: '#A9C8DA' },
  { key: 'sports', label: 'Sports', color: '#C97F67' },
  { key: 'multiplayer', label: 'Multiplayer', color: '#292929' },
];

export const CATEGORY_BY_LABEL: Record<Exclude<GameCategory, 'All'>, DistrictCategoryMeta> =
  Object.fromEntries(DISTRICT_CATEGORIES.map((c) => [c.label, c])) as Record<
    Exclude<GameCategory, 'All'>,
    DistrictCategoryMeta
  >;

export interface CityDistrictMeta {
  index: number;
  id: ArcadeGameId;
  name: string;
  title: string;
  sub: string;
  catKey: DistrictCategoryKey;
  catLabel: Exclude<GameCategory, 'All'>;
  catColor: string;
  zone: string;
  coord: string;
  desc: string;
  feats: string[];
  multiplayer?: boolean;
}

interface DistrictEditorialExtra {
  name: string;
  sub: string;
  zone: string;
  coord: string;
  feats: string[];
}

const EDITORIAL_EXTRAS: Record<ArcadeGameId, DistrictEditorialExtra> = {
  'school-days': {
    name: 'School Days',
    sub: 'Desk.005 · Pen Games 3D',
    zone: 'Zone NW',
    coord: '11.5° W · 11.0° N',
    feats: ['Pen Fight Physics', 'Notebook Games', 'Pen Cap Flick', '2P Local'],
  },
  racing: {
    name: 'Grand Prix',
    sub: 'SE Circuit · 6-Speed Drift',
    zone: 'Zone SE',
    coord: '12.0° E · 11.2° S',
    feats: ['5 Circuits', 'Manual Gearbox', 'Nitro Boost', 'P2P Mesh'],
  },
  'ball-guys': {
    name: 'Ball Guys',
    sub: 'SW Toy Dome · Soft-Body Arena',
    zone: 'Zone SW',
    coord: '11.5° W · 11.2° S',
    feats: ['11 Evolution Tiers', 'Jiggle Physics', 'Q/W/E/R Powers'],
  },
  'last-light': {
    name: 'Harbor Beacon',
    sub: 'West Harbor Island · Kraken Watch',
    zone: 'Zone W',
    coord: '55.0° W · 0.0° N',
    feats: ['Beacon Defense', '3 Watches', 'Kraken Boss', 'Cutaway View'],
  },
  'clumsy-bird': {
    name: 'Clumsy Bird',
    sub: 'East Pipe Park · Lakeside Run',
    zone: 'Zone E',
    coord: '31.5° E · 11.0° N',
    feats: ['Emerald Pipes', 'Endless Flight', 'P2P Rival Ghosts'],
  },
  hoops: {
    name: 'City Hoops',
    sub: 'West Schoolyard · Rooftop Court',
    zone: 'Zone W',
    coord: '31.5° W · 11.0° N',
    feats: ['Slingshot Arc', 'Moving Rims', '2x Fireballs'],
  },
  'neon-snake': {
    name: 'Neon Snake',
    sub: 'East Neon Plaza · Serpent Grid',
    zone: 'Zone E',
    coord: '31.5° E · 11.2° S',
    feats: ['Sprint Boost', '2x Energy Orbs', 'Live P2P Arena'],
  },
  'brick-blitz': {
    name: 'Brick Blitz',
    sub: 'West Harbor Arcade · Retro Strip',
    zone: 'Zone W',
    coord: '31.5° W · 11.2° S',
    feats: ['TNT Bricks', 'Multi-Ball', 'Wide Paddle'],
  },
  'astro-blaster': {
    name: 'Astro Blaster',
    sub: 'NE Space Launchpad · Starfighter',
    zone: 'Zone NE',
    coord: '31.5° E · 30.2° N',
    feats: ['Spread Lasers', 'Alien Squadrons', 'Boss Waves'],
  },
  'city-2048': {
    name: 'Tower 2048',
    sub: 'NW Puzzle Plaza · Skyline Blocks',
    zone: 'Zone NW',
    coord: '31.5° W · 30.2° N',
    feats: ['4×4 & 5×5 Grids', 'Undo Move', 'Skyline Merge'],
  },
  'traffic-dash': {
    name: 'Traffic Dash',
    sub: 'SW Harbor Crossing · Avenue Hopper',
    zone: 'Zone SW',
    coord: '31.5° W · 30.2° S',
    feats: ['Endless Crossing', 'Truck Dodging', 'Coin Combo'],
  },
  'cyber-whack': {
    name: 'Bot Smash',
    sub: 'SE Paddock Carnival · Reflex Tent',
    zone: 'Zone SE',
    coord: '31.5° E · 30.2° S',
    feats: ['Golden Bots', 'Bomb Dodge', 'Fever Mode'],
  },
};

const ORDER: ArcadeGameId[] = [
  'school-days',
  'racing',
  'ball-guys',
  'last-light',
  'clumsy-bird',
  'hoops',
  'neon-snake',
  'brick-blitz',
  'astro-blaster',
  'city-2048',
  'traffic-dash',
  'cyber-whack',
];

export const CITY_DISTRICTS: CityDistrictMeta[] = ORDER.map((id, idx) => {
  const game = GAME_BY_ID[id];
  const extra = EDITORIAL_EXTRAS[id];
  const catMeta = CATEGORY_BY_LABEL[game.category];
  return {
    index: idx,
    id,
    name: extra.name,
    title: game.title,
    sub: extra.sub,
    catKey: catMeta.key,
    catLabel: game.category,
    catColor: catMeta.color,
    zone: extra.zone,
    coord: extra.coord,
    desc: game.description,
    feats: extra.feats,
    multiplayer: game.multiplayer,
  };
});

export const DISTRICT_BY_ID: Record<ArcadeGameId, CityDistrictMeta> = Object.fromEntries(
  CITY_DISTRICTS.map((d) => [d.id, d]),
) as Record<ArcadeGameId, CityDistrictMeta>;
