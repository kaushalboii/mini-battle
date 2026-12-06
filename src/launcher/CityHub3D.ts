import { Container3D, DirectionalLight, FlatMaterial, Material3D, Mesh3D, Model3D, Quaternion, Vector3, View3D } from '@pixi/3d';
import { Application, Assets } from 'pixi.js';
import { rendererPreference } from '../racing/engine/getPreference';
import { model } from '../racing/engine/manifest';
import { buildPenCapModel, buildPenModel } from '../school-days/engine/PenModels';
import { createBoxGeo, createCylinderGeo, createDiscGeo, setPolygonOffset } from '../school-days/engine/ProceduralGeo';
import { CAP_SKINS, PEN_SKINS } from '../school-days/types';

export type CityLandmarkId = 'school-days' | 'racing' | 'ball-guys';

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

// Landmark centers inside the 3D City
const SCHOOL_X = -10.5;
const SCHOOL_Z = -7.2;

const TRACK_X = 10.6;
const TRACK_Z = 2.0;
const TRACK_SCALE = 0.44;
const CELL_RAW = 9.99;

const BALLS_X = -9.6;
const BALLS_Z = 9.4;

const ORIENT_DEG: Record<number, number> = { 0: 0, 10: 180, 16: 90, 22: 270 };

const _q = new Quaternion();
const _yAxis = new Vector3(0, 1, 0);

// Smooth closed loop waypoints in local unscaled track coordinates (3x3 loop centered around gx=0, gz=0)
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

// Smooth closed loop waypoints centered on the 3x3 track loop (center = +0.5 * CELL_RAW)
const LOOP_CX = 0.5 * CELL_RAW;
const LOOP_CZ = 0.5 * CELL_RAW;
const MINI_CIRCUIT_WAYPOINTS: Array<{ x: number; z: number }> = [
  { x: LOOP_CX + 1.0 * CELL_RAW, z: LOOP_CZ + 0.0 },
  { x: LOOP_CX + 1.0 * CELL_RAW, z: LOOP_CZ + 0.72 * CELL_RAW },
  { x: LOOP_CX + 0.72 * CELL_RAW, z: LOOP_CZ + 1.0 * CELL_RAW },
  { x: LOOP_CX + 0.0, z: LOOP_CZ + 1.0 * CELL_RAW },
  { x: LOOP_CX - 0.72 * CELL_RAW, z: LOOP_CZ + 1.0 * CELL_RAW },
  { x: LOOP_CX - 1.0 * CELL_RAW, z: LOOP_CZ + 0.72 * CELL_RAW },
  { x: LOOP_CX - 1.0 * CELL_RAW, z: LOOP_CZ + 0.0 },
  { x: LOOP_CX - 1.0 * CELL_RAW, z: LOOP_CZ - 0.72 * CELL_RAW },
  { x: LOOP_CX - 0.72 * CELL_RAW, z: LOOP_CZ - 1.0 * CELL_RAW },
  { x: LOOP_CX + 0.0, z: LOOP_CZ - 1.0 * CELL_RAW },
  { x: LOOP_CX + 0.72 * CELL_RAW, z: LOOP_CZ - 1.0 * CELL_RAW },
  { x: LOOP_CX + 1.0 * CELL_RAW, z: LOOP_CZ - 0.72 * CELL_RAW },
];

export class CityHub3D {
  app: Application;
  view3d: View3D;
  canvas: HTMLCanvasElement;

  private landmarks: LandmarkDef[] = [];
  private hoveredId: CityLandmarkId | null = null;
  private focusZoomId: CityLandmarkId | null = null;

  private schoolRoot = new Container3D();
  private trackRoot = new Container3D();
  private trafficRoot = new Container3D();
  private pencilEmblem!: Container3D;
  private flagMesh!: Mesh3D;
  private clawGroup!: Container3D;

  private trafficCars: CityTrafficVehicle[] = [];
  private trackRacers: TrackRacer[] = [];
  private bouncingBalls: BouncingBall[] = [];
  private clouds: Array<{ mesh: Container3D; speed: number }> = [];

