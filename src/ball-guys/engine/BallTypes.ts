export interface BallTier {
  tier: number;
  name: string;
  radius: number;
  color: string;
  highlightColor: string;
  borderColor: string;
  score: number;
  label?: string;
}

export const BALL_TIERS: BallTier[] = [
  {
    tier: 1,
    name: "Cyan",
    radius: 18,
    color: "#38bdf8",
    highlightColor: "#e0f2fe",
    borderColor: "#0284c7",
    score: 10,
  },
  {
    tier: 2,
    name: "Pink",
    radius: 25,
    color: "#f43f5e",
    highlightColor: "#ffe4e6",
    borderColor: "#be123c",
    score: 25,
  },
  {
    tier: 3,
    name: "Purple",
    radius: 32,
    color: "#a855f7",
    highlightColor: "#f3e8ff",
    borderColor: "#7e22ce",
    score: 50,
  },
  {
    tier: 4,
    name: "Orange",
    radius: 40,
    color: "#fb923c",
    highlightColor: "#ffedd5",
    borderColor: "#c2410c",
    score: 100,
  },
  {
    tier: 5,
    name: "Amber",
    radius: 49,
    color: "#facc15",
    highlightColor: "#fef9c3",
    borderColor: "#a16207",
    score: 200,
  },
  {
    tier: 6,
    name: "Pearl",
    radius: 59,
    color: "#f8fafc",
    highlightColor: "#ffffff",
    borderColor: "#64748b",
    score: 400,
  },
  {
    tier: 7,
    name: "Indigo",
    radius: 70,
    color: "#6366f1",
    highlightColor: "#e0e7ff",
    borderColor: "#4338ca",
    score: 800,
    label: "VII",
  },
  {
    tier: 8,
    name: "Ruby",
    radius: 82,
    color: "#e11d48",
    highlightColor: "#ffe4e6",
    borderColor: "#9f1239",
    score: 1600,
    label: "VIII",
  },
  {
    tier: 9,
    name: "Cosmos",
    radius: 95,
    color: "#06b6d4",
    highlightColor: "#cffafe",
    borderColor: "#0e7490",
    score: 3200,
    label: "IX",
  },
  {
    tier: 10,
    name: "Emerald",
    radius: 109,
    color: "#10b981",
    highlightColor: "#d1fae5",
    borderColor: "#047857",
    score: 6400,
    label: "X",
  },
  {
    tier: 11,
    name: "Apex",
    radius: 124,
    color: "#d97706",
    highlightColor: "#fef3c7",
    borderColor: "#78350f",
    score: 12800,
    label: "APEX",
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
  // Jiggle soft-body properties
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
