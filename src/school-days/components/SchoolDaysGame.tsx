import { useCallback, useEffect, useRef, useState } from 'react';
import { Container3D } from '@pixi/3d';
import {
  CameraAngle,
  CAP_SKINS,
  CapSkinDef,
  ClassicSeriesState,
  MiniGameId,
  PaperSubGame,
  PEN_SKINS,
  PenSkinDef,
  PlayMode,
  SchoolProgressData,
} from '../types';
import { ClassroomScene, DESK_BOUNDS } from '../engine/ClassroomScene';
import { buildPenCapModel, buildPenModel } from '../engine/PenModels';
import { destroyNode } from '../engine/ProceduralGeo';
import { SchoolAudio } from '../engine/SchoolAudio';
import { addSchoolStars, loadSchoolProgress } from '../engine/SchoolProgress';
import { PenFightEngine, PenFightHudState } from '../games/PenFightEngine';
import { PenPaperEngine, PenPaperHudState } from '../games/PenPaperEngine';
import { PenCapEngine, PenCapHudState } from '../games/PenCapEngine';
import '../styles/school-days.css';

interface SchoolDaysGameProps {
  onBackToHub?: () => void;
}

type ActiveEngine =
  | { kind: 'pen-fight'; instance: PenFightEngine }
  | { kind: 'pen-paper'; instance: PenPaperEngine }
  | { kind: 'pen-cap'; instance: PenCapEngine };

const CLASSIC_ORDER: MiniGameId[] = ['pen-fight', 'pen-paper', 'pen-cap'];

