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
  hitRadius: number;
  ringMesh: Mesh3D;
}

interface CityTrafficVehicle {
  mesh: Container3D;
  axis: 'x' | 'z';
  lanePos: number;
  t: number;
  speed: number;
  dir: 1 | -1;
}

interface TrackRacer {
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

// Clean 4-quadrant coordinates separated by central crossroads at X=0, Z=0 (roads span [-1.4, +1.4])
const SCHOOL_X = -11.5;
const SCHOOL_Z = -11.0;

const TRACK_X = 12.5;
const TRACK_Z = 11.2;
const TRACK_SCALE = 0.44;
const CELL_RAW = 9.99;

const BALLS_X = -11.5;
const BALLS_Z = 11.2;

const LIGHTHOUSE_X = -32.0;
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

/**
 * Generates exact centerline points along the 4 straight tiles and 4 quarter-circle corner arcs
 * (radius = CELL_RAW * 0.5) so cars stay strictly inside their lane and never cross curbs.
 */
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

  const pushArc = (cx: number, cz: number, a0: number, a1: number, steps = 8) => {
    for (let i = 0; i < steps; i++) {
      const a = a0 + ((a1 - a0) * i) / steps;
      pts.push({ x: cx + Math.cos(a) * R, z: cz + Math.sin(a) * R });
    }
  };

  // 1. Straight [1, 0] (+Z)
  pushLine(1.5 * C, 0.0 * C, 1.5 * C, 1.0 * C);
  // 2. Corner [1, 1] arc around (1.0*C, 1.0*C): 0 -> PI/2
  pushArc(1.0 * C, 1.0 * C, 0, Math.PI * 0.5);
  // 3. Straight [0, 1] (-X)
  pushLine(1.0 * C, 1.5 * C, 0.0 * C, 1.5 * C);
  // 4. Corner [-1, 1] arc around (0.0*C, 1.0*C): PI/2 -> PI
  pushArc(0.0 * C, 1.0 * C, Math.PI * 0.5, Math.PI);
  // 5. Straight [-1, 0] (-Z)
  pushLine(-0.5 * C, 1.0 * C, -0.5 * C, 0.0 * C);
  // 6. Corner [-1, -1] arc around (0.0*C, 0.0*C): PI -> 3*PI/2
  pushArc(0.0 * C, 0.0 * C, Math.PI, Math.PI * 1.5);
  // 7. Straight [0, -1] (+X)
  pushLine(0.0 * C, -0.5 * C, 1.0 * C, -0.5 * C);
  // 8. Corner [1, -1] arc around (1.0*C, 0.0*C): 3*PI/2 -> 2*PI
  pushArc(1.0 * C, 0.0 * C, Math.PI * 1.5, Math.PI * 2);

  return pts;
}

