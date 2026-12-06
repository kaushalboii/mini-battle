import { useEffect, useRef, useState } from 'react';
import { GtaAudio } from '../../racing/utils/gtaAudio';
import { recordArcadeScore } from '../../shared/arcade/ArcadePlatform';
import { MiniNetPeerInfo, sharedMiniNet } from '../../shared/arcade/MiniNet';
import '../styles/arcade-classics.css';

interface BrickBlitzGameProps {
  onBackToMenu: () => void;
}

interface Brick {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  color: string;
  explosive?: boolean;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  fire: boolean;
}

interface PowerDrop {
  x: number;
  y: number;
  vy: number;
  kind: 'wide' | 'multi' | 'fire';
}

const W = 960;
const H = 600;

export default function BrickBlitzGame({ onBackToMenu }: BrickBlitzGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('brickBlitz.bestScore') || '0');
    } catch {
      return 0;
    }
  });
  const [rivals, setRivals] = useState<MiniNetPeerInfo[]>([]);
  const bestRef = useRef(bestScore);

  useEffect(() => {
    sharedMiniNet.updatePresence({ game: 'brick-blitz', score: 0, alive: true });
    const unsub = sharedMiniNet.subscribe((snap) => {
      setRivals(snap.peers.filter((p) => !p.isSelf && p.game === 'brick-blitz'));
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

    let level = 1;
    let score = 0;
    let lives = 3;
    let combo = 0;
    let started = false;
    let gameOver = false;
    let wideTimer = 0;
    let fireTimer = 0;

    let paddleX = W * 0.5;
    let paddleW = 148;
    const paddleY = H - 46;
    const paddleH = 16;

    let balls: Ball[] = [];
    let bricks: Brick[] = [];
    let drops: PowerDrop[] = [];
    const keys = new Set<string>();

    const buildLevel = (lvl: number) => {
      bricks = [];
      drops = [];
      const rows = Math.min(7, 4 + lvl);
      const cols = 10;
      const bw = 78;
      const bh = 26;
      const gap = 8;
      const startX = (W - (cols * bw + (cols - 1) * gap)) * 0.5;
      const startY = 82;
      const palette = ['#f43f5e', '#f97316', '#facc15', '#4ade80', '#38bdf8', '#a855f7', '#ec4899'];

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const isArmored = lvl >= 2 && r === 0 && c % 2 === 0;
          const isTnt = (r * cols + c + lvl) % 13 === 0;
          bricks.push({
            x: startX + c * (bw + gap),
            y: startY + r * (bh + gap),
            w: bw,
            h: bh,
            hp: isArmored ? 2 : 1,
            maxHp: isArmored ? 2 : 1,
            color: isTnt ? '#fde047' : palette[r % palette.length],
            explosive: isTnt,
          });
        }
      }
    };

    const spawnBall = (x = paddleX, y = paddleY - 14) => {
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 0.65;
      const spd = 430 + level * 22;
      balls.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 9,
        fire: fireTimer > 0,
      });
    };

    const restartGame = () => {
      level = 1;
      score = 0;
      lives = 3;
      combo = 0;
      wideTimer = 0;
      fireTimer = 0;
      paddleW = 148;
      gameOver = false;
      started = true;
      balls = [];
      buildLevel(level);
      spawnBall();
      sharedMiniNet.updatePresence({ game: 'brick-blitz', score: 0, alive: true });
    };

    buildLevel(1);
    spawnBall();

    const finishGame = () => {
      if (gameOver) return;
      gameOver = true;
      GtaAudio.playBack();
      if (score > bestRef.current) {
        bestRef.current = score;
        setBestScore(score);
        try {
          localStorage.setItem('brickBlitz.bestScore', String(score));
        } catch {
          // ignore
        }
      }
      recordArcadeScore('brick-blitz', score, level >= 2);
      sharedMiniNet.updatePresence({ game: 'brick-blitz', score, alive: false });
    };

    const movePaddleToClientX = (clientX: number) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((clientX - rect.left) / rect.width) * W;
      paddleX = Math.max(paddleW * 0.5 + 16, Math.min(W - paddleW * 0.5 - 16, x));
    };

    const onPointerDown = (e: PointerEvent) => {
      movePaddleToClientX(e.clientX);
      if (gameOver || !started) {
        restartGame();
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      movePaddleToClientX(e.clientX);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      keys.add(e.code);
      if ((e.code === 'Space' || e.code === 'Enter') && (!started || gameOver)) {
        e.preventDefault();
        restartGame();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    let prev = performance.now();

    const loop = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.025, (now - prev) / 1000);
      prev = now;

      if (started && !gameOver) {
        if (keys.has('ArrowLeft') || keys.has('KeyA')) {
          paddleX -= 620 * dt;
        }
        if (keys.has('ArrowRight') || keys.has('KeyD')) {
          paddleX += 620 * dt;
        }
        paddleW = wideTimer > 0 ? 220 : 148;
        paddleX = Math.max(paddleW * 0.5 + 16, Math.min(W - paddleW * 0.5 - 16, paddleX));

        if (wideTimer > 0) wideTimer = Math.max(0, wideTimer - dt);
        if (fireTimer > 0) fireTimer = Math.max(0, fireTimer - dt);

        // Update power drops
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          d.y += d.vy * dt;
          if (
            d.y + 12 >= paddleY &&
            d.y - 12 <= paddleY + paddleH &&
            Math.abs(d.x - paddleX) <= paddleW * 0.5 + 12
          ) {
            if (d.kind === 'wide') wideTimer = 10;
            else if (d.kind === 'fire') fireTimer = 8;
            else if (d.kind === 'multi') {
              const ref = balls[0];
              if (ref) {
                balls.push({ ...ref, vx: -ref.vx, vy: -Math.abs(ref.vy) });
                balls.push({ ...ref, vx: ref.vx * 0.7, vy: -Math.abs(ref.vy) * 1.05 });
              } else {
                spawnBall();
              }
            }
            GtaAudio.playSelect();
            drops.splice(i, 1);
          } else if (d.y > H + 30) {
            drops.splice(i, 1);
          }
        }

        // Update balls
        for (let bi = balls.length - 1; bi >= 0; bi--) {
          const b = balls[bi];
          b.fire = fireTimer > 0;
          b.x += b.vx * dt;
          b.y += b.vy * dt;

          if (b.x - b.r < 12) {
            b.x = 12 + b.r;
            b.vx = Math.abs(b.vx);
          } else if (b.x + b.r > W - 12) {
            b.x = W - 12 - b.r;
            b.vx = -Math.abs(b.vx);
          }
          if (b.y - b.r < 12) {
            b.y = 12 + b.r;
            b.vy = Math.abs(b.vy);
          }

          // Paddle bounce
          if (
            b.vy > 0 &&
            b.y + b.r >= paddleY &&
            b.y - b.r <= paddleY + paddleH &&
            b.x >= paddleX - paddleW * 0.5 - b.r &&
            b.x <= paddleX + paddleW * 0.5 + b.r
          ) {
            const hitNorm = (b.x - paddleX) / (paddleW * 0.5);
            const spd = Math.min(680, Math.hypot(b.vx, b.vy) * 1.015);
            const ang = -Math.PI * 0.5 + hitNorm * 1.05;
            b.vx = Math.cos(ang) * spd;
            b.vy = Math.sin(ang) * spd;
            b.y = paddleY - b.r - 1;
            combo = 0;
            GtaAudio.playHover();
          }

          // Brick collisions
          for (let i = bricks.length - 1; i >= 0; i--) {
            const br = bricks[i];
            if (
              b.x + b.r > br.x &&
              b.x - b.r < br.x + br.w &&
              b.y + b.r > br.y &&
              b.y - b.r < br.y + br.h
            ) {
              if (!b.fire) {
                const overlapX = Math.min(b.x + b.r - br.x, br.x + br.w - (b.x - b.r));
                const overlapY = Math.min(b.y + b.r - br.y, br.y + br.h - (b.y - b.r));
                if (overlapX < overlapY) b.vx = -b.vx;
                else b.vy = -b.vy;
              }
              br.hp -= b.fire ? 2 : 1;
              if (br.hp <= 0) {
                combo += 1;
                score += 25 * Math.min(5, combo);
                const wasTnt = br.explosive;
                const cx = br.x + br.w * 0.5;
                const cy = br.y + br.h * 0.5;
                bricks.splice(i, 1);

                if (wasTnt) {
                  for (let j = bricks.length - 1; j >= 0; j--) {
                    const nb = bricks[j];
                    if (Math.hypot(nb.x + nb.w * 0.5 - cx, nb.y + nb.h * 0.5 - cy) < 125) {
                      score += 30;
                      bricks.splice(j, 1);
                    }
                  }
                }

                if (Math.random() < 0.16) {
                  const kinds: PowerDrop['kind'][] = ['wide', 'multi', 'fire'];
                  drops.push({
                    x: cx,
                    y: cy,
                    vy: 175,
                    kind: kinds[Math.floor(Math.random() * kinds.length)],
                  });
                }
                GtaAudio.playHover();
                sharedMiniNet.updatePresence({ game: 'brick-blitz', score, alive: true });
              }
              if (!b.fire) break;
            }
          }

          if (b.y - b.r > H + 20) {
            balls.splice(bi, 1);
          }
        }

        if (balls.length === 0) {
          lives -= 1;
          combo = 0;
          if (lives <= 0) {
            finishGame();
          } else {
            spawnBall();
          }
        }

        if (bricks.length === 0) {
          level += 1;
          score += 250;
          GtaAudio.playSelect();
          buildLevel(level);
          balls = [];
          spawnBall();
        }
      }

      // Render
      ctx.fillStyle = '#090d1e';
      ctx.fillRect(0, 0, W, H);

      // Subtle skyline backdrop
      ctx.fillStyle = 'rgba(30, 41, 59, 0.45)';
      for (let x = 24; x < W; x += 88) {
        const bh = 90 + ((x * 7) % 130);
        ctx.fillRect(x, H - bh, 66, bh);
      }

      // Bricks
      for (const br of bricks) {
        ctx.fillStyle = br.color;
        ctx.fillRect(br.x, br.y, br.w, br.h);
        if (br.hp > 1) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3;
          ctx.strokeRect(br.x + 2, br.y + 2, br.w - 4, br.h - 4);
        }
        if (br.explosive) {
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 13px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('TNT', br.x + br.w * 0.5, br.y + 18);
        }
      }

      // Power-ups
      for (const d of drops) {
        ctx.fillStyle = d.kind === 'multi' ? '#38bdf8' : d.kind === 'fire' ? '#f97316' : '#4ade80';
        ctx.beginPath();
        ctx.roundRect(d.x - 18, d.y - 11, 36, 22, 8);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 12px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(d.kind === 'multi' ? 'x3' : d.kind === 'fire' ? 'FIRE' : 'WIDE', d.x, d.y + 4);
      }

      // Paddle
      ctx.save();
      ctx.shadowColor = wideTimer > 0 ? '#4ade80' : '#38bdf8';
      ctx.shadowBlur = 16;
      ctx.fillStyle = wideTimer > 0 ? '#4ade80' : '#38bdf8';
      ctx.beginPath();
      ctx.roundRect(paddleX - paddleW * 0.5, paddleY, paddleW, paddleH, 8);
      ctx.fill();
      ctx.restore();

      // Balls
      for (const b of balls) {
        ctx.save();
        ctx.fillStyle = b.fire ? '#fb923c' : '#f8fafc';
        ctx.shadowColor = b.fire ? '#f97316' : '#ffffff';
        ctx.shadowBlur = b.fire ? 20 : 12;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Top HUD
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 20px "Chakra Petch", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`LVL ${level}   ·   SCORE ${score}`, 24, 38);
      ctx.textAlign = 'right';
      ctx.fillText(`LIVES: ${'♥'.repeat(Math.max(0, lives))}`, W - 24, 38);

      if (!started) {
        ctx.fillStyle = 'rgba(2, 6, 23, 0.74)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 44px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('SKYLINE BRICK BLITZ', W / 2, H / 2 - 22);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 18px "Chakra Petch", sans-serif';
        ctx.fillText('Move Mouse / A-D / Arrows · Catch Multi-Ball, Fire & Wide power-ups!', W / 2, H / 2 + 18);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText('Click or Press Space to Launch', W / 2, H / 2 + 54);
      }

      if (gameOver) {
        ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#f43f5e';
        ctx.font = 'bold 46px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('ARCADE OVER!', W / 2, H / 2 - 42);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 28px "Chakra Petch", sans-serif';
        ctx.fillText(`SCORE: ${score}  ·  BEST: ${bestRef.current}`, W / 2, H / 2 + 10);
        ctx.fillStyle = '#38bdf8';
        ctx.font = '700 18px "Chakra Petch", sans-serif';
        ctx.fillText('Click or Press Space to Play Again', W / 2, H / 2 + 56);
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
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
        Slide paddle with Mouse, Touch, or A/D/Arrows · Smash TNT bricks &amp; catch drops!
      </div>
    </div>
  );
}
