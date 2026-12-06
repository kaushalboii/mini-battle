import { Container3D, DirectionalLight, FlatMaterial, Material3D, Mesh3D, Model3D, Quaternion, Vector3, View3D } from '@pixi/3d';
import { Application, Assets } from 'pixi.js';
import { rendererPreference } from '../../racing/engine/getPreference';
import { createBoxGeo, createCylinderGeo, createSphereGeo, destroyNode, setPolygonOffset } from '../../school-days/engine/ProceduralGeo';
import { CreatureKind, LastLightHudState, LastLightPhase, UpgradeKey } from '../types';
import { LastLightAudio } from './LastLightAudio';

const ISLAND_RADIUS = 4.6;
const LAMP_Y = 6.6;
const MAX_PANES = 5;
const NIGHT_SECONDS = [55, 65, 999]; // Night 3 ends when Kraken is defeated!
const KRAKEN_MAX_HP = 360;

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
  kind: CreatureKind;
  mesh: Container3D;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  speed: number;
  radius: number;
  underwater: boolean;
  phase: number;
  submerged: boolean;
}

interface ActiveBarrel {
  mesh: Container3D;
  x: number;
  z: number;
  hp: number;
  vx: number;
  vz: number;
  phase: number;
}

interface KrakenTentacle {
  mesh: Container3D;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  severed: boolean;
  phase: number;
}