const EXACT_CIRCUIT_POINTS = buildExactCircuitPoints();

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

  private trafficCars: CityTrafficVehicle[] = [];
  private trackRacers: TrackRacer[] = [];
  private bouncingBalls: BouncingBall[] = [];
  private clouds: Array<{ mesh: Container3D; speed: number }> = [];

  private orbitYaw = -0.44;
  private orbitPitch = 0.62;
  private orbitDist = 35.0;
  private targetYaw = -0.44;
  private targetPitch = 0.62;
  private targetDist = 35.0;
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
      fog: { type: 'linear', color: 0xcbe1f0, near: 64, far: 135 },
    });
    app.stage.addChild(view3d);

    const sun = new DirectionalLight({
      color: 0xfff1d6,
      intensity: 2.35,
      castShadow: true,
      shadow: {
        bias: 0.0007,
        normalBias: 0.04,
        maxDistance: 56,
        cascades: 2,
        lambda: 0.6,
      },
    });
    sun.position.set(22, 28, -16);
    sun.lookAt({ x: 0, y: 0, z: 0 });
    view3d.root.addChild(sun);

    const fill = new DirectionalLight({
      color: 0xdbeafe,
      intensity: 0.85,
      castShadow: false,
    });
    fill.position.set(-20, 16, 18);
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

    // Ocean & Island Turf (48 x 46 centered at 0, 0)
    const ocean = new Mesh3D({
      geometry: createBoxGeo(190, 0.4, 190),
      material: new Material3D({ baseColor: 0x3b9cd9, metallic: 0.12, roughness: 0.25 }),
      receiveShadow: true,
    });
    ocean.position.set(-4, -0.5, 0);
    root.addChild(ocean);

    const grassMat = new Material3D({ baseColorTexture: this.tex.grassTurf, roughness: 0.92, metallic: 0.0 });
    const grass = new Mesh3D({
      geometry: createBoxGeo(48, 0.5, 46),
      material: grassMat,
      receiveShadow: true,
    });
    grass.position.set(0, -0.25, 0);
    root.addChild(grass);

    // Clean central crossroads ONLY along X=0 and Z=0 (zero roads inside any game quadrant!)
    const stoneMat = new Material3D({ baseColorTexture: this.tex.plazaStone, roughness: 0.86, metallic: 0.0 });
    const asphaltMat = new Material3D({ baseColorTexture: this.tex.roadAsphalt, roughness: 0.78, metallic: 0.05 });

    const walkNS = new Mesh3D({ geometry: createBoxGeo(4.2, 0.04, 44.5), material: stoneMat, receiveShadow: true });
    walkNS.position.set(0, 0.02, 0);
    root.addChild(walkNS);

    const walkEW = new Mesh3D({ geometry: createBoxGeo(46.5, 0.04, 4.2), material: stoneMat, receiveShadow: true });
    walkEW.position.set(0, 0.02, 0);
    root.addChild(walkEW);

    const roadNS = new Mesh3D({ geometry: createBoxGeo(2.8, 0.055, 44), material: asphaltMat, receiveShadow: true });
    roadNS.position.set(0, 0.032, 0);
    root.addChild(roadNS);

    const roadEW = new Mesh3D({ geometry: createBoxGeo(46, 0.055, 2.8), material: asphaltMat, receiveShadow: true });
    roadEW.position.set(0, 0.032, 0);
    root.addChild(roadEW);

    // Yellow dashed centerlines & white crosswalks at (0, 0)
    const stripeMat = new FlatMaterial({ baseColor: [0.98, 0.85, 0.3, 0.9] });
    setPolygonOffset(stripeMat, -2);
    for (let z = -20; z <= 20; z += 2.4) {
      if (Math.abs(z) < 3.6) continue;
      const s = new Mesh3D({ geometry: createBoxGeo(0.14, 0.01, 1.0), material: stripeMat });
      s.position.set(0, 0.064, z);
      root.addChild(s);
    }
    for (let x = -21; x <= 21; x += 2.4) {
      if (Math.abs(x) < 3.6) continue;
      const s = new Mesh3D({ geometry: createBoxGeo(1.0, 0.01, 0.14), material: stripeMat });
      s.position.set(x, 0.064, 0);
      root.addChild(s);
    }

    const whiteMat = new FlatMaterial({ baseColor: [0.96, 0.96, 0.96, 0.9] });
    setPolygonOffset(whiteMat, -2);
    for (let i = -3; i <= 3; i++) {
      const cwN = new Mesh3D({ geometry: createBoxGeo(0.24, 0.01, 0.9), material: whiteMat });
      cwN.position.set(i * 0.36, 0.064, -2.0);
      root.addChild(cwN);

      const cwS = new Mesh3D({ geometry: createBoxGeo(0.24, 0.01, 0.9), material: whiteMat });
      cwS.position.set(i * 0.36, 0.064, 2.0);
      root.addChild(cwS);
    }

    // Central Clock Tower Plaza at (0, 0)
    const plaza = new Mesh3D({ geometry: createCylinderGeo(3.4, 3.5, 0.12, 28, 'y', true), material: stoneMat, receiveShadow: true });
    plaza.position.set(0, 0.06, 0);
    root.addChild(plaza);
    this.buildClockTower(0, 0);

    // Quadrant 1 (NW): School Campus
    this.buildSchoolCourtyard(SCHOOL_X, SCHOOL_Z);
    root.addChild(this.schoolRoot);

    // Quadrant 2 (SE): Grand Prix Racing Circuit (completely clear of all roads!)
    this.trackRoot.position.set(
      TRACK_X - LOOP_CX * TRACK_SCALE,
      0.04,
      TRACK_Z - LOOP_CZ * TRACK_SCALE,
    );
    this.trackRoot.scale.set(TRACK_SCALE, TRACK_SCALE, TRACK_SCALE);
    root.addChild(this.trackRoot);
    const trackRing = this.createSelectionRing(TRACK_X, TRACK_Z, 8.8, [0.22, 0.74, 0.98, 0.85]);
    const trackSign = new Mesh3D({
      geometry: createBoxGeo(3.4, 0.8, 0.2),
      material: new Material3D({ baseColorTexture: this.tex.signTrack, roughness: 0.4, metallic: 0.1 }),
      castShadow: true,
    });
    trackSign.position.set(TRACK_X, 2.6, TRACK_Z);
    root.addChild(trackSign);
    this.landmarks.push({
      id: 'racing',
      x: TRACK_X,
      z: TRACK_Z,
      labelY: 3.6,
      hitRadius: 8.8,
      ringMesh: trackRing,
    });

    // Quadrant 3 (SW): Ball Guys Toy Dome
    this.buildBallGuysArena(BALLS_X, BALLS_Z);

    // Quadrant 4 (NE): Downtown Skyline & Park
    this.buildNEDowntownDistrict();

    // West Harbor Pier & Ocean Island -> Last Light Lighthouse
    this.buildLastLightIsland(LIGHTHOUSE_X, LIGHTHOUSE_Z);
    root.addChild(this.lighthouseRoot);

    this.buildStreetLamps();
    this.buildCityTrees();
    this.buildClouds();
    root.addChild(this.trafficRoot);
  }

  private async loadRealGameDistricts(): Promise<void> {
    this.onAssetsReady?.(false, 'Loading 3D models (Classroom, Track & Sea Beasts)...');

    // 1. Load school_classroom.glb inside School Campus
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
      classroom.position.set(SCHOOL_X - 4.08 * scale, 0.1, SCHOOL_Z + 4.11 * scale);
      this.schoolRoot.addChild(classroom);

      const deskWorldX = SCHOOL_X + (3.07 - 4.08) * scale;
      const deskWorldY = 0.1 + 1.19 * scale;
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

    // 2. Load Last Light sea monsters around Lighthouse Island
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

    // 3. Load Kenney Racing track pieces & vehicles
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

      // 3 Kenney GT trucks staying cleanly in distinct lanes along the exact circular-arc path!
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

      // City street vehicles stay strictly on X=0 and Z=0 avenues (never entering quadrants!)
      const streetSpecs: Array<{ key: string; axis: 'x' | 'z'; lanePos: number; t: number; speed: number; dir: 1 | -1 }> = [
        { key: 'vehicle-truck-green', axis: 'z', lanePos: 0.72, t: -16, speed: 3.6, dir: 1 },
        { key: 'vehicle-truck-red', axis: 'z', lanePos: -0.72, t: 14, speed: 3.3, dir: -1 },
        { key: 'vehicle-truck-yellow', axis: 'x', lanePos: 0.72, t: -18, speed: 3.9, dir: 1 },
        { key: 'vehicle-truck-purple', axis: 'x', lanePos: -0.72, t: 16, speed: 3.5, dir: -1 },
      ];
      for (const s of streetSpecs) {
        if (!sources[s.key]) continue;
        const car = new Model3D({ source: sources[s.key] as any, castShadow: true });
        car.scale.set(0.32, 0.32, 0.32);
        this.trafficRoot.addChild(car);
        this.trafficCars.push({
          mesh: car,
          axis: s.axis,
          lanePos: s.lanePos,
          t: s.t,
          speed: s.speed,
          dir: s.dir,
        });
      }
    } catch {
      // Ignore CDN hiccup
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
    group.position.set(x, 0.12, z);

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

  private createSelectionRing(x: number, z: number, radius: number, color: [number, number, number, number]): Mesh3D {
    const mat = new FlatMaterial({ baseColor: color, alphaMode: 'blend', doubleSided: true });
    setPolygonOffset(mat, -3);
    const ring = new Mesh3D({
      geometry: createDiscGeo(radius * 0.91, radius, 48),
      material: mat,
      castShadow: false,
    });
    ring.position.set(x, 0.09, z);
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

    const yard = new Mesh3D({ geometry: createBoxGeo(11.6, 0.1, 12.2), material: stoneMat, receiveShadow: true });
    yard.position.y = 0.05;
    group.addChild(yard);

    // Exterior brick shell with 14cm clearance outside school_classroom.glb
    const shellW = 9.75;
    const shellD = 10.0;
    const wallH = 2.86;
    const wallT = 0.2;

    const backWall = new Mesh3D({ geometry: createBoxGeo(shellW, wallH, wallT), material: brickMat, castShadow: true, receiveShadow: true });
    backWall.position.set(0, wallH * 0.5 + 0.08, -shellD * 0.5);
    group.addChild(backWall);

    const leftWall = new Mesh3D({ geometry: createBoxGeo(wallT, wallH, shellD), material: brickMat, castShadow: true, receiveShadow: true });
    leftWall.position.set(-shellW * 0.5, wallH * 0.5 + 0.08, 0);
    const rightWall = new Mesh3D({ geometry: createBoxGeo(wallT, wallH, shellD), material: brickMat, castShadow: true, receiveShadow: true });
    rightWall.position.set(shellW * 0.5, wallH * 0.5 + 0.08, 0);
    group.addChild(leftWall);
    group.addChild(rightWall);

    const frontWall = new Mesh3D({ geometry: createBoxGeo(shellW, wallH, wallT), material: brickMat, castShadow: true, receiveShadow: true });
    frontWall.position.set(0, wallH * 0.5 + 0.08, shellD * 0.5);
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

    // Narrow cornice eaves centered over the exterior walls (leaves entire interior classroom open!)
    const eaveL = new Mesh3D({ geometry: createRoofPrismGeo(0.75, 0.45, shellD + 0.3), material: roofMat, castShadow: true });
    eaveL.position.set(-shellW * 0.5, wallH + 0.08, 0);
    const eaveR = new Mesh3D({ geometry: createRoofPrismGeo(0.75, 0.45, shellD + 0.3), material: roofMat, castShadow: true });
    eaveR.position.set(shellW * 0.5, wallH + 0.08, 0);
    group.addChild(eaveL);
    group.addChild(eaveR);

    const woodMat = new Material3D({ baseColor: 0x8b5a2b, roughness: 0.75, metallic: 0.0 });
    for (const bx of [-3.2, 3.2]) {
      const bench = new Mesh3D({ geometry: createBoxGeo(1.2, 0.36, 0.48), material: woodMat, castShadow: true });
      bench.position.set(bx, 0.28, shellD * 0.5 + 0.7);
      group.addChild(bench);
    }

    const pole = new Mesh3D({
      geometry: createCylinderGeo(0.06, 0.08, 4.0, 10, 'y', true),
      material: new Material3D({ baseColor: 0xe2e8f0, metallic: 0.7, roughness: 0.25 }),
      castShadow: true,
    });
    pole.position.set(-4.6, 2.0, shellD * 0.5 + 0.7);
    group.addChild(pole);

    this.flagMesh = new Mesh3D({
      geometry: createBoxGeo(1.05, 0.56, 0.05),
      material: new Material3D({ baseColor: 0xf59e0b, metallic: 0.0, roughness: 0.7 }),
    });
    this.flagMesh.position.set(-4.05, 3.65, shellD * 0.5 + 0.7);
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
    deck.position.y = 0.07;
    group.addChild(deck);

    const jarBase = new Mesh3D({
      geometry: createCylinderGeo(3.0, 3.2, 0.52, 32, 'y', true),
      material: new Material3D({ baseColor: 0x0f172a, metallic: 0.25, roughness: 0.35 }),
      castShadow: true,
    });
    jarBase.position.y = 0.35;
    group.addChild(jarBase);

    const hazardMat = new Material3D({ baseColorTexture: this.tex.hazardStripe, roughness: 0.4, metallic: 0.1 });
    const rimRing = new Mesh3D({
      geometry: createCylinderGeo(3.05, 3.05, 0.28, 32, 'y', false),
      material: hazardMat,
      castShadow: true,
    });
    rimRing.position.y = 2.55;
    group.addChild(rimRing);

    const glassMat = new FlatMaterial({ baseColor: [0.75, 0.92, 1.0, 0.22], alphaMode: 'blend', doubleSided: true });
    const jarWall = new Mesh3D({
      geometry: createCylinderGeo(2.96, 2.96, 1.95, 32, 'y', false),
      material: glassMat,
      castShadow: false,
    });
    jarWall.position.y = 1.55;
    group.addChild(jarWall);

    const gantryMat = new Material3D({ baseColor: 0x64748b, metallic: 0.78, roughness: 0.28 });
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

      const baseY = 0.64 + b.r;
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
      hitRadius: 5.5,
      ringMesh: ring,
    });
  }

  private buildLastLightIsland(cx: number, cz: number): void {
    // Wooden Harbor Pier connecting West road to the sea overlooking Lighthouse Island
    const woodMat = new Material3D({ baseColor: 0x78350f, roughness: 0.82, metallic: 0.0 });
    const pier = new Mesh3D({ geometry: createBoxGeo(5.2, 0.22, 2.2), material: woodMat, castShadow: true, receiveShadow: true });
    pier.position.set(-25.8, 0.02, 0);
    this.lighthouseRoot.addChild(pier);

    for (const px of [-24.5, -26.2, -28.0]) {
      for (const pz of [-0.9, 0.9]) {
        const post = new Mesh3D({ geometry: createCylinderGeo(0.12, 0.14, 1.2, 8, 'y', true), material: woodMat });
        post.position.set(px, -0.3, pz);
        this.lighthouseRoot.addChild(post);
      }
    }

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

    // Rotating golden lighthouse beam wedge over the sea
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
      hitRadius: 5.4,
      ringMesh: ring,
    });
  }

  private buildNEDowntownDistrict(): void {
    // Strictly inside NE Quadrant: X in [3.5..21.5], Z in [-20.5..-3.5]
    const stoneMat = new Material3D({ baseColorTexture: this.tex.plazaStone, roughness: 0.85, metallic: 0.0 });
    const plaza = new Mesh3D({ geometry: createBoxGeo(17.5, 0.08, 16.5), material: stoneMat, receiveShadow: true });
    plaza.position.set(12.5, 0.04, -12.0);
    this.view3d.root.addChild(plaza);

    const buildings: Array<{ x: number; z: number; w: number; h: number; d: number; facade: number; pitched: boolean }> = [
      { x: 6.2, z: -6.2, w: 3.4, h: 4.8, d: 3.2, facade: 0, pitched: true },
      { x: 11.6, z: -6.4, w: 3.6, h: 6.2, d: 3.4, facade: 1, pitched: false },
      { x: 17.5, z: -6.2, w: 3.4, h: 4.4, d: 3.2, facade: 2, pitched: true },
      { x: 6.4, z: -12.2, w: 3.4, h: 5.8, d: 3.2, facade: 3, pitched: false },
      { x: 17.4, z: -12.2, w: 3.6, h: 5.0, d: 3.4, facade: 0, pitched: true },
      { x: 6.4, z: -17.8, w: 3.4, h: 4.2, d: 3.0, facade: 2, pitched: true },
      { x: 12.0, z: -17.8, w: 3.8, h: 6.8, d: 3.4, facade: 1, pitched: false },
      { x: 17.8, z: -17.8, w: 3.4, h: 4.6, d: 3.0, facade: 3, pitched: true },
    ];

    const roofTileMat = new Material3D({ baseColorTexture: this.tex.roofTiles, roughness: 0.65, metallic: 0.05 });
    const acMat = new Material3D({ baseColor: 0x94a3b8, roughness: 0.45, metallic: 0.4 });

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
      body.position.set(bInfo.x, bInfo.h * 0.5 + 0.06, bInfo.z);
      this.view3d.root.addChild(body);

      if (bInfo.pitched) {
        const roof = new Mesh3D({
          geometry: createRoofPrismGeo(bInfo.w + 0.35, 1.15, bInfo.d + 0.35),
          material: roofTileMat,
          castShadow: true,
        });
        roof.position.set(bInfo.x, bInfo.h + 0.06, bInfo.z);
        this.view3d.root.addChild(roof);
      } else {
        const parapet = new Mesh3D({
          geometry: createBoxGeo(bInfo.w + 0.22, 0.24, bInfo.d + 0.22),
          material: stoneMat,
          castShadow: true,
        });
        parapet.position.set(bInfo.x, bInfo.h + 0.18, bInfo.z);
        this.view3d.root.addChild(parapet);

        const hvac = new Mesh3D({
          geometry: createBoxGeo(0.9, 0.45, 0.7),
          material: acMat,
          castShadow: true,
        });
        hvac.position.set(bInfo.x + 0.35, bInfo.h + 0.5, bInfo.z - 0.2);
        this.view3d.root.addChild(hvac);
      }
    }

    // Center Park Fountain inside NE Downtown Plaza at (12.0, -12.0)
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
      [-1.8, -5.0], [-1.8, 5.0], [1.8, -5.0], [1.8, 5.0],
      [-6.0, -1.8], [6.0, -1.8], [-6.0, 1.8], [6.0, 1.8],
      [-15.5, -1.8], [15.5, -1.8], [-15.5, 1.8], [15.5, 1.8],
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
    // Carefully placed in green park strips outside buildings, roads, and track
    const spots: Array<[number, number]> = [
      [-3.5, -3.5], [-3.5, -18.5], [-19.5, -4.0], [-19.5, -18.5],
      [-3.5, 4.0], [-3.5, 19.0], [-19.5, 4.0], [-19.5, 18.5],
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
      [-26, 16.0, 12, 0.4],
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
    this.targetDist = Math.max(12, Math.min(48, this.targetDist + delta * 0.02));
  }

  focusOnLandmark(id: CityLandmarkId | null): void {
    this.focusZoomId = id;
    if (!id) {
      this.targetLook.set(-2.5, 1.0, 0.0);
      this.targetDist = 35.0;
      this.targetPitch = 0.62;
      return;
    }
    const lm = this.landmarks.find((l) => l.id === id);
    if (!lm) return;
    this.targetLook.set(lm.x, 1.0, lm.z);
    this.targetDist = 15.0;
    this.targetPitch = 0.56;
  }

  setHoveredLandmark(id: CityLandmarkId | null): void {
    this.hoveredId = id;
  }

  pickLandmarkAt(clientX: number, clientY: number): CityLandmarkId | null {
    const hit = this.screenToPlaneXZ(clientX, clientY, 0.5);
    if (!hit) return null;
    let best: { id: CityLandmarkId; dist: number } | null = null;
    for (const lm of this.landmarks) {
      const d = Math.hypot(hit.x - lm.x, hit.z - lm.z);
      if (d <= lm.hitRadius && (!best || d < best.dist)) {
        best = { id: lm.id, dist: d };
      }
    }
    return best ? best.id : null;
  }

  private screenToPlaneXZ(clientX: number, clientY: number, planeY: number): { x: number; z: number } | null {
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

    if (Math.abs(dy) < 1e-5) return null;
    const t = (planeY - this.camPos.y) / dy;
    if (t <= 0) return null;

    return { x: this.camPos.x + dx * t, z: this.camPos.z + dz * t };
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
    this.view3d.camera.far = 220;
    this.view3d.camera.position.copyFrom(this.camPos);
    this.view3d.camera.lookAt(this.lookTarget);
  }

  private sampleCircuit(t: number, laneOffset: number): { x: number; z: number; yaw: number } {
    const pts = EXACT_CIRCUIT_POINTS;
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

  private update(dt: number): void {
    this.elapsed += dt;

    if (!this.focusZoomId) {
      this.targetYaw += dt * 0.028;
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
      const pose = this.sampleCircuit(r.progress, r.laneOffset);
      r.mesh.position.set(pose.x, 0.0, pose.z);
      _q.setFromAxisAngle(_yAxis, pose.yaw);
      r.mesh.quaternion.copyFrom(_q);
    }

    for (const c of this.trafficCars) {
      c.t += c.dir * c.speed * dt;
      if (c.t > 21) c.t = -21;
      if (c.t < -21) c.t = 21;
      if (c.axis === 'z') {
        c.mesh.position.set(c.lanePos, 0.05, c.t);
        _q.setFromAxisAngle(_yAxis, c.dir > 0 ? 0 : Math.PI);
        c.mesh.quaternion.copyFrom(_q);
      } else {
        c.mesh.position.set(c.t, 0.05, c.lanePos);
        _q.setFromAxisAngle(_yAxis, c.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
        c.mesh.quaternion.copyFrom(_q);
      }
    }

    for (const cl of this.clouds) {
      cl.mesh.position.x += cl.speed * dt;
      if (cl.mesh.position.x > 30) cl.mesh.position.x = -34;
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
