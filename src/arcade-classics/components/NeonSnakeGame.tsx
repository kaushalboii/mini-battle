import { useEffect, useRef, useState } from 'react';
import { GtaAudio } from '../../racing/utils/gtaAudio';
import { recordArcadeScore } from '../../shared/arcade/ArcadePlatform';
import { MiniNetPeerInfo, sharedMiniNet } from '../../shared/arcade/MiniNet';
import '../styles/arcade-classics.css';

interface NeonSnakeGameProps {
  onBackToMenu: () => void;
}

interface Vec2 {
  x: number;
  y: number;
}

interface Serpent {
  id: string;
  name: string;
  color: string;
  glow: string;
  angle: number;
  targetAngle: number;
  speed: number;
  boost: boolean;
  segments: Vec2[];
  targetLen: number;
  score: number;
  alive: boolean;
  isPlayer: boolean;
}

interface Pellet {
  x: number;
  y: number;
  val: number;
  color: string;
  kind: 'food' | 'boost' | 'double';
}

const W = 960;
const H = 600;
const ARENA_PAD = 24;

const AI_PALETTE = [
  { name: 'VIPER', color: '#f43f5e', glow: 'rgba(244,63,94,0.45)' },
  { name: 'COBRA', color: '#f59e0b', glow: 'rgba(245,158,11,0.45)' },
  { name: 'PYTHON', color: '#a855f7', glow: 'rgba(168,85,247,0.45)' },
];

function makeSerpent(
  id: string,
  name: string,
  color: string,
  glow: string,
  x: number,
  y: number,
  angle: number,
  isPlayer: boolean,
): Serpent {
  const segs: Vec2[] = [];
  for (let i = 0; i < 16; i++) {
    segs.push({ x: x - Math.cos(angle) * i * 7, y: y - Math.sin(angle) * i * 7 });
  }
  return {
    id,
    name,
    color,
    glow,
    angle,
    targetAngle: angle,
    speed: 175,
    boost: false,
    segments: segs,
    targetLen: 16,
    score: 0,
    alive: true,
    isPlayer,
  };
}