  // Orbit camera state
  private orbitYaw = -0.48;
  private orbitPitch = 0.62;
  private orbitDist = 31.0;
  private targetYaw = -0.48;
  private targetPitch = 0.62;
  private targetDist = 31.0;
  private lookTarget = new Vector3(-0.4, 1.0, 0.5);
  private targetLook = new Vector3(-0.4, 1.0, 0.5);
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
    onProjections?: (items: LandmarkProjection[]) => void,
    onAssetsReady?: (ready: boolean, label: string) => void,
  ) {
    this.app = app;
    this.view3d = view3d;
    this.canvas = canvas;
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
      backgroundColor: 0x93c5fd,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });

    const view3d = new View3D({
      autoResize: true,
      shadowQuality: 'medium',
      toneMapping: 'aces',
      exposure: 1.08,
      environment: {
        skyColor: 0xdbeafe,
        groundColor: 0x4b7f52,
        intensity: 1.15,
      },
      background: 0x93c5fd,
      fog: { type: 'linear', color: 0xbfdbfe, near: 50, far: 105 },
    });
    app.stage.addChild(view3d);

    const sun = new DirectionalLight({
      color: 0xfff3d6,
      intensity: 2.35,
      castShadow: true,
      shadow: {
        bias: 0.0007,
        normalBias: 0.04,
        maxDistance: 50,
        cascades: 2,
        lambda: 0.6,
      },
    });
    sun.position.set(20, 26, -14);
    sun.lookAt({ x: 0, y: 0, z: 0 });
    view3d.root.addChild(sun);

    const fill = new DirectionalLight({
      color: 0xbae6fd,
      intensity: 0.85,
      castShadow: false,
    });
    fill.position.set(-18, 16, 18);
    fill.lookAt({ x: 0, y: 0, z: 0 });
    view3d.root.addChild(fill);

    const city = new CityHub3D(app, view3d, canvas, onProjections, onAssetsReady);
    city.buildCityBase();
    city.updateCamera(1);

    app.ticker.add(() => {
      const dt = Math.min(app.ticker.deltaMS / 1000, 1 / 30);
      city.update(dt);
    });

    // Stream the real game .glb models (school_classroom.glb + Kenney racing track & vehicles)
    void city.loadRealGameDistricts();

    return city;
  }

  private buildCityBase(): void {
    const root = this.view3d.root;

    // Island base + water
    const ocean = new Mesh3D({
      geometry: createBoxGeo(160, 0.4, 160),
      material: new Material3D({ baseColor: 0x38bdf8, metallic: 0.1, roughness: 0.2 }),
      receiveShadow: true,
    });
    ocean.position.set(0, -0.5, 0);
    root.addChild(ocean);

    const grass = new Mesh3D({
      geometry: createBoxGeo(48, 0.5, 46),
      material: new Material3D({ baseColor: 0x65a30d, metallic: 0.0, roughness: 0.92 }),
      receiveShadow: true,
    });
    grass.position.set(0, -0.25, 0);
    root.addChild(grass);

    // City street grid
    const sidewalkMat = new Material3D({ baseColor: 0xe2e8f0, metallic: 0.0, roughness: 0.85 });
    const asphaltMat = new Material3D({ baseColor: 0x334155, metallic: 0.05, roughness: 0.8 });

    const roadNS = new Mesh3D({ geometry: createBoxGeo(2.8, 0.05, 44), material: asphaltMat, receiveShadow: true });
    roadNS.position.set(-2.2, 0.025, 0);
    root.addChild(roadNS);

    const roadEW = new Mesh3D({ geometry: createBoxGeo(46, 0.05, 2.8), material: asphaltMat, receiveShadow: true });
    roadEW.position.set(0, 0.025, 1.4);
    root.addChild(roadEW);

    const roadWest = new Mesh3D({ geometry: createBoxGeo(2.2, 0.05, 32), material: asphaltMat, receiveShadow: true });
    roadWest.position.set(-18.2, 0.025, 0.5);
    root.addChild(roadWest);

    const roadNorth = new Mesh3D({ geometry: createBoxGeo(32, 0.05, 2.2), material: asphaltMat, receiveShadow: true });
    roadNorth.position.set(-4, 0.025, -14.8);
    root.addChild(roadNorth);

    // Road lane stripes
    const stripeMat = new FlatMaterial({ baseColor: [0.98, 0.85, 0.3, 0.9] });
    setPolygonOffset(stripeMat, -2);
    for (let z = -20; z <= 20; z += 2.3) {
      const s = new Mesh3D({ geometry: createBoxGeo(0.14, 0.01, 1.0), material: stripeMat });
      s.position.set(-2.2, 0.056, z);
      root.addChild(s);
    }
    for (let x = -21; x <= 21; x += 2.3) {
      const s = new Mesh3D({ geometry: createBoxGeo(1.0, 0.01, 0.14), material: stripeMat });
      s.position.set(x, 0.056, 1.4);
      root.addChild(s);
    }

    // Central Town Plaza + Clock Tower
    const plaza = new Mesh3D({ geometry: createCylinderGeo(3.2, 3.3, 0.12, 24, 'y', true), material: sidewalkMat, receiveShadow: true });
    plaza.position.set(-2.2, 0.06, 1.4);
    root.addChild(plaza);
    this.buildClockTower(-2.2, 1.4);

    // District 1: School Campus base + courtyard (real school_classroom.glb mounts inside schoolRoot)
    this.buildSchoolCourtyard(SCHOOL_X, SCHOOL_Z);
    root.addChild(this.schoolRoot);

    // District 2: Racing Circuit container (centered on TRACK_X, TRACK_Z)
    this.trackRoot.position.set(
      TRACK_X - LOOP_CX * TRACK_SCALE,
      0.04,
      TRACK_Z - LOOP_CZ * TRACK_SCALE,
    );
    this.trackRoot.scale.set(TRACK_SCALE, TRACK_SCALE, TRACK_SCALE);
    root.addChild(this.trackRoot);
    const trackRing = this.createSelectionRing(TRACK_X, TRACK_Z, 9.6, [0.22, 0.74, 0.98, 0.85]);
    this.landmarks.push({
      id: 'racing',
      x: TRACK_X,
      z: TRACK_Z,
      labelY: 3.4,
      hitRadius: 9.6,
      ringMesh: trackRing,
    });

    // District 3: Authentic Ball Guys Jar + Claw + Cartoon-Eyed Balls
    this.buildBallGuysArena(BALLS_X, BALLS_Z);

    // Surrounding detailed city skyline, streetlights, trees, clouds
    this.buildCitySkyline();
    this.buildCityTrees();
    this.buildClouds();
    root.addChild(this.trafficRoot);
  }

  private async loadRealGameDistricts(): Promise<void> {
    this.onAssetsReady?.(false, 'Loading classroom & racing arena...');

    // 1. Load real school_classroom.glb into the School Campus
    try {
      const classroomGltf = await Assets.load('./school_classroom.glb');
      if (this.disposed) return;

      const classroom = new Model3D({
        source: classroomGltf,
        castShadow: true,
        receiveShadow: true,
      });
      // Hide ceiling & hanging lamps so the classroom interior & desks are clearly visible from the city!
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

      // Classroom spans X:[-4.11..12.26] (center 4.08), Z:[-12.52..4.30] (center -4.11)
      const scale = 0.56;
      classroom.scale.set(scale, scale, scale);
      classroom.position.set(SCHOOL_X - 4.08 * scale, 0.1, SCHOOL_Z + 4.11 * scale);
      this.schoolRoot.addChild(classroom);

      // Add scaled-up showcase 3D pens & pen cap on Desk.005 inside the real classroom!
      const deskWorldX = SCHOOL_X + (3.07 - 4.08) * scale;
      const deskWorldY = 0.1 + 1.19 * scale;
      const deskWorldZ = SCHOOL_Z + (-3.78 + 4.11) * scale;

      const pen1 = buildPenModel(PEN_SKINS[0]);
      pen1.scale.set(1.8, 1.8, 1.8);
      pen1.position.set(deskWorldX - 0.18, deskWorldY + 0.025, deskWorldZ + 0.05);
      pen1.rotation.set(0, 0.55, 0);
      this.schoolRoot.addChild(pen1);

      const pen2 = buildPenModel(PEN_SKINS[2]);
      pen2.scale.set(1.8, 1.8, 1.8);
      pen2.position.set(deskWorldX + 0.18, deskWorldY + 0.025, deskWorldZ - 0.05);
      pen2.rotation.set(0, -0.75, 0);
      this.schoolRoot.addChild(pen2);

      const cap = buildPenCapModel(CAP_SKINS[1]);
      cap.scale.set(1.8, 1.8, 1.8);
      cap.position.set(deskWorldX + 0.02, deskWorldY + 0.03, deskWorldZ + 0.15);
      this.schoolRoot.addChild(cap);
    } catch {
      // Fallback courtyard already stands if GLB fails
    }

    // 2. Load real Kenney Racing .glb track pieces & GT trucks
    const keys = [
      'track-finish',
      'track-straight',
      'track-corner',
      'track-bump',
      'decoration-tents',
      'decoration-forest',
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

      // Center infield tents & outer forest decorations
      if (sources['decoration-tents']) {
        this.placeKenneyPiece(sources['decoration-tents'], this.trackRoot, 0.5 * CELL_RAW, 0.5, 0.5 * CELL_RAW, 0);
      }
      if (sources['decoration-forest']) {
        for (const [gx, gz] of [[-2, 0], [2, 1], [0, 2], [0, -2]]) {
          this.placeKenneyPiece(sources['decoration-forest'], this.trackRoot, (gx + 0.5) * CELL_RAW, 0.5, (gz + 0.5) * CELL_RAW, 0);
        }
      }

      // Real Kenney GT Racing Trucks zooming around the circuit!
      const racerKeys = ['vehicle-truck-yellow', 'vehicle-truck-red', 'vehicle-truck-purple'];
      racerKeys.forEach((rk, idx) => {
        if (!sources[rk]) return;
        const truck = new Model3D({ source: sources[rk] as any, castShadow: true, receiveShadow: true });
        truck.scale.set(0.55, 0.55, 0.55);
        this.trackRoot.addChild(truck);
        this.trackRacers.push({
          mesh: truck,
          progress: idx / racerKeys.length,
          speed: 0.14 + idx * 0.025,
          laneOffset: (idx - 1) * 1.1,
        });
      });

      // Real Kenney Trucks cruising the city streets too!
      const streetSpecs: Array<{ key: string; axis: 'x' | 'z'; lanePos: number; t: number; speed: number; dir: 1 | -1 }> = [
        { key: 'vehicle-truck-green', axis: 'z', lanePos: -1.55, t: -14, speed: 3.8, dir: 1 },
        { key: 'vehicle-truck-red', axis: 'z', lanePos: -2.85, t: 11, speed: 3.4, dir: -1 },
        { key: 'vehicle-truck-yellow', axis: 'x', lanePos: 2.05, t: -16, speed: 4.1, dir: 1 },
        { key: 'vehicle-truck-purple', axis: 'x', lanePos: 0.75, t: 14, speed: 3.6, dir: -1 },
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
      // Ignore network hiccup for optional CDN track preview
    }

    if (!this.disposed) {
      this.onAssetsReady?.(true, 'City ready!');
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

    const stoneMat = new Material3D({ baseColor: 0xe2e8f0, metallic: 0.05, roughness: 0.7 });
    const roofMat = new Material3D({ baseColor: 0x0f766e, metallic: 0.15, roughness: 0.45 });
    const clockMat = new Material3D({ baseColor: 0xfef9c3, metallic: 0.0, roughness: 0.35 });

    const base = new Mesh3D({ geometry: createBoxGeo(1.5, 0.6, 1.5), material: stoneMat, castShadow: true, receiveShadow: true });
    base.position.y = 0.3;
    group.addChild(base);

    const shaft = new Mesh3D({ geometry: createBoxGeo(1.0, 2.9, 1.0), material: stoneMat, castShadow: true });
    shaft.position.y = 2.05;
    group.addChild(shaft);

    const dial = new Mesh3D({ geometry: createCylinderGeo(0.34, 0.34, 1.08, 16, 'z', true), material: clockMat });
    dial.position.y = 2.95;
    group.addChild(dial);

    const spire = new Mesh3D({ geometry: createCylinderGeo(0.02, 0.8, 1.35, 4, 'y', true, true), material: roofMat, castShadow: true });
    spire.position.y = 4.15;
    spire.rotation.set(0, Math.PI * 0.25, 0);
    group.addChild(spire);

    this.view3d.root.addChild(group);
  }

  private createSelectionRing(x: number, z: number, radius: number, color: [number, number, number, number]): Mesh3D {
    const mat = new FlatMaterial({ baseColor: color, alphaMode: 'blend', doubleSided: true });
    setPolygonOffset(mat, -3);
    const ring = new Mesh3D({
      geometry: createDiscGeo(radius * 0.9, radius, 48),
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

    // Courtyard pavement around the classroom
    const yard = new Mesh3D({
      geometry: createBoxGeo(11.4, 0.1, 11.4),
      material: new Material3D({ baseColor: 0xe2e8f0, metallic: 0.0, roughness: 0.85 }),
      receiveShadow: true,
    });
    yard.position.y = 0.05;
    group.addChild(yard);

    // Brick campus border posts & front steps
    const brickMat = new Material3D({ baseColor: 0xb45309, metallic: 0.0, roughness: 0.78 });
    const frontGateL = new Mesh3D({ geometry: createBoxGeo(0.6, 1.6, 0.6), material: brickMat, castShadow: true });
    frontGateL.position.set(-1.8, 0.8, 5.4);
    const frontGateR = new Mesh3D({ geometry: createBoxGeo(0.6, 1.6, 0.6), material: brickMat, castShadow: true });
    frontGateR.position.set(1.8, 0.8, 5.4);
    group.addChild(frontGateL);
    group.addChild(frontGateR);

    // Flagpole in school yard
    const pole = new Mesh3D({
      geometry: createCylinderGeo(0.06, 0.08, 3.8, 10, 'y', true),
      material: new Material3D({ baseColor: 0xe2e8f0, metallic: 0.7, roughness: 0.25 }),
      castShadow: true,
    });
    pole.position.set(-4.6, 1.9, 4.7);
    group.addChild(pole);

    this.flagMesh = new Mesh3D({
      geometry: createBoxGeo(1.05, 0.56, 0.05),
      material: new Material3D({ baseColor: 0xf59e0b, metallic: 0.0, roughness: 0.7 }),
    });
    this.flagMesh.position.set(-4.05, 3.45, 4.7);
    group.addChild(this.flagMesh);

    // Floating 3D Pencil emblem spinning gently above the open classroom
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
    this.pencilEmblem.position.set(0, 4.4, 0);
    this.pencilEmblem.rotation.set(0.35, 0.5, 0.2);
    group.addChild(this.pencilEmblem);

    this.view3d.root.addChild(group);

    const ring = this.createSelectionRing(cx, cz, 6.4, [0.98, 0.76, 0.14, 0.85]);
    this.landmarks.push({
      id: 'school-days',
      x: cx,
      z: cz,
      labelY: 5.0,
      hitRadius: 6.4,
      ringMesh: ring,
    });
  }

  private buildBallGuysArena(cx: number, cz: number): void {
    const group = new Container3D();
    group.position.set(cx, 0, cz);

    const deck = new Mesh3D({
      geometry: createCylinderGeo(4.8, 5.0, 0.14, 28, 'y', true),
      material: new Material3D({ baseColor: 0xf8fafc, metallic: 0.0, roughness: 0.8 }),
      receiveShadow: true,
    });
    deck.position.y = 0.07;
    group.addChild(deck);

    // Ball Guys Hazard-Rim Jar Base
    const jarBase = new Mesh3D({
      geometry: createCylinderGeo(2.9, 3.1, 0.5, 28, 'y', true),
      material: new Material3D({ baseColor: 0x0f172a, metallic: 0.2, roughness: 0.4 }),
      castShadow: true,
    });
    jarBase.position.y = 0.35;
    group.addChild(jarBase);

    // Translucent-style Jar Walls (vertical glass ribs + hazard yellow rim!)
    const rimYellow = new Material3D({ baseColor: 0xfacc15, metallic: 0.1, roughness: 0.35 });
    const rimDark = new Material3D({ baseColor: 0x0f172a, metallic: 0.1, roughness: 0.45 });
    const segs = 16;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const hx = Math.cos(a) * 2.85;
      const hz = Math.sin(a) * 2.85;
      const hazardSeg = new Mesh3D({
        geometry: createBoxGeo(1.05, 0.24, 0.22),
        material: i % 2 === 0 ? rimYellow : rimDark,
      });
      hazardSeg.position.set(hx, 2.55, hz);
      hazardSeg.rotation.set(0, -a + Math.PI * 0.5, 0);
      group.addChild(hazardSeg);
    }

    // Mechanical Claw Gantry above the Jar
    const gantryMat = new Material3D({ baseColor: 0x64748b, metallic: 0.75, roughness: 0.3 });
    for (const sx of [-3.4, 3.4]) {
      const post = new Mesh3D({ geometry: createCylinderGeo(0.14, 0.16, 4.2, 10, 'y', true), material: gantryMat, castShadow: true });
      post.position.set(sx, 2.1, 0);
      group.addChild(post);
    }
    const crossBar = new Mesh3D({ geometry: createBoxGeo(7.2, 0.22, 0.26), material: gantryMat, castShadow: true });
    crossBar.position.set(0, 4.25, 0);
    group.addChild(crossBar);

    this.clawGroup = new Container3D();
    const clawHead = new Mesh3D({ geometry: createCylinderGeo(0.28, 0.34, 0.45, 12, 'y', true), material: rimYellow, castShadow: true });
    this.clawGroup.addChild(clawHead);
    for (const prongAngle of [0, 2.1, 4.2]) {
      const prong = new Mesh3D({ geometry: createBoxGeo(0.1, 0.55, 0.1), material: gantryMat });
      prong.position.set(Math.cos(prongAngle) * 0.34, -0.35, Math.sin(prongAngle) * 0.34);
      this.clawGroup.addChild(prong);
    }
    this.clawGroup.position.set(0, 3.65, 0);
    group.addChild(this.clawGroup);

    // Living Squishy Ball Guys with Cartoon Eyes inside the Jar!
    const ballDefs = [
      { x: 0, z: 0, r: 0.82, color: 0x10b981, phase: 0 },
      { x: -1.3, z: 0.85, r: 0.58, color: 0xf43f5e, phase: 1.5 },
      { x: 1.25, z: -0.75, r: 0.64, color: 0xf97316, phase: 3.1 },
      { x: 0.75, z: 1.35, r: 0.52, color: 0x38bdf8, phase: 4.4 },
      { x: -0.9, z: -1.25, r: 0.55, color: 0xa855f7, phase: 2.2 },
    ];
    const whiteMat = new Material3D({ baseColor: 0xffffff, metallic: 0.0, roughness: 0.2 });
    const blackMat = new Material3D({ baseColor: 0x0f172a, metallic: 0.0, roughness: 0.2 });

    for (const b of ballDefs) {
      const ballRoot = new Container3D();
      const body = new Mesh3D({
        geometry: createCylinderGeo(b.r * 0.88, b.r, b.r * 1.35, 16, 'y', true),
        material: new Material3D({ baseColor: b.color, metallic: 0.05, roughness: 0.22 }),
        castShadow: true,
      });
      ballRoot.addChild(body);

      // Expressive cartoon eyes facing +Z
      for (const ex of [-b.r * 0.28, b.r * 0.28]) {
        const sclera = new Mesh3D({
          geometry: createCylinderGeo(b.r * 0.2, b.r * 0.2, 0.08, 12, 'z', true),
          material: whiteMat,
        });
        sclera.position.set(ex, b.r * 0.14, b.r * 0.92);
        ballRoot.addChild(sclera);

        const pupil = new Mesh3D({
          geometry: createCylinderGeo(b.r * 0.1, b.r * 0.1, 0.09, 10, 'z', true),
          material: blackMat,
        });
        pupil.position.set(ex, b.r * 0.14, b.r * 0.94);
        ballRoot.addChild(pupil);
      }

      const baseY = 0.62 + b.r * 0.68;
      ballRoot.position.set(b.x, baseY, b.z);
      group.addChild(ballRoot);
      this.bouncingBalls.push({ root: ballRoot, baseY, phase: b.phase, amp: 0.42 });
    }

    this.view3d.root.addChild(group);

    const ring = this.createSelectionRing(cx, cz, 5.4, [0.16, 0.88, 0.52, 0.84]);
    this.landmarks.push({
      id: 'ball-guys',
      x: cx,
      z: cz,
      labelY: 4.9,
      hitRadius: 5.4,
      ringMesh: ring,
    });
  }

  private buildCitySkyline(): void {
    const buildings: Array<[number, number, number, number, number, number]> = [
      [-14.2, 2.5, 3.2, 3.6, 2.8, 0xfbbf24],
      [-20.5, -5.0, 2.8, 5.4, 3.2, 0x93c5fd],
      [-20.5, 8.2, 3.0, 4.4, 3.4, 0xfda4af],
      [-17.2, -13.0, 3.4, 4.2, 3.0, 0xc4b5fd],
      [1.2, -11.5, 3.2, 5.8, 3.2, 0x60a5fa],
      [6.2, -13.2, 3.6, 7.0, 3.4, 0x64748b],
      [12.2, -13.5, 3.2, 4.9, 3.0, 0xfcd34d],
      [17.5, -11.8, 3.0, 4.0, 3.0, 0x86efac],
      [1.8, 12.6, 3.4, 4.8, 3.0, 0xfdba74],
      [-3.5, 16.5, 4.2, 6.0, 3.2, 0x818cf8],
      [9.2, 16.4, 3.6, 4.0, 3.0, 0x6ee7b7],
      [17.5, 15.2, 3.2, 4.6, 3.2, 0xf9a8d4],
    ];

    const roofMat = new Material3D({ baseColor: 0x334155, metallic: 0.1, roughness: 0.7 });
    const winMat = new Material3D({ baseColor: 0xe0f2fe, metallic: 0.4, roughness: 0.15 });

    for (const [x, z, w, h, d, col] of buildings) {
      const b = new Mesh3D({
        geometry: createBoxGeo(w, h, d),
        material: new Material3D({ baseColor: col, metallic: 0.08, roughness: 0.65 }),
        castShadow: true,
        receiveShadow: true,
      });
      b.position.set(x, h * 0.5, z);
      this.view3d.root.addChild(b);

      const cap = new Mesh3D({
        geometry: createBoxGeo(w + 0.18, 0.18, d + 0.18),
        material: roofMat,
      });
      cap.position.set(x, h + 0.09, z);
      this.view3d.root.addChild(cap);

      // Building window bands
      for (let wy = 1.2; wy < h - 0.6; wy += 1.15) {
        const band = new Mesh3D({
          geometry: createBoxGeo(w + 0.04, 0.42, d * 0.72),
          material: winMat,
        });
        band.position.set(x, wy, z);
        this.view3d.root.addChild(band);
      }
    }
  }

  private buildCityTrees(): void {
    const spots: Array<[number, number]> = [
      [-4.8, -3.5], [-4.8, -9.8], [-4.8, 5.5], [-4.8, 12.0],
      [1.2, -4.8], [1.2, 6.4], [1.2, -17.5], [-14.2, 15.2],
      [-21.2, -1.0], [-21.2, 4.2], [20.2, -3.5], [20.2, 8.6],
      [-7.2, -18.2], [5.8, -18.2], [13.5, -18.2],
    ];

    const trunkMat = new Material3D({ baseColor: 0x78350f, metallic: 0.0, roughness: 0.9 });
    const leafMat = new Material3D({ baseColor: 0x15803d, metallic: 0.0, roughness: 0.85 });

    for (const [x, z] of spots) {
      const trunk = new Mesh3D({
        geometry: createCylinderGeo(0.14, 0.2, 0.9, 8, 'y', true),
        material: trunkMat,
        castShadow: true,
      });
      trunk.position.set(x, 0.45, z);
      this.view3d.root.addChild(trunk);

      const crown = new Mesh3D({
        geometry: createCylinderGeo(0.15, 0.88, 1.55, 10, 'y', true),
        material: leafMat,
        castShadow: true,
      });
      crown.position.set(x, 1.48, z);
      this.view3d.root.addChild(crown);
    }
  }

  private buildClouds(): void {
    const cloudMat = new Material3D({ baseColor: 0xffffff, metallic: 0.0, roughness: 0.95 });
    const positions: Array<[number, number, number, number]> = [
      [-16, 15.5, -12, 0.45],
      [7, 16.5, -15, 0.35],
      [16, 14.5, 10, 0.5],
      [-9, 17.0, 14, 0.4],
    ];
    for (const [x, y, z, spd] of positions) {
      const g = new Container3D();
      const c1 = new Mesh3D({ geometry: createBoxGeo(3.6, 0.85, 1.8), material: cloudMat });
      const c2 = new Mesh3D({ geometry: createBoxGeo(2.1, 0.75, 1.5), material: cloudMat });
      c2.position.set(0.4, 0.55, 0);
      g.addChild(c1);
      g.addChild(c2);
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
    this.targetDist = Math.max(12, Math.min(44, this.targetDist + delta * 0.02));
  }

  focusOnLandmark(id: CityLandmarkId | null): void {
    this.focusZoomId = id;
    if (!id) {
      this.targetLook.set(-0.4, 1.0, 0.5);
      this.targetDist = 31.0;
      this.targetPitch = 0.62;
      return;
    }
    const lm = this.landmarks.find((l) => l.id === id);
    if (!lm) return;
    this.targetLook.set(lm.x, 1.0, lm.z);
    this.targetDist = 14.5;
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
    this.view3d.camera.far = 200;
    this.view3d.camera.position.copyFrom(this.camPos);
    this.view3d.camera.lookAt(this.lookTarget);
  }

  private sampleCircuit(t: number, laneOffset: number): { x: number; z: number; yaw: number } {
    const pts = MINI_CIRCUIT_WAYPOINTS;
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
      this.targetYaw += dt * 0.032;
    }

    this.updateCamera(dt);

    // Animate School Pencil & Flag
    if (this.pencilEmblem) {
      this.pencilEmblem.position.y = 4.45 + Math.sin(this.elapsed * 2.2) * 0.22;
      this.pencilEmblem.rotation.y = this.elapsed * 0.9;
    }
    if (this.flagMesh) {
      this.flagMesh.rotation.y = Math.sin(this.elapsed * 4.0) * 0.22;
    }

    // Animate Ball Guys & Claw
    if (this.clawGroup) {
      this.clawGroup.position.x = Math.sin(this.elapsed * 1.1) * 1.3;
    }
    for (const b of this.bouncingBalls) {
      const bounce = Math.abs(Math.sin(this.elapsed * 2.8 + b.phase));
      b.root.position.y = b.baseY + bounce * b.amp;
      const squish = bounce < 0.15 ? 1.12 : 1.0;
      b.root.scale.set(squish, 1 / squish, squish);
    }

    // Animate Kenney GT Trucks around the real track
    for (const r of this.trackRacers) {
      r.progress = (r.progress + r.speed * dt) % 1;
      const pose = this.sampleCircuit(r.progress, r.laneOffset);
      r.mesh.position.set(pose.x, 0.0, pose.z);
      _q.setFromAxisAngle(_yAxis, pose.yaw);
      r.mesh.quaternion.copyFrom(_q);
    }

    // Animate Kenney Trucks cruising the city streets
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

    // Drift Clouds
    for (const cl of this.clouds) {
      cl.mesh.position.x += cl.speed * dt;
      if (cl.mesh.position.x > 30) cl.mesh.position.x = -30;
    }

    // Pulse selection rings
    for (const lm of this.landmarks) {
      const active = this.hoveredId === lm.id || this.focusZoomId === lm.id;
      const s = active ? 1.06 + Math.sin(this.elapsed * 7) * 0.04 : 1.0 + Math.sin(this.elapsed * 2.5) * 0.015;
      lm.ringMesh.scale.set(s, 1, s);
    }

    // Update projected 2D landmark pins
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
