import { useEffect, useRef, useState } from 'react';
import { GtaAudio } from '../../racing/utils/gtaAudio';
import { recordArcadeScore } from '../../shared/arcade/ArcadePlatform';
import { MiniNetPeerInfo, sharedMiniNet } from '../../shared/arcade/MiniNet';
import '../styles/hoops.css';

interface HoopsGameProps {
  onBackToMenu: () => void;
}

const W = 960;
const H = 600;
const FLOOR_Y = 530;
const GRAVITY = 1260;
const BALL_R = 24;

export default function HoopsGame({ onBackToMenu }: HoopsGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<'timed' | 'endless'>('timed');
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('cityHoops.bestScore') || '0');
    } catch {
      return 0;
    }
  });
  const [rivals, setRivals] = useState<MiniNetPeerInfo[]>([]);

  const modeRef = useRef(mode);
  const bestRef = useRef(bestScore);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    sharedMiniNet.updatePresence({ game: 'hoops', score: 0, alive: true });
    const unsub = sharedMiniNet.subscribe((snap) => {
      setRivals(snap.peers.filter((p) => !p.isSelf && p.game === 'hoops'));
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

    let score = 0;
    let streak = 0;
    let timeLeft = 60;
    let gameOver = false;
    let started = false;

    // Hoop state
    let hoopX = 720;
    let hoopY = 235;
    let hoopDir = 1;
    const rimHalf = 46;

    // Ball state
    let ballX = 210;
    let ballY = FLOOR_Y - BALL_R;
    let ballVx = 0;
    let ballVy = 0;
    let ballRot = 0;
    let ballSpin = 0;
    let inFlight = false;
    let touchedRim = false;
    let scoredThisShot = false;
    let prevBallY = ballY;

    // Aim drag
    let dragging = false;
    let dragX = ballX;
    let dragY = ballY;

    // Floating feedback popups
    const popups: Array<{ x: number; y: number; text: string; color: string; life: number }> = [];
    const netSway = { amp: 0, phase: 0 };

    const resetBall = () => {
      inFlight = false;
      touchedRim = false;
      scoredThisShot = false;
      ballVx = 0;
      ballVy = 0;
      ballSpin = 0;
      ballX = 160 + Math.random() * 140;
      ballY = FLOOR_Y - BALL_R;
      prevBallY = ballY;
    };

    const restartGame = () => {
      score = 0;
      streak = 0;
      timeLeft = 60;
      gameOver = false;
      started = true;
      hoopX = 720;
      hoopY = 235;
      resetBall();
      sharedMiniNet.updatePresence({ game: 'hoops', score: 0, alive: true });
    };

    const toCanvasCoords = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * W,
        y: ((clientY - rect.top) / rect.height) * H,
      };
    };

    const onPointerDown = (e: PointerEvent) => {
      const pt = toCanvasCoords(e.clientX, e.clientY);
      if (gameOver) {
        restartGame();
        return;
      }
      if (!started) {
        started = true;
      }
      if (inFlight) return;
      dragging = true;
      dragX = pt.x;
      dragY = pt.y;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const pt = toCanvasCoords(e.clientX, e.clientY);
      dragX = pt.x;
      dragY = pt.y;
    };

    const onPointerUp = () => {
      if (!dragging) return;
      dragging = false;
      if (inFlight || gameOver) return;

      const dx = ballX - dragX;
      const dy = ballY - dragY;
      const pullDist = Math.hypot(dx, dy);
      if (pullDist < 16) return;

      const power = Math.min(220, pullDist) * 6.4;
      const angle = Math.atan2(dy, dx);
      ballVx = Math.cos(angle) * power;
      ballVy = Math.sin(angle) * power;
      ballSpin = (ballVx > 0 ? 1 : -1) * 5.2;
      inFlight = true;
      touchedRim = false;
      scoredThisShot = false;
      GtaAudio.playHover();
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    let prev = performance.now();

    const finishGame = () => {
      if (gameOver) return;
      gameOver = true;
      if (score > bestRef.current) {
        bestRef.current = score;
        setBestScore(score);
        try {
          localStorage.setItem('cityHoops.bestScore', String(score));
        } catch {
          // ignore
        }
      }
      recordArcadeScore('hoops', score, score >= 12);
      sharedMiniNet.updatePresence({ game: 'hoops', score, alive: false });
    };

    const collideCircle = (cx: number, cy: number, cr: number) => {
      const dx = ballX - cx;
      const dy = ballY - cy;
      const dist = Math.hypot(dx, dy);
      const minD = BALL_R + cr;
      if (dist < minD && dist > 0.001) {
        const nx = dx / dist;
        const ny = dy / dist;
        ballX = cx + nx * minD;
        ballY = cy + ny * minD;
        const dot = ballVx * nx + ballVy * ny;
        if (dot < 0) {
          ballVx = (ballVx - 1.72 * dot * nx) * 0.78;
          ballVy = (ballVy - 1.72 * dot * ny) * 0.78;
          touchedRim = true;
        }
      }
    };

    const loop = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.03, (now - prev) / 1000);
      prev = now;

      if (started && !gameOver) {
        if (modeRef.current === 'timed') {
          timeLeft -= dt;
          if (timeLeft <= 0) {
            timeLeft = 0;
            finishGame();
          }
        }

        // Moving hoop when score >= 6
        if (score >= 6) {
          const speed = Math.min(130, 45 + score * 3.5);
          hoopX += hoopDir * speed * dt;
          if (hoopX > 815) {
            hoopX = 815;
            hoopDir = -1;
          } else if (hoopX < 590) {
            hoopX = 590;
            hoopDir = 1;
          }
        }
      }

      if (inFlight) {
        prevBallY = ballY;
        ballVy += GRAVITY * dt;
        ballX += ballVx * dt;
        ballY += ballVy * dt;
        ballRot += ballSpin * dt;

        // Backboard collision (vertical board on right of rim)
        const boardX = hoopX + rimHalf + 14;
        const boardTop = hoopY - 108;
        const boardBottom = hoopY + 20;
        if (
          ballX + BALL_R > boardX &&
          ballX - BALL_R < boardX + 16 &&
          ballY + BALL_R > boardTop &&
          ballY - BALL_R < boardBottom
        ) {
          ballX = boardX - BALL_R;
          ballVx = -Math.abs(ballVx) * 0.72;
          touchedRim = true;
        }

        // Rim left & right lip circles
        collideCircle(hoopX - rimHalf, hoopY, 6);
        collideCircle(hoopX + rimHalf, hoopY, 6);

        // Score detection: crossing hoopY downward between rims
        if (
          !scoredThisShot &&
          ballVy > 0 &&
          prevBallY <= hoopY &&
          ballY > hoopY &&
          Math.abs(ballX - hoopX) < rimHalf - 8
        ) {
          scoredThisShot = true;
          streak += 1;
          const swish = !touchedRim;
          const fireMult = streak >= 3 ? 2 : 1;
          const pts = (swish ? 3 : 2) * fireMult;
          score += pts;
          netSway.amp = 1.0;
          GtaAudio.playSelect();

          popups.push({
            x: hoopX,
            y: hoopY - 40,
            text: swish ? `SWISH! +${pts}` : `+${pts}`,
            color: streak >= 3 ? '#facc15' : swish ? '#4ade80' : '#ffffff',
            life: 1.1,
          });
          sharedMiniNet.updatePresence({ game: 'hoops', score, alive: true });
        }

        // Floor bounce / reset
        if (ballY >= FLOOR_Y - BALL_R) {
          ballY = FLOOR_Y - BALL_R;
          if (!scoredThisShot) {
            if (modeRef.current === 'endless' && started) {
              finishGame();
            } else {
              streak = 0;
            }
          }
          resetBall();
        } else if (ballX > W + 80 || ballX < -80) {
          if (!scoredThisShot) {
            if (modeRef.current === 'endless' && started) {
              finishGame();
            } else {
              streak = 0;
            }
          }
          resetBall();
        }
      }

      if (netSway.amp > 0) {
        netSway.amp = Math.max(0, netSway.amp - dt * 1.8);
        netSway.phase += dt * 18;
      }

      for (let i = popups.length - 1; i >= 0; i--) {
        popups[i].y -= 42 * dt;
        popups[i].life -= dt;
        if (popups[i].life <= 0) popups.splice(i, 1);
      }

      // Draw court backdrop
      const sky = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
      sky.addColorStop(0, '#0f172a');
      sky.addColorStop(0.65, '#1e3a5f');
      sky.addColorStop(1, '#334155');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, FLOOR_Y);

      // Floodlights & distant city silhouette
      ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      [70, 140, 220, 320, 440, 560, 680, 810].forEach((bx, idx) => {
        const bh = 80 + ((idx * 37) % 90);
        ctx.fillRect(bx, FLOOR_Y - bh, 64, bh);
      });

      // Hardwood court floor
      ctx.fillStyle = '#b45309';
      ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
      ctx.fillStyle = '#d97706';
      for (let fx = 0; fx < W; fx += 64) {
        ctx.fillRect(fx, FLOOR_Y, 60, H - FLOOR_Y);
      }
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(0, FLOOR_Y, W, 4);

      // Hoop pole & backboard
      const boardX = hoopX + rimHalf + 14;
      ctx.fillStyle = '#475569';
      ctx.fillRect(boardX + 12, hoopY - 40, 18, FLOOR_Y - (hoopY - 40));

      // Backboard
      ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 4;
      ctx.fillRect(boardX, hoopY - 108, 16, 128);
      ctx.strokeRect(boardX, hoopY - 108, 16, 128);

      // Net
      const swayX = Math.sin(netSway.phase) * 10 * netSway.amp;
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
      ctx.lineWidth = 2.5;
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo(hoopX + (i / 3) * (rimHalf - 6), hoopY + 4);
        ctx.lineTo(hoopX + (i / 3) * (rimHalf * 0.58) + swayX, hoopY + 66);
        ctx.stroke();
      }

      // Aim trajectory preview
      if (dragging && !inFlight) {
        const dx = ballX - dragX;
        const dy = ballY - dragY;
        const pull = Math.hypot(dx, dy);
        if (pull >= 16) {
          const power = Math.min(220, pull) * 6.4;
          const ang = Math.atan2(dy, dx);
          const vx = Math.cos(ang) * power;
          const vy = Math.sin(ang) * power;
          ctx.fillStyle = streak >= 3 ? '#facc15' : 'rgba(255, 255, 255, 0.78)';
          for (let step = 1; step <= 14; step++) {
            const t = step * 0.055;
            const px = ballX + vx * t;
            const py = ballY + vy * t + 0.5 * GRAVITY * t * t;
            if (py > FLOOR_Y) break;
            ctx.beginPath();
            ctx.arc(px, py, Math.max(2, 6 - step * 0.3), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Draw Basketball
      ctx.save();
      ctx.translate(ballX, ballY);
      if (streak >= 3) {
        ctx.shadowColor = '#f97316';
        ctx.shadowBlur = 24;
      }
      ctx.rotate(ballRot);
      const bGrad = ctx.createRadialGradient(-7, -7, 4, 0, 0, BALL_R);
      bGrad.addColorStop(0, '#fdba74');
      bGrad.addColorStop(0.6, '#ea580c');
      bGrad.addColorStop(1, '#9a3412');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.arc(0, 0, BALL_R, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#292524';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-BALL_R, 0);
      ctx.lineTo(BALL_R, 0);
      ctx.moveTo(0, -BALL_R);
      ctx.lineTo(0, BALL_R);
      ctx.stroke();
      ctx.restore();

      // Front rim bar (drawn over ball when falling through)
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hoopX - rimHalf, hoopY);
      ctx.lineTo(hoopX + rimHalf, hoopY);
      ctx.stroke();

      // Popups
      for (const pop of popups) {
        ctx.globalAlpha = Math.min(1, pop.life);
        ctx.fillStyle = pop.color;
        ctx.font = 'bold 26px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pop.text, pop.x, pop.y);
      }
      ctx.globalAlpha = 1;

      // Scoreboard HUD inside canvas
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(24, 22, 230, 74);
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.5)';
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 22, 230, 74);
      ctx.fillStyle = '#fed7aa';
      ctx.font = 'bold 14px "Chakra Petch", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(modeRef.current === 'timed' ? `TIME: ${Math.ceil(timeLeft)}s` : 'ENDLESS STREAK', 38, 46);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 30px "Chakra Petch", sans-serif';
      ctx.fillText(`SCORE ${score}`, 38, 82);

      if (streak >= 2) {
        ctx.fillStyle = streak >= 3 ? '#facc15' : '#4ade80';
        ctx.font = 'bold 18px "Chakra Petch", sans-serif';
        ctx.fillText(streak >= 3 ? `🔥 ON FIRE x2 (${streak})` : `STREAK ${streak}`, 280, 56);
      }

      if (!started) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
        ctx.fillRect(W / 2 - 220, H / 2 - 55, 440, 110);
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 28px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('CITY HOOPS SHOOTOUT', W / 2, H / 2 - 10);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 16px "Chakra Petch", sans-serif';
        ctx.fillText('Pull back anywhere to aim & shoot!', W / 2, H / 2 + 24);
      }

      if (gameOver) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 46px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('BUZZER!', W / 2, H / 2 - 55);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 30px "Chakra Petch", sans-serif';
        ctx.fillText(`FINAL SCORE: ${score}  ·  BEST: ${bestRef.current}`, W / 2, H / 2 + 2);
        ctx.fillStyle = '#fdba74';
        ctx.font = '700 18px "Chakra Petch", sans-serif';
        ctx.fillText('Click / Tap anywhere to shoot again', W / 2, H / 2 + 52);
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
    };
  }, []);

  return (
    <div className="hp-root">
      <div className="hp-topbar">
        <div className="hp-group">
          <button className="hp-btn" onClick={onBackToMenu}>
            ← 3D City
          </button>
          <span className="hp-pill">🏆 Best: {bestScore}</span>
          {rivals.length > 0 && (
            <span className="hp-pill">🌐 {rivals.length} Rival(s)</span>
          )}
        </div>
        <div className="hp-group">
          <button
            className={`hp-btn ${mode === 'timed' ? 'active' : ''}`}
            onClick={() => setMode('timed')}
          >
            ⏱ 60s Arcade
          </button>
          <button
            className={`hp-btn ${mode === 'endless' ? 'active' : ''}`}
            onClick={() => setMode('endless')}
          >
            ♾ Sudden Death
          </button>
        </div>
      </div>

      <div className="hp-stage">
        <canvas ref={canvasRef} width={W} height={H} className="hp-canvas" />
      </div>

      <div className="hp-hint">
        Drag back &amp; release to shoot · Clean swishes = +3 · 3-streak = 2× Fireball!
      </div>
    </div>
  );
}
