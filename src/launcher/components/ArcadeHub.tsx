import { useCallback, useEffect, useRef, useState } from "react";
import RacingGame from "../../racing/components/RacingGame";
import BallGuysGame from "../../ball-guys/components/BallGuysGame";
import SchoolDaysGame from "../../school-days/components/SchoolDaysGame";
import LastLightGame from "../../last-light/components/LastLightGame";
import { GtaAudio } from "../../racing/utils/gtaAudio";
import { CityHub3D, CityLandmarkId, LandmarkProjection } from "../engine/CityHub3D";
import "../styles/arcade-hub.css";

type ActiveGame = "menu" | CityLandmarkId;

const LANDMARK_META: Record<
  CityLandmarkId,
  { icon: string; title: string; subtitle: string; badgeClass: string; color: string }
> = {
  "school-days": {
    icon: "🏫",
    title: "School · Pen Games 3D",
    subtitle: "Click School to enter classroom",
    badgeClass: "pin-school",
    color: "#f59e0b",
  },
  racing: {
    icon: "🏁",
    title: "Race Track · Circuit 3D",
    subtitle: "Click Track to race",
    badgeClass: "pin-track",
    color: "#38bdf8",
  },
  "ball-guys": {
    icon: "🟢",
    title: "Ball Guys · Toy Dome",
    subtitle: "Click Arena to play",
    badgeClass: "pin-balls",
    color: "#22c55e",
  },
  "last-light": {
    icon: "🗼",
    title: "Last Light · Beacon 3D",
    subtitle: "Click Lighthouse to defend",
    badgeClass: "pin-lighthouse",
    color: "#fde047",
  },
};

