import { Container3D, FlatMaterial, Material3D, Mesh3D } from '@pixi/3d';
import { PaperSubGame, PenSkinDef } from '../types';
import { ClassroomScene, DESK_BOUNDS } from '../engine/ClassroomScene';
import { buildPenModel } from '../engine/PenModels';
import { createBoxGeo, createCylinderGeo, createDiscGeo, destroyNode, setPolygonOffset } from '../engine/ProceduralGeo';
import { SchoolAudio } from '../engine/SchoolAudio';

export interface PenPaperHudState {
  subGame: PaperSubGame;
  dotsGridSize: number; // e.g., 4 means 4x4 dots (3x3 boxes)
  currentTurn: 1 | 2;
  p1Score: number;
  p2Score: number;
  isAnimatingStroke: boolean;
  gameOver: boolean;
  winner: 0 | 1 | 2;
  statusText: string;
}

interface StrokeTask {
  segments: Array<{ x0: number; z0: number; x1: number; z1: number }>;
  segIndex: number;
  segProgress: number;
  color: [number, number, number, number];
  thickness: number;
  activeMesh: Mesh3D | null;
  onComplete: () => void;
}

const NOTEBOOK_X = DESK_BOUNDS.centerX;
const NOTEBOOK_Z = DESK_BOUNDS.centerZ + 0.01;
const PAGE_W = 0.40;
const PAGE_D = 0.48;
const PAGE_Y = DESK_BOUNDS.topY + 0.019;

const P1_INK: [number, number, number, number] = [0.11, 0.35, 0.85, 0.96];
const P1_FILL: [number, number, number, number] = [0.18, 0.48, 0.96, 0.24];
const P2_INK: [number, number, number, number] = [0.85, 0.16, 0.22, 0.96];
const P2_FILL: [number, number, number, number] = [0.92, 0.22, 0.28, 0.24];
const GRID_INK: [number, number, number, number] = [0.16, 0.24, 0.42, 0.9];

export class PenPaperEngine {
  private scene: ClassroomScene;
  private root = new Container3D();
  private marksLayer = new Container3D();
  private gridLayer = new Container3D();

  private penHolder = new Container3D();
  private hoverMesh: Mesh3D;

  private subGame: PaperSubGame;
  private isSinglePlayer: boolean;
  private dotsGridSize = 4; // 4x4 dots = 9 boxes

  // Dots and Boxes state
  private hEdges: number[][] = []; // [row][col] 0 = empty, 1 = p1, 2 = p2
  private vEdges: number[][] = [];
  private boxes: number[][] = [];

  // Tic-Tac-Toe state
  private tttBoard: Array<0 | 1 | 2> = Array(9).fill(0);

  private currentTurn: 1 | 2 = 1;
  private p1Score = 0;
  private p2Score = 0;
  private gameOver = false;
  private winner: 0 | 1 | 2 = 0;

  private activeStroke: StrokeTask | null = null;
  private aiDelayTimer = 0;

  private onHudUpdate: (state: PenPaperHudState) => void;
  private onMatchEnd?: (winner: 0 | 1 | 2) => void;

  constructor(
    scene: ClassroomScene,
    penSkin: PenSkinDef,
    options: {
      subGame: PaperSubGame;
      isSinglePlayer: boolean;
      dotsGridSize?: number;
      onHudUpdate: (state: PenPaperHudState) => void;
      onMatchEnd?: (winner: 0 | 1 | 2) => void;
    },
  ) {
    this.scene = scene;
    this.subGame = options.subGame;
    this.isSinglePlayer = options.isSinglePlayer;
    this.dotsGridSize = options.dotsGridSize ?? 4;
    this.onHudUpdate = options.onHudUpdate;
    this.onMatchEnd = options.onMatchEnd;

    this.scene.arenaRoot.addChild(this.root);
    this.buildNotebookModel();
    this.root.addChild(this.gridLayer);
    this.root.addChild(this.marksLayer);

    // Hover preview bar
    const hoverMat = new FlatMaterial({ baseColor: [0.2, 0.55, 0.95, 0.35], alphaMode: 'blend' });
    setPolygonOffset(hoverMat, -3);
    this.hoverMesh = new Mesh3D({
      geometry: createBoxGeo(1, 0.0015, 1),
      material: hoverMat,
      castShadow: false,
    });
    this.hoverMesh.visible = false;
    this.root.addChild(this.hoverMesh);

    // Build animated 3D pen whose nib sits at penHolder's local origin (0,0,0)
    const penPivot = new Container3D();
    const penModel = buildPenModel(penSkin);
    penModel.position.z = -penSkin.length * 0.525;
    penPivot.addChild(penModel);
    penPivot.rotation.set(0.58, -0.35, 0);
    this.penHolder.addChild(penPivot);
    this.root.addChild(this.penHolder);
    this.parkPenIdle();

    this.resetGame();
  }

