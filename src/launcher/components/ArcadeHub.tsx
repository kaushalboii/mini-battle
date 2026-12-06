import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import RacingGame from "../../racing/components/RacingGame";
import BallGuysGame from "../../ball-guys/components/BallGuysGame";
import SchoolDaysGame from "../../school-days/components/SchoolDaysGame";
import LastLightGame from "../../last-light/components/LastLightGame";
import ClumsyBirdGame from "../../clumsy-bird/components/ClumsyBirdGame";
import HoopsGame from "../../hoops/components/HoopsGame";
import NeonSnakeGame from "../../arcade-classics/components/NeonSnakeGame";
import BrickBlitzGame from "../../arcade-classics/components/BrickBlitzGame";
import AstroBlasterGame from "../../arcade-classics/components/AstroBlasterGame";
import City2048Game from "../../arcade-classics/components/City2048Game";
import TrafficDashGame from "../../arcade-classics/components/TrafficDashGame";
import CyberWhackGame from "../../arcade-classics/components/CyberWhackGame";
import { GtaAudio } from "../../racing/utils/gtaAudio";
import { CityHub3D, CityLandmarkId } from "../engine/CityHub3D";
import { GAME_BY_ID, GAME_CATALOG, GameCategory } from "../../shared/arcade/GameRegistry";
import {
  ArcadeProgress,
  loadArcadeProgress,
  markGamePlayed,
  toggleFavoriteGame,
} from "../../shared/arcade/ArcadePlatform";
import { MiniNetSnapshot, sharedMiniNet } from "../../shared/arcade/MiniNet";
import "../styles/arcade-hub.css";

type ActiveGame = "menu" | CityLandmarkId;
type HubMode = "city" | "portal";

const CATEGORIES: GameCategory[] = ["All", "3D Worlds", "Action", "Arcade", "Sports", "Puzzle", "Multiplayer"];
const VALID_GAMES = new Set<string>(GAME_CATALOG.map((d) => d.id));

