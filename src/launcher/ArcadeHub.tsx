import { useEffect, useState } from "react";
import RacingGame from "../racing/components/RacingGame";
import BallGuysGame from "../ball-guys/components/BallGuysGame";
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

  // Keep URL in sync with chosen game
  const switchGame = (game: ActiveGame) => {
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

  // Keyboard navigation for Game Selection Menu
  useEffect(() => {
    if (activeGame !== "menu") return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        setSelectedCard("racing");
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        setSelectedCard("ball-guys");
      } else if (e.code === "Enter" || e.code === "Space") {
        e.preventDefault();
        switchGame(selectedCard);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeGame, selectedCard]);

  // Render 3D Racing Game
  if (activeGame === "racing") {
    return <RacingGame onBackToMenu={() => switchGame("menu")} />;
  }

  // Render Ball Guys Game
  if (activeGame === "ball-guys") {
    return <BallGuysGame onBackToMenu={() => switchGame("menu")} />;
  }

  // Render Main Game Selection Menu
  return (
    <div className="arcade-hub-root">
      <div className="arcade-hub-grid" />
      <div className="arcade-hub-vignette" />

      {/* Header */}
      <header className="arcade-hub-header">
        <span className="arcade-hub-badge">MINI BATTLE ENTERTAINMENT</span>
        <h1 className="arcade-hub-title">ARCADE GAME HUB</h1>
        <p className="arcade-hub-subtitle">Choose a game to play from the arcade cabinet</p>
      </header>

      {/* Dual Game Showcase */}
      <main className="arcade-cards-container">
        {/* Game 1: 3D Racing */}
        <div
          className={`arcade-game-card card-racing ${selectedCard === "racing" ? "selected" : ""}`}
          onClick={() => switchGame("racing")}
          onMouseEnter={() => setSelectedCard("racing")}
        >
          <div className="arcade-card-visual visual-racing">
            <span className="arcade-card-icon">🏎️</span>
          </div>

          <div className="arcade-card-meta">
            <span className="arcade-card-tag">3D GRAND PRIX</span>
            <span className="arcade-card-players">1 - 4 PLAYERS</span>
          </div>

          <h2 className="arcade-card-name">MINI BATTLE RACING</h2>

          <p className="arcade-card-desc">
            Fast-paced 3D arcade racing with 6-speed manual transmission, dynamic drifting,
            Kenney circuits, jump airtime bumps, nitro boost, and live Wi-Fi mesh multiplayer.
          </p>

          <div className="arcade-card-pills">
            <span className="arcade-pill">6-Speed Gears</span>
            <span className="arcade-pill">Nitro Boost</span>
            <span className="arcade-pill">Wi-Fi Multiplayer</span>
            <span className="arcade-pill">5 Grand Prix Tracks</span>
          </div>

          <button
            className="arcade-play-btn"
            onClick={(e) => {
              e.stopPropagation();
              switchGame("racing");
            }}
          >
            <span>▶</span>
            <span>PLAY RACING</span>
          </button>
        </div>

        {/* Game 2: Ball Guys */}
        <div
          className={`arcade-game-card card-ballguys ${selectedCard === "ball-guys" ? "selected" : ""}`}
          onClick={() => switchGame("ball-guys")}
          onMouseEnter={() => setSelectedCard("ball-guys")}
        >
          <div className="arcade-card-visual visual-ballguys">
            <span className="arcade-card-icon">🟢</span>
          </div>

          <div className="arcade-card-meta">
            <span className="arcade-card-tag">SQUISHY PHYSICS MERGE</span>
            <span className="arcade-card-players">ARCADE ROGUELITE</span>
          </div>

          <h2 className="arcade-card-name">BALL GUYS</h2>

          <p className="arcade-card-desc">
            Drop and merge living squishy balls with expressive animated eyes into the hazard basket!
            Evolve from Tiny Cyan to Mythic Dragon and unlock abilities to shake, crush, and chain combos.
          </p>

          <div className="arcade-card-pills">
            <span className="arcade-pill">11 Merge Tiers</span>
            <span className="arcade-pill">Animated Eyes</span>
            <span className="arcade-pill">Hotbar Abilities</span>
            <span className="arcade-pill">Combo Chimes</span>
          </div>

          <button
            className="arcade-play-btn"
            onClick={(e) => {
              e.stopPropagation();
              switchGame("ball-guys");
            }}
          >
            <span>▶</span>
            <span>PLAY BALL GUYS</span>
          </button>
        </div>
      </main>

      {/* Footer Instructions */}
      <footer className="arcade-hub-footer">
        <span>
          <kbd className="arcade-key-hint">A / D</kbd> or <kbd className="arcade-key-hint">← / →</kbd> Choose Game
        </span>
        <span>
          <kbd className="arcade-key-hint">ENTER</kbd> or <kbd className="arcade-key-hint">SPACE</kbd> Launch Game
        </span>
      </footer>
    </div>
  );
}