  private buildNotebookModel(): void {
    // Hardcover backing
    const cover = new Mesh3D({
      geometry: createBoxGeo(PAGE_W + 0.03, 0.008, PAGE_D + 0.03),
      material: new Material3D({ baseColor: 0x1e3a5f, metallic: 0.05, roughness: 0.65 }),
      castShadow: true,
      receiveShadow: true,
    });
    cover.position.set(NOTEBOOK_X, DESK_BOUNDS.topY + 0.004, NOTEBOOK_Z);
    this.root.addChild(cover);

    // Paper stack
    const stack = new Mesh3D({
      geometry: createBoxGeo(PAGE_W, 0.011, PAGE_D),
      material: new Material3D({ baseColor: 0xfefce8, metallic: 0.0, roughness: 0.92 }),
      castShadow: true,
      receiveShadow: true,
    });
    stack.position.set(NOTEBOOK_X + 0.004, DESK_BOUNDS.topY + 0.0135, NOTEBOOK_Z);
    this.root.addChild(stack);

    // Spiral rings on left spine
    const wireMat = new Material3D({ baseColor: 0x94a3b8, metallic: 0.85, roughness: 0.25 });
    const ringGeo = createCylinderGeo(0.011, 0.011, 0.004, 10, 'z', true);
    const ringCount = 14;
    for (let i = 0; i < ringCount; i++) {
      const rz = NOTEBOOK_Z - PAGE_D * 0.44 + (i / (ringCount - 1)) * PAGE_D * 0.88;
      const ring = new Mesh3D({ geometry: ringGeo, material: wireMat, castShadow: true });
      ring.position.set(NOTEBOOK_X - PAGE_W * 0.5 - 0.004, DESK_BOUNDS.topY + 0.017, rz);
      this.root.addChild(ring);
    }

    // Blue horizontal ruled lines on top page
    const ruledMat = new FlatMaterial({ baseColor: [0.58, 0.76, 0.94, 0.55], alphaMode: 'blend' });
    setPolygonOffset(ruledMat, -1);
    const ruledGeo = createBoxGeo(PAGE_W - 0.03, 0.0008, 0.0014);
    for (let i = 0; i < 16; i++) {
      const lz = NOTEBOOK_Z - PAGE_D * 0.42 + (i / 15) * PAGE_D * 0.84;
      const line = new Mesh3D({ geometry: ruledGeo, material: ruledMat, castShadow: false });
      line.position.set(NOTEBOOK_X + 0.004, PAGE_Y + 0.0005, lz);
      this.root.addChild(line);
    }

    // Pink-red vertical margin line
    const marginMat = new FlatMaterial({ baseColor: [0.92, 0.42, 0.45, 0.55], alphaMode: 'blend' });
    setPolygonOffset(marginMat, -1);
    const margin = new Mesh3D({
      geometry: createBoxGeo(0.0018, 0.0008, PAGE_D - 0.02),
      material: marginMat,
      castShadow: false,
    });
    margin.position.set(NOTEBOOK_X - PAGE_W * 0.34, PAGE_Y + 0.0006, NOTEBOOK_Z);
    this.root.addChild(margin);
  }

  private parkPenIdle(): void {
    this.penHolder.position.set(NOTEBOOK_X + PAGE_W * 0.38, PAGE_Y + 0.04, NOTEBOOK_Z + PAGE_D * 0.25);
  }