const ORDER: CityLandmarkId[] = ["school-days", "racing", "ball-guys", "last-light"];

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
      if (g === "racing" || g === "ball-guys" || g === "school-days" || g === "last-light") return g;
      return "menu";
    } catch {
      return "menu";
    }
  });

  const [selectedCard, setSelectedCard] = useState<CityLandmarkId>("school-days");
  const [hoveredLandmark, setHoveredLandmark] = useState<CityLandmarkId | null>(null);
  const [enteringLandmark, setEnteringLandmark] = useState<CityLandmarkId | null>(null);
  const [projections, setProjections] = useState<LandmarkProjection[]>([]);
  const [cityStatus, setCityStatus] = useState<string>("3D City · Loading Classroom & Track...");

  const switchGameImmediate = useCallback((game: ActiveGame) => {
    setEnteringLandmark(null);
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
    (id: CityLandmarkId) => {
      if (enteringLandmark) return;
      GtaAudio.playSelect();
      setEnteringLandmark(id);
      setSelectedCard(id);
      cityRef.current?.focusOnLandmark(id);
      if (launchTimerRef.current) {
        window.clearTimeout(launchTimerRef.current);
      }
      launchTimerRef.current = window.setTimeout(() => {
        switchGameImmediate(id);
      }, 360);
    },
    [enteringLandmark, switchGameImmediate],
  );

  // Initialize 3D City when on menu
  useEffect(() => {
    if (activeGame !== "menu") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;

    CityHub3D.create(
      canvas,
      (items) => {
        if (!disposed) {
          setProjections(items);
        }
      },
      (ready, label) => {
        if (!disposed) {
          setCityStatus(ready ? "3D Interactive City · Live Arenas" : label);
        }
      },
    ).then((city) => {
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

  useEffect(() => {
    if (activeGame !== "menu") return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const idx = ORDER.indexOf(selectedCard);
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        GtaAudio.playHover();
        const next = ORDER[(idx + ORDER.length - 1) % ORDER.length];
        setSelectedCard(next);
        cityRef.current?.focusOnLandmark(next);
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        GtaAudio.playHover();
        const next = ORDER[(idx + 1) % ORDER.length];
        setSelectedCard(next);
        cityRef.current?.focusOnLandmark(next);
      } else if (e.code === "Digit1") {
        enterLandmark("school-days");
      } else if (e.code === "Digit2") {
        enterLandmark("racing");
      } else if (e.code === "Digit3") {
        enterLandmark("ball-guys");
      } else if (e.code === "Digit4") {
        enterLandmark("last-light");
      } else if (e.code === "Enter" || e.code === "Space") {
        e.preventDefault();
        enterLandmark(selectedCard);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeGame, enterLandmark, selectedCard]);

  if (activeGame === "racing") {
    return <RacingGame onBackToMenu={() => switchGameImmediate("menu")} />;
  }

  if (activeGame === "ball-guys") {
    return <BallGuysGame onBackToMenu={() => switchGameImmediate("menu")} />;
  }

  if (activeGame === "school-days") {
    return <SchoolDaysGame onBackToHub={() => switchGameImmediate("menu")} />;
  }

  if (activeGame === "last-light") {
    return <LastLightGame onBackToMenu={() => switchGameImmediate("menu")} />;
  }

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

      {/* Floating 3D-Projected Landmark Badges */}
      <div className="city-pins-layer">
        {projections.map((p) => {
          if (!p.visible) return null;
          const meta = LANDMARK_META[p.id];
          const isHot = p.hovered || hoveredLandmark === p.id || selectedCard === p.id;
          return (
            <button
              key={p.id}
              className={`city-pin ${meta.badgeClass} ${isHot ? "active" : ""}`}
              style={{ left: `${p.screenX}px`, top: `${p.screenY}px` }}
              onMouseEnter={() => {
                GtaAudio.playHover();
                setHoveredLandmark(p.id);
                setSelectedCard(p.id);
                cityRef.current?.setHoveredLandmark(p.id);
              }}
              onMouseLeave={() => {
                setHoveredLandmark(null);
                cityRef.current?.setHoveredLandmark(null);
              }}
              onClick={() => enterLandmark(p.id)}
            >
              <span className="city-pin-icon">{meta.icon}</span>
              <span className="city-pin-text">
                <strong>{meta.title}</strong>
                <small>{meta.subtitle}</small>
              </span>
            </button>
          );
        })}
      </div>

      {/* Top Overlay Header */}
      <header className="city-topbar">
        <div className="city-brand">
          <span className="city-logo-main">MINI BATTLE 3D CITY</span>
          <span className="city-logo-sub">CLICK THE SCHOOL, RACE TRACK, BALL ARENA, OR LIGHTHOUSE TO PLAY</span>
        </div>
        <div className="arcade-hub-status-pill">
          <span className="arcade-hub-status-dot" />
          <span>{cityStatus}</span>
        </div>
      </header>

      {/* Entering Transition Pill */}
      {enteringLandmark && (
        <div className="city-entering-toast">
          Entering {LANDMARK_META[enteringLandmark].title}...
        </div>
      )}

      {/* Bottom Quick-Jump Dock */}
      <footer className="city-bottom-dock">
        <div className="city-dock-pills">
          {ORDER.map((id, i) => {
            const meta = LANDMARK_META[id];
            return (
              <button
                key={id}
                className={`city-dock-btn ${selectedCard === id ? "selected" : ""}`}
                onMouseEnter={() => {
                  GtaAudio.playHover();
                  setSelectedCard(id);
                  setHoveredLandmark(id);
                  cityRef.current?.setHoveredLandmark(id);
                }}
                onMouseLeave={() => {
                  setHoveredLandmark(null);
                  cityRef.current?.setHoveredLandmark(null);
                }}
                onClick={() => enterLandmark(id)}
              >
                <span className="city-dock-num">{i + 1}</span>
                <span>{meta.icon}</span>
                <span>{meta.title}</span>
              </button>
            );
          })}
          <button
            className="city-dock-btn reset"
            onClick={() => {
              GtaAudio.playHover();
              cityRef.current?.focusOnLandmark(null);
            }}
          >
            ↺ Full City
          </button>
        </div>
        <div className="city-controls-hint">
          Drag to orbit · Scroll to zoom · Click any 3D landmark (or press 1–4) to play
        </div>
      </footer>
    </div>
  );
}
