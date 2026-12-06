import { Container3D, DirectionalLight, FlatMaterial, Material3D, Mesh3D, Vector3, View3D } from '@pixi/3d';
import { Application } from 'pixi.js';
import { rendererPreference } from '../racing/engine/getPreference';
import { createBoxGeo, createCylinderGeo, createDiscGeo, setPolygonOffset } from '../school-days/engine/ProceduralGeo';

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

interface TrafficCar {
  mesh: Container3D;
  axis: 'x' | 'z';
  lanePos: number;
  t: number;
  speed: number;
  dir: 1 | -1;
}

interface TrackRacer {
  mesh: Container3D;
  angle: number;
  speed: number;
  radiusOffset: number;
}

interface BouncingBall {
  mesh: Mesh3D;
  baseY: number;
  phase: number;
  amp: number;
}

const TRACK_CENTER_X = 9.2;
const TRACK_CENTER_Z = 2.6;
const TRACK_RX = 6.4;
const TRACK_RZ = 8.4;

const SCHOOL_X = -9.0;
const SCHOOL_Z = -6.8;

const BALLS_X = -8.6;
const BALLS_Z = 8.2;

export class CityHub3D {
  app: Application;
  view3d: View3D;
  canvas: HTMLCanvasElement;

  private landmarks: LandmarkDef[] = [];
  private hoveredId: CityLandmarkId | null = null;
  private focusZoomId: CityLandmarkId | null = null;

  // Animated city elements
  private pencilEmblem!: Container3D;
  private flagMesh!: Mesh3D;
  private trafficCars: TrafficCar[] = [];
  private trackRacers: TrackRacer[] = [];
  private bouncingBalls: BouncingBall[] = [];
  private clouds: Array<{ mesh: Container3D; speed: number }> = [];

  // Orbit camera state
  private orbitYaw = -0.52;
  private orbitPitch = 0.62;
  private orbitDist = 28.5;
  private targetYaw = -0.52;
  private targetPitch = 0.62;
  private targetDist = 28.5;
  private lookTarget = new Vector3(0, 0.8, 0.4);
  private targetLook = new Vector3(0, 0.8, 0.4);
  private camPos = new Vector3();
  private camFov = 45;
  private elapsed = 0;

  private onProjections?: (items: LandmarkProjection[]) => void;

  private constructor(
    app: Application,
    view3d: View3D,
    canvas: HTMLCanvasElement,
    onProjections?: (items: LandmarkProjection[]) => void,
  ) {
    this.app = app;
    this.view3d = view3d;
    this.canvas = canvas;
    this.onProjections = onProjections;
  }