  setSubGame(subGame: PaperSubGame): void {
    this.subGame = subGame;
    this.resetGame();
  }

  setDotsGridSize(size: number): void {
    this.dotsGridSize = Math.max(3, Math.min(5, size));
    this.resetGame();
  }

  resetGame(): void {
    this.clearLayer(this.gridLayer);
    this.clearLayer(this.marksLayer);
    this.activeStroke = null;
    this.hoverMesh.visible = false;
    this.currentTurn = 1;
    this.p1Score = 0;
    this.p2Score = 0;
    this.gameOver = false;
    this.winner = 0;
    this.aiDelayTimer = 0.5;
    this.parkPenIdle();

    if (this.subGame === 'dots-and-boxes') {
      const n = this.dotsGridSize;
      this.hEdges = Array.from({ length: n }, () => Array(n - 1).fill(0));
      this.vEdges = Array.from({ length: n - 1 }, () => Array(n).fill(0));
      this.boxes = Array.from({ length: n - 1 }, () => Array(n - 1).fill(0));
      this.buildDotsGridVisual();
    } else {
      this.tttBoard = Array(9).fill(0);
      this.buildTicTacToeGridVisual();
    }

    this.emitHud();
  }

  private clearLayer(layer: Container3D): void {
    while (layer.children.length > 0) {
      const c = layer.children[0];
      layer.removeChild(c);
      destroyNode(c);
    }
  }

  private getDotsLayout() {
    const n = this.dotsGridSize;
    const span = 0.26;
    const step = span / (n - 1);
    const startX = NOTEBOOK_X + 0.015 - span * 0.5;
    const startZ = NOTEBOOK_Z - span * 0.5;
    return { n, span, step, startX, startZ };
  }

  private getTTTLayout() {
    const cell = 0.092;
    const cx = NOTEBOOK_X + 0.015;
    const cz = NOTEBOOK_Z;
    return { cell, cx, cz };
  }

