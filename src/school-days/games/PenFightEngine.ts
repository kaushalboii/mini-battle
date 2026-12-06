import { Container3D, FlatMaterial, Mesh3D, Quaternion, Vector3 } from '@pixi/3d';
import { PenSkinDef } from '../types';
import { ClassroomScene, DESK_BOUNDS } from '../engine/ClassroomScene';
import { buildEraserObstacle, buildPenModel, buildRulerObstacle } from '../engine/PenModels';
import { createBoxGeo, createCylinderGeo, createDiscGeo, destroyNode, setPolygonOffset } from '../engine/ProceduralGeo';
import { SchoolAudio } from '../engine/SchoolAudio';

export interface PenFightHudState {
  phase: 'aiming' | 'simulating' | 'round-over';
  currentTurn: 1 | 2;
  turnCount: number;
  p1Score: number;
  p2Score: number;
  targetWins: number;
  level: number;
  powerPct: number;
  isDragging: boolean;
  winner: 0 | 1 | 2; // 0 = none/draw
  statusText: string;
}

interface PenBody {
  player: 1 | 2;
  skin: PenSkinDef;
  mesh: Container3D;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  omegaY: number;
  pitch: number;
  roll: number;
  omegaPitch: number;
  omegaRoll: number;
  fallen: boolean;
  floorBounced: boolean;
}

interface DeskObstacle {
  kind: 'ruler' | 'eraser';
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  restitution: number;
  mesh: Container3D;
}

const _q = new Quaternion();
const _vUp = new Vector3(0, 1, 0);

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function closestPointsBetweenSegments2D(
  ax0: number,
  az0: number,
  ax1: number,
  az1: number,
  bx0: number,
  bz0: number,
  bx1: number,
  bz1: number,
): { px: number; pz: number; qx: number; qz: number; distSq: number } {
  const ux = ax1 - ax0;
  const uz = az1 - az0;
  const vx = bx1 - bx0;
  const vz = bz1 - bz0;
  const wx = ax0 - bx0;
  const wz = az0 - bz0;

  const a = ux * ux + uz * uz;
  const b = ux * vx + uz * vz;
  const c = vx * vx + vz * vz;
  const d = ux * wx + uz * wz;
  const e = vx * wx + vz * wz;
  const denom = a * c - b * b;

  let sc = 0;
  let tc = 0;

  if (denom < 1e-8) {
    sc = 0;
    tc = c > 1e-8 ? clamp(e / c, 0, 1) : 0;
  } else {
    sc = clamp((b * e - c * d) / denom, 0, 1);
    tc = (b * sc + e) / (c || 1);
    if (tc < 0) {
      tc = 0;
      sc = clamp(-d / (a || 1), 0, 1);
    } else if (tc > 1) {
      tc = 1;
      sc = clamp((b - d) / (a || 1), 0, 1);
    }
  }

  const px = ax0 + sc * ux;
  const pz = az0 + sc * uz;
  const qx = bx0 + tc * vx;
  const qz = bz0 + tc * vz;
  const dx = px - qx;
  const dz = pz - qz;
  return { px, pz, qx, qz, distSq: dx * dx + dz * dz };
}

export class PenFightEngine {
  private scene: ClassroomScene;
  private root = new Container3D();
  private pens: [PenBody, PenBody];
  private obstacles: DeskObstacle[] = [];

  private aimArrow = new Container3D();
  private aimShaft: Mesh3D;
  private aimHead: Mesh3D;
  private activeRing: Mesh3D;

  private isSinglePlayer: boolean;
  private level: number;
  private targetWins: number;

  private phase: 'aiming' | 'simulating' | 'round-over' = 'aiming';
  private currentTurn: 1 | 2 = 1;
  private turnCount = 1;
  private p1Score = 0;
  private p2Score = 0;
  private winner: 0 | 1 | 2 = 0;

