import { Container3D, DirectionalLight, Model3D, Vector3, View3D } from '@pixi/3d';
import { Application, Assets } from 'pixi.js';
import { rendererPreference } from '../../racing/engine/getPreference';
import { CameraAngle, MiniGameId } from '../types';
import { destroyNode } from './ProceduralGeo';

export const DESK_BOUNDS = {
  centerX: 3.07,
  centerZ: -3.78,
  minX: 2.24,
  maxX: 3.90,
  minZ: -4.30,
  maxZ: -3.26,
  topY: 1.188,
  floorY: 0.0,
} as const;

export interface CameraPose {
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
}

export class ClassroomScene {
  app: Application;
  view3d: View3D;
  classroom: Model3D;
  arenaRoot: Container3D;
  canvas: HTMLCanvasElement;

  private sunLight: DirectionalLight;
  private fillLight: DirectionalLight;

  private camPos = new Vector3(3.07, 2.05, -4.65);
  private camLook = new Vector3(3.07, 1.19, -3.76);
  private camFov = 46;

  private targetPose: CameraPose = {
    pos: [3.07, 2.05, -4.65],
    look: [3.07, 1.19, -3.76],
    fov: 46,
  };

  private swayPhase = 0;
  private isMenuSway = true;

  private constructor(
    app: Application,
    view3d: View3D,
    classroom: Model3D,
    sunLight: DirectionalLight,
    fillLight: DirectionalLight,
    canvas: HTMLCanvasElement,
  ) {
    this.app = app;
    this.view3d = view3d;
    this.classroom = classroom;
    this.sunLight = sunLight;
    this.fillLight = fillLight;
    this.canvas = canvas;

    this.arenaRoot = new Container3D();
    this.view3d.root.addChild(this.arenaRoot);
  }

  static async create(
    canvas: HTMLCanvasElement,
    onProgress?: (progress: number, label: string) => void,
  ): Promise<ClassroomScene> {
    onProgress?.(0.1, 'Preparing classroom renderer...');
    const app = new Application();
    await app.init({
      canvas,
      resizeTo: window,
      preference: rendererPreference,
      backgroundColor: 0xdbe6ef,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });

    onProgress?.(0.35, 'Loading 3D school classroom...');
    const gltf = await Assets.load('./models/school_classroom.glb');

    onProgress?.(0.8, 'Setting up school desk...');
    const view3d = new View3D({
      autoResize: true,
      shadowQuality: 'medium',
      toneMapping: 'aces',
      exposure: 1.08,
      environment: {
        skyColor: 0xfff5e4,
        groundColor: 0x6b4f35,
        intensity: 1.15,
      },
      background: 0xdce7f0,
    });
    app.stage.addChild(view3d);

    const classroom = new Model3D(gltf);
    view3d.root.addChild(classroom);

    // Clear blocking items from Desk.005 so the wooden desk surface is playable
    const propsToHide = ['book-1.005', 'book-2.005', 'notebook.005', 'Pencil.005'];
    for (const name of propsToHide) {
      const node = classroom.getChildByLabel(name, true) as { visible?: boolean } | null | undefined;
      if (node) {
        node.visible = false;
      }
    }

    // Warm sunlight streaming from the classroom windows (+X side)
    const sunLight = new DirectionalLight({
      color: 0xfff1d6,
      intensity: 2.35,
      castShadow: true,
      shadow: {
        bias: 0.0005,
        normalBias: 0.02,
        maxDistance: 10,
        cascades: 2,
        lambda: 0.6,
      },
    });
    sunLight.position.set(6.5, 4.6, -2.5);
    sunLight.lookAt({ x: DESK_BOUNDS.centerX, y: DESK_BOUNDS.topY, z: DESK_BOUNDS.centerZ });
    view3d.root.addChild(sunLight);

    // Soft warm ceiling/room fill light
    const fillLight = new DirectionalLight({
      color: 0xdbeafe,
      intensity: 0.85,
      castShadow: false,
    });
    fillLight.position.set(-1.0, 4.2, -5.8);
    fillLight.lookAt({ x: DESK_BOUNDS.centerX, y: DESK_BOUNDS.topY, z: DESK_BOUNDS.centerZ });
    view3d.root.addChild(fillLight);

    const scene = new ClassroomScene(app, view3d, classroom, sunLight, fillLight, canvas);
    scene.applyCameraImmediately();
    onProgress?.(1.0, 'Classroom ready!');
    return scene;
  }

