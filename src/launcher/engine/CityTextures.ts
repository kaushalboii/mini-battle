import { Texture } from 'pixi.js';

function makeCanvas(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  return Texture.from(canvas);
}

export interface CityTextureSet {
  brickSchool: Texture;
  roofTiles: Texture;
  grassTurf: Texture;
  plazaStone: Texture;
  roadAsphalt: Texture;
  clockDial: Texture;
  hazardStripe: Texture;
  facades: Texture[];
  ballFaces: Texture[];
  signSchool: Texture;
  signTrack: Texture;
  signBalls: Texture;
  signLighthouse: Texture;
  signClumsy: Texture;
  signHoops: Texture;
  signSnake: Texture;
  signBricks: Texture;
  signAstro: Texture;
  sign2048: Texture;
  signTraffic: Texture;
  signWhack: Texture;
  pipeGreen: Texture;
  arcadeNeon: Texture;
  glassTower: Texture;
  helipad: Texture;
  sandBeach: Texture;
  courtMarkings: Texture;
}

export function createCityTextures(): CityTextureSet {
  // 1. Weathered Red Brick + Classic School Windows (matches school_classroom.glb warmth)
  const brickSchool = makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#9a3b26';
    ctx.fillRect(0, 0, w, h);

    // Subtle brick courses
    const bh = 24;
    const bw = 48;
    for (let row = 0; row * bh < h; row++) {
      const offset = (row % 2) * (bw * 0.5);
      for (let col = -1; col * bw < w; col++) {
        const shade = ((row * 7 + col * 13) % 5) * 6 - 12;
        ctx.fillStyle = `rgb(${154 + shade}, ${59 + Math.round(shade * 0.4)}, ${38 + Math.round(shade * 0.3)})`;
        ctx.fillRect(col * bw + offset + 2, row * bh + 2, bw - 4, bh - 4);
      }
    }

    // Stone trim band
    ctx.fillStyle = '#e7dcc8';
    ctx.fillRect(0, 0, w, 28);
    ctx.fillRect(0, h * 0.48, w, 22);
    ctx.fillRect(0, h - 26, w, 26);

    // Warm classroom windows
    const cols = [64, 196, 328];
    const rows = [62, 294];
    for (const wx of cols) {
      for (const wy of rows) {
        ctx.fillStyle = '#f3ead8';
        ctx.fillRect(wx - 8, wy - 8, 108, 138);
        ctx.fillStyle = '#2d4a5e';
        ctx.fillRect(wx, wy, 92, 122);
        // Warm interior glow
        const grad = ctx.createLinearGradient(wx, wy, wx, wy + 122);
        grad.addColorStop(0, '#7ec8e3');
        grad.addColorStop(0.55, '#fde68a');
        grad.addColorStop(1, '#f59e0b');
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = grad;
        ctx.fillRect(wx + 4, wy + 4, 84, 114);
        ctx.globalAlpha = 1;
        // Mullions
        ctx.fillStyle = '#f3ead8';
        ctx.fillRect(wx + 44, wy, 4, 122);
        ctx.fillRect(wx, wy + 59, 92, 4);
      }
    }
  });

  // 2. Terracotta Roof Shingles
  const roofTiles = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 20) {
      for (let x = 0; x < w; x += 28) {
        const shift = ((y / 20) % 2) * 14;
        const delta = ((x + y) % 3) * 8 - 8;
        ctx.fillStyle = `rgb(${135 + delta}, ${48 + delta}, ${24 + delta})`;
        ctx.fillRect(x + shift + 1, y + 1, 26, 17);
      }
    }
  });

  // 3. Natural Park Grass Turf
  const grassTurf = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#5c913b';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const x = (i * 73) % w;
      const y = (i * 137) % h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(132, 204, 22, 0.22)' : 'rgba(21, 128, 61, 0.22)';
      ctx.fillRect(x, y, 6, 6);
    }
  });

  // 4. Sandstone Plaza Paving Tiles
  const plazaStone = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d6cfc2';
    ctx.fillRect(0, 0, w, h);
    const sz = 32;
    for (let y = 0; y < h; y += sz) {
      for (let x = 0; x < w; x += sz) {
        const v = (((x / sz) * 5 + (y / sz) * 3) % 4) * 5 - 8;
        ctx.fillStyle = `rgb(${216 + v}, ${208 + v}, ${194 + v})`;
        ctx.fillRect(x + 2, y + 2, sz - 4, sz - 4);
      }
    }
  });

  // 5. Realistic Asphalt Road
  const roadAsphalt = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1200; i++) {
      const x = (i * 97) % w;
      const y = (i * 53) % h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(x, y, 3, 3);
    }
  });

  // 6. Vintage Town Clock Face
  const clockDial = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#fefce8';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 108, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(w / 2 + Math.cos(a) * 86, h / 2 + Math.sin(a) * 86);
      ctx.lineTo(w / 2 + Math.cos(a) * 100, h / 2 + Math.sin(a) * 100);
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(w / 2, h / 2);
    ctx.lineTo(w / 2, h / 2 - 64);
    ctx.moveTo(w / 2, h / 2);
    ctx.lineTo(w / 2 + 48, h / 2 + 12);
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();
  });

  // 7. Ball Guys Yellow/Black Diagonal Hazard Rim
  const hazardStripe = makeCanvas(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0f172a';
    for (let x = -64; x < w + 64; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 24, 0);
      ctx.lineTo(x + 56, h);
      ctx.lineTo(x + 32, h);
      ctx.closePath();
      ctx.fill();
    }
  });

  // 8. Four Architectural City Building Facades (matching realistic classroom palette)
  const facadeConfigs = [
    { wall: '#d6a87c', trim: '#f5ebe0', win: '#3b5978', glow: '#fde68a', awning: '#b91c1c' }, // Warm sandstone cafe
    { wall: '#94a3b8', trim: '#e2e8f0', win: '#1e3a5f', glow: '#bae6fd', awning: '#0369a1' }, // Civic office building
    { wall: '#c97b63', trim: '#fef3c7', win: '#2c4257', glow: '#fed7aa', awning: '#15803d' }, // Terracotta apartments
    { wall: '#819ca9', trim: '#f1f5f9', win: '#243b53', glow: '#fef08a', awning: '#7c2d12' }, // Stationery & bookshop
  ];

  const facades = facadeConfigs.map((cfg) =>
    makeCanvas(256, 512, (ctx, w, h) => {
      ctx.fillStyle = cfg.wall;
      ctx.fillRect(0, 0, w, h);

      // Subtle plaster/stone horizontal joints
      ctx.fillStyle = 'rgba(0,0,0,0.06)';
      for (let y = 0; y < h; y += 32) {
        ctx.fillRect(0, y, w, 2);
      }

      // Ground-floor shopfront
      ctx.fillStyle = cfg.trim;
      ctx.fillRect(0, h - 110, w, 110);
      ctx.fillStyle = cfg.win;
      ctx.fillRect(22, h - 92, 96, 74);
      ctx.fillRect(138, h - 92, 96, 74);
      // Awning stripe
      ctx.fillStyle = cfg.awning;
      ctx.fillRect(10, h - 118, w - 20, 22);

      // Upper floor framed windows (3 floors x 3 cols)
      for (let row = 0; row < 3; row++) {
        const wy = 34 + row * 116;
        for (let col = 0; col < 3; col++) {
          const wx = 26 + col * 74;
          ctx.fillStyle = cfg.trim;
          ctx.fillRect(wx - 4, wy - 4, 58, 76);
          ctx.fillStyle = cfg.win;
          ctx.fillRect(wx, wy, 50, 68);
          if ((row + col) % 2 === 0) {
            ctx.globalAlpha = 0.6;
            ctx.fillStyle = cfg.glow;
            ctx.fillRect(wx + 4, wy + 4, 42, 60);
            ctx.globalAlpha = 1;
          }
          ctx.fillStyle = cfg.trim;
          ctx.fillRect(wx + 23, wy, 4, 68);
          ctx.fillRect(wx, wy + 32, 50, 4);
        }
      }
    }),
  );

  // 9. Living Cartoon-Eyed Ball Guys Sphere Textures
  const ballColors = ['#10b981', '#f43f5e', '#f97316', '#38bdf8', '#a855f7'];
  const ballFaces = ballColors.map((bg) =>
    makeCanvas(256, 128, (ctx, w, h) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // Soft belly highlight
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.78, 52, 24, 0, 0, Math.PI * 2);
      ctx.fill();

      // Big expressive cartoon eyes at front (u = 0.25)
      const cx = w * 0.25;
      const cy = h * 0.44;
      for (const ox of [-18, 18]) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx + ox, cy, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(cx + ox + 2, cy, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx + ox - 1, cy - 3, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      // Happy smile
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy + 16, 11, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }),
  );

  const makeSign = (bg: string, border: string, label: string, sub: string) =>
    makeCanvas(256, 64, (ctx, w, h) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = border;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.fillStyle = '#fffbeb';
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, w / 2, 32);
      ctx.fillStyle = border;
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(sub, w / 2, 52);
    });

  const signSchool = makeSign('#14532d', '#fbbf24', 'SCHOOL', 'PEN GAMES 3D');
  const signTrack = makeSign('#0f172a', '#38bdf8', 'CIRCUIT', 'RACING 3D');
  const signBalls = makeSign('#064e3b', '#4ade80', 'ARENA', 'BALL GUYS');
  const signLighthouse = makeSign('#1e1b4b', '#fde047', 'LIGHTHOUSE', 'HARBOR BEACON');
  const signClumsy = makeSign('#0369a1', '#4ade80', 'PIPE PARK', 'CLUMSY BIRD');
  const signHoops = makeSign('#7c2d12', '#fb923c', 'COURT 3D', 'CITY HOOPS');
  const signSnake = makeSign('#090d1e', '#22d3ee', 'NEON ARENA', 'SERPENT');
  const signBricks = makeSign('#3b0764', '#f472b6', 'ARCADE', 'BRICK BLITZ');
  const signAstro = makeSign('#1e1b4b', '#a78bfa', 'LAUNCHPAD', 'ASTRO BLAST');
  const sign2048 = makeSign('#78350f', '#fbbf24', 'PUZZLE', 'TOWER 2048');
  const signTraffic = makeSign('#064e3b', '#34d399', 'CROSSING', 'TRAFFIC DASH');
  const signWhack = makeSign('#881337', '#fb7185', 'CARNIVAL', 'BOT SMASH');

  const pipeGreen = makeCanvas(128, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#166534');
    grad.addColorStop(0.28, '#84cc16');
    grad.addColorStop(0.5, '#bef264');
    grad.addColorStop(0.85, '#22c55e');
    grad.addColorStop(1, '#14532d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });

  const arcadeNeon = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    for (let y = 16; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ec4899';
    for (let x = 16; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
  });

  // 10. Glass Skyscraper Curtain Wall (modern downtown towers)
  const glassTower = makeCanvas(256, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#1e3a5f');
    grad.addColorStop(0.5, '#2b547e');
    grad.addColorStop(1, '#162944');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle reflective diagonal sheen
    ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
    ctx.beginPath();
    ctx.moveTo(0, 80);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, 120);
    ctx.lineTo(0, 200);
    ctx.closePath();
    ctx.fill();

    // Mullion grid & warm lit offices
    const cols = 6;
    const rows = 12;
    const cw = w / cols;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if ((r * 7 + c * 11) % 5 === 0) {
          ctx.fillStyle = 'rgba(253, 230, 138, 0.42)';
          ctx.fillRect(c * cw + 4, r * rh + 4, cw - 8, rh - 8);
        }
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.strokeRect(c * cw, r * rh, cw, rh);
      }
    }
  });

  // 11. Rooftop Helipad
  const helipad = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(w / 2 - 44, h / 2 - 52, 18, 104);
    ctx.fillRect(w / 2 + 26, h / 2 - 52, 18, 104);
    ctx.fillRect(w / 2 - 44, h / 2 - 9, 88, 18);
  });

  // 12. Sandy Coastline Beach
  const sandBeach = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e6c994';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(180, 140, 80, 0.16)' : 'rgba(255, 248, 220, 0.2)';
      ctx.fillRect((i * 89) % w, (i * 61) % h, 4, 4);
    }
  });

  // 13. Schoolyard Basketball Half-Court
  const courtMarkings = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#b45309';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(w / 2 - 38, 12, 76, 68);
  });

  return {
    brickSchool,
    roofTiles,
    grassTurf,
    plazaStone,
    roadAsphalt,
    clockDial,
    hazardStripe,
    facades,
    ballFaces,
    signSchool,
    signTrack,
    signBalls,
    signLighthouse,
    signClumsy,
    signHoops,
    signSnake,
    signBricks,
    signAstro,
    sign2048,
    signTraffic,
    signWhack,
    pipeGreen,
    arcadeNeon,
    glassTower,
    helipad,
    sandBeach,
    courtMarkings,
  };
}
