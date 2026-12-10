import {
  Container3D,
  DirectionalLight,
  FlatMaterial,
  type Fog,
  Geometry3D,
  type Hemisphere,
  Material3D,
  Mesh3D,
  Model3D,
  Quaternion,
  type ShaderBit,
  Vector3,
  View3D,
} from '@pixi/3d';
import { OutlinePass } from '@pixi/3d/extras';
import { Application, Assets, Point } from 'pixi.js';
import { rendererPreference } from '../../racing/engine/getPreference';
import { model } from '../../racing/engine/manifest';
import { buildPenCapModel, buildPenModel } from '../../school-days/engine/PenModels';
import {
  createBoxGeo,
  createCylinderGeo,
  createDiscGeo,
  createRoofPrismGeo,
  createSphereGeo,
  setPolygonOffset,
} from '../../school-days/engine/ProceduralGeo';
import { CAP_SKINS, PEN_SKINS } from '../../school-days/types';
import { CityTextureSet, createCityTextures } from './CityTextures';

export type CityLandmarkId =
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

interface LandmarkDef {
  id: CityLandmarkId;
  x: number;
  z: number;
  maxY: number;
  hitRadius: number;
  ringMesh: Mesh3D;
}

export interface LandmarkScreenPos {
  id: CityLandmarkId;
  x: number;
  y: number;
  visible: boolean;
}

export interface CityVehicleTelemetry {
  id: string;
  kind: string;
  name: string;
  sub: string;
  plate: string;
  plateType: 'pvt' | 'com' | 'ev';
  fuel: string;
  cap: number;
  occ: number;
  route: string;
  road: string;
  status: string;
  statusCls: '' | 'wait' | 'stop';
  speedKmh: number;
  maxKmh: number;
  distanceMeters: number;
}

export type CityPickResult =
  | { type: 'landmark'; id: CityLandmarkId }
  | { type: 'vehicle'; id: string }
  | null;

interface LoopVehicle {
  id: string;
  mesh: Container3D;
  loop: Array<{ x: number; z: number }>;
  progress: number;
  speed: number;
  laneOffset: number;
  isRacer: boolean;
  worldX: number;
  worldZ: number;
  distanceMeters: number;
  kind: string;
  name: string;
  sub: string;
  plate: string;
  plateType: 'pvt' | 'com' | 'ev';
  fuel: string;
  cap: number;
  occ: number;
  route: string;
  maxKmh: number;
}

interface BouncingBall {
  root: Container3D;
  baseY: number;
  phase: number;
  amp: number;
}

// 4 Inner Quadrants (between crossroads X=0,Z=0 and Mid-Ring Avenues X=+-22.5, Z=+-21.5)
const SCHOOL_X = -11.5;
const SCHOOL_Z = -11.0;

const TRACK_X = 12.0;
const TRACK_Z = 11.2;
const TRACK_SCALE = 0.44;
const CELL_RAW = 9.99;

const BALLS_X = -11.5;
const BALLS_Z = 11.2;

// West Ocean Lighthouse Island beyond coastal harbor pier
const LIGHTHOUSE_X = -55.0;
const LIGHTHOUSE_Z = 0.0;

const ORIENT_DEG: Record<number, number> = { 0: 0, 10: 180, 16: 90, 22: 270 };

const _q = new Quaternion();
const _yAxis = new Vector3(0, 1, 0);

const MINI_CIRCUIT_CELLS: Array<[number, number, string, number]> = [
  [1, 0, 'track-finish', 0],
  [1, 1, 'track-corner', 22],
  [0, 1, 'track-bump', 16],
  [-1, 1, 'track-corner', 10],
  [-1, 0, 'track-straight', 10],
  [-1, -1, 'track-corner', 16],
  [0, -1, 'track-straight', 22],
  [1, -1, 'track-corner', 0],
];

const LOOP_CX = 0.5 * CELL_RAW;
const LOOP_CZ = 0.5 * CELL_RAW;

function buildExactCircuitPoints(): Array<{ x: number; z: number }> {
  const pts: Array<{ x: number; z: number }> = [];
  const C = CELL_RAW;
  const R = CELL_RAW * 0.5;

  const pushLine = (x0: number, z0: number, x1: number, z1: number, steps = 6) => {
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      pts.push({ x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t });
    }
  };
  const pushArc = (cx: number, cz: number, a0: number, a1: number, steps = 10) => {
    for (let i = 0; i < steps; i++) {
      const a = a0 + ((a1 - a0) * i) / steps;
      pts.push({ x: cx + Math.cos(a) * R, z: cz + Math.sin(a) * R });
    }
  };

  pushLine(1.5 * C, 0.0 * C, 1.5 * C, 1.0 * C);
  pushArc(1.0 * C, 1.0 * C, 0, Math.PI * 0.5);
  pushLine(1.0 * C, 1.5 * C, 0.0 * C, 1.5 * C);
  pushArc(0.0 * C, 1.0 * C, Math.PI * 0.5, Math.PI);
  pushLine(-0.5 * C, 1.0 * C, -0.5 * C, 0.0 * C);
  pushArc(0.0 * C, 0.0 * C, Math.PI, Math.PI * 1.5);
  pushLine(0.0 * C, -0.5 * C, 1.0 * C, -0.5 * C);
  pushArc(1.0 * C, 0.0 * C, Math.PI * 1.5, Math.PI * 2);
  return pts;
}

function buildRectLoopPoints(halfX: number, halfZ: number, radius = 2.0): Array<{ x: number; z: number }> {
  const pts: Array<{ x: number; z: number }> = [];
  const pushLine = (x0: number, z0: number, x1: number, z1: number, steps = 14) => {
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      pts.push({ x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t });
    }
  };
  const pushArc = (cx: number, cz: number, a0: number, a1: number, steps = 5) => {
    for (let i = 0; i < steps; i++) {
      const a = a0 + ((a1 - a0) * i) / steps;
      pts.push({ x: cx + Math.cos(a) * radius, z: cz + Math.sin(a) * radius });
    }
  };

  pushLine(halfX, -halfZ + radius, halfX, halfZ - radius);
  pushArc(halfX - radius, halfZ - radius, 0, Math.PI * 0.5);
  pushLine(halfX - radius, halfZ, -halfX + radius, halfZ);
  pushArc(-halfX + radius, halfZ - radius, Math.PI * 0.5, Math.PI);
  pushLine(-halfX, halfZ - radius, -halfX, -halfZ + radius);
  pushArc(-halfX + radius, -halfZ + radius, Math.PI, Math.PI * 1.5);
  pushLine(-halfX + radius, -halfZ, halfX - radius, -halfZ);
  pushArc(halfX - radius, -halfZ + radius, Math.PI * 1.5, Math.PI * 2);
  return pts;
}

const EXACT_CIRCUIT_POINTS = buildExactCircuitPoints();
const MID_RING_POINTS = buildRectLoopPoints(22.5, 21.5, 2.0);
const OUTER_RING_POINTS = buildRectLoopPoints(41.0, 39.0, 2.5);

function sampleLoop(
  pts: Array<{ x: number; z: number }>,
  t: number,
  laneOffset: number,
): { x: number; z: number; yaw: number } {
  const n = pts.length;
  const wrapped = ((t % 1) + 1) % 1;
  const fIdx = wrapped * n;
  const i0 = Math.floor(fIdx) % n;
  const i1 = (i0 + 1) % n;
  const frac = fIdx - Math.floor(fIdx);

  const p0 = pts[i0];
  const p1 = pts[i1];
  const dx = p1.x - p0.x;
  const dz = p1.z - p0.z;
  const len = Math.hypot(dx, dz) || 1;
  const nx = -dz / len;
  const nz = dx / len;

  return {
    x: p0.x + dx * frac + nx * laneOffset,
    z: p0.z + dz * frac + nz * laneOffset,
    yaw: Math.atan2(dx, dz),
  };
}

function lerpHex(dayHex: number, nightHex: number, t: number): number {
  const dr = (dayHex >> 16) & 0xff;
  const dg = (dayHex >> 8) & 0xff;
  const db = dayHex & 0xff;
  const nr = (nightHex >> 16) & 0xff;
  const ng = (nightHex >> 8) & 0xff;
  const nb = nightHex & 0xff;
  const r = Math.round(dr + (nr - dr) * t);
  const g = Math.round(dg + (ng - dg) * t);
  const b = Math.round(db + (nb - db) * t);
  return (r << 16) | (g << 8) | b;
}

function describeRoadAt(x: number, z: number, isRacer: boolean): string {
  if (isRacer) return 'SE Grand Prix Circuit';
  const ax = Math.abs(x);
  const az = Math.abs(z);
  if (ax > 37 || az > 35) return 'Outer Coastal Boulevard';
  if (ax > 19 || az > 18) return 'Mid-Ring Avenue';
  return 'Central Crossroads';
}

/**
 * Screen-space diagonal fountain-pen ink hatching in shaded areas (WebGPU + WebGL).
 */
const inkHatchBit: ShaderBit = {
  name: 'inkHatch',
  gpu: {
    fragment: {
      end: `
  let _hLum = dot(finalColor, vec3<f32>(0.299, 0.587, 0.114));
  let _hBase = dot(albedo, vec3<f32>(0.299, 0.587, 0.114)) + 0.004;
  let _hShade = _hLum / _hBase;
  let _hDiag1 = abs(fract((input.position.x - input.position.y) / 6.5) - 0.5);
  let _hLine1 = 1.0 - smoothstep(0.07, 0.16, _hDiag1);
  let _hAmt1 = 1.0 - smoothstep(0.55, 0.86, _hShade);
  let _hDiag2 = abs(fract((input.position.x + input.position.y) / 6.5) - 0.5);
  let _hLine2 = 1.0 - smoothstep(0.07, 0.16, _hDiag2);
  let _hAmt2 = 1.0 - smoothstep(0.24, 0.46, _hShade);
  finalColor *= 1.0 - (_hLine1 * _hAmt1 * 0.22 + _hLine2 * _hAmt2 * 0.14);
`,
    },
  },
  gl: {
    fragment: {
      end: `
  float _hLum = dot(finalColor, vec3(0.299, 0.587, 0.114));
  float _hBase = dot(albedo, vec3(0.299, 0.587, 0.114)) + 0.004;
  float _hShade = _hLum / _hBase;
  float _hDiag1 = abs(fract((gl_FragCoord.x - gl_FragCoord.y) / 6.5) - 0.5);
  float _hLine1 = 1.0 - smoothstep(0.07, 0.16, _hDiag1);
  float _hAmt1 = 1.0 - smoothstep(0.55, 0.86, _hShade);
  float _hDiag2 = abs(fract((gl_FragCoord.x + gl_FragCoord.y) / 6.5) - 0.5);
  float _hLine2 = 1.0 - smoothstep(0.07, 0.16, _hDiag2);
  float _hAmt2 = 1.0 - smoothstep(0.24, 0.46, _hShade);
  finalColor *= 1.0 - (_hLine1 * _hAmt1 * 0.22 + _hLine2 * _hAmt2 * 0.14);
`,
    },
  },
};

/**
 * Batches hand-drawn ink edge lines with slight corner overshoot and micro pen wobble.
 */
class SketchInkBuilder {
  private coords: number[] = [];
  private seed = 4118;

  private rnd(): number {
    this.seed = (this.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private wobble(amp = 0.012): number {
    return (this.rnd() * 2 - 1) * amp;
  }

  addSegment(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, over = 0.065): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dy, dz) || 1;
    const k = Math.min(1, len / 2.2) * over;
    const e1 = this.rnd() * k;
    const e2 = this.rnd() * k;
    const ux = dx / len;
    const uy = dy / len;
    const uz = dz / len;
    this.coords.push(
      x1 - ux * e1 + this.wobble(),
      y1 - uy * e1 + this.wobble(0.008),
      z1 - uz * e1 + this.wobble(),
      x2 + ux * e2 + this.wobble(),
      y2 + uy * e2 + this.wobble(0.008),
      z2 + uz * e2 + this.wobble(),
    );
  }

  addBox(cx: number, cy: number, cz: number, w: number, h: number, d: number, over = 0.07): void {
    const hw = w * 0.5;
    const hh = h * 0.5;
    const hd = d * 0.5;
    const x0 = cx - hw;
    const x1 = cx + hw;
    const y0 = cy - hh;
    const y1 = cy + hh;
    const z0 = cz - hd;
    const z1 = cz + hd;
    // Bottom & top rectangles
    this.addSegment(x0, y0, z0, x1, y0, z0, over);
    this.addSegment(x1, y0, z0, x1, y0, z1, over);
    this.addSegment(x1, y0, z1, x0, y0, z1, over);
    this.addSegment(x0, y0, z1, x0, y0, z0, over);
    this.addSegment(x0, y1, z0, x1, y1, z0, over);
    this.addSegment(x1, y1, z0, x1, y1, z1, over);
    this.addSegment(x1, y1, z1, x0, y1, z1, over);
    this.addSegment(x0, y1, z1, x0, y1, z0, over);
    // 4 verticals
    this.addSegment(x0, y0, z0, x0, y1, z0, over);
    this.addSegment(x1, y0, z0, x1, y1, z0, over);
    this.addSegment(x1, y0, z1, x1, y1, z1, over);
    this.addSegment(x0, y0, z1, x0, y1, z1, over);
  }

  addRoofPrism(cx: number, baseY: number, cz: number, w: number, h: number, d: number): void {
    const hw = w * 0.5;
    const hd = d * 0.5;
    const x0 = cx - hw;
    const x1 = cx + hw;
    const z0 = cz - hd;
    const z1 = cz + hd;
    const topY = baseY + h;
    this.addSegment(x0, baseY, z0, x1, baseY, z0, 0.06);
    this.addSegment(x1, baseY, z0, x1, baseY, z1, 0.06);
    this.addSegment(x1, baseY, z1, x0, baseY, z1, 0.06);
    this.addSegment(x0, baseY, z1, x0, baseY, z0, 0.06);
    this.addSegment(cx, topY, z0, cx, topY, z1, 0.08);
    this.addSegment(x0, baseY, z0, cx, topY, z0, 0.06);
    this.addSegment(x1, baseY, z0, cx, topY, z0, 0.06);
    this.addSegment(x0, baseY, z1, cx, topY, z1, 0.06);
    this.addSegment(x1, baseY, z1, cx, topY, z1, 0.06);
  }

  addRing(cx: number, y: number, cz: number, r: number, segs = 16): void {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      this.addSegment(
        cx + Math.cos(a0) * r,
        y,
        cz + Math.sin(a0) * r,
        cx + Math.cos(a1) * r,
        y,
        cz + Math.sin(a1) * r,
        0.025,
      );
    }
  }

  build(mat: FlatMaterial): Mesh3D | null {
    if (!this.coords.length) return null;
    const geo = new Geometry3D({
      positions: new Float32Array(this.coords),
      topology: 'line-list',
    });
    return new Mesh3D({ geometry: geo, material: mat, castShadow: false, receiveShadow: false });
  }
}

