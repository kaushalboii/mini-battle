import { Container3D, DirectionalLight, FlatMaterial, Material3D, Mesh3D, Model3D, Quaternion, Vector3, View3D } from '@pixi/3d';
import { Application, Assets } from 'pixi.js';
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

export type CityLandmarkId = 'school-days' | 'racing' | 'ball-guys' | 'last-light';

export interface LandmarkProjection {
  id: CityLandmarkId;
  screenX: number;
  screenY: number;
  visible: boolean;
  hovered: boolean;
}

interface LandmarkDef {
  id: CityLandmarkId;
  x: number;
  z: number;
  labelY: number;
  maxY: number;
  hitRadius: number;
  ringMesh: Mesh3D;
}

interface LoopVehicle {
  mesh: Container3D;
  progress: number;
  speed: number;
  laneOffset: number;
}

interface BouncingBall {
  root: Container3D;
  baseY: number;
  phase: number;
  amp: number;
}

// 4-Quadrant City Layout inside 54m x 52m city island (Perimeter Ring Road at X=+-24, Z=+-23)
const SCHOOL_X = -12.0;
const SCHOOL_Z = -11.5;

const TRACK_X = 12.6;
const TRACK_Z = 11.4;
const TRACK_SCALE = 0.44;
const CELL_RAW = 9.99;

const BALLS_X = -12.0;
const BALLS_Z = 11.4;

const LIGHTHOUSE_X = -35.5;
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

/**
 * Closed rectangular perimeter boulevard loop around the city blocks (X = +-24, Z = +-23)
 * so street traffic drives smoothly around the city without ever teleporting!
 */
function buildCityRingLoopPoints(): Array<{ x: number; z: number }> {
  const pts: Array<{ x: number; z: number }> = [];
  const X = 24.0;
  const Z = 23.0;
  const R = 2.0;

  const pushLine = (x0: number, z0: number, x1: number, z1: number, steps = 12) => {
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      pts.push({ x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t });
    }
  };
  const pushArc = (cx: number, cz: number, a0: number, a1: number, steps = 5) => {
    for (let i = 0; i < steps; i++) {
      const a = a0 + ((a1 - a0) * i) / steps;
      pts.push({ x: cx + Math.cos(a) * R, z: cz + Math.sin(a) * R });
    }
  };

  pushLine(X, -Z + R, X, Z - R);
  pushArc(X - R, Z - R, 0, Math.PI * 0.5);
  pushLine(X - R, Z, -X + R, Z);
  pushArc(-X + R, Z - R, Math.PI * 0.5, Math.PI);
  pushLine(-X, Z - R, -X, -Z + R);
  pushArc(-X + R, -Z + R, Math.PI, Math.PI * 1.5);
  pushLine(-X + R, -Z, X - R, -Z);
  pushArc(X - R, -Z + R, Math.PI * 1.5, Math.PI * 2);

  return pts;
}

const EXACT_CIRCUIT_POINTS = buildExactCircuitPoints();
const CITY_RING_POINTS = buildCityRingLoopPoints();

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

export class CityHub3D {
  app: Application;
  view3d: View3D;
  canvas: HTMLCanvasElement;
  private tex: CityTextureSet;

  private landmarks: LandmarkDef[] = [];
  private hoveredId: CityLandmarkId | null = null;
  private focusZoomId: CityLandmarkId | null = null;

  private schoolRoot = new Container3D();
  private trackRoot = new Container3D();
  private trafficRoot = new Container3D();
  private lighthouseRoot = new Container3D();

  private pencilEmblem!: Container3D;
  private flagMesh!: Mesh3D;
  private clawGroup!: Container3D;
  private lighthouseBeam!: Mesh3D;
  private seaMonsterPivot: Container3D | null = null;

  private streetVehicles: LoopVehicle[] = [];
  private trackRacers: LoopVehicle[] = [];
  private bouncingBalls: BouncingBall[] = [];
  private clouds: Array<{ mesh: Container3D; speed: number }> = [];

  private orbitYaw = -0.46;
  private orbitPitch = 0.62;
  private orbitDist = 38.0;
  private targetYaw = -0.46;
  private targetPitch = 0.62;
  private targetDist = 38.0;
  private lookTarget = new Vector3(-2.5, 1.0, 0.0);
  private targetLook = new Vector3(-2.5, 1.0, 0.0);
  private camPos = new Vector3();
  private camFov = 45;
  private elapsed = 0;
  private disposed = false;

  private onProjections?: (items: LandmarkProjection[]) => void;
  private onAssetsReady?: (ready: boolean, label: string) => void;

  private constructor(
    app: Application,
    view3d: View3D,
    canvas: HTMLCanvasElement,
    tex: CityTextureSet,
    onProjections?: (items: LandmarkProjection[]) => void,
    onAssetsReady?: (ready: boolean, label: string) => void,
  ) {
    this.app = app;
    this.view3d = view3d;
    this.canvas = canvas;
    this.tex = tex;
    this.onProjections = onProjections;
    this.onAssetsReady = onAssetsReady;
  }

