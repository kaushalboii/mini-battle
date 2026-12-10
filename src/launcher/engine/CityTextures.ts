import { Texture } from 'pixi.js';

function makeCanvas(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  return Texture.from(canvas);
}

const INK = '#292929';
const INK_SOFT = 'rgba(41, 41, 41, 0.36)';
const INK_FAINT = 'rgba(41, 41, 41, 0.16)';

function sketchRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, over = 3): void {
  ctx.beginPath();
  ctx.moveTo(x - over, y);
  ctx.lineTo(x + w + over, y);
  ctx.moveTo(x - over, y + h);
  ctx.lineTo(x + w + over, y + h);
  ctx.moveTo(x, y - over);
  ctx.lineTo(x, y + h + over);
  ctx.moveTo(x + w, y - over);
  ctx.lineTo(x + w, y + h + over);
  ctx.stroke();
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
  // 1. Hand-drawn Terracotta Brick + Cream Trim Schoolhouse
  const brickSchool = makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#D98B70';
    ctx.fillRect(0, 0, w, h);

    // Subtle watercolor wash bands
    ctx.fillStyle = 'rgba(255, 253, 247, 0.12)';
    ctx.fillRect(0, 40, w, 120);
    ctx.fillRect(0, 290, w, 100);

    // Hand-drawn ink brick courses
    ctx.strokeStyle = INK_SOFT;
    ctx.lineWidth = 2;
    const bh = 28;
    const bw = 56;
    for (let row = 0; row * bh < h; row++) {
      const y = row * bh;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      const offset = (row % 2) * (bw * 0.5);
      for (let col = 0; col * bw < w; col++) {
        if ((row + col) % 3 === 0) continue;
        const x = col * bw + offset;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + bh);
        ctx.stroke();
      }
    }

    // Cream stone trim bands with ink rule
    ctx.fillStyle = '#FFFDF7';
    ctx.fillRect(0, 0, w, 28);
    ctx.fillRect(0, h * 0.48, w, 22);
    ctx.fillRect(0, h - 26, w, 26);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 28);
    ctx.lineTo(w, 28);
    ctx.moveTo(0, h * 0.48);
    ctx.lineTo(w, h * 0.48);
    ctx.moveTo(0, h * 0.48 + 22);
    ctx.lineTo(w, h * 0.48 + 22);
    ctx.moveTo(0, h - 26);
    ctx.lineTo(w, h - 26);
    ctx.stroke();

    // Ink-framed classroom windows with sky & warm paper wash
    const cols = [64, 196, 328];
    const rows = [62, 294];
    for (const wx of cols) {
      for (const wy of rows) {
        ctx.fillStyle = '#FFFDF7';
        ctx.fillRect(wx - 8, wy - 8, 108, 138);
        ctx.fillStyle = '#B9D0DC';
        ctx.fillRect(wx, wy, 92, 122);

        // Diagonal ink reflection stroke
        ctx.strokeStyle = 'rgba(255, 253, 247, 0.72)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(wx + 12, wy + 52);
        ctx.lineTo(wx + 52, wy + 12);
        ctx.stroke();

        // Ink frame & mullions
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.5;
        sketchRect(ctx, wx, wy, 92, 122, 4);
        ctx.beginPath();
        ctx.moveTo(wx + 46, wy);
        ctx.lineTo(wx + 46, wy + 122);
        ctx.moveTo(wx, wy + 61);
        ctx.lineTo(wx + 92, wy + 61);
        ctx.stroke();
      }
    }
  });

  // 2. Ink-Hatched Terracotta Roof Shingles
  const roofTiles = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#C97F67';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = INK_SOFT;
    ctx.lineWidth = 2;
    for (let y = 0; y < h; y += 22) {
      const shift = ((y / 22) % 2) * 14;
      for (let x = -14; x < w + 14; x += 28) {
        ctx.beginPath();
        ctx.arc(x + shift + 14, y, 14, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.stroke();
      }
    }
  });

  // 3. Sage Watercolor Lawn with Ink Grass Tufts
  const grassTurf = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#C9D8B6';
    ctx.fillRect(0, 0, w, h);

    // Soft watercolor blotches
    for (let i = 0; i < 45; i++) {
      const x = (i * 73) % w;
      const y = (i * 137) % h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(142, 173, 131, 0.28)' : 'rgba(244, 240, 232, 0.25)';
      ctx.beginPath();
      ctx.arc(x, y, 18 + (i % 4) * 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hand-drawn ink grass tufts & stipples
    ctx.strokeStyle = 'rgba(41, 41, 41, 0.26)';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    for (let i = 0; i < 75; i++) {
      const x = (i * 97 + 19) % w;
      const y = (i * 59 + 11) % h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 3, y - 6);
      ctx.moveTo(x, y);
      ctx.lineTo(x + 2, y - 7);
      ctx.stroke();
    }
  });

  // 4. Warm Paper Sidewalk & Plaza Stone with Sketchy Ink Joints
  const plazaStone = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#E9E4D9';
    ctx.fillRect(0, 0, w, h);
    const sz = 32;
    ctx.strokeStyle = 'rgba(41, 41, 41, 0.24)';
    ctx.lineWidth = 1.4;
    for (let y = 0; y < h; y += sz) {
      for (let x = 0; x < w; x += sz) {
        const v = (((x / sz) * 5 + (y / sz) * 3) % 3) * 4 - 4;
        ctx.fillStyle = `rgb(${233 + v}, ${228 + v}, ${217 + v})`;
        ctx.fillRect(x + 1, y + 1, sz - 2, sz - 2);
        ctx.strokeRect(x, y, sz, sz);
      }
    }
  });

  // 5. Drafting-Paper Warm Stone Road (#D9D5CE matching noviraj.com)
  const roadAsphalt = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#D9D5CE';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 650; i++) {
      const x = (i * 97) % w;
      const y = (i * 53) % h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 253, 247, 0.28)' : 'rgba(41, 41, 41, 0.06)';
      ctx.fillRect(x, y, 3, 2);
    }
    // Delicate ink curb-hatch texture
    ctx.strokeStyle = INK_FAINT;
    ctx.lineWidth = 1.5;
    for (let y = 12; y < h; y += 28) {
      ctx.beginPath();
      ctx.moveTo(4, y);
      ctx.lineTo(14, y + 4);
      ctx.moveTo(w - 14, y + 4);
      ctx.lineTo(w - 4, y);
      ctx.stroke();
    }
  });

  // 6. Hand-Drawn Vintage Clock Dial
  const clockDial = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#FFFDF7';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 106, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 96, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(w / 2 + Math.cos(a) * 82, h / 2 + Math.sin(a) * 82);
      ctx.lineTo(w / 2 + Math.cos(a) * 96, h / 2 + Math.sin(a) * 96);
      ctx.lineWidth = i % 3 === 0 ? 5 : 2.5;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(w / 2, h / 2);
    ctx.lineTo(w / 2, h / 2 - 62);
    ctx.moveTo(w / 2, h / 2);
    ctx.lineTo(w / 2 + 46, h / 2 + 12);
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.stroke();
  });

  // 7. Sunburst & Ink Diagonal Hazard Rim
  const hazardStripe = makeCanvas(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#E7C96D';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = INK;
    for (let x = -64; x < w + 64; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 22, 0);
      ctx.lineTo(x + 54, h);
      ctx.lineTo(x + 32, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  });

  // 8. Four Pastel Ink-Illustrated Building Facades
  const facadeConfigs = [
    { wall: '#FFFDF7', trim: '#F4EBDC', win: '#B9D0DC', glow: '#E7C96D', awning: '#D98B70' },
    { wall: '#DCE8EE', trim: '#FFFDF7', win: '#A9C8DA', glow: '#FFFDF7', awning: '#292929' },
    { wall: '#F2E3B5', trim: '#FFFDF7', win: '#B9D0DC', glow: '#D98B70', awning: '#8EAD83' },
    { wall: '#EFCDBE', trim: '#FFFDF7', win: '#B9D0DC', glow: '#F2E3B5', awning: '#C97F67' },
  ];

  const facades = facadeConfigs.map((cfg) =>
    makeCanvas(256, 512, (ctx, w, h) => {
      ctx.fillStyle = cfg.wall;
      ctx.fillRect(0, 0, w, h);

      // Hand-drawn horizontal stone/plaster ink rules
      ctx.strokeStyle = INK_FAINT;
      ctx.lineWidth = 1.5;
      for (let y = 32; y < h; y += 36) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Ground-floor shopfront
      ctx.fillStyle = cfg.trim;
      ctx.fillRect(0, h - 110, w, 110);
      ctx.fillStyle = cfg.win;
      ctx.fillRect(22, h - 92, 96, 74);
      ctx.fillRect(138, h - 92, 96, 74);

      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      sketchRect(ctx, 22, h - 92, 96, 74, 3);
      sketchRect(ctx, 138, h - 92, 96, 74, 3);

      // Striped ink awning
      ctx.fillStyle = cfg.awning;
      ctx.fillRect(10, h - 118, w - 20, 22);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(10, h - 118, w - 20, 22);
      for (let ax = 28; ax < w - 20; ax += 20) {
        ctx.beginPath();
        ctx.moveTo(ax, h - 118);
        ctx.lineTo(ax, h - 96);
        ctx.stroke();
      }

      // Upper floor ink-framed windows
      for (let row = 0; row < 3; row++) {
        const wy = 34 + row * 116;
        for (let col = 0; col < 3; col++) {
          const wx = 26 + col * 74;
          ctx.fillStyle = cfg.trim;
          ctx.fillRect(wx - 4, wy - 4, 58, 76);
          ctx.fillStyle = (row + col) % 2 === 0 ? cfg.glow : cfg.win;
          ctx.fillRect(wx, wy, 50, 68);

          // Sketchy ink window border + crossbars
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.5;
          sketchRect(ctx, wx, wy, 50, 68, 3);
          ctx.beginPath();
          ctx.moveTo(wx + 25, wy);
          ctx.lineTo(wx + 25, wy + 68);
          ctx.moveTo(wx, wy + 34);
          ctx.lineTo(wx + 50, wy + 34);
          ctx.stroke();
        }
      }
    }),
  );

  // 9. Illustrated Cartoon-Eyed Ball Guys Textures
  const ballColors = ['#8EAD83', '#D98B70', '#E7C96D', '#A9C8DA', '#C8A9DA'];
  const ballFaces = ballColors.map((bg) =>
    makeCanvas(256, 128, (ctx, w, h) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255, 253, 247, 0.28)';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.78, 52, 24, 0, 0, Math.PI * 2);
      ctx.fill();

      const cx = w * 0.25;
      const cy = h * 0.44;
      for (const ox of [-18, 18]) {
        ctx.fillStyle = '#FFFDF7';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx + ox, cy, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(cx + ox + 2, cy, 6.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FFFDF7';
        ctx.beginPath();
        ctx.arc(cx + ox - 1, cy - 3, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy + 16, 11, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }),
  );

  // Editorial paper & ink signboards (matching SIGN_DEFS from noviraj.com)
  const makeSign = (bg: string, fg: string, label: string, sub: string) =>
    makeCanvas(320, 96, (ctx, w, h) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = fg;
      ctx.lineWidth = 4;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(11, 11, w - 22, h - 22);
      ctx.fillStyle = fg;
      ctx.font = '700 32px "Instrument Serif", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, w / 2, h * 0.4);
      ctx.globalAlpha = 0.82;
      ctx.font = '500 13px "JetBrains Mono", monospace';
      ctx.fillText(sub, w / 2, h * 0.74);
      ctx.globalAlpha = 1;
    });

  const signSchool = makeSign('#FFFDF7', '#292929', 'SCHOOL', 'PEN GAMES 3D');
  const signTrack = makeSign('#D98B70', '#FFFDF7', 'CIRCUIT', 'RACING 3D');
  const signBalls = makeSign('#8EAD83', '#FFFDF7', 'TOY DOME', 'BALL GUYS');
  const signLighthouse = makeSign('#E7C96D', '#292929', 'LIGHTHOUSE', 'HARBOR BEACON');
  const signClumsy = makeSign('#A9C8DA', '#292929', 'PIPE PARK', 'CLUMSY BIRD');
  const signHoops = makeSign('#FFFDF7', '#C46F55', 'COURT 3D', 'CITY HOOPS');
  const signSnake = makeSign('#292929', '#E7C96D', 'SERPENT', 'NEON ARENA');
  const signBricks = makeSign('#F3D9C9', '#292929', 'ARCADE', 'BRICK BLITZ');
  const signAstro = makeSign('#2F4A6A', '#FFFDF7', 'LAUNCHPAD', 'ASTRO BLAST');
  const sign2048 = makeSign('#FFFDF7', '#292929', 'TOWER 2048', 'PUZZLE PLAZA');
  const signTraffic = makeSign('#DCE6D2', '#292929', 'CROSSING', 'TRAFFIC DASH');
  const signWhack = makeSign('#D98B70', '#FFFDF7', 'CARNIVAL', 'BOT SMASH');

  const pipeGreen = makeCanvas(128, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#76987A');
    grad.addColorStop(0.35, '#A8C69C');
    grad.addColorStop(0.65, '#8EAD83');
    grad.addColorStop(1, '#6C8A6D');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = INK_SOFT;
    ctx.lineWidth = 2;
    for (let y = 16; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.lineTo(28, y);
      ctx.stroke();
    }
  });

  const arcadeNeon = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2F4A6A';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#E7C96D';
    ctx.lineWidth = 2.5;
    for (let y = 16; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#D98B70';
    for (let x = 16; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
  });

  // 10. Ink-Drawn Glass Skyscraper Curtain Wall
  const glassTower = makeCanvas(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#B9D0DC';
    ctx.fillRect(0, 0, w, h);

    // Subtle paper diagonal wash sheen
    ctx.fillStyle = 'rgba(255, 253, 247, 0.34)';
    ctx.beginPath();
    ctx.moveTo(0, 80);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, 120);
    ctx.lineTo(0, 200);
    ctx.closePath();
    ctx.fill();

    const cols = 6;
    const rows = 12;
    const cw = w / cols;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if ((r * 7 + c * 11) % 5 === 0) {
          ctx.fillStyle = 'rgba(242, 227, 181, 0.72)';
          ctx.fillRect(c * cw + 3, r * rh + 3, cw - 6, rh - 6);
        }
        ctx.strokeStyle = INK_SOFT;
        ctx.lineWidth = 2;
        ctx.strokeRect(c * cw, r * rh, cw, rh);
      }
    }
  });

  // 11. Ink-Drafted Rooftop Helipad
  const helipad = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#D9D5CE';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#292929';
    ctx.fillRect(w / 2 - 40, h / 2 - 48, 16, 96);
    ctx.fillRect(w / 2 + 24, h / 2 - 48, 16, 96);
    ctx.fillRect(w / 2 - 40, h / 2 - 8, 80, 16);
  });

  // 12. Warm Parchment Coastline Sand with Ink Ripple Ticks
  const sandBeach = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#EDE3CD';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(41, 41, 41, 0.16)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 65; i++) {
      const x = (i * 89) % w;
      const y = (i * 61) % h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 12, y);
      ctx.stroke();
    }
  });

  // 13. Ink-Drafted Basketball Half-Court
  const courtMarkings = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#DDA58E';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#FFFDF7';
    ctx.lineWidth = 5;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(w / 2 - 38, 14, 76, 68);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    sketchRect(ctx, 14, 14, w - 28, h - 28, 4);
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
