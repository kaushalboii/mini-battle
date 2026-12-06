import { Geometry3D } from '@pixi/3d';
import { Buffer as PixiBuffer, BufferUsage } from 'pixi.js';

export function destroyNode(node: unknown): void {
  const obj = node as { destroy?: (opts?: { children?: boolean }) => void } | null | undefined;
  obj?.destroy?.({ children: true });
}

export function setPolygonOffset(material: unknown, offset: number): void {
  const mat = material as { state?: { polygonOffset?: number } } | null | undefined;
  if (mat?.state) {
    mat.state.polygonOffset = offset;
  }
}

function buildGeometry(positions: number[], normals: number[], uvs: number[]): Geometry3D {
  const posArr = new Float32Array(positions);
  const normArr = new Float32Array(normals);
  const uvArr = new Float32Array(uvs);

  const posBuf = new PixiBuffer({
    data: posArr,
    usage: BufferUsage.VERTEX | BufferUsage.COPY_DST,
  });
  const normBuf = new PixiBuffer({
    data: normArr,
    usage: BufferUsage.VERTEX | BufferUsage.COPY_DST,
  });
  const uvBuf = new PixiBuffer({
    data: uvArr,
    usage: BufferUsage.VERTEX | BufferUsage.COPY_DST,
  });

  return new Geometry3D({
    attributes: {
      aPosition: { buffer: posBuf, format: 'float32x3', stride: 12, offset: 0 },
      aNormal: { buffer: normBuf, format: 'float32x3', stride: 12, offset: 0 },
      aUV: { buffer: uvBuf, format: 'float32x2', stride: 8, offset: 0 },
    },
    topology: 'triangle-list',
  });
}

function pushTri(
  pos: number[],
  norm: number[],
  uv: number[],
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  n0: [number, number, number],
  n1: [number, number, number],
  n2: [number, number, number],
  uv0: [number, number] = [0, 0],
  uv1: [number, number] = [1, 0],
  uv2: [number, number] = [1, 1],
): void {
  pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
  norm.push(n0[0], n0[1], n0[2], n1[0], n1[1], n1[2], n2[0], n2[1], n2[2]);
  uv.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1]);
}

function pushQuad(
  pos: number[],
  norm: number[],
  uv: number[],
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number],
  n: [number, number, number],
): void {
  pushTri(pos, norm, uv, p0, p1, p2, n, n, n, [0, 0], [1, 0], [1, 1]);
  pushTri(pos, norm, uv, p0, p2, p3, n, n, n, [0, 0], [1, 1], [0, 1]);
}

export function createBoxGeo(width: number, height: number, depth: number): Geometry3D {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const hd = depth * 0.5;
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];

  // +Y top
  pushQuad(pos, norm, uv, [-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd], [-hw, hh, -hd], [0, 1, 0]);
  // -Y bottom
  pushQuad(pos, norm, uv, [-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd], [0, -1, 0]);
  // +Z front
  pushQuad(pos, norm, uv, [-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd], [0, 0, 1]);
  // -Z back
  pushQuad(pos, norm, uv, [hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd], [0, 0, -1]);
  // +X right
  pushQuad(pos, norm, uv, [hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd], [1, 0, 0]);
  // -X left
  pushQuad(pos, norm, uv, [-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd], [-1, 0, 0]);

  return buildGeometry(pos, norm, uv);
}

/**
 * Smooth UV-mapped 3D sphere for Ball Guys, tree foliage, lamps, and globes.
 */
export function createSphereGeo(radius: number, widthSegs = 20, heightSegs = 14): Geometry3D {
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];

  const pt = (u: number, v: number): { p: [number, number, number]; n: [number, number, number] } => {
    const phi = u * Math.PI * 2;
    const theta = v * Math.PI;
    const nx = -Math.cos(phi) * Math.sin(theta);
    const ny = Math.cos(theta);
    const nz = Math.sin(phi) * Math.sin(theta);
    return {
      p: [nx * radius, ny * radius, nz * radius],
      n: [nx, ny, nz],
    };
  };

  for (let y = 0; y < heightSegs; y++) {
    const v0 = y / heightSegs;
    const v1 = (y + 1) / heightSegs;
    for (let x = 0; x < widthSegs; x++) {
      const u0 = x / widthSegs;
      const u1 = (x + 1) / widthSegs;

      const a = pt(u0, v0);
      const b = pt(u1, v0);
      const c = pt(u1, v1);
      const d = pt(u0, v1);

      if (y > 0) {
        pushTri(pos, norm, uv, a.p, d.p, b.p, a.n, d.n, b.n, [u0, v0], [u0, v1], [u1, v0]);
      }
      if (y < heightSegs - 1) {
        pushTri(pos, norm, uv, b.p, d.p, c.p, b.n, d.n, c.n, [u1, v0], [u0, v1], [u1, v1]);
      }
    }
  }

  return buildGeometry(pos, norm, uv);
}

