import {
  Container3D,
  DirectionalLight,
  FlatMaterial,
  Material3D,
  Mesh3D,
  Model3D,
  Quaternion,
  Vector3,
  View3D,
} from '@pixi/3d';
import { Application, Assets } from 'pixi.js';
import { rendererPreference } from '../../racing/engine/getPreference';
import {
  createBoxGeo,
  createCylinderGeo,
  createRoofPrismGeo,
  createSphereGeo,
  destroyNode,
  setPolygonOffset,
} from '../../school-days/engine/ProceduralGeo';
import {
  CreatureKind,
  EdgeWarning,
  FlotsamKind,
  HudPopup,
  LastLightHudState,
  LastLightPhase,
} from '../types';
import { LastLightAudio } from './LastLightAudio';

const ISLAND_RADIUS = 4.6;
const LAMP_Y = 6.6;
const MAX_PANES = 5;
const NIGHT_DURATION = 90.0;
const TOUCHPAD_NIGHT_1_DURATION = 75.0;
const DAWN_DURATION = 5.0;
const DAWN_CARD_HOLD = 3.8;
const KRAKEN_MAX_HP = 1000;
const KRAKEN_FINAL_PHASE_HP = 260;

const MODEL_NAMES = [
  'abyssal_maw',
  'ember_moth',
  'gloom_eel',
  'gloom_ray',
  'kraken_head',
  'kraken_tentacle',
  'lantern_angler',
  'mossback',
  'shadow_eel',
  'skitter',
] as const;

interface ActiveCreature {
  id: number;
  kind: CreatureKind;
  mesh: Container3D;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  speed: number;
  radius: number;
  flying: boolean;
  underwater: boolean;
  phase: number;
  submerged: boolean;
  mossTimer: number;
  tinkCd: number;
  tutorialHarmless: boolean;
  dying: boolean;
  dyingTimer: number;
}

interface ActiveFlotsam {
  kind: FlotsamKind;
  mesh: Container3D;
  x: number;
  y: number;
  z: number;
  hp: number;
  vx: number;
  vz: number;
  phase: number;
  sinking: boolean;
  tinkCd: number;
}

interface KrakenTentacle {
  id: number;
  mesh: Container3D;
  weakMesh: Mesh3D;
  x: number;
  z: number;
  weakY: number;
  underwaterWeak: boolean;
  hp: number;
  maxHp: number;
  severed: boolean;
  windRemaining: number;
  windMax: number;
  phase: number;
  tinkCd: number;
}

interface SmokePuff {
  mesh: Mesh3D;
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
}