  private isDragging = false;
  private aimDirX = 1;
  private aimDirZ = 0;
  private aimPower = 0;
  private aiTimer = 0;
  private settleTimer = 0;
  private roundEndDelay = 0;

  private onHudUpdate: (state: PenFightHudState) => void;
  private onMatchEnd?: (winner: 1 | 2) => void;

  constructor(
    scene: ClassroomScene,
    p1Skin: PenSkinDef,
    p2Skin: PenSkinDef,
    options: {
      isSinglePlayer: boolean;
      level?: number;
      targetWins?: number;
      onHudUpdate: (state: PenFightHudState) => void;
      onMatchEnd?: (winner: 1 | 2) => void;
    },
  ) {
    this.scene = scene;
    this.isSinglePlayer = options.isSinglePlayer;
    this.level = options.level ?? 1;
    this.targetWins = options.targetWins ?? 2;
    this.onHudUpdate = options.onHudUpdate;
    this.onMatchEnd = options.onMatchEnd;

    this.scene.arenaRoot.addChild(this.root);

    // Build aim indicator arrow & active turn ring
    const arrowMat = new FlatMaterial({ baseColor: [0.98, 0.78, 0.14, 0.92], alphaMode: 'blend' });
    this.aimShaft = new Mesh3D({
      geometry: createBoxGeo(0.016, 0.004, 1.0),
      material: arrowMat,
      castShadow: false,
    });
    this.aimHead = new Mesh3D({
      geometry: createCylinderGeo(0.001, 0.024, 0.042, 4, 'z', true),
      material: arrowMat,
      castShadow: false,
    });
    this.aimArrow.addChild(this.aimShaft);
    this.aimArrow.addChild(this.aimHead);
    this.aimArrow.visible = false;
    this.root.addChild(this.aimArrow);

    const ringMat = new FlatMaterial({
      baseColor: [0.22, 0.74, 0.98, 0.75],
      alphaMode: 'blend',
      doubleSided: true,
    });
    setPolygonOffset(ringMat, -2);
    this.activeRing = new Mesh3D({
      geometry: createDiscGeo(0.075, 0.092, 32),
      material: ringMat,
      castShadow: false,
    });
    this.root.addChild(this.activeRing);

    // Build 3D pens
    const p1Mesh = buildPenModel(p1Skin);
    const p2Mesh = buildPenModel(p2Skin);
    this.root.addChild(p1Mesh);
    this.root.addChild(p2Mesh);

    this.pens = [
      {
        player: 1,
        skin: p1Skin,
        mesh: p1Mesh,
        x: DESK_BOUNDS.centerX - 0.36,
        y: DESK_BOUNDS.topY + p1Skin.radius,
        z: DESK_BOUNDS.centerZ,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: 0.15,
        omegaY: 0,
        pitch: 0,
        roll: 0,
        omegaPitch: 0,
        omegaRoll: 0,
        fallen: false,
        floorBounced: false,
      },
      {
        player: 2,
        skin: p2Skin,
        mesh: p2Mesh,
        x: DESK_BOUNDS.centerX + 0.36,
        y: DESK_BOUNDS.topY + p2Skin.radius,
        z: DESK_BOUNDS.centerZ,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: Math.PI - 0.15,
        omegaY: 0,
        pitch: 0,
        roll: 0,
        omegaPitch: 0,
        omegaRoll: 0,
        fallen: false,
        floorBounced: false,
      },
    ];

    this.buildLevelObstacles();
    this.resetRound(1);
  }