export default function NeonSnakeGame({ onBackToMenu }: NeonSnakeGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('neonSnake.bestScore') || '0');
    } catch {
      return 0;
    }
  });
  const [rivals, setRivals] = useState<MiniNetPeerInfo[]>([]);
  const bestRef = useRef(bestScore);

  useEffect(() => {
    sharedMiniNet.updatePresence({ game: 'neon-snake', score: 0, alive: true });
    const unsub = sharedMiniNet.subscribe((snap) => {
      setRivals(snap.peers.filter((p) => !p.isSelf && p.game === 'neon-snake'));
    });
    return () => {
      unsub();
      sharedMiniNet.updatePresence({ game: 'hub', score: 0, alive: true });
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let disposed = false;
    let rafId = 0;

    let started = false;
    let gameOver = false;
    let doubleTimer = 0;
    let pointerActive = false;
    let pointerPos: Vec2 = { x: W * 0.65, y: H * 0.5 };
    const keys = new Set<string>();

    let player = makeSerpent('player', 'YOU', '#22d3ee', 'rgba(34,211,238,0.55)', W * 0.3, H * 0.5, 0, true);
    let bots: Serpent[] = [];
    let pellets: Pellet[] = [];

    const spawnPellet = (kind: Pellet['kind'] = 'food') => {
      const colors = ['#4ade80', '#38bdf8', '#facc15', '#fb7185'];
      pellets.push({
        x: ARENA_PAD + 20 + Math.random() * (W - ARENA_PAD * 2 - 40),
        y: ARENA_PAD + 20 + Math.random() * (H - ARENA_PAD * 2 - 40),
        val: kind === 'food' ? 10 : 30,
        color: kind === 'double' ? '#facc15' : kind === 'boost' ? '#c084fc' : colors[Math.floor(Math.random() * colors.length)],
        kind,
      });
    };

    const spawnBot = (idx: number): Serpent => {
      const cfg = AI_PALETTE[idx % AI_PALETTE.length];
      return makeSerpent(
        `bot-${idx}`,
        cfg.name,
        cfg.color,
        cfg.glow,
        140 + Math.random() * (W - 280),
        100 + Math.random() * (H - 200),
        Math.random() * Math.PI * 2,
        false,
      );
    };

    const resetMatch = () => {
      player = makeSerpent('player', 'YOU', '#22d3ee', 'rgba(34,211,238,0.55)', W * 0.25, H * 0.5, 0, true);
      bots = [spawnBot(0), spawnBot(1), spawnBot(2)];
      pellets = [];
      for (let i = 0; i < 34; i++) spawnPellet('food');
      spawnPellet('double');
      doubleTimer = 0;
      gameOver = false;
      started = true;
      sharedMiniNet.updatePresence({ game: 'neon-snake', score: 0, alive: true });
    };

    // Prepare preview arena before first click
    bots = [spawnBot(0), spawnBot(1), spawnBot(2)];
    for (let i = 0; i < 34; i++) spawnPellet('food');

    const finishPlayer = () => {
      if (gameOver) return;
      gameOver = true;
      player.alive = false;
      GtaAudio.playBack();
      if (player.score > bestRef.current) {
        bestRef.current = player.score;
        setBestScore(player.score);
        try {
          localStorage.setItem('neonSnake.bestScore', String(player.score));
        } catch {
          // ignore
        }
      }
      recordArcadeScore('neon-snake', player.score, player.score >= 150);
      sharedMiniNet.updatePresence({ game: 'neon-snake', score: player.score, alive: false });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      keys.add(e.code);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (gameOver && (e.code === 'Space' || e.code === 'Enter')) {
        resetMatch();
      } else if (!started && (e.code === 'Space' || e.code === 'Enter')) {
        resetMatch();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);

    const updatePointer = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      pointerPos = {
        x: ((clientX - rect.left) / rect.width) * W,
        y: ((clientY - rect.top) / rect.height) * H,
      };
    };

    const onPointerDown = (e: PointerEvent) => {
      updatePointer(e.clientX, e.clientY);
      if (!started || gameOver) {
        resetMatch();
        return;
      }
      pointerActive = true;
      player.boost = true;
    };
    const onPointerMove = (e: PointerEvent) => {
      updatePointer(e.clientX, e.clientY);
      pointerActive = true;
    };
    const onPointerUp = () => {
      player.boost = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    let prev = performance.now();
    let presenceTick = 0;

    const steerToward = (s: Serpent, target: number, dt: number) => {
      let diff = target - s.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turnRate = 5.4 * dt;
      if (Math.abs(diff) <= turnRate) s.angle = target;
      else s.angle += Math.sign(diff) * turnRate;
    };

    const advanceSerpent = (s: Serpent, dt: number) => {
      if (!s.alive) return;
      const spd = s.boost && s.targetLen > 12 ? s.speed * 1.58 : s.speed;
      const head = s.segments[0];
      const nx = head.x + Math.cos(s.angle) * spd * dt;
      const ny = head.y + Math.sin(s.angle) * spd * dt;

      s.segments.unshift({ x: nx, y: ny });
      // Keep uniform spacing
      for (let i = 1; i < s.segments.length; i++) {
        const a = s.segments[i - 1];
        const b = s.segments[i];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const desired = 7.2;
        if (dist > desired) {
          b.x = a.x + (dx / dist) * desired;
          b.y = a.y + (dy / dist) * desired;
        }
      }
      while (s.segments.length > Math.floor(s.targetLen)) {
        s.segments.pop();
      }
    };

    const loop = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.032, (now - prev) / 1000);
      prev = now;

      if (started && !gameOver) {
        if (doubleTimer > 0) doubleTimer = Math.max(0, doubleTimer - dt);

        // Player keyboard or pointer steering
        let kx = 0;
        let ky = 0;
        if (keys.has('ArrowUp') || keys.has('KeyW')) ky -= 1;
        if (keys.has('ArrowDown') || keys.has('KeyS')) ky += 1;
        if (keys.has('ArrowLeft') || keys.has('KeyA')) kx -= 1;
        if (keys.has('ArrowRight') || keys.has('KeyD')) kx += 1;

        if (kx !== 0 || ky !== 0) {
          pointerActive = false;
          player.targetAngle = Math.atan2(ky, kx);
        } else if (pointerActive) {
          const h = player.segments[0];
          if (Math.hypot(pointerPos.x - h.x, pointerPos.y - h.y) > 12) {
            player.targetAngle = Math.atan2(pointerPos.y - h.y, pointerPos.x - h.x);
          }
        }
        player.boost = keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight') || player.boost;
        steerToward(player, player.targetAngle, dt);
        advanceSerpent(player, dt);

        // Wall check for player
        const ph = player.segments[0];
        if (ph.x < ARENA_PAD || ph.x > W - ARENA_PAD || ph.y < ARENA_PAD || ph.y > H - ARENA_PAD) {
          finishPlayer();
        }

        // Update AI bots
        for (let bIdx = 0; bIdx < bots.length; bIdx++) {
          const bot = bots[bIdx];
          if (!bot.alive) {
            bots[bIdx] = spawnBot(bIdx);
            continue;
          }
          const bh = bot.segments[0];
          // Avoid walls
          if (bh.x < ARENA_PAD + 65 || bh.x > W - ARENA_PAD - 65 || bh.y < ARENA_PAD + 65 || bh.y > H - ARENA_PAD - 65) {
            bot.targetAngle = Math.atan2(H * 0.5 - bh.y, W * 0.5 - bh.x);
          } else if (pellets.length > 0) {
            let bestP = pellets[0];
            let bestD = Infinity;
            for (const p of pellets) {
              const d = Math.hypot(p.x - bh.x, p.y - bh.y);
              if (d < bestD) {
                bestD = d;
                bestP = p;
              }
            }
            bot.targetAngle = Math.atan2(bestP.y - bh.y, bestP.x - bh.x);
          }
          steerToward(bot, bot.targetAngle, dt);
          advanceSerpent(bot, dt);
        }

        const all = [player, ...bots];

        // Pellet pickup
        for (const s of all) {
          if (!s.alive) continue;
          const h = s.segments[0];
          for (let i = pellets.length - 1; i >= 0; i--) {
            const p = pellets[i];
            if (Math.hypot(h.x - p.x, h.y - p.y) < 22) {
              const mult = s.isPlayer && doubleTimer > 0 ? 2 : 1;
              s.score += p.val * mult;
              s.targetLen = Math.min(95, s.targetLen + 2.2);
              if (p.kind === 'double' && s.isPlayer) {
                doubleTimer = 8;
              }
              if (s.isPlayer) GtaAudio.playHover();
              pellets.splice(i, 1);
              spawnPellet(Math.random() < 0.08 ? 'double' : 'food');
            }
          }
        }

        // Serpent vs serpent head collision
        for (const a of all) {
          if (!a.alive) continue;
          const ah = a.segments[0];
          for (const b of all) {
            if (!b.alive || a.id === b.id) continue;
            for (let i = 2; i < b.segments.length; i++) {
              const seg = b.segments[i];
              if (Math.hypot(ah.x - seg.x, ah.y - seg.y) < 15) {
                a.alive = false;
                // Drop bonus pellets
                for (let k = 0; k < Math.min(10, Math.floor(a.segments.length / 2)); k += 2) {
                  const sp = a.segments[k];
                  pellets.push({ x: sp.x, y: sp.y, val: 20, color: a.color, kind: 'food' });
                }
                if (a.isPlayer) {
                  finishPlayer();
                } else if (b.isPlayer) {
                  b.score += 75;
                  GtaAudio.playSelect();
                }
                break;
              }
            }
          }
        }

        if (now - presenceTick > 350) {
          presenceTick = now;
          sharedMiniNet.updatePresence({ game: 'neon-snake', score: player.score, alive: player.alive });
        }
      }

      // Draw Neon Grid Arena
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.1)';
      ctx.lineWidth = 1;
      for (let gx = ARENA_PAD; gx <= W - ARENA_PAD; gx += 32) {
        ctx.beginPath();
        ctx.moveTo(gx, ARENA_PAD);
        ctx.lineTo(gx, H - ARENA_PAD);
        ctx.stroke();
      }
      for (let gy = ARENA_PAD; gy <= H - ARENA_PAD; gy += 32) {
        ctx.beginPath();
        ctx.moveTo(ARENA_PAD, gy);
        ctx.lineTo(W - ARENA_PAD, gy);
        ctx.stroke();
      }

      // Glowing Arena Border
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.strokeRect(ARENA_PAD, ARENA_PAD, W - ARENA_PAD * 2, H - ARENA_PAD * 2);

      // Pellets
      for (const p of pellets) {
        ctx.save();
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = p.kind === 'double' ? 16 : 9;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.kind === 'double' ? 8 : 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Serpents
      const drawList = [...bots, player];
      for (const s of drawList) {
        if (!s.alive) continue;
        ctx.save();
        ctx.shadowColor = s.glow;
        ctx.shadowBlur = s.isPlayer ? 16 : 10;
        for (let i = s.segments.length - 1; i >= 0; i--) {
          const seg = s.segments[i];
          const r = i === 0 ? 11 : Math.max(5.5, 10 - (i / s.segments.length) * 3.5);
          ctx.fillStyle = i % 2 === 0 ? s.color : '#ffffff';
          ctx.globalAlpha = i % 2 === 0 ? 1 : 0.35;
          ctx.beginPath();
          ctx.arc(seg.x, seg.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        // Eyes on head
        const h = s.segments[0];
        ctx.fillStyle = '#0f172a';
        const ex = Math.cos(s.angle + 0.55) * 5;
        const ey = Math.sin(s.angle + 0.55) * 5;
        const ex2 = Math.cos(s.angle - 0.55) * 5;
        const ey2 = Math.sin(s.angle - 0.55) * 5;
        ctx.beginPath();
        ctx.arc(h.x + ex, h.y + ey, 2.3, 0, Math.PI * 2);
        ctx.arc(h.x + ex2, h.y + ey2, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Live Arena Leaderboard
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.fillRect(36, 36, 200, 62);
      ctx.fillStyle = '#22d3ee';
      ctx.font = 'bold 14px "Chakra Petch", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(doubleTimer > 0 ? `⚡ 2X SCORE (${Math.ceil(doubleTimer)}s)` : 'NEON SERPENT', 48, 56);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px "Chakra Petch", sans-serif';
      ctx.fillText(`SCORE ${player.score}`, 48, 86);

      if (!started) {
        ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#22d3ee';
        ctx.font = 'bold 44px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('NEON SERPENT ARENA', W / 2, H / 2 - 24);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 18px "Chakra Petch", sans-serif';
        ctx.fillText('Move Mouse / WASD to steer · Hold Click or Space to Boost', W / 2, H / 2 + 16);
        ctx.fillStyle = '#facc15';
        ctx.fillText('Click or Press Space to Enter Arena', W / 2, H / 2 + 52);
      }

      if (gameOver) {
        ctx.fillStyle = 'rgba(2, 6, 23, 0.8)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#fb7185';
        ctx.font = 'bold 46px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('SYSTEM CRASH!', W / 2, H / 2 - 42);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 28px "Chakra Petch", sans-serif';
        ctx.fillText(`SCORE: ${player.score}  ·  BEST: ${bestRef.current}`, W / 2, H / 2 + 10);
        ctx.fillStyle = '#22d3ee';
        ctx.font = '700 18px "Chakra Petch", sans-serif';
        ctx.fillText('Click or Press Space to Respawn', W / 2, H / 2 + 56);
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  return (
    <div className="ac-root">
      <div className="ac-topbar">
        <div className="ac-group">
          <button className="ac-btn" onClick={onBackToMenu}>
            ← 3D City
          </button>
          <span className="ac-pill">🏆 Best: {bestScore}</span>
          {rivals.length > 0 && <span className="ac-pill">🌐 {rivals.length} Rival(s)</span>}
        </div>
      </div>

      <div className="ac-stage">
        <canvas ref={canvasRef} width={W} height={H} className="ac-canvas" />
      </div>

      <div className="ac-hint">
        Steer with Mouse or WASD/Arrows · Hold Click/Space to Boost · Cut off rival snakes!
      </div>
    </div>
  );
}