/**
 * Triangular pitched gable roof along the Z axis (ridge runs along Z).
 */
export function createRoofPrismGeo(width: number, height: number, depth: number): Geometry3D {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];

  const slopeLen = Math.hypot(hw, height) || 1;
  const nL: [number, number, number] = [-height / slopeLen, hw / slopeLen, 0];
  const nR: [number, number, number] = [height / slopeLen, hw / slopeLen, 0];

  // Left slope
  pushQuad(pos, norm, uv, [-hw, 0, hd], [0, height, hd], [0, height, -hd], [-hw, 0, -hd], nL);
  // Right slope
  pushQuad(pos, norm, uv, [0, height, hd], [hw, 0, hd], [hw, 0, -hd], [0, height, -hd], nR);
  // Bottom
  pushQuad(pos, norm, uv, [-hw, 0, -hd], [hw, 0, -hd], [hw, 0, hd], [-hw, 0, hd], [0, -1, 0]);
  // Front gable (+Z)
  pushTri(pos, norm, uv, [-hw, 0, hd], [hw, 0, hd], [0, height, hd], [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0], [1, 0], [0.5, 1]);
  // Back gable (-Z)
  pushTri(pos, norm, uv, [hw, 0, -hd], [-hw, 0, -hd], [0, height, -hd], [0, 0, -1], [0, 0, -1], [0, 0, -1], [0, 0], [1, 0], [0.5, 1]);

  return buildGeometry(pos, norm, uv);
}

/**
 * Creates a cylinder or frustum/cone aligned along the Z axis (default) or Y axis.
 * When axis === 'z', +Z is top/front and -Z is bottom/back.
 */
export function createCylinderGeo(
  radiusTop: number,
  radiusBottom: number,
  length: number,
  segments = 16,
  axis: 'y' | 'z' = 'z',
  capped = true,
  flatFaceted = false,
): Geometry3D {
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const half = length * 0.5;

  const mapPt = (x: number, y: number, along: number): [number, number, number] =>
    axis === 'z' ? [x, y, along] : [x, along, y];

  const mapNorm = (nx: number, ny: number, nAlong: number): [number, number, number] => {
    const len = Math.hypot(nx, ny, nAlong) || 1;
    const vx = nx / len;
    const vy = ny / len;
    const vz = nAlong / len;
    return axis === 'z' ? [vx, vy, vz] : [vx, vz, vy];
  };

  const slope = (radiusBottom - radiusTop) / (length || 1);

  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const aMid = (a0 + a1) * 0.5;

    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);
    const cM = Math.cos(aMid);
    const sM = Math.sin(aMid);

    const b0 = mapPt(c0 * radiusBottom, s0 * radiusBottom, -half);
    const b1 = mapPt(c1 * radiusBottom, s1 * radiusBottom, -half);
    const t0 = mapPt(c0 * radiusTop, s0 * radiusTop, half);
    const t1 = mapPt(c1 * radiusTop, s1 * radiusTop, half);

    const n0 = flatFaceted ? mapNorm(cM, sM, slope) : mapNorm(c0, s0, slope);
    const n1 = flatFaceted ? mapNorm(cM, sM, slope) : mapNorm(c1, s1, slope);

    const u0 = i / segments;
    const u1 = (i + 1) / segments;

    // Ensure CCW outward winding
    if (axis === 'z') {
      pushTri(pos, norm, uv, b0, b1, t1, n0, n1, n1, [u0, 0], [u1, 0], [u1, 1]);
      pushTri(pos, norm, uv, b0, t1, t0, n0, n1, n0, [u0, 0], [u1, 1], [u0, 1]);
    } else {
      pushTri(pos, norm, uv, b0, t1, b1, n0, n1, n1, [u0, 0], [u1, 1], [u1, 0]);
      pushTri(pos, norm, uv, b0, t0, t1, n0, n0, n1, [u0, 0], [u0, 1], [u1, 1]);
    }

    if (capped) {
      if (radiusTop > 0.0001) {
        const tc = mapPt(0, 0, half);
        const tn = mapNorm(0, 0, 1);
        if (axis === 'z') {
          pushTri(pos, norm, uv, tc, t0, t1, tn, tn, tn);
        } else {
          pushTri(pos, norm, uv, tc, t1, t0, tn, tn, tn);
        }
      }
      if (radiusBottom > 0.0001) {
        const bc = mapPt(0, 0, -half);
        const bn = mapNorm(0, 0, -1);
        if (axis === 'z') {
          pushTri(pos, norm, uv, bc, b1, b0, bn, bn, bn);
        } else {
          pushTri(pos, norm, uv, bc, b0, b1, bn, bn, bn);
        }
      }
    }
  }

  return buildGeometry(pos, norm, uv);
}