export class CityHub3D {
  app: Application;
  view3d: View3D;
  canvas: HTMLCanvasElement;
  private tex: CityTextureSet;
  private sun: DirectionalLight;
  private fill: DirectionalLight;
  private envHemi: Hemisphere;
  private fogCfg: Fog;
  private oceanMat!: Material3D;
  private bulbMat!: Material3D;
  private cloudMat!: Material3D;
  private sketch = new SketchInkBuilder();
  private sketchLineMat = new FlatMaterial({ baseColor: 0x292929, alphaMode: 'blend', alpha: 0.72 });

  private landmarks: LandmarkDef[] = [];
  private hoveredId: CityLandmarkId | null = null;
  private selectedId: CityLandmarkId | null = null;
  private highlightedIds: Set<CityLandmarkId> | null = null;
  private focusZoomId: CityLandmarkId | null = null;
  private tourAutoRotate = false;

  private nightTarget = 0;
  private nightMix = 0;

  private schoolRoot = new Container3D();
  private trackRoot = new Container3D();
  private trafficRoot = new Container3D();
  private lighthouseRoot = new Container3D();

  private pencilEmblem!: Container3D;
  private flagMesh!: Mesh3D;
  private clawGroup!: Container3D;
  private lighthouseBeam!: Mesh3D;
  private seaMonsterPivot: Container3D | null = null;
  private clumsyBird3D!: Container3D;
  private clumsyBirdWing!: Mesh3D;
  private hoopsBall!: Mesh3D;
  private snakePivot!: Container3D;
  private brickPaddle!: Mesh3D;
  private brickBall!: Mesh3D;
  private astroRocket!: Container3D;
  private cube2048Top!: Mesh3D;
  private dashCar!: Mesh3D;
  private whackMallet!: Container3D;

  private streetVehicles: LoopVehicle[] = [];
  private trackRacers: LoopVehicle[] = [];
  private selectedVehicleId: string | null = null;
  private followVehicleId: string | null = null;
  private vehicleRingMesh!: Mesh3D;
  private bouncingBalls: BouncingBall[] = [];
  private clouds: Array<{ mesh: Container3D; speed: number }> = [];

  private orbitYaw = -0.52;
  private orbitPitch = 0.58;
  private orbitDist = 60.0;
  private targetYaw = -0.52;
  private targetPitch = 0.58;
  private targetDist = 60.0;
  private lookTarget = new Vector3(-3.0, 1.5, 0.0);
  private targetLook = new Vector3(-3.0, 1.5, 0.0);
  private camPos = new Vector3();
  private camFov = 45;
  private elapsed = 0;
  private disposed = false;
  private screenOut = new Point();

  private constructor(
    app: Application,
    view3d: View3D,
    canvas: HTMLCanvasElement,
    tex: CityTextureSet,
    sun: DirectionalLight,
    fill: DirectionalLight,
    envHemi: Hemisphere,
    fogCfg: Fog,
  ) {
    this.app = app;
    this.view3d = view3d;
    this.canvas = canvas;
    this.tex = tex;
    this.sun = sun;
    this.fill = fill;
    this.envHemi = envHemi;
    this.fogCfg = fogCfg;
  }

  static async create(canvas: HTMLCanvasElement): Promise<CityHub3D> {
    const app = new Application();
    await app.init({
      canvas,
      resizeTo: window,
      preference: rendererPreference,
      backgroundColor: 0xf4f0e8,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });

    const envHemi: Hemisphere = {
      skyColor: 0xfff8ec,
      groundColor: 0xe6d9c4,
      intensity: 1.25,
    };
    const fogCfg: Fog = { type: 'linear', color: 0xf4f0e8, near: 98, far: 220 };

    const outlinePass = new OutlinePass({ width: 0.052, color: 0x292929 });

    const view3d = new View3D({
      autoResize: true,
      shadowQuality: 'medium',
      toneMapping: 'aces',
      exposure: 1.06,
      environment: envHemi,
      background: 0xf4f0e8,
      fog: fogCfg,
      passes: [outlinePass],
    });
    app.stage.addChild(view3d);

    const sun = new DirectionalLight({
      color: 0xfff2dd,
      intensity: 2.45,
      castShadow: true,
      shadow: {
        bias: 0.0007,
        normalBias: 0.04,
        maxDistance: 85,
        cascades: 2,
        lambda: 0.6,
      },
    });
    sun.position.set(34, 42, -26);
    sun.lookAt({ x: 0, y: 0, z: 0 });
    view3d.root.addChild(sun);

    const fill = new DirectionalLight({
      color: 0xe2ecfa,
      intensity: 0.88,
      castShadow: false,
    });
    fill.position.set(-32, 24, 28);
    fill.lookAt({ x: 0, y: 0, z: 0 });
    view3d.root.addChild(fill);

    const tex = createCityTextures();
    const city = new CityHub3D(app, view3d, canvas, tex, sun, fill, envHemi, fogCfg);
    city.buildMetropolis();
    city.updateCamera(1);

    app.ticker.add(() => {
      const dt = Math.min(app.ticker.deltaMS / 1000, 1 / 30);
      city.update(dt);
    });

    void city.loadRealGameDistricts();

    return city;
  }

  private buildMetropolis(): void {
    const root = this.view3d.root;

    // 1. Vast Ocean, Sandy Coastline & Island Base (88 x 84 metropolis!)
    this.oceanMat = new Material3D({ baseColor: 0xa9c8da, metallic: 0.08, roughness: 0.34 });
    const ocean = new Mesh3D({
      geometry: createBoxGeo(320, 0.4, 320),
      material: this.oceanMat,
      receiveShadow: true,
    });
    ocean.position.set(-8, -0.65, 0);
    root.addChild(ocean);

    const sandMat = new Material3D({ baseColorTexture: this.tex.sandBeach, roughness: 0.92, metallic: 0.0, extraBits: [inkHatchBit] });
    const beach = new Mesh3D({ geometry: createBoxGeo(93, 0.4, 89), material: sandMat, receiveShadow: true });
    beach.position.set(0, -0.34, 0);
    root.addChild(beach);
    this.sketch.addBox(0, -0.34, 0, 93, 0.4, 89, 0.14);

    const seawallMat = new Material3D({ baseColorTexture: this.tex.plazaStone, roughness: 0.86, metallic: 0.0, extraBits: [inkHatchBit] });
    const seawall = new Mesh3D({ geometry: createBoxGeo(88.5, 0.55, 84.5), material: seawallMat, receiveShadow: true });
    seawall.position.set(0, -0.25, 0);
    root.addChild(seawall);
    this.sketch.addBox(0, -0.25, 0, 88.5, 0.55, 84.5, 0.14);

    const grassMat = new Material3D({ baseColorTexture: this.tex.grassTurf, roughness: 0.92, metallic: 0.0, extraBits: [inkHatchBit] });
    const grass = new Mesh3D({ geometry: createBoxGeo(86.5, 0.12, 82.5), material: grassMat, receiveShadow: true });
    grass.position.set(0, -0.02, 0);
    root.addChild(grass);

    // 2. Full Multi-Block City Road Grid (Crossroads + Mid-Ring +-22.5/21.5 + Outer Ring +-41/39)
    const asphaltMat = new Material3D({ baseColorTexture: this.tex.roadAsphalt, roughness: 0.78, metallic: 0.05, extraBits: [inkHatchBit] });

    const addRoad = (x: number, z: number, w: number, d: number) => {
      const sw = new Mesh3D({ geometry: createBoxGeo(w + 1.3, 0.04, d + 1.3), material: seawallMat, receiveShadow: true });
      sw.position.set(x, 0.04, z);
      root.addChild(sw);

      const rd = new Mesh3D({ geometry: createBoxGeo(w, 0.055, d), material: asphaltMat, receiveShadow: true });
      rd.position.set(x, 0.05, z);
      root.addChild(rd);
      this.sketch.addBox(x, 0.06, z, w, 0.04, d, 0.09);
    };

    // Main Central Cross-Boulevards
    addRoad(0, 0, 2.8, 80.5);
    addRoad(0, 0, 84.5, 2.8);

    // Mid-Ring Avenues
    addRoad(0, -21.5, 47.6, 2.6);
    addRoad(0, 21.5, 47.6, 2.6);
    addRoad(-22.5, 0, 2.6, 45.6);
    addRoad(22.5, 0, 2.6, 45.6);

    // Outer Coastal Boulevards
    addRoad(0, -39.0, 84.5, 2.6);
    addRoad(0, 39.0, 84.5, 2.6);
    addRoad(-41.0, 0, 2.6, 80.5);
    addRoad(41.0, 0, 2.6, 80.5);

    // Road Dashed Centerlines & 4-Way Crosswalks
    const stripeMat = new FlatMaterial({ baseColor: [0.98, 0.85, 0.3, 0.9] });
    setPolygonOffset(stripeMat, -2);
    for (let z = -37; z <= 37; z += 2.6) {
      if (Math.abs(z) < 3.8 || Math.abs(Math.abs(z) - 21.5) < 2.2) continue;
      for (const rx of [-22.5, 0, 22.5]) {
        const s = new Mesh3D({ geometry: createBoxGeo(0.14, 0.01, 1.1), material: stripeMat });
        s.position.set(rx, 0.082, z);
        root.addChild(s);
      }
    }
    for (let x = -39; x <= 39; x += 2.6) {
      if (Math.abs(x) < 3.8 || Math.abs(Math.abs(x) - 22.5) < 2.2) continue;
      for (const rz of [-21.5, 0, 21.5]) {
        const s = new Mesh3D({ geometry: createBoxGeo(1.1, 0.01, 0.14), material: stripeMat });
        s.position.set(x, 0.082, rz);
        root.addChild(s);
      }
    }

    const whiteMat = new FlatMaterial({ baseColor: [0.96, 0.96, 0.96, 0.9] });
    setPolygonOffset(whiteMat, -2);
    for (let i = -3; i <= 3; i++) {
      const cwN = new Mesh3D({ geometry: createBoxGeo(0.24, 0.01, 0.9), material: whiteMat });
      cwN.position.set(i * 0.36, 0.082, -2.3);
      const cwS = new Mesh3D({ geometry: createBoxGeo(0.24, 0.01, 0.9), material: whiteMat });
      cwS.position.set(i * 0.36, 0.082, 2.3);
      const cwE = new Mesh3D({ geometry: createBoxGeo(0.9, 0.01, 0.24), material: whiteMat });
      cwE.position.set(2.3, 0.082, i * 0.36);
      const cwW = new Mesh3D({ geometry: createBoxGeo(0.9, 0.01, 0.24), material: whiteMat });
      cwW.position.set(-2.3, 0.082, i * 0.36);
      root.addChild(cwN);
      root.addChild(cwS);
      root.addChild(cwE);
      root.addChild(cwW);
    }

    // Central Roundabout Plaza, Clock Tower & Traffic Lights
    const plaza = new Mesh3D({ geometry: createCylinderGeo(3.6, 3.7, 0.14, 28, 'y', true), material: seawallMat, receiveShadow: true });
    plaza.position.set(0, 0.08, 0);
    root.addChild(plaza);
    this.sketch.addRing(0, 0.16, 0, 3.62, 24);
    this.buildClockTower(0, 0);
    this.buildTrafficSignals();

    // 3. The 4 Playable Landmarks
    // NW: School Campus
    this.buildSchoolCourtyard(SCHOOL_X, SCHOOL_Z);
    root.addChild(this.schoolRoot);

    // SE: Grand Prix Circuit + Supported Entrance Gate
    this.trackRoot.position.set(TRACK_X - LOOP_CX * TRACK_SCALE, 0.06, TRACK_Z - LOOP_CZ * TRACK_SCALE);
    this.trackRoot.scale.set(TRACK_SCALE, TRACK_SCALE, TRACK_SCALE);
    root.addChild(this.trackRoot);
    this.buildTrackEntranceGate();
    const trackRing = this.createSelectionRing(TRACK_X, TRACK_Z, 8.8, [0.22, 0.74, 0.98, 0.8]);
    this.landmarks.push({ id: 'racing', x: TRACK_X, z: TRACK_Z, maxY: 4.5, hitRadius: 8.8, ringMesh: trackRing });

    // SW: Ball Guys Arcade Plaza
    this.buildBallGuysArena(BALLS_X, BALLS_Z);

    // West Ocean: Harbor Marina + Last Light Lighthouse Island
    this.buildLastLightIsland(LIGHTHOUSE_X, LIGHTHOUSE_Z);
    root.addChild(this.lighthouseRoot);

    // 4. Real City Skyscrapers, Residential Blocks, Pipe Park, Hoops Court & Arcade Plazas
    this.buildFinancialSkyline(11.5, -11.0); // NE inner block = tall glass skyscraper core
    this.buildCityOuterBlocks(); // 6 surrounding residential/skyline blocks
    this.buildCentralParkLake(31.5, -11.0); // East-central outer block = Clumsy Bird Pipe Park!
    this.buildSchoolBasketballCourt(-31.5, -11.0); // West-north block = City Hoops 3D Court!
    this.buildNeonSnakeArena(31.5, 11.2); // East-south block = Neon Serpent Arena!
    this.buildBrickBlitzArcade(-31.5, 11.2); // West-south block = Skyline Brick Blitz Arcade!
    this.buildAstroLaunchpad(31.5, -30.2); // NE corner = Astro Sky Blaster Launchpad!
    this.buildTower2048Plaza(-31.5, -30.2); // NW corner = Tower 2048 Puzzle Plaza!
    this.buildTrafficDashCrossing(-31.5, 30.2); // SW corner = City Traffic Dash!
    this.buildCyberWhackCarnival(31.5, 30.2); // SE corner = Cyber Bot Smash Carnival!

    this.buildStreetLamps();
    this.buildCityTrees();
    this.buildClouds();
    const sketchMesh = this.sketch.build(this.sketchLineMat);
    if (sketchMesh) root.addChild(sketchMesh);
    this.vehicleRingMesh = this.createSelectionRing(0, -100, 1.35, [0.85, 0.54, 0.44, 0.92]);
    this.vehicleRingMesh.visible = false;
    root.addChild(this.trafficRoot);
  }

