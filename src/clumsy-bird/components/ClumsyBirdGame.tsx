import { useEffect, useRef, useState } from 'react';
import { recordArcadeScore } from '../../shared/arcade/ArcadePlatform';
import { MiniNetPeerInfo, sharedMiniNet } from '../../shared/arcade/MiniNet';
import '../styles/clumsy-bird.css';

interface ClumsyBirdGameProps {
  onBackToMenu: () => void;
}

interface PipePair {
  x: number;
  gapTop: number;
  gapHeight: number;
  scored: boolean;
}

type Phase = 'title' | 'ready' | 'playing' | 'dying' | 'gameover';

const W = 900;
const H = 600;
const GROUND_H = 96;
const BIRD_W = 85;
const BIRD_H = 60;
const PIPE_W = 112;
const PIPE_CAP_SRC_W = 148;
const PIPE_SRC_H = 1664;

export default function ClumsyBirdGame({ onBackToMenu }: ClumsyBirdGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('clumsyBird.bestScore') || '0');
    } catch {
      return 0;
    }
  });
  const [rivals, setRivals] = useState<MiniNetPeerInfo[]>([]);

  const mutedRef = useRef(false);
  const pausedRef = useRef(false);
  const bestRef = useRef(bestScore);
  const rivalsRef = useRef<MiniNetPeerInfo[]>([]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    sharedMiniNet.updatePresence({ game: 'clumsy-bird', score: 0, alive: true, meta: { y: 260 } });
    const unsub = sharedMiniNet.subscribe((snap) => {
      const others = snap.peers.filter((p) => !p.isSelf && p.game === 'clumsy-bird');
      rivalsRef.current = others;
      setRivals(others);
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

    // Load gamefont relatively so both root (/) and GitHub Pages (/mini-battle/) resolve cleanly
    if (typeof FontFace !== 'undefined') {
      const ff = new FontFace(
        'clumsygamefont',
        "url('./clumsy-bird/data/css/gamefont.woff') format('woff'), url('./clumsy-bird/data/css/gamefont.ttf') format('truetype')",
      );
      ff.load().then((loaded) => {
        document.fonts.add(loaded);
      }).catch(() => {});
    }

    // Load original Clumsy Bird images from public/clumsy-bird/data/img/
    const loadImg = (name: string) => {
      const img = new Image();
      img.src = `./clumsy-bird/data/img/${name}`;
      return img;
    };

    const imgs = {
      bg: loadImg('bg.png'),
      clumsy: loadImg('clumsy.png'),
      pipe: loadImg('pipe.png'),
      ground: loadImg('ground.png'),
      logo: loadImg('logo.png'),
      getready: loadImg('getready.png'),
      gameover: loadImg('gameover.png'),
      gameoverbg: loadImg('gameoverbg.png'),
      newBadge: loadImg('new.png'),
    };

    // Original Clumsy Bird audio
    const makeAudio = (src: string, loop = false, vol = 0.5) => {
      const a = new Audio(src);
      a.loop = loop;
      a.volume = vol;
      return a;
    };

    const bgm = makeAudio('./clumsy-bird/data/bgm/theme.mp3', true, 0.35);
    const sfxWing = './clumsy-bird/data/sfx/wing.mp3';
    const sfxHit = './clumsy-bird/data/sfx/hit.mp3';
    const sfxLose = './clumsy-bird/data/sfx/lose.mp3';

    const playSfx = (src: string, vol = 0.6) => {
      if (mutedRef.current) return;
      try {
        const a = new Audio(src);
        a.volume = vol;
        void a.play().catch(() => {});
      } catch {
        // ignore
      }
    };

    const startBgm = () => {
      if (mutedRef.current) {
        bgm.pause();
        return;
      }
      void bgm.play().catch(() => {});
    };

    let phase: Phase = 'title';
    let score = 0;
    let isNewHi = false;
    let readyTimer = 0;
    let flashAlpha = 0;
    let groundOffset = 0;
    let bgOffset = 0;
    let birdY = 230;
    let birdVy = 0;
    let birdAngle = 0;
    let wingFrame = 0;
    let wingClock = 0;
    let spawnTimer = 0;
    let pipes: PipePair[] = [];
    let lastPresenceSent = 0;

    const resetRun = () => {
      phase = 'ready';
      score = 0;
      isNewHi = false;
      readyTimer = 0.9;
      flashAlpha = 0;
      birdY = H / 2 - 60;
      birdVy = 0;
      birdAngle = 0;
      spawnTimer = 0.5;
      pipes = [];
      startBgm();
      sharedMiniNet.updatePresence({ game: 'clumsy-bird', score: 0, alive: true, meta: { y: birdY } });
    };

    const flap = () => {
      if (pausedRef.current) return;
      if (phase === 'title') {
        resetRun();
        return;
      }
      if (phase === 'ready') {
        phase = 'playing';
        birdVy = -415;
        birdAngle = -0.52;
        playSfx(sfxWing, 0.55);
        return;
      }
      if (phase === 'playing') {
        birdVy = -415;
        birdAngle = -0.52;
        playSfx(sfxWing, 0.55);
        return;
      }
      if (phase === 'gameover') {
        resetRun();
      }
    };

    const triggerCrash = () => {
      if (phase !== 'playing') return;
      phase = 'dying';
      flashAlpha = 0.85;
      bgm.pause();
      playSfx(sfxLose, 0.65);

      if (score > bestRef.current) {
        bestRef.current = score;
        isNewHi = true;
        setBestScore(score);
        try {
          localStorage.setItem('clumsyBird.bestScore', String(score));
        } catch {
          // ignore
        }
      }
      recordArcadeScore('clumsy-bird', score, score >= 5);
      sharedMiniNet.updatePresence({ game: 'clumsy-bird', score, alive: false, meta: { y: birdY } });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        flap();
      } else if (e.code === 'KeyM') {
        setMuted((m) => {
          const next = !m;
          mutedRef.current = next;
          if (next) bgm.pause();
          else if (phase === 'playing' || phase === 'ready') startBgm();
          return next;
        });
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        setPaused((p) => !p);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      e.preventDefault();
      flap();
    };

    window.addEventListener('keydown', onKeyDown);
    canvas.addEventListener('pointerdown', onPointerDown);

    let prev = performance.now();

    const loop = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.035, (now - prev) / 1000);
      prev = now;

      if (!pausedRef.current) {
        wingClock += dt;
        if (wingClock > 0.1) {
          wingClock = 0;
          wingFrame = (wingFrame + 1) % 3;
        }

        if (flashAlpha > 0) {
          flashAlpha = Math.max(0, flashAlpha - dt * 2.8);
        }

        if (phase === 'title' || phase === 'ready' || phase === 'playing') {
          groundOffset = (groundOffset + 235 * dt) % W;
          bgOffset = (bgOffset + 38 * dt) % W;
        }

        if (phase === 'title') {
          birdY = H / 2 - 70 + Math.sin(now * 0.0045) * 14;
          birdAngle = 0;
        } else if (phase === 'ready') {
          readyTimer -= dt;
          birdY = H / 2 - 55 + Math.sin(now * 0.006) * 10;
          if (readyTimer <= 0) {
            phase = 'playing';
          }
        } else if (phase === 'playing') {
          const gravity = 1320;
          birdVy += gravity * dt;
          birdY += birdVy * dt;

          if (birdVy > 110) {
            birdAngle = Math.min(0.85, birdAngle + dt * 3.4);
          } else {
            birdAngle = Math.max(-0.52, birdAngle - dt * 6.0);
          }

          spawnTimer -= dt;
          if (spawnTimer <= 0) {
            spawnTimer = 1.48;
            const gapHeight = 166;
            const minTop = 78;
            const maxTop = H - GROUND_H - gapHeight - 78;
            const gapTop = minTop + Math.random() * Math.max(40, maxTop - minTop);
            pipes.push({
              x: W + 40,
              gapTop,
              gapHeight,
              scored: false,
            });
          }

          const birdCenterX = 180 + BIRD_W * 0.5;
          const hitPadX = 16;
          const hitPadY = 12;
          const bx0 = 180 + hitPadX;
          const bx1 = 180 + BIRD_W - hitPadX;
          const by0 = birdY + hitPadY;
          const by1 = birdY + BIRD_H - hitPadY;

          for (let i = pipes.length - 1; i >= 0; i--) {
            const p = pipes[i];
            p.x -= 235 * dt;

            if (!p.scored && p.x + PIPE_W * 0.5 < birdCenterX) {
              p.scored = true;
              score += 1;
              playSfx(sfxHit, 0.55);
            }

            if (bx1 > p.x + 8 && bx0 < p.x + PIPE_W - 8) {
              if (by0 < p.gapTop || by1 > p.gapTop + p.gapHeight) {
                triggerCrash();
              }
            }

            if (p.x < -PIPE_W - 20) {
              pipes.splice(i, 1);
            }
          }

          if (by1 >= H - GROUND_H || birdY < -70) {
            birdY = Math.min(birdY, H - GROUND_H - BIRD_H + 8);
            triggerCrash();
          }

          if (now - lastPresenceSent > 240) {
            lastPresenceSent = now;
            sharedMiniNet.updatePresence({
              game: 'clumsy-bird',
              score,
              alive: true,
              meta: { y: Math.round(birdY) },
            });
          }
        } else if (phase === 'dying') {
          birdVy += 1600 * dt;
          birdY += birdVy * dt;
          birdAngle = Math.min(Math.PI * 0.5, birdAngle + dt * 6);
          if (birdY >= H - GROUND_H - BIRD_H + 10) {
            birdY = H - GROUND_H - BIRD_H + 10;
            phase = 'gameover';
          }
        }
      }

      // Draw scene
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#0099cc';
      ctx.fillRect(0, 0, W, H);

      if (imgs.bg.complete && imgs.bg.naturalWidth > 0) {
        const bgW = W;
        ctx.drawImage(imgs.bg, -bgOffset, 0, bgW, H);
        ctx.drawImage(imgs.bg, bgW - bgOffset, 0, bgW, H);
      }

      // Draw pipes
      if (imgs.pipe.complete && imgs.pipe.naturalWidth > 0) {
        for (const p of pipes) {
          // Top pipe (normal orientation, cap at bottom)
          ctx.drawImage(
            imgs.pipe,
            0,
            0,
            PIPE_CAP_SRC_W,
            PIPE_SRC_H,
            p.x,
            p.gapTop - PIPE_SRC_H,
            PIPE_W,
            PIPE_SRC_H,
          );

          // Bottom pipe (vertically flipped so cap is at top)
          ctx.save();
          ctx.translate(p.x, p.gapTop + p.gapHeight);
          ctx.scale(1, -1);
          ctx.drawImage(
            imgs.pipe,
            0,
            0,
            PIPE_CAP_SRC_W,
            PIPE_SRC_H,
            0,
            -PIPE_SRC_H,
            PIPE_W,
            PIPE_SRC_H,
          );
          ctx.restore();
        }
      }

      // Draw Netlib ghost rivals flying alongside!
      if (imgs.clumsy.complete && imgs.clumsy.naturalWidth > 0 && rivalsRef.current.length > 0) {
        rivalsRef.current.forEach((rival, idx) => {
          const ry = typeof rival.meta?.y === 'number' ? rival.meta.y : 220 + idx * 35;
          ctx.save();
          ctx.globalAlpha = rival.alive ? 0.45 : 0.18;
          ctx.translate(180 + BIRD_W * 0.5 - (idx + 1) * 28, ry + BIRD_H * 0.5);
          ctx.drawImage(imgs.clumsy, wingFrame * BIRD_W, 0, BIRD_W, BIRD_H, -BIRD_W * 0.5, -BIRD_H * 0.5, BIRD_W, BIRD_H);
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 14px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${rival.name} (${rival.score})`, 0, -BIRD_H * 0.5 - 6);
          ctx.restore();
        });
      }

      // Draw player bird
      if (imgs.clumsy.complete && imgs.clumsy.naturalWidth > 0) {
        ctx.save();
        ctx.translate(180 + BIRD_W * 0.5, birdY + BIRD_H * 0.5);
        ctx.rotate(birdAngle);
        ctx.drawImage(
          imgs.clumsy,
          wingFrame * BIRD_W,
          0,
          BIRD_W,
          BIRD_H,
          -BIRD_W * 0.5,
          -BIRD_H * 0.5,
          BIRD_W,
          BIRD_H,
        );
        ctx.restore();
      }

      // Scrolling ground
      if (imgs.ground.complete && imgs.ground.naturalWidth > 0) {
        ctx.drawImage(imgs.ground, -groundOffset, H - GROUND_H, W, GROUND_H);
        ctx.drawImage(imgs.ground, W - groundOffset, H - GROUND_H, W, GROUND_H);
      }

      // HUD & Screen overlays
      if (phase === 'title') {
        if (imgs.logo.complete && imgs.logo.naturalWidth > 0) {
          const lw = imgs.logo.naturalWidth;
          const lh = imgs.logo.naturalHeight;
          ctx.drawImage(imgs.logo, (W - lw) / 2, H / 2 - lh - 20);
        }
        ctx.fillStyle = '#0f172a';
        ctx.font = '24px clumsygamefont, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('PRESS SPACE OR CLICK TO FLY', W / 2, H / 2 + 52);
        ctx.font = '16px clumsygamefont, sans-serif';
        ctx.fillText(`BEST SCORE: ${bestRef.current}`, W / 2, H / 2 + 92);
      } else if (phase === 'ready') {
        if (imgs.getready.complete && imgs.getready.naturalWidth > 0) {
          const gw = imgs.getready.naturalWidth;
          const gh = imgs.getready.naturalHeight;
          ctx.drawImage(imgs.getready, (W - gw) / 2, H / 2 - gh / 2 - 30);
        }
      } else if (phase === 'playing' || phase === 'dying') {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 7;
        ctx.font = '68px clumsygamefont, sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeText(String(score), W / 2, 86);
        ctx.fillText(String(score), W / 2, 86);
      } else if (phase === 'gameover') {
        if (imgs.gameover.complete && imgs.gameover.naturalWidth > 0) {
          const ow = imgs.gameover.naturalWidth;
          const oh = imgs.gameover.naturalHeight;
          ctx.drawImage(imgs.gameover, (W - ow) / 2, 86, ow, oh);
        }
        if (imgs.gameoverbg.complete && imgs.gameoverbg.naturalWidth > 0) {
          const bw = Math.min(460, imgs.gameoverbg.naturalWidth);
          const bh = Math.min(220, imgs.gameoverbg.naturalHeight);
          const bx = (W - bw) / 2;
          const by = 215;
          ctx.drawImage(imgs.gameoverbg, bx, by, bw, bh);

          if (isNewHi && imgs.newBadge.complete && imgs.newBadge.naturalWidth > 0) {
            ctx.drawImage(imgs.newBadge, bx + 22, by + 22, 64, 54);
          }

          ctx.fillStyle = '#0f172a';
          ctx.textAlign = 'center';
          ctx.font = '32px clumsygamefont, sans-serif';
          ctx.fillText(`SCORE: ${score}`, W / 2, by + 84);
          ctx.fillText(`BEST: ${bestRef.current}`, W / 2, by + 136);
          ctx.font = '18px clumsygamefont, sans-serif';
          ctx.fillStyle = '#0369a1';
          ctx.fillText('SPACE OR CLICK TO RETRY', W / 2, by + 188);
        }
      }

      if (pausedRef.current) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.58)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#fef08a';
        ctx.font = '48px clumsygamefont, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('PAUSED', W / 2, H / 2);
      }

      if (flashAlpha > 0) {
        ctx.fillStyle = `rgba(255,255,255,${flashAlpha})`;
        ctx.fillRect(0, 0, W, H);
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      canvas.removeEventListener('pointerdown', onPointerDown);
      bgm.pause();
    };
  }, []);

  const toggleMute = () => {
    setMuted((m) => !m);
  };

  return (
    <div className="cb-root">
      <div className="cb-topbar">
        <div className="cb-topbar-group">
          <button className="cb-btn" onClick={onBackToMenu}>
            ← 3D City
          </button>
          <span className="cb-pill">🏆 Best: {bestScore}</span>
          {rivals.length > 0 && (
            <span className="cb-pill">🌐 {rivals.length} Live Netlib Rival(s)</span>
          )}
        </div>
        <div className="cb-topbar-group">
          <button className="cb-btn" onClick={() => setPaused((p) => !p)}>
            {paused ? '▶ Resume (P)' : '⏸ Pause (P)'}
          </button>
          <button className="cb-btn" onClick={toggleMute}>
            {muted ? '🔇 Muted (M)' : '🔊 Sound (M)'}
          </button>
        </div>
      </div>

      <div className="cb-stage-wrap">
        <canvas ref={canvasRef} width={W} height={H} className="cb-canvas" />
      </div>

      <div className="cb-controls-hint">
        Click / Tap / Space to Flap · M to Mute · P to Pause · Pipe Park District
      </div>
    </div>
  );
}