/**
 * Smooth UV-mapped 3D sphere for Ball Guys, tree foliage, lamps, and globes.
 */
export function createSphereGeo(radius: number, widthSegs = 20, heightSegs = 14): Geometry3D {
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];

  const pt = (u: number, v: number): { p: [number, number, number]; n: [number, number, number] } => {
    const phi = u * Math.PI * 2;
    const theta = v * Math.PI;
    const nx = -Math.cos(phi) * Math.sin(theta);
    const ny = Math.cos(theta);
    const nz = Math.sin(phi) * Math.sin(theta);
    return {
      p: [nx * radius, ny * radius, nz * radius],
      n: [nx, ny, nz],
    };
  };

  for (let y = 0; y < heightSegs; y++) {
    const v0 = y / heightSegs;
    const v1 = (y + 1) / heightSegs;
    for (let x = 0; x < widthSegs; x++) {
      const u0 = x / widthSegs;
      const u1 = (x + 1) / widthSegs;

      const a = pt(u0, v0);
      const b = pt(u1, v0);
      const c = pt(u1, v1);
      const d = pt(u0, v1);

      if (y > 0) {
        pushTri(pos, norm, uv, a.p, d.p, b.p, a.n, d.n, b.n, [u0, v0], [u0, v1], [u1, v0]);
      }
      if (y < heightSegs - 1) {
        pushTri(pos, norm, uv, b.p, d.p, c.p, b.n, d.n, c.n, [u1, v0], [u0, v1], [u1, v1]);
      }
    }
  }

  return buildGeometry(pos, norm, uv);
}

/**
 * Triangular pitched gable roof along the Z axis (ridge runs along Z).
 */
export function createRoofPrismGeo(width: number, height: number, depth: number): Geometry3D {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];

  const slopeLen = Math.hypot(hw, height) || 1;
  const nL: [number, number, number] = [-height / slopeLen, hw / slopeLen, 0];
  const nR: [number, number, number] = [height / slopeLen, hw / slopeLen, 0];

  // Left slope
  pushQuad(pos, norm, uv, [-hw, 0, hd], [0, height, hd], [0, height, -hd], [-hw, 0, -hd], nL);
  // Right slope
  pushQuad(pos, norm, uv, [0, height, hd], [hw, 0, hd], [hw, 0, -hd], [0, height, -hd], nR);
  // Bottom
  pushQuad(pos, norm, uv, [-hw, 0, -hd], [hw, 0, -hd], [hw, 0, hd], [-hw, 0, hd], [0, -1, 0]);
  // Front gable (+Z)
  pushTri(pos, norm, uv, [-hw, 0, hd], [hw, 0, hd], [0, height, hd], [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0], [1, 0], [0.5, 1]);
  // Back gable (-Z)
  pushTri(pos, norm, uv, [hw, 0, -hd], [-hw, 0, -hd], [0, height, -hd], [0, 0, -1], [0, 0, -1], [0, 0, -1], [0, 0], [1, 0], [0.5, 1]);

  return buildGeometry(pos, norm, uv);
}

