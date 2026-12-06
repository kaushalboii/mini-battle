import { Container3D, FlatMaterial, Material3D, Mesh3D } from '@pixi/3d';
import { CapSkinDef, PenSkinDef } from '../types';
import { createBoxGeo, createCylinderGeo, createDiscGeo, setPolygonOffset } from './ProceduralGeo';

/**
 * Builds a detailed 3D pen or pencil oriented along the Z axis:
 *   +Z = writing tip, -Z = tail/eraser/plug
 * Centered around (0, 0, 0) with radius `skin.radius`.
 */
export function buildPenModel(skin: PenSkinDef): Container3D {
  const root = new Container3D();
  const r = skin.radius;
  const L = skin.length;

  const isHex = skin.style === 'bic' || skin.style === 'pencil';
  const barrelSegs = isHex ? 6 : 16;

  const bodyMat = new Material3D({
    baseColor: skin.bodyColor,
    metallic: skin.style === 'fountain' ? 0.25 : 0.05,
    roughness: skin.style === 'pencil' ? 0.72 : skin.style === 'bic' ? 0.22 : 0.35,
  });

  const accentMat = new Material3D({
    baseColor: skin.accentColor,
    metallic: skin.style === 'fountain' || skin.style === 'gel' ? 0.65 : 0.1,
    roughness: skin.style === 'fountain' ? 0.22 : 0.35,
  });

  const tipMat = new Material3D({
    baseColor: skin.tipColor,
    metallic: skin.style === 'pencil' ? 0.05 : 0.8,
    roughness: skin.style === 'pencil' ? 0.85 : 0.22,
  });

  // Main barrel
  const barrelLen = L * 0.72;
  const barrel = new Mesh3D({
    geometry: createCylinderGeo(r, r, barrelLen, barrelSegs, 'z', true, isHex),
    material: bodyMat,
    castShadow: true,
    receiveShadow: true,
  });
  barrel.position.z = -L * 0.05;
  root.addChild(barrel);

  // Inner ink cartridge visible on BIC Cristal
  if (skin.style === 'bic') {
    const inkCore = new Mesh3D({
      geometry: createCylinderGeo(r * 0.34, r * 0.34, barrelLen * 0.92, 8, 'z', true),
      material: accentMat,
      castShadow: false,
    });
    inkCore.position.z = -L * 0.05;
    root.addChild(inkCore);

    // Tail plug
    const plug = new Mesh3D({
      geometry: createCylinderGeo(r * 0.98, r * 0.86, L * 0.07, 6, 'z', true, true),
      material: accentMat,
      castShadow: true,
    });
    plug.position.z = -L * 0.43;
    root.addChild(plug);
  }

  // Wooden pencil ferrule + pink eraser
  if (skin.style === 'pencil') {
    const ferruleMat = new Material3D({
      baseColor: 0xcbd5e1,
      metallic: 0.85,
      roughness: 0.25,
    });
    const ferrule = new Mesh3D({
      geometry: createCylinderGeo(r * 1.03, r * 1.03, L * 0.08, 14, 'z', true),
      material: ferruleMat,
      castShadow: true,
    });
    ferrule.position.z = -L * 0.44;
    root.addChild(ferrule);

    const eraser = new Mesh3D({
      geometry: createCylinderGeo(r * 0.96, r * 0.94, L * 0.075, 14, 'z', true),
      material: accentMat,
      castShadow: true,
    });
    eraser.position.z = -L * 0.505;
    root.addChild(eraser);
  }

  // Grip ring / metallic band for gel, fountain, marker
  if (skin.style === 'gel' || skin.style === 'fountain' || skin.style === 'marker') {
    const band = new Mesh3D({
      geometry: createCylinderGeo(r * 1.08, r * 1.08, L * 0.14, 16, 'z', true),
      material: accentMat,
      castShadow: true,
    });
    band.position.z = L * 0.21;
    root.addChild(band);

    // Pocket clip on side (+Y top)
    const clip = new Mesh3D({
      geometry: createBoxGeo(r * 0.36, r * 0.28, L * 0.28),
      material: accentMat,
      castShadow: true,
    });
    clip.position.set(0, r * 1.15, -L * 0.22);
    root.addChild(clip);
  }

  // Nose cone (wood shavings on pencil, plastic/metal cone on pens)
  const coneMat =
    skin.style === 'pencil'
      ? new Material3D({ baseColor: 0xfde68a, metallic: 0.0, roughness: 0.85 })
      : skin.style === 'bic'
        ? accentMat
        : bodyMat;

  const coneLen = L * 0.17;
  const cone = new Mesh3D({
    geometry: createCylinderGeo(r * 0.24, r * 0.98, coneLen, isHex ? 12 : 16, 'z', true),
    material: coneMat,
    castShadow: true,
  });
  cone.position.z = L * 0.38;
  root.addChild(cone);

  // Nib / graphite point
  const nibLen = L * 0.07;
  const nib = new Mesh3D({
    geometry: createCylinderGeo(0.0009, r * 0.24, nibLen, 10, 'z', true),
    material: tipMat,
    castShadow: true,
  });
  nib.position.z = L * 0.49;
  root.addChild(nib);

  return root;
}