  private async loadRealGameDistricts(): Promise<void> {
    try {
      const classroomGltf = await Assets.load('./models/school_classroom.glb');
      if (this.disposed) return;

      const classroom = new Model3D({ source: classroomGltf, castShadow: true, receiveShadow: true });
      const hideNames = [
        'Plane',
        'Lamp', 'Lamp.001', 'Lamp.002', 'Lamp.003',
        'Top.001', 'Top.002', 'Top.003', 'Top.004',
        'book-1.005', 'book-2.005', 'notebook.005', 'Pencil.005',
      ];
      for (const name of hideNames) {
        const node = classroom.getChildByLabel(name, true) as { visible?: boolean } | null | undefined;
        if (node) node.visible = false;
      }

      const scale = 0.56;
      classroom.scale.set(scale, scale, scale);
      classroom.position.set(SCHOOL_X - 4.08 * scale, 0.12, SCHOOL_Z + 4.11 * scale);
      this.schoolRoot.addChild(classroom);

      const deskWorldX = SCHOOL_X + (3.07 - 4.08) * scale;
      const deskWorldY = 0.12 + 1.19 * scale;
      const deskWorldZ = SCHOOL_Z + (-3.78 + 4.11) * scale;

      const pen1 = buildPenModel(PEN_SKINS[0]);
      pen1.scale.set(1.85, 1.85, 1.85);
      pen1.position.set(deskWorldX - 0.18, deskWorldY + 0.025, deskWorldZ + 0.05);
      pen1.rotation.set(0, 0.55, 0);
      this.schoolRoot.addChild(pen1);

      const pen2 = buildPenModel(PEN_SKINS[2]);
      pen2.scale.set(1.85, 1.85, 1.85);
      pen2.position.set(deskWorldX + 0.18, deskWorldY + 0.025, deskWorldZ - 0.05);
      pen2.rotation.set(0, -0.75, 0);
      this.schoolRoot.addChild(pen2);

      const cap = buildPenCapModel(CAP_SKINS[1]);
      cap.scale.set(1.85, 1.85, 1.85);
      cap.position.set(deskWorldX + 0.02, deskWorldY + 0.03, deskWorldZ + 0.15);
      this.schoolRoot.addChild(cap);
    } catch {
      // ignore
    }

    try {
      const [tentSrc, eelSrc] = await Promise.all([
        Assets.load('./models/last-light/kraken_tentacle.glb').catch(() => null),
        Assets.load('./models/last-light/shadow_eel.glb').catch(() => null),
      ]);
      if (!this.disposed && (tentSrc || eelSrc)) {
        const pivot = new Container3D();
        pivot.position.set(LIGHTHOUSE_X, 0, LIGHTHOUSE_Z);
        if (tentSrc) {
          const tent = new Model3D({ source: tentSrc as any, castShadow: true });
          tent.scale.set(0.32, 0.32, 0.32);
          tent.position.set(4.8, -0.4, -3.4);
          pivot.addChild(tent);
        }
        if (eelSrc) {
          const eel = new Model3D({ source: eelSrc as any, castShadow: true });
          eel.scale.set(0.75, 0.75, 0.75);
          eel.position.set(-4.8, -0.1, 2.8);
          pivot.addChild(eel);
        }
        this.lighthouseRoot.addChild(pivot);
        this.seaMonsterPivot = pivot;
      }
    } catch {
      // ignore
    }

    const keys = [
      'track-finish',
      'track-straight',
      'track-corner',
      'track-bump',
      'decoration-tents',
      'vehicle-truck-yellow',
      'vehicle-truck-red',
      'vehicle-truck-green',
      'vehicle-truck-purple',
    ] as const;

    try {
      const loaded = await Promise.all(keys.map((k) => Assets.load(model(`racing.${k}`)).catch(() => null)));
      if (this.disposed) return;

      const sources: Record<string, unknown> = {};
      keys.forEach((k, i) => {
        if (loaded[i]) sources[k] = loaded[i];
      });

      for (const [gx, gz, key, orient] of MINI_CIRCUIT_CELLS) {
        const px = (gx + 0.5) * CELL_RAW;
        const pz = (gz + 0.5) * CELL_RAW;
        const yaw = ((ORIENT_DEG[orient] ?? 0) * Math.PI) / 180;

        if (key === 'track-bump') {
          if (sources['track-straight']) {
            this.placeKenneyPiece(sources['track-straight'], this.trackRoot, px, 0.5, pz, yaw);
          }
          if (sources['track-bump']) {
            const bump = this.placeKenneyPiece(sources['track-bump'], this.trackRoot, px, 0.5, pz, yaw);
            bump.scale.set(2.0, 0.55, 0.85);
          }
        } else if (sources[key]) {
          this.placeKenneyPiece(sources[key], this.trackRoot, px, 0.5, pz, yaw);
        }
      }

      if (sources['decoration-tents']) {
        this.placeKenneyPiece(sources['decoration-tents'], this.trackRoot, 0.5 * CELL_RAW, 0.5, 0.5 * CELL_RAW, 0);
      }

      const racerKeys = ['vehicle-truck-yellow', 'vehicle-truck-red', 'vehicle-truck-purple'];
      const racerMeta = [
        { name: 'Solaris GP-01', sub: 'Team Sunburst · Racing Circuit', plate: 'MB 01 GP 01', fuel: 'Racing E85' },
        { name: 'Crimson Apex-04', sub: 'Team Terracotta · Racing Circuit', plate: 'MB 04 GP 04', fuel: 'Racing E85' },
        { name: 'Violet Vortex-07', sub: 'Team Horizon · Racing Circuit', plate: 'MB 07 GP 07', fuel: 'Hybrid Turbo' },
      ];
      racerKeys.forEach((rk, idx) => {
        if (!sources[rk]) return;
        const truck = new Model3D({ source: sources[rk] as any, castShadow: true, receiveShadow: true });
        truck.scale.set(0.55, 0.55, 0.55);
        this.trackRoot.addChild(truck);
        const meta = racerMeta[idx];
        this.trackRacers.push({
          id: `racer-${idx}`,
          mesh: truck,
          loop: EXACT_CIRCUIT_POINTS,
          progress: idx / racerKeys.length,
          speed: 0.13 + idx * 0.015,
          laneOffset: (idx - 1) * 0.85,
          isRacer: true,
          worldX: TRACK_X,
          worldZ: TRACK_Z,
          distanceMeters: 1200 + idx * 430,
          kind: 'GRAND PRIX RACER',
          name: meta.name,
          sub: meta.sub,
          plate: meta.plate,
          plateType: 'com',
          fuel: meta.fuel,
          cap: 1,
          occ: 1,
          route: 'Grand Prix 5-Turn Loop',
          maxKmh: 165,
        });
      });

      // Mid-Ring + Outer-Ring City Traffic Vehicles
      const ringKeys = ['vehicle-truck-green', 'vehicle-truck-red', 'vehicle-truck-yellow', 'vehicle-truck-purple'];
      const streetMeta = [
        { kind: 'ELECTRIC SHUTTLE', name: 'Sage Transit', sub: 'District Shuttle · zero tailpipe', plate: 'MB 37 EV 104', plateType: 'ev' as const, fuel: 'Electric', cap: 12, occ: 7 },
        { kind: 'COASTAL VAN', name: 'Harbor Express', sub: 'Terracotta cargo · pier deliveries', plate: 'MB 38 CM 209', plateType: 'com' as const, fuel: 'Diesel', cap: 3, occ: 2 },
        { kind: 'CITY TAXI', name: 'Sunny Cab', sub: 'Licensed city cab · meter active', plate: 'MB 66 TX 412', plateType: 'com' as const, fuel: 'CNG', cap: 4, occ: 2 },
        { kind: 'CITY COMMUTER', name: 'Twilight Cruiser', sub: 'Private commuter · inner avenue', plate: 'MB 99 PV 818', plateType: 'pvt' as const, fuel: 'Petrol', cap: 5, occ: 3 },
      ];
      ringKeys.forEach((rk, idx) => {
        if (!sources[rk]) return;
        const meta = streetMeta[idx];
        const carMid = new Model3D({ source: sources[rk] as any, castShadow: true });
        carMid.scale.set(0.32, 0.32, 0.32);
        this.trafficRoot.addChild(carMid);
        this.streetVehicles.push({
          id: `mid-${idx}`,
          mesh: carMid,
          loop: MID_RING_POINTS,
          progress: idx / ringKeys.length,
          speed: idx % 2 === 0 ? 0.042 : -0.038,
          laneOffset: idx % 2 === 0 ? 0.65 : -0.65,
          isRacer: false,
          worldX: 0,
          worldZ: 0,
          distanceMeters: 4200 + idx * 890,
          kind: meta.kind,
          name: meta.name,
          sub: meta.sub,
          plate: meta.plate,
          plateType: meta.plateType,
          fuel: meta.fuel,
          cap: meta.cap,
          occ: meta.occ,
          route: 'Mid-Ring · School ⇄ Grand Prix',
          maxKmh: 58,
        });

        const carOuter = new Model3D({ source: sources[rk] as any, castShadow: true });
        carOuter.scale.set(0.32, 0.32, 0.32);
        this.trafficRoot.addChild(carOuter);
        this.streetVehicles.push({
          id: `outer-${idx}`,
          mesh: carOuter,
          loop: OUTER_RING_POINTS,
          progress: (idx + 0.5) / ringKeys.length,
          speed: idx % 2 === 0 ? -0.024 : 0.026,
          laneOffset: idx % 2 === 0 ? -0.65 : 0.65,
          isRacer: false,
          worldX: 0,
          worldZ: 0,
          distanceMeters: 8100 + idx * 1120,
          kind: meta.kind,
          name: `${meta.name} II`,
          sub: meta.sub,
          plate: `${meta.plate.slice(0, -1)}${(idx + 5) % 10}`,
          plateType: meta.plateType,
          fuel: meta.fuel,
          cap: meta.cap,
          occ: Math.max(1, meta.occ - 1),
          route: 'Outer Coastal Boulevard Loop',
          maxKmh: 66,
        });
      });
    } catch {
      // ignore
    }
  }

  private placeKenneyPiece(
    source: unknown,
    parent: Container3D,
    x: number,
    y: number,
    z: number,
    yawRad: number,
  ): Model3D {
    const m = new Model3D({ source: source as any, castShadow: true, receiveShadow: true });
    m.position.set(x, y, z);
    _q.setFromAxisAngle(_yAxis, yawRad);
    m.quaternion.copyFrom(_q);
    parent.addChild(m);
    return m;
  }

  private buildClockTower(x: number, z: number): void {
    const group = new Container3D();
    group.position.set(x, 0.14, z);

    const brickMat = new Material3D({ baseColorTexture: this.tex.brickSchool, roughness: 0.72, metallic: 0.0, extraBits: [inkHatchBit] });
    const stoneMat = new Material3D({ baseColorTexture: this.tex.plazaStone, roughness: 0.7, metallic: 0.0, extraBits: [inkHatchBit] });
    const roofMat = new Material3D({ baseColorTexture: this.tex.roofTiles, roughness: 0.6, metallic: 0.05, extraBits: [inkHatchBit] });
    const dialMat = new Material3D({ baseColorTexture: this.tex.clockDial, roughness: 0.35, metallic: 0.0 });

    const base = new Mesh3D({ geometry: createBoxGeo(1.7, 0.65, 1.7), material: stoneMat, castShadow: true, receiveShadow: true });
    base.position.y = 0.325;
    group.addChild(base);
    this.sketch.addBox(x, 0.14 + 0.325, z, 1.7, 0.65, 1.7);

    const shaft = new Mesh3D({ geometry: createBoxGeo(1.1, 3.0, 1.1), material: brickMat, castShadow: true });
    shaft.position.y = 2.15;
    group.addChild(shaft);
    this.sketch.addBox(x, 0.14 + 2.15, z, 1.1, 3.0, 1.1);

    const dial = new Mesh3D({ geometry: createBoxGeo(0.82, 0.82, 1.16), material: dialMat });
    dial.position.y = 3.1;
    group.addChild(dial);
    this.sketch.addBox(x, 0.14 + 3.1, z, 0.82, 0.82, 1.16);

    const spire = new Mesh3D({ geometry: createCylinderGeo(0.03, 0.88, 1.45, 4, 'y', true, true), material: roofMat, castShadow: true });
    spire.position.y = 4.35;
    spire.rotation.set(0, Math.PI * 0.25, 0);
    group.addChild(spire);
    // 4-sided pyramid edges
    const apexY = 0.14 + 4.35 + 0.725;
    const baseSpireY = 0.14 + 4.35 - 0.725;
    const sr = 0.62;
    for (const [cx0, cz0, cx1, cz1] of [
      [-sr, -sr, sr, -sr],
      [sr, -sr, sr, sr],
      [sr, sr, -sr, sr],
      [-sr, sr, -sr, -sr],
    ]) {
      this.sketch.addSegment(x + cx0, baseSpireY, z + cz0, x + cx1, baseSpireY, z + cz1);
      this.sketch.addSegment(x + cx0, baseSpireY, z + cz0, x, apexY, z);
    }

    this.view3d.root.addChild(group);
  }

  private buildTrafficSignals(): void {
    const poleMat = new Material3D({ baseColor: 0x1e293b, metallic: 0.65, roughness: 0.35 });
    const greenMat = new Material3D({ baseColor: 0x22c55e, roughness: 0.2, metallic: 0.0 });
    const redMat = new Material3D({ baseColor: 0xef4444, roughness: 0.2, metallic: 0.0 });

    for (const [sx, sz, isGreen] of [
      [-1.9, -1.9, true],
      [1.9, 1.9, true],
      [-1.9, 1.9, false],
      [1.9, -1.9, false],
    ] as Array<[number, number, boolean]>) {
      const pole = new Mesh3D({ geometry: createCylinderGeo(0.06, 0.08, 1.85, 8, 'y', true), material: poleMat, castShadow: true });
      pole.position.set(sx, 0.95, sz);
      this.view3d.root.addChild(pole);

      const box = new Mesh3D({ geometry: createBoxGeo(0.22, 0.48, 0.22), material: poleMat });
      box.position.set(sx, 1.95, sz);
      this.view3d.root.addChild(box);

      const lamp = new Mesh3D({ geometry: createSphereGeo(0.09, 8, 6), material: isGreen ? greenMat : redMat });
      lamp.position.set(sx, 1.95, sz);
      this.view3d.root.addChild(lamp);
    }
  }

  private buildTrackEntranceGate(): void {
    const steelMat = new Material3D({ baseColor: 0x475569, metallic: 0.7, roughness: 0.3 });
    const gx = TRACK_X - 7.1;
    const gz = TRACK_Z;

    for (const dz of [-1.8, 1.8]) {
      const post = new Mesh3D({ geometry: createCylinderGeo(0.14, 0.16, 2.8, 10, 'y', true), material: steelMat, castShadow: true });
      post.position.set(gx, 1.4, gz + dz);
      this.view3d.root.addChild(post);
    }
    const beam = new Mesh3D({ geometry: createBoxGeo(0.24, 0.24, 4.0), material: steelMat, castShadow: true });
    beam.position.set(gx, 2.8, gz);
    this.view3d.root.addChild(beam);
    this.sketch.addBox(gx, 2.8, gz, 0.24, 0.24, 4.0);

    const trackSign = new Mesh3D({
      geometry: createBoxGeo(0.22, 0.85, 3.4),
      material: new Material3D({ baseColorTexture: this.tex.signTrack, roughness: 0.4, metallic: 0.1 }),
      castShadow: true,
    });
    trackSign.position.set(gx, 3.15, gz);
    this.view3d.root.addChild(trackSign);
    this.sketch.addBox(gx, 3.15, gz, 0.22, 0.85, 3.4);
  }

  private createSelectionRing(x: number, z: number, radius: number, color: [number, number, number, number]): Mesh3D {
    const mat = new FlatMaterial({ baseColor: color, alphaMode: 'blend', doubleSided: true });
    setPolygonOffset(mat, -3);
    const ring = new Mesh3D({
      geometry: createDiscGeo(radius * 0.92, radius, 48),
      material: mat,
      castShadow: false,
    });
    ring.position.set(x, 0.11, z);
    this.view3d.root.addChild(ring);
    return ring;
  }