const _q = new Quaternion();
const _yAxis = new Vector3(0, 1, 0);

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class LastLightEngine {
  app: Application;
  view3d: View3D;
  canvas: HTMLCanvasElement;

  private sources: Record<string, unknown> = {};
  private entityRoot = new Container3D();
  private beamContainer = new Container3D();
  private beamWedge!: Mesh3D;
  private beamCore!: Mesh3D;
  private beamMat!: FlatMaterial;
  private coreMat!: FlatMaterial;
  private seaSurface!: Mesh3D;

  private paneMeshes: Mesh3D[] = [];
  private lampCore!: Mesh3D;
  private flagMesh!: Mesh3D;

  private creatures: ActiveCreature[] = [];
  private barrels: ActiveBarrel[] = [];
  private tentacles: KrakenTentacle[] = [];
  private krakenHeadMesh: Container3D | null = null;

  private phase: LastLightPhase = 'menu';
  private night = 1;
  private nightTimeLeft = NIGHT_SECONDS[0];
  private panesLeft = MAX_PANES;
  private oil = 100;
  private sputtering = false;
  private isBurning = false;
  private mouseHeld = false;

  private reachLevel = 0;
  private widthLevel = 0;
  private powerLevel = 0;
  private burnedCount = 0;

  private krakenHp = KRAKEN_MAX_HP;
  private aimYaw = 0;
  private isSideView = false;
  private sideT = 0;

  private camPos = new Vector3(0, 26, 20);
  private camLook = new Vector3(0, 1.0, -1.0);
  private camFov = 46;

  private spawnTimer = 1.2;
  private barrelTimer = 12.0;
  private burnTickCooldown = 0;
  private elapsed = 0;
  private statusBanner = 'Hold Left Click to burn sea creatures. Space toggles Underwater View!';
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
    onProgress(0.1, 'Lighting the storm sea...');
    const app = new Application();
    await app.init({
      canvas,
      resizeTo: window,
      preference: rendererPreference,
      backgroundColor: 0x071324,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });

    const view3d = new View3D({
      autoResize: true,
      shadowQuality: 'medium',
      toneMapping: 'aces',
      exposure: 1.05,
      environment: {
        skyColor: 0x1e3a5f,
        groundColor: 0x071324,
        intensity: 0.9,
      },
      background: 0x071324,
      fog: { type: 'linear', color: 0x0a192f, near: 28, far: 85 },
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
          onProgress(0.15 + (loaded / MODEL_NAMES.length) * 0.75, `Summoning ${name.replace('_', ' ')}...`);
        }
      }),
    );

    const moon = new DirectionalLight({
      color: 0xbfdbfe,
      intensity: 1.55,
      castShadow: true,
      shadow: { bias: 0.0007, normalBias: 0.04, maxDistance: 45, cascades: 2, lambda: 0.6 },
    });
    moon.position.set(-14, 22, -16);
    moon.lookAt({ x: 0, y: 0, z: 0 });
    view3d.root.addChild(moon);

    const lampFill = new DirectionalLight({
      color: 0xfde68a,
      intensity: 0.75,
      castShadow: false,
    });
    lampFill.position.set(8, 12, 14);
    lampFill.lookAt({ x: 0, y: 0, z: 0 });
    view3d.root.addChild(lampFill);

    const engine = new LastLightEngine(app, view3d, canvas, sources, onHudUpdate);
    engine.buildLighthouseWorld();
    engine.emitHud();

    app.ticker.add(() => {
      const dt = Math.min(app.ticker.deltaMS / 1000, 1 / 30);
      engine.update(dt);
    });

    onProgress(1, 'Beacon ready!');
    return engine;
  }

  private buildLighthouseWorld(): void {
    const root = this.view3d.root;

    // Deep seabed & semi-translucent storm sea surface (allows seeing underwater Lantern Anglers in Side View!)
    const seabed = new Mesh3D({
      geometry: createBoxGeo(140, 0.5, 140),
      material: new Material3D({ baseColor: 0x040b16, roughness: 0.95, metallic: 0.0 }),
      receiveShadow: true,
    });
    seabed.position.set(0, -4.5, 0);
    root.addChild(seabed);

    const seaMat = new FlatMaterial({ baseColor: [0.06, 0.22, 0.36, 0.74], alphaMode: 'blend', doubleSided: true });
    this.seaSurface = new Mesh3D({
      geometry: createBoxGeo(140, 0.08, 140),
      material: seaMat,
      receiveShadow: true,
    });
    this.seaSurface.position.set(0, 0, 0);
    root.addChild(this.seaSurface);

    // Rocky Island & Underwater Foundation
    const rockMat = new Material3D({ baseColor: 0x334155, roughness: 0.92, metallic: 0.05 });
    const islandRock = new Mesh3D({
      geometry: createCylinderGeo(ISLAND_RADIUS * 0.92, ISLAND_RADIUS * 1.15, 5.2, 24, 'y', true),
      material: rockMat,
      castShadow: true,
      receiveShadow: true,
    });
    islandRock.position.set(0, -2.0, 0);
    root.addChild(islandRock);

    const islandTurf = new Mesh3D({
      geometry: createCylinderGeo(ISLAND_RADIUS * 0.86, ISLAND_RADIUS * 0.9, 0.45, 24, 'y', true),
      material: new Material3D({ baseColor: 0x365314, roughness: 0.9, metallic: 0.0 }),
      receiveShadow: true,
    });
    islandTurf.position.set(0, 0.7, 0);
    root.addChild(islandTurf);

    // Keeper's Cottage next to Lighthouse
    const cottage = new Mesh3D({
      geometry: createBoxGeo(2.4, 1.5, 1.9),
      material: new Material3D({ baseColor: 0xcbd5e1, roughness: 0.78, metallic: 0.0 }),
      castShadow: true,
    });
    cottage.position.set(-1.6, 1.65, 1.2);
    root.addChild(cottage);

    const cottageWin = new Mesh3D({
      geometry: createBoxGeo(0.55, 0.45, 1.95),
      material: new Material3D({ baseColor: 0xfde047, roughness: 0.2, metallic: 0.0 }),
    });
    cottageWin.position.set(-1.6, 1.75, 1.2);
    root.addChild(cottageWin);

    // Striped Lighthouse Tower
    const whiteMat = new Material3D({ baseColor: 0xf1f5f9, roughness: 0.55, metallic: 0.05 });
    const redMat = new Material3D({ baseColor: 0xb91c1c, roughness: 0.55, metallic: 0.05 });
    const darkMat = new Material3D({ baseColor: 0x1e293b, roughness: 0.4, metallic: 0.5 });

    const tiers = [
      { y: 1.8, h: 1.6, rb: 1.35, rt: 1.18, mat: whiteMat },
      { y: 3.3, h: 1.4, rb: 1.18, rt: 1.02, mat: redMat },
      { y: 4.7, h: 1.4, rb: 1.02, rt: 0.88, mat: whiteMat },
    ];
    for (const t of tiers) {
      const m = new Mesh3D({ geometry: createCylinderGeo(t.rt, t.rb, t.h, 18, 'y', true), material: t.mat, castShadow: true });
      m.position.set(0, t.y, 0);
      root.addChild(m);
    }

    // Balcony gallery
    const gallery = new Mesh3D({ geometry: createCylinderGeo(1.18, 1.05, 0.25, 18, 'y', true), material: darkMat, castShadow: true });
    gallery.position.set(0, 5.5, 0);
    root.addChild(gallery);

    // Lamp Core
    this.lampCore = new Mesh3D({
      geometry: createSphereGeo(0.48, 14, 10),
      material: new Material3D({ baseColor: 0xfef08a, roughness: 0.15, metallic: 0.0 }),
    });
    this.lampCore.position.set(0, LAMP_Y, 0);
    root.addChild(this.lampCore);

    // 5 Glass Lantern Panes around the lantern room (HP indicators!)
    this.paneMeshes = [];
    for (let i = 0; i < MAX_PANES; i++) {
      const a = (i / MAX_PANES) * Math.PI * 2;
      const pane = new Mesh3D({
        geometry: createBoxGeo(0.75, 0.95, 0.08),
        material: new Material3D({ baseColor: 0xfde68a, roughness: 0.2, metallic: 0.1 }),
      });
      pane.position.set(Math.sin(a) * 0.92, LAMP_Y - 0.1, Math.cos(a) * 0.92);
      pane.rotation.set(0, a, 0);
      root.addChild(pane);
      this.paneMeshes.push(pane);
    }

    // Conical Roof & Flag
    const cap = new Mesh3D({ geometry: createCylinderGeo(0.06, 1.08, 1.0, 18, 'y', true), material: redMat, castShadow: true });
    cap.position.set(0, 7.35, 0);
    root.addChild(cap);

    this.flagMesh = new Mesh3D({
      geometry: createBoxGeo(0.75, 0.36, 0.04),
      material: new Material3D({ baseColor: 0xf59e0b, roughness: 0.6, metallic: 0.0 }),
    });
    this.flagMesh.position.set(0.38, 8.15, 0);
    root.addChild(this.flagMesh);

    // Beam Wedge Visual (pivots around Lighthouse at Y = 0.25)
    this.beamMat = new FlatMaterial({ baseColor: [1.0, 0.88, 0.45, 0.28], alphaMode: 'blend', doubleSided: true });
    setPolygonOffset(this.beamMat, -2);
    this.coreMat = new FlatMaterial({ baseColor: [1.0, 0.96, 0.72, 0.55], alphaMode: 'blend', doubleSided: true });
    setPolygonOffset(this.coreMat, -3);

    this.beamWedge = new Mesh3D({
      geometry: createBoxGeo(1, 0.08, 1),
      material: this.beamMat,
      castShadow: false,
    });
    this.beamCore = new Mesh3D({
      geometry: createBoxGeo(1, 0.1, 1),
      material: this.coreMat,
      castShadow: false,
    });
    this.beamContainer.addChild(this.beamWedge);
    this.beamContainer.addChild(this.beamCore);
    this.beamContainer.position.set(0, 0.25, 0);
    root.addChild(this.beamContainer);

    root.addChild(this.entityRoot);
  }

  startGame(): void {
    LastLightAudio.unlock();
    this.clearEntities();
    this.phase = 'playing';
    this.night = 1;
    this.nightTimeLeft = NIGHT_SECONDS[0];
    this.panesLeft = MAX_PANES;
    this.oil = 100;
    this.sputtering = false;
    this.isBurning = false;
    this.mouseHeld = false;
    this.reachLevel = 0;
    this.widthLevel = 0;
    this.powerLevel = 0;
    this.burnedCount = 0;
    this.krakenHp = KRAKEN_MAX_HP;
    this.spawnTimer = 0.8;
    this.barrelTimer = 9.0;
    this.statusBanner = 'Night 1: Hold Click to burn creatures before they shatter your lamp panes!';
    this.syncPaneVisuals();
    this.emitHud();
  }

  startNextNight(): void {
    this.clearEntities();
    this.night++;
    this.nightTimeLeft = NIGHT_SECONDS[this.night - 1] ?? 65;
    this.oil = 100;
    this.sputtering = false;
    this.phase = 'playing';
    this.spawnTimer = 1.0;
    this.barrelTimer = 10.0;

    if (this.night === 3) {
      this.spawnKrakenBoss();
      this.statusBanner = 'NIGHT 3: THE KRAKEN RISES! Sever its tentacles and burn the Head!';
    } else {
      this.statusBanner = `Night ${this.night}: Deeper terrors emerge! Press Space for Underwater View!`;
    }
    this.emitHud();
  }

  applyUpgrade(key: UpgradeKey): void {
    LastLightAudio.playUpgrade();
    if (key === 'reach') this.reachLevel++;
    if (key === 'width') this.widthLevel++;
    if (key === 'power') this.powerLevel++;
    this.oil = Math.min(100, this.oil + 35);
    this.phase = 'playing';
    this.statusBanner = `Supply Barrel Upgrade: Beam ${key.toUpperCase()} increased!`;
    this.emitHud();
  }

  toggleView(): void {
    if (this.phase !== 'playing') return;
    this.isSideView = !this.isSideView;
    LastLightAudio.playViewSwitch();
    this.statusBanner = this.isSideView
      ? 'Underwater Cutaway View — spot submerged Lantern Anglers!'
      : 'Above Storm View — scan the horizon!';
    this.emitHud();
  }

  onPointerMove(clientX: number, clientY: number): void {
    const hit = this.screenToSeaXZ(clientX, clientY);
    if (!hit) return;
    this.aimYaw = Math.atan2(hit.x, hit.z);
  }

  onPointerDown(clientX: number, clientY: number): void {
    LastLightAudio.unlock();
    this.onPointerMove(clientX, clientY);
    this.mouseHeld = true;
  }

  onPointerUp(): void {
    this.mouseHeld = false;
  }

  private getBeamReach(): number {
    const base = this.isSideView ? 25 : 18;
    return base + this.reachLevel * 3.5;
  }

  private getBeamHalfAngleRad(): number {
    const deg = 14 + this.widthLevel * 4;
    return (deg * Math.PI) / 180;
  }

  private getBurnDps(): number {
    return 1.8 + this.powerLevel * 0.7;
  }

  private clearEntities(): void {
    for (const c of this.creatures) {
      this.entityRoot.removeChild(c.mesh);
      destroyNode(c.mesh);
    }
    this.creatures = [];
    for (const b of this.barrels) {
      this.entityRoot.removeChild(b.mesh);
      destroyNode(b.mesh);
    }
    this.barrels = [];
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
  }

  private spawnCreature(kind: CreatureKind): void {
    const angle = Math.random() * Math.PI * 2;
    const dist = 24 + Math.random() * 6;
    const x = Math.sin(angle) * dist;
    const z = Math.cos(angle) * dist;

    const underwater = kind === 'lantern_angler';
    const y = kind === 'ember_moth' ? 2.4 : underwater ? -1.7 : 0.05;

    const mesh = new Container3D();
    const src = this.sources[kind];
    if (src) {
      const m = new Model3D({ source: src as any, castShadow: true });
      const scaleMap: Record<CreatureKind, number> = {
        abyssal_maw: 0.55,
        ember_moth: 2.2,
        gloom_eel: 0.75,
        gloom_ray: 0.75,
        lantern_angler: 1.35,
        mossback: 0.65,
        shadow_eel: 0.78,
        skitter: 0.75,
      };
      const s = scaleMap[kind];
      m.scale.set(s, s, s);
      mesh.addChild(m);
    } else {
      const fb = new Mesh3D({
        geometry: createSphereGeo(0.7, 10, 8),
        material: new Material3D({ baseColor: underwater ? 0x38bdf8 : 0x475569, roughness: 0.6, metallic: 0.0 }),
      });
      mesh.addChild(fb);
    }

    mesh.position.set(x, y, z);
    _q.setFromAxisAngle(_yAxis, Math.atan2(-x, -z));
    mesh.quaternion.copyFrom(_q);
    this.entityRoot.addChild(mesh);

    const hpMap: Record<CreatureKind, number> = {
      shadow_eel: 1.1,
      gloom_eel: 1.6,
      skitter: 0.9,
      ember_moth: 0.85,
      mossback: 2.8,
      gloom_ray: 2.0,
      abyssal_maw: 3.4,
      lantern_angler: 1.7,
    };
    const spdMap: Record<CreatureKind, number> = {
      shadow_eel: 1.9,
      gloom_eel: 2.2,
      skitter: 2.9,
      ember_moth: 2.5,
      mossback: 1.35,
      gloom_ray: 2.1,
      abyssal_maw: 1.45,
      lantern_angler: 1.85,
    };

    const maxHp = hpMap[kind];
    this.creatures.push({
      kind,
      mesh,
      x,
      y,
      z,
      hp: maxHp,
      maxHp,
      speed: spdMap[kind],
      radius: 1.15,
      underwater,
      phase: Math.random() * Math.PI * 2,
      submerged: false,
    });
  }

  private spawnBarrel(): void {
    if (this.barrels.length >= 2) return;
    const angle = Math.random() * Math.PI * 2;
    const dist = 16;
    const x = Math.sin(angle) * dist;
    const z = Math.cos(angle) * dist;

    const mesh = new Container3D();
    const barrel = new Mesh3D({
      geometry: createCylinderGeo(0.55, 0.55, 1.1, 14, 'z', true),
      material: new Material3D({ baseColor: 0xd97706, roughness: 0.65, metallic: 0.1 }),
      castShadow: true,
    });
    const band = new Mesh3D({
      geometry: createCylinderGeo(0.58, 0.58, 0.14, 14, 'z', true),
      material: new Material3D({ baseColor: 0xfef08a, roughness: 0.3, metallic: 0.6 }),
    });
    mesh.addChild(barrel);
    mesh.addChild(band);
    mesh.position.set(x, 0.2, z);
    this.entityRoot.addChild(mesh);

    const tang = angle + Math.PI * 0.5;
    this.barrels.push({
      mesh,
      x,
      z,
      hp: 1.5,
      vx: Math.sin(tang) * 1.1,
      vz: Math.cos(tang) * 1.1,
      phase: Math.random() * Math.PI * 2,
    });
  }

  private spawnKrakenBoss(): void {
    this.krakenHp = KRAKEN_MAX_HP;
    const headSrc = this.sources['kraken_head'];
    const head = new Container3D();
    if (headSrc) {
      const m = new Model3D({ source: headSrc as any, castShadow: true });
      m.scale.set(0.75, 0.75, 0.75);
      head.addChild(m);
    } else {
      const fb = new Mesh3D({
        geometry: createSphereGeo(2.8, 16, 12),
        material: new Material3D({ baseColor: 0x581c87, roughness: 0.6, metallic: 0.1 }),
      });
      head.addChild(fb);
    }
    head.position.set(0, -0.4, -17.5);
    this.entityRoot.addChild(head);
    this.krakenHeadMesh = head;

    const spots: Array<[number, number]> = [
      [-13.5, -5.5],
      [13.5, -5.5],
      [-9.2, 4.8],
      [9.2, 4.8],
    ];
    const tentSrc = this.sources['kraken_tentacle'];
    spots.forEach(([tx, tz], idx) => {
      const tm = new Container3D();
      if (tentSrc) {
        const m = new Model3D({ source: tentSrc as any, castShadow: true });
        m.scale.set(0.65, 0.65, 0.65);
        tm.addChild(m);
      } else {
        const fb = new Mesh3D({
          geometry: createCylinderGeo(0.25, 0.65, 6.5, 12, 'y', true),
          material: new Material3D({ baseColor: 0x6b21a8, roughness: 0.6, metallic: 0.1 }),
        });
        fb.position.y = 3.2;
        tm.addChild(fb);
      }
      tm.position.set(tx, -0.5, tz);
      _q.setFromAxisAngle(_yAxis, Math.atan2(-tx, -tz));
      tm.quaternion.copyFrom(_q);
      this.entityRoot.addChild(tm);

      this.tentacles.push({
        mesh: tm,
        x: tx,
        z: tz,
        hp: 32,
        maxHp: 32,
        severed: false,
        phase: idx * 1.4,
      });
    });
  }

  private damageLamp(): void {
    this.panesLeft = Math.max(0, this.panesLeft - 1);
    LastLightAudio.playGlassShatter();
    this.syncPaneVisuals();
    if (this.panesLeft <= 0) {
      this.phase = 'gameover';
      this.isBurning = false;
      this.mouseHeld = false;
      this.statusBanner = 'The Lighthouse has gone dark!';
    }
    this.emitHud();
  }

  private syncPaneVisuals(): void {
    this.paneMeshes.forEach((p, idx) => {
      p.visible = idx < this.panesLeft;
    });
  }

  private isInsideBeam(px: number, pz: number, reach: number, halfAngle: number): boolean {
    const dist = Math.hypot(px, pz);
    if (dist > reach || dist < 1.2) return false;
    const ang = Math.atan2(px, pz);
    return Math.abs(wrapAngle(ang - this.aimYaw)) <= halfAngle;
  }

  private update(dt: number): void {
    this.elapsed += dt;
    this.flagMesh.rotation.y = Math.sin(this.elapsed * 4.5) * 0.25;

    // Camera transition (Above View <-> Underwater Side View)
    const targetSide = this.isSideView ? 1 : 0;
    this.sideT += (targetSide - this.sideT) * (1 - Math.exp(-dt * 6));
    const camY = 26 * (1 - this.sideT) + 2.6 * this.sideT;
    const camZ = 18 * (1 - this.sideT) + 26 * this.sideT;
    const lookY = 1.0 * (1 - this.sideT) - 0.8 * this.sideT;

    this.camPos.set(0, camY, camZ);
    this.camLook.set(0, lookY, -1.0);
    this.view3d.camera.fov = this.camFov;
    this.view3d.camera.near = 0.5;
    this.view3d.camera.far = 160;
    this.view3d.camera.position.copyFrom(this.camPos);
    this.view3d.camera.lookAt(this.camLook);

    if (this.phase !== 'playing') {
      if (this.phase === 'menu') {
        this.aimYaw = this.elapsed * 0.45;
      }
      this.syncBeamVisual();
      return;
    }

    // Oil & Burn state
    const wantsBurn = this.mouseHeld && !this.sputtering;
    this.isBurning = wantsBurn;
    if (this.isBurning) {
      this.oil = Math.max(0, this.oil - 15 * dt);
      if (this.oil <= 0) {
        this.sputtering = true;
        this.isBurning = false;
      }
      this.burnTickCooldown -= dt;
      if (this.burnTickCooldown <= 0) {
        this.burnTickCooldown = 0.14;
        LastLightAudio.playBurnTick();
      }
    } else {
      this.oil = Math.min(100, this.oil + 11 * dt);
      if (this.sputtering && this.oil >= 25) {
        this.sputtering = false;
      }
    }

    const reach = this.getBeamReach();
    const halfAng = this.getBeamHalfAngleRad();
    const dps = this.getBurnDps();

    // Night timer & Spawning
    if (this.night < 3) {
      this.nightTimeLeft = Math.max(0, this.nightTimeLeft - dt);
      if (this.nightTimeLeft <= 0) {
        this.phase = 'night-clear';
        this.isBurning = false;
        this.mouseHeld = false;
        LastLightAudio.playVictory();
        this.statusBanner = `Dawn breaks on Night ${this.night}!`;
        this.emitHud();
        return;
      }

      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.creatures.length < 18) {
        this.spawnTimer = this.night === 1 ? 2.1 : 1.55;
        const pool: CreatureKind[] =
          this.night === 1
            ? ['shadow_eel', 'skitter', 'ember_moth', 'gloom_eel']
            : ['shadow_eel', 'gloom_eel', 'skitter', 'ember_moth', 'mossback', 'gloom_ray', 'abyssal_maw', 'lantern_angler'];
        this.spawnCreature(pool[Math.floor(Math.random() * pool.length)]);
      }

      this.barrelTimer -= dt;
      if (this.barrelTimer <= 0) {
        this.barrelTimer = 14;
        this.spawnBarrel();
      }
    } else {
      // Night 3: Periodic adds alongside Kraken Boss
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.creatures.length < 8) {
        this.spawnTimer = 3.6;
        const bossAdds: CreatureKind[] = ['shadow_eel', 'ember_moth', 'lantern_angler'];
        this.spawnCreature(bossAdds[Math.floor(Math.random() * bossAdds.length)]);
      }
    }

    // Update Creatures
    for (let i = this.creatures.length - 1; i >= 0; i--) {
      const c = this.creatures[i];
      const dist = Math.hypot(c.x, c.z) || 1;
      const dirX = -c.x / dist;
      const dirZ = -c.z / dist;
      const wiggle = Math.sin(this.elapsed * 3.2 + c.phase) * 0.45;
      const perpX = -dirZ;
      const perpZ = dirX;

      c.x += (dirX * c.speed + perpX * wiggle) * dt;
      c.z += (dirZ * c.speed + perpZ * wiggle) * dt;

      if (c.kind === 'mossback') {
        c.submerged = Math.sin(this.elapsed * 0.9 + c.phase) < -0.25;
        c.mesh.position.y = c.submerged ? -1.4 : 0.05;
      } else {
        c.mesh.position.y = c.y + Math.sin(this.elapsed * 2.5 + c.phase) * 0.12;
      }

      c.mesh.position.x = c.x;
      c.mesh.position.z = c.z;
      _q.setFromAxisAngle(_yAxis, Math.atan2(dirX, dirZ));
      c.mesh.quaternion.copyFrom(_q);

      // Burn check (underwater Anglers can only be burned in Side View!)
      const viewMatches = c.underwater ? this.isSideView : true;
      if (this.isBurning && viewMatches && !c.submerged && this.isInsideBeam(c.x, c.z, reach, halfAng)) {
        c.hp -= dps * dt;
        const shrink = clamp(0.65 + (c.hp / c.maxHp) * 0.35, 0.45, 1.0);
        c.mesh.scale.set(shrink, shrink, shrink);
        if (c.hp <= 0) {
          this.entityRoot.removeChild(c.mesh);
          destroyNode(c.mesh);
          this.creatures.splice(i, 1);
          this.burnedCount++;
          LastLightAudio.playCreatureBanish();
          continue;
        }
      }

      // Hit Lighthouse island!
      if (dist <= ISLAND_RADIUS + 0.4) {
        this.entityRoot.removeChild(c.mesh);
        destroyNode(c.mesh);
        this.creatures.splice(i, 1);
        this.damageLamp();
        if ((this.phase as LastLightPhase) !== 'playing') return;
      }
    }

    // Update Supply Barrels
    for (let i = this.barrels.length - 1; i >= 0; i--) {
      const b = this.barrels[i];
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.mesh.position.set(b.x, 0.2 + Math.sin(this.elapsed * 2.4 + b.phase) * 0.1, b.z);
      b.mesh.rotation.set(0, this.elapsed * 0.8, 0);

      if (this.isBurning && this.isInsideBeam(b.x, b.z, reach, halfAng)) {
        b.hp -= dps * dt;
        if (b.hp <= 0) {
          this.entityRoot.removeChild(b.mesh);
          destroyNode(b.mesh);
          this.barrels.splice(i, 1);
          this.phase = 'upgrade-choice';
          this.isBurning = false;
          this.mouseHeld = false;
          this.emitHud();
          return;
        }
      }

      if (Math.hypot(b.x, b.z) > 28) {
        this.entityRoot.removeChild(b.mesh);
        destroyNode(b.mesh);
        this.barrels.splice(i, 1);
      }
    }

    // Update Night 3 Kraken Boss
    if (this.night === 3 && this.krakenHeadMesh) {
      let activeTentacles = 0;
      for (const t of this.tentacles) {
        if (t.severed) continue;
        activeTentacles++;
        t.mesh.rotation.z = Math.sin(this.elapsed * 2.1 + t.phase) * 0.14;
        if (this.isBurning && this.isInsideBeam(t.x, t.z, reach, halfAng)) {
          t.hp -= dps * 10 * dt;
          if (t.hp <= 0) {
            t.severed = true;
            t.mesh.visible = false;
            this.krakenHp = Math.max(0, this.krakenHp - 55);
            LastLightAudio.playCreatureBanish();
          }
        }
      }

      this.krakenHeadMesh.position.y = -0.5 + Math.sin(this.elapsed * 1.4) * 0.35;
      if (this.isBurning && this.isInsideBeam(0, -17.5, reach + 3, halfAng)) {
        const mult = activeTentacles === 0 ? 18 : 6;
        this.krakenHp = Math.max(0, this.krakenHp - dps * mult * dt);
      }

      if (this.krakenHp <= 0) {
        this.phase = 'victory';
        this.isBurning = false;
        this.mouseHeld = false;
        LastLightAudio.playVictory();
        this.statusBanner = 'THE KRAKEN VANQUISHED! Dawn breaks over the sea!';
      }
    }

    this.syncBeamVisual();
    this.emitHud();
  }

  private syncBeamVisual(): void {
    const reach = this.getBeamReach();
    const widthAtTip = Math.tan(this.getBeamHalfAngleRad()) * reach * 2;
    this.beamContainer.rotation.set(0, this.aimYaw, 0);

    this.beamWedge.scale.set(widthAtTip, 1, reach);
    this.beamWedge.position.set(0, 0, reach * 0.5);

    this.beamCore.visible = this.isBurning;
    if (this.isBurning) {
      this.beamCore.scale.set(widthAtTip * 0.55, 1, reach * 0.96);
      this.beamCore.position.set(0, 0.04, reach * 0.48);
    }
  }

  private screenToSeaXZ(clientX: number, clientY: number): { x: number; z: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;
    const aspect = rect.width / rect.height;

    const fx = this.camLook.x - this.camPos.x;
    const fy = this.camLook.y - this.camPos.y;
    const fz = this.camLook.z - this.camPos.z;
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
    const t = -this.camPos.y / dy;
    if (t <= 0) return null;
    return { x: this.camPos.x + dx * t, z: this.camPos.z + dz * t };
  }

  private emitHud(): void {
    this.onHudUpdate({
      phase: this.phase,
      night: this.night,
      nightTimeLeft: Math.ceil(this.nightTimeLeft),
      panesLeft: this.panesLeft,
      maxPanes: MAX_PANES,
      oil: Math.round(this.oil),
      sputtering: this.sputtering,
      isBurning: this.isBurning,
      isSideView: this.isSideView,
      burnedCount: this.burnedCount,
      reachLevel: this.reachLevel,
      widthLevel: this.widthLevel,
      powerLevel: this.powerLevel,
      krakenHp: this.night === 3 ? Math.ceil(this.krakenHp) : null,
      krakenMaxHp: KRAKEN_MAX_HP,
      statusBanner: this.statusBanner,
    });
  }

  destroy(): void {
    this.disposed = true;
    this.clearEntities();
    this.app.destroy(false, { children: true });
  }
}