/**
 * Builds a realistic 3D Pen Cap for the Pen Cap Challenge.
 * Oriented vertically/angled or lying flat with a pocket clip on top.
 */
export function buildPenCapModel(cap: CapSkinDef): Container3D {
  const root = new Container3D();
  const r = 0.0175;
  const len = 0.078;

  const mainMat = new Material3D({
    baseColor: cap.color,
    metallic: 0.12,
    roughness: 0.28,
  });

  const trimMat = new Material3D({
    baseColor: cap.trimColor,
    metallic: 0.45,
    roughness: 0.25,
  });

  // Main cap body (lying horizontally along Z)
  const body = new Mesh3D({
    geometry: createCylinderGeo(r * 0.82, r, len, 16, 'z', true),
    material: mainMat,
    castShadow: true,
    receiveShadow: true,
  });
  root.addChild(body);

  // Flared rim band
  const rim = new Mesh3D({
    geometry: createCylinderGeo(r * 1.12, r * 1.12, 0.012, 16, 'z', true),
    material: trimMat,
    castShadow: true,
  });
  rim.position.z = -len * 0.44;
  root.addChild(rim);

  // Rounded tip finial
  const finial = new Mesh3D({
    geometry: createCylinderGeo(r * 0.45, r * 0.82, 0.012, 16, 'z', true),
    material: trimMat,
    castShadow: true,
  });
  finial.position.z = len * 0.55;
  root.addChild(finial);

  // Pocket clip along +Y top
  const clip = new Mesh3D({
    geometry: createBoxGeo(0.008, 0.006, len * 0.82),
    material: trimMat,
    castShadow: true,
  });
  clip.position.set(0, r * 1.05, 0.002);
  root.addChild(clip);

  return root;
}

/**
 * Builds a 3D wooden school ruler obstacle for higher Pen Fight levels.
 */
export function buildRulerObstacle(length = 0.34, width = 0.048, height = 0.012): Container3D {
  const root = new Container3D();
  const wood = new Mesh3D({
    geometry: createBoxGeo(length, height, width),
    material: new Material3D({ baseColor: 0xd9a05b, metallic: 0.0, roughness: 0.65 }),
    castShadow: true,
    receiveShadow: true,
  });
  root.addChild(wood);

  // Tick marks strip
  const strip = new Mesh3D({
    geometry: createBoxGeo(length * 0.94, 0.002, 0.008),
    material: new Material3D({ baseColor: 0x3b2612, metallic: 0.0, roughness: 0.8 }),
    castShadow: false,
  });
  strip.position.set(0, height * 0.5 + 0.001, width * 0.32);
  root.addChild(strip);

  return root;
}

/**
 * Builds a classic pink-and-blue rubber eraser obstacle on the desk.
 */
export function buildEraserObstacle(): Container3D {
  const root = new Container3D();
  const pink = new Mesh3D({
    geometry: createBoxGeo(0.056, 0.018, 0.038),
    material: new Material3D({ baseColor: 0xf472b6, metallic: 0.0, roughness: 0.85 }),
    castShadow: true,
    receiveShadow: true,
  });
  pink.position.x = -0.012;
  root.addChild(pink);

  const blue = new Mesh3D({
    geometry: createBoxGeo(0.026, 0.018, 0.038),
    material: new Material3D({ baseColor: 0x3b82f6, metallic: 0.0, roughness: 0.85 }),
    castShadow: true,
    receiveShadow: true,
  });
  blue.position.x = 0.028;
  root.addChild(blue);

  return root;
}

/**
 * Builds concentric target zone rings on the desk for Pen Cap Challenge.
 */
export function buildTargetZoneMesh(): Container3D {
  const root = new Container3D();
  const zones: Array<{ inner: number; outer: number; color: [number, number, number, number]; y: number }> = [
    { inner: 0.17, outer: 0.24, color: [0.95, 0.95, 0.95, 0.82], y: 0.001 },
    { inner: 0.11, outer: 0.17, color: [0.15, 0.45, 0.92, 0.88], y: 0.0015 },
    { inner: 0.055, outer: 0.11, color: [0.94, 0.24, 0.24, 0.9], y: 0.002 },
    { inner: 0.0, outer: 0.055, color: [0.98, 0.78, 0.12, 0.95], y: 0.0025 },
  ];

  for (const z of zones) {
    const mat = new FlatMaterial({
      baseColor: z.color,
      alphaMode: 'blend',
      doubleSided: true,
    });
    setPolygonOffset(mat, -3);
    const disc = new Mesh3D({
      geometry: createDiscGeo(z.inner, z.outer, 40),
      material: mat,
      castShadow: false,
      receiveShadow: false,
    });
    disc.position.y = z.y;
    root.addChild(disc);
  }

  return root;
}