  setCameraForMode(mode: 'menu' | MiniGameId, angle: CameraAngle = 'bench'): void {
    this.isMenuSway = mode === 'menu';

    if (mode === 'menu') {
      this.targetPose = {
        pos: [2.42, 1.98, -4.62],
        look: [3.22, 1.24, -3.55],
        fov: 46,
      };
      return;
    }

    if (mode === 'pen-fight') {
      if (angle === 'top') {
        this.targetPose = {
          pos: [3.07, 2.52, -3.82],
          look: [3.07, DESK_BOUNDS.topY, -3.78],
          fov: 44,
        };
      } else if (angle === 'side') {
        this.targetPose = {
          pos: [1.96, 1.82, -4.35],
          look: [3.07, DESK_BOUNDS.topY, -3.78],
          fov: 44,
        };
      } else {
        this.targetPose = {
          pos: [3.07, 2.12, -4.72],
          look: [3.07, DESK_BOUNDS.topY, -3.72],
          fov: 46,
        };
      }
      return;
    }

    if (mode === 'pen-paper') {
      if (angle === 'top') {
        this.targetPose = {
          pos: [3.07, 1.96, -3.80],
          look: [3.07, DESK_BOUNDS.topY, -3.77],
          fov: 42,
        };
      } else if (angle === 'side') {
        this.targetPose = {
          pos: [2.52, 1.74, -4.18],
          look: [3.07, DESK_BOUNDS.topY, -3.77],
          fov: 42,
        };
      } else {
        this.targetPose = {
          pos: [3.07, 1.98, -4.24],
          look: [3.07, DESK_BOUNDS.topY, -3.76],
          fov: 42,
        };
      }
      return;
    }

    // pen-cap
    if (angle === 'top') {
      this.targetPose = {
        pos: [3.07, 2.48, -3.82],
        look: [3.07, DESK_BOUNDS.topY, -3.78],
        fov: 45,
      };
    } else if (angle === 'side') {
      this.targetPose = {
        pos: [3.07, 1.74, -4.78],
        look: [3.10, DESK_BOUNDS.topY, -3.78],
        fov: 45,
      };
    } else {
      this.targetPose = {
        pos: [1.56, 1.78, -3.78],
        look: [3.32, DESK_BOUNDS.topY + 0.02, -3.78],
        fov: 46,
      };
    }
  }

  private applyCameraImmediately(): void {
    this.camPos.set(...this.targetPose.pos);
    this.camLook.set(...this.targetPose.look);
    this.camFov = this.targetPose.fov;
    this.view3d.camera.position.copyFrom(this.camPos);
    this.view3d.camera.fov = this.camFov;
    this.view3d.camera.near = 0.05;
    this.view3d.camera.far = 60;
    this.view3d.camera.lookAt(this.camLook);
  }

  updateCamera(dt: number): void {
    this.swayPhase += dt * 0.45;
    const alpha = 1 - Math.exp(-dt * 6.5);

    let tx = this.targetPose.pos[0];
    let ty = this.targetPose.pos[1];
    let tz = this.targetPose.pos[2];

    if (this.isMenuSway) {
      tx += Math.sin(this.swayPhase) * 0.16;
      ty += Math.cos(this.swayPhase * 0.7) * 0.04;
      tz += Math.cos(this.swayPhase * 0.5) * 0.08;
    }

    this.camPos.x += (tx - this.camPos.x) * alpha;
    this.camPos.y += (ty - this.camPos.y) * alpha;
    this.camPos.z += (tz - this.camPos.z) * alpha;

    this.camLook.x += (this.targetPose.look[0] - this.camLook.x) * alpha;
    this.camLook.y += (this.targetPose.look[1] - this.camLook.y) * alpha;
    this.camLook.z += (this.targetPose.look[2] - this.camLook.z) * alpha;

    this.camFov += (this.targetPose.fov - this.camFov) * alpha;

    this.view3d.camera.position.copyFrom(this.camPos);
    this.view3d.camera.fov = this.camFov;
    this.view3d.camera.lookAt(this.camLook);
  }

  /**
   * Analytical ray-plane intersection from screen client coordinates to horizontal plane Y = planeY.
   * Uses the active perspective camera pose so pointer aiming & notebook clicks are exact in 3D space.
   */
  screenToPlaneXZ(
    clientX: number,
    clientY: number,
    planeY: number = DESK_BOUNDS.topY,
  ): { x: number; z: number } | null {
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

    // right = normalize(forward x up), where up = (0, 1, 0)
    let rx = -forwardZ;
    let ry = 0;
    let rz = forwardX;
    const rLen = Math.hypot(rx, ry, rz) || 1;
    rx /= rLen;
    rz /= rLen;

    // camUp = right x forward
    const ux = ry * forwardZ - rz * forwardY;
    const uy = rz * forwardX - rx * forwardZ;
    const uz = rx * forwardY - ry * forwardX;

    const halfH = Math.tan((this.camFov * Math.PI) / 360);
    const halfW = halfH * aspect;

    const dx = forwardX + rx * (ndcX * halfW) + ux * (ndcY * halfH);
    const dy = forwardY + ry * (ndcX * halfW) + uy * (ndcY * halfH);
    const dz = forwardZ + rz * (ndcX * halfW) + uz * (ndcY * halfH);

    if (Math.abs(dy) < 1e-5) return null;
    const t = (planeY - this.camPos.y) / dy;
    if (t <= 0) return null;

    return {
      x: this.camPos.x + dx * t,
      z: this.camPos.z + dz * t,
    };
  }

  clearArena(): void {
    while (this.arenaRoot.children.length > 0) {
      const child = this.arenaRoot.children[0];
      this.arenaRoot.removeChild(child);
      destroyNode(child);
    }
  }

  destroy(): void {
    this.clearArena();
    this.app.destroy(false, { children: true });
  }
}