  static async create(
    canvas: HTMLCanvasElement,
    onProjections?: (items: LandmarkProjection[]) => void,
    onAssetsReady?: (ready: boolean, label: string) => void,
  ): Promise<CityHub3D> {
    const app = new Application();
    await app.init({
      canvas,
      resizeTo: window,
      preference: rendererPreference,
      backgroundColor: 0xb7d5eb,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });

    const view3d = new View3D({
      autoResize: true,
      shadowQuality: 'medium',
      toneMapping: 'aces',
      exposure: 1.06,
      environment: {
        skyColor: 0xfff5e4,
        groundColor: 0x5c7f4a,
        intensity: 1.15,
      },
      background: 0xb7d5eb,
      fog: { type: 'linear', color: 0xcbe1f0, near: 68, far: 145 },
    });
    app.stage.addChild(view3d);

    const sun = new DirectionalLight({
      color: 0xfff1d6,
      intensity: 2.35,
      castShadow: true,
      shadow: {
        bias: 0.0007,
        normalBias: 0.04,
        maxDistance: 62,
        cascades: 2,
        lambda: 0.6,
      },
    });
    sun.position.set(24, 30, -16);
    sun.lookAt({ x: 0, y: 0, z: 0 });
    view3d.root.addChild(sun);

    const fill = new DirectionalLight({
      color: 0xdbeafe,
      intensity: 0.85,
      castShadow: false,
    });
    fill.position.set(-22, 18, 20);
    fill.lookAt({ x: 0, y: 0, z: 0 });
    view3d.root.addChild(fill);

    const tex = createCityTextures();
    const city = new CityHub3D(app, view3d, canvas, tex, onProjections, onAssetsReady);
    city.buildCityBase();
    city.updateCamera(1);

    app.ticker.add(() => {
      const dt = Math.min(app.ticker.deltaMS / 1000, 1 / 30);
      city.update(dt);
    });

    void city.loadRealGameDistricts();

    return city;
  }

  private buildCityBase(): void {
    const root = this.view3d.root;

    // Ocean & Harbor Seawall Base (55 x 53 island centered at 0, 0)
    const ocean = new Mesh3D({
      geometry: createBoxGeo(210, 0.4, 210),
      material: new Material3D({ baseColor: 0x3b9cd9, metallic: 0.12, roughness: 0.25 }),
      receiveShadow: true,
    });
    ocean.position.set(-5, -0.55, 0);
    root.addChild(ocean);

    const seawallMat = new Material3D({ baseColorTexture: this.tex.plazaStone, roughness: 0.85, metallic: 0.0 });
    const seawall = new Mesh3D({ geometry: createBoxGeo(55.4, 0.65, 53.4), material: seawallMat, receiveShadow: true });
    seawall.position.set(0, -0.32, 0);
    root.addChild(seawall);

    const grassMat = new Material3D({ baseColorTexture: this.tex.grassTurf, roughness: 0.92, metallic: 0.0 });
    const grass = new Mesh3D({ geometry: createBoxGeo(54, 0.12, 52), material: grassMat, receiveShadow: true });
    grass.position.set(0, -0.02, 0);
    root.addChild(grass);

    // Sidewalks & Streets: Central Crossroads (X=0, Z=0) + Outer Ring Boulevard (X=+-24, Z=+-23)
    const asphaltMat = new Material3D({ baseColorTexture: this.tex.roadAsphalt, roughness: 0.78, metallic: 0.05 });

    // Sidewalk strips
    const walkNS = new Mesh3D({ geometry: createBoxGeo(4.2, 0.04, 49.6), material: seawallMat, receiveShadow: true });
    walkNS.position.set(0, 0.04, 0);
    const walkEW = new Mesh3D({ geometry: createBoxGeo(51.6, 0.04, 4.2), material: seawallMat, receiveShadow: true });
    walkEW.position.set(0, 0.04, 0);
    root.addChild(walkNS);
    root.addChild(walkEW);

    // Central cross-boulevards
    const roadNS = new Mesh3D({ geometry: createBoxGeo(2.8, 0.055, 48.6), material: asphaltMat, receiveShadow: true });
    roadNS.position.set(0, 0.05, 0);
    const roadEW = new Mesh3D({ geometry: createBoxGeo(50.6, 0.055, 2.8), material: asphaltMat, receiveShadow: true });
    roadEW.position.set(0, 0.05, 0);
    root.addChild(roadNS);
    root.addChild(roadEW);

    // Outer Ring Boulevard (completely framing the 4 city blocks!)
    const ringN = new Mesh3D({ geometry: createBoxGeo(51.2, 0.055, 2.6), material: asphaltMat, receiveShadow: true });
    ringN.position.set(0, 0.05, -23.0);
    const ringS = new Mesh3D({ geometry: createBoxGeo(51.2, 0.055, 2.6), material: asphaltMat, receiveShadow: true });
    ringS.position.set(0, 0.05, 23.0);
    const ringW = new Mesh3D({ geometry: createBoxGeo(2.6, 0.055, 48.6), material: asphaltMat, receiveShadow: true });
    ringW.position.set(-24.0, 0.05, 0);
    const ringE = new Mesh3D({ geometry: createBoxGeo(2.6, 0.055, 48.6), material: asphaltMat, receiveShadow: true });
    ringE.position.set(24.0, 0.05, 0);
    root.addChild(ringN);
    root.addChild(ringS);
    root.addChild(ringW);
    root.addChild(ringE);

    // Road lane dashes & 4-way zebra crosswalks at (0, 0)
    const stripeMat = new FlatMaterial({ baseColor: [0.98, 0.85, 0.3, 0.9] });
    setPolygonOffset(stripeMat, -2);
    for (let z = -20; z <= 20; z += 2.4) {
      if (Math.abs(z) < 3.8) continue;
      const s = new Mesh3D({ geometry: createBoxGeo(0.14, 0.01, 1.0), material: stripeMat });
      s.position.set(0, 0.082, z);
      root.addChild(s);
    }
    for (let x = -21; x <= 21; x += 2.4) {
      if (Math.abs(x) < 3.8) continue;
      const s = new Mesh3D({ geometry: createBoxGeo(1.0, 0.01, 0.14), material: stripeMat });
      s.position.set(x, 0.082, 0);
      root.addChild(s);
    }

    const whiteMat = new FlatMaterial({ baseColor: [0.96, 0.96, 0.96, 0.9] });
    setPolygonOffset(whiteMat, -2);
    for (let i = -3; i <= 3; i++) {
      // North & South crosswalks
      const cwN = new Mesh3D({ geometry: createBoxGeo(0.24, 0.01, 0.9), material: whiteMat });
      cwN.position.set(i * 0.36, 0.082, -2.2);
      const cwS = new Mesh3D({ geometry: createBoxGeo(0.24, 0.01, 0.9), material: whiteMat });
      cwS.position.set(i * 0.36, 0.082, 2.2);
      // East & West crosswalks
      const cwE = new Mesh3D({ geometry: createBoxGeo(0.9, 0.01, 0.24), material: whiteMat });
      cwE.position.set(2.2, 0.082, i * 0.36);
      const cwW = new Mesh3D({ geometry: createBoxGeo(0.9, 0.01, 0.24), material: whiteMat });
      cwW.position.set(-2.2, 0.082, i * 0.36);
      root.addChild(cwN);
      root.addChild(cwS);
      root.addChild(cwE);
      root.addChild(cwW);
    }

    // Central Clock Tower Plaza & Traffic Signals
    const plaza = new Mesh3D({ geometry: createCylinderGeo(3.4, 3.5, 0.12, 28, 'y', true), material: seawallMat, receiveShadow: true });
    plaza.position.set(0, 0.08, 0);
    root.addChild(plaza);
    this.buildClockTower(0, 0);
    this.buildTrafficSignals();

    // Quadrant 1 (NW): School Campus
    this.buildSchoolCourtyard(SCHOOL_X, SCHOOL_Z);
    root.addChild(this.schoolRoot);

    // Quadrant 2 (SE): Grand Prix Circuit + Supported Entrance Gantry Gate
    this.trackRoot.position.set(
      TRACK_X - LOOP_CX * TRACK_SCALE,
      0.06,
      TRACK_Z - LOOP_CZ * TRACK_SCALE,
    );
    this.trackRoot.scale.set(TRACK_SCALE, TRACK_SCALE, TRACK_SCALE);
    root.addChild(this.trackRoot);
    this.buildTrackEntranceGate();
    const trackRing = this.createSelectionRing(TRACK_X, TRACK_Z, 8.8, [0.22, 0.74, 0.98, 0.85]);
    this.landmarks.push({
      id: 'racing',
      x: TRACK_X,
      z: TRACK_Z,
      labelY: 3.8,
      maxY: 4.5,
      hitRadius: 8.8,
      ringMesh: trackRing,
    });

    // Quadrant 3 (SW): Ball Guys Toy Dome
    this.buildBallGuysArena(BALLS_X, BALLS_Z);

    // Quadrant 4 (NE): Real Multi-Block City Skyline & Park
    this.buildNEDowntownDistrict();

    // West Harbor Pier, Marina Sailboat & Last Light Lighthouse Island
    this.buildLastLightIsland(LIGHTHOUSE_X, LIGHTHOUSE_Z);
    root.addChild(this.lighthouseRoot);

    this.buildStreetLamps();
    this.buildCityTrees();
    this.buildClouds();
    root.addChild(this.trafficRoot);
  }

