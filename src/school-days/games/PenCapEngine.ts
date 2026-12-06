import { Container3D, FlatMaterial, Mesh3D, Quaternion, Vector3 } from '@pixi/3d';
import { CapSkinDef } from '../types';
import { ClassroomScene, DESK_BOUNDS } from '../engine/ClassroomScene';
import { buildPenCapModel, buildTargetZoneMesh } from '../engine/PenModels';
import { createBoxGeo, createCylinderGeo, createDiscGeo, destroyNode, setPolygonOffset } from '../engine/ProceduralGeo';
import { SchoolAudio } from '../engine/SchoolAudio';

export interface PenCapHudState {
  phase: 'aiming' | 'flying' | 'scored' | 'match-over';
  round: number;
  totalRounds: number;
  currentTurn: 1 | 2;
  p1Score: number;
  p2Score: number;
  lastShotLabel: string;
  lastShotPoints: number;
  powerPct: number;
  isDragging: boolean;
  winner: 0 | 1 | 2;
  statusText: string;
}

const LAUNCH_X = DESK_BOUNDS.minX + 0.22; // 2.46
const LAUNCH_Z = DESK_BOUNDS.centerZ;
const TARGET_X = DESK_BOUNDS.maxX - 0.36; // 3.54
const TARGET_Z = DESK_BOUNDS.centerZ;
const CAP_REST_Y = DESK_BOUNDS.topY + 0.0175;