  private buildLevelObstacles(): void {
    for (const obs of this.obstacles) {
      this.root.removeChild(obs.mesh);
      destroyNode(obs.mesh);
    }
    this.obstacles = [];

    if (this.level === 2) {
      this.addRuler(DESK_BOUNDS.centerX, DESK_BOUNDS.centerZ - 0.24);
      this.addRuler(DESK_BOUNDS.centerX, DESK_BOUNDS.centerZ + 0.24);
    } else if (this.level === 3) {
      this.addEraser(DESK_BOUNDS.centerX, DESK_BOUNDS.centerZ - 0.18);
      this.addEraser(DESK_BOUNDS.centerX, DESK_BOUNDS.centerZ + 0.18);
    } else if (this.level >= 4) {
      this.addRuler(DESK_BOUNDS.centerX - 0.16, DESK_BOUNDS.centerZ + 0.26);
      this.addRuler(DESK_BOUNDS.centerX + 0.16, DESK_BOUNDS.centerZ - 0.26);
      this.addEraser(DESK_BOUNDS.centerX, DESK_BOUNDS.centerZ);
    }
  }

  private addRuler(x: number, z: number): void {
    const mesh = buildRulerObstacle(0.28, 0.044, 0.012);
    mesh.position.set(x, DESK_BOUNDS.topY + 0.006, z);
    this.root.addChild(mesh);
    this.obstacles.push({
      kind: 'ruler',
      x,
      z,
      halfW: 0.14,
      halfD: 0.022,
      restitution: 0.72,
      mesh,
    });
  }

  private addEraser(x: number, z: number): void {
    const mesh = buildEraserObstacle();
    mesh.position.set(x, DESK_BOUNDS.topY + 0.009, z);
    this.root.addChild(mesh);
    this.obstacles.push({
      kind: 'eraser',
      x,
      z,
      halfW: 0.04,
      halfD: 0.02,
      restitution: 0.92,
      mesh,
    });
  }

  resetRound(starter: 1 | 2 = 1): void {
    const [p1, p2] = this.pens;
    p1.x = DESK_BOUNDS.centerX - 0.36;
    p1.z = DESK_BOUNDS.centerZ + (Math.random() - 0.5) * 0.08;
    p1.y = DESK_BOUNDS.topY + p1.skin.radius;
    p1.vx = p1.vy = p1.vz = 0;
    p1.yaw = 0.2;
    p1.omegaY = p1.pitch = p1.roll = p1.omegaPitch = p1.omegaRoll = 0;
    p1.fallen = false;
    p1.floorBounced = false;

    p2.x = DESK_BOUNDS.centerX + 0.36;
    p2.z = DESK_BOUNDS.centerZ + (Math.random() - 0.5) * 0.08;
    p2.y = DESK_BOUNDS.topY + p2.skin.radius;
    p2.vx = p2.vy = p2.vz = 0;
    p2.yaw = Math.PI - 0.2;
    p2.omegaY = p2.pitch = p2.roll = p2.omegaPitch = p2.omegaRoll = 0;
    p2.fallen = false;
    p2.floorBounced = false;

    this.currentTurn = starter;
    this.turnCount = 1;
    this.phase = 'aiming';
    this.winner = 0;
    this.isDragging = false;
    this.aimPower = 0;
    this.aiTimer = 0.85;
    this.settleTimer = 0;
    this.roundEndDelay = 0;

    this.syncMeshes();
    this.emitHud();
  }

  setLevel(level: number): void {
    this.level = level;
    this.p1Score = 0;
    this.p2Score = 0;
    this.buildLevelObstacles();
    this.resetRound(1);
  }

  private getActivePen(): PenBody {
    return this.currentTurn === 1 ? this.pens[0] : this.pens[1];
  }

