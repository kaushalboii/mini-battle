import { useEffect, useRef, useState } from 'react';
import { GtaAudio } from '../../racing/utils/gtaAudio';
import { recordArcadeScore } from '../../shared/arcade/ArcadePlatform';
import { MiniNetPeerInfo, sharedMiniNet } from '../../shared/arcade/MiniNet';
import '../styles/arcade-classics.css';

interface AstroBlasterGameProps {
  onBackToMenu: () => void;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  enemy?: boolean;
}

interface Enemy {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  kind: 'scout' | 'zig' | 'boss';
  shootCd: number;
}

interface Drop {
  x: number;
  y: number;
  kind: 'spread' | 'shield' | 'rapid';
}

const W = 960;
const H = 600;

export default function AstroBlasterGame({ onBackToMenu }: AstroBlasterGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('astroBlaster.bestScore') || '0');
    } catch {
      return 0;
    }
  });
  const [rivals, setRivals] = useState<MiniNetPeerInfo[]>([]);
  const bestRef = useRef(bestScore);

  useEffect(() => {
    sharedMiniNet.updatePresence({ game: 'astro-blaster', score: 0, alive: true });
    const unsub = sharedMiniNet.subscribe((snap) => {
      setRivals(snap.peers.filter((p) => !p.isSelf && p.game === 'astro-blaster'));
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
    let score = 0;
    let wave = 1;
    let lives = 3;
    let shieldTimer = 0;
    let spreadTimer = 0;
    let rapidTimer = 0;

    let shipX = W * 0.5;
    let shipY = H - 74;
    let fireCd = 0;
    let spawnTimer = 0;
    let waveKills = 0;

    const keys = new Set<string>();
    let pointerDown = false;
    let pointerTarget = { x: shipX, y: shipY };

    let bullets: Bullet[] = [];
    let enemies: Enemy[] = [];
    let drops: Drop[] = [];
    const stars = Array.from({ length: 70 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      s: 1 + Math.random() * 2,
      spd: 40 + Math.random() * 90,
    }));

    const spawnWaveBoss = () => {
      enemies.push({
        x: W * 0.5,
        y: -50,
        vx: 110,
        vy: 35,
        r: 40,
        hp: 16 + wave * 4,
        maxHp: 16 + wave * 4,
        kind: 'boss',
        shootCd: 1.0,
      });
    };

    const restartGame = () => {
      started = true;
      gameOver = false;
      score = 0;
      wave = 1;
      lives = 3;
      shieldTimer = 2;
      spreadTimer = 0;
      rapidTimer = 0;
      waveKills = 0;
      shipX = W * 0.5;
      shipY = H - 74;
      bullets = [];
      enemies = [];
      drops = [];
      sharedMiniNet.updatePresence({ game: 'astro-blaster', score: 0, alive: true });
    };

    const finishGame = () => {
      if (gameOver) return;
      gameOver = true;
      GtaAudio.playBack();
      if (score > bestRef.current) {
        bestRef.current = score;
        setBestScore(score);
        try {
          localStorage.setItem('astroBlaster.bestScore', String(score));
        } catch {
          // ignore
        }
      }
      recordArcadeScore('astro-blaster', score, wave >= 2);
      sharedMiniNet.updatePresence({ game: 'astro-blaster', score, alive: false });
    };

    const toCoords = (cx: number, cy: number) => {
      const r = canvas.getBoundingClientRect();
      return { x: ((cx - r.left) / r.width) * W, y: ((cy - r.top) / r.height) * H };
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDown = true;
      pointerTarget = toCoords(e.clientX, e.clientY);
      if (!started || gameOver) restartGame();
    };
    const onPointerMove = (e: PointerEvent) => {
      if (pointerDown) pointerTarget = toCoords(e.clientX, e.clientY);
    };
    const onPointerUp = () => {
      pointerDown = false;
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
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    let prev = performance.now();

    const loop = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.032, (now - prev) / 1000);
      prev = now;

      for (const st of stars) {
        st.y += st.spd * dt;
        if (st.y > H) {
          st.y = -4;
          st.x = Math.random() * W;
        }
      }

      if (started && !gameOver) {
        if (shieldTimer > 0) shieldTimer = Math.max(0, shieldTimer - dt);
        if (spreadTimer > 0) spreadTimer = Math.max(0, spreadTimer - dt);
        if (rapidTimer > 0) rapidTimer = Math.max(0, rapidTimer - dt);

        let mx = 0;
        let my = 0;
        if (keys.has('ArrowLeft') || keys.has('KeyA')) mx -= 1;
        if (keys.has('ArrowRight') || keys.has('KeyD')) mx += 1;
        if (keys.has('ArrowUp') || keys.has('KeyW')) my -= 1;
        if (keys.has('ArrowDown') || keys.has('KeyS')) my += 1;
        if (mx !== 0 || my !== 0) {
          const len = Math.hypot(mx, my) || 1;
          shipX += (mx / len) * 430 * dt;
          shipY += (my / len) * 380 * dt;
        } else if (pointerDown) {
          shipX += (pointerTarget.x - shipX) * Math.min(1, dt * 12);
          shipY += (pointerTarget.y - shipY) * Math.min(1, dt * 12);
        }
        shipX = Math.max(28, Math.min(W - 28, shipX));
        shipY = Math.max(60, Math.min(H - 28, shipY));

        fireCd -= dt;
        if (fireCd <= 0) {
          fireCd = rapidTimer > 0 ? 0.08 : 0.16;
          bullets.push({ x: shipX, y: shipY - 22, vx: 0, vy: -640 });
          if (spreadTimer > 0) {
            bullets.push({ x: shipX - 10, y: shipY - 16, vx: -140, vy: -610 });
            bullets.push({ x: shipX + 10, y: shipY - 16, vx: 140, vy: -610 });
          }
        }

        spawnTimer -= dt;
        if (spawnTimer <= 0 && !enemies.some((e) => e.kind === 'boss')) {
          spawnTimer = Math.max(0.32, 0.95 - wave * 0.07);
          const isZig = Math.random() < 0.35;
          enemies.push({
            x: 44 + Math.random() * (W - 88),
            y: -26,
            vx: isZig ? (Math.random() < 0.5 ? -120 : 120) : 0,
            vy: 95 + wave * 14,
            r: isZig ? 20 : 17,
            hp: isZig ? 2 : 1,
            maxHp: isZig ? 2 : 1,
            kind: isZig ? 'zig' : 'scout',
            shootCd: 1.5 + Math.random() * 1.5,
          });
        }

        for (let i = bullets.length - 1; i >= 0; i--) {
          const b = bullets[i];
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.y < -20 || b.y > H + 20 || b.x < -20 || b.x > W + 20) {
            bullets.splice(i, 1);
            continue;
          }
          if (b.enemy) {
            if (Math.hypot(b.x - shipX, b.y - shipY) < 20) {
              bullets.splice(i, 1);
              if (shieldTimer <= 0) {
                lives -= 1;
                shieldTimer = 1.6;
                GtaAudio.playBack();
                if (lives <= 0) finishGame();
              }
            }
          } else {
            for (let j = enemies.length - 1; j >= 0; j--) {
              const en = enemies[j];
              if (Math.hypot(b.x - en.x, b.y - en.y) < en.r + 5) {
                bullets.splice(i, 1);
                en.hp -= 1;
                if (en.hp <= 0) {
                  score += en.kind === 'boss' ? 300 : en.kind === 'zig' ? 40 : 20;
                  waveKills += 1;
                  GtaAudio.playHover();
                  if (Math.random() < 0.14 || en.kind === 'boss') {
                    const kinds: Drop['kind'][] = ['spread', 'shield', 'rapid'];
                    drops.push({ x: en.x, y: en.y, kind: kinds[Math.floor(Math.random() * kinds.length)] });
                  }
                  enemies.splice(j, 1);
                  if (waveKills >= 12 + wave * 3) {
                    wave += 1;
                    waveKills = 0;
                    if (wave % 3 === 0) spawnWaveBoss();
                  }
                  sharedMiniNet.updatePresence({ game: 'astro-blaster', score, alive: true });
                }
                break;
              }
            }
          }
        }

        for (let i = enemies.length - 1; i >= 0; i--) {
          const en = enemies[i];
          en.x += en.vx * dt;
          if (en.kind === 'boss') {
            if (en.y < 105) en.y += en.vy * dt;
            if (en.x < 60 || en.x > W - 60) en.vx = -en.vx;
          } else {
            en.y += en.vy * dt;
            if (en.x < 28 || en.x > W - 28) en.vx = -en.vx;
          }
          en.shootCd -= dt;
          if (en.shootCd <= 0) {
            en.shootCd = en.kind === 'boss' ? 0.9 : 2.4;
            if (en.kind === 'boss' || Math.random() < 0.45) {
              bullets.push({ x: en.x, y: en.y + en.r, vx: 0, vy: 260, enemy: true });
            }
          }
          if (Math.hypot(en.x - shipX, en.y - shipY) < en.r + 16) {
            if (en.kind !== 'boss') enemies.splice(i, 1);
            if (shieldTimer <= 0) {
              lives -= 1;
              shieldTimer = 1.6;
              GtaAudio.playBack();
              if (lives <= 0) finishGame();
            }
            continue;
          }
          if (en.y > H + 40) enemies.splice(i, 1);
        }

        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          d.y += 130 * dt;
          if (Math.hypot(d.x - shipX, d.y - shipY) < 28) {
            if (d.kind === 'spread') spreadTimer = 10;
            else if (d.kind === 'shield') shieldTimer = 7;
            else rapidTimer = 8;
            GtaAudio.playSelect();
            drops.splice(i, 1);
          } else if (d.y > H + 25) {
            drops.splice(i, 1);
          }
        }
      }

      // Render
      ctx.fillStyle = '#050816';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.7)';
      for (const st of stars) {
        ctx.fillRect(st.x, st.y, st.s, st.s);
      }

      // Bullets
      for (const b of bullets) {
        ctx.fillStyle = b.enemy ? '#f43f5e' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.enemy ? 5 : 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Drops
      for (const d of drops) {
        ctx.fillStyle = d.kind === 'spread' ? '#a78bfa' : d.kind === 'shield' ? '#4ade80' : '#facc15';
        ctx.beginPath();
        ctx.arc(d.x, d.y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 11px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(d.kind === 'spread' ? '3X' : d.kind === 'shield' ? 'SH' : 'RF', d.x, d.y + 4);
      }

      // Enemies
      for (const en of enemies) {
        ctx.fillStyle = en.kind === 'boss' ? '#a855f7' : en.kind === 'zig' ? '#f97316' : '#f43f5e';
        ctx.beginPath();
        ctx.arc(en.x, en.y, en.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(en.x - en.r * 0.3, en.y + 2, 4, 0, Math.PI * 2);
        ctx.arc(en.x + en.r * 0.3, en.y + 2, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Player Ship
      ctx.save();
      ctx.translate(shipX, shipY);
      if (shieldTimer > 0) {
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.75)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 28, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(0, -22);
      ctx.lineTo(18, 16);
      ctx.lineTo(0, 9);
      ctx.lineTo(-18, 16);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 20px "Chakra Petch", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`WAVE ${wave}  ·  SCORE ${score}`, 24, 36);
      ctx.textAlign = 'right';
      ctx.fillText(`LIVES: ${'▲'.repeat(Math.max(0, lives))}`, W - 24, 36);

      if (!started) {
        ctx.fillStyle = 'rgba(5, 8, 22, 0.76)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#a78bfa';
        ctx.font = 'bold 44px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('ASTRO SKY BLASTER', W / 2, H / 2 - 24);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 18px "Chakra Petch", sans-serif';
        ctx.fillText('WASD / Arrows or Drag to pilot · Auto-lasers & Boss Waves!', W / 2, H / 2 + 16);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText('Click or Press Space to Launch', W / 2, H / 2 + 52);
      }

      if (gameOver) {
        ctx.fillStyle = 'rgba(5, 8, 22, 0.82)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#f43f5e';
        ctx.font = 'bold 46px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('SHIP DOWN!', W / 2, H / 2 - 42);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 28px "Chakra Petch", sans-serif';
        ctx.fillText(`SCORE: ${score}  ·  BEST: ${bestRef.current}`, W / 2, H / 2 + 10);
        ctx.fillStyle = '#a78bfa';
        ctx.font = '700 18px "Chakra Petch", sans-serif';
        ctx.fillText('Click or Press Space to Relaunch', W / 2, H / 2 + 56);
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  return (
    <div className="ac-root">
      <div className="ac-topbar">
        <div className="ac-group">
          <button className="ac-btn" onClick={onBackToMenu}>← 3D City</button>
          <span className="ac-pill">🏆 Best: {bestScore}</span>
          {rivals.length > 0 && <span className="ac-pill">🌐 {rivals.length} Rival(s)</span>}
        </div>
      </div>
      <div className="ac-stage">
        <canvas ref={canvasRef} width={W} height={H} className="ac-canvas" />
      </div>
      <div className="ac-hint">Move with WASD/Arrows or Touch-Drag · Auto-fire · Catch 3X, Shield &amp; Rapid Fire!</div>
    </div>
  );
}