const _q = new Quaternion();
const _vUp = new Vector3(0, 1, 0);

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export class PenCapEngine {
  private scene: ClassroomScene;
  private root = new Container3D();

  private p1CapSkin: CapSkinDef;
  private p2CapSkin: CapSkinDef;
  private capMesh: Container3D | null = null;
  private ghostMarkers: Container3D[] = [];

  private aimArrow = new Container3D();
  private aimShaft: Mesh3D;
  private aimHead: Mesh3D;
  private launchPad: Mesh3D;

  private isSinglePlayer: boolean;
  private totalRounds = 5;
  private round = 1;
  private currentTurn: 1 | 2 = 1;
  private p1Score = 0;
  private p2Score = 0;
  private phase: 'aiming' | 'flying' | 'scored' | 'match-over' = 'aiming';
  private winner: 0 | 1 | 2 = 0;

  // Active cap physics state
  private x = LAUNCH_X;
  private y = CAP_REST_Y;
  private z = LAUNCH_Z;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private yaw = Math.PI * 0.5;
  private omegaY = 0;
  private pitch = 0;
  private omegaPitch = 0;
  private fallen = false;
  private settleTimer = 0;
  private postScoreTimer = 0;

  private isDragging = false;
  private aimDirX = 1;
  private aimDirZ = 0;
  private aimPower = 0;
  private aiTimer = 0.75;

  private lastShotLabel = '';
  private lastShotPoints = 0;

  private onHudUpdate: (state: PenCapHudState) => void;
  private onMatchEnd?: (winner: 0 | 1 | 2, p1Score: number) => void;

  constructor(
    scene: ClassroomScene,
    p1CapSkin: CapSkinDef,
    p2CapSkin: CapSkinDef,
    options: {
      isSinglePlayer: boolean;
      totalRounds?: number;
      onHudUpdate: (state: PenCapHudState) => void;
      onMatchEnd?: (winner: 0 | 1 | 2, p1Score: number) => void;
    },
  ) {
    this.scene = scene;
    this.p1CapSkin = p1CapSkin;
    this.p2CapSkin = p2CapSkin;
    this.isSinglePlayer = options.isSinglePlayer;
    this.totalRounds = options.totalRounds ?? 5;
    this.onHudUpdate = options.onHudUpdate;
    this.onMatchEnd = options.onMatchEnd;

    this.scene.arenaRoot.addChild(this.root);

    // Target bullseye zones at far end of Desk.005
    const targetZone = buildTargetZoneMesh();
    targetZone.position.set(TARGET_X, DESK_BOUNDS.topY, TARGET_Z);
    this.root.addChild(targetZone);

    // Launch line & pad
    const launchMat = new FlatMaterial({ baseColor: [0.96, 0.96, 0.96, 0.72], alphaMode: 'blend' });
    setPolygonOffset(launchMat, -2);
    this.launchPad = new Mesh3D({
      geometry: createDiscGeo(0.036, 0.048, 28),
      material: launchMat,
      castShadow: false,
    });
    this.launchPad.position.set(LAUNCH_X, DESK_BOUNDS.topY + 0.001, LAUNCH_Z);
    this.root.addChild(this.launchPad);

    const lineMat = new FlatMaterial({ baseColor: [1, 1, 1, 0.45], alphaMode: 'blend' });
    setPolygonOffset(lineMat, -2);
    const launchLine = new Mesh3D({
      geometry: createBoxGeo(0.008, 0.001, 0.72),
      material: lineMat,
      castShadow: false,
    });
    launchLine.position.set(LAUNCH_X + 0.06, DESK_BOUNDS.topY + 0.001, LAUNCH_Z);
    this.root.addChild(launchLine);

    // Aim arrow
    const arrowMat = new FlatMaterial({ baseColor: [0.98, 0.82, 0.16, 0.92], alphaMode: 'blend' });
    this.aimShaft = new Mesh3D({
      geometry: createBoxGeo(0.015, 0.004, 1.0),
      material: arrowMat,
      castShadow: false,
    });
    this.aimHead = new Mesh3D({
      geometry: createCylinderGeo(0.001, 0.022, 0.04, 4, 'z', true),
      material: arrowMat,
      castShadow: false,
    });
    this.aimArrow.addChild(this.aimShaft);
    this.aimArrow.addChild(this.aimHead);
    this.aimArrow.visible = false;
    this.root.addChild(this.aimArrow);

    this.resetMatch();
  }

  resetMatch(): void {
    for (const m of this.ghostMarkers) {
      this.root.removeChild(m);
      destroyNode(m);
    }
    this.ghostMarkers = [];

    this.round = 1;
    this.currentTurn = 1;
    this.p1Score = 0;
    this.p2Score = 0;
    this.winner = 0;
    this.lastShotLabel = '';
    this.lastShotPoints = 0;
    this.spawnTurnCap();
  }

  private spawnTurnCap(): void {
    if (this.capMesh) {
      this.root.removeChild(this.capMesh);
      destroyNode(this.capMesh);
      this.capMesh = null;
    }

    const skin = this.currentTurn === 1 ? this.p1CapSkin : this.p2CapSkin;
    this.capMesh = buildPenCapModel(skin);
    this.root.addChild(this.capMesh);

    this.x = LAUNCH_X;
    this.y = CAP_REST_Y;
    this.z = LAUNCH_Z;
    this.vx = this.vy = this.vz = 0;
    this.yaw = Math.PI * 0.5;
    this.omegaY = 0;
    this.pitch = 0;
    this.omegaPitch = 0;
    this.fallen = false;
    this.settleTimer = 0;
    this.postScoreTimer = 0;
    this.isDragging = false;
    this.aimDirX = 1;
    this.aimDirZ = 0;
    this.aimPower = 0;
    this.aiTimer = 0.85;
    this.phase = 'aiming';

    this.syncCapMesh();
    this.emitHud();
  }

  onPointerDown(clientX: number, clientY: number): void {
    if (this.phase !== 'aiming') return;
    if (this.isSinglePlayer && this.currentTurn === 2) return;

    const hit = this.scene.screenToPlaneXZ(clientX, clientY, DESK_BOUNDS.topY);
    if (!hit) return;

    this.isDragging = true;
    this.updateAimFromPoint(hit.x, hit.z);
  }

  onPointerMove(clientX: number, clientY: number): void {
    if (!this.isDragging || this.phase !== 'aiming') return;
    const hit = this.scene.screenToPlaneXZ(clientX, clientY, DESK_BOUNDS.topY);
    if (!hit) return;
    this.updateAimFromPoint(hit.x, hit.z);
  }

  onPointerUp(): void {
    if (!this.isDragging || this.phase !== 'aiming') return;
    this.isDragging = false;
    if (this.aimPower >= 0.08) {
      this.flickCap(this.aimDirX, this.aimDirZ, this.aimPower);
    } else {
      this.aimArrow.visible = false;
      this.emitHud();
    }
  }

  private updateAimFromPoint(px: number, pz: number): void {
    const pullX = this.x - px;
    const pullZ = this.z - pz;
    const dist = Math.hypot(pullX, pullZ);
    if (dist > 0.02) {
      // Clamp forward direction so player aims toward the desk
      this.aimDirX = pullX / dist;
      this.aimDirZ = pullZ / dist;
      this.aimPower = clamp(dist / 0.45, 0, 1);
    } else {
      this.aimPower = 0;
    }
    this.emitHud();
  }

  quickFlick(power = 0.72): void {
    if (this.phase !== 'aiming') return;
    if (this.isSinglePlayer && this.currentTurn === 2) return;
    this.flickCap(1, 0, clamp(power, 0.15, 1));
  }

  private flickCap(dirX: number, dirZ: number, power: number): void {
    const skin = this.currentTurn === 1 ? this.p1CapSkin : this.p2CapSkin;
    const speed = (0.75 + power * 2.15) * skin.slideFactor;

    this.vx = dirX * speed;
    this.vz = dirZ * speed;
    this.vy = 0.45 + power * 0.95; // Classic upward cap flick arc!
    this.omegaY = (Math.random() > 0.5 ? 1 : -1) * (10 + power * 18);
    this.omegaPitch = 7 + power * 12;

    this.phase = 'flying';
    this.aimArrow.visible = false;
    this.settleTimer = 0;
    SchoolAudio.playFlick(power);
    this.emitHud();
  }

  update(dt: number): void {
    // AI Turn
    if (this.phase === 'aiming' && this.isSinglePlayer && this.currentTurn === 2) {
      this.aiTimer -= dt;
      const dx = TARGET_X - this.x;
      const dz = TARGET_Z - this.z;
      const len = Math.hypot(dx, dz) || 1;
      this.aimDirX = dx / len;
      this.aimDirZ = dz / len;
      this.aimPower = 0.68;

      if (this.aiTimer <= 0) {
        // Human-like slight aim & power variance
        const angJitter = (Math.random() - 0.5) * 0.14;
        const pwrJitter = 0.61 + Math.random() * 0.18;
        const c = Math.cos(angJitter);
        const s = Math.sin(angJitter);
        this.flickCap(this.aimDirX * c - this.aimDirZ * s, this.aimDirX * s + this.aimDirZ * c, pwrJitter);
      }
    }

    if (this.phase === 'flying') {
      const substeps = 4;
      const subDt = dt / substeps;
      for (let i = 0; i < substeps; i++) {
        this.stepPhysics(subDt);
      }

      const speed = Math.hypot(this.vx, this.vz);
      const resting =
        (this.fallen && this.y <= DESK_BOUNDS.floorY + 0.04) ||
        (!this.fallen && speed < 0.015 && this.y <= CAP_REST_Y + 0.002 && Math.abs(this.vy) < 0.05);

      if (resting) {
        this.settleTimer += dt;
        if (this.settleTimer > 0.35) {
          this.scoreShot();
        }
      } else {
        this.settleTimer = 0;
      }
    } else if (this.phase === 'scored') {
      this.postScoreTimer -= dt;
      if (this.postScoreTimer <= 0) {
        this.advanceTurn();
      }
    }

    this.syncAimArrow();
    this.syncCapMesh();
  }

  private stepPhysics(dt: number): void {
    const skin = this.currentTurn === 1 ? this.p1CapSkin : this.p2CapSkin;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.yaw += this.omegaY * dt;

    const onDesk =
      !this.fallen &&
      this.x >= DESK_BOUNDS.minX &&
      this.x <= DESK_BOUNDS.maxX &&
      this.z >= DESK_BOUNDS.minZ &&
      this.z <= DESK_BOUNDS.maxZ;

    if (onDesk) {
      this.vy -= 9.8 * dt;
      this.y += this.vy * dt;

      if (this.y > CAP_REST_Y + 0.003) {
        this.pitch += this.omegaPitch * dt;
      }

      if (this.y <= CAP_REST_Y) {
        this.y = CAP_REST_Y;
        if (this.vy < -0.35) {
          this.vy = -this.vy * 0.38;
          this.vx *= 0.92;
          this.vz *= 0.92;
          SchoolAudio.playCapBounce(clamp(Math.abs(this.vy) * 0.45, 0.2, 1));
        } else {
          this.vy = 0;
          this.pitch *= Math.exp(-14 * dt);
          this.omegaPitch = 0;
        }

        // Wood friction when sliding on desk
        const damp = Math.exp((-2.9 / skin.slideFactor) * dt);
        this.vx *= damp;
        this.vz *= damp;
        this.omegaY *= Math.exp(-4.5 * dt);
      }
    } else {
      if (!this.fallen) {
        this.fallen = true;
        SchoolAudio.playDeskDrop();
      }
      this.vy -= 9.8 * dt;
      this.y += this.vy * dt;
      this.pitch += this.omegaPitch * dt;

      const floorY = DESK_BOUNDS.floorY + 0.02;
      if (this.y <= floorY) {
        this.y = floorY;
        this.vy = 0;
        this.vx *= Math.exp(-7 * dt);
        this.vz *= Math.exp(-7 * dt);
        this.omegaY *= Math.exp(-7 * dt);
        this.omegaPitch = 0;
      }
    }
  }

  private scoreShot(): void {
    let pts = 0;
    let label = 'OFF THE DESK! +0';

    if (!this.fallen) {
      const dist = Math.hypot(this.x - TARGET_X, this.z - TARGET_Z);
      if (dist <= 0.055) {
        pts = 100;
        label = 'BULLSEYE! +100';
        SchoolAudio.playVictory();
      } else if (dist <= 0.11) {
        pts = 50;
        label = 'INNER RING! +50';
        SchoolAudio.playBoxClaim();
      } else if (dist <= 0.17) {
        pts = 25;
        label = 'MID ZONE! +25';
        SchoolAudio.playSelect();
      } else if (dist <= 0.24) {
        pts = 10;
        label = 'OUTER RING! +10';
        SchoolAudio.playSelect();
      } else {
        pts = 5;
        label = 'ON DESK! +5';
      }

      // Leave a small translucent landing marker disc so players see where their cap landed
      if (this.ghostMarkers.length < 10) {
        const marker = new Container3D();
        const col: [number, number, number, number] =
          this.currentTurn === 1 ? [0.22, 0.56, 0.96, 0.7] : [0.92, 0.26, 0.3, 0.7];
        const m = new Mesh3D({
          geometry: createDiscGeo(0, 0.015, 16),
          material: new FlatMaterial({ baseColor: col, alphaMode: 'blend' }),
          castShadow: false,
        });
        marker.addChild(m);
        marker.position.set(this.x, DESK_BOUNDS.topY + 0.003, this.z);
        this.root.addChild(marker);
        this.ghostMarkers.push(marker);
      }
    }

    if (this.currentTurn === 1) {
      this.p1Score += pts;
    } else {
      this.p2Score += pts;
    }

    this.lastShotLabel = label;
    this.lastShotPoints = pts;
    this.phase = 'scored';
    this.postScoreTimer = 1.25;
    this.emitHud();
  }

  private advanceTurn(): void {
    if (this.currentTurn === 1) {
      this.currentTurn = 2;
      this.spawnTurnCap();
    } else if (this.round < this.totalRounds) {
      this.round++;
      this.currentTurn = 1;
      this.spawnTurnCap();
    } else {
      this.phase = 'match-over';
      this.winner = this.p1Score > this.p2Score ? 1 : this.p2Score > this.p1Score ? 2 : 0;
      SchoolAudio.playVictory();
      this.emitHud();
      this.onMatchEnd?.(this.winner, this.p1Score);
    }
  }

  private syncAimArrow(): void {
    if (this.phase !== 'aiming') {
      this.aimArrow.visible = false;
      return;
    }
    const show =
      (this.isDragging && this.aimPower > 0.05) ||
      (this.isSinglePlayer && this.currentTurn === 2 && this.aiTimer < 0.55);

    this.aimArrow.visible = show;
    if (show) {
      const len = 0.08 + this.aimPower * 0.32;
      const yaw = Math.atan2(this.aimDirX, this.aimDirZ);
      this.aimArrow.position.set(this.x, DESK_BOUNDS.topY + 0.015, this.z);
      _q.setFromAxisAngle(_vUp, yaw);
      this.aimArrow.quaternion.copyFrom(_q);

      this.aimShaft.scale.set(1, 1, len);
      this.aimShaft.position.set(0, 0, len * 0.5 + 0.025);
      this.aimHead.position.set(0, 0, len + 0.045);
    }
  }

  private syncCapMesh(): void {
    if (!this.capMesh) return;
    this.capMesh.position.set(this.x, this.y, this.z);
    this.capMesh.rotation.set(this.pitch, this.yaw, 0);
  }

  private emitHud(): void {
    const opp = this.isSinglePlayer ? 'Classmate AI' : 'Player 2';
    let statusText = '';
    if (this.phase === 'aiming') {
      statusText =
        this.currentTurn === 1
          ? `Round ${this.round}/${this.totalRounds} · Player 1: Pull back & release to flick!`
          : this.isSinglePlayer
            ? `Round ${this.round}/${this.totalRounds} · Classmate AI is aiming...`
            : `Round ${this.round}/${this.totalRounds} · Player 2: Pull back & release to flick!`;
    } else if (this.phase === 'flying') {
      statusText = 'Cap flying across the desk!';
    } else if (this.phase === 'scored') {
      statusText = this.lastShotLabel;
    } else {
      statusText =
        this.winner === 1
          ? `Player 1 wins (${this.p1Score} - ${this.p2Score})!`
          : this.winner === 2
            ? `${opp} wins (${this.p2Score} - ${this.p1Score})!`
            : `Tie match (${this.p1Score} - ${this.p2Score})!`;
    }

    this.onHudUpdate({
      phase: this.phase,
      round: this.round,
      totalRounds: this.totalRounds,
      currentTurn: this.currentTurn,
      p1Score: this.p1Score,
      p2Score: this.p2Score,
      lastShotLabel: this.lastShotLabel,
      lastShotPoints: this.lastShotPoints,
      powerPct: Math.round(this.aimPower * 100),
      isDragging: this.isDragging,
      winner: this.winner,
      statusText,
    });
  }

  destroy(): void {
    this.scene.arenaRoot.removeChild(this.root);
    destroyNode(this.root);
  }
}