  private getOpponentPen(): PenBody {
    return this.currentTurn === 1 ? this.pens[1] : this.pens[0];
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
      this.launchActivePen(this.aimDirX, this.aimDirZ, this.aimPower);
    } else {
      this.aimArrow.visible = false;
      this.emitHud();
    }
  }

  private updateAimFromPoint(px: number, pz: number): void {
    const pen = this.getActivePen();
    // Slingshot pull-back: pull away from target direction
    const pullX = pen.x - px;
    const pullZ = pen.z - pz;
    const dist = Math.hypot(pullX, pullZ);
    if (dist > 0.015) {
      this.aimDirX = pullX / dist;
      this.aimDirZ = pullZ / dist;
      this.aimPower = clamp(dist / 0.48, 0, 1);
    } else {
      this.aimPower = 0;
    }
    this.emitHud();
  }

  /**
   * Quick keyboard/button strike helper toward opponent
   */
  quickStrike(power = 0.78): void {
    if (this.phase !== 'aiming') return;
    if (this.isSinglePlayer && this.currentTurn === 2) return;
    const pen = this.getActivePen();
    const opp = this.getOpponentPen();
    const dx = opp.x - pen.x;
    const dz = opp.z - pen.z;
    const len = Math.hypot(dx, dz) || 1;
    this.launchActivePen(dx / len, dz / len, clamp(power, 0.15, 1));
  }

  private launchActivePen(dirX: number, dirZ: number, power: number): void {
    const pen = this.getActivePen();
    const speed = (0.75 + power * 2.55) * pen.skin.power;

    pen.vx = dirX * speed;
    pen.vz = dirZ * speed;
    pen.vy = 0.08 + power * 0.14; // Tiny flick hop

    // Add natural spin torque based on how perpendicular the flick is to the pen axis
    const axisX = Math.sin(pen.yaw);
    const axisZ = Math.cos(pen.yaw);
    const cross = axisX * dirZ - axisZ * dirX;
    pen.omegaY = cross * (4.5 + power * 8.0);

    this.phase = 'simulating';
    this.aimArrow.visible = false;
    this.settleTimer = 0;
    SchoolAudio.playFlick(power);
    this.emitHud();
  }

  update(dt: number): void {
    // AI Turn Logic
    if (this.phase === 'aiming' && this.isSinglePlayer && this.currentTurn === 2) {
      this.aiTimer -= dt;
      const aiPen = this.pens[1];
      const p1Pen = this.pens[0];

      // Aim slightly toward an end or center of P1's pen for tactical spin
      const aimOffset = Math.sin(this.turnCount * 2.1) * p1Pen.skin.length * 0.25;
      const targetX = p1Pen.x + Math.sin(p1Pen.yaw) * aimOffset;
      const targetZ = p1Pen.z + Math.cos(p1Pen.yaw) * aimOffset;
      const dx = targetX - aiPen.x;
      const dz = targetZ - aiPen.z;
      const dist = Math.hypot(dx, dz) || 1;
      this.aimDirX = dx / dist;
      this.aimDirZ = dz / dist;
      this.aimPower = clamp(0.55 + dist * 0.38, 0.45, 0.94);

      if (this.aiTimer <= 0) {
        const jitter = (Math.random() - 0.5) * 0.1;
        const cos = Math.cos(jitter);
        const sin = Math.sin(jitter);
        const jx = this.aimDirX * cos - this.aimDirZ * sin;
        const jz = this.aimDirX * sin + this.aimDirZ * cos;
        this.launchActivePen(jx, jz, this.aimPower);
      }
    }

    // Physics substeps during simulation
    if (this.phase === 'simulating') {
      const substeps = 4;
      const subDt = dt / substeps;
      for (let s = 0; s < substeps; s++) {
        this.stepPhysics(subDt);
      }

      // Check round outcome once pens settle or settle timer passes after a fall
      const [p1, p2] = this.pens;
      const bothResting =
        Math.hypot(p1.vx, p1.vz) < 0.015 &&
        Math.abs(p1.omegaY) < 0.15 &&
        Math.hypot(p2.vx, p2.vz) < 0.015 &&
        Math.abs(p2.omegaY) < 0.15 &&
        (!p1.fallen || p1.y <= DESK_BOUNDS.floorY + 0.05) &&
        (!p2.fallen || p2.y <= DESK_BOUNDS.floorY + 0.05);

      if (p1.fallen || p2.fallen) {
        this.roundEndDelay += dt;
      }

      if ((p1.fallen || p2.fallen) && this.roundEndDelay > 0.95) {
        this.finishRound();
      } else if (bothResting) {
        this.settleTimer += dt;
        if (this.settleTimer > 0.25) {
          this.advanceTurn();
        }
      } else {
        this.settleTimer = 0;
      }
    }

    this.syncVisualHelpers(dt);
    this.syncMeshes();
  }

  private stepPhysics(dt: number): void {
    for (const pen of this.pens) {
      pen.x += pen.vx * dt;
      pen.z += pen.vz * dt;
      pen.yaw += pen.omegaY * dt;

      const onDesk =
        !pen.fallen &&
        pen.x >= DESK_BOUNDS.minX &&
        pen.x <= DESK_BOUNDS.maxX &&
        pen.z >= DESK_BOUNDS.minZ &&
        pen.z <= DESK_BOUNDS.maxZ;

      if (onDesk) {
        const restY = DESK_BOUNDS.topY + pen.skin.radius;
        if (pen.y > restY || pen.vy > 0) {
          pen.vy -= 9.8 * dt;
          pen.y += pen.vy * dt;
          if (pen.y <= restY) {
            pen.y = restY;
            if (pen.vy < -0.4) {
              pen.vy = -pen.vy * 0.25;
              SchoolAudio.playCapBounce(Math.min(1, Math.abs(pen.vy) * 0.5));
            } else {
              pen.vy = 0;
            }
          }
        } else {
          pen.y = restY;
        }

        // Wood-desk sliding friction (depends on pen grip)
        const linDamp = Math.exp(-3.1 * pen.skin.grip * dt);
        const angDamp = Math.exp(-3.8 * pen.skin.grip * dt);
        pen.vx *= linDamp;
        pen.vz *= linDamp;
        pen.omegaY *= angDamp;
      } else {
        if (!pen.fallen) {
          pen.fallen = true;
          pen.omegaPitch = (Math.random() - 0.5) * 9 + 4;
          pen.omegaRoll = (Math.random() - 0.5) * 9;
          SchoolAudio.playDeskDrop();
        }

        // Fall off the desk under gravity!
        pen.vy -= 9.8 * dt;
        pen.y += pen.vy * dt;
        pen.pitch += pen.omegaPitch * dt;
        pen.roll += pen.omegaRoll * dt;

        const floorY = DESK_BOUNDS.floorY + pen.skin.radius * 1.4;
        if (pen.y <= floorY) {
          pen.y = floorY;
          if (!pen.floorBounced && pen.vy < -0.6) {
            pen.vy = -pen.vy * 0.28;
            pen.floorBounced = true;
          } else {
            pen.vy = 0;
            pen.vx *= Math.exp(-6 * dt);
            pen.vz *= Math.exp(-6 * dt);
            pen.omegaY *= Math.exp(-6 * dt);
            pen.omegaPitch *= Math.exp(-8 * dt);
            pen.omegaRoll *= Math.exp(-8 * dt);
          }
        }
      }

      // Collide with desk obstacles
      if (!pen.fallen) {
        this.collidePenWithObstacles(pen);
      }
    }

    // Pen-to-Pen segment collision when both are near desk height
    const [p1, p2] = this.pens;
    if (!p1.fallen && !p2.fallen && Math.abs(p1.y - p2.y) < 0.04) {
      this.collidePens(p1, p2);
    }
  }

  private collidePenWithObstacles(pen: PenBody): void {
    const halfLen = pen.skin.length * 0.48;
    const ax = Math.sin(pen.yaw) * halfLen;
    const az = Math.cos(pen.yaw) * halfLen;

    // Sample 5 points along pen body against obstacle AABBs
    for (const obs of this.obstacles) {
      for (const t of [-1, -0.5, 0, 0.5, 1]) {
        const px = pen.x + ax * t;
        const pz = pen.z + az * t;
        const closestX = clamp(px, obs.x - obs.halfW, obs.x + obs.halfW);
        const closestZ = clamp(pz, obs.z - obs.halfD, obs.z + obs.halfD);
        const dx = px - closestX;
        const dz = pz - closestZ;
        const dist = Math.hypot(dx, dz);

        if (dist < pen.skin.radius && dist > 1e-6) {
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = pen.skin.radius - dist;
          pen.x += nx * overlap;
          pen.z += nz * overlap;

          const rx = px - pen.x;
          const rz = pz - pen.z;
          const vPtX = pen.vx + pen.omegaY * rz;
          const vPtZ = pen.vz - pen.omegaY * rx;
          const vn = vPtX * nx + vPtZ * nz;

          if (vn < 0) {
            const j = -(1 + obs.restitution) * vn;
            pen.vx += j * nx;
            pen.vz += j * nz;
            const torque = rx * nz - rz * nx;
            pen.omegaY += j * torque * 28;
            SchoolAudio.playPenClack(Math.min(1, Math.abs(vn) * 0.6));
          }
        }
      }
    }
  }

  private collidePens(a: PenBody, b: PenBody): void {
    const hA = a.skin.length * 0.48;
    const hB = b.skin.length * 0.48;
    const aAx = Math.sin(a.yaw) * hA;
    const aAz = Math.cos(a.yaw) * hA;
    const bAx = Math.sin(b.yaw) * hB;
    const bAz = Math.cos(b.yaw) * hB;

    const hit = closestPointsBetweenSegments2D(
      a.x - aAx,
      a.z - aAz,
      a.x + aAx,
      a.z + aAz,
      b.x - bAx,
      b.z - bAz,
      b.x + bAx,
      b.z + bAz,
    );

    const minDist = a.skin.radius + b.skin.radius;
    if (hit.distSq >= minDist * minDist) return;

    const dist = Math.sqrt(hit.distSq) || 1e-5;
    const nx = (hit.px - hit.qx) / dist;
    const nz = (hit.pz - hit.qz) / dist;
    const overlap = minDist - dist;

    const invMa = 1 / a.skin.mass;
    const invMb = 1 / b.skin.mass;
    const totalInvM = invMa + invMb;

    // Positional separation
    a.x += nx * overlap * (invMa / totalInvM);
    a.z += nz * overlap * (invMa / totalInvM);
    b.x -= nx * overlap * (invMb / totalInvM);
    b.z -= nz * overlap * (invMb / totalInvM);

    // Lever arms
    const rax = hit.px - a.x;
    const raz = hit.pz - a.z;
    const rbx = hit.qx - b.x;
    const rbz = hit.qz - b.z;

    // 2D cross with Y-axis angular velocity: omega x r = (omegaY * rz, -omegaY * rx)
    const vax = a.vx + a.omegaY * raz;
    const vaz = a.vz - a.omegaY * rax;
    const vbx = b.vx + b.omegaY * rbz;
    const vbz = b.vz - b.omegaY * rbx;

    const rvx = vax - vbx;
    const rvz = vaz - vbz;
    const velAlongNormal = rvx * nx + rvz * nz;
    if (velAlongNormal > 0) return;

    const ia = (1 / 12) * a.skin.mass * a.skin.length * a.skin.length;
    const ib = (1 / 12) * b.skin.mass * b.skin.length * b.skin.length;
    const invIa = 1 / ia;
    const invIb = 1 / ib;

    const rACrossN = rax * nz - raz * nx;
    const rBCrossN = rbx * nz - rbz * nx;
    const denom = invMa + invMb + rACrossN * rACrossN * invIa + rBCrossN * rBCrossN * invIb;

    const restitution = 0.72;
    const j = (-(1 + restitution) * velAlongNormal) / denom;

    a.vx += j * nx * invMa;
    a.vz += j * nz * invMa;
    a.omegaY -= j * rACrossN * invIa;

    b.vx -= j * nx * invMb;
    b.vz -= j * nz * invMb;
    b.omegaY += j * rBCrossN * invIb;

    SchoolAudio.playPenClack(clamp(Math.abs(velAlongNormal) * 0.55, 0.25, 1.0));
  }

  private advanceTurn(): void {
    this.currentTurn = this.currentTurn === 1 ? 2 : 1;
    this.turnCount++;
    this.phase = 'aiming';
    this.aiTimer = 0.75;
    this.emitHud();
  }

  private finishRound(): void {
    const [p1, p2] = this.pens;
    let roundWinner: 0 | 1 | 2 = 0;

    if (p1.fallen && !p2.fallen) {
      roundWinner = 2;
      this.p2Score++;
    } else if (p2.fallen && !p1.fallen) {
      roundWinner = 1;
      this.p1Score++;
    } else {
      roundWinner = 0; // Double knock-out!
    }

    this.phase = 'round-over';
    this.winner = roundWinner;
    this.aimArrow.visible = false;

    if (roundWinner !== 0) {
      SchoolAudio.playVictory();
    }

    this.emitHud();

    if (this.p1Score >= this.targetWins) {
      this.onMatchEnd?.(1);
    } else if (this.p2Score >= this.targetWins) {
      this.onMatchEnd?.(2);
    }
  }

  private syncVisualHelpers(dt: number): void {
    if (this.phase !== 'aiming') {
      this.activeRing.visible = false;
      this.aimArrow.visible = false;
      return;
    }

    const active = this.getActivePen();
    this.activeRing.visible = true;
    this.activeRing.position.set(active.x, DESK_BOUNDS.topY + 0.002, active.z);
    const pulse = 1 + Math.sin(performance.now() * 0.006) * 0.08;
    this.activeRing.scale.set(pulse, 1, pulse);

    const showArrow =
      (this.isDragging && this.aimPower > 0.05) ||
      (this.isSinglePlayer && this.currentTurn === 2 && this.aiTimer < 0.55);

    this.aimArrow.visible = showArrow;
    if (showArrow) {
      const len = 0.08 + this.aimPower * 0.34;
      const yaw = Math.atan2(this.aimDirX, this.aimDirZ);
      this.aimArrow.position.set(active.x, DESK_BOUNDS.topY + 0.012, active.z);
      _q.setFromAxisAngle(_vUp, yaw);
      this.aimArrow.quaternion.copyFrom(_q);

      this.aimShaft.scale.set(1, 1, len);
      this.aimShaft.position.set(0, 0, len * 0.5 + 0.03);
      this.aimHead.position.set(0, 0, len + 0.05);
    }
    void dt;
  }

  private syncMeshes(): void {
    for (const pen of this.pens) {
      pen.mesh.position.set(pen.x, pen.y, pen.z);
      // Euler order Y (yaw) + X/Z tumble when falling
      pen.mesh.rotation.set(pen.pitch, pen.yaw, pen.roll);
    }
  }

  private emitHud(): void {
    const oppName = this.isSinglePlayer ? 'Classmate AI' : 'Player 2';
    let statusText = '';
    if (this.phase === 'aiming') {
      statusText =
        this.currentTurn === 1
          ? 'Player 1: Drag back from your pen to flick!'
          : this.isSinglePlayer
            ? 'Classmate AI is lining up a shot...'
            : 'Player 2: Drag back from your pen to flick!';
    } else if (this.phase === 'simulating') {
      statusText = 'Pens in motion...';
    } else if (this.winner === 1) {
      statusText = `Player 1 knocks ${oppName} off the desk!`;
    } else if (this.winner === 2) {
      statusText = `${oppName} wins the round!`;
    } else {
      statusText = 'Double Knockout! Both pens fell off!';
    }

    this.onHudUpdate({
      phase: this.phase,
      currentTurn: this.currentTurn,
      turnCount: this.turnCount,
      p1Score: this.p1Score,
      p2Score: this.p2Score,
      targetWins: this.targetWins,
      level: this.level,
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