  private buildSchoolCourtyard(cx: number, cz: number): void {
    const group = new Container3D();
    group.position.set(cx, 0, cz);

    const stoneMat = new Material3D({ baseColorTexture: this.tex.plazaStone, roughness: 0.85, metallic: 0.0, extraBits: [inkHatchBit] });
    const brickMat = new Material3D({ baseColorTexture: this.tex.brickSchool, roughness: 0.72, metallic: 0.0, extraBits: [inkHatchBit] });
    const roofMat = new Material3D({ baseColorTexture: this.tex.roofTiles, roughness: 0.62, metallic: 0.05, extraBits: [inkHatchBit] });
    const trimMat = new Material3D({ baseColor: 0xfffdf7, roughness: 0.6, metallic: 0.0, extraBits: [inkHatchBit] });

    const yard = new Mesh3D({ geometry: createBoxGeo(12.2, 0.1, 12.6), material: stoneMat, receiveShadow: true });
    yard.position.y = 0.06;
    group.addChild(yard);
    this.sketch.addBox(cx, 0.06, cz, 12.2, 0.1, 12.6, 0.09);

    const shellW = 9.75;
    const shellD = 10.0;
    const wallH = 2.86;
    const wallT = 0.2;

    const backWall = new Mesh3D({ geometry: createBoxGeo(shellW, wallH, wallT), material: brickMat, castShadow: true, receiveShadow: true });
    backWall.position.set(0, wallH * 0.5 + 0.1, -shellD * 0.5);
    group.addChild(backWall);
    this.sketch.addBox(cx, wallH * 0.5 + 0.1, cz - shellD * 0.5, shellW, wallH, wallT);

    const leftWall = new Mesh3D({ geometry: createBoxGeo(wallT, wallH, shellD), material: brickMat, castShadow: true, receiveShadow: true });
    leftWall.position.set(-shellW * 0.5, wallH * 0.5 + 0.1, 0);
    group.addChild(leftWall);
    this.sketch.addBox(cx - shellW * 0.5, wallH * 0.5 + 0.1, cz, wallT, wallH, shellD);

    const rightSill = new Mesh3D({ geometry: createBoxGeo(wallT, 1.0, shellD), material: brickMat, castShadow: true });
    rightSill.position.set(shellW * 0.5, 0.6, 0);
    const rightLintel = new Mesh3D({ geometry: createBoxGeo(wallT, 0.55, shellD), material: brickMat, castShadow: true });
    rightLintel.position.set(shellW * 0.5, wallH - 0.18, 0);
    group.addChild(rightSill);
    group.addChild(rightLintel);
    this.sketch.addBox(cx + shellW * 0.5, 0.6, cz, wallT, 1.0, shellD);
    this.sketch.addBox(cx + shellW * 0.5, wallH - 0.18, cz, wallT, 0.55, shellD);
    for (const pz of [-4.6, -1.5, 1.5, 4.6]) {
      const pier = new Mesh3D({ geometry: createBoxGeo(wallT, wallH, 0.75), material: brickMat, castShadow: true });
      pier.position.set(shellW * 0.5, wallH * 0.5 + 0.1, pz);
      group.addChild(pier);
    }

    const frontWall = new Mesh3D({ geometry: createBoxGeo(shellW, wallH, wallT), material: brickMat, castShadow: true, receiveShadow: true });
    frontWall.position.set(0, wallH * 0.5 + 0.1, shellD * 0.5);
    group.addChild(frontWall);
    this.sketch.addBox(cx, wallH * 0.5 + 0.1, cz + shellD * 0.5, shellW, wallH, wallT);

    const portico = new Mesh3D({ geometry: createBoxGeo(2.6, 2.3, 1.05), material: trimMat, castShadow: true });
    portico.position.set(0, 1.25, shellD * 0.5 + 0.52);
    group.addChild(portico);
    this.sketch.addBox(cx, 1.25, cz + shellD * 0.5 + 0.52, 2.6, 2.3, 1.05);

    const porticoRoof = new Mesh3D({ geometry: createRoofPrismGeo(2.9, 0.85, 1.25), material: roofMat, castShadow: true });
    porticoRoof.position.set(0, 2.4, shellD * 0.5 + 0.52);
    group.addChild(porticoRoof);
    this.sketch.addRoofPrism(cx, 2.4, cz + shellD * 0.5 + 0.52, 2.9, 0.85, 1.25);

    const schoolSign = new Mesh3D({
      geometry: createBoxGeo(2.4, 0.56, 0.12),
      material: new Material3D({ baseColorTexture: this.tex.signSchool, roughness: 0.45, metallic: 0.05 }),
      castShadow: true,
    });
    schoolSign.position.set(0, 2.02, shellD * 0.5 + 1.06);
    group.addChild(schoolSign);
    this.sketch.addBox(cx, 2.02, cz + shellD * 0.5 + 1.06, 2.4, 0.56, 0.12);

    const door = new Mesh3D({
      geometry: createBoxGeo(1.05, 1.4, 0.14),
      material: new Material3D({ baseColor: 0x451a03, roughness: 0.65, metallic: 0.05 }),
    });
    door.position.set(0, 0.8, shellD * 0.5 + 1.05);
    group.addChild(door);

    const eaveL = new Mesh3D({ geometry: createRoofPrismGeo(0.75, 0.45, shellD + 0.3), material: roofMat, castShadow: true });
    eaveL.position.set(-shellW * 0.5, wallH + 0.1, 0);
    const eaveR = new Mesh3D({ geometry: createRoofPrismGeo(0.75, 0.45, shellD + 0.3), material: roofMat, castShadow: true });
    eaveR.position.set(shellW * 0.5, wallH + 0.1, 0);
    group.addChild(eaveL);
    group.addChild(eaveR);

    const woodMat = new Material3D({ baseColor: 0x8b5a2b, roughness: 0.75, metallic: 0.0 });
    for (const bx of [-3.2, 3.2]) {
      const bench = new Mesh3D({ geometry: createBoxGeo(1.2, 0.36, 0.48), material: woodMat, castShadow: true });
      bench.position.set(bx, 0.28, shellD * 0.5 + 0.75);
      group.addChild(bench);
    }

    const pole = new Mesh3D({
      geometry: createCylinderGeo(0.06, 0.08, 4.0, 10, 'y', true),
      material: new Material3D({ baseColor: 0xe2e8f0, metallic: 0.7, roughness: 0.25 }),
      castShadow: true,
    });
    pole.position.set(-4.6, 2.0, shellD * 0.5 + 0.75);
    group.addChild(pole);

    this.flagMesh = new Mesh3D({
      geometry: createBoxGeo(1.05, 0.56, 0.05),
      material: new Material3D({ baseColor: 0xf59e0b, metallic: 0.0, roughness: 0.7 }),
    });
    this.flagMesh.position.set(-4.05, 3.65, shellD * 0.5 + 0.75);
    group.addChild(this.flagMesh);

    this.pencilEmblem = new Container3D();
    const yellowShaft = new Mesh3D({
      geometry: createCylinderGeo(0.24, 0.24, 2.2, 6, 'z', true, true),
      material: new Material3D({ baseColor: 0xfacc15, metallic: 0.05, roughness: 0.45 }),
      castShadow: true,
    });
    const cone = new Mesh3D({
      geometry: createCylinderGeo(0.02, 0.24, 0.55, 6, 'z', true, true),
      material: new Material3D({ baseColor: 0xfde68a, metallic: 0.0, roughness: 0.7 }),
    });
    cone.position.z = 1.37;
    const eraser = new Mesh3D({
      geometry: createCylinderGeo(0.25, 0.25, 0.35, 12, 'z', true),
      material: new Material3D({ baseColor: 0xf472b6, metallic: 0.0, roughness: 0.7 }),
    });
    eraser.position.z = -1.25;
    this.pencilEmblem.addChild(yellowShaft);
    this.pencilEmblem.addChild(cone);
    this.pencilEmblem.addChild(eraser);
    this.pencilEmblem.position.set(0, 4.5, 0);
    this.pencilEmblem.rotation.set(0.35, 0.5, 0.2);
    group.addChild(this.pencilEmblem);

    this.view3d.root.addChild(group);

    const ring = this.createSelectionRing(cx, cz, 6.6, [0.98, 0.76, 0.14, 0.8]);
    this.landmarks.push({ id: 'school-days', x: cx, z: cz, maxY: 5.6, hitRadius: 6.6, ringMesh: ring });
  }

  private buildBallGuysArena(cx: number, cz: number): void {
    const group = new Container3D();
    group.position.set(cx, 0, cz);

    const stoneMat = new Material3D({ baseColorTexture: this.tex.plazaStone, roughness: 0.82, metallic: 0.0, extraBits: [inkHatchBit] });
    const deck = new Mesh3D({ geometry: createCylinderGeo(4.9, 5.1, 0.14, 32, 'y', true), material: stoneMat, receiveShadow: true });
    deck.position.y = 0.08;
    group.addChild(deck);
    this.sketch.addRing(cx, 0.16, cz, 4.95, 24);

    const jarBase = new Mesh3D({
      geometry: createCylinderGeo(3.0, 3.2, 0.52, 32, 'y', true),
      material: new Material3D({ baseColor: 0x292929, metallic: 0.15, roughness: 0.55 }),
      castShadow: true,
    });
    jarBase.position.y = 0.36;
    group.addChild(jarBase);

    const hazardMat = new Material3D({ baseColorTexture: this.tex.hazardStripe, roughness: 0.4, metallic: 0.1 });
    const rimRing = new Mesh3D({ geometry: createCylinderGeo(3.05, 3.05, 0.28, 32, 'y', false), material: hazardMat, castShadow: true });
    rimRing.position.y = 2.55;
    group.addChild(rimRing);
    this.sketch.addRing(cx, 2.7, cz, 3.06, 24);

    const gantryMat = new Material3D({ baseColor: 0x8d8e90, metallic: 0.35, roughness: 0.45, extraBits: [inkHatchBit] });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rib = new Mesh3D({ geometry: createCylinderGeo(0.06, 0.06, 1.95, 8, 'y', true), material: gantryMat });
      rib.position.set(Math.cos(a) * 2.98, 1.55, Math.sin(a) * 2.98);
      group.addChild(rib);
    }

    const yellowMat = new Material3D({ baseColor: 0xe7c96d, metallic: 0.1, roughness: 0.45, passes: { outline: true } });
    for (const sx of [-3.5, 3.5]) {
      const post = new Mesh3D({ geometry: createCylinderGeo(0.15, 0.18, 4.3, 12, 'y', true), material: gantryMat, castShadow: true });
      post.position.set(sx, 2.15, 0);
      group.addChild(post);
    }
    const crossBar = new Mesh3D({ geometry: createBoxGeo(7.4, 0.24, 0.28), material: gantryMat, castShadow: true });
    crossBar.position.set(0, 4.3, 0);
    group.addChild(crossBar);
    this.sketch.addBox(cx, 4.3, cz, 7.4, 0.24, 0.28);

    const ballsSign = new Mesh3D({
      geometry: createBoxGeo(3.0, 0.72, 0.2),
      material: new Material3D({ baseColorTexture: this.tex.signBalls, roughness: 0.4, metallic: 0.1 }),
      castShadow: true,
    });
    ballsSign.position.set(0, 4.78, 0);
    group.addChild(ballsSign);
    this.sketch.addBox(cx, 4.78, cz, 3.0, 0.72, 0.2);

    this.clawGroup = new Container3D();
    const clawHead = new Mesh3D({ geometry: createCylinderGeo(0.28, 0.36, 0.45, 14, 'y', true), material: yellowMat, castShadow: true });
    this.clawGroup.addChild(clawHead);
    for (const prongAngle of [0, 2.1, 4.2]) {
      const prong = new Mesh3D({ geometry: createBoxGeo(0.1, 0.55, 0.1), material: gantryMat });
      prong.position.set(Math.cos(prongAngle) * 0.34, -0.35, Math.sin(prongAngle) * 0.34);
      this.clawGroup.addChild(prong);
    }
    this.clawGroup.position.set(0, 3.7, 0);
    group.addChild(this.clawGroup);

    const ballDefs = [
      { x: 0, z: 0, r: 0.85, faceIdx: 0, phase: 0 },
      { x: -1.35, z: 0.85, r: 0.6, faceIdx: 1, phase: 1.5 },
      { x: 1.3, z: -0.75, r: 0.66, faceIdx: 2, phase: 3.1 },
      { x: 0.75, z: 1.35, r: 0.54, faceIdx: 3, phase: 4.4 },
      { x: -0.95, z: -1.25, r: 0.58, faceIdx: 4, phase: 2.2 },
    ];

    for (const b of ballDefs) {
      const ballRoot = new Container3D();
      const sphere = new Mesh3D({
        geometry: createSphereGeo(b.r, 22, 14),
        material: new Material3D({ baseColorTexture: this.tex.ballFaces[b.faceIdx], metallic: 0.04, roughness: 0.38, passes: { outline: true } }),
        castShadow: true,
      });
      ballRoot.addChild(sphere);

      const baseY = 0.65 + b.r;
      ballRoot.position.set(b.x, baseY, b.z);
      group.addChild(ballRoot);
      this.bouncingBalls.push({ root: ballRoot, baseY, phase: b.phase, amp: 0.42 });
    }

    this.view3d.root.addChild(group);

