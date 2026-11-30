export interface BallTier {
  tier: number;
  name: string;
  radius: number;
  color: string;
  highlightColor: string;
  borderColor: string;
  score: number;
  icon?: string;
}

export const BALL_TIERS: BallTier[] = [
  {
    tier: 1,
    name: "Tiny Cyan",
    radius: 18,
    color: "#38bdf8",
    highlightColor: "#bae6fd",
    borderColor: "#0284c7",
    score: 10,
  },
  {
    tier: 2,
    name: "Pinky",
    radius: 24,
    color: "#ec4899",
    highlightColor: "#fbcfe8",
    borderColor: "#be185d",
    score: 25,
  },
  {
    tier: 3,
    name: "Reddy",
    radius: 31,
    color: "#ef4444",
    highlightColor: "#fecaca",
    borderColor: "#b91c1c",
    score: 50,
  },
  {
    tier: 4,
    name: "Tangy Orange",
    radius: 39,
    color: "#f97316",
    highlightColor: "#fed7aa",
    borderColor: "#c2410c",
    score: 100,
  },
  {
    tier: 5,
    name: "Lemon Yellow",
    radius: 48,
    color: "#eab308",
    highlightColor: "#fef08a",
    borderColor: "#a16207",
    score: 200,
  },
  {
    tier: 6,
    name: "Big Snow",
    radius: 58,
    color: "#f8fafc",
    highlightColor: "#ffffff",
    borderColor: "#475569",
    score: 400,
  },
  {
    tier: 7,
    name: "Cosmic Purple",
    radius: 69,
    color: "#a855f7",
    highlightColor: "#f3e8ff",
    borderColor: "#7e22ce",
    score: 800,
    icon: "?",
  },
  {
    tier: 8,
    name: "Gold Nova",
    radius: 81,
    color: "#f59e0b",
    highlightColor: "#fef3c7",
    borderColor: "#b45309",
    score: 1600,
    icon: "★",
  },
  {
    tier: 9,
    name: "Saturn Planet",
    radius: 94,
    color: "#06b6d4",
    highlightColor: "#cffafe",
    borderColor: "#0e7490",
    score: 3200,
    icon: "🪐",
  },
  {
    tier: 10,
    name: "Dino Rex",
    radius: 108,
    color: "#10b981",
    highlightColor: "#d1fae5",
    borderColor: "#047857",
    score: 6400,
    icon: "🐾",
  },
  {
    tier: 11,
    name: "Mythic Dragon",
    radius: 122,
    color: "#dc2626",
    highlightColor: "#fecaca",
    borderColor: "#7f1d1d",
    score: 12800,
    icon: "🐉",
  },
];

export interface PhysicalBall {
  id: string;
  tier: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  mass: number;
  elasticity: number;
  rotation: number;
  vRot: number;
  jiggleAmp: number;
  jigglePhase: number;
  jiggleFreq: number;
  jiggleAngle: number;
  squashX: number;
  squashY: number;
  squashVx: number;
  squashVy: number;
  isMerging: boolean;
  spawnScale: number;
  eyeLookX: number;
  eyeLookY: number;
  eyeLagX: number;
  eyeLagY: number;
  blinkTimer: number;
  isBlinking: boolean;
  isHeavy?: boolean;
}

export interface ParticleEffect {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  id: string;
  text: string;
  x: number;
  y: number;
  color: string;
  alpha: number;
  scale: number;
  vy: number;
}
