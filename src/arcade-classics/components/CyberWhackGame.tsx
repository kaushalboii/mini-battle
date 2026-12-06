import { useEffect, useRef, useState } from 'react';
import { GtaAudio } from '../../racing/utils/gtaAudio';
import { recordArcadeScore } from '../../shared/arcade/ArcadePlatform';
import { sharedMiniNet } from '../../shared/arcade/MiniNet';
import '../styles/arcade-classics.css';

interface CyberWhackGameProps {
  onBackToMenu: () => void;
}

interface Pod {
  kind: 'empty' | 'bot' | 'gold' | 'bomb';
  ttl: number;
}

export default function CyberWhackGame({ onBackToMenu }: CyberWhackGameProps) {
  const [pods, setPods] = useState<Pod[]>(() => Array.from({ length: 9 }, () => ({ kind: 'empty', ttl: 0 })));
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [timeLeft, setTimeLeft] = useState(45);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('cyberWhack.bestScore') || '0');
    } catch {
      return 0;
    }
  });

  const scoreRef = useRef(0);
  scoreRef.current = score;

  useEffect(() => {
    sharedMiniNet.updatePresence({ game: 'cyber-whack', score, alive: !finished });
    return () => {
      sharedMiniNet.updatePresence({ game: 'hub', score: 0, alive: true });
    };
  }, [score, finished]);

  useEffect(() => {
    if (!running || finished) return;
    const timer = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          setRunning(false);
          setFinished(true);
          const finalScore = scoreRef.current;
          setBestScore((prev) => {
            const next = Math.max(prev, finalScore);
            try {
              localStorage.setItem('cyberWhack.bestScore', String(next));
            } catch {
              // ignore
            }
            return next;
          });
          recordArcadeScore('cyber-whack', finalScore, finalScore >= 180);
          return 0;
        }
        return t - 1;
      });
    }, 1000);

    const spawner = window.setInterval(() => {
      setPods((prev) =>
        prev.map((p) => {
          if (p.kind !== 'empty') {
            return p.ttl <= 1 ? { kind: 'empty', ttl: 0 } : { ...p, ttl: p.ttl - 1 };
          }
          if (Math.random() < 0.24) {
            const r = Math.random();
            const kind: Pod['kind'] = r < 0.14 ? 'bomb' : r < 0.34 ? 'gold' : 'bot';
            return { kind, ttl: kind === 'gold' ? 3 : 4 };
          }
          return p;
        }),
      );
    }, 340);

    return () => {
      window.clearInterval(timer);
      window.clearInterval(spawner);
    };
  }, [running, finished]);

  const startRound = () => {
    setPods(Array.from({ length: 9 }, () => ({ kind: 'empty', ttl: 0 })));
    setScore(0);
    setCombo(0);
    setTimeLeft(45);
    setFinished(false);
    setRunning(true);
    GtaAudio.playSelect();
  };

  const smashPod = (idx: number) => {
    if (!running || finished) return;
    const pod = pods[idx];
    if (pod.kind === 'empty') {
      setCombo(0);
      return;
    }
    if (pod.kind === 'bomb') {
      GtaAudio.playBack();
      setCombo(0);
      setScore((s) => Math.max(0, s - 20));
    } else {
      GtaAudio.playSelect();
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      const fever = nextCombo >= 5 ? 2 : 1;
      const pts = (pod.kind === 'gold' ? 35 : 15) * fever;
      setScore((s) => s + pts);
    }
    setPods((prev) => prev.map((p, i) => (i === idx ? { kind: 'empty', ttl: 0 } : p)));
  };

  return (
    <div className="ac-root">
      <div className="ac-topbar">
        <div className="ac-group">
          <button className="ac-btn" onClick={onBackToMenu}>← 3D City</button>
          <span className="ac-pill">⏱ {timeLeft}s</span>
          <span className="ac-pill">Score: {score}</span>
          <span className="ac-pill">🏆 Best: {bestScore}</span>
          {combo >= 5 && <span className="ac-pill" style={{ borderColor: '#facc15', color: '#fde047' }}>🔥 FEVER 2× ({combo})</span>}
        </div>
      </div>

      <div
        style={{
          width: 'min(92vw, 480px)',
          aspectRatio: '1 / 1',
          background: '#0f172a',
          borderRadius: 22,
          padding: 18,
          border: '2px solid rgba(251, 113, 133, 0.5)',
          boxShadow: '0 24px 60px rgba(0,0,0,0.65)',
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 14,
          position: 'relative',
        }}
      >
        {pods.map((pod, idx) => (
          <button
            key={idx}
            onPointerDown={() => smashPod(idx)}
            style={{
              borderRadius: 18,
              border: '2px solid rgba(255,255,255,0.14)',
              background:
                pod.kind === 'gold'
                  ? 'linear-gradient(135deg, #facc15, #ea580c)'
                  : pod.kind === 'bot'
                    ? 'linear-gradient(135deg, #38bdf8, #2563eb)'
                    : pod.kind === 'bomb'
                      ? 'linear-gradient(135deg, #ef4444, #7f1d1d)'
                      : '#1e293b',
              fontSize: '2.5rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transform: pod.kind === 'empty' ? 'scale(0.95)' : 'scale(1.03)',
              transition: 'transform 0.08s ease, background 0.1s ease',
            }}
          >
            {pod.kind === 'gold' ? '🤖✨' : pod.kind === 'bot' ? '🤖' : pod.kind === 'bomb' ? '💣' : '⭕'}
          </button>
        ))}

        {(!running || finished) && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(2, 6, 23, 0.84)',
              borderRadius: 20,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              textAlign: 'center',
              padding: 20,
            }}
          >
            <strong style={{ fontSize: '2rem', color: '#fb7185' }}>
              {finished ? 'TIME UP!' : 'CYBER BOT SMASH'}
            </strong>
            <span>
              {finished
                ? `Final Score: ${score} · Best: ${bestScore}`
                : 'Smash 🤖 (+15) & 🤖✨ (+35) · Avoid 💣 · 5+ Combo = 2× Fever!'}
            </span>
            <button className="ac-btn" onClick={startRound}>
              {finished ? 'Play Again' : 'Start 45s Smash'}
            </button>
          </div>
        )}
      </div>

      <div className="ac-hint">Click or Tap bots fast · Avoid Bombs · Build 5-hit Fever Mode!</div>
    </div>
  );
}