    const ring = this.createSelectionRing(cx, cz, 5.5, [0.16, 0.88, 0.52, 0.8]);
    this.landmarks.push({ id: 'ball-guys', x: cx, z: cz, maxY: 5.4, hitRadius: 5.5, ringMesh: ring });
  }

  private buildLastLightIsland(cx: number, cz: number): void {
    const woodMat = new Material3D({ baseColor: 0xb58e6e, roughness: 0.82, metallic: 0.0, extraBits: [inkHatchBit] });
    const pier = new Mesh3D({ geometry: createBoxGeo(8.2, 0.22, 2.4), material: woodMat, castShadow: true, receiveShadow: true });
    pier.position.set(-46.8, 0.0, 0);
    this.lighthouseRoot.addChild(pier);
    this.sketch.addBox(-46.8, 0.0, 0, 8.2, 0.22, 2.4);

    for (const px of [-44.2, -46.8, -49.6]) {
      for (const pz of [-0.95, 0.95]) {
        const post = new Mesh3D({ geometry: createCylinderGeo(0.12, 0.14, 1.3, 8, 'y', true), material: woodMat });
        post.position.set(px, -0.35, pz);
        this.lighthouseRoot.addChild(post);
      }
    }

    for (const [bx, bz] of [[-48.5, 4.2], [-46.5, -4.6]]) {
      const boatHull = new Mesh3D({
        geometry: createBoxGeo(1.15, 0.42, 2.3),
        material: new Material3D({ baseColor: 0xfffdf7, roughness: 0.55, metallic: 0.0, extraBits: [inkHatchBit] }),
        castShadow: true,
      });
      boatHull.position.set(bx, -0.15, bz);
      this.sketch.addBox(bx, -0.15, bz, 1.15, 0.42, 2.3);
      const mast = new Mesh3D({ geometry: createCylinderGeo(0.04, 0.05, 1.9, 8, 'y', true), material: woodMat });
      mast.position.set(bx, 0.85, bz);
      const sail = new Mesh3D({
        geometry: createBoxGeo(0.06, 1.4, 1.1),
        material: new Material3D({ baseColor: 0xf2e3b5, roughness: 0.8, metallic: 0.0, extraBits: [inkHatchBit] }),
      });
      sail.position.set(bx, 0.95, bz + 0.3);
      this.sketch.addBox(bx, 0.95, bz + 0.3, 0.06, 1.4, 1.1);
      this.lighthouseRoot.addChild(boatHull);
      this.lighthouseRoot.addChild(mast);
      this.lighthouseRoot.addChild(sail);
    }

    const island = new Container3D();
    island.position.set(cx, 0, cz);

    const rockMat = new Material3D({ baseColor: 0xcfbba8, roughness: 0.9, metallic: 0.0, extraBits: [inkHatchBit], passes: { outline: true } });
    const baseRock = new Mesh3D({
      geometry: createCylinderGeo(3.8, 4.6, 1.7, 20, 'y', true),
      material: rockMat,
      castShadow: true,
      receiveShadow: true,
    });
    baseRock.position.y = 0.2;
    island.addChild(baseRock);
    this.sketch.addRing(cx, 1.05, cz, 3.82, 18);

    const whiteMat = new Material3D({ baseColor: 0xfffdf7, roughness: 0.65, metallic: 0.0, extraBits: [inkHatchBit], passes: { outline: true } });
    const redMat = new Material3D({ baseColor: 0xd98b70, roughness: 0.65, metallic: 0.0, extraBits: [inkHatchBit], passes: { outline: true } });
    const tiers = [
      { y: 1.55, h: 1.35, rb: 1.15, rt: 0.98, mat: whiteMat },
      { y: 2.8, h: 1.15, rb: 0.98, rt: 0.84, mat: redMat },
      { y: 3.9, h: 1.1, rb: 0.84, rt: 0.72, mat: whiteMat },
    ];
    for (const t of tiers) {
      const m = new Mesh3D({ geometry: createCylinderGeo(t.rt, t.rb, t.h, 16, 'y', true), material: t.mat, castShadow: true });
      m.position.y = t.y;
      island.addChild(m);
    }

    const lantern = new Mesh3D({
      geometry: createSphereGeo(0.55, 14, 10),
      material: new Material3D({ baseColor: 0xfef08a, roughness: 0.15, metallic: 0.0 }),
    });
    lantern.position.y = 4.85;
    island.addChild(lantern);

    const roof = new Mesh3D({ geometry: createCylinderGeo(0.05, 0.95, 0.85, 16, 'y', true), material: redMat, castShadow: true });
    roof.position.y = 5.55;
    island.addChild(roof);

    const sign = new Mesh3D({
      geometry: createBoxGeo(3.0, 0.72, 0.2),
      material: new Material3D({ baseColorTexture: this.tex.signLighthouse, roughness: 0.4, metallic: 0.1 }),
      castShadow: true,
    });
    sign.position.set(0, 6.55, 0);
    island.addChild(sign);
    this.sketch.addBox(cx, 6.55, cz, 3.0, 0.72, 0.2);

    const beamMat = new FlatMaterial({ baseColor: [1.0, 0.9, 0.48, 0.35], alphaMode: 'blend', doubleSided: true });
    this.lighthouseBeam = new Mesh3D({
      geometry: createCylinderGeo(1.8, 0.25, 9.0, 14, 'z', true),
      material: beamMat,
      castShadow: false,
    });
    this.lighthouseBeam.position.set(0, 4.75, 0);
    island.addChild(this.lighthouseBeam);

    this.lighthouseRoot.addChild(island);

    const ring = this.createSelectionRing(cx, cz, 5.4, [0.98, 0.86, 0.3, 0.84]);
    this.landmarks.push({ id: 'last-light', x: cx, z: cz, maxY: 7.5, hitRadius: 5.6, ringMesh: ring });
  }

  private addBuilding(opts: {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    kind: 'glass' | 'brick' | 'facade0' | 'facade1' | 'facade2' | 'facade3';
    roof: 'pitched' | 'helipad' | 'flat';
    spire?: boolean;
    waterTank?: boolean;
  }): void {
    const stoneMat = new Material3D({ baseColorTexture: this.tex.plazaStone, roughness: 0.85, metallic: 0.0, extraBits: [inkHatchBit] });
    const roofTileMat = new Material3D({ baseColorTexture: this.tex.roofTiles, roughness: 0.65, metallic: 0.04, extraBits: [inkHatchBit] });
    const acMat = new Material3D({ baseColor: 0xd9d5ce, roughness: 0.55, metallic: 0.1, extraBits: [inkHatchBit] });
    const tankMat = new Material3D({ baseColor: 0x3e3e3e, roughness: 0.75, metallic: 0.05, passes: { outline: true } });

    const texMap = {
      glass: this.tex.glassTower,
      brick: this.tex.brickSchool,
      facade0: this.tex.facades[0],
      facade1: this.tex.facades[1],
      facade2: this.tex.facades[2],
      facade3: this.tex.facades[3],
    } as const;

    const mat = new Material3D({
      baseColorTexture: texMap[opts.kind],
      roughness: opts.kind === 'glass' ? 0.35 : 0.78,
      metallic: opts.kind === 'glass' ? 0.18 : 0.02,
      extraBits: [inkHatchBit],
    });

    const body = new Mesh3D({
      geometry: createBoxGeo(opts.w, opts.h, opts.d),
      material: mat,
      castShadow: true,
      receiveShadow: true,
    });
    body.position.set(opts.x, opts.h * 0.5 + 0.08, opts.z);
    this.view3d.root.addChild(body);
    this.sketch.addBox(opts.x, opts.h * 0.5 + 0.08, opts.z, opts.w, opts.h, opts.d, 0.085);

    if (opts.roof === 'pitched') {
      const r = new Mesh3D({ geometry: createRoofPrismGeo(opts.w + 0.35, 1.25, opts.d + 0.35), material: roofTileMat, castShadow: true });
      r.position.set(opts.x, opts.h + 0.08, opts.z);
      this.view3d.root.addChild(r);
      this.sketch.addRoofPrism(opts.x, opts.h + 0.08, opts.z, opts.w + 0.35, 1.25, opts.d + 0.35);
    } else if (opts.roof === 'helipad') {
      const pad = new Mesh3D({
        geometry: createBoxGeo(opts.w + 0.2, 0.25, opts.d + 0.2),
        material: new Material3D({ baseColorTexture: this.tex.helipad, roughness: 0.6, metallic: 0.05, extraBits: [inkHatchBit] }),
        castShadow: true,
      });
      pad.position.set(opts.x, opts.h + 0.2, opts.z);
      this.view3d.root.addChild(pad);
      this.sketch.addBox(opts.x, opts.h + 0.2, opts.z, opts.w + 0.2, 0.25, opts.d + 0.2);
    } else {
      const parapet = new Mesh3D({ geometry: createBoxGeo(opts.w + 0.24, 0.25, opts.d + 0.24), material: stoneMat, castShadow: true });
      parapet.position.set(opts.x, opts.h + 0.2, opts.z);
      this.view3d.root.addChild(parapet);
      this.sketch.addBox(opts.x, opts.h + 0.2, opts.z, opts.w + 0.24, 0.25, opts.d + 0.24);

      const hvac = new Mesh3D({ geometry: createBoxGeo(0.95, 0.45, 0.75), material: acMat, castShadow: true });
      hvac.position.set(opts.x + 0.45, opts.h + 0.52, opts.z - 0.25);
      this.view3d.root.addChild(hvac);
      this.sketch.addBox(opts.x + 0.45, opts.h + 0.52, opts.z - 0.25, 0.95, 0.45, 0.75, 0.04);
    }

    if (opts.spire) {
      const spire = new Mesh3D({ geometry: createCylinderGeo(0.03, 0.14, 3.2, 8, 'y', true), material: acMat, castShadow: true });
      spire.position.set(opts.x, opts.h + 1.8, opts.z);
      this.view3d.root.addChild(spire);
    }

    if (opts.waterTank) {
      const tank = new Mesh3D({ geometry: createCylinderGeo(0.45, 0.48, 0.95, 12, 'y', true), material: tankMat, castShadow: true });
      tank.position.set(opts.x - 0.65, opts.h + 0.75, opts.z + 0.35);
      this.view3d.root.addChild(tank);
    }
  }

  private buildFinancialSkyline(cx: number, cz: number): void {
    const stoneMat = new Material3D({ baseColorTexture: this.tex.plazaStone, roughness: 0.85, metallic: 0.0, extraBits: [inkHatchBit] });
    const plaza = new Mesh3D({ geometry: createBoxGeo(17.8, 0.08, 16.8), material: stoneMat, receiveShadow: true });
    plaza.position.set(cx, 0.05, cz);
    this.view3d.root.addChild(plaza);
    this.sketch.addBox(cx, 0.05, cz, 17.8, 0.08, 16.8, 0.09);

    this.addBuilding({ x: 6.2, z: -6.0, w: 3.6, h: 9.8, d: 3.4, kind: 'glass', roof: 'helipad' });
    this.addBuilding({ x: 11.8, z: -6.2, w: 4.2, h: 14.5, d: 3.8, kind: 'glass', roof: 'flat', spire: true });
    this.addBuilding({ x: 17.6, z: -6.0, w: 3.4, h: 7.2, d: 3.2, kind: 'facade1', roof: 'flat', waterTank: true });
    this.addBuilding({ x: 6.4, z: -12.0, w: 3.6, h: 11.2, d: 3.4, kind: 'glass', roof: 'flat' });
    this.addBuilding({ x: 17.6, z: -12.0, w: 3.6, h: 8.6, d: 3.4, kind: 'facade0', roof: 'pitched' });
    this.addBuilding({ x: 6.4, z: -17.6, w: 3.4, h: 6.8, d: 3.0, kind: 'facade2', roof: 'pitched' });
    this.addBuilding({ x: 12.0, z: -17.6, w: 4.2, h: 12.8, d: 3.6, kind: 'glass', roof: 'helipad' });
    this.addBuilding({ x: 17.6, z: -17.6, w: 3.4, h: 7.8, d: 3.2, kind: 'facade3', roof: 'flat', waterTank: true });
  }

  private buildCityOuterBlocks(): void {
    const stoneMat = new Material3D({ baseColorTexture: this.tex.plazaStone, roughness: 0.85, metallic: 0.0 });
    // North Outer Blocks (Z = -30.5)
    for (const px of [-31.5, -11.5, 11.5, 31.5]) {
      const pad = new Mesh3D({ geometry: createBoxGeo(14.5, 0.06, 13.0), material: stoneMat, receiveShadow: true });
      pad.position.set(px, 0.04, -30.2);
      this.view3d.root.addChild(pad);
    }

    // NW Corner (-31.5, -30.2) -> Tower 2048 Puzzle Plaza

    // North-Central Skyline (-11.5, -30.2)
    this.addBuilding({ x: -14.8, z: -32.8, w: 3.8, h: 8.8, d: 3.4, kind: 'glass', roof: 'flat' });
    this.addBuilding({ x: -8.6, z: -32.5, w: 4.0, h: 11.4, d: 3.6, kind: 'glass', roof: 'helipad' });
    this.addBuilding({ x: -14.8, z: -27.2, w: 3.6, h: 6.2, d: 3.2, kind: 'facade1', roof: 'flat', waterTank: true });
    this.addBuilding({ x: -8.6, z: -27.2, w: 3.8, h: 7.4, d: 3.2, kind: 'facade0', roof: 'pitched' });

    // North-East Skyline (+11.5, -30.2)
    this.addBuilding({ x: 8.2, z: -32.6, w: 4.0, h: 15.8, d: 3.8, kind: 'glass', roof: 'flat', spire: true });
    this.addBuilding({ x: 14.5, z: -32.6, w: 3.8, h: 12.2, d: 3.6, kind: 'glass', roof: 'flat' });
    this.addBuilding({ x: 8.2, z: -27.2, w: 3.8, h: 9.2, d: 3.2, kind: 'facade1', roof: 'flat' });
    this.addBuilding({ x: 14.5, z: -27.2, w: 3.8, h: 8.2, d: 3.2, kind: 'facade3', roof: 'flat', waterTank: true });

    // Far NE Corner (+31.5, -30.2) -> Astro Sky Blaster Launchpad

    // South Outer Coastal Blocks (Z = +30.2)
    for (const px of [-31.5, -11.5, 11.5, 31.5]) {
      const pad = new Mesh3D({ geometry: createBoxGeo(14.5, 0.06, 12.8), material: stoneMat, receiveShadow: true });
      pad.position.set(px, 0.04, 30.2);
      this.view3d.root.addChild(pad);
    }

    // SW Corner (-31.5, +30.2) -> City Traffic Dash Crossing
    this.addBuilding({ x: -14.8, z: 27.8, w: 3.8, h: 7.2, d: 3.2, kind: 'facade1', roof: 'flat', waterTank: true });
    this.addBuilding({ x: -8.6, z: 27.8, w: 3.8, h: 5.8, d: 3.2, kind: 'facade0', roof: 'pitched' });
    this.addBuilding({ x: -11.5, z: 33.2, w: 4.8, h: 4.4, d: 3.2, kind: 'facade2', roof: 'pitched' });

    // SE Paddock Hotels (+11.5, +30.2)
    this.addBuilding({ x: 8.5, z: 27.8, w: 3.8, h: 6.8, d: 3.2, kind: 'glass', roof: 'flat' });
    this.addBuilding({ x: 14.5, z: 27.8, w: 3.8, h: 5.6, d: 3.2, kind: 'facade3', roof: 'pitched' });
    this.addBuilding({ x: 11.5, z: 33.2, w: 4.6, h: 4.8, d: 3.2, kind: 'facade0', roof: 'pitched' });

    // SE Corner (+31.5, +30.2) -> Cyber Bot Smash Carnival

    // East & West mid-blocks (31.5, 11.2) and (-31.5, 11.2) are now Neon Snake & Brick Blitz Arenas!
  }

  private buildCentralParkLake(cx: number, cz: number): void {
    const stoneMat = new Material3D({ baseColorTexture: this.tex.plazaStone, roughness: 0.85, metallic: 0.0, extraBits: [inkHatchBit] });
    const rim = new Mesh3D({ geometry: createBoxGeo(13.6, 0.14, 11.6), material: stoneMat, receiveShadow: true });
    rim.position.set(cx, 0.06, cz);
    this.view3d.root.addChild(rim);
    this.sketch.addBox(cx, 0.06, cz, 13.6, 0.14, 11.6);

    const lake = new Mesh3D({
      geometry: createBoxGeo(11.8, 0.16, 9.6),
      material: new Material3D({ baseColor: 0xa9c8da, roughness: 0.25, metallic: 0.05, extraBits: [inkHatchBit] }),
    });
    lake.position.set(cx, 0.07, cz);
    this.view3d.root.addChild(lake);
    this.sketch.addBox(cx, 0.08, cz, 11.8, 0.14, 9.6);

    // Arched Wooden Footbridge across the Park Lake
    const woodMat = new Material3D({ baseColor: 0xb58e6e, roughness: 0.78, metallic: 0.0, extraBits: [inkHatchBit] });
    const bridge = new Mesh3D({ geometry: createBoxGeo(2.0, 0.22, 10.4), material: woodMat, castShadow: true });
    bridge.position.set(cx, 0.34, cz);
    this.view3d.root.addChild(bridge);
    this.sketch.addBox(cx, 0.34, cz, 2.0, 0.22, 10.4);

    // Iconic 3D Clumsy Bird Green Warp Pipes around Pipe Park
    const pipeMat = new Material3D({ baseColorTexture: this.tex.pipeGreen, roughness: 0.45, metallic: 0.05, passes: { outline: true }, extraBits: [inkHatchBit] });
    const pipeSpots: Array<[number, number, number]> = [
      [cx - 3.6, cz - 2.2, 3.2],
      [cx - 3.6, cz + 2.4, 2.3],
      [cx + 3.6, cz - 2.0, 2.8],
      [cx + 3.6, cz + 2.2, 3.6],
    ];
    for (const [px, pz, ph] of pipeSpots) {
      const shaft = new Mesh3D({ geometry: createCylinderGeo(0.75, 0.75, ph, 16, 'y', true), material: pipeMat, castShadow: true });
      shaft.position.set(px, ph * 0.5 + 0.1, pz);
      this.view3d.root.addChild(shaft);

      const collar = new Mesh3D({ geometry: createCylinderGeo(0.92, 0.92, 0.48, 16, 'y', true), material: pipeMat, castShadow: true });
      collar.position.set(px, ph + 0.12, pz);
      this.view3d.root.addChild(collar);
    }

    // Animated 3D Clumsy Bird flapping above the bridge
    this.clumsyBird3D = new Container3D();
    const birdBody = new Mesh3D({
      geometry: createSphereGeo(0.68, 14, 10),
      material: new Material3D({ baseColor: 0xe7c96d, roughness: 0.45, metallic: 0.0, passes: { outline: true } }),
      castShadow: true,
    });
    const beak = new Mesh3D({
      geometry: createBoxGeo(0.55, 0.28, 0.42),
      material: new Material3D({ baseColor: 0xf97316, roughness: 0.4, metallic: 0.0 }),
    });
    beak.position.set(0.62, -0.05, 0);
    const eye = new Mesh3D({
      geometry: createSphereGeo(0.22, 10, 8),
      material: new Material3D({ baseColor: 0xffffff, roughness: 0.2, metallic: 0.0 }),
    });
    eye.position.set(0.36, 0.24, 0.42);
    const eye2 = new Mesh3D({
      geometry: createSphereGeo(0.22, 10, 8),
      material: new Material3D({ baseColor: 0xffffff, roughness: 0.2, metallic: 0.0 }),
    });
    eye2.position.set(0.36, 0.24, -0.42);
    this.clumsyBirdWing = new Mesh3D({
      geometry: createBoxGeo(0.55, 0.18, 0.72),
      material: new Material3D({ baseColor: 0xfef08a, roughness: 0.45, metallic: 0.0 }),
    });
    this.clumsyBirdWing.position.set(-0.1, 0.05, 0.65);

    this.clumsyBird3D.addChild(birdBody);
    this.clumsyBird3D.addChild(beak);
    this.clumsyBird3D.addChild(eye);
    this.clumsyBird3D.addChild(eye2);
    this.clumsyBird3D.addChild(this.clumsyBirdWing);
    this.clumsyBird3D.position.set(cx, 3.8, cz);
    this.view3d.root.addChild(this.clumsyBird3D);

    const sign = new Mesh3D({
      geometry: createBoxGeo(3.2, 0.78, 0.2),
      material: new Material3D({ baseColorTexture: this.tex.signClumsy, roughness: 0.4, metallic: 0.1 }),
      castShadow: true,
    });
    sign.position.set(cx, 5.4, cz - 3.6);
    this.view3d.root.addChild(sign);

    const ring = this.createSelectionRing(cx, cz, 6.8, [0.3, 0.92, 0.45, 0.82]);
    this.landmarks.push({ id: 'clumsy-bird', x: cx, z: cz, maxY: 6.2, hitRadius: 6.8, ringMesh: ring });
  }

  private buildSchoolBasketballCourt(cx: number, cz: number): void {
    const court = new Mesh3D({
      geometry: createBoxGeo(10.6, 0.12, 8.4),
      material: new Material3D({ baseColorTexture: this.tex.courtMarkings, roughness: 0.82, metallic: 0.0, extraBits: [inkHatchBit] }),
      receiveShadow: true,
    });
    court.position.set(cx, 0.06, cz);
    this.view3d.root.addChild(court);
    this.sketch.addBox(cx, 0.06, cz, 10.6, 0.12, 8.4);

    // 3D Basketball Hoop Stand at north end of court
    const poleMat = new Material3D({ baseColor: 0x292929, metallic: 0.2, roughness: 0.5 });
    const pole = new Mesh3D({ geometry: createCylinderGeo(0.14, 0.16, 4.0, 10, 'y', true), material: poleMat, castShadow: true });
    pole.position.set(cx, 2.0, cz - 3.6);
    this.view3d.root.addChild(pole);

    const backboard = new Mesh3D({
      geometry: createBoxGeo(2.4, 1.5, 0.16),
      material: new Material3D({ baseColor: 0xfffdf7, roughness: 0.45, metallic: 0.0, extraBits: [inkHatchBit] }),
      castShadow: true,
    });
    backboard.position.set(cx, 3.65, cz - 3.2);
    this.view3d.root.addChild(backboard);
    this.sketch.addBox(cx, 3.65, cz - 3.2, 2.4, 1.5, 0.16);

    const rim = new Mesh3D({
      geometry: createCylinderGeo(0.55, 0.48, 0.14, 16, 'y', false),
      material: new Material3D({ baseColor: 0xd98b70, roughness: 0.4, metallic: 0.15 }),
    });
    rim.position.set(cx, 3.2, cz - 2.55);
    this.view3d.root.addChild(rim);

    this.hoopsBall = new Mesh3D({
      geometry: createSphereGeo(0.45, 14, 10),
      material: new Material3D({ baseColor: 0xd98b70, roughness: 0.55, metallic: 0.0, passes: { outline: true } }),
      castShadow: true,
    });
    this.hoopsBall.position.set(cx, 1.2, cz + 0.6);
    this.view3d.root.addChild(this.hoopsBall);

    const sign = new Mesh3D({
      geometry: createBoxGeo(2.9, 0.72, 0.2),
      material: new Material3D({ baseColorTexture: this.tex.signHoops, roughness: 0.4, metallic: 0.1 }),
      castShadow: true,
    });
    sign.position.set(cx, 4.95, cz - 3.2);
    this.view3d.root.addChild(sign);
    this.sketch.addBox(cx, 4.95, cz - 3.2, 2.9, 0.72, 0.2);

    const ring = this.createSelectionRing(cx, cz, 5.8, [0.98, 0.52, 0.14, 0.82]);
    this.landmarks.push({ id: 'hoops', x: cx, z: cz, maxY: 5.8, hitRadius: 5.8, ringMesh: ring });
  }

  private buildNeonSnakeArena(cx: number, cz: number): void {
    const pad = new Mesh3D({
      geometry: createBoxGeo(12.2, 0.16, 11.2),
      material: new Material3D({ baseColorTexture: this.tex.arcadeNeon, roughness: 0.5, metallic: 0.1, extraBits: [inkHatchBit] }),
      receiveShadow: true,
    });
    pad.position.set(cx, 0.08, cz);
    this.view3d.root.addChild(pad);
    this.sketch.addBox(cx, 0.08, cz, 12.2, 0.16, 11.2);

    // 4 Corner Pillars
    const pillarMat = new Material3D({ baseColor: 0x292929, metallic: 0.2, roughness: 0.5, extraBits: [inkHatchBit] });
    const glowCyan = new Material3D({ baseColor: 0xa9c8da, roughness: 0.3, metallic: 0.05, passes: { outline: true } });
    for (const [dx, dz] of [[-4.8, -4.4], [4.8, -4.4], [-4.8, 4.4], [4.8, 4.4]]) {
      const p = new Mesh3D({ geometry: createBoxGeo(0.7, 2.8, 0.7), material: pillarMat, castShadow: true });
      p.position.set(cx + dx, 1.4, cz + dz);
      this.view3d.root.addChild(p);
      this.sketch.addBox(cx + dx, 1.4, cz + dz, 0.7, 2.8, 0.7);
      const cap = new Mesh3D({ geometry: createSphereGeo(0.45, 10, 8), material: glowCyan });
      cap.position.set(cx + dx, 3.0, cz + dz);
      this.view3d.root.addChild(cap);
    }

    // Animated 3D Orbiting Serpent
    this.snakePivot = new Container3D();
    this.snakePivot.position.set(cx, 0.75, cz);
    for (let i = 0; i < 8; i++) {
      const a = i * 0.36;
      const r = 3.1;
      const seg = new Mesh3D({
        geometry: createSphereGeo(i === 0 ? 0.56 : 0.44 - i * 0.025, 12, 8),
        material: new Material3D({ baseColor: i % 2 === 0 ? 0x8ead83 : 0xa9c8da, roughness: 0.35, metallic: 0.05, passes: { outline: true } }),
        castShadow: true,
      });
      seg.position.set(Math.cos(a) * r, Math.sin(i * 0.7) * 0.2, Math.sin(a) * r);
      this.snakePivot.addChild(seg);
    }
    this.view3d.root.addChild(this.snakePivot);

    const orb = new Mesh3D({
      geometry: createSphereGeo(0.65, 14, 10),
      material: new Material3D({ baseColor: 0xe7c96d, roughness: 0.25, metallic: 0.05, passes: { outline: true } }),
      castShadow: true,
    });
    orb.position.set(cx, 1.1, cz);
    this.view3d.root.addChild(orb);

    const sign = new Mesh3D({
      geometry: createBoxGeo(3.2, 0.78, 0.2),
      material: new Material3D({ baseColorTexture: this.tex.signSnake, roughness: 0.4, metallic: 0.1 }),
      castShadow: true,
    });
    sign.position.set(cx, 3.9, cz);
    this.view3d.root.addChild(sign);
    this.sketch.addBox(cx, 3.9, cz, 3.2, 0.78, 0.2);

    const ring = this.createSelectionRing(cx, cz, 6.2, [0.13, 0.83, 0.93, 0.82]);
    this.landmarks.push({ id: 'neon-snake', x: cx, z: cz, maxY: 4.8, hitRadius: 6.2, ringMesh: ring });
  }

  private buildBrickBlitzArcade(cx: number, cz: number): void {
    const pad = new Mesh3D({
      geometry: createBoxGeo(12.2, 0.16, 11.2),
      material: new Material3D({ baseColorTexture: this.tex.plazaStone, roughness: 0.82, metallic: 0.0, extraBits: [inkHatchBit] }),
      receiveShadow: true,
    });
    pad.position.set(cx, 0.08, cz);
    this.view3d.root.addChild(pad);
    this.sketch.addBox(cx, 0.08, cz, 12.2, 0.16, 11.2);

    // Stacked 3D Pastel Brick Wall Sculpture
    const brickColors = [0xd98b70, 0xe7c96d, 0x8ead83, 0xa9c8da, 0xf2e3b5];
    for (let row = 0; row < 4; row++) {
      const mat = new Material3D({ baseColor: brickColors[row], roughness: 0.45, metallic: 0.05, extraBits: [inkHatchBit] });
      for (let col = -2; col <= 2; col++) {
        if ((row + col) % 4 === 0) continue;
        const b = new Mesh3D({ geometry: createBoxGeo(1.5, 0.55, 0.9), material: mat, castShadow: true });
        b.position.set(cx + col * 1.7, 1.6 + row * 0.65, cz - 2.6);
        this.view3d.root.addChild(b);
        this.sketch.addBox(cx + col * 1.7, 1.6 + row * 0.65, cz - 2.6, 1.5, 0.55, 0.9, 0.04);
      }
    }

    this.brickPaddle = new Mesh3D({
      geometry: createBoxGeo(2.6, 0.36, 0.75),
      material: new Material3D({ baseColor: 0xa9c8da, roughness: 0.4, metallic: 0.1, passes: { outline: true } }),
      castShadow: true,
    });
    this.brickPaddle.position.set(cx, 0.45, cz + 2.8);
    this.view3d.root.addChild(this.brickPaddle);

    this.brickBall = new Mesh3D({
      geometry: createSphereGeo(0.42, 12, 8),
      material: new Material3D({ baseColor: 0xe7c96d, roughness: 0.25, metallic: 0.05, passes: { outline: true } }),
      castShadow: true,
    });
    this.brickBall.position.set(cx, 0.95, cz);
    this.view3d.root.addChild(this.brickBall);

    const sign = new Mesh3D({
      geometry: createBoxGeo(3.2, 0.78, 0.2),
      material: new Material3D({ baseColorTexture: this.tex.signBricks, roughness: 0.4, metallic: 0.1 }),
      castShadow: true,
    });
    sign.position.set(cx, 4.9, cz - 2.6);
    this.view3d.root.addChild(sign);
    this.sketch.addBox(cx, 4.9, cz - 2.6, 3.2, 0.78, 0.2);

    const ring = this.createSelectionRing(cx, cz, 6.2, [0.96, 0.38, 0.72, 0.82]);
    this.landmarks.push({ id: 'brick-blitz', x: cx, z: cz, maxY: 5.6, hitRadius: 6.2, ringMesh: ring });
  }

  private buildAstroLaunchpad(cx: number, cz: number): void {
    const pad = new Mesh3D({
      geometry: createCylinderGeo(4.8, 5.2, 0.28, 24, 'y', true),
      material: new Material3D({ baseColor: 0x334a6c, roughness: 0.65, metallic: 0.1, extraBits: [inkHatchBit] }),
      receiveShadow: true,
    });
    pad.position.set(cx, 0.18, cz);
    this.view3d.root.addChild(pad);
    this.sketch.addRing(cx, 0.34, cz, 4.82, 20);

    this.astroRocket = new Container3D();
    const hull = new Mesh3D({
      geometry: createCylinderGeo(0.75, 0.95, 3.8, 16, 'y', true),
      material: new Material3D({ baseColor: 0xfffdf7, roughness: 0.4, metallic: 0.1, passes: { outline: true }, extraBits: [inkHatchBit] }),
      castShadow: true,
    });
    hull.position.y = 2.2;
    const cone = new Mesh3D({
      geometry: createCylinderGeo(0.05, 0.78, 1.5, 16, 'y', true),
      material: new Material3D({ baseColor: 0xd98b70, roughness: 0.45, metallic: 0.1, passes: { outline: true } }),
      castShadow: true,
    });
    cone.position.y = 4.85;
    const booster = new Mesh3D({
      geometry: createSphereGeo(0.65, 12, 8),
      material: new Material3D({ baseColor: 0xe7c96d, roughness: 0.2, metallic: 0.0 }),
    });
    booster.position.y = 0.25;
    this.astroRocket.addChild(hull);
    this.astroRocket.addChild(cone);
    this.astroRocket.addChild(booster);
    this.astroRocket.position.set(cx, 0.3, cz);
    this.view3d.root.addChild(this.astroRocket);

    const sign = new Mesh3D({
      geometry: createBoxGeo(3.2, 0.78, 0.2),
      material: new Material3D({ baseColorTexture: this.tex.signAstro, roughness: 0.4, metallic: 0.1 }),
      castShadow: true,
    });
    sign.position.set(cx, 6.2, cz);
    this.view3d.root.addChild(sign);
    this.sketch.addBox(cx, 6.2, cz, 3.2, 0.78, 0.2);

    const ring = this.createSelectionRing(cx, cz, 6.2, [0.65, 0.54, 0.98, 0.84]);
    this.landmarks.push({ id: 'astro-blaster', x: cx, z: cz, maxY: 6.8, hitRadius: 6.2, ringMesh: ring });
  }

  private buildTower2048Plaza(cx: number, cz: number): void {
    const colors = [0xf2e3b5, 0xd98b70, 0x8ead83, 0xa9c8da];
    for (let i = 0; i < 3; i++) {
      const sz = 3.2 - i * 0.55;
      const cube = new Mesh3D({
        geometry: createBoxGeo(sz, sz * 0.68, sz),
        material: new Material3D({ baseColor: colors[i], roughness: 0.48, metallic: 0.05, extraBits: [inkHatchBit] }),
        castShadow: true,
      });
      cube.position.set(cx, 0.8 + i * 1.65, cz);
      cube.rotation.y = i * 0.35;
      this.view3d.root.addChild(cube);
      if (i === 0) this.sketch.addBox(cx, 0.8, cz, sz, sz * 0.68, sz);
    }

    this.cube2048Top = new Mesh3D({
      geometry: createBoxGeo(1.75, 1.75, 1.75),
      material: new Material3D({ baseColor: 0xa9c8da, roughness: 0.35, metallic: 0.1, passes: { outline: true } }),
      castShadow: true,
    });
    this.cube2048Top.position.set(cx, 5.4, cz);
    this.view3d.root.addChild(this.cube2048Top);

    const sign = new Mesh3D({
      geometry: createBoxGeo(3.2, 0.78, 0.2),
      material: new Material3D({ baseColorTexture: this.tex.sign2048, roughness: 0.4, metallic: 0.1 }),
      castShadow: true,
    });
    sign.position.set(cx, 6.9, cz);
    this.view3d.root.addChild(sign);
    this.sketch.addBox(cx, 6.9, cz, 3.2, 0.78, 0.2);

    const ring = this.createSelectionRing(cx, cz, 6.2, [0.96, 0.62, 0.04, 0.84]);
    this.landmarks.push({ id: 'city-2048', x: cx, z: cz, maxY: 7.4, hitRadius: 6.2, ringMesh: ring });
  }

  private buildTrafficDashCrossing(cx: number, cz: number): void {
    const road = new Mesh3D({
      geometry: createBoxGeo(11.4, 0.14, 5.2),
      material: new Material3D({ baseColorTexture: this.tex.roadAsphalt, roughness: 0.78, metallic: 0.02, extraBits: [inkHatchBit] }),
      receiveShadow: true,
    });
    road.position.set(cx, 0.12, cz);
    this.view3d.root.addChild(road);
    this.sketch.addBox(cx, 0.12, cz, 11.4, 0.14, 5.2);

    this.dashCar = new Mesh3D({
      geometry: createBoxGeo(2.2, 1.0, 1.2),
      material: new Material3D({ baseColor: 0xe7c96d, roughness: 0.45, metallic: 0.08, passes: { outline: true } }),
      castShadow: true,
    });
    this.dashCar.position.set(cx, 0.75, cz);
    this.view3d.root.addChild(this.dashCar);

    const hero = new Mesh3D({
      geometry: createBoxGeo(1.1, 1.25, 1.1),
      material: new Material3D({ baseColor: 0x8ead83, roughness: 0.45, metallic: 0.05, extraBits: [inkHatchBit] }),
      castShadow: true,
    });
    hero.position.set(cx, 0.8, cz + 3.6);
    this.view3d.root.addChild(hero);
    this.sketch.addBox(cx, 0.8, cz + 3.6, 1.1, 1.25, 1.1);

    const sign = new Mesh3D({
      geometry: createBoxGeo(3.2, 0.78, 0.2),
      material: new Material3D({ baseColorTexture: this.tex.signTraffic, roughness: 0.4, metallic: 0.1 }),
      castShadow: true,
    });
    sign.position.set(cx, 4.2, cz - 3.2);
    this.view3d.root.addChild(sign);
    this.sketch.addBox(cx, 4.2, cz - 3.2, 3.2, 0.78, 0.2);

    const ring = this.createSelectionRing(cx, cz, 6.2, [0.2, 0.83, 0.6, 0.84]);
    this.landmarks.push({ id: 'traffic-dash', x: cx, z: cz, maxY: 5.2, hitRadius: 6.2, ringMesh: ring });
  }

  private buildCyberWhackCarnival(cx: number, cz: number): void {
    const stage = new Mesh3D({
      geometry: createBoxGeo(9.6, 0.35, 9.6),
      material: new Material3D({ baseColor: 0xd98b70, roughness: 0.65, metallic: 0.05, extraBits: [inkHatchBit] }),
      receiveShadow: true,
    });
    stage.position.set(cx, 0.2, cz);
    this.view3d.root.addChild(stage);
    this.sketch.addBox(cx, 0.2, cz, 9.6, 0.35, 9.6);

    for (const [dx, dz, col] of [
      [-2.2, -2.2, 0xa9c8da],
      [2.2, -2.2, 0xe7c96d],
      [-2.2, 2.2, 0xefcdbe],
      [2.2, 2.2, 0xa9c8da],
    ] as Array<[number, number, number]>) {
      const bot = new Mesh3D({
        geometry: createCylinderGeo(0.7, 0.75, 1.4, 12, 'y', true),
        material: new Material3D({ baseColor: col, roughness: 0.45, metallic: 0.05, passes: { outline: true }, extraBits: [inkHatchBit] }),
        castShadow: true,
      });
      bot.position.set(cx + dx, 1.05, cz + dz);
      this.view3d.root.addChild(bot);
    }

    this.whackMallet = new Container3D();
    const handle = new Mesh3D({
      geometry: createCylinderGeo(0.14, 0.14, 3.0, 10, 'y', true),
      material: new Material3D({ baseColor: 0xe7c96d, roughness: 0.45, metallic: 0.1, passes: { outline: true } }),
    });
    handle.position.y = 1.5;
    const head = new Mesh3D({
      geometry: createCylinderGeo(0.75, 0.75, 1.8, 14, 'z', true),
      material: new Material3D({ baseColor: 0xc97f67, roughness: 0.45, metallic: 0.1, passes: { outline: true } }),
      castShadow: true,
    });
    head.position.y = 2.9;
    this.whackMallet.addChild(handle);
    this.whackMallet.addChild(head);
    this.whackMallet.position.set(cx, 1.2, cz);
    this.view3d.root.addChild(this.whackMallet);

    const sign = new Mesh3D({
      geometry: createBoxGeo(3.2, 0.78, 0.2),
      material: new Material3D({ baseColorTexture: this.tex.signWhack, roughness: 0.4, metallic: 0.1 }),
      castShadow: true,
    });
    sign.position.set(cx, 5.2, cz - 3.2);
    this.view3d.root.addChild(sign);
    this.sketch.addBox(cx, 5.2, cz - 3.2, 3.2, 0.78, 0.2);

    const ring = this.createSelectionRing(cx, cz, 6.2, [0.98, 0.44, 0.52, 0.84]);
    this.landmarks.push({ id: 'cyber-whack', x: cx, z: cz, maxY: 5.8, hitRadius: 6.2, ringMesh: ring });
  }

  private buildStreetLamps(): void {
    const spots: Array<[number, number]> = [
      [-1.8, -6.5], [-1.8, 6.5], [1.8, -6.5], [1.8, 6.5],
      [-6.5, -1.8], [6.5, -1.8], [-6.5, 1.8], [6.5, 1.8],
      [-18.0, -1.8], [18.0, -1.8], [-18.0, 1.8], [18.0, 1.8],
      [-24.2, -11.5], [24.2, -11.5], [-24.2, 11.5], [24.2, 11.5],
      [-11.5, -23.2], [11.5, -23.2], [-11.5, 23.2], [11.5, 23.2],
    ];
    const poleMat = new Material3D({ baseColor: 0x334155, metallic: 0.65, roughness: 0.35 });
    this.bulbMat = new Material3D({
      baseColor: 0xeee6d2,
      metallic: 0.0,
      roughness: 0.25,
      emissive: { color: 0xffd27d, strength: 0 },
    });

    for (const [x, z] of spots) {
      const pole = new Mesh3D({ geometry: createCylinderGeo(0.05, 0.07, 2.2, 8, 'y', true), material: poleMat, castShadow: true });
      pole.position.set(x, 1.1, z);
      this.view3d.root.addChild(pole);

      const globe = new Mesh3D({ geometry: createSphereGeo(0.14, 10, 8), material: this.bulbMat });
      globe.position.set(x, 2.26, z);
      this.view3d.root.addChild(globe);
    }
  }

  private buildCityTrees(): void {
    const spots: Array<[number, number]> = [
      [-3.5, -3.5], [-3.5, -19.0], [-20.0, -3.8], [-20.0, -19.0],
      [-3.5, 3.8], [-3.5, 19.0], [-20.0, 3.8], [-20.0, 19.0],
      [3.5, -3.5], [20.5, -3.5], [20.5, -19.5], [3.5, -19.5],
      [3.8, 3.8], [20.5, 3.8], [20.5, 19.2], [3.8, 19.2],
      // Central Park & Coastal Boulevard Trees
      [25.5, -17.0], [37.5, -17.0], [25.5, -5.0], [37.5, -5.0],
      [-26.0, -16.5], [-37.0, -16.5], [-26.0, -5.5], [-37.0, -5.5],
      [-25.5, 34.5], [-5.5, 34.5], [17.5, 34.5], [37.5, 34.5],
      [-25.5, -35.5], [-5.5, -35.5], [17.5, -35.5], [37.5, -35.5],
    ];

    const trunkMat = new Material3D({ baseColor: 0xa88a74, metallic: 0.0, roughness: 0.9, passes: { outline: true }, extraBits: [inkHatchBit] });
    const leafMatA = new Material3D({ baseColor: 0x8ead83, metallic: 0.0, roughness: 0.88, passes: { outline: true }, extraBits: [inkHatchBit] });
    const leafMatB = new Material3D({ baseColor: 0x76987a, metallic: 0.0, roughness: 0.85, passes: { outline: true }, extraBits: [inkHatchBit] });

    for (let i = 0; i < spots.length; i++) {
      const [x, z] = spots[i];
      const trunk = new Mesh3D({
        geometry: createCylinderGeo(0.14, 0.2, 1.0, 8, 'y', true),
        material: trunkMat,
        castShadow: true,
      });
      trunk.position.set(x, 0.5, z);
      this.view3d.root.addChild(trunk);

      const canopy1 = new Mesh3D({
        geometry: createSphereGeo(0.76, 12, 10),
        material: i % 2 === 0 ? leafMatA : leafMatB,
        castShadow: true,
      });
      canopy1.position.set(x, 1.45, z);
      this.view3d.root.addChild(canopy1);

      const canopy2 = new Mesh3D({
        geometry: createSphereGeo(0.52, 10, 8),
        material: i % 2 === 0 ? leafMatB : leafMatA,
        castShadow: true,
      });
      canopy2.position.set(x + 0.25, 1.92, z - 0.15);
      this.view3d.root.addChild(canopy2);
    }
  }

  private buildClouds(): void {
    this.cloudMat = new Material3D({ baseColor: 0xfffdf7, metallic: 0.0, roughness: 0.95, passes: { outline: true } });
    const positions: Array<[number, number, number, number]> = [
      [-28, 22.5, -18, 0.45],
      [10, 24.5, -24, 0.35],
      [24, 21.5, 16, 0.5],
      [-40, 21.0, 18, 0.4],
      [0, 25.0, 28, 0.38],
    ];
    for (const [x, y, z, spd] of positions) {
      const g = new Container3D();
      const s1 = new Mesh3D({ geometry: createSphereGeo(1.45, 12, 8), material: this.cloudMat });
      const s2 = new Mesh3D({ geometry: createSphereGeo(1.05, 10, 8), material: this.cloudMat });
      s2.position.set(1.2, -0.1, 0.1);
      const s3 = new Mesh3D({ geometry: createSphereGeo(0.95, 10, 8), material: this.cloudMat });
      s3.position.set(-1.1, -0.15, -0.1);
      g.addChild(s1);
      g.addChild(s2);
      g.addChild(s3);
      g.position.set(x, y, z);
      this.view3d.root.addChild(g);
      this.clouds.push({ mesh: g, speed: spd });
    }
  }

  setNight(night: boolean): void {
    this.nightTarget = night ? 1 : 0;
  }

  private applyNightMix(t: number): void {
    const bgHex = lerpHex(0xf4f0e8, 0x172036, t);
    this.view3d.background = bgHex;
    this.fogCfg.color = bgHex;
    this.app.renderer.background.color = bgHex;

    this.envHemi.skyColor = lerpHex(0xfff8ec, 0x4c6298, t);
    this.envHemi.groundColor = lerpHex(0xe6d9c4, 0x18213a, t);
    this.envHemi.intensity = 1.25 + (0.68 - 1.25) * t;

    this.sun.color = lerpHex(0xfff2dd, 0xa8bcff, t);
    this.sun.intensity = 2.45 + (0.72 - 2.45) * t;

    this.fill.color = lerpHex(0xe2ecfa, 0x3b5284, t);
    this.fill.intensity = 0.88 + (0.45 - 0.88) * t;

    if (this.oceanMat) {
      this.oceanMat.baseColor = lerpHex(0xa9c8da, 0x22385a, t);
    }
    if (this.bulbMat) {
      this.bulbMat.baseColor = lerpHex(0xeee6d2, 0xffe6a8, t);
      if (this.bulbMat.emissive) {
        this.bulbMat.emissive.strength = t * 5.0;
      }
    }
    if (this.cloudMat) {
      this.cloudMat.baseColor = lerpHex(0xfffdf7, 0x3b4a6e, t);
    }
    this.sketchLineMat.baseColor = lerpHex(0x292929, 0xa9bee6, t);
    this.sketchLineMat.alpha = 0.72 + (0.36 - 0.72) * t;
  }

  orbitBy(deltaX: number, deltaY: number): void {
    this.tourAutoRotate = false;
    this.targetYaw -= deltaX * 0.0065;
    this.targetPitch = Math.max(0.24, Math.min(1.22, this.targetPitch + deltaY * 0.005));
  }

  zoomBy(delta: number): void {
    this.targetDist = Math.max(14, Math.min(95, this.targetDist + delta * 0.03));
  }

  zoomByFactor(factor: number): void {
    this.targetDist = Math.max(14, Math.min(95, this.targetDist * factor));
  }

  panKeyboard(fwd: number, yawDelta: number, dt: number): void {
    if (fwd !== 0) {
      this.followVehicleId = null;
      this.focusZoomId = null;
      this.tourAutoRotate = false;
      const fx = -Math.sin(this.orbitYaw);
      const fz = -Math.cos(this.orbitYaw);
      const speed = Math.max(16, this.orbitDist * 0.45) * dt * fwd;
      this.targetLook.x = Math.max(-58, Math.min(46, this.targetLook.x + fx * speed));
      this.targetLook.z = Math.max(-46, Math.min(46, this.targetLook.z + fz * speed));
    }
    if (yawDelta !== 0) {
      this.tourAutoRotate = false;
      this.targetYaw += yawDelta * dt * 1.1;
    }
  }

  resetCamera(): void {
    this.focusZoomId = null;
    this.selectedId = null;
    this.tourAutoRotate = false;
    this.followVehicleId = null;
    this.targetLook.set(-3.0, 1.5, 0.0);
    this.targetDist = 60.0;
    this.targetPitch = 0.58;
    this.targetYaw = -0.52;
  }

  focusOnLandmark(
    id: CityLandmarkId | null,
    opts?: { tour?: boolean; offsetForPanel?: boolean },
  ): void {
    this.focusZoomId = id;
    this.selectedId = id;
    this.followVehicleId = null;
    if (!id) {
      this.tourAutoRotate = false;
      this.targetLook.set(-3.0, 1.5, 0.0);
      this.targetDist = 60.0;
      this.targetPitch = 0.58;
      return;
    }
    const lm = this.landmarks.find((l) => l.id === id);
    if (!lm) return;
    this.tourAutoRotate = Boolean(opts?.tour);
    const offset = opts?.offsetForPanel ? 2.6 : 0;
    const rx = Math.cos(this.targetYaw) * offset;
    const rz = -Math.sin(this.targetYaw) * offset;
    this.targetLook.set(lm.x + rx, 1.2, lm.z + rz);
    this.targetDist = opts?.tour ? 16.0 : 21.0;
    this.targetPitch = opts?.tour ? 0.48 : 0.56;
  }

  setTourAutoRotate(on: boolean): void {
    this.tourAutoRotate = on;
  }

  setHoveredLandmark(id: CityLandmarkId | null): void {
    this.hoveredId = id;
  }

  setSelectedLandmark(id: CityLandmarkId | null): void {
    this.selectedId = id;
  }

  setHighlightedIds(ids: CityLandmarkId[] | null): void {
    this.highlightedIds = ids ? new Set(ids) : null;
  }

  getLandmarkScreenPositions(): LandmarkScreenPos[] {
    const out: LandmarkScreenPos[] = [];
    for (const lm of this.landmarks) {
      const p = this.view3d.worldToScreen({ x: lm.x, y: lm.maxY + 1.15, z: lm.z }, this.screenOut);
      if (!p) {
        out.push({ id: lm.id, x: 0, y: 0, visible: false });
      } else {
        out.push({ id: lm.id, x: p.x, y: p.y, visible: true });
      }
    }
    return out;
  }

  private getAllVehicles(): LoopVehicle[] {
    return [...this.streetVehicles, ...this.trackRacers];
  }

  getNextVehicleId(currentId: string | null): string | null {
    const all = this.getAllVehicles();
    if (!all.length) return null;
    if (!currentId) return all[0].id;
    const idx = all.findIndex((v) => v.id === currentId);
    return all[(idx + 1) % all.length].id;
  }

  selectVehicle(id: string | null): void {
    this.selectedVehicleId = id;
    if (!id) {
      this.followVehicleId = null;
      if (this.vehicleRingMesh) this.vehicleRingMesh.visible = false;
      return;
    }
    if (this.vehicleRingMesh) this.vehicleRingMesh.visible = true;
  }

  setFollowVehicle(id: string | null): void {
    this.followVehicleId = id;
    if (id) {
      this.focusZoomId = null;
      this.tourAutoRotate = false;
      this.targetDist = Math.min(this.targetDist, 22);
      this.targetPitch = Math.min(this.targetPitch, 0.58);
    }
  }

  getVehicleTelemetry(id: string): CityVehicleTelemetry | null {
    const v = this.getAllVehicles().find((item) => item.id === id);
    if (!v) return null;
    const speedFactor = Math.abs(v.speed);
    const speedKmh = v.isRacer
      ? Math.round(105 + speedFactor * 320)
      : Math.round(28 + speedFactor * 520);
    return {
      id: v.id,
      kind: v.kind,
      name: v.name,
      sub: v.sub,
      plate: v.plate,
      plateType: v.plateType,
      fuel: v.fuel,
      cap: v.cap,
      occ: v.occ,
      route: v.route,
      road: describeRoadAt(v.worldX, v.worldZ, v.isRacer),
      status: v.isRacer ? 'Racing' : 'Moving',
      statusCls: '',
      speedKmh,
      maxKmh: v.maxKmh,
      distanceMeters: Math.round(v.distanceMeters),
    };
  }

  pickAt(clientX: number, clientY: number): CityPickResult {
    const ray = this.getRay(clientX, clientY);
    if (!ray) return null;

    let bestVehicle: { id: string; t: number } | null = null;
    for (const v of this.getAllVehicles()) {
      for (const yTest of [0.35, 0.85]) {
        if (Math.abs(ray.dy) < 1e-5) continue;
        const t = (yTest - ray.oy) / ray.dy;
        if (t <= 0) continue;
        const hx = ray.ox + ray.dx * t;
        const hz = ray.oz + ray.dz * t;
        const d = Math.hypot(hx - v.worldX, hz - v.worldZ);
        if (d <= 1.35 && (!bestVehicle || t < bestVehicle.t)) {
          bestVehicle = { id: v.id, t };
        }
      }
    }
    if (bestVehicle) {
      return { type: 'vehicle', id: bestVehicle.id };
    }

    const lm = this.pickLandmarkAt(clientX, clientY);
    return lm ? { type: 'landmark', id: lm } : null;
  }

  pickLandmarkAt(clientX: number, clientY: number): CityLandmarkId | null {
    const ray = this.getRay(clientX, clientY);
    if (!ray) return null;

    let best: { id: CityLandmarkId; t: number } | null = null;
    for (const lm of this.landmarks) {
      for (const yTest of [0.5, 2.0, 3.6, 5.2]) {
        if (yTest > lm.maxY || Math.abs(ray.dy) < 1e-5) continue;
        const t = (yTest - ray.oy) / ray.dy;
        if (t <= 0) continue;
        const hx = ray.ox + ray.dx * t;
        const hz = ray.oz + ray.dz * t;
        const d = Math.hypot(hx - lm.x, hz - lm.z);
        if (d <= lm.hitRadius && (!best || t < best.t)) {
          best = { id: lm.id, t };
        }
      }
    }
    return best ? best.id : null;
  }

  private getRay(clientX: number, clientY: number): { ox: number; oy: number; oz: number; dx: number; dy: number; dz: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;
    const aspect = rect.width / rect.height;

    const fx = this.lookTarget.x - this.camPos.x;
    const fy = this.lookTarget.y - this.camPos.y;
    const fz = this.lookTarget.z - this.camPos.z;
    const fLen = Math.hypot(fx, fy, fz) || 1;
    const forwardX = fx / fLen;
    const forwardY = fy / fLen;
    const forwardZ = fz / fLen;

    let rx = -forwardZ;
    let rz = forwardX;
    const rLen = Math.hypot(rx, rz) || 1;
    rx /= rLen;
    rz /= rLen;

    const ux = -rz * forwardY;
    const uy = rz * forwardX - rx * forwardZ;
    const uz = rx * forwardY;

    const halfH = Math.tan((this.camFov * Math.PI) / 360);
    const halfW = halfH * aspect;

    const dx = forwardX + rx * (ndcX * halfW) + ux * (ndcY * halfH);
    const dy = forwardY + uy * (ndcY * halfH);
    const dz = forwardZ + rz * (ndcX * halfW) + uz * (ndcY * halfH);

    return { ox: this.camPos.x, oy: this.camPos.y, oz: this.camPos.z, dx, dy, dz };
  }

  private updateCamera(dt: number): void {
    const alpha = 1 - Math.exp(-dt * 7);
    this.orbitYaw += (this.targetYaw - this.orbitYaw) * alpha;
    this.orbitPitch += (this.targetPitch - this.orbitPitch) * alpha;
    this.orbitDist += (this.targetDist - this.orbitDist) * alpha;

    this.lookTarget.x += (this.targetLook.x - this.lookTarget.x) * alpha;
    this.lookTarget.y += (this.targetLook.y - this.lookTarget.y) * alpha;
    this.lookTarget.z += (this.targetLook.z - this.lookTarget.z) * alpha;

    const horiz = Math.cos(this.orbitPitch) * this.orbitDist;
    const vert = Math.sin(this.orbitPitch) * this.orbitDist;
    this.camPos.set(
      this.lookTarget.x + Math.sin(this.orbitYaw) * horiz,
      this.lookTarget.y + vert,
      this.lookTarget.z + Math.cos(this.orbitYaw) * horiz,
    );

    this.view3d.camera.fov = this.camFov;
    this.view3d.camera.near = 0.4;
    this.view3d.camera.far = 280;
    this.view3d.camera.position.copyFrom(this.camPos);
    this.view3d.camera.lookAt(this.lookTarget);
  }

  private update(dt: number): void {
    this.elapsed += dt;

    if (Math.abs(this.nightMix - this.nightTarget) > 0.001) {
      const step = Math.min(1, dt * 2.8);
      this.nightMix += (this.nightTarget - this.nightMix) * step;
      if (Math.abs(this.nightMix - this.nightTarget) < 0.002) {
        this.nightMix = this.nightTarget;
      }
      this.applyNightMix(this.nightMix);
    }

    if (this.tourAutoRotate) {
      this.targetYaw += dt * 0.32;
    } else if (!this.focusZoomId && !this.followVehicleId) {
      this.targetYaw += dt * 0.018;
    }

    for (const r of this.trackRacers) {
      r.progress = (r.progress + r.speed * dt) % 1;
      const pose = sampleLoop(r.loop, r.progress, r.laneOffset);
      r.mesh.position.set(pose.x, 0.0, pose.z);
      _q.setFromAxisAngle(_yAxis, pose.yaw);
      r.mesh.quaternion.copyFrom(_q);
      r.worldX = TRACK_X - LOOP_CX * TRACK_SCALE + pose.x * TRACK_SCALE;
      r.worldZ = TRACK_Z - LOOP_CZ * TRACK_SCALE + pose.z * TRACK_SCALE;
      r.distanceMeters += Math.abs(r.speed) * 42 * dt;
    }

    for (const c of this.streetVehicles) {
      c.progress = (c.progress + c.speed * dt + 1) % 1;
      const pose = sampleLoop(c.loop, c.progress, c.laneOffset);
      c.mesh.position.set(pose.x, 0.06, pose.z);
      const yaw = c.speed >= 0 ? pose.yaw : pose.yaw + Math.PI;
      _q.setFromAxisAngle(_yAxis, yaw);
      c.mesh.quaternion.copyFrom(_q);
      c.worldX = pose.x;
      c.worldZ = pose.z;
      c.distanceMeters += Math.abs(c.speed) * 210 * dt;
    }

    if (this.selectedVehicleId && this.vehicleRingMesh) {
      const sel = this.getAllVehicles().find((v) => v.id === this.selectedVehicleId);
      if (sel) {
        this.vehicleRingMesh.visible = true;
        this.vehicleRingMesh.position.set(sel.worldX, 0.14, sel.worldZ);
        const pulse = 1.0 + Math.sin(this.elapsed * 5) * 0.12;
        this.vehicleRingMesh.scale.set(pulse, 1, pulse);
        if (this.followVehicleId === sel.id) {
          this.targetLook.set(sel.worldX, 0.8, sel.worldZ);
        }
      }
    }

    this.updateCamera(dt);

    if (this.pencilEmblem) {
      this.pencilEmblem.position.y = 4.55 + Math.sin(this.elapsed * 2.2) * 0.22;
      this.pencilEmblem.rotation.y = this.elapsed * 0.9;
    }
    if (this.flagMesh) {
      this.flagMesh.rotation.y = Math.sin(this.elapsed * 4.0) * 0.22;
    }
    if (this.lighthouseBeam) {
      const a = this.elapsed * 0.85;
      this.lighthouseBeam.rotation.set(0, a, 0);
      this.lighthouseBeam.position.set(Math.sin(a) * 4.5, 4.75, Math.cos(a) * 4.5);
    }
    if (this.seaMonsterPivot) {
      this.seaMonsterPivot.rotation.y = this.elapsed * 0.35;
    }
    if (this.clumsyBird3D) {
      this.clumsyBird3D.position.y = 3.6 + Math.sin(this.elapsed * 3.4) * 0.55;
      this.clumsyBird3D.rotation.z = Math.sin(this.elapsed * 3.4) * 0.22;
      if (this.clumsyBirdWing) {
        this.clumsyBirdWing.rotation.x = Math.sin(this.elapsed * 14) * 0.65;
      }
    }
    if (this.hoopsBall) {
      const bounce = Math.abs(Math.sin(this.elapsed * 3.2));
      this.hoopsBall.position.y = 0.6 + bounce * 2.2;
      this.hoopsBall.rotation.x = this.elapsed * 2.4;
    }
    if (this.snakePivot) {
      this.snakePivot.rotation.y = this.elapsed * 1.1;
    }
    if (this.brickPaddle && this.brickBall) {
      const px = Math.sin(this.elapsed * 2.1) * 2.6;
      this.brickPaddle.position.x = -31.5 + px;
      this.brickBall.position.x = -31.5 + Math.sin(this.elapsed * 2.6) * 2.4;
      this.brickBall.position.z = 11.2 + Math.cos(this.elapsed * 3.2) * 2.2;
      this.brickBall.position.y = 0.8 + Math.abs(Math.sin(this.elapsed * 3.2)) * 0.8;
    }
    if (this.astroRocket) {
      this.astroRocket.position.y = 0.45 + Math.abs(Math.sin(this.elapsed * 1.9)) * 0.8;
      this.astroRocket.rotation.y = this.elapsed * 0.6;
    }
    if (this.cube2048Top) {
      this.cube2048Top.rotation.y = this.elapsed * 0.9;
      this.cube2048Top.position.y = 5.4 + Math.sin(this.elapsed * 2.4) * 0.35;
    }
    if (this.dashCar) {
      this.dashCar.position.x = -31.5 + Math.sin(this.elapsed * 2.3) * 3.6;
    }
    if (this.whackMallet) {
      this.whackMallet.rotation.z = Math.sin(this.elapsed * 4.2) * 0.45;
    }

    if (this.clawGroup) {
      this.clawGroup.position.x = Math.sin(this.elapsed * 1.1) * 1.3;
    }
    for (const b of this.bouncingBalls) {
      const bounce = Math.abs(Math.sin(this.elapsed * 2.8 + b.phase));
      b.root.position.y = b.baseY + bounce * b.amp;
      const squish = bounce < 0.15 ? 1.12 : 1.0;
      b.root.scale.set(squish, 1 / squish, squish);
    }

    for (const cl of this.clouds) {
      cl.mesh.position.x += cl.speed * dt;
      if (cl.mesh.position.x > 52) cl.mesh.position.x = -56;
    }

    for (const lm of this.landmarks) {
      const active =
        this.hoveredId === lm.id ||
        this.selectedId === lm.id ||
        this.focusZoomId === lm.id ||
        (this.highlightedIds ? this.highlightedIds.has(lm.id) : false);
      const s = active ? 1.08 + Math.sin(this.elapsed * 7) * 0.045 : 1.0 + Math.sin(this.elapsed * 2.5) * 0.015;
      lm.ringMesh.scale.set(s, 1, s);
    }
  }

  destroy(): void {
    this.disposed = true;
    this.app.destroy(false, { children: true });
  }
}
