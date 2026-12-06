import { useCallback, useEffect, useRef, useState } from 'react';
import { GtaAudio } from '../../racing/utils/gtaAudio';
import { recordArcadeScore } from '../../shared/arcade/ArcadePlatform';
import { sharedMiniNet } from '../../shared/arcade/MiniNet';
import '../styles/arcade-classics.css';

interface City2048GameProps {
  onBackToMenu: () => void;
}

const TILE_COLORS: Record<number, { bg: string; fg: string }> = {
  0: { bg: 'rgba(30, 41, 59, 0.72)', fg: 'transparent' },
  2: { bg: '#e2e8f0', fg: '#0f172a' },
  4: { bg: '#fde68a', fg: '#0f172a' },
  8: { bg: '#fdba74', fg: '#0f172a' },
  16: { bg: '#fb923c', fg: '#ffffff' },
  32: { bg: '#f87171', fg: '#ffffff' },
  64: { bg: '#ef4444', fg: '#ffffff' },
  128: { bg: '#facc15', fg: '#0f172a' },
  256: { bg: '#eab308', fg: '#0f172a' },
  512: { bg: '#4ade80', fg: '#0f172a' },
  1024: { bg: '#38bdf8', fg: '#0f172a' },
  2048: { bg: '#a855f7', fg: '#ffffff' },
};

function makeEmpty(size: number): number[][] {
  return Array.from({ length: size }, () => Array(size).fill(0));
}

function addRandomTile(grid: number[][]): number[][] {
  const empty: Array<[number, number]> = [];
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid.length; c++) {
      if (grid[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return grid;
  const [rr, cc] = empty[Math.floor(Math.random() * empty.length)];
  const next = grid.map((row) => [...row]);
  next[rr][cc] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function slideLine(line: number[]): { row: number[]; gain: number } {
  const nonZero = line.filter((v) => v !== 0);
  const merged: number[] = [];
  let gain = 0;
  for (let i = 0; i < nonZero.length; i++) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const val = nonZero[i] * 2;
      merged.push(val);
      gain += val;
      i += 1;
    } else {
      merged.push(nonZero[i]);
    }
  }
  while (merged.length < line.length) merged.push(0);
  return { row: merged, gain };
}

function canMove(grid: number[][]): boolean {
  const n = grid.length;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r][c] === 0) return true;
      if (r + 1 < n && grid[r][c] === grid[r + 1][c]) return true;
      if (c + 1 < n && grid[r][c] === grid[r][c + 1]) return true;
    }
  }
  return false;
}

