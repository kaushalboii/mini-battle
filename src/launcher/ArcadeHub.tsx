import { useEffect, useState } from "react";
import RacingGame from "../racing/components/RacingGame";
import BallGuysGame from "../ball-guys/components/BallGuysGame";
import SchoolDaysGame from "../school-days/components/SchoolDaysGame";
import { GtaAudio } from "../racing/utils/gtaAudio";
import "./arcade-hub.css";

type ActiveGame = "menu" | "racing" | "ball-guys" | "school-days";
type CardKey = "racing" | "ball-guys" | "school-days";

const CARD_ORDER: CardKey[] = ["school-days", "racing", "ball-guys"];

export default function ArcadeHub() {
  const [activeGame, setActiveGame] = useState<ActiveGame>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const g = params.get("game");
      if (g === "racing" || g === "ball-guys" || g === "school-days") return g;
      return "menu";
    } catch {
      return "menu";
    }
  });

  const [selectedCard, setSelectedCard] = useState<CardKey>("school-days");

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
      const idx = CARD_ORDER.indexOf(selectedCard);
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        GtaAudio.playHover();
        setSelectedCard(CARD_ORDER[(idx + CARD_ORDER.length - 1) % CARD_ORDER.length]);
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        GtaAudio.playHover();
        setSelectedCard(CARD_ORDER[(idx + 1) % CARD_ORDER.length]);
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

  if (activeGame === "school-days") {
    return <SchoolDaysGame onBackToHub={() => switchGame("menu")} />;
  }

  return (
    <div className="arcade-hub-root">
      <div className="arcade-hub-ambient" />
      <div className="arcade-hub-grid" />

      {/* Top Header */}
      <header className="arcade-hub-topbar">
        <div className="arcade-hub-brand">
          <span className="arcade-hub-logo-main">MINI BATTLE</span>
          <span className="arcade-hub-logo-sub">ARCADE COLLECTION</span>
        </div>
        <div className="arcade-hub-topbar-meta">
          <div className="arcade-hub-status-pill">
            <span className="arcade-hub-status-dot" />
            <span>3 Games Available</span>
          </div>
        </div>
      </header>

      {/* Main Showcase */}
      <main className="arcade-hub-main">
        <div className="arcade-hub-title-block">
          <h1 className="arcade-hub-h1">Select Experience</h1>
          <p className="arcade-hub-tagline">Choose an arcade title to begin playing</p>
        </div>

        {/* Showcase Cards */}
        <div className="arcade-cards-grid">
          {/* Card 0: School Days – The Pen Games 3D */}
          <div
            className={`arcade-card card-schooldays ${selectedCard === "school-days" ? "active-selected" : ""}`}
            onClick={() => switchGame("school-days")}
            onMouseEnter={() => {
              if (selectedCard !== "school-days") {
                GtaAudio.playHover();
                setSelectedCard("school-days");
              }
            }}
          >
            <div className="arcade-card-hero hero-schooldays">
              <div className="hero-art-container">
                <svg viewBox="0 0 280 120" className="hero-svg-car" fill="none">
                  {/* Wooden school desk surface */}
                  <rect x="30" y="84" width="220" height="16" rx="4" fill="#92400e" stroke="#f59e0b" strokeWidth="1.5" />
                  {/* Notebook */}
                  <rect x="108" y="34" width="64" height="50" rx="4" fill="#fefce8" stroke="#94a3b8" strokeWidth="1.5" />
                  <line x1="118" y1="46" x2="162" y2="46" stroke="#93c5fd" strokeWidth="1.5" />
                  <line x1="118" y1="56" x2="162" y2="56" stroke="#93c5fd" strokeWidth="1.5" />
                  <line x1="118" y1="66" x2="162" y2="66" stroke="#93c5fd" strokeWidth="1.5" />
                  {/* Blue BIC Pen */}
                  <g transform="rotate(-14 82 66)">
                    <rect x="44" y="61" width="70" height="9" rx="3" fill="#2563eb" stroke="#93c5fd" strokeWidth="1.2" />
                    <polygon points="114,61 128,65.5 114,70" fill="#fbbf24" />
                  </g>
                  {/* Yellow HB Pencil */}
                  <g transform="rotate(12 198 66)">
                    <rect x="160" y="61" width="70" height="9" rx="2" fill="#eab308" stroke="#fef08a" strokeWidth="1.2" />
                    <rect x="150" y="61" width="10" height="9" rx="2" fill="#f472b6" />
                    <polygon points="230,61 244,65.5 230,70" fill="#fde68a" />
                  </g>
                </svg>
              </div>
            </div>

            <div className="arcade-card-body">
              <div className="arcade-card-top-row">
                <span className="arcade-card-category">3D Classroom Collection</span>
                <span className="arcade-card-players">1 - 2 Players</span>
              </div>

              <h2 className="arcade-card-title">School Days 3D</h2>

              <p className="arcade-card-desc">
                Sit at your old school desk inside a 3D classroom! Play Pen Fight physics,
                Pen &amp; Paper (Dots &amp; Boxes, Tic-Tac-Toe), and Pen Cap Challenge.
              </p>

              <div className="arcade-card-badges">
                <span className="arcade-badge">Pen Fight Physics</span>
                <span className="arcade-badge">3D Notebook Ink</span>
                <span className="arcade-badge">Pen Cap Flick</span>
                <span className="arcade-badge">Classic School Mode</span>
              </div>

              <button
                className="arcade-btn-launch"
                onClick={(e) => {
                  e.stopPropagation();
                  switchGame("school-days");
                }}
              >
                <span>Play School Days</span>
                <svg viewBox="0 0 24 24" className="arcade-btn-arrow">
                  <path d="M5 12h14M12 5l7 7-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </svg>
              </button>
            </div>
          </div>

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
            <div className="arcade-card-hero hero-racing">
              <div className="hero-art-container">
                {/* Custom Aerodynamic Racing GT Car Vector SVG */}
                <svg viewBox="0 0 280 120" className="hero-svg-car" fill="none">
                  {/* Speed streak lines */}
                  <line x1="20" y1="90" x2="80" y2="90" stroke="rgba(56, 189, 248, 0.4)" strokeWidth="2" strokeDasharray="6 4" />
                  <line x1="10" y1="98" x2="60" y2="98" stroke="rgba(56, 189, 248, 0.3)" strokeWidth="1.5" strokeDasharray="8 6" />
                  <line x1="30" y1="106" x2="110" y2="106" stroke="rgba(56, 189, 248, 0.5)" strokeWidth="2" strokeDasharray="10 4" />

                  {/* Ground Shadow */}
                  <ellipse cx="145" cy="104" rx="100" ry="8" fill="rgba(0, 0, 0, 0.45)" />

                  {/* Rear Wing Spoiler */}
                  <path d="M52 46 L82 46 L76 56 L46 56 Z" fill="#ef4444" stroke="#991b1b" strokeWidth="2" />
                  <line x1="58" y1="56" x2="60" y2="70" stroke="#7f1d1d" strokeWidth="3" />
                  <line x1="72" y1="56" x2="74" y2="70" stroke="#7f1d1d" strokeWidth="3" />

                  {/* Car Aerodynamic Body */}
                  <path
                    d="M 50 78 
                       C 60 74, 75 70, 95 68 
                       C 115 54, 140 44, 175 44 
                       C 200 44, 215 56, 230 68 
                       C 245 70, 255 76, 258 84 
                       C 255 92, 245 96, 232 96 
                       C 220 96, 208 86, 196 86 
                       C 184 86, 172 96, 150 96 
                       C 125 96, 115 86, 102 86 
                       C 90 86, 80 96, 60 96 
                       C 48 96, 42 88, 50 78 Z"
                    fill="url(#racingBodyGrad)"
                    stroke="#dc2626"
                    strokeWidth="2"
                  />

                  {/* Cockpit Canopy Windshield */}
                  <path
                    d="M 125 66 
                       C 138 52, 158 48, 180 50 
                       C 192 51, 202 58, 208 66 Z"
                    fill="url(#canopyGrad)"
                    stroke="rgba(255, 255, 255, 0.6)"
                    strokeWidth="1.5"
                  />

                  {/* Driver Helmet */}
                  <ellipse cx="162" cy="58" rx="6" ry="7" fill="#facc15" />
                  <path d="M 160 56 Q 166 56 167 59" stroke="#000" strokeWidth="2" />

                  {/* Front Headlight Beam */}
                  <polygon points="252,78 258,82 250,84" fill="#67e8f9" />
                  <path d="M 258 80 L 278 76 L 278 88 Z" fill="rgba(103, 232, 249, 0.2)" />

                  {/* Rear Wheels */}
                  <circle cx="85" cy="94" r="15" fill="#090d16" stroke="#475569" strokeWidth="3" />
                  <circle cx="85" cy="94" r="7" fill="#94a3b8" />
                  <circle cx="85" cy="94" r="3" fill="#0f172a" />

                  {/* Front Wheels */}
                  <circle cx="215" cy="94" r="14" fill="#090d16" stroke="#475569" strokeWidth="3" />
                  <circle cx="215" cy="94" r="6.5" fill="#94a3b8" />
                  <circle cx="215" cy="94" r="2.5" fill="#0f172a" />

                  <defs>
                    <linearGradient id="racingBodyGrad" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#b91c1c" />
                      <stop offset="40%" stopColor="#ef4444" />
                      <stop offset="100%" stopColor="#f87171" />
                    </linearGradient>
                    <linearGradient id="canopyGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="rgba(255, 255, 255, 0.85)" />
                      <stop offset="40%" stopColor="rgba(56, 189, 248, 0.7)" />
                      <stop offset="100%" stopColor="rgba(15, 23, 42, 0.9)" />
                    </linearGradient>
                  </defs>
                </svg>
              </div>
            </div>

            <div className="arcade-card-body">
              <div className="arcade-card-top-row">
                <span className="arcade-card-category">3D Circuit Racing</span>
                <span className="arcade-card-players">1 - 4 Players</span>
              </div>

              <h2 className="arcade-card-title">Mini Battle Racing</h2>

              <p className="arcade-card-desc">
                Fast-paced 3D arcade racing with 6-speed manual transmission, dynamic drifting,
                jump mounds, nitro boost, and local Wi-Fi mesh multiplayer.
              </p>

              <div className="arcade-card-badges">
                <span className="arcade-badge">6-Speed Manual</span>
                <span className="arcade-badge">Dynamic Drifting</span>
                <span className="arcade-badge">Nitro Boost</span>
                <span className="arcade-badge">Multiplayer Mesh</span>
              </div>

              <button
                className="arcade-btn-launch"
                onClick={(e) => {
                  e.stopPropagation();
                  switchGame("racing");
                }}
              >
                <span>Play Racing</span>
                <svg viewBox="0 0 24 24" className="arcade-btn-arrow">
                  <path d="M5 12h14M12 5l7 7-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </svg>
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
            <div className="arcade-card-hero hero-ballguys">
              <div className="hero-art-container">
                {/* Custom Living Squishy Ball Guy Vector Graphic */}
                <svg viewBox="0 0 280 120" className="hero-svg-balls" fill="none">
                  {/* Soft Ground Shadow */}
                  <ellipse cx="140" cy="105" rx="70" ry="7" fill="rgba(0, 0, 0, 0.45)" />

                  {/* Left Small Pink Ball Guy */}
                  <g className="hero-ball-squish-left">
                    <circle cx="82" cy="88" r="22" fill="url(#pinkBallGrad)" stroke="#9f1239" strokeWidth="2.2" />
                    <ellipse cx="76" cy="78" rx="6" ry="3.5" fill="rgba(255, 255, 255, 0.45)" transform="rotate(-30 76 78)" />
                    {/* Eyes */}
                    <circle cx="76" cy="85" r="4.2" fill="#fff" stroke="#000" strokeWidth="1.2" />
                    <circle cx="86" cy="85" r="4.2" fill="#fff" stroke="#000" strokeWidth="1.2" />
                    <circle cx="77" cy="85" r="2.2" fill="#000" />
                    <circle cx="87" cy="85" r="2.2" fill="#000" />
                    <circle cx="76" cy="84" r="0.8" fill="#fff" />
                    <circle cx="86" cy="84" r="0.8" fill="#fff" />
                    {/* Smile */}
                    <path d="M 78 92 Q 81 95 84 92" stroke="#000" strokeWidth="1.4" strokeLinecap="round" fill="none" />
                  </g>

                  {/* Main Green Center Ball Guy */}
                  <g className="hero-ball-squish-center">
                    <ellipse cx="140" cy="68" rx="38" ry="36" fill="url(#greenBallGrad)" stroke="#047857" strokeWidth="2.8" />
                    {/* Specular gloss */}
                    <ellipse cx="128" cy="52" rx="12" ry="6" fill="rgba(255, 255, 255, 0.45)" transform="rotate(-25 128 52)" />
                    {/* Expressive big eyes */}
                    <circle cx="128" cy="64" r="8" fill="#fff" stroke="#090d16" strokeWidth="1.8" />
                    <circle cx="148" cy="64" r="8" fill="#fff" stroke="#090d16" strokeWidth="1.8" />
                    <circle cx="130" cy="64" r="4.2" fill="#090d16" />
                    <circle cx="150" cy="64" r="4.2" fill="#090d16" />
                    <circle cx="128" cy="62" r="1.6" fill="#fff" />
                    <circle cx="148" cy="62" r="1.6" fill="#fff" />
                    {/* Happy smile */}
                    <path d="M 133 76 Q 139 82 145 76" stroke="#090d16" strokeWidth="2" strokeLinecap="round" fill="none" />
                  </g>

                  {/* Right Orange Ball Guy */}
                  <g className="hero-ball-squish-right">
                    <circle cx="198" cy="84" r="26" fill="url(#orangeBallGrad)" stroke="#c2410c" strokeWidth="2.4" />
                    <ellipse cx="190" cy="72" rx="8" ry="4" fill="rgba(255, 255, 255, 0.45)" transform="rotate(-30 190 72)" />
                    {/* Eyes */}
                    <circle cx="190" cy="81" r="5" fill="#fff" stroke="#000" strokeWidth="1.4" />
                    <circle cx="202" cy="81" r="5" fill="#fff" stroke="#000" strokeWidth="1.4" />
                    <circle cx="189" cy="81" r="2.6" fill="#000" />
                    <circle cx="201" cy="81" r="2.6" fill="#000" />
                    <circle cx="188" cy="80" r="1" fill="#fff" />
                    <circle cx="200" cy="80" r="1" fill="#fff" />
                    {/* Smile */}
                    <path d="M 192 88 Q 196 92 200 88" stroke="#000" strokeWidth="1.6" strokeLinecap="round" fill="none" />
                  </g>

                  <defs>
                    <radialGradient id="greenBallGrad" cx="30%" cy="30%" r="70%">
                      <stop offset="0%" stopColor="#86efac" />
                      <stop offset="65%" stopColor="#10b981" />
                      <stop offset="100%" stopColor="#047857" />
                    </radialGradient>
                    <radialGradient id="pinkBallGrad" cx="30%" cy="30%" r="70%">
                      <stop offset="0%" stopColor="#fbcfe8" />
                      <stop offset="65%" stopColor="#f43f5e" />
                      <stop offset="100%" stopColor="#9f1239" />
                    </radialGradient>
                    <radialGradient id="orangeBallGrad" cx="30%" cy="30%" r="70%">
                      <stop offset="0%" stopColor="#fed7aa" />
                      <stop offset="65%" stopColor="#f97316" />
                      <stop offset="100%" stopColor="#c2410c" />
                    </radialGradient>
                  </defs>
                </svg>
              </div>
            </div>

            <div className="arcade-card-body">
              <div className="arcade-card-top-row">
                <span className="arcade-card-category">Physics Merge Puzzle</span>
                <span className="arcade-card-players">Single Player</span>
              </div>

              <h2 className="arcade-card-title">Ball Guys</h2>

              <p className="arcade-card-desc">
                Drop living squishy balls with animated cartoon eyes and soft-body jiggle physics
                into the hazard basket. Merge matching tiers to unlock Mythic Apex and tactical abilities.
              </p>

              <div className="arcade-card-badges">
                <span className="arcade-badge">Jiggle Soft-Body</span>
                <span className="arcade-badge">Living Cartoon Eyes</span>
                <span className="arcade-badge">11 Evolution Tiers</span>
                <span className="arcade-badge">Tactical Abilities Q/W/E/R</span>
              </div>

              <button
                className="arcade-btn-launch"
                onClick={(e) => {
                  e.stopPropagation();
                  switchGame("ball-guys");
                }}
              >
                <span>Play Ball Guys</span>
                <svg viewBox="0 0 24 24" className="arcade-btn-arrow">
                  <path d="M5 12h14M12 5l7 7-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Hint Footer */}
      <footer className="arcade-hub-bottom">
        <div className="arcade-hub-keys">
          <span><span className="arcade-key-pill">A / D</span> or <span className="arcade-key-pill">← / →</span> Navigate</span>
          <span><span className="arcade-key-pill">Enter</span> or <span className="arcade-key-pill">Space</span> Select</span>
        </div>
        <span className="arcade-hub-save-hint">Autosaves high scores locally</span>
      </footer>
    </div>
  );
}