interface SparkParticle {
  mesh: Mesh3D;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

const _q = new Quaternion();
const _yAxis = new Vector3(0, 1, 0);

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / Math.max(0.0001, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function dirToQuatZ(dx: number, dy: number, dz: number): Quaternion {
  const yaw = Math.atan2(dx, dz);
  const horiz = Math.hypot(dx, dz) || 1e-5;
  const pitch = -Math.atan2(dy, horiz);
  const hy = yaw * 0.5;
  const hp = pitch * 0.5;
  const cy = Math.cos(hy);
  const sy = Math.sin(hy);
  const cp = Math.cos(hp);
  const sp = Math.sin(hp);
  return new Quaternion(cy * sp, sy * cp, -sy * sp, cy * cp);
}

export class LastLightEngine {
  app: Application;
  view3d: View3D;
  canvas: HTMLCanvasElement;

  private sources: Record<string, unknown> = {};
  private entityRoot = new Container3D();
  private fxRoot = new Container3D();
  private beamContainer = new Container3D();
  private beamWedge!: Mesh3D;
  private beamCore!: Mesh3D;
  private beamMat!: FlatMaterial;
  private coreMat!: FlatMaterial;

  private seaSurface!: Mesh3D;
  private seaMat!: FlatMaterial;
  private underwaterBg!: Mesh3D;
  private underwaterColumn!: Container3D;
  private moonMesh!: Mesh3D;
  private sunMesh!: Mesh3D;
  private moonLight!: DirectionalLight;
  private stormFill!: DirectionalLight;

  private paneMeshes: Mesh3D[] = [];
  private paneMats: Material3D[] = [];
  private lampCore!: Mesh3D;
  private lampHalo!: Mesh3D;
  private lampHaloMat!: FlatMaterial;
  private flagMesh!: Mesh3D;
  private jettyLantern!: Container3D;
  private smokePuffs: SmokePuff[] = [];
  private sparks: SparkParticle[] = [];

  private creatures: ActiveCreature[] = [];
  private flotsams: ActiveFlotsam[] = [];
  private tentacles: KrakenTentacle[] = [];
  private krakenHeadMesh: Container3D | null = null;

  private phase: LastLightPhase = 'menu';
  private night = 1;
  private nightTime = 0;
  private dawnElapsed = 0;
  private dawnCardElapsed = 0;
  private dawnCardVisible = false;
  private dawnT = 0;
  private victoryOrbitAngle = 0;
  private victoryScreenReady = false;

  private panesLeft = MAX_PANES;
  private oil = 100;
  private sputtering = false;
  private isBurning = false;
  private mouseHeld = false;
  private touchpadMode = false;
  private hasCompletedRun = false;

  private reachLevel = 0;
  private widthLevel = 0;
  private powerLevel = 0;
  private burnedCount = 0;
  private nightBurnedCount = 0;
  private nightUpgradesFound = 0;

  private krakenHp = KRAKEN_MAX_HP;
  private krakenFinalPhase = false;
  private krakenHeadExposed = false;
  private headFlankSign = 1;
  private headAttackTimer = 12;

  private aimDir = new Vector3(1, -0.35, 0).normalize();
  private pointerClient = { x: 0, y: 0, valid: false };
  private isSideView = false;
  private sideT = 0;
  private swingActive = false;
  private swingFrom = 0;
  private swingTo = 0;
  private swingElapsed = 0;

  private camLean = new Vector3(0, 0, 0);
  private camPos = new Vector3(0, 36, 25);
  private camLook = new Vector3(0, 1, -1);
  private camFov = 54;
  private shakeTimer = 0;
  private shakeDur = 0.28;
  private shakeAmp = 0;

  private spawnTimer = 0.8;
  private flotsamTimer = 11.0;
  private surgeTimer = 60.0;
  private burnTickCooldown = 0;
  private elapsed = 0;
  private entitySeq = 1;
  private popupSeq = 1;
  private popups: Array<HudPopup & { age: number }> = [];

  private nightBanner = '';
  private nightBannerTimer = 0;
  private crackFlash = 0;
  private dangerClose = 0;
  private edgeWarnings: EdgeWarning[] = [];

  private tutorialStep = 0;
  private tutorialCaption = '';
  private tutorialHintIcon: 'none' | 'mouse' | 'space' = 'none';
  private disposed = false;

  private onHudUpdate: (s: LastLightHudState) => void;

  private constructor(
    app: Application,
    view3d: View3D,
    canvas: HTMLCanvasElement,
    sources: Record<string, unknown>,
    onHudUpdate: (s: LastLightHudState) => void,
  ) {
    this.app = app;
    this.view3d = view3d;
    this.canvas = canvas;
    this.sources = sources;
    this.onHudUpdate = onHudUpdate;
  }

  static async create(
    canvas: HTMLCanvasElement,
    onProgress: (pct: number, label: string) => void,
    onHudUpdate: (s: LastLightHudState) => void,
  ): Promise<LastLightEngine> {
    onProgress(0.08, 'Preparing storm sea...');
    const app = new Application();
    await app.init({
      canvas,
      resizeTo: window,
      preference: rendererPreference,
      backgroundColor: 0x060c18,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });

    const view3d = new View3D({
      autoResize: true,
      shadowQuality: 'medium',
      toneMapping: 'aces',
      exposure: 1.0,
      environment: {
        skyColor: 0x16243a,
        groundColor: 0x050b14,
        intensity: 0.78,
      },
      background: 0x060c18,
      fog: { type: 'linear', color: 0x101d2d, near: 32, far: 105 },
    });
    app.stage.addChild(view3d);

    const sources: Record<string, unknown> = {};
    let loaded = 0;
    await Promise.all(
      MODEL_NAMES.map(async (name) => {
        try {
          const res = await Assets.load(`./models/last-light/${name}.glb`);
          sources[name] = res;
        } catch {
          // Optional fallback handled per creature
        } finally {
          loaded++;
          onProgress(
            0.12 + (loaded / MODEL_NAMES.length) * 0.82,
            `Loading ${name.replace('_', ' ')}...`,
          );
        }
      }),
    );

    const engine = new LastLightEngine(app, view3d, canvas, sources, onHudUpdate);
    engine.buildWorld();
    engine.applyCamera(0);
    engine.emitHud();

    app.ticker.add(() => {
      const dt = Math.min(app.ticker.deltaMS / 1000, 1 / 24);
      engine.update(dt);
    });

    onProgress(1, 'Ready');
    return engine;
  }

  private buildWorld(): void {
    const root = this.view3d.root;

    this.moonLight = new DirectionalLight({
      color: 0x94b8e0,
      intensity: 1.3,
      castShadow: true,
      shadow: { bias: 0.0007, normalBias: 0.04, maxDistance: 50, cascades: 2, lambda: 0.6 },
    });
    this.moonLight.position.set(6, 22, -24);
    this.moonLight.lookAt({ x: 0, y: 0, z: 0 });
    root.addChild(this.moonLight);

    this.stormFill = new DirectionalLight({
      color: 0xfde68a,
      intensity: 0.45,
      castShadow: false,
    });
    this.stormFill.position.set(-10, 12, 16);
    this.stormFill.lookAt({ x: 0, y: 0, z: 0 });
    root.addChild(this.stormFill);

    // Moon & Rising Sun in distant northern sky
    this.moonMesh = new Mesh3D({
      geometry: createSphereGeo(2.6, 16, 12),
      material: new FlatMaterial({ baseColor: [0.78, 0.86, 0.95, 0.95] }),
      castShadow: false,
    });
    this.moonMesh.position.set(-16, 18, -78);
    root.addChild(this.moonMesh);

    this.sunMesh = new Mesh3D({
      geometry: createSphereGeo(3.4, 16, 12),
      material: new FlatMaterial({ baseColor: [1.0, 0.84, 0.42, 0.95] }),
      castShadow: false,
    });
    this.sunMesh.position.set(24, -6, -82);
    this.sunMesh.visible = false;
    root.addChild(this.sunMesh);

    // Deep Seabed & Underwater Backdrop (visible in Side View)
    const seabed = new Mesh3D({
      geometry: createBoxGeo(220, 0.5, 220),
      material: new Material3D({ baseColor: 0x030a14, roughness: 0.95, metallic: 0.0 }),
      receiveShadow: true,
    });
    seabed.position.set(0, -26, 0);
    root.addChild(seabed);

    this.underwaterBg = new Mesh3D({
      geometry: createBoxGeo(220, 60, 0.4),
      material: new FlatMaterial({ baseColor: [0.02, 0.14, 0.24, 0.96] }),
      castShadow: false,
    });
    this.underwaterBg.position.set(0, -30, -48);
    this.underwaterBg.visible = false;
    root.addChild(this.underwaterBg);

    // Storm Sea Surface
    this.seaMat = new FlatMaterial({
      baseColor: [0.04, 0.15, 0.27, 0.78],
      alphaMode: 'blend',
      doubleSided: true,
    });
    this.seaSurface = new Mesh3D({
      geometry: createBoxGeo(220, 0.08, 220),
      material: this.seaMat,
      receiveShadow: true,
    });
    this.seaSurface.position.set(0, 0, 0);
    root.addChild(this.seaSurface);

    // Craggy Coastal Island + Mossy Turf
    const rockMat = new Material3D({ baseColor: 0x333840, roughness: 0.92, metallic: 0.04 });
    const wetRockMat = new Material3D({ baseColor: 0x161b22, roughness: 0.85, metallic: 0.08 });
    const turfMat = new Material3D({ baseColor: 0x2d4a1e, roughness: 0.9, metallic: 0.0 });

    const cliffBase = new Mesh3D({
      geometry: createCylinderGeo(ISLAND_RADIUS * 0.88, ISLAND_RADIUS * 1.05, 1.8, 20, 'y', true),
      material: wetRockMat,
      castShadow: true,
      receiveShadow: true,
    });
    cliffBase.position.set(0, 0.1, 0);
    root.addChild(cliffBase);

    const cliffTop = new Mesh3D({
      geometry: createCylinderGeo(ISLAND_RADIUS * 0.76, ISLAND_RADIUS * 0.88, 0.7, 18, 'y', true),
      material: turfMat,
      receiveShadow: true,
    });
    cliffTop.position.set(0, 1.15, 0);
    root.addChild(cliffTop);

    // Coastal boulders around shoreline
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.3;
      const r = ISLAND_RADIUS * (0.86 + (i % 3) * 0.06);
      const b = new Mesh3D({
        geometry: createSphereGeo(0.55 + (i % 3) * 0.18, 8, 6),
        material: rockMat,
        castShadow: true,
      });
      b.position.set(Math.cos(a) * r, 0.15, Math.sin(a) * r);
      b.scale.set(1.2, 0.7, 1.0);
      root.addChild(b);
    }

    // Underwater Rock Pillar & Bioluminescent Clusters (visible in Side View!)
    this.underwaterColumn = new Container3D();
    const col1 = new Mesh3D({
      geometry: createCylinderGeo(4.3, 6.4, 14, 16, 'y', true),
      material: wetRockMat,
    });
    col1.position.y = -7;
    const col2 = new Mesh3D({
      geometry: createCylinderGeo(6.4, 8.4, 14, 16, 'y', true),
      material: wetRockMat,
    });
    col2.position.y = -21;
    this.underwaterColumn.addChild(col1);
    this.underwaterColumn.addChild(col2);

    const bioMat = new FlatMaterial({ baseColor: [0.31, 0.82, 0.75, 0.9] });
    for (let i = 0; i < 14; i++) {
      const a = i * 0.95;
      const y = -2.5 - i * 1.45;
      const r = 4.4 + (Math.abs(y) / 28) * 3.4;
      const cluster = new Mesh3D({
        geometry: createSphereGeo(0.28 + (i % 3) * 0.12, 8, 6),
        material: bioMat,
      });
      cluster.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      this.underwaterColumn.addChild(cluster);
    }
    this.underwaterColumn.visible = false;
    root.addChild(this.underwaterColumn);

    // Keeper's Stone Cottage + Chimney Smoke + Warm Windows
    const cottage = new Mesh3D({
      geometry: createBoxGeo(2.3, 1.45, 1.85),
      material: new Material3D({ baseColor: 0x8b8680, roughness: 0.86, metallic: 0.0 }),
      castShadow: true,
    });
    cottage.position.set(-1.65, 2.0, 1.1);
    root.addChild(cottage);

    const cottageRoof = new Mesh3D({
      geometry: createRoofPrismGeo(2.6, 0.8, 2.15),
      material: new Material3D({ baseColor: 0x475569, roughness: 0.8, metallic: 0.0 }),
      castShadow: true,
    });
    cottageRoof.position.set(-1.65, 2.75, 1.1);
    root.addChild(cottageRoof);

    const cottageWin = new Mesh3D({
      geometry: createBoxGeo(0.65, 0.48, 1.92),
      material: new FlatMaterial({ baseColor: [1.0, 0.84, 0.42, 0.95] }),
    });
    cottageWin.position.set(-1.65, 2.05, 1.1);
    root.addChild(cottageWin);

    const chimney = new Mesh3D({
      geometry: createBoxGeo(0.38, 0.9, 0.38),
      material: rockMat,
      castShadow: true,
    });
    chimney.position.set(-2.2, 3.35, 0.7);
    root.addChild(chimney);

    const smokeMat = new FlatMaterial({ baseColor: [0.75, 0.8, 0.88, 0.35], alphaMode: 'blend' });
    for (let i = 0; i < 8; i++) {
      const puff = new Mesh3D({ geometry: createSphereGeo(0.24, 8, 6), material: smokeMat });
      puff.position.set(-2.2, 3.9 + i * 0.45, 0.7);
      root.addChild(puff);
      this.smokePuffs.push({
        mesh: puff,
        age: i * 0.35,
        life: 2.8,
        vx: 0.42,
        vy: 0.78,
        vz: -0.15,
      });
    }

    // Wooden Coastal Jetty + Swinging Hanging Lantern
    const woodMat = new Material3D({ baseColor: 0x5c3a21, roughness: 0.85, metallic: 0.0 });
    const jetty = new Mesh3D({
      geometry: createBoxGeo(3.6, 0.16, 1.15),
      material: woodMat,
      castShadow: true,
    });
    jetty.position.set(4.8, 0.45, 1.4);
    root.addChild(jetty);

    for (const px of [3.9, 5.2, 6.4]) {
      for (const pz of [0.95, 1.85]) {
        const post = new Mesh3D({
          geometry: createCylinderGeo(0.09, 0.1, 1.2, 8, 'y', true),
          material: woodMat,
        });
        post.position.set(px, -0.05, pz);
        root.addChild(post);
      }
    }

    this.jettyLantern = new Container3D();
    const lanternOrb = new Mesh3D({
      geometry: createSphereGeo(0.16, 10, 8),
      material: new FlatMaterial({ baseColor: [1.0, 0.85, 0.38, 0.98] }),
    });
    lanternOrb.position.y = -0.35;
    this.jettyLantern.addChild(lanternOrb);
    this.jettyLantern.position.set(6.4, 1.45, 0.95);
    root.addChild(this.jettyLantern);

    // Striped Lighthouse Tower
    const stoneWhite = new Material3D({ baseColor: 0xe9dfc8, roughness: 0.65, metallic: 0.04 });
    const bandRed = new Material3D({ baseColor: 0x991b1b, roughness: 0.6, metallic: 0.04 });
    const ironMat = new Material3D({ baseColor: 0x1e293b, roughness: 0.4, metallic: 0.55 });

    const tiers = [
      { y: 2.0, h: 1.7, rb: 1.38, rt: 1.2, mat: stoneWhite },
      { y: 3.55, h: 1.4, rb: 1.2, rt: 1.04, mat: bandRed },
      { y: 4.95, h: 1.4, rb: 1.04, rt: 0.9, mat: stoneWhite },
    ];
    for (const t of tiers) {
      const m = new Mesh3D({
        geometry: createCylinderGeo(t.rt, t.rb, t.h, 18, 'y', true),
        material: t.mat,
        castShadow: true,
      });
      m.position.set(0, t.y, 0);
      root.addChild(m);
    }

    const gallery = new Mesh3D({
      geometry: createCylinderGeo(1.22, 1.08, 0.24, 18, 'y', true),
      material: ironMat,
      castShadow: true,
    });
    gallery.position.set(0, 5.75, 0);
    root.addChild(gallery);

    this.lampCore = new Mesh3D({
      geometry: createSphereGeo(0.48, 14, 10),
      material: new FlatMaterial({ baseColor: [1.0, 0.92, 0.58, 1.0] }),
    });
    this.lampCore.position.set(0, LAMP_Y, 0);
    root.addChild(this.lampCore);

    this.lampHaloMat = new FlatMaterial({
      baseColor: [1.0, 0.82, 0.38, 0.28],
      alphaMode: 'blend',
      doubleSided: true,
    });
    this.lampHalo = new Mesh3D({
      geometry: createSphereGeo(1.65, 14, 10),
      material: this.lampHaloMat,
      castShadow: false,
    });
    this.lampHalo.position.set(0, LAMP_Y, 0);
    root.addChild(this.lampHalo);

    // 5 Lantern Glass Panes (HP indicators!)
    this.paneMeshes = [];
    this.paneMats = [];
    for (let i = 0; i < MAX_PANES; i++) {
      const a = (i / MAX_PANES) * Math.PI * 2;
      const pMat = new Material3D({ baseColor: 0xf2b33d, roughness: 0.2, metallic: 0.1 });
      const pane = new Mesh3D({
        geometry: createBoxGeo(0.75, 0.92, 0.09),
        material: pMat,
      });
      pane.position.set(Math.sin(a) * 0.94, LAMP_Y - 0.08, Math.cos(a) * 0.94);
      pane.rotation.set(0, a, 0);
      root.addChild(pane);
      this.paneMeshes.push(pane);
      this.paneMats.push(pMat);
    }

    const roofCap = new Mesh3D({
      geometry: createCylinderGeo(0.06, 1.12, 1.02, 18, 'y', true),
      material: bandRed,
      castShadow: true,
    });
    roofCap.position.set(0, 7.55, 0);
    root.addChild(roofCap);

    this.flagMesh = new Mesh3D({
      geometry: createBoxGeo(0.76, 0.34, 0.04),
      material: new Material3D({ baseColor: 0xb88a4a, roughness: 0.6, metallic: 0.0 }),
    });
    this.flagMesh.position.set(0.4, 8.32, 0);
    root.addChild(this.flagMesh);

    // 3D Volumetric-style Beam Cone originating from LAMP_Y (0, 6.6, 0)
    this.beamMat = new FlatMaterial({
      baseColor: [0.96, 0.78, 0.32, 0.24],
      alphaMode: 'blend',
      doubleSided: true,
    });
    setPolygonOffset(this.beamMat, -2);
    this.coreMat = new FlatMaterial({
      baseColor: [1.0, 0.95, 0.68, 0.56],
      alphaMode: 'blend',
      doubleSided: true,
    });
    setPolygonOffset(this.coreMat, -3);

    this.beamWedge = new Mesh3D({
      geometry: createCylinderGeo(0.5, 0.08, 1.0, 16, 'z', true),
      material: this.beamMat,
      castShadow: false,
    });
    this.beamCore = new Mesh3D({
      geometry: createCylinderGeo(0.32, 0.05, 1.0, 14, 'z', true),
      material: this.coreMat,
      castShadow: false,
    });
    this.beamContainer.position.set(0, LAMP_Y, 0);
    this.beamContainer.addChild(this.beamWedge);
    this.beamContainer.addChild(this.beamCore);
    root.addChild(this.beamContainer);

    root.addChild(this.entityRoot);
    root.addChild(this.fxRoot);
  }

  startRun(mode: 'tutorial' | 'night1' | 'kraken', touchpad = false): void {
    LastLightAudio.unlock();
    this.clearEntities();
    this.touchpadMode = touchpad;
    this.phase = 'playing';
    this.panesLeft = MAX_PANES;
    this.oil = 100;
    this.sputtering = false;
    this.isBurning = false;
    this.mouseHeld = false;
    this.reachLevel = 0;
    this.widthLevel = 0;
    this.powerLevel = 0;
    this.burnedCount = 0;
    this.nightBurnedCount = 0;
    this.nightUpgradesFound = 0;
    this.dawnT = 0;
    this.dawnCardVisible = false;
    this.victoryScreenReady = false;
    this.isSideView = false;
    this.sideT = 0;
    this.swingActive = false;
    this.camLean.set(0, 0, 0);
    this.popups = [];
    this.edgeWarnings = [];
    this.syncPaneVisuals();

    if (mode === 'tutorial') {
      this.night = 0;
      this.nightTime = 0;
      this.enterTutorialStep(1);
    } else if (mode === 'kraken') {
      this.night = 3;
      this.nightTime = 0;
      this.beginNight3();
    } else {
      this.night = 1;
      this.nightTime = 0;
      this.spawnTimer = 0.65;
      this.flotsamTimer = 11.0;
      this.surgeTimer = 60.0;
      this.showNightBanner('NIGHT I — THE STORM GATHERS');
    }
    this.emitHud();
  }

  skipTutorialToNight1(): void {
    if (this.night !== 0 || this.phase !== 'playing') return;
    this.startRun('night1', this.touchpadMode);
  }

  returnToMenu(): void {
    this.clearEntities();
    this.phase = 'menu';
    this.isBurning = false;
    this.mouseHeld = false;
    this.isSideView = false;
    this.sideT = 0;
    this.swingActive = false;
    this.dawnT = 0;
    this.dawnCardVisible = false;
    this.victoryScreenReady = false;
    this.panesLeft = MAX_PANES;
    this.syncPaneVisuals();
    this.applyDawnEnvironment(0);
    this.emitHud();
  }

  advanceFromDawn(): void {
    if (this.phase !== 'dawn' || !this.dawnCardVisible) return;
    this.dawnCardVisible = false;
    this.dawnT = 0;
    this.applyDawnEnvironment(0);
    this.night++;
    this.nightTime = 0;
    this.nightBurnedCount = 0;
    this.nightUpgradesFound = 0;
    this.phase = 'playing';

    if (this.night === 2) {
      this.spawnTimer = 1.4;
      this.flotsamTimer = 10.0;
      this.surgeTimer = 52.0;
      this.showNightBanner('NIGHT II — THE ABYSS STIRS');
    } else {
      this.beginNight3();
    }
    this.emitHud();
  }

  toggleView(): void {
    if (this.phase !== 'playing') return;
    this.isSideView = !this.isSideView;
    this.swingFrom = this.sideT;
    this.swingTo = this.isSideView ? 1 : 0;
    this.swingElapsed = 0;
    this.swingActive = true;
    LastLightAudio.playViewSwitch();
    if (this.night === 0 && this.tutorialStep === 3 && this.isSideView) {
      this.enterTutorialStep(4);
    } else if (this.night === 0 && this.tutorialStep === 6 && !this.isSideView) {
      this.tutorialCaption = 'Burn the drifter before it reaches the shore.';
      this.tutorialHintIcon = 'none';
    }
    this.emitHud();
  }

  onPointerMove(clientX: number, clientY: number): void {
    this.pointerClient = { x: clientX, y: clientY, valid: true };
  }

  onPointerDown(clientX: number, clientY: number): void {
    LastLightAudio.unlock();
    this.pointerClient = { x: clientX, y: clientY, valid: true };
    if (this.phase === 'dawn' && this.dawnCardVisible) {
      this.advanceFromDawn();
      return;
    }
    if (!this.mouseHeld && this.phase === 'playing' && !this.sputtering) {
      LastLightAudio.playThump();
    }
    this.mouseHeld = true;
  }

  onPointerUp(): void {
    this.mouseHeld = false;
  }

  private getNightDuration(): number {
    return this.touchpadMode && this.night === 1 ? TOUCHPAD_NIGHT_1_DURATION : NIGHT_DURATION;
  }

  private getReach(): number {
    return (this.isSideView ? 30.0 + this.reachLevel * 4.0 : 18.0 + this.reachLevel * 3.0);
  }

  private getWidthDeg(): number {
    const base = this.touchpadMode ? 28.0 : 20.0;
    return base + this.widthLevel * 2.5;
  }

  private getBurnDps(): number {
    const base = this.touchpadMode ? 1.8 : 1.3;
    return base + this.powerLevel * 0.3;
  }

  private showNightBanner(text: string): void {
    this.nightBanner = text;
    this.nightBannerTimer = 4.0;
  }

  private pushPopup(wx: number, wy: number, wz: number, text: string, color: string): void {
    const sp = this.projectWorldToScreen(wx, wy, wz);
    if (!sp) return;
    this.popups.push({ id: this.popupSeq++, x: sp.x, y: sp.y, text, color, age: 0 });
  }

  private spawnSparks(x: number, y: number, z: number, colorHex: number, count: number): void {
    const mat = new FlatMaterial({
      baseColor: [((colorHex >> 16) & 255) / 255, ((colorHex >> 8) & 255) / 255, (colorHex & 255) / 255, 0.95],
    });
    for (let i = 0; i < count; i++) {
      const m = new Mesh3D({ geometry: createSphereGeo(0.14, 6, 5), material: mat });
      m.position.set(x, y, z);
      this.fxRoot.addChild(m);
      this.sparks.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 6,
        vy: 1.5 + Math.random() * 4.5,
        vz: (Math.random() - 0.5) * 6,
        life: 0.42 + Math.random() * 0.25,
      });
    }
  }

  private clearEntities(): void {
    for (const c of this.creatures) {
      this.entityRoot.removeChild(c.mesh);
      destroyNode(c.mesh);
    }
    this.creatures = [];
    for (const f of this.flotsams) {
      this.entityRoot.removeChild(f.mesh);
      destroyNode(f.mesh);
    }
    this.flotsams = [];
    for (const t of this.tentacles) {
      this.entityRoot.removeChild(t.mesh);
      destroyNode(t.mesh);
    }
    this.tentacles = [];
    if (this.krakenHeadMesh) {
      this.entityRoot.removeChild(this.krakenHeadMesh);
      destroyNode(this.krakenHeadMesh);
      this.krakenHeadMesh = null;
    }
    for (const sp of this.sparks) {
      this.fxRoot.removeChild(sp.mesh);
      destroyNode(sp.mesh);
    }
    this.sparks = [];
  }

  private enterTutorialStep(step: number): void {
    this.tutorialStep = step;
    if (step === 1) {
      this.tutorialCaption = 'Hold Left Click to burn enemies with light.';
      this.tutorialHintIcon = 'mouse';
      const c = this.spawnCreature('shadow_eel', 16.5, 0.05, 5.2);
      c.speed = 0.85;
      c.tutorialHarmless = true;
    } else if (step === 2) {
      this.tutorialCaption = 'Sweep your beam across approaching threats.';
      this.tutorialHintIcon = 'none';
      const c1 = this.spawnCreature('shadow_eel', -19.5, 0.05, 3.0);
      const c2 = this.spawnCreature('shadow_eel', 19.5, 0.05, -3.0);
      c1.speed = 1.1;
      c2.speed = 1.1;
      c1.tutorialHarmless = true;
      c2.tutorialHarmless = true;
    } else if (step === 3) {
      this.tutorialCaption = 'Press SPACE to switch to Underwater Cutaway View.';
      this.tutorialHintIcon = 'space';
      const eel = this.spawnCreature('lantern_angler', -12.0, -7.2, 0.0);
      eel.speed = 1.25;
      eel.tutorialHarmless = true;
    } else if (step === 4) {
      this.tutorialCaption = 'Aim down to burn enemies underwater.';
      this.tutorialHintIcon = 'none';
    } else if (step === 5) {
      this.tutorialCaption = 'Aim up to burn flying enemies.';
      this.tutorialHintIcon = 'none';
      const moth = this.spawnCreature('ember_moth', 14.5, 11.2, 0.0);
      moth.speed = 1.5;
      moth.tutorialHarmless = true;
    } else if (step === 6) {
      this.tutorialCaption = 'Press SPACE to go back up for enemies on the surface.';
      this.tutorialHintIcon = 'space';
      const d = this.spawnCreature('shadow_eel', -15.5, 0.05, 1.5);
      d.speed = 0.9;
      d.tutorialHarmless = true;
    } else if (step === 7) {
      this.tutorialCaption = 'Break flotsam barrels for oil & beam upgrades.';
      this.tutorialHintIcon = 'none';
      this.spawnFlotsam('crate', 10.5, 1.8);
    } else if (step === 8) {
      this.tutorialCaption = 'Survive until dawn.';
      this.tutorialHintIcon = 'none';
      if (this.isSideView) this.toggleView();
      this.beginDawn();
    }
  }

  private spawnCreature(kind: CreatureKind, customX?: number, customY?: number, customZ?: number): ActiveCreature {
    const sideSign = Math.random() < 0.5 ? -1 : 1;
    const ang = (sideSign > 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.72;
    const dist = 24 + Math.random() * 6;
    const flying = kind === 'ember_moth';
    const underwater = kind === 'lantern_angler';

    const x = customX ?? Math.cos(ang) * dist;
    const z = customZ ?? (underwater || flying ? (Math.random() - 0.5) * 4.0 : Math.sin(ang) * dist);
    const y = customY ?? (flying ? 9.5 + Math.random() * 4.5 : underwater ? -11.0 - Math.random() * 6.0 : 0.05);

    const mesh = new Container3D();
    const src = this.sources[kind];
    if (src) {
      const m = new Model3D({ source: src as any, castShadow: true });
      const scaleMap: Record<CreatureKind, number> = {
        abyssal_maw: 0.62,
        ember_moth: 2.35,
        gloom_eel: 0.85,
        gloom_ray: 0.82,
        lantern_angler: 1.55,
        mossback: 0.72,
        shadow_eel: 0.85,
        skitter: 0.82,
      };
      const s = scaleMap[kind];
      m.scale.set(s, s, s);
      mesh.addChild(m);
    } else {
      const fb = new Mesh3D({
        geometry: createSphereGeo(0.75, 10, 8),
        material: new Material3D({ baseColor: underwater ? 0x4f8c84 : 0x334155, roughness: 0.6, metallic: 0 }),
      });
      mesh.addChild(fb);
    }

    mesh.position.set(x, y, z);
    _q.setFromAxisAngle(_yAxis, Math.atan2(-x, -z));
    mesh.quaternion.copyFrom(_q);
    this.entityRoot.addChild(mesh);

    const hpMap: Record<CreatureKind, number> = {
      shadow_eel: 0.9,
      gloom_eel: 1.4,
      skitter: 0.75,
      ember_moth: 0.75,
      mossback: 2.6,
      gloom_ray: 1.75,
      abyssal_maw: 3.0,
      lantern_angler: 1.5,
    };
    const spdMap: Record<CreatureKind, number> = {
      shadow_eel: 1.85,
      gloom_eel: 2.15,
      skitter: 2.85,
      ember_moth: 2.45,
      mossback: 1.35,
      gloom_ray: 2.05,
      abyssal_maw: 1.45,
      lantern_angler: 1.75,
    };

    const maxHp = hpMap[kind];
    const c: ActiveCreature = {
      id: this.entitySeq++,
      kind,
      mesh,
      x,
      y,
      z,
      hp: maxHp,
      maxHp,
      speed: spdMap[kind] * (this.touchpadMode ? 0.8 : 1.0),
      radius: kind === 'mossback' || kind === 'abyssal_maw' ? 1.5 : 1.1,
      flying,
      underwater,
      phase: Math.random() * Math.PI * 2,
      submerged: false,
      mossTimer: 4.0,
      tinkCd: 0,
      tutorialHarmless: false,
      dying: false,
      dyingTimer: 0,
    };
    this.creatures.push(c);
    return c;
  }

  private spawnFlotsam(forcedKind?: FlotsamKind, fx?: number, fz?: number): void {
    if (this.flotsams.length >= 2) return;
    let kind: FlotsamKind = forcedKind ?? 'barrel';
    if (!forcedKind) {
      const r = Math.random() * 5;
      kind = r < 2 ? 'barrel' : r < 3 ? 'crate' : r < 4 ? 'raft' : 'chest';
    }
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = fx ?? side * (9.5 + Math.random() * 6.5);
    const z = fz ?? (Math.random() - 0.5) * 4.5;

    const colorMap: Record<FlotsamKind, number> = {
      barrel: 0xd97706,
      crate: 0x38bdf8,
      raft: 0x4ade80,
      chest: 0xfacc15,
    };

    const mesh = new Container3D();
    const body = new Mesh3D({
      geometry: kind === 'barrel' ? createCylinderGeo(0.55, 0.55, 1.1, 14, 'z', true) : createBoxGeo(1.05, 0.72, 0.95),
      material: new Material3D({ baseColor: 0x78350f, roughness: 0.72, metallic: 0.1 }),
      castShadow: true,
    });
    const band = new Mesh3D({
      geometry: kind === 'barrel' ? createCylinderGeo(0.58, 0.58, 0.16, 14, 'z', true) : createBoxGeo(1.1, 0.18, 1.0),
      material: new FlatMaterial({
        baseColor: [
          ((colorMap[kind] >> 16) & 255) / 255,
          ((colorMap[kind] >> 8) & 255) / 255,
          (colorMap[kind] & 255) / 255,
          0.95,
        ],
      }),
    });
    mesh.addChild(body);
    mesh.addChild(band);
    mesh.position.set(x, 0.25, z);
    this.entityRoot.addChild(mesh);

    const ang = Math.atan2(z, x) + Math.PI * 0.5;
    this.flotsams.push({
      kind,
      mesh,
      x,
      y: 0.25,
      z,
      hp: 1.35,
      vx: Math.cos(ang) * 0.95,
      vz: Math.sin(ang) * 0.95,
      phase: Math.random() * Math.PI * 2,
      sinking: false,
      tinkCd: 0,
    });
  }

  private beginNight3(): void {
    this.night = 3;
    this.krakenHp = KRAKEN_MAX_HP;
    this.krakenFinalPhase = false;
    this.krakenHeadExposed = false;
    this.headFlankSign = Math.random() < 0.5 ? 1 : -1;
    this.headAttackTimer = 12.0;
    this.spawnTimer = 6.0;
    this.flotsamTimer = 9.0;
    this.showNightBanner('THE KRAKEN');

    const head = new Container3D();
    const headSrc = this.sources['kraken_head'];
    if (headSrc) {
      const m = new Model3D({ source: headSrc as any, castShadow: true });
      m.scale.set(1.25, 1.25, 1.25);
      head.addChild(m);
    } else {
      head.addChild(
        new Mesh3D({
          geometry: createSphereGeo(3.2, 16, 12),
          material: new Material3D({ baseColor: 0x3b0764, roughness: 0.55, metallic: 0.1 }),
        }),
      );
    }
    head.position.set(0, -0.8, -17.5);
    this.entityRoot.addChild(head);
    this.krakenHeadMesh = head;

    // 4 Giant Tentacles matching main.gd positions (2 surface, 2 underwater weak points!)
    const spots: Array<[number, number, number, boolean, number]> = [
      [-15.2, -5.8, 2.2, false, 15],
      [15.2, -5.8, -4.5, true, 21],
      [-9.6, 4.6, 2.0, false, 26],
      [9.6, 4.6, -4.5, true, 31],
    ];
    const tentSrc = this.sources['kraken_tentacle'];
    const windMult = this.touchpadMode ? 1.25 : 1.0;

    spots.forEach(([tx, tz, wy, uw, wind], idx) => {
      const tm = new Container3D();
      if (tentSrc) {
        const m = new Model3D({ source: tentSrc as any, castShadow: true });
        m.scale.set(0.85, 0.85, 0.85);
        tm.addChild(m);
      } else {
        const col = new Mesh3D({
          geometry: createCylinderGeo(0.28, 0.72, 8.0, 12, 'y', true),
          material: new Material3D({ baseColor: 0x581c87, roughness: 0.6, metallic: 0.1 }),
        });
        col.position.y = 1.5;
        tm.addChild(col);
      }
      const weakMesh = new Mesh3D({
        geometry: createSphereGeo(0.95, 12, 10),
        material: new FlatMaterial({ baseColor: [0.95, 0.24, 0.58, 0.92] }),
      });
      weakMesh.position.set(0, wy, 0);
      tm.addChild(weakMesh);
      tm.position.set(tx, -0.4, tz);
      _q.setFromAxisAngle(_yAxis, Math.atan2(-tx, -tz));
      tm.quaternion.copyFrom(_q);
      this.entityRoot.addChild(tm);

      this.tentacles.push({
        id: idx + 1,
        mesh: tm,
        weakMesh,
        x: tx,
        z: tz,
        weakY: wy,
        underwaterWeak: uw,
        hp: 40,
        maxHp: 40,
        severed: false,
        windRemaining: wind * windMult,
        windMax: 24 * windMult,
        phase: idx * 1.4,
        tinkCd: 0,
      });
    });
    LastLightAudio.playRoar();
  }

  private beginDawn(): void {
    this.phase = 'dawn';
    this.dawnElapsed = 0;
    this.dawnCardElapsed = 0;
    this.dawnCardVisible = false;
    this.isBurning = false;
    this.mouseHeld = false;
    if (this.isSideView) {
      this.isSideView = false;
      this.swingFrom = this.sideT;
      this.swingTo = 0;
      this.swingElapsed = 0;
      this.swingActive = true;
    }
    LastLightAudio.playDawnChord();
  }

  private damageLamp(bigShake = false): void {
    if (this.night === 0 || this.phase !== 'playing') return;
    this.panesLeft = Math.max(0, this.panesLeft - 1);
    this.crackFlash = 0.6;
    this.shakeAmp = bigShake ? 1.2 : 0.55;
    this.shakeDur = bigShake ? 0.52 : 0.28;
    this.shakeTimer = this.shakeDur;
    LastLightAudio.playGlassShatter();
    if (bigShake) LastLightAudio.playThump();
    this.syncPaneVisuals();

    if (this.panesLeft <= 0) {
      this.phase = 'gameover';
      this.hasCompletedRun = true;
      this.isBurning = false;
      this.mouseHeld = false;
      this.emitHud();
    }
  }

  private syncPaneVisuals(): void {
    this.paneMats.forEach((mat, idx) => {
      const intact = idx < this.panesLeft;
      mat.baseColor = intact ? 0xf2b33d : 0x0b0f17;
    });
    const out = this.panesLeft <= 0;
    this.lampCore.visible = !out;
    this.lampHalo.visible = !out;
  }

  private applyDawnEnvironment(t: number): void {
    this.dawnT = clamp(t, 0, 1);
    const rose = smoothstep(0.05, 0.5, this.dawnT);
    const gold = smoothstep(0.45, 1.0, this.dawnT);

    // Moon sets while Sun climbs
    const moonSink = smoothstep(0, 0.55, this.dawnT);
    this.moonMesh.position.set(-16 - 2.5 * moonSink, 18 - 22 * moonSink, -78);
    this.moonMesh.visible = moonSink < 0.95;

    const sunClimb = smoothstep(0.25, 1.0, this.dawnT);
    this.sunMesh.position.set(24, -6 + 18.5 * sunClimb, -82);
    this.sunMesh.visible = sunClimb > 0.08;

    const r = 0.025 + rose * 0.24 + gold * 0.22;
    const g = 0.045 + rose * 0.11 + gold * 0.2;
    const b = 0.08 + rose * 0.14 + gold * 0.08;
    this.app.renderer.background.color =
      (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);

    this.moonLight.intensity = 1.2 * (1 - moonSink * 0.6) + 1.15 * sunClimb;
  }

  private updateAim(): void {
    if (!this.pointerClient.valid) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const ndcX = ((this.pointerClient.x - rect.left) / rect.width) * 2 - 1;
    const ndcY = 1 - ((this.pointerClient.y - rect.top) / rect.height) * 2;
    const aspect = rect.width / rect.height;

    const fx = this.camLook.x - this.camPos.x;
    const fy = this.camLook.y - this.camPos.y;
    const fz = this.camLook.z - this.camPos.z;
    const fLen = Math.hypot(fx, fy, fz) || 1;
    const fwdX = fx / fLen;
    const fwdY = fy / fLen;
    const fwdZ = fz / fLen;

    let rx = -fwdZ;
    let rz = fwdX;
    const rLen = Math.hypot(rx, rz) || 1;
    rx /= rLen;
    rz /= rLen;

    const ux = -rz * fwdY;
    const uy = rz * fwdX - rx * fwdZ;
    const uz = rx * fwdY;

    const halfH = Math.tan((this.camFov * Math.PI) / 360);
    const halfW = halfH * aspect;

    const dx = fwdX + rx * (ndcX * halfW) + ux * (ndcY * halfH);
    const dy = fwdY + uy * (ndcY * halfH);
    const dz = fwdZ + rz * (ndcX * halfW) + uz * (ndcY * halfH);

    if (this.isSideView) {
      // Plane Z = 0 in Side View so player can sweep full 360 in sky & abyss!
      if (Math.abs(dz) > 1e-4) {
        const t = -this.camPos.z / dz;
        if (t > 0) {
          const hx = this.camPos.x + dx * t;
          const hy = this.camPos.y + dy * t;
          this.aimDir.set(hx, hy - LAMP_Y, 0).normalize();
        }
      }
    } else {
      // Plane Y = 0 in Above View
      if (Math.abs(dy) > 1e-4) {
        const t = -this.camPos.y / dy;
        if (t > 0) {
          const hx = this.camPos.x + dx * t;
          const hz = this.camPos.z + dz * t;
          this.aimDir.set(hx, -LAMP_Y, hz).normalize();
        }
      }
    }
  }

  private projectWorldToScreen(wx: number, wy: number, wz: number): { x: number; y: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const vx = wx - this.camPos.x;
    const vy = wy - this.camPos.y;
    const vz = wz - this.camPos.z;

    const fx = this.camLook.x - this.camPos.x;
    const fy = this.camLook.y - this.camPos.y;
    const fz = this.camLook.z - this.camPos.z;
    const fLen = Math.hypot(fx, fy, fz) || 1;
    const fwdX = fx / fLen;
    const fwdY = fy / fLen;
    const fwdZ = fz / fLen;

    const depth = vx * fwdX + vy * fwdY + vz * fwdZ;
    if (depth <= 0.2) return null;

    let rx = -fwdZ;
    let rz = fwdX;
    const rLen = Math.hypot(rx, rz) || 1;
    rx /= rLen;
    rz /= rLen;

    const ux = -rz * fwdY;
    const uy = rz * fwdX - rx * fwdZ;
    const uz = rx * fwdY;

    const px = vx * rx + vz * rz;
    const py = vx * ux + vy * uy + vz * uz;
    const halfH = Math.tan((this.camFov * Math.PI) / 360);
    const halfW = halfH * (rect.width / rect.height);
    const ndcX = px / (depth * halfW);
    const ndcY = py / (depth * halfH);
    return {
      x: (ndcX * 0.5 + 0.5) * rect.width,
      y: (1 - (ndcY * 0.5 + 0.5)) * rect.height,
    };
  }

  private isPointInBeam3D(wx: number, wy: number, wz: number, targetRadius: number): boolean {
    const vx = wx;
    const vy = wy - LAMP_Y;
    const vz = wz;
    const dist = Math.hypot(vx, vy, vz);
    const reach = this.getReach();
    if (dist > reach + targetRadius || dist < 1.2) return false;
    const nx = vx / dist;
    const ny = vy / dist;
    const nz = vz / dist;
    const dot = clamp(nx * this.aimDir.x + ny * this.aimDir.y + nz * this.aimDir.z, -1, 1);
    const ang = Math.acos(dot);
    const halfAngRad = (this.getWidthDeg() * 0.5 * Math.PI) / 180;
    const radMargin = Math.atan2(targetRadius, dist);
    return ang <= halfAngRad + radMargin;
  }

  private applyCamera(t: number): void {
    const krakenCam = this.night === 3 ? 1 : 0;
    const elevA = ((55 - 4 * krakenCam) * Math.PI) / 180;
    const elev = elevA * (1 - t);
    const distA = 44 + 10 * krakenCam;
    const distS = 50 + 5 * krakenCam;
    let dist = distA * (1 - t) + distS * t;
    let targetX = this.camLean.x;
    let targetY = (1 - t) * 1.0 + this.camLean.y;
    let targetZ = (1 - t) * (-1.0 - 1.8 * krakenCam) + this.camLean.z;

    if (this.phase === 'dawn') {
      const g = smoothstep(0, 2.0, this.dawnElapsed);
      dist = dist * (1 - g) + 44 * g;
      targetY = targetY * (1 - g) + 3.6 * g;
      targetZ = targetZ * (1 - g) - 4.0 * g;
    }

    if (this.phase === 'victory') {
      const e = ((13 + 11 * smoothstep(1.8, 10, this.dawnElapsed)) * Math.PI) / 180;
      const d = 38 + 4 * smoothstep(1.8, 10, this.dawnElapsed);
      const horiz = Math.cos(e) * d;
      this.camLook.set(0, 5.2, 0);
      this.camPos.set(
        Math.sin(this.victoryOrbitAngle) * horiz,
        5.2 + Math.sin(e) * d,
        Math.cos(this.victoryOrbitAngle) * horiz,
      );
    } else {
      let sx = 0;
      let sy = 0;
      if (this.shakeTimer > 0) {
        const mag = this.shakeAmp * (this.shakeTimer / Math.max(0.01, this.shakeDur));
        sx = (Math.random() - 0.5) * 2 * mag;
        sy = (Math.random() - 0.5) * 2 * mag;
      }
      this.camLook.set(targetX, targetY, targetZ);
      this.camPos.set(
        targetX + sx,
        targetY + Math.sin(elev) * dist + sy,
        targetZ + Math.cos(elev) * dist,
      );
    }

    this.view3d.camera.fov = this.camFov;
    this.view3d.camera.near = 0.5;
    this.view3d.camera.far = 220;
    this.view3d.camera.position.copyFrom(this.camPos);
    this.view3d.camera.lookAt(this.camLook);
  }

  private update(dt: number): void {
    this.elapsed += dt;
    this.flagMesh.rotation.y = Math.sin(this.elapsed * 4.5) * 0.25;
    this.jettyLantern.rotation.z = Math.sin(this.elapsed * 2.6) * 0.14;

    // Chimney smoke puffs
    for (const p of this.smokePuffs) {
      p.age += dt;
      if (p.age >= p.life) p.age = 0;
      const u = p.age / p.life;
      p.mesh.position.set(-2.2 + p.vx * p.age, 3.85 + p.vy * p.age, 0.7 + p.vz * p.age);
      const sc = 0.7 + u * 1.4;
      p.mesh.scale.set(sc, sc, sc);
    }

    // Sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      sp.vy -= 9.5 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
      if (sp.life <= 0) {
        this.fxRoot.removeChild(sp.mesh);
        destroyNode(sp.mesh);
        this.sparks.splice(i, 1);
      }
    }

    // Popups & Flash decay
    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].age += dt;
      this.popups[i].y -= 36 * dt;
      if (this.popups[i].age >= 1.3) this.popups.splice(i, 1);
    }
    if (this.crackFlash > 0) this.crackFlash = Math.max(0, this.crackFlash - dt * 2.2);
    if (this.nightBannerTimer > 0) {
      this.nightBannerTimer -= dt;
      if (this.nightBannerTimer <= 0) this.nightBanner = '';
    }
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    // View swing (0.6s smoothstep)
    if (this.swingActive) {
      this.swingElapsed += dt;
      const raw = clamp(this.swingElapsed / 0.6, 0, 1);
      const eased = raw * raw * (3 - 2 * raw);
      this.sideT = this.swingFrom + (this.swingTo - this.swingFrom) * eased;
      if (raw >= 1) {
        this.sideT = this.swingTo;
        this.swingActive = false;
      }
    }

    const showSide = this.sideT > 0.02;
    this.underwaterBg.visible = showSide;
    this.underwaterColumn.visible = showSide;
    this.seaMat.baseColor = [0.04, 0.15, 0.27, 0.78 - this.sideT * 0.52];

    if (this.phase === 'menu') {
      const yaw = this.elapsed * 0.42;
      this.aimDir.set(Math.sin(yaw), -0.34, Math.cos(yaw)).normalize();
      this.applyCamera(0);
      this.syncBeamVisual(false);
      return;
    }

    if (this.phase === 'dawn') {
      this.dawnElapsed += dt;
      const t = clamp(this.dawnElapsed / DAWN_DURATION, 0, 1);
      this.applyDawnEnvironment(t);
      this.applyCamera(this.sideT);
      this.syncBeamVisual(false);

      for (let i = this.creatures.length - 1; i >= 0; i--) {
        const c = this.creatures[i];
        c.y -= 3.2 * dt;
        c.mesh.position.y = c.y;
        if (c.y < -20) {
          this.entityRoot.removeChild(c.mesh);
          destroyNode(c.mesh);
          this.creatures.splice(i, 1);
        }
      }

      if (t >= 1 && !this.dawnCardVisible) {
        if (this.night === 0) {
          this.startRun('night1', this.touchpadMode);
          return;
        }
        this.dawnCardVisible = true;
        this.dawnCardElapsed = 0;
      } else if (this.dawnCardVisible) {
        this.dawnCardElapsed += dt;
        if (this.dawnCardElapsed >= DAWN_CARD_HOLD) {
          this.advanceFromDawn();
          return;
        }
      }
      this.emitHud();
      return;
    }

    if (this.phase === 'victory') {
      this.dawnElapsed += dt;
      this.victoryOrbitAngle -= dt * 0.18;
      this.applyDawnEnvironment(smoothstep(0.8, 6.5, this.dawnElapsed));
      this.applyCamera(0);
      this.syncBeamVisual(false);
      if (this.krakenHeadMesh) {
        this.krakenHeadMesh.position.y = -0.8 - smoothstep(0, 4.2, this.dawnElapsed) * 14.5;
      }
      if (this.dawnElapsed >= 5.5 && !this.victoryScreenReady) {
        this.victoryScreenReady = true;
        this.hasCompletedRun = true;
      }
      this.emitHud();
      return;
    }

    if (this.phase === 'gameover') {
      this.applyCamera(this.sideT);
      this.syncBeamVisual(false);
      this.emitHud();
      return;
    }

    // Active Playing Loop
    this.updateAim();
    const leanAmt = this.isSideView ? 1.2 : 1.6;
    const desLeanX = this.aimDir.x * leanAmt;
    const desLeanY = this.isSideView ? this.aimDir.y * leanAmt : 0;
    const desLeanZ = this.isSideView ? 0 : this.aimDir.z * leanAmt;
    const la = 1 - Math.exp(-dt * 5.5);
    this.camLean.x += (desLeanX - this.camLean.x) * la;
    this.camLean.y += (desLeanY - this.camLean.y) * la;
    this.camLean.z += (desLeanZ - this.camLean.z) * la;
    this.applyCamera(this.sideT);

    // Oil drain / refill
    const infiniteOil = this.night === 0;
    const drainRate = this.touchpadMode ? 10.0 : 14.0;
    if (this.sputtering && !infiniteOil) {
      this.isBurning = false;
      this.oil = Math.min(100, this.oil + 7.0 * dt);
      if (this.oil >= 25) this.sputtering = false;
    } else if (this.mouseHeld && (this.oil > 0 || infiniteOil)) {
      this.isBurning = true;
      if (!infiniteOil) {
        this.oil = Math.max(0, this.oil - drainRate * dt);
        if (this.oil <= 0) {
          this.sputtering = true;
          this.isBurning = false;
        }
      }
      this.burnTickCooldown -= dt;
      if (this.burnTickCooldown <= 0) {
        this.burnTickCooldown = 0.14;
        LastLightAudio.playBurnTick();
      }
    } else {
      this.isBurning = false;
      this.oil = Math.min(100, this.oil + 7.0 * dt);
    }

    this.syncBeamVisual(true);

    // Night progression & Spawning
    if (this.night === 1 || this.night === 2) {
      const dur = this.getNightDuration();
      this.nightTime = Math.min(dur, this.nightTime + dt);
      if (this.nightTime >= dur) {
        this.beginDawn();
        this.emitHud();
        return;
      }

      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.creatures.length < 36) {
        this.spawnTimer = this.night === 1 ? (this.touchpadMode ? 3.2 : 2.6) : 2.1;
        const pool: CreatureKind[] =
          this.night === 1
            ? ['shadow_eel', 'skitter', 'gloom_ray', 'ember_moth', 'lantern_angler']
            : ['shadow_eel', 'gloom_eel', 'skitter', 'ember_moth', 'mossback', 'gloom_ray', 'abyssal_maw', 'lantern_angler'];
        const chosen = pool[Math.floor(Math.random() * pool.length)];
        if (chosen === 'skitter') {
          for (let k = 0; k < 3; k++) this.spawnCreature('skitter');
        } else {
          this.spawnCreature(chosen);
        }
      }

      this.surgeTimer -= dt;
      if (this.surgeTimer <= 0) {
        this.surgeTimer = 55;
        for (let k = 0; k < 4; k++) {
          this.spawnCreature(k % 2 === 0 ? 'shadow_eel' : 'ember_moth');
        }
      }

      this.flotsamTimer -= dt;
      if (this.flotsamTimer <= 0) {
        this.flotsamTimer = 13.5;
        this.spawnFlotsam();
      }
    } else if (this.night === 3) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.creatures.length < 6) {
        this.spawnTimer = 9.5;
        const adds: CreatureKind[] = ['shadow_eel', 'ember_moth', 'lantern_angler'];
        this.spawnCreature(adds[Math.floor(Math.random() * adds.length)]);
      }
      this.flotsamTimer -= dt;
      if (this.flotsamTimer <= 0) {
        this.flotsamTimer = 11.0;
        this.spawnFlotsam('barrel');
      }
    }

    // Update Creatures + Burn / Deflect / Edge Warnings
    const dps = this.getBurnDps();
    let maxDanger = 0;
    const nextWarnings: EdgeWarning[] = [];

    for (let i = this.creatures.length - 1; i >= 0; i--) {
      const c = this.creatures[i];
      if (c.tinkCd > 0) c.tinkCd -= dt;

      if (c.dying) {
        c.dyingTimer += dt;
        const s = Math.max(0.05, 1 - c.dyingTimer * 2.5);
        c.mesh.scale.set(s, s, s);
        if (c.dyingTimer >= 0.35) {
          this.entityRoot.removeChild(c.mesh);
          destroyNode(c.mesh);
          this.creatures.splice(i, 1);
        }
        continue;
      }

      // Mossback surface / dive cycle (4s surface, 3s dive)
      if (c.kind === 'mossback') {
        c.mossTimer -= dt;
        if (c.mossTimer <= 0) {
          c.submerged = !c.submerged;
          c.mossTimer = c.submerged ? 3.0 : 4.0;
        }
        c.y += ((c.submerged ? -2.2 : 0.05) - c.y) * Math.min(1, dt * 4);
      }

      const dist3 = Math.hypot(c.x, c.y, c.z) || 1;
      const distXZ = Math.hypot(c.x, c.z) || 1;
      const dirX = -c.x / dist3;
      const dirY = c.flying ? (LAMP_Y - c.y) / dist3 : c.underwater ? (-3.5 - c.y) / dist3 : 0;
      const dirZ = -c.z / dist3;
      const wiggle = Math.sin(this.elapsed * 3.0 + c.phase) * 0.4;

      c.x += (dirX * c.speed + -dirZ * wiggle) * dt;
      c.y += dirY * c.speed * dt;
      c.z += (dirZ * c.speed + dirX * wiggle) * dt;
      c.mesh.position.set(c.x, c.y + Math.sin(this.elapsed * 2.5 + c.phase) * 0.12, c.z);
      _q.setFromAxisAngle(_yAxis, Math.atan2(dirX, dirZ));
      c.mesh.quaternion.copyFrom(_q);

      const burnableInView = c.flying || c.underwater ? this.isSideView : !this.isSideView || distXZ > 5.0;
      const hitBeam = !this.swingActive && this.isBurning && this.isPointInBeam3D(c.x, c.y, c.z, c.radius);

      if (hitBeam && burnableInView && !c.submerged) {
        c.hp -= dps * dt;
        if (Math.random() < 0.35) this.spawnSparks(c.x, c.y, c.z, 0xf2b33d, 1);
        if (c.hp <= 0) {
          c.dying = true;
          this.burnedCount++;
          this.nightBurnedCount++;
          LastLightAudio.playCreatureBanish();
          this.spawnSparks(c.x, c.y, c.z, 0xfef08a, 7);
          continue;
        }
      } else if (hitBeam && (!burnableInView || c.submerged)) {
        if (c.tinkCd <= 0) {
          c.tinkCd = 0.55;
          LastLightAudio.playTink();
          this.spawnSparks(c.x, c.y, c.z, 0x93c5fd, 4);
        }
      }

      const closeness = clamp(1 - (distXZ - ISLAND_RADIUS) / 14, 0, 1);
      maxDanger = Math.max(maxDanger, closeness);

      if (c.flying && !this.isSideView) {
        nextWarnings.push({ id: `c${c.id}`, edge: 'top', posNorm: clamp(c.x / 20, -0.8, 0.8), closeness: 0.65 });
      } else if (c.underwater && !this.isSideView) {
        nextWarnings.push({ id: `c${c.id}`, edge: 'bottom', posNorm: clamp(c.x / 20, -0.8, 0.8), closeness: 0.65 });
      }

      const reachedTarget = c.flying
        ? Math.hypot(c.x, c.y - LAMP_Y, c.z) <= 1.6
        : distXZ <= ISLAND_RADIUS + 0.45;
      if (reachedTarget) {
        this.entityRoot.removeChild(c.mesh);
        destroyNode(c.mesh);
        this.creatures.splice(i, 1);
        if (!c.tutorialHarmless) {
          this.damageLamp(false);
          if ((this.phase as LastLightPhase) !== 'playing') return;
        }
      }
    }

    // Tutorial progression checks
    if (this.night === 0) {
      if (this.tutorialStep === 1 && this.creatures.length === 0) this.enterTutorialStep(2);
      else if (this.tutorialStep === 2 && this.creatures.length === 0) this.enterTutorialStep(3);
      else if (this.tutorialStep === 4 && this.creatures.length === 0) this.enterTutorialStep(5);
      else if (this.tutorialStep === 5 && this.creatures.length === 0) this.enterTutorialStep(6);
      else if (this.tutorialStep === 6 && !this.isSideView && this.creatures.length === 0) this.enterTutorialStep(7);
      else if (this.tutorialStep === 7 && this.flotsams.length === 0) this.enterTutorialStep(8);
    }

    // Update Flotsams (burn directly in sea for instant oil & upgrade!)
    for (let i = this.flotsams.length - 1; i >= 0; i--) {
      const f = this.flotsams[i];
      if (f.tinkCd > 0) f.tinkCd -= dt;
      f.x += f.vx * dt;
      f.z += f.vz * dt;
      f.mesh.position.set(f.x, f.y + Math.sin(this.elapsed * 2.4 + f.phase) * 0.1, f.z);
      f.mesh.rotation.y = this.elapsed * 0.7;

      const fBurnable = !this.isSideView || f.sinking;
      if (!this.swingActive && this.isBurning && this.isPointInBeam3D(f.x, f.y, f.z, 1.15)) {
        if (fBurnable) {
          f.hp -= dps * dt;
          if (f.hp <= 0) {
            LastLightAudio.playFlotsamBreak();
            this.spawnSparks(f.x, f.y, f.z, 0xfacc15, 8);
            this.entityRoot.removeChild(f.mesh);
            destroyNode(f.mesh);
            this.flotsams.splice(i, 1);
            this.burnedCount++;

            if (f.kind === 'barrel') {
              this.oil = Math.min(100, this.oil + 50);
              this.sputtering = false;
              this.pushPopup(f.x, f.y + 1, f.z, '+50 OIL!', '#f2b33d');
            } else if (f.kind === 'crate') {
              this.reachLevel = Math.min(4, this.reachLevel + 1);
              this.nightUpgradesFound++;
              this.pushPopup(f.x, f.y + 1, f.z, '+RANGE!', '#38bdf8');
            } else if (f.kind === 'raft') {
              this.widthLevel = Math.min(4, this.widthLevel + 1);
              this.nightUpgradesFound++;
              this.pushPopup(f.x, f.y + 1, f.z, '+WIDTH!', '#4ade80');
            } else {
              this.powerLevel = Math.min(4, this.powerLevel + 1);
              this.nightUpgradesFound++;
              this.pushPopup(f.x, f.y + 1, f.z, '+POWER!', '#facc15');
            }
            continue;
          }
        } else if (f.tinkCd <= 0) {
          f.tinkCd = 0.6;
          LastLightAudio.playTink();
        }
      }

      if (Math.hypot(f.x, f.z) > 28) {
        this.entityRoot.removeChild(f.mesh);
        destroyNode(f.mesh);
        this.flotsams.splice(i, 1);
      }
    }

    // Night 3 Kraken Boss Logic
    if (this.night === 3 && this.krakenHeadMesh) {
      let severedCount = 0;
      for (const t of this.tentacles) {
        if (t.tinkCd > 0) t.tinkCd -= dt;
        if (t.severed) {
          severedCount++;
          continue;
        }
        t.mesh.rotation.z = Math.sin(this.elapsed * 2.0 + t.phase) * 0.14;
        t.windRemaining -= dt;
        if (t.windRemaining <= 0) {
          t.windRemaining = t.windMax;
          this.damageLamp(true);
          if ((this.phase as LastLightPhase) !== 'playing') return;
        }

        const wpWorldY = -0.4 + t.weakY;
        const canHitWp = !this.swingActive && this.isBurning && (t.underwaterWeak ? this.isSideView : !this.isSideView);
        const inCone = this.isPointInBeam3D(t.x, wpWorldY, t.z, 1.7);
        if (inCone && canHitWp) {
          t.hp -= dps * 12 * dt;
          if (Math.random() < 0.35) this.spawnSparks(t.x, wpWorldY, t.z, 0xf472b6, 1);
          if (t.hp <= 0) {
            t.severed = true;
            t.mesh.visible = false;
            severedCount++;
            this.burnedCount++;
            this.krakenHp = Math.max(KRAKEN_FINAL_PHASE_HP, this.krakenHp - 185);
            LastLightAudio.playRoar();
            this.pushPopup(t.x, 1.8, t.z, 'TENTACLE SEVERED!', '#f2b33d');
            this.shakeAmp = 0.48;
            this.shakeDur = 0.32;
            this.shakeTimer = 0.32;
          }
        } else if (!this.swingActive && this.isBurning && inCone && !canHitWp && t.tinkCd <= 0) {
          t.tinkCd = 0.6;
          LastLightAudio.playTink();
          this.spawnSparks(t.x, wpWorldY, t.z, 0x93c5fd, 4);
        }
      }

      if (severedCount >= this.tentacles.length && !this.krakenFinalPhase) {
        this.krakenFinalPhase = true;
        this.krakenHeadExposed = true;
        this.krakenHp = Math.min(this.krakenHp, KRAKEN_FINAL_PHASE_HP);
        this.headAttackTimer = 12.0;
        this.showNightBanner('THE KRAKEN IS EXPOSED');
        LastLightAudio.playRoar();
      }

      if (this.krakenFinalPhase) {
        const targetX = this.headFlankSign * 10.5;
        const targetZ = -9.8;
        this.krakenHeadMesh.position.x += (targetX - this.krakenHeadMesh.position.x) * Math.min(1, dt * 2.2);
        this.krakenHeadMesh.position.z += (targetZ - this.krakenHeadMesh.position.z) * Math.min(1, dt * 2.2);
        this.krakenHeadMesh.position.y = 0.35 + Math.sin(this.elapsed * 1.6) * 0.3;

        this.headAttackTimer -= dt;
        if (this.headAttackTimer <= 0) {
          this.headAttackTimer = 12.0;
          this.headFlankSign *= -1;
          LastLightAudio.playRoar();
          this.damageLamp(true);
          if ((this.phase as LastLightPhase) !== 'playing') return;
        }

        if (
          !this.swingActive &&
          this.isBurning &&
          this.isPointInBeam3D(this.krakenHeadMesh.position.x, 1.5, this.krakenHeadMesh.position.z, 2.8)
        ) {
          this.krakenHp = Math.max(0, this.krakenHp - dps * 36 * dt);
          if (Math.random() < 0.45) {
            this.spawnSparks(this.krakenHeadMesh.position.x, 1.8, this.krakenHeadMesh.position.z, 0xf472b6, 2);
          }
          if (this.krakenHp <= 0) {
            this.phase = 'victory';
            this.dawnElapsed = 0;
            this.isBurning = false;
            this.mouseHeld = false;
            LastLightAudio.playRoar();
            LastLightAudio.playDawnChord();
            this.emitHud();
            return;
          }
        }
      } else {
        this.krakenHeadMesh.position.y = -0.8 + Math.sin(this.elapsed * 1.4) * 0.28;
      }
    }

    this.dangerClose += (maxDanger - this.dangerClose) * Math.min(1, dt * 5);
    this.edgeWarnings = nextWarnings.slice(0, 6);
    this.emitHud();
  }

  private syncBeamVisual(visible: boolean): void {
    const show = visible && !this.swingActive;
    this.beamContainer.visible = show;
    if (!show) return;

    const reach = this.getReach();
    const halfRad = (this.getWidthDeg() * 0.5 * Math.PI) / 180;
    const tipDiameter = Math.tan(halfRad) * reach * 2;

    this.beamContainer.quaternion.copyFrom(dirToQuatZ(this.aimDir.x, this.aimDir.y, this.aimDir.z));
    this.beamWedge.scale.set(tipDiameter, tipDiameter * 0.52, reach);
    this.beamWedge.position.set(0, 0, reach * 0.5);

    const alphaMain = this.isBurning ? 0.34 : this.sputtering ? 0.08 : 0.16;
    this.beamMat.baseColor = [0.95, 0.72, 0.24, alphaMain];

    this.beamCore.visible = this.isBurning;
    if (this.isBurning) {
      this.beamCore.scale.set(tipDiameter * 0.65, tipDiameter * 0.34, reach * 0.96);
      this.beamCore.position.set(0, 0, reach * 0.48);
    }

    const haloScale = 1.0 + (this.isBurning ? 0.45 : 0) + Math.sin(this.elapsed * 3.8) * 0.06;
    this.lampHalo.scale.set(haloScale, haloScale, haloScale);
    this.lampHaloMat.baseColor = [1.0, 0.82, 0.38, this.isBurning ? 0.52 : 0.26];
  }

  private emitHud(): void {
    let minFrac = 0;
    let warnRed = false;
    if (this.night === 3 && this.phase === 'playing') {
      if (this.krakenFinalPhase) {
        minFrac = clamp(this.headAttackTimer / 12, 0, 1);
        warnRed = this.headAttackTimer <= 3.0;
      } else {
        let best = 1.0;
        let found = false;
        for (const t of this.tentacles) {
          if (t.severed) continue;
          found = true;
          const f = clamp(t.windRemaining / t.windMax, 0, 1);
          if (f < best) best = f;
          if (t.windRemaining <= 3.5) warnRed = true;
        }
        minFrac = found ? best : 0;
      }
    }

    this.onHudUpdate({
      phase: this.phase,
      night: this.night,
      nightProgress01: this.night === 1 || this.night === 2 ? clamp(this.nightTime / this.getNightDuration(), 0, 1) : 1,
      nightBanner: this.nightBanner,
      panesLeft: this.panesLeft,
      maxPanes: MAX_PANES,
      oil: Math.round(this.oil),
      sputtering: this.sputtering,
      isBurning: this.isBurning,
      isSideView: this.isSideView,
      burnedCount: this.burnedCount,
      nightBurnedCount: this.nightBurnedCount,
      nightUpgradesFound: this.nightUpgradesFound,
      reachLevel: this.reachLevel,
      widthLevel: this.widthLevel,
      powerLevel: this.powerLevel,
      krakenVisible: this.night === 3 && (this.phase === 'playing' || this.phase === 'victory'),
      krakenHp: Math.ceil(this.krakenHp),
      krakenMaxHp: KRAKEN_MAX_HP,
      tentacleCountdown01: minFrac,
      tentacleWarningRed: warnRed,
      dangerClose: this.dangerClose,
      crackFlash: this.crackFlash,
      popups: this.popups.map(({ id, x, y, text, color }) => ({ id, x, y, text, color })),
      edgeWarnings: this.edgeWarnings,
      tutorialCaption: this.night === 0 ? this.tutorialCaption : '',
      tutorialHintIcon: this.night === 0 ? this.tutorialHintIcon : 'none',
      dawnCardVisible: this.dawnCardVisible,
      victoryScreenReady: this.victoryScreenReady,
      touchpadMode: this.touchpadMode,
      hasCompletedRun: this.hasCompletedRun,
    });
  }

  destroy(): void {
    this.disposed = true;
    this.clearEntities();
    this.app.destroy(false, { children: true });
  }
}
