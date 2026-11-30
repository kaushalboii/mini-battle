import { useEffect, useState } from "react";
import RacingGame from "../racing/components/RacingGame";
import BallGuysGame from "../ball-guys/components/BallGuysGame";
import { GtaAudio } from "../racing/utils/gtaAudio";
import "./arcade-hub.css";

type ActiveGame = "menu" | "racing" | "ball-guys";

export default function ArcadeHub() {
  const [activeGame, setActiveGame] = useState<ActiveGame>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const g = params.get("game");
      if (g === "racing" || g === "ball-guys") return g;
      return "menu";
    } catch {
      return "menu";
    }
  });

  const [selectedCard, setSelectedCard] = useState<"racing" | "ball-guys">("racing");

  const switchGame = (game: ActiveGame) => {
    GtaAudio.playSelect();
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
  };

  useEffect(() => {
    if (activeGame !== "menu") return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        GtaAudio.playHover();
        setSelectedCard("racing");
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        GtaAudio.playHover();
        setSelectedCard("ball-guys");
      } else if (e.code === "Enter" || e.code === "Space") {
        e.preventDefault();
        switchGame(selectedCard);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeGame, selectedCard]);

  if (activeGame === "racing") {
    return <RacingGame onBackToMenu={() => switchGame("menu")} />;
  }

  if (activeGame === "ball-guys") {
    return <BallGuysGame onBackToMenu={() => switchGame("menu")} />;
  }

  return (
    <div className="arcade-hub-root">
      <div className="arcade-hub-grid" />
      <div className="arcade-hub-vignette" />

      {/* Top Tech Bar */}
      <header className="arcade-hub-topbar">
        <div className="arcade-hub-brand">
          <span className="arcade-hub-logo-main">MINI BATTLE</span>
          <span className="arcade-hub-logo-sub">ARCADE CABINET V3.0</span>
        </div>
        <div className="arcade-hub-topbar-meta">
          <div className="arcade-hub-status-pill">
            <span className="arcade-hub-status-dot" />
            <span>2 GAMES READY</span>
          </div>
          <span>60 FPS WEBGL</span>
        </div>
      </header>

      {/* Main Selection Area */}
      <main className="arcade-hub-main">
        <div className="arcade-hub-title-block">
          <h1 className="arcade-hub-h1">
            SELECT <span>GAME MODE</span>
          </h1>
          <p className="arcade-hub-tagline">
            AUTHENTIC ARCADE GAMEPLAY • PICK A GAME TO START
          </p>
        </div>

        {/* Dual Cards */}
        <div className="arcade-cards-grid">
          {/* Card 1: 3D Racing */}
          <div
            className={`arcade-card card-racing ${selectedCard === "racing" ? "active-selected" : ""}`}
            onClick={() => switchGame("racing")}
            onMouseEnter={() => {
              if (selectedCard !== "racing") {
                GtaAudio.playHover();
                setSelectedCard("racing");
              }
            }}
          >
            <div className="arcade-card-hero">
              <div className="hero-racing-bg" />
              <div className="hero-racing-trackline" />
              <div className="hero-racing-icon">🏎️</div>
            </div>

            <div className="arcade-card-body">
              <div className="arcade-card-top-row">
                <span className="arcade-card-category">3D GRAND PRIX ARCADE</span>
                <span className="arcade-card-players">1 - 4 PLAYERS</span>
              </div>

              <h2 className="arcade-card-title">MINI BATTLE RACING</h2>

              <p className="arcade-card-desc">
                High-speed Kenney 3D circuits with real manual 6-speed transmission, natural
                curb containment, airtime jump mounds, drift recharge nitro boost, and live Wi-Fi mesh multiplayer.
              </p>

              <div className="arcade-card-badges">
                <span className="arcade-badge">6-Speed Manual</span>
                <span className="arcade-badge">Nitro 160+ MPH</span>
                <span className="arcade-badge">Wi-Fi Multiplayer</span>
                <span className="arcade-badge">5 Kenney Circuits</span>
              </div>

              <button
                className="arcade-btn-launch"
                onClick={(e) => {
                  e.stopPropagation();
                  switchGame("racing");
                }}
              >
                <span>▶</span>
                <span>PLAY RACING</span>
              </button>
            </div>
          </div>

          {/* Card 2: Ball Guys */}
          <div
            className={`arcade-card card-ballguys ${selectedCard === "ball-guys" ? "active-selected" : ""}`}
            onClick={() => switchGame("ball-guys")}
            onMouseEnter={() => {
              if (selectedCard !== "ball-guys") {
                GtaAudio.playHover();
                setSelectedCard("ball-guys");
              }
            }}
          >
            <div className="arcade-card-hero">
              <div className="hero-ballguys-bg" />
              <div className="hero-ballguys-basket" />
              <div className="hero-ballguys-preview-group">
                <div className="hero-ball-preview ball-red">
                  <div className="hero-eyes">
                    <div className="hero-eye" />
                    <div className="hero-eye" />
                  </div>
                </div>
                <div className="hero-ball-preview ball-orange">
                  <div className="hero-eyes">
                    <div className="hero-eye" />
                    <div className="hero-eye" />
                  </div>
                </div>
                <div className="hero-ball-preview ball-yellow">
                  <div className="hero-eyes">
                    <div className="hero-eye" />
                    <div className="hero-eye" />
                  </div>
                </div>
              </div>
            </div>

            <div className="arcade-card-body">
              <div className="arcade-card-top-row">
                <span className="arcade-card-category">SQUISHY PHYSICS MERGE</span>
                <span className="arcade-card-players">ROGUELITE ARCADE</span>
              </div>

              <h2 className="arcade-card-title">BALL GUYS</h2>

              <p className="arcade-card-desc">
                Drop living squishy balls with animated cartoon eyes and jiggle physics into the
                striped basket. Merge matching tiers to unlock Mythic Dragon and trigger hotbar abilities.
              </p>

              <div className="arcade-card-badges">
                <span className="arcade-badge">Jiggle Soft-Body</span>
                <span className="arcade-badge">Living Cartoon Eyes</span>
                <span className="arcade-badge">11 Evolution Tiers</span>
                <span className="arcade-badge">Hotbar Abilities Q/W/E/R</span>
              </div>

              <button
                className="arcade-btn-launch"
                onClick={(e) => {
                  e.stopPropagation();
                  switchGame("ball-guys");
                }}
              >
                <span>▶</span>
                <span>PLAY BALL GUYS</span>
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Hint Footer */}
      <footer className="arcade-hub-bottom">
        <div className="arcade-hub-keys">
          <span><span className="arcade-key-pill">A / D</span> or <span className="arcade-key-pill">← / →</span> Navigate</span>
          <span><span className="arcade-key-pill">ENTER</span> or <span className="arcade-key-pill">SPACE</span> Select</span>
        </div>
        <span>AUTOSAVES BEST SCORES IN LOCAL STORAGE</span>
      </footer>
    </div>
  );
}
