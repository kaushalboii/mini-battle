import { useEffect, useRef, useState } from 'react';
import { GtaAudio } from '../../racing/utils/gtaAudio';
import { recordArcadeScore } from '../../shared/arcade/ArcadePlatform';
import { MiniNetPeerInfo, sharedMiniNet } from '../../shared/arcade/MiniNet';
import '../styles/arcade-classics.css';

interface TrafficDashGameProps {
  onBackToMenu: () => void;
}

interface Lane {
  row: number;
  kind: 'grass' | 'road';
  dir: 1 | -1;
  speed: number;
  cars: Array<{ x: number; w: number; color: string }>;
  coinX: number | null;
}

const W = 960;
const H = 600;
const CELL = 52;
const COLS = 15;

export default function TrafficDashGame({ onBackToMenu }: TrafficDashGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('trafficDash.bestScore') || '0');
    } catch {
      return 0;
    }
  });
  const [rivals, setRivals] = useState<MiniNetPeerInfo[]>([]);
  const bestRef = useRef(bestScore);

  useEffect(() => {
    sharedMiniNet.updatePresence({ game: 'traffic-dash', score: 0, alive: true });
    const unsub = sharedMiniNet.subscribe((snap) => {
      setRivals(snap.peers.filter((p) => !p.isSelf && p.game === 'traffic-dash'));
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

    let playerCol = Math.floor(COLS / 2);
    let playerRow = 0;
    let maxRow = 0;
    let coins = 0;
    let gameOver = false;
    let camRow = 0;
    const lanes = new Map<number, Lane>();

    const makeLane = (row: number): Lane => {
      if (row <= 1 || row % 5 === 0) {
        return { row, kind: 'grass', dir: 1, speed: 0, cars: [], coinX: Math.random() < 0.35 ? Math.floor(Math.random() * COLS) * CELL : null };
      }
      const dir: 1 | -1 = row % 2 === 0 ? 1 : -1;
      const speed = 95 + Math.min(220, row * 3.5) + Math.random() * 65;
      const carCount = 2 + (row % 3);
      const colors = ['#facc15', '#ef4444', '#38bdf8', '#a855f7', '#fb923c'];
      const cars: Lane['cars'] = [];
      for (let i = 0; i < carCount; i++) {
        const w = Math.random() < 0.3 ? 96 : 64;
        cars.push({
          x: i * (W / carCount) + Math.random() * 40,
          w,
          color: colors[(row + i) % colors.length],
        });
      }
      return {
        row,
        kind: 'road',
        dir,
        speed,
        cars,
        coinX: Math.random() < 0.28 ? Math.floor(Math.random() * COLS) * CELL : null,
      };
    };

    const ensureLanes = (fromRow: number, toRow: number) => {
      for (let r = fromRow; r <= toRow; r++) {
        if (!lanes.has(r)) lanes.set(r, makeLane(r));
      }
    };

    const restart = () => {
      lanes.clear();
      playerCol = Math.floor(COLS / 2);
      playerRow = 0;
      maxRow = 0;
      coins = 0;
      camRow = 0;
      gameOver = false;
      ensureLanes(-4, 24);
      sharedMiniNet.updatePresence({ game: 'traffic-dash', score: 0, alive: true });
    };

    restart();

    const finishGame = () => {
      if (gameOver) return;
      gameOver = true;
      const total = maxRow + coins * 3;
      GtaAudio.playBack();
      if (total > bestRef.current) {
        bestRef.current = total;
        setBestScore(total);
        try {
          localStorage.setItem('trafficDash.bestScore', String(total));
        } catch {
          // ignore
        }
      }
      recordArcadeScore('traffic-dash', total, maxRow >= 20);
      sharedMiniNet.updatePresence({ game: 'traffic-dash', score: total, alive: false });
    };

    const hop = (dc: number, dr: number) => {
      if (gameOver) {
        restart();
        return;
      }
      playerCol = Math.max(0, Math.min(COLS - 1, playerCol + dc));
      playerRow = Math.max(maxRow - 3, playerRow + dr);
      if (playerRow > maxRow) {
        maxRow = playerRow;
        ensureLanes(maxRow - 6, maxRow + 20);
        sharedMiniNet.updatePresence({ game: 'traffic-dash', score: maxRow + coins * 3, alive: true });
      }
      GtaAudio.playHover();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') {
        e.preventDefault();
        hop(0, 1);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        hop(0, -1);
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        hop(-1, 0);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        hop(1, 0);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (gameOver) {
        restart();
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * W;
      const y = ((e.clientY - rect.top) / rect.height) * H;
      if (y > H * 0.72) hop(0, -1);
      else if (x < W * 0.3) hop(-1, 0);
      else if (x > W * 0.7) hop(1, 0);
      else hop(0, 1);
    };

    window.addEventListener('keydown', onKeyDown);
    canvas.addEventListener('pointerdown', onPointerDown);

    let prev = performance.now();

    const loop = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.032, (now - prev) / 1000);
      prev = now;

      camRow += (playerRow - camRow) * Math.min(1, dt * 8);

      const offsetX = (W - COLS * CELL) * 0.5;
      const px = offsetX + playerCol * CELL + CELL * 0.5;

      for (const lane of lanes.values()) {
        if (lane.kind === 'road') {
          for (const c of lane.cars) {
            c.x += lane.dir * lane.speed * dt;
            if (lane.dir > 0 && c.x > W + 40) c.x = -c.w - 40;
            if (lane.dir < 0 && c.x < -c.w - 40) c.x = W + 40;

            if (!gameOver && lane.row === playerRow) {
              if (px + 14 > c.x && px - 14 < c.x + c.w) {
                finishGame();
              }
            }
          }
        }
        if (!gameOver && lane.row === playerRow && lane.coinX !== null) {
          const cx = offsetX + lane.coinX + CELL * 0.5;
          if (Math.abs(px - cx) < 26) {
            lane.coinX = null;
            coins += 1;
            GtaAudio.playSelect();
          }
        }
      }

      // Render
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, W, H);

      const baseY = H - 140;
      for (const lane of lanes.values()) {
        const ly = baseY - (lane.row - camRow) * CELL;
        if (ly < -CELL || ly > H + CELL) continue;

        if (lane.kind === 'grass') {
          ctx.fillStyle = lane.row % 2 === 0 ? '#4d7c0f' : '#65a30d';
          ctx.fillRect(0, ly, W, CELL);
        } else {
          ctx.fillStyle = '#334155';
          ctx.fillRect(0, ly, W, CELL);
          ctx.fillStyle = 'rgba(250, 204, 21, 0.5)';
          for (let sx = 12; sx < W; sx += 48) {
            ctx.fillRect(sx, ly + CELL * 0.5 - 2, 22, 4);
          }
          for (const c of lane.cars) {
            ctx.fillStyle = c.color;
            ctx.beginPath();
            ctx.roundRect(c.x, ly + 8, c.w, CELL - 16, 8);
            ctx.fill();
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(lane.dir > 0 ? c.x + c.w - 18 : c.x + 6, ly + 12, 12, CELL - 24);
          }
        }

        if (lane.coinX !== null) {
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(offsetX + lane.coinX + CELL * 0.5, ly + CELL * 0.5, 11, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Hero
      const py = baseY - (playerRow - camRow) * CELL + CELL * 0.5;
      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(px - 16, py - 16, 32, 32, 8);
      ctx.fill();
      ctx.stroke();

      const totalScore = maxRow + coins * 3;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.fillRect(20, 20, 215, 56);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 22px "Chakra Petch", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`SCORE ${totalScore}  (🪙 ${coins})`, 34, 55);

      if (gameOver) {
        ctx.fillStyle = 'rgba(2, 6, 23, 0.8)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#f43f5e';
        ctx.font = 'bold 46px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('WIPEOUT!', W / 2, H / 2 - 42);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 28px "Chakra Petch", sans-serif';
        ctx.fillText(`SCORE: ${totalScore}  ·  BEST: ${bestRef.current}`, W / 2, H / 2 + 10);
        ctx.fillStyle = '#34d399';
        ctx.font = '700 18px "Chakra Petch", sans-serif';
        ctx.fillText('Click or Press Space to Dash Again', W / 2, H / 2 + 56);
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      canvas.removeEventListener('pointerdown', onPointerDown);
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
      <div className="ac-hint">WASD / Arrows or Tap Screen Sides to Hop Across Traffic!</div>
    </div>
  );
}