  private async loadRealGameDistricts(): Promise<void> {
    this.onAssetsReady?.(false, 'Loading 3D models (Classroom, Track & Sea Beasts)...');

    try {
      const classroomGltf = await Assets.load('./models/school_classroom.glb');
      if (this.disposed) return;

      const classroom = new Model3D({
        source: classroomGltf,
        castShadow: true,
        receiveShadow: true,
      });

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
      // Courtyard stands even if GLB fails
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
          tent.position.set(4.5, -0.4, -3.2);
          pivot.addChild(tent);
        }
        if (eelSrc) {
          const eel = new Model3D({ source: eelSrc as any, castShadow: true });
          eel.scale.set(0.75, 0.75, 0.75);
          eel.position.set(-4.6, -0.1, 2.5);
          pivot.addChild(eel);
        }
        this.lighthouseRoot.addChild(pivot);
        this.seaMonsterPivot = pivot;
      }
    } catch {
      // Optional sea monster preview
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
      racerKeys.forEach((rk, idx) => {
        if (!sources[rk]) return;
        const truck = new Model3D({ source: sources[rk] as any, castShadow: true, receiveShadow: true });
        truck.scale.set(0.55, 0.55, 0.55);
        this.trackRoot.addChild(truck);
        this.trackRacers.push({
          mesh: truck,
          progress: idx / racerKeys.length,
          speed: 0.13 + idx * 0.015,
          laneOffset: (idx - 1) * 0.85,
        });
      });

      // Street vehicles cruise smoothly around the closed Outer City Ring Boulevard!
      const ringKeys = ['vehicle-truck-green', 'vehicle-truck-red', 'vehicle-truck-yellow', 'vehicle-truck-purple'];
      ringKeys.forEach((rk, idx) => {
        if (!sources[rk]) return;
        const car = new Model3D({ source: sources[rk] as any, castShadow: true });
        car.scale.set(0.32, 0.32, 0.32);
        this.trafficRoot.addChild(car);
        this.streetVehicles.push({
          mesh: car,
          progress: idx / ringKeys.length,
          speed: idx % 2 === 0 ? 0.042 : -0.038,
          laneOffset: idx % 2 === 0 ? 0.65 : -0.65,
        });
      });
    } catch {
      // Ignore optional CDN hiccup
    }

    if (!this.disposed) {
      this.onAssetsReady?.(true, '3D Interactive City · 4 Live Districts');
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
    const m = new Model3D({
      source: source as any,
      castShadow: true,
      receiveShadow: true,
    });
    m.position.set(x, y, z);
    _q.setFromAxisAngle(_yAxis, yawRad);
    m.quaternion.copyFrom(_q);
    parent.addChild(m);
    return m;
  }

  private buildClockTower(x: number, z: number): void {
    const group = new Container3D();
    group.position.set(x, 0.14, z);

    const brickMat = new Material3D({ baseColorTexture: this.tex.brickSchool, roughness: 0.72, metallic: 0.0 });
    const stoneMat = new Material3D({ baseColorTexture: this.tex.plazaStone, roughness: 0.7, metallic: 0.0 });
    const roofMat = new Material3D({ baseColorTexture: this.tex.roofTiles, roughness: 0.6, metallic: 0.05 });
    const dialMat = new Material3D({ baseColorTexture: this.tex.clockDial, roughness: 0.35, metallic: 0.0 });

    const base = new Mesh3D({ geometry: createBoxGeo(1.7, 0.65, 1.7), material: stoneMat, castShadow: true, receiveShadow: true });
    base.position.y = 0.325;
    group.addChild(base);

    const shaft = new Mesh3D({ geometry: createBoxGeo(1.1, 3.0, 1.1), material: brickMat, castShadow: true });
    shaft.position.y = 2.15;
    group.addChild(shaft);

    const dial = new Mesh3D({ geometry: createBoxGeo(0.82, 0.82, 1.16), material: dialMat });
    dial.position.y = 3.1;
    group.addChild(dial);

    const spire = new Mesh3D({ geometry: createCylinderGeo(0.03, 0.88, 1.45, 4, 'y', true, true), material: roofMat, castShadow: true });
    spire.position.y = 4.35;
    spire.rotation.set(0, Math.PI * 0.25, 0);
    group.addChild(spire);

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

      const lamp = new Mesh3D({
        geometry: createSphereGeo(0.09, 8, 6),
        material: isGreen ? greenMat : redMat,
      });
      lamp.position.set(sx, 1.95, sz);
      this.view3d.root.addChild(lamp);
    }
  }

  private buildTrackEntranceGate(): void {
    // Supported steel gantry arch at the west/trackside entrance facing the city!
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

    const trackSign = new Mesh3D({
      geometry: createBoxGeo(0.22, 0.85, 3.4),
      material: new Material3D({ baseColorTexture: this.tex.signTrack, roughness: 0.4, metallic: 0.1 }),
      castShadow: true,
    });
    trackSign.position.set(gx, 3.15, gz);
    this.view3d.root.addChild(trackSign);
  }

  private createSelectionRing(x: number, z: number, radius: number, color: [number, number, number, number]): Mesh3D {
    const mat = new FlatMaterial({ baseColor: color, alphaMode: 'blend', doubleSided: true });
    setPolygonOffset(mat, -3);
    const ring = new Mesh3D({
      geometry: createDiscGeo(radius * 0.91, radius, 48),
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

    const stoneMat = new Material3D({ baseColorTexture: this.tex.plazaStone, roughness: 0.85, metallic: 0.0 });
    const brickMat = new Material3D({ baseColorTexture: this.tex.brickSchool, roughness: 0.72, metallic: 0.0 });
    const roofMat = new Material3D({ baseColorTexture: this.tex.roofTiles, roughness: 0.62, metallic: 0.05 });
    const trimMat = new Material3D({ baseColor: 0xf3ead8, roughness: 0.6, metallic: 0.0 });

    const yard = new Mesh3D({ geometry: createBoxGeo(12.0, 0.1, 12.6), material: stoneMat, receiveShadow: true });
    yard.position.y = 0.06;
    group.addChild(yard);

    const shellW = 9.75;
    const shellD = 10.0;
    const wallH = 2.86;
    const wallT = 0.2;

    const backWall = new Mesh3D({ geometry: createBoxGeo(shellW, wallH, wallT), material: brickMat, castShadow: true, receiveShadow: true });
    backWall.position.set(0, wallH * 0.5 + 0.1, -shellD * 0.5);
    group.addChild(backWall);

    const leftWall = new Mesh3D({ geometry: createBoxGeo(wallT, wallH, shellD), material: brickMat, castShadow: true, receiveShadow: true });
    leftWall.position.set(-shellW * 0.5, wallH * 0.5 + 0.1, 0);
    group.addChild(leftWall);

    // Right wall (+X) has lower sill + piers so classroom's real glass Pencere windows shine through!
    const rightSill = new Mesh3D({ geometry: createBoxGeo(wallT, 1.0, shellD), material: brickMat, castShadow: true });
    rightSill.position.set(shellW * 0.5, 0.6, 0);
    const rightLintel = new Mesh3D({ geometry: createBoxGeo(wallT, 0.55, shellD), material: brickMat, castShadow: true });
    rightLintel.position.set(shellW * 0.5, wallH - 0.18, 0);
    group.addChild(rightSill);
    group.addChild(rightLintel);
    for (const pz of [-4.6, -1.5, 1.5, 4.6]) {
      const pier = new Mesh3D({ geometry: createBoxGeo(wallT, wallH, 0.75), material: brickMat, castShadow: true });
      pier.position.set(shellW * 0.5, wallH * 0.5 + 0.1, pz);
      group.addChild(pier);
    }

    const frontWall = new Mesh3D({ geometry: createBoxGeo(shellW, wallH, wallT), material: brickMat, castShadow: true, receiveShadow: true });
    frontWall.position.set(0, wallH * 0.5 + 0.1, shellD * 0.5);
    group.addChild(frontWall);

    const portico = new Mesh3D({ geometry: createBoxGeo(2.6, 2.3, 1.05), material: trimMat, castShadow: true });
    portico.position.set(0, 1.25, shellD * 0.5 + 0.52);
    group.addChild(portico);

    const porticoRoof = new Mesh3D({ geometry: createRoofPrismGeo(2.9, 0.85, 1.25), material: roofMat, castShadow: true });
    porticoRoof.position.set(0, 2.4, shellD * 0.5 + 0.52);
    group.addChild(porticoRoof);

    const schoolSign = new Mesh3D({
      geometry: createBoxGeo(2.4, 0.56, 0.12),
      material: new Material3D({ baseColorTexture: this.tex.signSchool, roughness: 0.45, metallic: 0.05 }),
      castShadow: true,
    });
    schoolSign.position.set(0, 2.02, shellD * 0.5 + 1.06);
    group.addChild(schoolSign);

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

    const ring = this.createSelectionRing(cx, cz, 6.6, [0.98, 0.76, 0.14, 0.85]);
    this.landmarks.push({
      id: 'school-days',
      x: cx,
      z: cz,
      labelY: 5.1,
      maxY: 5.6,
      hitRadius: 6.6,
      ringMesh: ring,
    });
  }

  private buildBallGuysArena(cx: number, cz: number): void {
    const group = new Container3D();
    group.position.set(cx, 0, cz);

    const stoneMat = new Material3D({ baseColorTexture: this.tex.plazaStone, roughness: 0.82, metallic: 0.0 });
    const deck = new Mesh3D({
      geometry: createCylinderGeo(4.9, 5.1, 0.14, 32, 'y', true),
      material: stoneMat,
      receiveShadow: true,
    });
    deck.position.y = 0.08;
    group.addChild(deck);

    const jarBase = new Mesh3D({
      geometry: createCylinderGeo(3.0, 3.2, 0.52, 32, 'y', true),
      material: new Material3D({ baseColor: 0x0f172a, metallic: 0.25, roughness: 0.35 }),
      castShadow: true,
    });
    jarBase.position.y = 0.36;
    group.addChild(jarBase);

    const hazardMat = new Material3D({ baseColorTexture: this.tex.hazardStripe, roughness: 0.4, metallic: 0.1 });
    const rimRing = new Mesh3D({
      geometry: createCylinderGeo(3.05, 3.05, 0.28, 32, 'y', false),
      material: hazardMat,
      castShadow: true,
    });
    rimRing.position.y = 2.55;
    group.addChild(rimRing);

    // 8 Sleek Chrome Jar Ribs so all 5 cartoon-eyed spheres inside are 100% crisp and clear!
    const gantryMat = new Material3D({ baseColor: 0x64748b, metallic: 0.78, roughness: 0.28 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rib = new Mesh3D({
        geometry: createCylinderGeo(0.06, 0.06, 1.95, 8, 'y', true),
        material: gantryMat,
      });
      rib.position.set(Math.cos(a) * 2.98, 1.55, Math.sin(a) * 2.98);
      group.addChild(rib);
    }

    const yellowMat = new Material3D({ baseColor: 0xfacc15, metallic: 0.2, roughness: 0.32 });
    for (const sx of [-3.5, 3.5]) {
      const post = new Mesh3D({ geometry: createCylinderGeo(0.15, 0.18, 4.3, 12, 'y', true), material: gantryMat, castShadow: true });
      post.position.set(sx, 2.15, 0);
      group.addChild(post);
    }
    const crossBar = new Mesh3D({ geometry: createBoxGeo(7.4, 0.24, 0.28), material: gantryMat, castShadow: true });
    crossBar.position.set(0, 4.3, 0);
    group.addChild(crossBar);

    const ballsSign = new Mesh3D({
      geometry: createBoxGeo(3.0, 0.72, 0.2),
      material: new Material3D({ baseColorTexture: this.tex.signBalls, roughness: 0.4, metallic: 0.1 }),
      castShadow: true,
    });
    ballsSign.position.set(0, 4.78, 0);
    group.addChild(ballsSign);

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
        material: new Material3D({ baseColorTexture: this.tex.ballFaces[b.faceIdx], metallic: 0.05, roughness: 0.25 }),
        castShadow: true,
      });
      ballRoot.addChild(sphere);

      const baseY = 0.65 + b.r;
      ballRoot.position.set(b.x, baseY, b.z);
      group.addChild(ballRoot);
      this.bouncingBalls.push({ root: ballRoot, baseY, phase: b.phase, amp: 0.42 });
    }

    this.view3d.root.addChild(group);

    const ring = this.createSelectionRing(cx, cz, 5.5, [0.16, 0.88, 0.52, 0.84]);
    this.landmarks.push({
      id: 'ball-guys',
      x: cx,
      z: cz,
      labelY: 5.1,
      maxY: 5.4,
      hitRadius: 5.5,
      ringMesh: ring,
    });
  }

  private buildLastLightIsland(cx: number, cz: number): void {
    const woodMat = new Material3D({ baseColor: 0x78350f, roughness: 0.82, metallic: 0.0 });
    const pier = new Mesh3D({ geometry: createBoxGeo(6.4, 0.22, 2.2), material: woodMat, castShadow: true, receiveShadow: true });
    pier.position.set(-28.4, 0.02, 0);
    this.lighthouseRoot.addChild(pier);

    for (const px of [-26.2, -28.4, -30.6]) {
      for (const pz of [-0.9, 0.9]) {
        const post = new Mesh3D({ geometry: createCylinderGeo(0.12, 0.14, 1.2, 8, 'y', true), material: woodMat });
        post.position.set(px, -0.3, pz);
        this.lighthouseRoot.addChild(post);
      }
    }

    // Moored Harbor Sailboat near the pier
    const boatHull = new Mesh3D({
      geometry: createBoxGeo(1.1, 0.4, 2.2),
      material: new Material3D({ baseColor: 0xf8fafc, roughness: 0.5, metallic: 0.05 }),
      castShadow: true,
    });
    boatHull.position.set(-29.2, -0.1, 3.6);
    const mast = new Mesh3D({ geometry: createCylinderGeo(0.04, 0.05, 1.9, 8, 'y', true), material: woodMat });
    mast.position.set(-29.2, 0.9, 3.6);
    const sail = new Mesh3D({
      geometry: createBoxGeo(0.06, 1.4, 1.1),
      material: new Material3D({ baseColor: 0xfef3c7, roughness: 0.8, metallic: 0.0 }),
    });
    sail.position.set(-29.2, 1.0, 3.9);
    this.lighthouseRoot.addChild(boatHull);
    this.lighthouseRoot.addChild(mast);
    this.lighthouseRoot.addChild(sail);

    const island = new Container3D();
    island.position.set(cx, 0, cz);

    const rockMat = new Material3D({ baseColor: 0x475569, roughness: 0.9, metallic: 0.05 });
    const baseRock = new Mesh3D({
      geometry: createCylinderGeo(3.6, 4.4, 1.6, 20, 'y', true),
      material: rockMat,
      castShadow: true,
      receiveShadow: true,
    });
    baseRock.position.y = 0.2;
    island.addChild(baseRock);

    const whiteMat = new Material3D({ baseColor: 0xf8fafc, roughness: 0.55, metallic: 0.05 });
    const redMat = new Material3D({ baseColor: 0xb91c1c, roughness: 0.55, metallic: 0.05 });
    const tiers = [
      { y: 1.5, h: 1.3, rb: 1.1, rt: 0.95, mat: whiteMat },
      { y: 2.7, h: 1.1, rb: 0.95, rt: 0.82, mat: redMat },
      { y: 3.8, h: 1.1, rb: 0.82, rt: 0.7, mat: whiteMat },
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
    lantern.position.y = 4.75;
    island.addChild(lantern);

    const roof = new Mesh3D({ geometry: createCylinderGeo(0.05, 0.95, 0.85, 16, 'y', true), material: redMat, castShadow: true });
    roof.position.y = 5.45;
    island.addChild(roof);

    const sign = new Mesh3D({
      geometry: createBoxGeo(3.0, 0.72, 0.2),
      material: new Material3D({ baseColorTexture: this.tex.signLighthouse, roughness: 0.4, metallic: 0.1 }),
      castShadow: true,
    });
    sign.position.set(0, 6.45, 0);
    island.addChild(sign);

    const beamMat = new FlatMaterial({ baseColor: [1.0, 0.9, 0.48, 0.35], alphaMode: 'blend', doubleSided: true });
    this.lighthouseBeam = new Mesh3D({
      geometry: createCylinderGeo(1.8, 0.25, 8.5, 14, 'z', true),
      material: beamMat,
      castShadow: false,
    });
    this.lighthouseBeam.position.set(0, 4.65, 0);
    island.addChild(this.lighthouseBeam);

    this.lighthouseRoot.addChild(island);

    const ring = this.createSelectionRing(cx, cz, 5.2, [0.98, 0.86, 0.3, 0.88]);
    this.landmarks.push({
      id: 'last-light',
      x: cx,
      z: cz,
      labelY: 7.2,
      maxY: 7.5,
      hitRadius: 5.4,
      ringMesh: ring,
    });
  }

  private buildNEDowntownDistrict(): void {
    // Strictly inside NE Quadrant: X in [3.2..21.8], Z in [-20.5..-3.2]
    const stoneMat = new Material3D({ baseColorTexture: this.tex.plazaStone, roughness: 0.85, metallic: 0.0 });
    const plaza = new Mesh3D({ geometry: createBoxGeo(18.2, 0.08, 16.8), material: stoneMat, receiveShadow: true });
    plaza.position.set(12.5, 0.05, -11.8);
    this.view3d.root.addChild(plaza);

    const buildings: Array<{ x: number; z: number; w: number; h: number; d: number; facade: number; pitched: boolean; tower?: boolean }> = [
      { x: 6.2, z: -6.0, w: 3.4, h: 5.0, d: 3.2, facade: 0, pitched: true },
      { x: 11.8, z: -6.2, w: 3.8, h: 7.6, d: 3.4, facade: 1, pitched: false, tower: true },
      { x: 17.8, z: -6.0, w: 3.4, h: 4.6, d: 3.2, facade: 2, pitched: true },
      { x: 6.4, z: -12.0, w: 3.4, h: 6.4, d: 3.2, facade: 3, pitched: false },
      { x: 17.8, z: -12.0, w: 3.6, h: 5.4, d: 3.4, facade: 0, pitched: true },
      { x: 6.4, z: -17.8, w: 3.4, h: 4.4, d: 3.0, facade: 2, pitched: true },
      { x: 12.0, z: -17.8, w: 4.0, h: 8.6, d: 3.4, facade: 1, pitched: false, tower: true },
      { x: 18.0, z: -17.8, w: 3.4, h: 4.8, d: 3.0, facade: 3, pitched: true },
    ];

    const roofTileMat = new Material3D({ baseColorTexture: this.tex.roofTiles, roughness: 0.65, metallic: 0.05 });
    const acMat = new Material3D({ baseColor: 0x94a3b8, roughness: 0.45, metallic: 0.4 });
    const waterTankMat = new Material3D({ baseColor: 0x78350f, roughness: 0.75, metallic: 0.1 });

    for (const bInfo of buildings) {
      const mat = new Material3D({
        baseColorTexture: this.tex.facades[bInfo.facade],
        roughness: 0.72,
        metallic: 0.04,
      });

      const body = new Mesh3D({
        geometry: createBoxGeo(bInfo.w, bInfo.h, bInfo.d),
        material: mat,
        castShadow: true,
        receiveShadow: true,
      });
      body.position.set(bInfo.x, bInfo.h * 0.5 + 0.08, bInfo.z);
      this.view3d.root.addChild(body);

      if (bInfo.pitched) {
        const roof = new Mesh3D({
          geometry: createRoofPrismGeo(bInfo.w + 0.35, 1.15, bInfo.d + 0.35),
          material: roofTileMat,
          castShadow: true,
        });
        roof.position.set(bInfo.x, bInfo.h + 0.08, bInfo.z);
        this.view3d.root.addChild(roof);
      } else {
        const parapet = new Mesh3D({
          geometry: createBoxGeo(bInfo.w + 0.22, 0.24, bInfo.d + 0.22),
          material: stoneMat,
          castShadow: true,
        });
        parapet.position.set(bInfo.x, bInfo.h + 0.2, bInfo.z);
        this.view3d.root.addChild(parapet);

        const hvac = new Mesh3D({
          geometry: createBoxGeo(0.95, 0.45, 0.75),
          material: acMat,
          castShadow: true,
        });
        hvac.position.set(bInfo.x + 0.45, bInfo.h + 0.52, bInfo.z - 0.25);
        this.view3d.root.addChild(hvac);

        if (bInfo.tower) {
          const tank = new Mesh3D({
            geometry: createCylinderGeo(0.45, 0.48, 0.9, 12, 'y', true),
            material: waterTankMat,
            castShadow: true,
          });
          tank.position.set(bInfo.x - 0.65, bInfo.h + 0.75, bInfo.z + 0.35);
          this.view3d.root.addChild(tank);
        }
      }
    }

    // Park Fountain & Benches in NE Downtown Plaza at (12.0, -12.0)
    const fountainBase = new Mesh3D({
      geometry: createCylinderGeo(1.8, 2.0, 0.35, 20, 'y', true),
      material: stoneMat,
      receiveShadow: true,
    });
    fountainBase.position.set(12.0, 0.25, -12.0);
    this.view3d.root.addChild(fountainBase);

    const water = new Mesh3D({
      geometry: createCylinderGeo(1.55, 1.55, 0.12, 20, 'y', true),
      material: new Material3D({ baseColor: 0x38bdf8, roughness: 0.15, metallic: 0.1 }),
    });
    water.position.set(12.0, 0.4, -12.0);
    this.view3d.root.addChild(water);
  }

  private buildStreetLamps(): void {
    const spots: Array<[number, number]> = [
      [-1.8, -6.5], [-1.8, 6.5], [1.8, -6.5], [1.8, 6.5],
      [-6.5, -1.8], [6.5, -1.8], [-6.5, 1.8], [6.5, 1.8],
      [-17.5, -1.8], [17.5, -1.8], [-17.5, 1.8], [17.5, 1.8],
    ];
    const poleMat = new Material3D({ baseColor: 0x334155, metallic: 0.65, roughness: 0.35 });
    const bulbMat = new Material3D({ baseColor: 0xfef08a, metallic: 0.0, roughness: 0.2 });

    for (const [x, z] of spots) {
      const pole = new Mesh3D({ geometry: createCylinderGeo(0.05, 0.07, 2.2, 8, 'y', true), material: poleMat, castShadow: true });
      pole.position.set(x, 1.1, z);
      this.view3d.root.addChild(pole);

      const globe = new Mesh3D({ geometry: createSphereGeo(0.14, 10, 8), material: bulbMat });
      globe.position.set(x, 2.26, z);
      this.view3d.root.addChild(globe);
    }
  }

  private buildCityTrees(): void {
    const spots: Array<[number, number]> = [
      [-3.5, -3.5], [-3.5, -19.5], [-20.5, -3.8], [-20.5, -19.5],
      [-3.5, 3.8], [-3.5, 19.5], [-20.5, 3.8], [-20.5, 19.5],
      [3.5, -3.5], [21.5, -3.5], [21.5, -20.5], [3.5, -20.5],
      [3.8, 3.8], [21.2, 3.8], [21.2, 19.8], [3.8, 19.8],
    ];

    const trunkMat = new Material3D({ baseColor: 0x78350f, metallic: 0.0, roughness: 0.9 });
    const leafMatA = new Material3D({ baseColor: 0x3f7d20, metallic: 0.0, roughness: 0.85 });
    const leafMatB = new Material3D({ baseColor: 0x529930, metallic: 0.0, roughness: 0.82 });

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
    const cloudMat = new Material3D({ baseColor: 0xffffff, metallic: 0.0, roughness: 0.95 });
    const positions: Array<[number, number, number, number]> = [
      [-18, 17.5, -12, 0.45],
      [7, 18.5, -15, 0.35],
      [16, 16.5, 10, 0.5],
      [-28, 16.0, 12, 0.4],
    ];
    for (const [x, y, z, spd] of positions) {
      const g = new Container3D();
      const s1 = new Mesh3D({ geometry: createSphereGeo(1.15, 12, 8), material: cloudMat });
      const s2 = new Mesh3D({ geometry: createSphereGeo(0.85, 10, 8), material: cloudMat });
      s2.position.set(0.95, -0.1, 0.1);
      const s3 = new Mesh3D({ geometry: createSphereGeo(0.8, 10, 8), material: cloudMat });
      s3.position.set(-0.9, -0.15, -0.1);
      g.addChild(s1);
      g.addChild(s2);
      g.addChild(s3);
      g.position.set(x, y, z);
      this.view3d.root.addChild(g);
      this.clouds.push({ mesh: g, speed: spd });
    }
  }

  orbitBy(deltaX: number, deltaY: number): void {
    this.focusZoomId = null;
    this.targetYaw -= deltaX * 0.0065;
    this.targetPitch = Math.max(0.28, Math.min(1.18, this.targetPitch + deltaY * 0.005));
  }

  zoomBy(delta: number): void {
    this.focusZoomId = null;
    this.targetDist = Math.max(12, Math.min(52, this.targetDist + delta * 0.02));
  }

  focusOnLandmark(id: CityLandmarkId | null): void {
    this.focusZoomId = id;
    if (!id) {
      this.targetLook.set(-2.5, 1.0, 0.0);
      this.targetDist = 38.0;
      this.targetPitch = 0.62;
      return;
    }
    const lm = this.landmarks.find((l) => l.id === id);
    if (!lm) return;
    this.targetLook.set(lm.x, 1.2, lm.z);
    this.targetDist = 15.5;
    this.targetPitch = 0.56;
  }

  setHoveredLandmark(id: CityLandmarkId | null): void {
    this.hoveredId = id;
  }

  /**
   * 3D Ray-to-Cylinder landmark picking across multiple elevations (ground to roof)
   * so clicking on any 3D roof, tower, gantry, or ground ring hits accurately!
   */
  pickLandmarkAt(clientX: number, clientY: number): CityLandmarkId | null {
    const ray = this.getRay(clientX, clientY);
    if (!ray) return null;

    let best: { id: CityLandmarkId; t: number } | null = null;
    for (const lm of this.landmarks) {
      // Check closest horizontal distance along the 3D ray segment within [0, lm.maxY]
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

  private projectWorld(px: number, py: number, pz: number): { x: number; y: number; visible: boolean } {
    const rect = this.canvas.getBoundingClientRect();
    const w = rect.width || window.innerWidth;
    const h = rect.height || window.innerHeight;
    const aspect = w / h;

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

    const relX = px - this.camPos.x;
    const relY = py - this.camPos.y;
    const relZ = pz - this.camPos.z;

    const zCam = relX * forwardX + relY * forwardY + relZ * forwardZ;
    if (zCam <= 0.2) return { x: 0, y: 0, visible: false };

    const xCam = relX * rx + relZ * rz;
    const yCam = relX * ux + relY * uy + relZ * uz;

    const halfH = Math.tan((this.camFov * Math.PI) / 360);
    const halfW = halfH * aspect;
    const ndcX = xCam / (zCam * halfW);
    const ndcY = yCam / (zCam * halfH);

    return {
      x: (ndcX * 0.5 + 0.5) * w,
      y: (0.5 - ndcY * 0.5) * h,
      visible: Math.abs(ndcX) <= 1.15 && Math.abs(ndcY) <= 1.15,
    };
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
    this.view3d.camera.near = 0.3;
    this.view3d.camera.far = 230;
    this.view3d.camera.position.copyFrom(this.camPos);
    this.view3d.camera.lookAt(this.lookTarget);
  }

  private update(dt: number): void {
    this.elapsed += dt;

    if (!this.focusZoomId) {
      this.targetYaw += dt * 0.025;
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
      this.lighthouseBeam.position.set(Math.sin(a) * 4.5, 4.65, Math.cos(a) * 4.5);
    }
    if (this.seaMonsterPivot) {
      this.seaMonsterPivot.rotation.y = this.elapsed * 0.35;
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

    for (const r of this.trackRacers) {
      r.progress = (r.progress + r.speed * dt) % 1;
      const pose = sampleLoop(EXACT_CIRCUIT_POINTS, r.progress, r.laneOffset);
      r.mesh.position.set(pose.x, 0.0, pose.z);
      _q.setFromAxisAngle(_yAxis, pose.yaw);
      r.mesh.quaternion.copyFrom(_q);
    }

    for (const c of this.streetVehicles) {
      c.progress = (c.progress + c.speed * dt + 1) % 1;
      const pose = sampleLoop(CITY_RING_POINTS, c.progress, c.laneOffset);
      c.mesh.position.set(pose.x, 0.06, pose.z);
      const yaw = c.speed >= 0 ? pose.yaw : pose.yaw + Math.PI;
      _q.setFromAxisAngle(_yAxis, yaw);
      c.mesh.quaternion.copyFrom(_q);
    }

    for (const cl of this.clouds) {
      cl.mesh.position.x += cl.speed * dt;
      if (cl.mesh.position.x > 32) cl.mesh.position.x = -36;
    }

    for (const lm of this.landmarks) {
      const active = this.hoveredId === lm.id || this.focusZoomId === lm.id;
      const s = active ? 1.06 + Math.sin(this.elapsed * 7) * 0.04 : 1.0 + Math.sin(this.elapsed * 2.5) * 0.015;
      lm.ringMesh.scale.set(s, 1, s);
    }

    if (this.onProjections) {
      const items: LandmarkProjection[] = this.landmarks.map((lm) => {
        const p = this.projectWorld(lm.x, lm.labelY, lm.z);
        return {
          id: lm.id,
          screenX: p.x,
          screenY: p.y,
          visible: p.visible,
          hovered: this.hoveredId === lm.id,
        };
      });
      this.onProjections(items);
    }
  }

  destroy(): void {
    this.disposed = true;
    this.app.destroy(false, { children: true });
  }
}