export default function City2048Game({ onBackToMenu }: City2048GameProps) {
  const [size, setSize] = useState<4 | 5>(4);
  const [grid, setGrid] = useState<number[][]>(() => addRandomTile(addRandomTile(makeEmpty(4))));
  const [prevState, setPrevState] = useState<{ grid: number[][]; score: number } | null>(null);
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('city2048.bestScore') || '0');
    } catch {
      return 0;
    }
  });
  const [gameOver, setGameOver] = useState(false);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    sharedMiniNet.updatePresence({ game: 'city-2048', score, alive: !gameOver });
    return () => {
      sharedMiniNet.updatePresence({ game: 'hub', score: 0, alive: true });
    };
  }, [score, gameOver]);

  const startNew = useCallback((nextSize: 4 | 5 = size) => {
    setSize(nextSize);
    setGrid(addRandomTile(addRandomTile(makeEmpty(nextSize))));
    setPrevState(null);
    setScore(0);
    setGameOver(false);
    GtaAudio.playSelect();
  }, [size]);

  const move = useCallback(
    (dir: 'left' | 'right' | 'up' | 'down') => {
      if (gameOver) return;
      const n = grid.length;
      const next = makeEmpty(n);
      let gain = 0;
      let changed = false;

      for (let i = 0; i < n; i++) {
        let line: number[] = [];
        for (let j = 0; j < n; j++) {
          if (dir === 'left') line.push(grid[i][j]);
          else if (dir === 'right') line.push(grid[i][n - 1 - j]);
          else if (dir === 'up') line.push(grid[j][i]);
          else line.push(grid[n - 1 - j][i]);
        }
        const res = slideLine(line);
        gain += res.gain;
        for (let j = 0; j < n; j++) {
          const val = res.row[j];
          if (dir === 'left') next[i][j] = val;
          else if (dir === 'right') next[i][n - 1 - j] = val;
          else if (dir === 'up') next[j][i] = val;
          else next[n - 1 - j][i] = val;
        }
      }

      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (next[r][c] !== grid[r][c]) changed = true;
        }
      }
      if (!changed) return;

      setPrevState({ grid: grid.map((r) => [...r]), score });
      const withTile = addRandomTile(next);
      const nextScore = score + gain;
      setGrid(withTile);
      setScore(nextScore);
      if (gain > 0) GtaAudio.playHover();

      if (nextScore > bestScore) {
        setBestScore(nextScore);
        try {
          localStorage.setItem('city2048.bestScore', String(nextScore));
        } catch {
          // ignore
        }
      }

      if (!canMove(withTile)) {
        setGameOver(true);
        recordArcadeScore('city-2048', nextScore, nextScore >= 1024);
      }
    },
    [grid, score, bestScore, gameOver],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        move('left');
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        move('right');
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        move('up');
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        move('down');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move]);

  const undo = () => {
    if (!prevState) return;
    setGrid(prevState.grid);
    setScore(prevState.score);
    setGameOver(false);
    setPrevState(null);
  };

  return (
    <div className="ac-root">
      <div className="ac-topbar">
        <div className="ac-group">
          <button className="ac-btn" onClick={onBackToMenu}>← 3D City</button>
          <span className="ac-pill">Score: {score}</span>
          <span className="ac-pill">🏆 Best: {bestScore}</span>
        </div>
        <div className="ac-group">
          <button className="ac-btn" onClick={undo} disabled={!prevState}>↩ Undo</button>
          <button className="ac-btn" onClick={() => startNew(size === 4 ? 5 : 4)}>
            Grid: {size}×{size}
          </button>
          <button className="ac-btn" onClick={() => startNew(size)}>↻ New</button>
        </div>
      </div>

      <div
        style={{
          width: 'min(92vw, 480px)',
          aspectRatio: '1 / 1',
          background: '#0f172a',
          borderRadius: 20,
          padding: 14,
          border: '2px solid rgba(251, 191, 36, 0.45)',
          boxShadow: '0 24px 60px rgba(0,0,0,0.65)',
          display: 'grid',
          gridTemplateColumns: `repeat(${size}, 1fr)`,
          gap: 10,
          position: 'relative',
        }}
        onPointerDown={(e) => {
          swipeStart.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          if (!swipeStart.current) return;
          const dx = e.clientX - swipeStart.current.x;
          const dy = e.clientY - swipeStart.current.y;
          swipeStart.current = null;
          if (Math.hypot(dx, dy) < 24) return;
          if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
          else move(dy > 0 ? 'down' : 'up');
        }}
      >
        {grid.flat().map((val, idx) => {
          const style = TILE_COLORS[val] || { bg: '#ec4899', fg: '#ffffff' };
          return (
            <div
              key={idx}
              style={{
                background: style.bg,
                color: style.fg,
                borderRadius: 12,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 900,
                fontSize: val >= 1024 ? '1.35rem' : val >= 128 ? '1.65rem' : '2rem',
                transition: 'transform 0.1s ease, background 0.15s ease',
              }}
            >
              {val > 0 ? val : ''}
            </div>
          );
        })}

        {gameOver && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(2,6,23,0.84)',
              borderRadius: 18,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
            }}
          >
            <strong style={{ fontSize: '2rem', color: '#fbbf24' }}>NO MORE MOVES!</strong>
            <span>Score: {score}</span>
            <button className="ac-btn" onClick={() => startNew(size)}>Play Again</button>
          </div>
        )}
      </div>

      <div className="ac-hint">Use Arrow Keys, WASD, or Swipe to merge blocks to 2048!</div>
    </div>
  );
}