export default function ArcadeHub() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cityRef = useRef<CityHub3D | null>(null);
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number; moved: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
    moved: 0,
  });
  const launchTimerRef = useRef<number | null>(null);

  const [activeGame, setActiveGame] = useState<ActiveGame>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const g = params.get("game");
      if (g && VALID_GAMES.has(g)) return g as CityLandmarkId;
      return "menu";
    } catch {
      return "menu";
    }
  });

  const [hubMode, setHubMode] = useState<HubMode>("city");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<GameCategory>("All");

  const [hoveredLandmark, setHoveredLandmark] = useState<CityLandmarkId | null>(null);
  const [enteringLandmark, setEnteringLandmark] = useState<CityLandmarkId | null>(null);
  const [dockExpanded, setDockExpanded] = useState(true);
  const [showPartyModal, setShowPartyModal] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [muted, setMuted] = useState(() => GtaAudio.isMuted());
  const [progress, setProgress] = useState<ArcadeProgress>(() => loadArcadeProgress());
  const [netSnap, setNetSnap] = useState<MiniNetSnapshot>(() => sharedMiniNet.getSnapshot());
  const [playerNameInput, setPlayerNameInput] = useState(() => sharedMiniNet.getSnapshot().playerName);

  useEffect(() => {
    const unsubNet = sharedMiniNet.subscribe((snap) => setNetSnap(snap));
    const unsubLaunch = sharedMiniNet.onLaunchGame((game) => {
      setShowPartyModal(false);
      setProgress(markGamePlayed(game));
      setActiveGame(game);
    });
    return () => {
      unsubNet();
      unsubLaunch();
    };
  }, []);

  useEffect(() => {
    if (activeGame === "menu") {
      setProgress(loadArcadeProgress());
      sharedMiniNet.updatePresence({ game: "hub", score: 0, alive: true });
    }
  }, [activeGame]);

  const switchGameImmediate = useCallback((game: ActiveGame) => {
    setEnteringLandmark(null);
    setHoveredLandmark(null);
    if (game !== "menu") {
      setProgress(markGamePlayed(game));
    }
    setActiveGame(game);
    try {
      const url = new URL(window.location.href);
      if (game === "menu") {
        url.searchParams.delete("game");
      } else {
        url.searchParams.set("game", game);
      }
      window.history.replaceState({}, "", url.toString());
    } catch {
      // ignore
    }
  }, []);

  const enterLandmark = useCallback(
    (id: CityLandmarkId, immediate = false) => {
      if (enteringLandmark) return;
      GtaAudio.playSelect();
      if (immediate || hubMode === "portal") {
        switchGameImmediate(id);
        return;
      }
      setEnteringLandmark(id);
      cityRef.current?.focusOnLandmark(id);
      if (launchTimerRef.current) {
        window.clearTimeout(launchTimerRef.current);
      }
      launchTimerRef.current = window.setTimeout(() => {
        switchGameImmediate(id);
      }, 360);
    },
    [enteringLandmark, hubMode, switchGameImmediate],
  );

  useEffect(() => {
    if (activeGame !== "menu") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;

    CityHub3D.create(canvas).then((city) => {
      if (disposed) {
        city.destroy();
        return;
      }
      cityRef.current = city;
    });

    return () => {
      disposed = true;
      if (launchTimerRef.current) {
        window.clearTimeout(launchTimerRef.current);
        launchTimerRef.current = null;
      }
      if (cityRef.current) {
        cityRef.current.destroy();
        cityRef.current = null;
      }
    };
  }, [activeGame]);

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GAME_CATALOG.filter((g) => {
      const matchesCat =
        selectedCategory === "All" ||
        g.category === selectedCategory ||
        (selectedCategory === "Multiplayer" && g.multiplayer);
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.shortName.toLowerCase().includes(q) ||
        g.district.toLowerCase().includes(q) ||
        g.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, selectedCategory]);

  if (activeGame === "racing") return <RacingGame onBackToMenu={() => switchGameImmediate("menu")} />;
  if (activeGame === "ball-guys") return <BallGuysGame onBackToMenu={() => switchGameImmediate("menu")} />;
  if (activeGame === "school-days") return <SchoolDaysGame onBackToHub={() => switchGameImmediate("menu")} />;
  if (activeGame === "last-light") return <LastLightGame onBackToMenu={() => switchGameImmediate("menu")} />;
  if (activeGame === "clumsy-bird") return <ClumsyBirdGame onBackToMenu={() => switchGameImmediate("menu")} />;
  if (activeGame === "hoops") return <HoopsGame onBackToMenu={() => switchGameImmediate("menu")} />;
  if (activeGame === "neon-snake") return <NeonSnakeGame onBackToMenu={() => switchGameImmediate("menu")} />;
  if (activeGame === "brick-blitz") return <BrickBlitzGame onBackToMenu={() => switchGameImmediate("menu")} />;
  if (activeGame === "astro-blaster") return <AstroBlasterGame onBackToMenu={() => switchGameImmediate("menu")} />;
  if (activeGame === "city-2048") return <City2048Game onBackToMenu={() => switchGameImmediate("menu")} />;
  if (activeGame === "traffic-dash") return <TrafficDashGame onBackToMenu={() => switchGameImmediate("menu")} />;
  if (activeGame === "cyber-whack") return <CyberWhackGame onBackToMenu={() => switchGameImmediate("menu")} />;

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY, moved: 0 };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const city = cityRef.current;
    if (!city) return;

    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.lastX;
      const dy = e.clientY - dragRef.current.lastY;
      dragRef.current.moved += Math.hypot(dx, dy);
      dragRef.current.lastX = e.clientX;
      dragRef.current.lastY = e.clientY;
      city.orbitBy(dx, dy);
      return;
    }

    const picked = city.pickLandmarkAt(e.clientX, e.clientY);
    if (picked !== hoveredLandmark) {
      if (picked) GtaAudio.playHover();
      setHoveredLandmark(picked);
      city.setHoveredLandmark(picked);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasClick = dragRef.current.active && dragRef.current.moved < 8;
    dragRef.current.active = false;
    if (!wasClick || !cityRef.current) return;

    const picked = cityRef.current.pickLandmarkAt(e.clientX, e.clientY);
    if (picked) {
      enterLandmark(picked);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    cityRef.current?.zoomBy(e.deltaY);
  };

  const toggleMute = () => {
    const next = !muted;
    GtaAudio.setMuted(next);
    setMuted(next);
  };

  const activeTip = enteringLandmark ?? hoveredLandmark;
  const activeMeta = activeTip ? GAME_BY_ID[activeTip] : null;

  return (
    <div className="city-hub-root">
      <canvas
        ref={canvasRef}
        className="city-hub-canvas"
        style={{ cursor: hoveredLandmark ? "pointer" : "grab" }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
        onWheel={handleWheel}
      />

      <header className="city-topbar">
        <div className="city-brand">
          <span className="city-logo-main">MINI BATTLE ARCADE</span>
          <span className="city-logo-sub">
            12 Playable Games · Interactive 3D City &amp; Instant Game Portal
          </span>
        </div>

        <div className="city-top-actions">
          <button
            className={`city-action-btn ${hubMode === "city" ? "mode-active" : ""}`}
            onClick={() => setHubMode("city")}
          >
            🏙️ 3D City
          </button>
          <button
            className={`city-action-btn ${hubMode === "portal" ? "mode-active" : ""}`}
            onClick={() => setHubMode("portal")}
          >
            🎮 Arcade Portal ({GAME_CATALOG.length})
          </button>
          <span className="city-stat-pill" title="Total Arcade Stars Earned">
            ⭐ {progress.totalStars}
          </span>
          <button
            className={`city-action-btn ${netSnap.status === "ready" ? "online" : ""}`}
            onClick={() => setShowPartyModal(true)}
          >
            🌐 {netSnap.status === "ready" ? `Room ${netSnap.roomCode} (${netSnap.peers.length})` : "Multiplayer Party"}
          </button>
          {hubMode === "city" && (
            <button className="city-action-btn" onClick={() => cityRef.current?.focusOnLandmark(null)} title="Reset Camera">
              🎯 Overview
            </button>
          )}
          <button className="city-action-btn" onClick={toggleMute} title="Toggle Sound">
            {muted ? "🔇" : "🔊"}
          </button>
        </div>
      </header>

      {hubMode === "city" && activeMeta && (
        <div className="city-hover-caption" style={{ bottom: dockExpanded ? 94 : 54 }}>
          <strong>
            {activeMeta.icon} {activeMeta.title}
          </strong>
          <span>{enteringLandmark ? "Launching..." : activeMeta.district}</span>
        </div>
      )}

      {hubMode === "city" && (
        <div className={`city-arcade-dock ${dockExpanded ? "open" : "collapsed"}`}>
          <button className="city-dock-toggle" onClick={() => setDockExpanded((v) => !v)}>
            {dockExpanded ? `▼ Hide Game Bar (${GAME_CATALOG.length} Games)` : `▲ Show All ${GAME_CATALOG.length} City Games`}
          </button>

          {dockExpanded && (
            <div className="city-dock-strip">
              {GAME_CATALOG.map((d) => {
                const best = progress.bestScores[d.id];
                return (
                  <button
                    key={d.id}
                    className={`city-dock-card ${hoveredLandmark === d.id ? "hovered" : ""}`}
                    style={{ "--accent": d.accent } as React.CSSProperties}
                    onMouseEnter={() => {
                      setHoveredLandmark(d.id);
                      cityRef.current?.setHoveredLandmark(d.id);
                    }}
                    onMouseLeave={() => {
                      setHoveredLandmark(null);
                      cityRef.current?.setHoveredLandmark(null);
                    }}
                    onClick={() => enterLandmark(d.id)}
                  >
                    <span className="dock-icon">{d.icon}</span>
                    <div className="dock-meta">
                      <span className="dock-name">{d.shortName}</span>
                      <span className="dock-best">{best ? `Best: ${best}` : d.category}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {hubMode === "portal" && (
        <div className="portal-overlay">
          <div className="portal-shell">
            <div className="portal-controls">
              <input
                className="portal-search"
                placeholder="Search games, genres, or districts..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <div className="portal-cats">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    className={`portal-cat-btn ${selectedCategory === cat ? "active" : ""}`}
                    onClick={() => setSelectedCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {progress.recent.length > 0 && !searchQuery && selectedCategory === "All" && (
              <div className="portal-recent-row">
                <span className="portal-section-label">Recently Played:</span>
                <div className="portal-recent-chips">
                  {progress.recent.map((gid) => {
                    const g = GAME_BY_ID[gid];
                    if (!g) return null;
                    return (
                      <button key={gid} className="portal-recent-chip" onClick={() => enterLandmark(gid, true)}>
                        {g.icon} {g.shortName}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="portal-grid">
              {filteredGames.map((g) => {
                const best = progress.bestScores[g.id];
                const isFav = progress.favorites.includes(g.id);
                return (
                  <div key={g.id} className="portal-card">
                    <div className="portal-card-banner" style={{ background: g.gradient }}>
                      <span className="portal-card-icon">{g.icon}</span>
                      <div className="portal-card-badges">
                        {g.hot && <span className="badge-hot">HOT</span>}
                        {g.multiplayer && <span className="badge-p2p">P2P</span>}
                      </div>
                      <button
                        className={`portal-fav-btn ${isFav ? "fav" : ""}`}
                        onClick={() => setProgress(toggleFavoriteGame(g.id))}
                        title="Favorite"
                      >
                        {isFav ? "♥" : "♡"}
                      </button>
                    </div>
                    <div className="portal-card-body">
                      <div className="portal-card-title-row">
                        <h4>{g.title}</h4>
                        <span className="portal-card-cat">{g.category}</span>
                      </div>
                      <p>{g.description}</p>
                      <div className="portal-card-tags">
                        {g.tags.map((t) => (
                          <span key={t}>{t}</span>
                        ))}
                        {best ? <span className="tag-best">🏆 {best}</span> : null}
                      </div>
                      <div className="portal-card-actions">
                        <button className="portal-play-btn" onClick={() => enterLandmark(g.id, true)}>
                          ▶ Play Now
                        </button>
                        <button
                          className="portal-locate-btn"
                          onClick={() => {
                            setHubMode("city");
                            cityRef.current?.focusOnLandmark(g.id);
                            setHoveredLandmark(g.id);
                          }}
                          title={`Fly camera to ${g.district}`}
                        >
                          📍 City
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {showPartyModal && (
        <div className="city-modal-backdrop" onClick={() => setShowPartyModal(false)}>
          <div className="city-modal" onClick={(e) => e.stopPropagation()}>
            <div className="city-modal-head">
              <div>
                <h3>🌐 MiniBattle Net — P2P Party Hub</h3>
                <p>Direct WebRTC Peer-to-Peer Lobbies &amp; Instant Local-Tab Mesh</p>
              </div>
              <button className="city-modal-close" onClick={() => setShowPartyModal(false)}>
                ✕
              </button>
            </div>

            <div className="city-modal-row">
              <label>Player Callsign</label>
              <div className="city-modal-inline">
                <input
                  value={playerNameInput}
                  maxLength={14}
                  onChange={(e) => setPlayerNameInput(e.target.value)}
                />
                <button onClick={() => sharedMiniNet.setPlayerName(playerNameInput)}>Save</button>
              </div>
            </div>

            {netSnap.status === "offline" ? (
              <div className="city-modal-connect-grid">
                <button className="city-primary-btn" onClick={() => sharedMiniNet.hostRoom()}>
                  🚀 Host New Party Room
                </button>
                <div className="city-modal-inline">
                  <input
                    placeholder="ROOM CODE"
                    value={joinCodeInput}
                    maxLength={8}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  />
                  <button onClick={() => sharedMiniNet.joinRoom(joinCodeInput)}>Join Room</button>
                </div>
              </div>
            ) : (
              <div className="city-room-live">
                <div className="city-room-banner">
                  <div>
                    <strong>ROOM: {netSnap.roomCode || "..."}</strong>
                    <span>
                      {netSnap.transport === "webrtc-p2p" ? "WebRTC P2P Mesh" : "Local Tab Channel"} ·{" "}
                      {netSnap.isHost ? "Host" : "Guest"}
                    </span>
                  </div>
                  <button className="city-danger-btn" onClick={() => sharedMiniNet.disconnect()}>
                    Leave
                  </button>
                </div>

                <div className="city-peer-list">
                  {netSnap.peers.map((p) => (
                    <div key={p.id} className="city-peer-item">
                      <span>
                        {p.isSelf ? "⭐ " : "👤 "}
                        {p.name}
                      </span>
                      <span>
                        {p.game === "hub" ? "In City Hub" : GAME_BY_ID[p.game]?.shortName ?? p.game} · {p.score} pts
                      </span>
                    </div>
                  ))}
                </div>

                {netSnap.isHost && (
                  <div className="city-party-launch">
                    <span>Launch Whole Party Into Game:</span>
                    <div className="city-party-chips">
                      {GAME_CATALOG.map((d) => (
                        <button
                          key={d.id}
                          onClick={() => {
                            sharedMiniNet.hostPartyLaunch(d.id);
                            setShowPartyModal(false);
                            switchGameImmediate(d.id);
                          }}
                        >
                          {d.icon} {d.shortName}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="city-log-box">
              {netSnap.logs.slice(-5).map((l) => (
                <div key={l.id} className={`log-${l.level}`}>
                  [{l.time}] {l.message}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
