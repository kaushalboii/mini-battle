import { useCallback, useEffect, useRef, useState } from "react";
import RacingGame from "../../racing/components/RacingGame";
import BallGuysGame from "../../ball-guys/components/BallGuysGame";
import SchoolDaysGame from "../../school-days/components/SchoolDaysGame";
import LastLightGame from "../../last-light/components/LastLightGame";
import { GtaAudio } from "../../racing/utils/gtaAudio";
import { CityHub3D, CityLandmarkId } from "../engine/CityHub3D";
import "../styles/arcade-hub.css";

type ActiveGame = "menu" | CityLandmarkId;

const LANDMARK_LABELS: Record<CityLandmarkId, { title: string; action: string }> = {
  "school-days": { title: "School Campus", action: "Enter Pen Games 3D" },
  racing: { title: "Grand Prix Circuit", action: "Start 3D Racing" },
  "ball-guys": { title: "Toy Dome Arena", action: "Play Ball Guys" },
  "last-light": { title: "Harbor Lighthouse", action: "Defend the Beacon" },
};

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

  const [hoveredLandmark, setHoveredLandmark] = useState<CityLandmarkId | null>(null);
  const [enteringLandmark, setEnteringLandmark] = useState<CityLandmarkId | null>(null);

  const switchGameImmediate = useCallback((game: ActiveGame) => {
    setEnteringLandmark(null);
    setHoveredLandmark(null);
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

  const activeTip = enteringLandmark ?? hoveredLandmark;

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
          <span className="city-logo-main">MINI BATTLE</span>
          <span className="city-logo-sub">Drag to explore · Click School, Circuit, Arena, or Lighthouse</span>
        </div>
      </header>

      {activeTip && (
        <div className="city-hover-caption">
          <strong>{LANDMARK_LABELS[activeTip].title}</strong>
          <span>{enteringLandmark ? "Loading..." : LANDMARK_LABELS[activeTip].action}</span>
        </div>
      )}
    </div>
  );
}