export default function SchoolDaysGame({ onBackToHub }: SchoolDaysGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<ClassroomScene | null>(null);
  const engineRef = useRef<ActiveEngine | null>(null);
  const showcaseRef = useRef<Container3D | null>(null);

  const [loadProgress, setLoadProgress] = useState(0);
  const [loadLabel, setLoadLabel] = useState('Entering classroom...');
  const [isReady, setIsReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeGame, setActiveGame] = useState<'menu' | MiniGameId>('menu');
  const [playMode, setPlayMode] = useState<PlayMode>('single');
  const [cameraAngle, setCameraAngle] = useState<CameraAngle>('bench');
  const [muted, setMuted] = useState(() => SchoolAudio.isMuted());
  const [progress, setProgress] = useState<SchoolProgressData>(() => loadSchoolProgress());

  const [showLocker, setShowLocker] = useState(false);
  const [p1Pen, setP1Pen] = useState<PenSkinDef>(PEN_SKINS[0]);
  const [p2Pen, setP2Pen] = useState<PenSkinDef>(PEN_SKINS[1]);
  const [p1Cap, setP1Cap] = useState<CapSkinDef>(CAP_SKINS[0]);
  const [p2Cap, setP2Cap] = useState<CapSkinDef>(CAP_SKINS[1]);

  const [paperSubGame, setPaperSubGame] = useState<PaperSubGame>('dots-and-boxes');
  const [dotsSize, setDotsSize] = useState(4);
  const [fightLevel, setFightLevel] = useState(1);

  const [classic, setClassic] = useState<ClassicSeriesState>({
    active: false,
    stageIndex: 0,
    p1Points: 0,
    p2Points: 0,
  });

  const [fightHud, setFightHud] = useState<PenFightHudState | null>(null);
  const [paperHud, setPaperHud] = useState<PenPaperHudState | null>(null);
  const [capHud, setCapHud] = useState<PenCapHudState | null>(null);

  const isSinglePlayer = playMode !== 'two-player';

  const teardownActiveEngine = useCallback(() => {
    if (engineRef.current) {
      engineRef.current.instance.destroy();
      engineRef.current = null;
    }
    if (showcaseRef.current && sceneRef.current) {
      sceneRef.current.arenaRoot.removeChild(showcaseRef.current);
      destroyNode(showcaseRef.current);
      showcaseRef.current = null;
    }
    setFightHud(null);
    setPaperHud(null);
    setCapHud(null);
  }, []);

  const buildMenuShowcase = useCallback((scene: ClassroomScene, pen1: PenSkinDef, pen2: PenSkinDef, cap1: CapSkinDef) => {
    if (showcaseRef.current) {
      scene.arenaRoot.removeChild(showcaseRef.current);
      destroyNode(showcaseRef.current);
      showcaseRef.current = null;
    }
    const group = new Container3D();
    const penA = buildPenModel(pen1);
    penA.position.set(DESK_BOUNDS.centerX - 0.24, DESK_BOUNDS.topY + pen1.radius, DESK_BOUNDS.centerZ + 0.06);
    penA.rotation.set(0, 0.48, 0);
    group.addChild(penA);

    const penB = buildPenModel(pen2);
    penB.position.set(DESK_BOUNDS.centerX + 0.22, DESK_BOUNDS.topY + pen2.radius, DESK_BOUNDS.centerZ - 0.04);
    penB.rotation.set(0, -0.72, 0);
    group.addChild(penB);

    const cap = buildPenCapModel(cap1);
    cap.position.set(DESK_BOUNDS.centerX + 0.03, DESK_BOUNDS.topY + 0.0175, DESK_BOUNDS.centerZ + 0.16);
    cap.rotation.set(0, 1.1, 0);
    group.addChild(cap);

    scene.arenaRoot.addChild(group);
    showcaseRef.current = group;
  }, []);

  // Initialize ClassroomScene once on mount
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;

    ClassroomScene.create(canvas, (pct, lbl) => {
      if (!disposed) {
        setLoadProgress(pct);
        setLoadLabel(lbl);
      }
    })
      .then((scene) => {
        if (disposed) {
          scene.destroy();
          return;
        }
        sceneRef.current = scene;
        scene.setCameraForMode('menu', 'bench');
        buildMenuShowcase(scene, PEN_SKINS[0], PEN_SKINS[1], CAP_SKINS[0]);
        setIsReady(true);

        const tick = () => {
          const dt = Math.min(scene.app.ticker.deltaMS / 1000, 1 / 30);
          scene.updateCamera(dt);
          if (engineRef.current) {
            engineRef.current.instance.update(dt);
          }
        };
        scene.app.ticker.add(tick);
      })
      .catch((err) => {
        if (!disposed) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load school_classroom.glb');
        }
      });

    return () => {
      disposed = true;
      teardownActiveEngine();
      if (sceneRef.current) {
        sceneRef.current.destroy();
        sceneRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Refresh menu diorama when selected skins change while on menu
  useEffect(() => {
    if (isReady && activeGame === 'menu' && sceneRef.current) {
      buildMenuShowcase(sceneRef.current, p1Pen, p2Pen, p1Cap);
    }
  }, [isReady, activeGame, p1Pen, p2Pen, p1Cap, buildMenuShowcase]);

  const recordMatchReward = useCallback((game: MiniGameId, winner: 0 | 1 | 2, extraCapScore = 0) => {
    if (game === 'pen-fight' && winner === 1) {
      const cur = loadSchoolProgress();
      setProgress(addSchoolStars(1, { penFightWins: cur.penFightWins + 1 }));
    } else if (game === 'pen-paper' && winner === 1) {
      const cur = loadSchoolProgress();
      setProgress(addSchoolStars(1, { paperWins: cur.paperWins + 1 }));
    } else if (game === 'pen-cap') {
      const cur = loadSchoolProgress();
      const starsEarned = winner === 1 ? 1 : 0;
      setProgress(
        addSchoolStars(starsEarned, {
          capBestScore: Math.max(cur.capBestScore, extraCapScore),
        }),
      );
    }
  }, []);

  const launchMiniGame = useCallback(
    (gameId: MiniGameId, nextClassic?: ClassicSeriesState) => {
      const scene = sceneRef.current;
      if (!scene) return;

      SchoolAudio.unlock();
      SchoolAudio.playSchoolBell();
      teardownActiveEngine();

      const series = nextClassic ?? (playMode === 'classic' ? { active: true, stageIndex: CLASSIC_ORDER.indexOf(gameId), p1Points: 0, p2Points: 0 } : { active: false, stageIndex: 0, p1Points: 0, p2Points: 0 });
      setClassic(series);
      setActiveGame(gameId);
      setCameraAngle('bench');
      scene.setCameraForMode(gameId, 'bench');

      if (gameId === 'pen-fight') {
        const inst = new PenFightEngine(scene, p1Pen, p2Pen, {
          isSinglePlayer,
          level: fightLevel,
          targetWins: series.active ? 1 : 2,
          onHudUpdate: (s) => setFightHud(s),
          onMatchEnd: (winner) => {
            recordMatchReward('pen-fight', winner);
            if (series.active) {
              setClassic((prev) => ({
                ...prev,
                p1Points: prev.p1Points + (winner === 1 ? 1 : 0),
                p2Points: prev.p2Points + (winner === 2 ? 1 : 0),
              }));
            }
          },
        });
        engineRef.current = { kind: 'pen-fight', instance: inst };
      } else if (gameId === 'pen-paper') {
        const inst = new PenPaperEngine(scene, p1Pen, {
          subGame: paperSubGame,
          isSinglePlayer,
          dotsGridSize: dotsSize,
          onHudUpdate: (s) => setPaperHud(s),
          onMatchEnd: (winner) => {
            recordMatchReward('pen-paper', winner);
            if (series.active) {
              setClassic((prev) => ({
                ...prev,
                p1Points: prev.p1Points + (winner === 1 ? 1 : 0),
                p2Points: prev.p2Points + (winner === 2 ? 1 : 0),
              }));
            }
          },
        });
        engineRef.current = { kind: 'pen-paper', instance: inst };
      } else {
        const inst = new PenCapEngine(scene, p1Cap, p2Cap, {
          isSinglePlayer,
          totalRounds: series.active ? 3 : 5,
          onHudUpdate: (s) => setCapHud(s),
          onMatchEnd: (winner, p1Score) => {
            recordMatchReward('pen-cap', winner, p1Score);
            if (series.active) {
              const nextP1 = series.p1Points + (winner === 1 ? 1 : 0);
              const nextP2 = series.p2Points + (winner === 2 ? 1 : 0);
              setClassic((prev) => ({
                ...prev,
                p1Points: prev.p1Points + (winner === 1 ? 1 : 0),
                p2Points: prev.p2Points + (winner === 2 ? 1 : 0),
              }));
              if (nextP1 >= nextP2 && winner === 1) {
                const cur = loadSchoolProgress();
                setProgress(addSchoolStars(2, { classicTrophies: cur.classicTrophies + 1 }));
              }
            }
          },
        });
        engineRef.current = { kind: 'pen-cap', instance: inst };
      }
    },
    [dotsSize, fightLevel, isSinglePlayer, p1Cap, p1Pen, p2Cap, p2Pen, paperSubGame, playMode, recordMatchReward, teardownActiveEngine],
  );

  const returnToSchoolMenu = useCallback(() => {
    SchoolAudio.playSelect();
    teardownActiveEngine();
    setClassic({ active: false, stageIndex: 0, p1Points: 0, p2Points: 0 });
    setActiveGame('menu');
    if (sceneRef.current) {
      sceneRef.current.setCameraForMode('menu', 'bench');
      buildMenuShowcase(sceneRef.current, p1Pen, p2Pen, p1Cap);
    }
  }, [buildMenuShowcase, p1Cap, p1Pen, p2Pen, teardownActiveEngine]);

  const cycleCamera = () => {
    const order: CameraAngle[] = ['bench', 'top', 'side'];
    const next = order[(order.indexOf(cameraAngle) + 1) % order.length];
    setCameraAngle(next);
    if (sceneRef.current && activeGame !== 'menu') {
      sceneRef.current.setCameraForMode(activeGame, next);
    }
    SchoolAudio.playHover();
  };

  const toggleMute = () => {
    const next = !muted;
    SchoolAudio.setMuted(next);
    setMuted(next);
  };

  // Pointer forwarding to active 3D game
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    SchoolAudio.unlock();
    const eng = engineRef.current;
    if (!eng) return;
    eng.instance.onPointerDown(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.instance.onPointerMove(e.clientX, e.clientY);
  };

  const handlePointerUp = () => {
    const eng = engineRef.current;
    if (!eng) return;
    if (eng.kind === 'pen-fight' || eng.kind === 'pen-cap') {
      eng.instance.onPointerUp();
    }
  };

  const advanceClassicStage = () => {
    const nextIdx = classic.stageIndex + 1;
    if (nextIdx >= CLASSIC_ORDER.length) {
      returnToSchoolMenu();
      return;
    }
    launchMiniGame(CLASSIC_ORDER[nextIdx], { ...classic, stageIndex: nextIdx });
  };

  const oppLabel = isSinglePlayer ? 'Classmate AI' : 'Player 2';

  return (
    <div className="sd-root">
      <canvas
        ref={canvasRef}
        className="sd-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />

      {!isReady && (
        <div className="sd-loading">
          <div className="sd-loading-title">SCHOOL DAYS · 3D CLASSROOM</div>
          {loadError ? (
            <div className="sd-loading-label" style={{ color: '#fca5a5' }}>
              {loadError}
            </div>
          ) : (
            <>
              <div className="sd-loading-bar">
                <div className="sd-loading-fill" style={{ width: `${Math.round(loadProgress * 100)}%` }} />
              </div>
              <div className="sd-loading-label">{loadLabel}</div>
            </>
          )}
        </div>
      )}

      {/* MAIN MENU */}
      {isReady && activeGame === 'menu' && (
        <div className="sd-menu-overlay">
          <div className="sd-topbar">
            <div className="sd-topbar-group">
              {onBackToHub && (
                <button className="sd-btn" onClick={onBackToHub}>
                  ← Arcade Hub
                </button>
              )}
              <button className="sd-btn" onClick={() => { SchoolAudio.playSelect(); setShowLocker(true); }}>
                ✏️ Pen Locker ({p1Pen.name.split(' ')[0]})
              </button>
              <button className="sd-btn" onClick={toggleMute}>
                {muted ? '🔇 Muted' : '🔊 Sound On'}
              </button>
            </div>

            <div className="sd-topbar-group">
              <div className="sd-stat-pill">★ {progress.stars} Stars</div>
              <div className="sd-stat-pill">🏆 {progress.classicTrophies} Trophies</div>
            </div>
          </div>

          <div className="sd-hero">
            <div className="sd-kicker">The Classroom Challenge · 3D Wooden Desk</div>
            <h1 className="sd-title">SCHOOL DAYS</h1>
            <p className="sd-subtitle">
              Relive the school-bench classics right inside your 3D classroom
            </p>

            <div className="sd-mode-row">
              <button
                className={`sd-mode-pill ${playMode === 'single' ? 'active' : ''}`}
                onClick={() => { SchoolAudio.playHover(); setPlayMode('single'); }}
              >
                Single Player (vs AI)
              </button>
              <button
                className={`sd-mode-pill ${playMode === 'two-player' ? 'active' : ''}`}
                onClick={() => { SchoolAudio.playHover(); setPlayMode('two-player'); }}
              >
                2 Players (Same Device)
              </button>
              <button
                className={`sd-mode-pill ${playMode === 'classic' ? 'active' : ''}`}
                onClick={() => { SchoolAudio.playHover(); setPlayMode('classic'); }}
              >
                Classic School Mode (3-Game Cup)
              </button>
            </div>
          </div>

          <div className="sd-cards-grid">
            <button
              className="sd-card"
              onClick={() => launchMiniGame('pen-fight')}
              onMouseEnter={() => SchoolAudio.playHover()}
            >
              <div>
                <div className="sd-card-num">Game 01 · Physics Arena</div>
                <h2 className="sd-card-title">✏️ Pen Fight</h2>
                <p className="sd-card-desc">
                  Challenge your friend with pen battles. Flick, spin, and knock their pen off the wooden school desk.
                </p>
              </div>
              <div className="sd-card-footer">
                <span>Wins: {progress.penFightWins}</span>
                <span>Play →</span>
              </div>
            </button>

            <button
              className="sd-card"
              onClick={() => launchMiniGame('pen-paper')}
              onMouseEnter={() => SchoolAudio.playHover()}
            >
              <div>
                <div className="sd-card-num">Game 02 · Spiral Notebook</div>
                <h2 className="sd-card-title">📒 Pen &amp; Paper</h2>
                <p className="sd-card-desc">
                  Dots and Boxes &amp; Tic-Tac-Toe with live 3D pen tips drawing ink strokes across ruled paper.
                </p>
              </div>
              <div className="sd-card-footer">
                <span>Wins: {progress.paperWins}</span>
                <span>Play →</span>
              </div>
            </button>

            <button
              className="sd-card"
              onClick={() => launchMiniGame('pen-cap')}
              onMouseEnter={() => SchoolAudio.playHover()}
            >
              <div>
                <div className="sd-card-num">Game 03 · Target Flick</div>
                <h2 className="sd-card-title">🎯 Pen Cap Challenge</h2>
                <p className="sd-card-desc">
                  Aim, flick, bounce, and slide your pen cap into the bullseye zone without dropping off the edge.
                </p>
              </div>
              <div className="sd-card-footer">
                <span>Best: {progress.capBestScore} pts</span>
                <span>Play →</span>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* IN-GAME HUD */}
      {isReady && activeGame !== 'menu' && (
        <div className="sd-hud">
          <div className="sd-hud-top">
            <div className="sd-topbar-group">
              <button className="sd-btn" onClick={returnToSchoolMenu}>
                ← School Menu
              </button>
              <button className="sd-btn" onClick={cycleCamera}>
                📷 View: {cameraAngle.toUpperCase()}
              </button>
              <button className="sd-btn" onClick={toggleMute}>
                {muted ? '🔇' : '🔊'}
              </button>
              {classic.active && (
                <div className="sd-stat-pill">
                  Bell Cup {classic.stageIndex + 1}/3 ({classic.p1Points}-{classic.p2Points})
                </div>
              )}
            </div>

            {/* Scoreboard */}
            {activeGame === 'pen-fight' && fightHud && (
              <div className="sd-scoreboard">
                <div className={`sd-score-side ${fightHud.currentTurn === 1 ? 'turn' : ''}`}>
                  <span className="sd-score-dot" style={{ background: p1Pen.cssColor }} />
                  <span>P1</span>
                  <span className="sd-score-val">{fightHud.p1Score}</span>
                </div>
                <span className="sd-score-vs">VS (BO{fightHud.targetWins * 2 - 1})</span>
                <div className={`sd-score-side ${fightHud.currentTurn === 2 ? 'turn' : ''}`}>
                  <span className="sd-score-val">{fightHud.p2Score}</span>
                  <span>{oppLabel}</span>
                  <span className="sd-score-dot" style={{ background: p2Pen.cssColor }} />
                </div>
              </div>
            )}

            {activeGame === 'pen-paper' && paperHud && (
              <div className="sd-scoreboard">
                <div className={`sd-score-side ${paperHud.currentTurn === 1 ? 'turn' : ''}`}>
                  <span className="sd-score-dot" style={{ background: '#2563eb' }} />
                  <span>P1</span>
                  <span className="sd-score-val">{paperHud.p1Score}</span>
                </div>
                <span className="sd-score-vs">VS</span>
                <div className={`sd-score-side ${paperHud.currentTurn === 2 ? 'turn' : ''}`}>
                  <span className="sd-score-val">{paperHud.p2Score}</span>
                  <span>{oppLabel}</span>
                  <span className="sd-score-dot" style={{ background: '#dc2626' }} />
                </div>
              </div>
            )}

            {activeGame === 'pen-cap' && capHud && (
              <div className="sd-scoreboard">
                <div className={`sd-score-side ${capHud.currentTurn === 1 ? 'turn' : ''}`}>
                  <span className="sd-score-dot" style={{ background: p1Cap.cssColor }} />
                  <span>P1</span>
                  <span className="sd-score-val">{capHud.p1Score}</span>
                </div>
                <span className="sd-score-vs">R{capHud.round}/{capHud.totalRounds}</span>
                <div className={`sd-score-side ${capHud.currentTurn === 2 ? 'turn' : ''}`}>
                  <span className="sd-score-val">{capHud.p2Score}</span>
                  <span>{oppLabel}</span>
                  <span className="sd-score-dot" style={{ background: p2Cap.cssColor }} />
                </div>
              </div>
            )}
          </div>

          {/* Cap Score Toast */}
          {activeGame === 'pen-cap' && capHud?.phase === 'scored' && capHud.lastShotLabel && (
            <div className="sd-shot-toast">{capHud.lastShotLabel}</div>
          )}

          {/* Round / Match Over Banners */}
          {activeGame === 'pen-fight' && fightHud?.phase === 'round-over' && (
            <div className="sd-center-banner">
              <h2 className="sd-banner-title">
                {fightHud.p1Score >= fightHud.targetWins
                  ? 'PLAYER 1 WINS THE DESK!'
                  : fightHud.p2Score >= fightHud.targetWins
                    ? `${oppLabel.toUpperCase()} WINS!`
                    : fightHud.winner === 1
                      ? 'KNOCKOUT! P1 POINT'
                      : fightHud.winner === 2
                        ? `KNOCKOUT! ${oppLabel.toUpperCase()} POINT`
                        : 'DOUBLE KNOCKOUT!'}
              </h2>
              <p className="sd-banner-sub">{fightHud.statusText}</p>
              <div className="sd-banner-actions">
                {fightHud.p1Score >= fightHud.targetWins || fightHud.p2Score >= fightHud.targetWins ? (
                  <>
                    {classic.active && (
                      <button className="sd-btn sd-btn-primary" onClick={advanceClassicStage}>
                        Next Classic Stage →
                      </button>
                    )}
                    <button
                      className="sd-btn sd-btn-primary"
                      onClick={() => engineRef.current?.kind === 'pen-fight' && engineRef.current.instance.setLevel(fightLevel)}
                    >
                      Play Again
                    </button>
                  </>
                ) : (
                  <button
                    className="sd-btn sd-btn-primary"
                    onClick={() => engineRef.current?.kind === 'pen-fight' && engineRef.current.instance.resetRound(fightHud.winner === 1 ? 2 : 1)}
                  >
                    Next Round →
                  </button>
                )}
                <button className="sd-btn" onClick={returnToSchoolMenu}>
                  Menu
                </button>
              </div>
            </div>
          )}

          {activeGame === 'pen-paper' && paperHud?.gameOver && (
            <div className="sd-center-banner">
              <h2 className="sd-banner-title">
                {paperHud.winner === 1
                  ? 'PLAYER 1 WINS!'
                  : paperHud.winner === 2
                    ? `${oppLabel.toUpperCase()} WINS!`
                    : 'DRAW PAGE!'}
              </h2>
              <p className="sd-banner-sub">{paperHud.statusText}</p>
              <div className="sd-banner-actions">
                {classic.active && (
                  <button className="sd-btn sd-btn-primary" onClick={advanceClassicStage}>
                    Next Classic Stage →
                  </button>
                )}
                <button
                  className="sd-btn sd-btn-primary"
                  onClick={() => engineRef.current?.kind === 'pen-paper' && engineRef.current.instance.resetGame()}
                >
                  Fresh Notebook Page
                </button>
                <button className="sd-btn" onClick={returnToSchoolMenu}>
                  Menu
                </button>
              </div>
            </div>
          )}

          {activeGame === 'pen-cap' && capHud?.phase === 'match-over' && (
            <div className="sd-center-banner">
              <h2 className="sd-banner-title">
                {capHud.winner === 1
                  ? 'CAP CHAMPION: PLAYER 1!'
                  : capHud.winner === 2
                    ? `CAP CHAMPION: ${oppLabel.toUpperCase()}!`
                    : 'TIE MATCH!'}
              </h2>
              <p className="sd-banner-sub">{capHud.statusText}</p>
              <div className="sd-banner-actions">
                {classic.active && (
                  <button className="sd-btn sd-btn-primary" onClick={returnToSchoolMenu}>
                    Finish Bell Cup ({classic.p1Points}-{classic.p2Points})
                  </button>
                )}
                <button
                  className="sd-btn sd-btn-primary"
                  onClick={() => engineRef.current?.kind === 'pen-cap' && engineRef.current.instance.resetMatch()}
                >
                  Play Again
                </button>
                <button className="sd-btn" onClick={returnToSchoolMenu}>
                  Menu
                </button>
              </div>
            </div>
          )}

          {/* Bottom Controls Bar */}
          <div className="sd-hud-bottom">
            <div className="sd-status-bar">
              {activeGame === 'pen-fight' && fightHud?.statusText}
              {activeGame === 'pen-paper' && paperHud?.statusText}
              {activeGame === 'pen-cap' && capHud?.statusText}
            </div>

            {activeGame === 'pen-fight' && fightHud && (
              <div className="sd-topbar-group">
                <div className="sd-power-meter">
                  <span>Power</span>
                  <div className="sd-power-track">
                    <div className="sd-power-fill" style={{ width: `${fightHud.powerPct}%` }} />
                  </div>
                  <span>{fightHud.powerPct}%</span>
                </div>
                <button
                  className="sd-btn sd-btn-primary"
                  disabled={fightHud.phase !== 'aiming' || (isSinglePlayer && fightHud.currentTurn === 2)}
                  onClick={() => engineRef.current?.kind === 'pen-fight' && engineRef.current.instance.quickStrike(0.76)}
                >
                  Quick Flick
                </button>
                {[1, 2, 3, 4].map((lvl) => (
                  <button
                    key={lvl}
                    className={`sd-btn ${fightHud.level === lvl ? 'active' : ''}`}
                    onClick={() => {
                      setFightLevel(lvl);
                      if (engineRef.current?.kind === 'pen-fight') {
                        engineRef.current.instance.setLevel(lvl);
                      }
                    }}
                  >
                    Lvl {lvl}
                  </button>
                ))}
              </div>
            )}

            {activeGame === 'pen-paper' && paperHud && (
              <div className="sd-topbar-group">
                <button
                  className={`sd-btn ${paperHud.subGame === 'dots-and-boxes' ? 'active' : ''}`}
                  onClick={() => {
                    setPaperSubGame('dots-and-boxes');
                    if (engineRef.current?.kind === 'pen-paper') {
                      engineRef.current.instance.setSubGame('dots-and-boxes');
                    }
                  }}
                >
                  Dots &amp; Boxes
                </button>
                <button
                  className={`sd-btn ${paperHud.subGame === 'tic-tac-toe' ? 'active' : ''}`}
                  onClick={() => {
                    setPaperSubGame('tic-tac-toe');
                    if (engineRef.current?.kind === 'pen-paper') {
                      engineRef.current.instance.setSubGame('tic-tac-toe');
                    }
                  }}
                >
                  Tic-Tac-Toe
                </button>
                {paperHud.subGame === 'dots-and-boxes' &&
                  [3, 4, 5].map((sz) => (
                    <button
                      key={sz}
                      className={`sd-btn ${paperHud.dotsGridSize === sz ? 'active' : ''}`}
                      onClick={() => {
                        setDotsSize(sz);
                        if (engineRef.current?.kind === 'pen-paper') {
                          engineRef.current.instance.setDotsGridSize(sz);
                        }
                      }}
                    >
                      {sz}×{sz}
                    </button>
                  ))}
                <button
                  className="sd-btn"
                  onClick={() => engineRef.current?.kind === 'pen-paper' && engineRef.current.instance.resetGame()}
                >
                  Clear Page
                </button>
              </div>
            )}

            {activeGame === 'pen-cap' && capHud && (
              <div className="sd-topbar-group">
                <div className="sd-power-meter">
                  <span>Flick</span>
                  <div className="sd-power-track">
                    <div className="sd-power-fill" style={{ width: `${capHud.powerPct}%` }} />
                  </div>
                  <span>{capHud.powerPct}%</span>
                </div>
                <button
                  className="sd-btn sd-btn-primary"
                  disabled={capHud.phase !== 'aiming' || (isSinglePlayer && capHud.currentTurn === 2)}
                  onClick={() => engineRef.current?.kind === 'pen-cap' && engineRef.current.instance.quickFlick(0.7)}
                >
                  Quick Flick
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PEN & CAP LOCKER MODAL */}
      {showLocker && (
        <div className="sd-modal-backdrop" onClick={() => setShowLocker(false)}>
          <div className="sd-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sd-modal-head">
              <div>
                <h2 style={{ margin: 0, color: '#fef08a' }}>School Pen &amp; Cap Locker</h2>
                <div style={{ fontSize: '0.85rem', color: '#94a3b8' }}>
                  Earn ★ Stars by winning mini-games to unlock classic school pens! (You have ★ {progress.stars})
                </div>
              </div>
              <button className="sd-btn" onClick={() => setShowLocker(false)}>
                Done
              </button>
            </div>

            <h3 style={{ margin: '0 0 8px', fontSize: '0.95rem', color: '#93c5fd' }}>
              Player 1 Pen Skin (Click to Equip)
            </h3>
            <div className="sd-skin-grid">
              {PEN_SKINS.map((skin) => {
                const locked = progress.stars < skin.unlockStars;
                return (
                  <button
                    key={skin.id}
                    disabled={locked}
                    className={`sd-skin-item ${p1Pen.id === skin.id ? 'selected' : ''} ${locked ? 'locked' : ''}`}
                    onClick={() => {
                      SchoolAudio.playSelect();
                      setP1Pen(skin);
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ color: skin.cssColor }}>{skin.name}</strong>
                      {locked ? <span>🔒 ★{skin.unlockStars}</span> : p1Pen.id === skin.id ? <span>✓ P1</span> : null}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#cbd5e1', margin: '4px 0 6px' }}>{skin.subtitle}</div>
                    <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                      Mass {skin.mass.toFixed(2)} · Power {skin.power.toFixed(2)} · Grip {skin.grip.toFixed(2)}
                    </div>
                  </button>
                );
              })}
            </div>

            <h3 style={{ margin: '0 0 8px', fontSize: '0.95rem', color: '#fca5a5' }}>
              Player 2 / AI Pen Skin
            </h3>
            <div className="sd-skin-grid">
              {PEN_SKINS.map((skin) => {
                const locked = progress.stars < skin.unlockStars;
                return (
                  <button
                    key={skin.id}
                    disabled={locked}
                    className={`sd-skin-item ${p2Pen.id === skin.id ? 'selected' : ''} ${locked ? 'locked' : ''}`}
                    onClick={() => {
                      SchoolAudio.playSelect();
                      setP2Pen(skin);
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ color: skin.cssColor }}>{skin.name}</strong>
                      {locked ? <span>🔒 ★{skin.unlockStars}</span> : p2Pen.id === skin.id ? <span>✓ P2</span> : null}
                    </div>
                  </button>
                );
              })}
            </div>

            <h3 style={{ margin: '0 0 8px', fontSize: '0.95rem', color: '#fde68a' }}>
              Pen Cap Challenge Skins (P1)
            </h3>
            <div className="sd-skin-grid">
              {CAP_SKINS.map((cap) => {
                const locked = progress.stars < cap.unlockStars;
                return (
                  <button
                    key={cap.id}
                    disabled={locked}
                    className={`sd-skin-item ${p1Cap.id === cap.id ? 'selected' : ''} ${locked ? 'locked' : ''}`}
                    onClick={() => {
                      SchoolAudio.playSelect();
                      setP1Cap(cap);
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ color: cap.cssColor }}>{cap.name}</strong>
                      {locked ? <span>🔒 ★{cap.unlockStars}</span> : p1Cap.id === cap.id ? <span>✓ Equipped</span> : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