  private buildDotsGridVisual(): void {
    const { n, step, startX, startZ } = this.getDotsLayout();
    const dotMat = new FlatMaterial({ baseColor: [0.12, 0.16, 0.26, 1], alphaMode: 'blend' });
    setPolygonOffset(dotMat, -2);
    const dotGeo = createDiscGeo(0, 0.0068, 16);

    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const dot = new Mesh3D({ geometry: dotGeo, material: dotMat, castShadow: false });
        dot.position.set(startX + c * step, PAGE_Y + 0.0012, startZ + r * step);
        this.gridLayer.addChild(dot);
      }
    }
  }

  private buildTicTacToeGridVisual(): void {
    const { cell, cx, cz } = this.getTTTLayout();
    const total = cell * 3;
    for (const offset of [-cell * 0.5, cell * 0.5]) {
      this.addStaticInkLine(cx + offset, cz - total * 0.5, cx + offset, cz + total * 0.5, GRID_INK, 0.0055);
      this.addStaticInkLine(cx - total * 0.5, cz + offset, cx + total * 0.5, cz + offset, GRID_INK, 0.0055);
    }
  }

  private addStaticInkLine(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    color: [number, number, number, number],
    thickness: number,
  ): void {
    const mesh = this.createInkLineMesh(x0, z0, x1, z1, color, thickness);
    this.gridLayer.addChild(mesh);
  }

  private createInkLineMesh(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    color: [number, number, number, number],
    thickness: number,
  ): Mesh3D {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz) || 0.001;
    const mat = new FlatMaterial({ baseColor: color, alphaMode: 'blend' });
    setPolygonOffset(mat, -3);
    const mesh = new Mesh3D({
      geometry: createBoxGeo(thickness, 0.0015, len),
      material: mat,
      castShadow: false,
    });
    mesh.position.set((x0 + x1) * 0.5, PAGE_Y + 0.0016, (z0 + z1) * 0.5);
    mesh.rotation.set(0, Math.atan2(dx, dz), 0);
    return mesh;
  }

  onPointerMove(clientX: number, clientY: number): void {
    if (this.gameOver || this.activeStroke || (this.isSinglePlayer && this.currentTurn === 2)) {
      this.hoverMesh.visible = false;
      return;
    }

    const hit = this.scene.screenToPlaneXZ(clientX, clientY, PAGE_Y);
    if (!hit) {
      this.hoverMesh.visible = false;
      return;
    }

    if (this.subGame === 'dots-and-boxes') {
      const edge = this.pickDotsEdge(hit.x, hit.z);
      if (!edge) {
        this.hoverMesh.visible = false;
        return;
      }
      const { step, startX, startZ } = this.getDotsLayout();
      this.hoverMesh.visible = true;
      if (edge.type === 'h') {
        this.hoverMesh.position.set(startX + (edge.c + 0.5) * step, PAGE_Y + 0.0015, startZ + edge.r * step);
        this.hoverMesh.scale.set(step * 0.88, 1, 0.01);
      } else {
        this.hoverMesh.position.set(startX + edge.c * step, PAGE_Y + 0.0015, startZ + (edge.r + 0.5) * step);
        this.hoverMesh.scale.set(0.01, 1, step * 0.88);
      }
    } else {
      const idx = this.pickTTTCell(hit.x, hit.z);
      if (idx === -1 || this.tttBoard[idx] !== 0) {
        this.hoverMesh.visible = false;
        return;
      }
      const { cell, cx, cz } = this.getTTTLayout();
      const r = Math.floor(idx / 3);
      const c = idx % 3;
      this.hoverMesh.visible = true;
      this.hoverMesh.position.set(cx + (c - 1) * cell, PAGE_Y + 0.0015, cz + (r - 1) * cell);
      this.hoverMesh.scale.set(cell * 0.78, 1, cell * 0.78);
    }
  }

  onPointerDown(clientX: number, clientY: number): void {
    if (this.gameOver || this.activeStroke) return;
    if (this.isSinglePlayer && this.currentTurn === 2) return;

    const hit = this.scene.screenToPlaneXZ(clientX, clientY, PAGE_Y);
    if (!hit) return;

    if (this.subGame === 'dots-and-boxes') {
      const edge = this.pickDotsEdge(hit.x, hit.z);
      if (edge) {
        this.playDotsEdge(edge.type, edge.r, edge.c);
      }
    } else {
      const idx = this.pickTTTCell(hit.x, hit.z);
      if (idx !== -1 && this.tttBoard[idx] === 0) {
        this.playTTTMove(idx);
      }
    }
  }

  private pickDotsEdge(x: number, z: number): { type: 'h' | 'v'; r: number; c: number } | null {
    const { n, step, startX, startZ } = this.getDotsLayout();
    let best: { type: 'h' | 'v'; r: number; c: number; dist: number } | null = null;
    const threshold = step * 0.42;

    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n - 1; c++) {
        if (this.hEdges[r][c] !== 0) continue;
        const ex = startX + (c + 0.5) * step;
        const ez = startZ + r * step;
        const d = Math.hypot(x - ex, z - ez);
        if (d < threshold && (!best || d < best.dist)) {
          best = { type: 'h', r, c, dist: d };
        }
      }
    }

    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n; c++) {
        if (this.vEdges[r][c] !== 0) continue;
        const ex = startX + c * step;
        const ez = startZ + (r + 0.5) * step;
        const d = Math.hypot(x - ex, z - ez);
        if (d < threshold && (!best || d < best.dist)) {
          best = { type: 'v', r, c, dist: d };
        }
      }
    }

    return best ? { type: best.type, r: best.r, c: best.c } : null;
  }

  private pickTTTCell(x: number, z: number): number {
    const { cell, cx, cz } = this.getTTTLayout();
    const col = Math.floor((x - (cx - cell * 1.5)) / cell);
    const row = Math.floor((z - (cz - cell * 1.5)) / cell);
    if (col < 0 || col > 2 || row < 0 || row > 2) return -1;
    return row * 3 + col;
  }

  private playDotsEdge(type: 'h' | 'v', r: number, c: number): void {
    const player = this.currentTurn;
    if (type === 'h') {
      this.hEdges[r][c] = player;
    } else {
      this.vEdges[r][c] = player;
    }

    this.hoverMesh.visible = false;
    const { step, startX, startZ } = this.getDotsLayout();
    const x0 = startX + c * step;
    const z0 = startZ + r * step;
    const x1 = type === 'h' ? x0 + step : x0;
    const z1 = type === 'v' ? z0 + step : z0;

    SchoolAudio.playScribble();
    this.startStroke(
      [{ x0, z0, x1, z1 }],
      player === 1 ? P1_INK : P2_INK,
      0.006,
      () => {
        const claimed = this.checkClaimedBoxes(player);
        if (claimed > 0) {
          SchoolAudio.playBoxClaim();
        }
        const totalBoxes = (this.dotsGridSize - 1) * (this.dotsGridSize - 1);
        if (this.p1Score + this.p2Score >= totalBoxes) {
          this.gameOver = true;
          this.winner = this.p1Score > this.p2Score ? 1 : this.p2Score > this.p1Score ? 2 : 0;
          SchoolAudio.playVictory();
          this.onMatchEnd?.(this.winner);
        } else if (claimed === 0) {
          this.currentTurn = player === 1 ? 2 : 1;
        }
        this.aiDelayTimer = 0.55;
        this.emitHud();
      },
    );
  }

  private checkClaimedBoxes(player: 1 | 2): number {
    const n = this.dotsGridSize - 1;
    const { step, startX, startZ } = this.getDotsLayout();
    let count = 0;

    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (this.boxes[r][c] !== 0) continue;
        if (
          this.hEdges[r][c] !== 0 &&
          this.hEdges[r + 1][c] !== 0 &&
          this.vEdges[r][c] !== 0 &&
          this.vEdges[r][c + 1] !== 0
        ) {
          this.boxes[r][c] = player;
          count++;
          if (player === 1) this.p1Score++;
          else this.p2Score++;

          // Fill claimed box on 3D notebook page
          const fillMat = new FlatMaterial({
            baseColor: player === 1 ? P1_FILL : P2_FILL,
            alphaMode: 'blend',
          });
          setPolygonOffset(fillMat, -2);
          const fill = new Mesh3D({
            geometry: createBoxGeo(step * 0.84, 0.001, step * 0.84),
            material: fillMat,
            castShadow: false,
          });
          fill.position.set(startX + (c + 0.5) * step, PAGE_Y + 0.0013, startZ + (r + 0.5) * step);
          this.marksLayer.addChild(fill);
        }
      }
    }
    return count;
  }

  private playTTTMove(idx: number): void {
    const player = this.currentTurn;
    this.tttBoard[idx] = player;
    this.hoverMesh.visible = false;

    const { cell, cx, cz } = this.getTTTLayout();
    const r = Math.floor(idx / 3);
    const c = idx % 3;
    const mx = cx + (c - 1) * cell;
    const mz = cz + (r - 1) * cell;
    const rad = cell * 0.3;

    const segments: Array<{ x0: number; z0: number; x1: number; z1: number }> = [];
    if (player === 1) {
      // Handwritten X: two diagonal strokes
      segments.push({ x0: mx - rad, z0: mz - rad, x1: mx + rad, z1: mz + rad });
      segments.push({ x0: mx + rad, z0: mz - rad, x1: mx - rad, z1: mz + rad });
    } else {
      // Handwritten O: 10-segment loop
      const steps = 10;
      for (let i = 0; i < steps; i++) {
        const a0 = (i / steps) * Math.PI * 2;
        const a1 = ((i + 1) / steps) * Math.PI * 2;
        segments.push({
          x0: mx + Math.cos(a0) * rad,
          z0: mz + Math.sin(a0) * rad,
          x1: mx + Math.cos(a1) * rad,
          z1: mz + Math.sin(a1) * rad,
        });
      }
    }

    SchoolAudio.playScribble();
    this.startStroke(segments, player === 1 ? P1_INK : P2_INK, 0.0065, () => {
      const winLine = this.findTTTWinLine();
      if (winLine) {
        const w = this.tttBoard[winLine[0]] as 1 | 2;
        this.gameOver = true;
        this.winner = w;
        if (w === 1) this.p1Score++;
        else this.p2Score++;

        // Strike-through line
        const r0 = Math.floor(winLine[0] / 3);
        const c0 = winLine[0] % 3;
        const r2 = Math.floor(winLine[2] / 3);
        const c2 = winLine[2] % 3;
        const sx0 = cx + (c0 - 1) * cell;
        const sz0 = cz + (r0 - 1) * cell;
        const sx1 = cx + (c2 - 1) * cell;
        const sz1 = cz + (r2 - 1) * cell;
        const strike = this.createInkLineMesh(sx0, sz0, sx1, sz1, w === 1 ? P1_INK : P2_INK, 0.008);
        strike.position.y = PAGE_Y + 0.0022;
        this.marksLayer.addChild(strike);

        SchoolAudio.playVictory();
        this.onMatchEnd?.(w);
      } else if (this.tttBoard.every((cellVal) => cellVal !== 0)) {
        this.gameOver = true;
        this.winner = 0;
        this.onMatchEnd?.(0);
      } else {
        this.currentTurn = player === 1 ? 2 : 1;
      }
      this.aiDelayTimer = 0.55;
      this.emitHud();
    });
  }

  private startStroke(
    segments: Array<{ x0: number; z0: number; x1: number; z1: number }>,
    color: [number, number, number, number],
    thickness: number,
    onComplete: () => void,
  ): void {
    this.activeStroke = {
      segments,
      segIndex: 0,
      segProgress: 0,
      color,
      thickness,
      activeMesh: null,
      onComplete,
    };
    this.emitHud();
  }

  update(dt: number): void {
    if (this.activeStroke) {
      const s = this.activeStroke;
      const seg = s.segments[s.segIndex];
      const speed = s.segments.length > 2 ? 18.0 : 4.2; // Faster per segment for O loop
      s.segProgress = Math.min(1, s.segProgress + dt * speed);

      const curX = seg.x0 + (seg.x1 - seg.x0) * s.segProgress;
      const curZ = seg.z0 + (seg.z1 - seg.z0) * s.segProgress;

      // Move 3D pen nib directly along the paper!
      this.penHolder.position.set(curX, PAGE_Y + 0.002, curZ);

      if (s.activeMesh) {
        this.marksLayer.removeChild(s.activeMesh);
        destroyNode(s.activeMesh);
      }
      s.activeMesh = this.createInkLineMesh(seg.x0, seg.z0, curX, curZ, s.color, s.thickness);
      this.marksLayer.addChild(s.activeMesh);

      if (s.segProgress >= 1) {
        s.segIndex++;
        s.segProgress = 0;
        s.activeMesh = null;
        if (s.segIndex >= s.segments.length) {
          const done = s.onComplete;
          this.activeStroke = null;
          this.parkPenIdle();
          done();
        }
      }
      return;
    }

    // AI Turn
    if (!this.gameOver && this.isSinglePlayer && this.currentTurn === 2) {
      this.aiDelayTimer -= dt;
      if (this.aiDelayTimer <= 0) {
        if (this.subGame === 'dots-and-boxes') {
          const move = this.chooseBestDotsEdge();
          if (move) this.playDotsEdge(move.type, move.r, move.c);
        } else {
          const idx = this.chooseBestTTTMove();
          if (idx !== -1) this.playTTTMove(idx);
        }
      }
    }
  }

  private countBoxSides(r: number, c: number): number {
    return (
      (this.hEdges[r][c] ? 1 : 0) +
      (this.hEdges[r + 1][c] ? 1 : 0) +
      (this.vEdges[r][c] ? 1 : 0) +
      (this.vEdges[r][c + 1] ? 1 : 0)
    );
  }

  private chooseBestDotsEdge(): { type: 'h' | 'v'; r: number; c: number } | null {
    const n = this.dotsGridSize;
    const candidates: Array<{ type: 'h' | 'v'; r: number; c: number; completes: number; createsThree: boolean }> = [];

    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n - 1; c++) {
        if (this.hEdges[r][c] !== 0) continue;
        let completes = 0;
        let createsThree = false;
        if (r > 0) {
          const s = this.countBoxSides(r - 1, c);
          if (s === 3) completes++;
          if (s === 2) createsThree = true;
        }
        if (r < n - 1) {
          const s = this.countBoxSides(r, c);
          if (s === 3) completes++;
          if (s === 2) createsThree = true;
        }
        candidates.push({ type: 'h', r, c, completes, createsThree });
      }
    }

    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n; c++) {
        if (this.vEdges[r][c] !== 0) continue;
        let completes = 0;
        let createsThree = false;
        if (c > 0) {
          const s = this.countBoxSides(r, c - 1);
          if (s === 3) completes++;
          if (s === 2) createsThree = true;
        }
        if (c < n - 1) {
          const s = this.countBoxSides(r, c);
          if (s === 3) completes++;
          if (s === 2) createsThree = true;
        }
        candidates.push({ type: 'v', r, c, completes, createsThree });
      }
    }

    if (candidates.length === 0) return null;

    // 1. Complete a box immediately if possible
    const winners = candidates.filter((m) => m.completes > 0);
    if (winners.length > 0) {
      return winners[Math.floor(Math.random() * winners.length)];
    }

    // 2. Pick safe edges that don't give away a box
    const safe = candidates.filter((m) => !m.createsThree);
    if (safe.length > 0) {
      return safe[Math.floor(Math.random() * safe.length)];
    }

    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  private findTTTWinLine(board: Array<0 | 1 | 2> = this.tttBoard): [number, number, number] | null {
    const lines: Array<[number, number, number]> = [
      [0, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
      [0, 3, 6],
      [1, 4, 7],
      [2, 5, 8],
      [0, 4, 8],
      [2, 4, 6],
    ];
    for (const line of lines) {
      const a = board[line[0]];
      if (a !== 0 && a === board[line[1]] && a === board[line[2]]) {
        return line;
      }
    }
    return null;
  }

  private chooseBestTTTMove(): number {
    const empty = this.tttBoard
      .map((v, i) => (v === 0 ? i : -1))
      .filter((i) => i !== -1);
    if (empty.length === 0) return -1;

    // 1. Win immediately
    for (const idx of empty) {
      this.tttBoard[idx] = 2;
      const win = this.findTTTWinLine();
      this.tttBoard[idx] = 0;
      if (win) return idx;
    }

    // 2. Block player win
    for (const idx of empty) {
      this.tttBoard[idx] = 1;
      const win = this.findTTTWinLine();
      this.tttBoard[idx] = 0;
      if (win) return idx;
    }

    // 3. Center, corners, then sides
    if (this.tttBoard[4] === 0) return 4;
    const corners = [0, 2, 6, 8].filter((i) => this.tttBoard[i] === 0);
    if (corners.length > 0) return corners[Math.floor(Math.random() * corners.length)];
    return empty[Math.floor(Math.random() * empty.length)];
  }

  private emitHud(): void {
    const opp = this.isSinglePlayer ? 'Classmate AI' : 'Player 2';
    let statusText = '';
    if (this.gameOver) {
      if (this.winner === 1) statusText = 'Player 1 wins on the notebook!';
      else if (this.winner === 2) statusText = `${opp} wins on the notebook!`;
      else statusText = 'Draw! Clean tie on the page!';
    } else if (this.activeStroke) {
      statusText = 'Drawing ink stroke...';
    } else if (this.subGame === 'dots-and-boxes') {
      statusText =
        this.currentTurn === 1
          ? 'Player 1 (Blue Ink): Click between two dots'
          : this.isSinglePlayer
            ? 'Classmate AI is thinking...'
            : 'Player 2 (Red Ink): Click between two dots';
    } else {
      statusText =
        this.currentTurn === 1
          ? 'Player 1 (X): Tap a square to draw'
          : this.isSinglePlayer
            ? 'Classmate AI (O) is drawing...'
            : 'Player 2 (O): Tap a square to draw';
    }

    this.onHudUpdate({
      subGame: this.subGame,
      dotsGridSize: this.dotsGridSize,
      currentTurn: this.currentTurn,
      p1Score: this.p1Score,
      p2Score: this.p2Score,
      isAnimatingStroke: Boolean(this.activeStroke),
      gameOver: this.gameOver,
      winner: this.winner,
      statusText,
    });
  }

  destroy(): void {
    this.scene.arenaRoot.removeChild(this.root);
    destroyNode(this.root);
  }
}
