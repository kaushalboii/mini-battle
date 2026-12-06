export type ArcadeGameId =
  | 'school-days'
  | 'racing'
  | 'ball-guys'
  | 'last-light'
  | 'clumsy-bird'
  | 'hoops'
  | 'neon-snake'
  | 'brick-blitz'
  | 'astro-blaster'
  | 'city-2048'
  | 'traffic-dash'
  | 'cyber-whack';

export type GameCategory = 'All' | '3D Worlds' | 'Action' | 'Arcade' | 'Sports' | 'Puzzle' | 'Multiplayer';

export interface GameCatalogEntry {
  id: ArcadeGameId;
  title: string;
  shortName: string;
  district: string;
  icon: string;
  category: Exclude<GameCategory, 'All'>;
  tags: string[];
  accent: string;
  gradient: string;
  description: string;
  multiplayer?: boolean;
  hot?: boolean;
}

export const GAME_CATALOG: GameCatalogEntry[] = [
  {
    id: 'school-days',
    title: 'School Days: Pen Games 3D',
    shortName: 'School Days',
    district: 'NW School Campus',
    icon: '🏫',
    category: '3D Worlds',
    tags: ['3D', 'Physics', '2P Local'],
    accent: '#fbbf24',
    gradient: 'linear-gradient(135deg, #92400e 0%, #d97706 100%)',
    description: 'Pen Fight, Notebook Dots & Boxes, and Pen Cap flick challenge on a 3D classroom desk.',
    hot: true,
  },
  {
    id: 'racing',
    title: 'Mini Battle Racing 3D',
    shortName: 'Racing 3D',
    district: 'SE Grand Prix Circuit',
    icon: '🏁',
    category: '3D Worlds',
    tags: ['3D', 'Drift', 'P2P Online'],
    accent: '#38bdf8',
    gradient: 'linear-gradient(135deg, #0c4a6e 0%, #0284c7 100%)',
    description: '5 circuits, 6-speed manual shifting, nitro boost, AI rivals, and live P2P multiplayer.',
    multiplayer: true,
    hot: true,
  },
  {
    id: 'ball-guys',
    title: 'Ball Guys',
    shortName: 'Ball Guys',
    district: 'SW Toy Dome Arena',
    icon: '🟢',
    category: 'Puzzle',
    tags: ['Physics', 'Merge', 'Abilities'],
    accent: '#4ade80',
    gradient: 'linear-gradient(135deg, #065f46 0%, #10b981 100%)',
    description: 'Soft-body jiggle physics merge puzzle with 11 tiers and tactical Q/W/E/R powers.',
  },
  {
    id: 'last-light',
    title: 'Harbor Beacon 3D',
    shortName: 'Harbor Beacon',
    district: 'West Harbor Lighthouse',
    icon: '🗼',
    category: '3D Worlds',
    tags: ['3D', 'Defense', 'Boss'],
    accent: '#fde047',
    gradient: 'linear-gradient(135deg, #1e1b4b 0%, #4338ca 100%)',
    description: 'Sweep the Harbor Beacon beam across stormy waves to repel sea raiders & the Harbor Kraken.',
    hot: true,
  },
  {
    id: 'clumsy-bird',
    title: 'Clumsy Bird',
    shortName: 'Clumsy Bird',
    district: 'East Pipe Park',
    icon: '🐦',
    category: 'Arcade',
    tags: ['Classic', 'Endless', 'P2P Ghost'],
    accent: '#84cc16',
    gradient: 'linear-gradient(135deg, #0369a1 0%, #16a34a 100%)',
    description: 'Flap through emerald pipes in Pipe Park with live P2P rival ghost birds.',
    multiplayer: true,
    hot: true,
  },
  {
    id: 'hoops',
    title: 'City Hoops 3D',
    shortName: 'City Hoops',
    district: 'West Schoolyard Court',
    icon: '🏀',
    category: 'Sports',
    tags: ['Sports', 'Physics', 'Streaks'],
    accent: '#fb923c',
    gradient: 'linear-gradient(135deg, #7c2d12 0%, #ea580c 100%)',
    description: 'Slingshot-aim basketball shootout with clean swishes, moving rims & 2x fireballs.',
    multiplayer: true,
  },
  {
    id: 'neon-snake',
    title: 'Neon Serpent Arena',
    shortName: 'Neon Snake',
    district: 'East Neon Plaza',
    icon: '🐍',
    category: 'Multiplayer',
    tags: ['Arena', 'Boost', 'Bots'],
    accent: '#22d3ee',
    gradient: 'linear-gradient(135deg, #0f172a 0%, #0891b2 100%)',
    description: 'Slither, sprint-boost, grab 2x energy orbs, and cut off rival neon serpents.',
    multiplayer: true,
  },
  {
    id: 'brick-blitz',
    title: 'Skyline Brick Blitz',
    shortName: 'Brick Blitz',
    district: 'West Harbor Arcade',
    icon: '🧱',
    category: 'Arcade',
    tags: ['Retro', 'Power-Ups', 'Levels'],
    accent: '#f472b6',
    gradient: 'linear-gradient(135deg, #4c1d95 0%, #db2777 100%)',
    description: 'Smash armored & TNT bricks while catching Multi-Ball, Fireball & Wide-Paddle drops.',
    multiplayer: true,
  },
  {
    id: 'astro-blaster',
    title: 'Astro Sky Blaster',
    shortName: 'Astro Blaster',
    district: 'NE Space Launchpad',
    icon: '🚀',
    category: 'Action',
    tags: ['Shooter', 'Bosses', 'Upgrades'],
    accent: '#a78bfa',
    gradient: 'linear-gradient(135deg, #1e1b4b 0%, #7c3aed 100%)',
    description: 'Pilot your starfighter above the city, blast alien squadrons, and collect spread lasers.',
    multiplayer: true,
    hot: true,
  },
  {
    id: 'city-2048',
    title: 'Tower 2048',
    shortName: 'Tower 2048',
    district: 'NW Puzzle Plaza',
    icon: '🧩',
    category: 'Puzzle',
    tags: ['Brain', 'Strategy', 'Undo'],
    accent: '#f59e0b',
    gradient: 'linear-gradient(135deg, #78350f 0%, #f59e0b 100%)',
    description: 'Slide and merge city skyline blocks to reach 2048+ with 4x4 & 5x5 grids and undo.',
  },
  {
    id: 'traffic-dash',
    title: 'City Traffic Dash',
    shortName: 'Traffic Dash',
    district: 'SW Harbor Crossing',
    icon: '🚦',
    category: 'Action',
    tags: ['Endless', 'Hopper', 'Coins'],
    accent: '#34d399',
    gradient: 'linear-gradient(135deg, #064e3b 0%, #059669 100%)',
    description: 'Dash across busy city avenues, dodge speeding trucks, and grab golden coins.',
    multiplayer: true,
  },
  {
    id: 'cyber-whack',
    title: 'Cyber Bot Smash',
    shortName: 'Bot Smash',
    district: 'SE Paddock Carnival',
    icon: '🔨',
    category: 'Arcade',
    tags: ['Reflex', 'Combo', 'Fever'],
    accent: '#fb7185',
    gradient: 'linear-gradient(135deg, #881337 0%, #e11d48 100%)',
    description: 'Fast-paced arcade reflex masher: smash golden bots, dodge bombs, trigger Fever Mode!',
  },
];

export const GAME_BY_ID: Record<ArcadeGameId, GameCatalogEntry> = Object.fromEntries(
  GAME_CATALOG.map((g) => [g.id, g]),
) as Record<ArcadeGameId, GameCatalogEntry>;
