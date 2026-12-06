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
  const [loadLabel, setLoadLabel] = useState('Preparing storm sea...');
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
          <h1 className="ll-menu-title">LAST LIGHT</h1>
          <p className="ll-menu-sub">
            {loadLabel} ({Math.round(loadPct * 100)}%)
          </p>
        </div>
      )}

      {ready && hud?.phase === 'menu' && (
        <div className="ll-menu-overlay">
          <img className="ll-menu-artwork" src="./last-light/title_artwork.jpeg" alt="Last Light Lighthouse" />
          <div className="ll-menu-vignette" />
          <div className="ll-menu-lamp-glow" />

          <div className="ll-menu-content">
            <h1 className="ll-menu-title">LAST LIGHT</h1>
            <p className="ll-menu-sub">Hold back the abyss until dawn breaks.</p>

            <div className="ll-menu-buttons">
              <button
                className="ll-brass-btn primary"
                onClick={() => engineRef.current?.startRun('night1', false)}
              >
                Play (Mouse)
              </button>
              <button
                className="ll-brass-btn"
                onClick={() => engineRef.current?.startRun('night1', true)}
              >
                Play (Touchpad)
              </button>
            </div>

            <div className="ll-menu-links">
              <button className="ll-link-btn" onClick={() => engineRef.current?.startRun('tutorial', false)}>
                Tutorial
              </button>
              <button className="ll-link-btn" onClick={() => engineRef.current?.startRun('kraken', false)}>
                Skip to Kraken
              </button>
              <button className="ll-link-btn" onClick={onBackToMenu}>
                ← Return to 3D City
              </button>
            </div>
          </div>
        </div>
      )}

      {ready && hud && hud.phase !== 'menu' && (
        <>
          {hud.crackFlash > 0.01 && (
            <div className="ll-flash" style={{ opacity: hud.crackFlash }} />
          )}

          {hud.dangerClose > 0.08 && (
            <div className="ll-danger-vignette" style={{ opacity: hud.dangerClose * 0.7 }} />
          )}

          {hud.edgeWarnings.map((w) => {
            const left = w.edge === 'left' ? '2%' : w.edge === 'right' ? '98%' : `${(w.posNorm * 0.5 + 0.5) * 100}%`;
            const top = w.edge === 'top' ? '2%' : w.edge === 'bottom' ? '98%' : '50%';
            return (
              <div
                key={w.id}
                className="ll-edge-glow"
                style={{ left, top, opacity: w.closeness * 0.85 }}
              />
            );
          })}

          <div className="ll-hud">
            <div className="ll-hud-top">
              <div className="ll-hud-left">
                <div className="ll-panes-row">
                  {Array.from({ length: hud.maxPanes }).map((_, i) => (
                    <div
                      key={i}
                      className={`ll-pane-icon ${i < hud.panesLeft ? 'intact' : 'broken'}`}
                    />
                  ))}
                </div>
                <div className="ll-upgrades-row">
                  {[
                    ['Reach', hud.reachLevel],
                    ['Width', hud.widthLevel],
                    ['Power', hud.powerLevel],
                  ].map(([label, lv]) => (
                    <div key={String(label)} className="ll-upg-badge">
                      <span>{label}</span>
                      <div className="ll-pips">
                        {[0, 1, 2, 3].map((p) => (
                          <div key={p} className={`ll-pip ${p < Number(lv) ? 'on' : ''}`} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="ll-hud-center">
                {hud.night > 0 && hud.night < 3 && (
                  <div className="ll-dawn-bar">
                    <div className="ll-dawn-fill" style={{ width: `${hud.nightProgress01 * 100}%` }} />
                  </div>
                )}

                {hud.krakenVisible && (
                  <div className="ll-kraken-hud">
                    <span className="ll-kraken-title">THE KRAKEN</span>
                    <div className="ll-kraken-bar">
                      <div
                        className="ll-kraken-fill"
                        style={{ width: `${(hud.krakenHp / hud.krakenMaxHp) * 100}%` }}
                      />
                    </div>
                    {hud.tentacleCountdown01 > 0 && (
                      <div className="ll-tentacle-bar">
                        <div
                          className={`ll-tentacle-fill ${hud.tentacleWarningRed ? 'warn' : ''}`}
                          style={{ width: `${hud.tentacleCountdown01 * 100}%` }}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="ll-hud-right">
                <div className="ll-oil-box">
                  <span className={`ll-oil-label ${hud.oil < 28 || hud.sputtering ? 'low' : ''}`}>
                    OIL
                  </span>
                  <div className="ll-oil-track">
                    <div
                      className={`ll-oil-fill ${hud.sputtering ? 'sputter' : ''}`}
                      style={{ width: `${hud.oil}%` }}
                    />
                  </div>
                </div>
                <div className="ll-hud-actions">
                  <button className="ll-mini-btn" onClick={() => engineRef.current?.toggleView()}>
                    {hud.isSideView ? 'Storm View (Space)' : 'Underwater (Space)'}
                  </button>
                  {hud.night === 0 && (
                    <button className="ll-mini-btn" onClick={() => engineRef.current?.skipTutorialToNight1()}>
                      Skip Tutorial
                    </button>
                  )}
                  <button className="ll-mini-btn" onClick={toggleMute}>
                    {muted ? '🔇' : '🔊'}
                  </button>
                  <button className="ll-mini-btn" onClick={onBackToMenu}>
                    ← 3D City
                  </button>
                </div>
              </div>
            </div>

            {hud.tutorialCaption && (
              <div className="ll-tutorial-caption">
                {hud.tutorialHintIcon === 'mouse' && <span className="ll-keycap">LMB</span>}
                {hud.tutorialHintIcon === 'space' && <span className="ll-keycap">SPACE</span>}
                <span>{hud.tutorialCaption}</span>
              </div>
            )}
          </div>

          {hud.nightBanner && (
            <div className="ll-night-banner">
              <h2>{hud.nightBanner}</h2>
            </div>
          )}

          {hud.popups.map((p) => (
            <div key={p.id} className="ll-popup" style={{ left: p.x, top: p.y, color: p.color }}>
              {p.text}
            </div>
          ))}
        </>
      )}

      {ready && hud?.phase === 'dawn' && hud.dawnCardVisible && (
        <div className="ll-end-overlay" onClick={() => engineRef.current?.advanceFromDawn()}>
          <div className="ll-dawn-card">
            <h3>DAWN OF NIGHT {hud.night}</h3>
            <span>Creatures Banished: {hud.nightBurnedCount}</span>
            <span>Upgrades Salvaged: {hud.nightUpgradesFound}</span>
            <span style={{ color: '#b88a4a', fontStyle: 'italic', marginTop: 6 }}>
              Click anywhere to meet the next storm
            </span>
          </div>
        </div>
      )}

      {ready && hud?.phase === 'victory' && hud.victoryScreenReady && (
        <div className="ll-end-overlay">
          <img className="ll-victory-logo" src="./last-light/last_light_logo.jpg" alt="Last Light Victory" />
          <p className="ll-menu-sub">
            The Kraken sinks into the deep. Panes Intact: {hud.panesLeft}/{hud.maxPanes} · Total Banished:{' '}
            {hud.burnedCount}
          </p>
          <div className="ll-menu-buttons">
            <button className="ll-brass-btn primary" onClick={() => engineRef.current?.returnToMenu()}>
              Return to Title
            </button>
            <button className="ll-brass-btn" onClick={onBackToMenu}>
              ← Return to 3D City
            </button>
          </div>
        </div>
      )}

      {ready && hud?.phase === 'gameover' && (
        <div className="ll-end-overlay">
          <h2 className="ll-menu-title" style={{ fontSize: '3.6rem' }}>
            THE LIGHT WENT OUT
          </h2>
          <p className="ll-menu-sub">
            Survived {Math.max(0, hud.night - 1)} Night(s) · Banished {hud.burnedCount} Creatures
          </p>
          <div className="ll-menu-buttons">
            <button className="ll-brass-btn primary" onClick={() => engineRef.current?.startRun('night1', hud.touchpadMode)}>
              Relight the Beacon
            </button>
            <button className="ll-brass-btn" onClick={() => engineRef.current?.returnToMenu()}>
              Title Screen
            </button>
            <button className="ll-brass-btn" onClick={onBackToMenu}>
              ← 3D City
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