/**
 * Flat upward-facing circular ring/disc on the XZ plane (centered at Y=0).
 */
export function createDiscGeo(innerRadius: number, outerRadius: number, segments = 36): Geometry3D {
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const up: [number, number, number] = [0, 1, 0];

  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);

    const o0: [number, number, number] = [c0 * outerRadius, 0, s0 * outerRadius];
    const o1: [number, number, number] = [c1 * outerRadius, 0, s1 * outerRadius];

    if (innerRadius <= 0.0001) {
      pushTri(pos, norm, uv, [0, 0, 0], o1, o0, up, up, up);
    } else {
      const i0: [number, number, number] = [c0 * innerRadius, 0, s0 * innerRadius];
      const i1: [number, number, number] = [c1 * innerRadius, 0, s1 * innerRadius];
      pushTri(pos, norm, uv, i0, o1, o0, up, up, up);
      pushTri(pos, norm, uv, i0, i1, o1, up, up, up);
    }
  }

  return buildGeometry(pos, norm, uv);
}

/**
 * Smooth UV-mapped 3D sphere for Ball Guys, tree foliage, lamps, and globes.
 */
export function createSphereGeo(radius: number, widthSegs = 20, heightSegs = 14): Geometry3D {
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];

  const pt = (u: number, v: number): { p: [number, number, number]; n: [number, number, number] } => {
    const phi = u * Math.PI * 2;
    const theta = v * Math.PI;
    const nx = -Math.cos(phi) * Math.sin(theta);
    const ny = Math.cos(theta);
    const nz = Math.sin(phi) * Math.sin(theta);
    return {
      p: [nx * radius, ny * radius, nz * radius],
      n: [nx, ny, nz],
    };
  };

  for (let y = 0; y < heightSegs; y++) {
    const v0 = y / heightSegs;
    const v1 = (y + 1) / heightSegs;
    for (let x = 0; x < widthSegs; x++) {
      const u0 = x / widthSegs;
      const u1 = (x + 1) / widthSegs;

      const a = pt(u0, v0);
      const b = pt(u1, v0);
      const c = pt(u1, v1);
      const d = pt(u0, v1);

      if (y > 0) {
        pushTri(pos, norm, uv, a.p, d.p, b.p, a.n, d.n, b.n, [u0, v0], [u0, v1], [u1, v0]);
      }
      if (y < heightSegs - 1) {
        pushTri(pos, norm, uv, b.p, d.p, c.p, b.n, d.n, c.n, [u1, v0], [u0, v1], [u1, v1]);
      }
    }
  }

  return buildGeometry(pos, norm, uv);
}

/**
 * Triangular pitched gable roof along the Z axis (ridge runs along Z).
 */
export function createRoofPrismGeo(width: number, height: number, depth: number): Geometry3D {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];

  const slopeLen = Math.hypot(hw, height) || 1;
  const nL: [number, number, number] = [-height / slopeLen, hw / slopeLen, 0];
  const nR: [number, number, number] = [height / slopeLen, hw / slopeLen, 0];

  // Left slope
  pushQuad(pos, norm, uv, [-hw, 0, hd], [0, height, hd], [0, height, -hd], [-hw, 0, -hd], nL);
  // Right slope
  pushQuad(pos, norm, uv, [0, height, hd], [hw, 0, hd], [hw, 0, -hd], [0, height, -hd], nR);
  // Bottom
  pushQuad(pos, norm, uv, [-hw, 0, -hd], [hw, 0, -hd], [hw, 0, hd], [-hw, 0, hd], [0, -1, 0]);
  // Front gable (+Z)
  pushTri(pos, norm, uv, [-hw, 0, hd], [hw, 0, hd], [0, height, hd], [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0], [1, 0], [0.5, 1]);
  // Back gable (-Z)
  pushTri(pos, norm, uv, [hw, 0, -hd], [-hw, 0, -hd], [0, height, -hd], [0, 0, -1], [0, 0, -1], [0, 0, -1], [0, 0], [1, 0], [0.5, 1]);

  return buildGeometry(pos, norm, uv);
}