  static async create(
    canvas: HTMLCanvasElement,
    onProjections?: (items: LandmarkProjection[]) => void,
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
      fog: { type: 'linear', color: 0xbfdbfe, near: 44, far: 92 },
    });
    app.stage.addChild(view3d);

    const sun = new DirectionalLight({
      color: 0xfff3d6,
      intensity: 2.3,
      castShadow: true,
      shadow: {
        bias: 0.0007,
        normalBias: 0.04,
        maxDistance: 46,
        cascades: 2,
        lambda: 0.6,
      },
    });
    sun.position.set(18, 24, -14);
    sun.lookAt({ x: 0, y: 0, z: 0 });
    view3d.root.addChild(sun);

    const fill = new DirectionalLight({
      color: 0xbae6fd,
      intensity: 0.8,
      castShadow: false,
    });
    fill.position.set(-16, 14, 16);
    fill.lookAt({ x: 0, y: 0, z: 0 });
    view3d.root.addChild(fill);

    const city = new CityHub3D(app, view3d, canvas, onProjections);
    city.buildWorld();
    city.updateCamera(1);

    app.ticker.add(() => {
      const dt = Math.min(app.ticker.deltaMS / 1000, 1 / 30);
      city.update(dt);
    });

    return city;
  }

  private buildWorld(): void {
    const root = this.view3d.root;

    // 1. Ground island + river/water border
    const ocean = new Mesh3D({
      geometry: createBoxGeo(140, 0.4, 140),
      material: new Material3D({ baseColor: 0x38bdf8, metallic: 0.1, roughness: 0.2 }),
      receiveShadow: true,
    });
    ocean.position.set(0, -0.5, 0);
    root.addChild(ocean);

    const grass = new Mesh3D({
      geometry: createBoxGeo(42, 0.5, 42),
      material: new Material3D({ baseColor: 0x65a30d, metallic: 0.0, roughness: 0.92 }),
      receiveShadow: true,
    });
    grass.position.set(0, -0.25, 0);
    root.addChild(grass);

    // Concrete city base blocks
    const sidewalkMat = new Material3D({ baseColor: 0xcbd5e1, metallic: 0.0, roughness: 0.85 });
    const asphaltMat = new Material3D({ baseColor: 0x334155, metallic: 0.05, roughness: 0.8 });

    // Main avenues: North-South & East-West
    const roadNS = new Mesh3D({ geometry: createBoxGeo(2.6, 0.05, 40), material: asphaltMat, receiveShadow: true });
    roadNS.position.set(-1.5, 0.025, 0);
    root.addChild(roadNS);

    const roadEW = new Mesh3D({ geometry: createBoxGeo(40, 0.05, 2.6), material: asphaltMat, receiveShadow: true });
    roadEW.position.set(0, 0.025, 1.0);
    root.addChild(roadEW);

    const roadWestLoop = new Mesh3D({ geometry: createBoxGeo(2.0, 0.05, 28), material: asphaltMat, receiveShadow: true });
    roadWestLoop.position.set(-15.5, 0.025, 0);
    root.addChild(roadWestLoop);

    const roadNorth = new Mesh3D({ geometry: createBoxGeo(26, 0.05, 2.0), material: asphaltMat, receiveShadow: true });
    roadNorth.position.set(-4, 0.025, -13.5);
    root.addChild(roadNorth);

    // Dashed lane markings along avenues
    const stripeMat = new FlatMaterial({ baseColor: [0.98, 0.85, 0.3, 0.9] });
    setPolygonOffset(stripeMat, -2);
    for (let z = -18; z <= 18; z += 2.2) {
      const s = new Mesh3D({ geometry: createBoxGeo(0.14, 0.01, 1.0), material: stripeMat });
      s.position.set(-1.5, 0.056, z);
      root.addChild(s);
    }
    for (let x = -18; x <= 18; x += 2.2) {
      const s = new Mesh3D({ geometry: createBoxGeo(1.0, 0.01, 0.14), material: stripeMat });
      s.position.set(x, 0.056, 1.0);
      root.addChild(s);
    }

    // Central Town Plaza & Clock Tower
    const plaza = new Mesh3D({ geometry: createCylinderGeo(3.1, 3.2, 0.12, 24, 'y', true), material: sidewalkMat, receiveShadow: true });
    plaza.position.set(-1.5, 0.06, 1.0);
    root.addChild(plaza);
    this.buildClockTower(-1.5, 1.0);

    // 2. LANDMARK 1: SCHOOL CAMPUS -> School Days 3D
    this.buildSchoolCampus(SCHOOL_X, SCHOOL_Z);

    // 3. LANDMARK 2: GRAND PRIX TRACK -> Mini Battle Racing
    this.buildRaceTrackDistrict(TRACK_CENTER_X, TRACK_CENTER_Z);

    // 4. LANDMARK 3: BALL GUYS PAVILION -> Ball Guys
    this.buildBallGuysPavilion(BALLS_X, BALLS_Z);

    // 5. City Skyline Buildings, Houses, Trees, Streetlights & Clouds
    this.buildCitySkyline();
    this.buildCityTrees();
    this.buildTrafficCars();
    this.buildClouds();
  }

  private buildClockTower(x: number, z: number): void {
    const group = new Container3D();
    group.position.set(x, 0.12, z);

    const stoneMat = new Material3D({ baseColor: 0xe2e8f0, metallic: 0.05, roughness: 0.7 });
    const roofMat = new Material3D({ baseColor: 0x0f766e, metallic: 0.15, roughness: 0.45 });
    const clockMat = new Material3D({ baseColor: 0xfef9c3, metallic: 0.0, roughness: 0.35 });

    const base = new Mesh3D({ geometry: createBoxGeo(1.4, 0.6, 1.4), material: stoneMat, castShadow: true, receiveShadow: true });
    base.position.y = 0.3;
    group.addChild(base);

    const shaft = new Mesh3D({ geometry: createBoxGeo(0.95, 2.8, 0.95), material: stoneMat, castShadow: true });
    shaft.position.y = 2.0;
    group.addChild(shaft);

    const dial = new Mesh3D({ geometry: createCylinderGeo(0.32, 0.32, 1.02, 16, 'z', true), material: clockMat });
    dial.position.y = 2.9;
    group.addChild(dial);

    const spire = new Mesh3D({ geometry: createCylinderGeo(0.02, 0.75, 1.3, 4, 'y', true, true), material: roofMat, castShadow: true });
    spire.position.y = 4.05;
    spire.rotation.set(0, Math.PI * 0.25, 0);
    group.addChild(spire);

    this.view3d.root.addChild(group);
  }

  private createSelectionRing(x: number, z: number, radius: number, color: [number, number, number, number]): Mesh3D {
    const mat = new FlatMaterial({ baseColor: color, alphaMode: 'blend', doubleSided: true });
    setPolygonOffset(mat, -3);
    const ring = new Mesh3D({
      geometry: createDiscGeo(radius * 0.88, radius, 44),
      material: mat,
      castShadow: false,
    });
    ring.position.set(x, 0.09, z);
    this.view3d.root.addChild(ring);
    return ring;
  }

  private buildSchoolCampus(cx: number, cz: number): void {
    const group = new Container3D();
    group.position.set(cx, 0, cz);

    // Courtyard pavement
    const yard = new Mesh3D({
      geometry: createBoxGeo(9.6, 0.1, 8.6),
      material: new Material3D({ baseColor: 0xe2e8f0, metallic: 0.0, roughness: 0.85 }),
      receiveShadow: true,
    });
    yard.position.y = 0.05;
    group.addChild(yard);

    const brickMat = new Material3D({ baseColor: 0xb45309, metallic: 0.0, roughness: 0.78 });
    const trimMat = new Material3D({ baseColor: 0xfef3c7, metallic: 0.05, roughness: 0.55 });
    const roofMat = new Material3D({ baseColor: 0x7f1d1d, metallic: 0.1, roughness: 0.65 });
    const winMat = new Material3D({ baseColor: 0xbae6fd, metallic: 0.35, roughness: 0.15 });

    // Main 2-story school building
    const mainHall = new Mesh3D({ geometry: createBoxGeo(6.4, 2.7, 3.4), material: brickMat, castShadow: true, receiveShadow: true });
    mainHall.position.set(0, 1.45, -1.3);
    group.addChild(mainHall);

    // Left & right classroom wings
    for (const side of [-1, 1]) {
      const wing = new Mesh3D({ geometry: createBoxGeo(2.0, 2.1, 4.2), material: brickMat, castShadow: true, receiveShadow: true });
      wing.position.set(side * 3.4, 1.15, -0.4);
      group.addChild(wing);

      const wingRoof = new Mesh3D({ geometry: createBoxGeo(2.2, 0.35, 4.4), material: roofMat, castShadow: true });
      wingRoof.position.set(side * 3.4, 2.35, -0.4);
      group.addChild(wingRoof);
    }

    // Sloped roof & clock pediment
    const roof = new Mesh3D({ geometry: createBoxGeo(6.7, 0.45, 3.7), material: roofMat, castShadow: true });
    roof.position.set(0, 3.0, -1.3);
    group.addChild(roof);

    const portico = new Mesh3D({ geometry: createBoxGeo(2.1, 2.2, 1.1), material: trimMat, castShadow: true });
    portico.position.set(0, 1.2, 0.65);
    group.addChild(portico);

    const door = new Mesh3D({
      geometry: createBoxGeo(1.0, 1.4, 0.12),
      material: new Material3D({ baseColor: 0x451a03, metallic: 0.1, roughness: 0.6 }),
    });
    door.position.set(0, 0.8, 1.21);
    group.addChild(door);

    // Classroom windows across front facade
    for (const wx of [-2.2, -1.4, 1.4, 2.2]) {
      for (const wy of [1.0, 2.1]) {
        const win = new Mesh3D({ geometry: createBoxGeo(0.55, 0.6, 0.08), material: winMat });
        win.position.set(wx, wy, 0.42);
        group.addChild(win);
      }
    }

    // Flagpole in school courtyard
    const pole = new Mesh3D({
      geometry: createCylinderGeo(0.05, 0.07, 3.4, 10, 'y', true),
      material: new Material3D({ baseColor: 0xe2e8f0, metallic: 0.7, roughness: 0.25 }),
      castShadow: true,
    });
    pole.position.set(-2.3, 1.75, 2.3);
    group.addChild(pole);

    this.flagMesh = new Mesh3D({
      geometry: createBoxGeo(0.95, 0.52, 0.04),
      material: new Material3D({ baseColor: 0xf59e0b, metallic: 0.0, roughness: 0.7 }),
    });
    this.flagMesh.position.set(-1.82, 3.1, 2.3);
    group.addChild(this.flagMesh);

    // School yard wooden benches
    const woodMat = new Material3D({ baseColor: 0x92400e, metallic: 0.0, roughness: 0.8 });
    for (const bx of [1.9, 3.1]) {
      const bench = new Mesh3D({ geometry: createBoxGeo(0.85, 0.36, 0.48), material: woodMat, castShadow: true });
      bench.position.set(bx, 0.28, 2.4);
      group.addChild(bench);
    }

    // Giant floating 3D Pencil emblem spinning gently above the school!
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
    this.pencilEmblem.position.set(0, 4.4, -0.4);
    this.pencilEmblem.rotation.set(0.35, 0.5, 0.2);
    group.addChild(this.pencilEmblem);

    this.view3d.root.addChild(group);

    const ring = this.createSelectionRing(cx, cz, 5.4, [0.98, 0.76, 0.14, 0.85]);
    this.landmarks.push({
      id: 'school-days',
      x: cx,
      z: cz,
      labelY: 4.9,
      hitRadius: 5.5,
      ringMesh: ring,
    });
  }

  private buildRaceTrackDistrict(cx: number, cz: number): void {
    const group = new Container3D();
    group.position.set(cx, 0, cz);

    // Stadium infield pad
    const infield = new Mesh3D({
      geometry: createCylinderGeo(7.5, 7.6, 0.08, 36, 'y', true),
      material: new Material3D({ baseColor: 0x4d7c0f, metallic: 0.0, roughness: 0.9 }),
      receiveShadow: true,
    });
    infield.scale.set(1.0, 1.0, TRACK_RZ / TRACK_RX);
    infield.position.y = 0.04;
    group.addChild(infield);

    // Oval Asphalt Track Segments
    const roadMat = new Material3D({ baseColor: 0x1e293b, metallic: 0.05, roughness: 0.75 });
    const curbRedMat = new Material3D({ baseColor: 0xef4444, metallic: 0.0, roughness: 0.65 });
    const curbWhiteMat = new Material3D({ baseColor: 0xf8fafc, metallic: 0.0, roughness: 0.65 });
    const segs = 36;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const px = Math.cos(a) * TRACK_RX;
      const pz = Math.sin(a) * TRACK_RZ;
      const tx = -Math.sin(a) * TRACK_RX;
      const tz = Math.cos(a) * TRACK_RZ;
      const yaw = Math.atan2(tx, tz);

      const seg = new Mesh3D({ geometry: createBoxGeo(2.3, 0.1, 1.75), material: roadMat, receiveShadow: true });
      seg.position.set(px, 0.06, pz);
      seg.rotation.set(0, yaw, 0);
      group.addChild(seg);

      // Outer curb alternating red/white
      const outerX = Math.cos(a) * (TRACK_RX + 1.22);
      const outerZ = Math.sin(a) * (TRACK_RZ + 1.22);
      const curb = new Mesh3D({
        geometry: createBoxGeo(0.28, 0.14, 1.5),
        material: i % 2 === 0 ? curbRedMat : curbWhiteMat,
      });
      curb.position.set(outerX, 0.08, outerZ);
      curb.rotation.set(0, yaw, 0);
      group.addChild(curb);
    }

    // Start / Finish Checkered Gantry Arch
    const gantryX = -TRACK_RX;
    const gantryZ = 0;
    const pillarMat = new Material3D({ baseColor: 0xe2e8f0, metallic: 0.5, roughness: 0.35 });
    for (const side of [-1.35, 1.35]) {
      const post = new Mesh3D({ geometry: createBoxGeo(0.24, 2.2, 0.24), material: pillarMat, castShadow: true });
      post.position.set(gantryX + side, 1.1, gantryZ);
      group.addChild(post);
    }
    const banner = new Mesh3D({
      geometry: createBoxGeo(3.1, 0.62, 0.35),
      material: new Material3D({ baseColor: 0x0284c7, metallic: 0.2, roughness: 0.35 }),
      castShadow: true,
    });
    banner.position.set(gantryX, 2.35, gantryZ);
    group.addChild(banner);

    // Pit-lane Garage & Grandstand
    const stand = new Mesh3D({
      geometry: createBoxGeo(1.8, 1.6, 5.2),
      material: new Material3D({ baseColor: 0x475569, metallic: 0.1, roughness: 0.7 }),
      castShadow: true,
    });
    stand.position.set(TRACK_RX + 2.8, 0.8, 0);
    group.addChild(stand);

    const canopy = new Mesh3D({
      geometry: createBoxGeo(2.4, 0.22, 5.5),
      material: new Material3D({ baseColor: 0xdc2626, metallic: 0.15, roughness: 0.5 }),
      castShadow: true,
    });
    canopy.position.set(TRACK_RX + 2.6, 2.0, 0);
    group.addChild(canopy);

    // Pit Garage inside infield
    const garage = new Mesh3D({
      geometry: createBoxGeo(3.2, 1.2, 2.4),
      material: new Material3D({ baseColor: 0xf8fafc, metallic: 0.1, roughness: 0.5 }),
      castShadow: true,
    });
    garage.position.set(0, 0.65, -2.5);
    group.addChild(garage);

    // Two animated miniature GT race cars circling the track!
    const racerColors = [0xef4444, 0xfacc15];
    racerColors.forEach((col, idx) => {
      const car = this.buildMiniCar(col);
      group.addChild(car);
      this.trackRacers.push({
        mesh: car,
        angle: idx * Math.PI,
        speed: 0.95 + idx * 0.18,
        radiusOffset: idx === 0 ? -0.38 : 0.38,
      });
    });

    this.view3d.root.addChild(group);

    const ring = this.createSelectionRing(cx, cz, 8.8, [0.22, 0.74, 0.98, 0.82]);
    this.landmarks.push({
      id: 'racing',
      x: cx,
      z: cz,
      labelY: 3.4,
      hitRadius: 8.8,
      ringMesh: ring,
    });
  }

  private buildBallGuysPavilion(cx: number, cz: number): void {
    const group = new Container3D();
    group.position.set(cx, 0, cz);

    const deck = new Mesh3D({
      geometry: createCylinderGeo(4.4, 4.6, 0.14, 28, 'y', true),
      material: new Material3D({ baseColor: 0xfef3c7, metallic: 0.0, roughness: 0.8 }),
      receiveShadow: true,
    });
    deck.position.y = 0.07;
    group.addChild(deck);

    // Central Arcade Jar / Arena Base
    const base = new Mesh3D({
      geometry: createCylinderGeo(2.4, 2.6, 0.55, 24, 'y', true),
      material: new Material3D({ baseColor: 0x059669, metallic: 0.15, roughness: 0.4 }),
      castShadow: true,
    });
    base.position.y = 0.4;
    group.addChild(base);

    // 4 Colorful Pillars & Marquee Canopy
    const pillarColors = [0xf43f5e, 0x3b82f6, 0xfacc15, 0xa855f7];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const p = new Mesh3D({
        geometry: createCylinderGeo(0.18, 0.18, 2.7, 12, 'y', true),
        material: new Material3D({ baseColor: pillarColors[i], metallic: 0.15, roughness: 0.35 }),
        castShadow: true,
      });
      p.position.set(Math.cos(a) * 2.5, 1.45, Math.sin(a) * 2.5);
      group.addChild(p);
    }

    const dome = new Mesh3D({
      geometry: createCylinderGeo(0.6, 3.0, 1.15, 24, 'y', true),
      material: new Material3D({ baseColor: 0x10b981, metallic: 0.2, roughness: 0.35 }),
      castShadow: true,
    });
    dome.position.y = 3.2;
    group.addChild(dome);

    // Bouncing colorful Ball Guys inside the pavilion!
    const ballDefs = [
      { x: 0, z: 0, r: 0.72, color: 0x22c55e, phase: 0 },
      { x: -1.1, z: 0.7, r: 0.5, color: 0xf43f5e, phase: 1.5 },
      { x: 1.0, z: -0.6, r: 0.56, color: 0xf97316, phase: 3.1 },
      { x: 0.6, z: 1.1, r: 0.45, color: 0x38bdf8, phase: 4.4 },
    ];
    for (const b of ballDefs) {
      const mesh = new Mesh3D({
        geometry: createCylinderGeo(b.r * 0.85, b.r, b.r * 1.45, 16, 'y', true),
        material: new Material3D({ baseColor: b.color, metallic: 0.05, roughness: 0.25 }),
        castShadow: true,
      });
      const baseY = 0.72 + b.r * 0.7;
      mesh.position.set(b.x, baseY, b.z);
      group.addChild(mesh);
      this.bouncingBalls.push({ mesh, baseY, phase: b.phase, amp: 0.38 });
    }

    this.view3d.root.addChild(group);

    const ring = this.createSelectionRing(cx, cz, 4.9, [0.16, 0.88, 0.52, 0.82]);
    this.landmarks.push({
      id: 'ball-guys',
      x: cx,
      z: cz,
      labelY: 4.3,
      hitRadius: 5.0,
      ringMesh: ring,
    });
  }

  private buildMiniCar(color: number): Container3D {
    const car = new Container3D();
    const body = new Mesh3D({
      geometry: createBoxGeo(0.62, 0.28, 1.15),
      material: new Material3D({ baseColor: color, metallic: 0.35, roughness: 0.25 }),
      castShadow: true,
    });
    body.position.y = 0.2;
    car.addChild(body);

    const cabin = new Mesh3D({
      geometry: createBoxGeo(0.46, 0.22, 0.55),
      material: new Material3D({ baseColor: 0xe0f2fe, metallic: 0.4, roughness: 0.15 }),
    });
    cabin.position.set(0, 0.42, -0.05);
    car.addChild(cabin);

    return car;
  }

  private buildCitySkyline(): void {
    const buildings: Array<[number, number, number, number, number, number]> = [
      // [x, z, w, h, d, color]
      [-12.5, 1.8, 3.2, 3.4, 2.8, 0xfbbf24], // Corner cafe
      [-16.8, -4.5, 2.8, 5.2, 3.2, 0x93c5fd], // Blue apartment
      [-16.8, 7.5, 3.0, 4.2, 3.4, 0xfda4af], // Coral apartment
      [-15.2, -11.5, 3.4, 4.0, 3.0, 0xc4b5fd], // Library block
      [0.8, -10.5, 3.2, 5.6, 3.2, 0x60a5fa], // Downtown tower
      [5.5, -11.8, 3.6, 6.8, 3.4, 0x64748b], // Office high-rise
      [11.2, -12.0, 3.2, 4.8, 3.0, 0xfcd34d], // Stationery shop
      [15.6, -10.2, 3.0, 3.8, 3.0, 0x86efac], // Tech studio
      [2.2, 11.8, 3.4, 4.6, 3.0, 0xfdba74], // Diner & arcade
      [-3.5, 14.5, 4.2, 5.8, 3.2, 0x818cf8], // City hall annex
      [8.5, 14.6, 3.6, 3.8, 3.0, 0x6ee7b7], // Paddock hotel
      [15.8, 13.8, 3.2, 4.5, 3.2, 0xf9a8d4], // Toy shop
    ];

    const roofMat = new Material3D({ baseColor: 0x334155, metallic: 0.1, roughness: 0.7 });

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
    }
  }

  private buildCityTrees(): void {
    const spots: Array<[number, number]> = [
      [-4.2, -3.2], [-4.2, -8.8], [-4.2, 5.2], [-4.2, 11.2],
      [1.2, -4.5], [1.2, 6.2], [1.2, -15.8], [-12.5, 13.5],
      [-18.2, -1.0], [-18.2, 3.8], [17.8, -3.5], [17.8, 8.2],
      [-6.5, -16.0], [5.8, -16.0], [13.0, -16.2],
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
        geometry: createCylinderGeo(0.15, 0.85, 1.5, 10, 'y', true),
        material: leafMat,
        castShadow: true,
      });
      crown.position.set(x, 1.45, z);
      this.view3d.root.addChild(crown);
    }
  }

  private buildTrafficCars(): void {
    const specs: Array<{ axis: 'x' | 'z'; lanePos: number; t: number; speed: number; dir: 1 | -1; color: number }> = [
      { axis: 'z', lanePos: -0.95, t: -12, speed: 3.6, dir: 1, color: 0x38bdf8 },
      { axis: 'z', lanePos: -2.05, t: 10, speed: 3.2, dir: -1, color: 0xf472b6 },
      { axis: 'x', lanePos: 1.55, t: -14, speed: 3.8, dir: 1, color: 0x22c55e },
      { axis: 'x', lanePos: 0.45, t: 15, speed: 3.4, dir: -1, color: 0xfb923c },
    ];

    for (const s of specs) {
      const car = this.buildMiniCar(s.color);
      car.scale.set(0.75, 0.75, 0.75);
      this.view3d.root.addChild(car);
      this.trafficCars.push({
        mesh: car,
        axis: s.axis,
        lanePos: s.lanePos,
        t: s.t,
        speed: s.speed,
        dir: s.dir,
      });
    }
  }

  private buildClouds(): void {
    const cloudMat = new Material3D({ baseColor: 0xffffff, metallic: 0.0, roughness: 0.95 });
    const positions: Array<[number, number, number, number]> = [
      [-14, 13.5, -10, 0.45],
      [6, 14.5, -14, 0.35],
      [14, 13.0, 9, 0.5],
      [-8, 15.0, 12, 0.4],
    ];
    for (const [x, y, z, spd] of positions) {
      const g = new Container3D();
      const c1 = new Mesh3D({ geometry: createBoxGeo(3.4, 0.85, 1.8), material: cloudMat });
      const c2 = new Mesh3D({ geometry: createBoxGeo(2.0, 0.75, 1.5), material: cloudMat });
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
    this.targetDist = Math.max(15, Math.min(40, this.targetDist + delta * 0.02));
  }

  focusOnLandmark(id: CityLandmarkId | null): void {
    this.focusZoomId = id;
    if (!id) {
      this.targetLook.set(0, 0.8, 0.4);
      this.targetDist = 28.5;
      this.targetPitch = 0.62;
      return;
    }
    const lm = this.landmarks.find((l) => l.id === id);
    if (!lm) return;
    this.targetLook.set(lm.x, 1.0, lm.z);
    this.targetDist = 14.5;
    this.targetPitch = 0.54;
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
    this.view3d.camera.far = 180;
    this.view3d.camera.position.copyFrom(this.camPos);
    this.view3d.camera.lookAt(this.lookTarget);
  }

  private update(dt: number): void {
    this.elapsed += dt;

    // Gentle idle drift when not zoomed in
    if (!this.focusZoomId) {
      this.targetYaw += dt * 0.035;
    }

    this.updateCamera(dt);

    // Animate School Pencil Emblem & Flag
    if (this.pencilEmblem) {
      this.pencilEmblem.position.y = 4.45 + Math.sin(this.elapsed * 2.2) * 0.22;
      this.pencilEmblem.rotation.y = this.elapsed * 0.9;
    }
    if (this.flagMesh) {
      this.flagMesh.rotation.y = Math.sin(this.elapsed * 4.0) * 0.22;
    }

    // Animate Race Track GT Cars
    for (const r of this.trackRacers) {
      r.angle += r.speed * dt;
      const rx = TRACK_RX + r.radiusOffset;
      const rz = TRACK_RZ + r.radiusOffset;
      const px = Math.cos(r.angle) * rx;
      const pz = Math.sin(r.angle) * rz;
      const tx = -Math.sin(r.angle) * rx;
      const tz = Math.cos(r.angle) * rz;
      r.mesh.position.set(px, 0.12, pz);
      r.mesh.rotation.set(0, Math.atan2(tx, tz), 0);
    }

    // Animate Bouncing Ball Guys
    for (const b of this.bouncingBalls) {
      const bounce = Math.abs(Math.sin(this.elapsed * 2.8 + b.phase));
      b.mesh.position.y = b.baseY + bounce * b.amp;
      const squish = bounce < 0.15 ? 1.12 : 1.0;
      b.mesh.scale.set(squish, 1 / squish, squish);
    }

    // Animate Street Traffic Cars
    for (const c of this.trafficCars) {
      c.t += c.dir * c.speed * dt;
      if (c.t > 19) c.t = -19;
      if (c.t < -19) c.t = 19;
      if (c.axis === 'z') {
        c.mesh.position.set(c.lanePos, 0.06, c.t);
        c.mesh.rotation.set(0, c.dir > 0 ? 0 : Math.PI, 0);
      } else {
        c.mesh.position.set(c.t, 0.06, c.lanePos);
        c.mesh.rotation.set(0, c.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 0);
      }
    }

    // Drift Clouds
    for (const cl of this.clouds) {
      cl.mesh.position.x += cl.speed * dt;
      if (cl.mesh.position.x > 28) cl.mesh.position.x = -28;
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
    this.app.destroy(false, { children: true });
  }
}
