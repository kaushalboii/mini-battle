import { useEffect, useRef, useState } from 'react';
import { LastLightAudio } from '../engine/LastLightAudio';
import { LastLightEngine } from '../engine/LastLightEngine';
import { LastLightHudState } from '../types';
import '../styles/last-light.css';

interface LastLightGameProps {
  onBackToMenu: () => void;
}

export default function LastLightGame({ onBackToMenu }: LastLightGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<LastLightEngine | null>(null);

  const [ready, setReady] = useState(false);
  const [loadPct, setLoadPct] = useState(0);
  const [loadLabel, setLoadLabel] = useState('Preparing lighthouse...');
  const [muted, setMuted] = useState(() => LastLightAudio.isMuted());
  const [hud, setHud] = useState<LastLightHudState | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;

    LastLightEngine.create(
      canvas,
      (pct, lbl) => {
        if (!disposed) {
          setLoadPct(pct);
          setLoadLabel(lbl);
        }
      },
      (state) => {
        if (!disposed) setHud(state);
      },
    ).then((eng) => {
      if (disposed) {
        eng.destroy();
        return;
      }
      engineRef.current = eng;
      setReady(true);
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        engineRef.current?.toggleView();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      disposed = true;
      window.removeEventListener('keydown', onKeyDown);
      if (engineRef.current) {
        engineRef.current.destroy();
        engineRef.current = null;
      }
    };
  }, []);

  const toggleMute = () => {
    const next = !muted;
    LastLightAudio.setMuted(next);
    setMuted(next);
  };

  return (
    <div className="ll-root">
      <canvas
        ref={canvasRef}
        className="ll-canvas"
        onPointerMove={(e) => engineRef.current?.onPointerMove(e.clientX, e.clientY)}
        onPointerDown={(e) => engineRef.current?.onPointerDown(e.clientX, e.clientY)}
        onPointerUp={() => engineRef.current?.onPointerUp()}
        onPointerCancel={() => engineRef.current?.onPointerUp()}
      />

      {!ready && (
        <div className="ll-loading">
          <h1 className="ll-title">LAST LIGHT</h1>
          <p className="ll-sub">{loadLabel} ({Math.round(loadPct * 100)}%)</p>
        </div>
      )}

      {ready && hud?.phase === 'menu' && (
        <div className="ll-overlay">
          <h1 className="ll-title">LAST LIGHT</h1>
          <p className="ll-sub">
            Defend the lighthouse island through three stormy nights. Aim your beacon with the mouse,
            hold Left Click to burn approaching sea monsters, and press <strong>Space</strong> to toggle Underwater Cutaway View!
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button className="ll-btn ll-btn-gold" onClick={() => engineRef.current?.startGame()}>
              Ignite the Beacon
            </button>
            <button className="ll-btn" onClick={onBackToMenu}>
              ← Return to 3D City
            </button>
          </div>
        </div>
      )}

      {ready && hud && hud.phase !== 'menu' && (
        <div className="ll-hud">
          <div className="ll-hud-row">
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="ll-btn" onClick={onBackToMenu}>
                ← City Hub
              </button>
              <button className="ll-btn" onClick={() => engineRef.current?.toggleView()}>
                {hud.isSideView ? '🌊 Underwater View (Space)' : '🗼 Storm View (Space)'}
              </button>
              <button className="ll-btn" onClick={toggleMute}>
                {muted ? '🔇' : '🔊'}
              </button>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <div className="ll-pill">
                🌙 Night {hud.night}/3 {hud.night < 3 ? `· ${hud.nightTimeLeft}s` : '· BOSS'}
              </div>
              <div className="ll-pill">
                💡 Panes: {'🟡'.repeat(hud.panesLeft)}{'⚫'.repeat(Math.max(0, hud.maxPanes - hud.panesLeft))}
              </div>
              <div className="ll-pill">
                <span>🛢️ Oil</span>
                <div className="ll-oil-track">
                  <div
                    className="ll-oil-fill"
                    style={{
                      width: `${hud.oil}%`,
                      background: hud.sputtering ? '#ef4444' : undefined,
                    }}
                  />
                </div>
                <span>{hud.oil}%</span>
              </div>
            </div>
          </div>

          {hud.krakenHp !== null && hud.phase === 'playing' && (
            <div className="ll-pill" style={{ margin: '0 auto' }}>
              <span>🐙 KRAKEN HP: {hud.krakenHp} / {hud.krakenMaxHp}</span>
            </div>
          )}

          <div className="ll-hud-row">
            <div className="ll-pill">{hud.statusBanner}</div>
            <div className="ll-pill">🔥 Banished: {hud.burnedCount}</div>
          </div>
        </div>
      )}

      {ready && hud?.phase === 'upgrade-choice' && (
        <div className="ll-overlay">
          <h2 className="ll-title" style={{ fontSize: '2.6rem' }}>SUPPLY BARREL SALVAGED!</h2>
          <p className="ll-sub">Choose a Lighthouse Beacon upgrade:</p>
          <div className="ll-upgrade-grid">
            <button className="ll-btn ll-btn-gold" onClick={() => engineRef.current?.applyUpgrade('reach')}>
              🔭 Beam Reach + ({hud.reachLevel})
            </button>
            <button className="ll-btn ll-btn-gold" onClick={() => engineRef.current?.applyUpgrade('width')}>
              🔆 Beam Width + ({hud.widthLevel})
            </button>
            <button className="ll-btn ll-btn-gold" onClick={() => engineRef.current?.applyUpgrade('power')}>
              🔥 Burn Power + ({hud.powerLevel})
            </button>
          </div>
        </div>
      )}

      {ready && hud?.phase === 'night-clear' && (
        <div className="ll-overlay">
          <h2 className="ll-title" style={{ fontSize: '2.8rem' }}>NIGHT {hud.night} SURVIVED</h2>
          <p className="ll-sub">{hud.statusBanner}</p>
          <button className="ll-btn ll-btn-gold" onClick={() => engineRef.current?.startNextNight()}>
            Continue to Night {hud.night + 1} →
          </button>
        </div>
      )}

      {ready && (hud?.phase === 'victory' || hud?.phase === 'gameover') && (
        <div className="ll-overlay">
          <h2 className="ll-title" style={{ fontSize: '3rem' }}>
            {hud.phase === 'victory' ? 'DAWN BREAKS — VICTORY!' : 'BEACON EXTINGUISHED'}
          </h2>
          <p className="ll-sub">
            {hud.statusBanner} (Creatures banished: {hud.burnedCount})
          </p>
          <div style={{ display: 'flex', gap: 12 }}>
            <button className="ll-btn ll-btn-gold" onClick={() => engineRef.current?.startGame()}>
              Play Again
            </button>
            <button className="ll-btn" onClick={onBackToMenu}>
              ← Return to 3D City
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
