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
import {
  CityHub3D,
  type CityLandmarkId,
  type CityPickResult,
  type CityVehicleTelemetry,
} from "../engine/CityHub3D";
import { GAME_CATALOG } from "../../shared/arcade/GameRegistry";
import { loadArcadeProgress } from "../../shared/arcade/ArcadePlatform";
import {
  CITY_DISTRICTS,
  DISTRICT_BY_ID,
  DISTRICT_CATEGORIES,
  type DistrictCategoryKey,
} from "../data/cityDistricts";
import "../styles/arcade-hub.css";

type ActiveGame = "menu" | CityLandmarkId;

const VALID_GAMES = new Set<string>(GAME_CATALOG.map((d) => d.id));

interface TipState {
  visible: boolean;
  x: number;
  y: number;
  color: string;
  label: string;
  sub: string;
}

function formatClock(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${hh}:${mm} · 12 DISTRICTS`;
}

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
  const lastClickRef = useRef<{ id: CityLandmarkId | null; time: number }>({ id: null, time: 0 });
  const pinRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const btnDayRef = useRef<HTMLButtonElement>(null);
  const btnNightRef = useRef<HTMLButtonElement>(null);
  const exploreRef = useRef<HTMLDivElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const keysRef = useRef<Record<string, boolean>>({});
  const sketchCanvasRef = useRef<HTMLCanvasElement>(null);
  const sketchDrawingRef = useRef(false);
  const sketchStrokesRef = useRef<
    Array<{ color: string; width: number; points: Array<{ x: number; y: number }> }>
  >([]);
  const activeStrokeRef = useRef<{
    color: string;
    width: number;
    points: Array<{ x: number; y: number }>;
  } | null>(null);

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

  const [cityReady, setCityReady] = useState(false);
  const [isNight, setIsNight] = useState(false);
  const [clockText, setClockText] = useState(formatClock);
  const [hoveredLandmark, setHoveredLandmark] = useState<CityLandmarkId | null>(null);
  const [selectedLandmark, setSelectedLandmark] = useState<CityLandmarkId | null>(null);
  const [tourActive, setTourActive] = useState(false);
  const [enteringLandmark, setEnteringLandmark] = useState<CityLandmarkId | null>(null);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [dropOpen, setDropOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [hoverCategory, setHoverCategory] = useState<DistrictCategoryKey | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [followVehicle, setFollowVehicle] = useState(false);
  const [vehicleTelemetry, setVehicleTelemetry] = useState<CityVehicleTelemetry | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const [sketchMode, setSketchMode] = useState(false);
  const [sketchColor, setSketchColor] = useState<string>("#292929");
  const [sketchWidth, setSketchWidth] = useState<number>(2.5);
  const [sketchCount, setSketchCount] = useState<number>(0);
  const [knobStyle, setKnobStyle] = useState<{ width: number; x: number }>({ width: 72, x: 0 });
  const [tip, setTip] = useState<TipState>({
    visible: false,
    x: 0,
    y: 0,
    color: "#D98B70",
    label: "",
    sub: "",
  });

  const progress = useMemo(() => loadArcadeProgress(), [activeGame]);

  const categoryCounts = useMemo(() => {
    const counts: Record<DistrictCategoryKey, number> = {
      "3d-worlds": 0,
      action: 0,
      arcade: 0,
      sports: 0,
      puzzle: 0,
      multiplayer: 0,
    };
    for (const d of CITY_DISTRICTS) {
      counts[d.catKey] += 1;
    }
    return counts;
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastText(msg);
  }, []);

  useEffect(() => {
    if (!toastText) return;
    const t = window.setTimeout(() => setToastText(null), 2400);
    return () => window.clearTimeout(t);
  }, [toastText]);

  useEffect(() => {
    const id = window.setInterval(() => setClockText(formatClock()), 15000);
    return () => window.clearInterval(id);
  }, []);

  const updateKnob = useCallback(() => {
    const btn = isNight ? btnNightRef.current : btnDayRef.current;
    if (!btn) return;
    setKnobStyle({ width: btn.offsetWidth, x: btn.offsetLeft - 3 });
  }, [isNight]);

  useEffect(() => {
    if (activeGame !== "menu") return;
    updateKnob();
    window.addEventListener("resize", updateKnob);
    return () => window.removeEventListener("resize", updateKnob);
  }, [activeGame, cityReady, updateKnob]);

  const switchGameImmediate = useCallback((game: ActiveGame) => {
    setEnteringLandmark(null);
    setHoveredLandmark(null);
    setSelectedLandmark(null);
    setTourActive(false);
    setSelectedVehicleId(null);
    setFollowVehicle(false);
    setVehicleTelemetry(null);
    setExploreOpen(false);
    setDropOpen(false);
    setAboutOpen(false);
    setCityReady(false);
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

  const launchGame = useCallback(
    (id: CityLandmarkId) => {
      if (enteringLandmark) return;
      GtaAudio.playSelect();
      setEnteringLandmark(id);
      cityRef.current?.focusOnLandmark(id, { tour: false, offsetForPanel: false });
      if (launchTimerRef.current) {
        window.clearTimeout(launchTimerRef.current);
      }
      launchTimerRef.current = window.setTimeout(() => {
        switchGameImmediate(id);
      }, 360);
    },
    [enteringLandmark, switchGameImmediate],
  );

  const selectDistrict = useCallback((id: CityLandmarkId) => {
    GtaAudio.playSelect();
    setAboutOpen(false);
    setExploreOpen(false);
    setDropOpen(false);
    setSelectedVehicleId(null);
    setFollowVehicle(false);
    setVehicleTelemetry(null);
    cityRef.current?.selectVehicle(null);
    setSelectedLandmark(id);
    setTourActive(false);
    const offsetForPanel = window.innerWidth > 900;
    cityRef.current?.focusOnLandmark(id, { tour: false, offsetForPanel });
  }, []);

  const deselectDistrict = useCallback(() => {
    if (!selectedLandmark) return;
    GtaAudio.playBack();
    setSelectedLandmark(null);
    setTourActive(false);
    cityRef.current?.focusOnLandmark(null);
  }, [selectedLandmark]);

  const toggleTour = useCallback(() => {
    if (!selectedLandmark) return;
    const next = !tourActive;
    GtaAudio.playTabSwitch();
    setTourActive(next);
    cityRef.current?.focusOnLandmark(selectedLandmark, {
      tour: next,
      offsetForPanel: !next && window.innerWidth > 900,
    });
  }, [selectedLandmark, tourActive]);

  const openVehicle = useCallback((id: string, autoFollow = false) => {
    const city = cityRef.current;
    if (!city) return;
    GtaAudio.playSelect();
    setSelectedLandmark(null);
    setTourActive(false);
    setSelectedVehicleId(id);
    setFollowVehicle(autoFollow);
    city.setSelectedLandmark(null);
    city.selectVehicle(id);
    city.setFollowVehicle(autoFollow ? id : null);
    setVehicleTelemetry(city.getVehicleTelemetry(id));
  }, []);

  const closeVehicle = useCallback(() => {
    setSelectedVehicleId(null);
    setFollowVehicle(false);
    setVehicleTelemetry(null);
    cityRef.current?.selectVehicle(null);
  }, []);

  const toggleFollowVehicle = useCallback(() => {
    if (!selectedVehicleId) return;
    const next = !followVehicle;
    setFollowVehicle(next);
    cityRef.current?.setFollowVehicle(next ? selectedVehicleId : null);
  }, [followVehicle, selectedVehicleId]);

  const nextVehicle = useCallback(() => {
    const city = cityRef.current;
    if (!city) return;
    const nextId = city.getNextVehicleId(selectedVehicleId);
    if (nextId) {
      openVehicle(nextId, true);
    }
  }, [openVehicle, selectedVehicleId]);

  const handleToggleNight = useCallback(
    (night: boolean) => {
      if (night === isNight) return;
      GtaAudio.playTabSwitch();
      setIsNight(night);
      cityRef.current?.setNight(night);
      showToast(night ? "Night mode · city lamps illuminated" : "Daylight · paper & sun");
    },
    [isNight, showToast],
  );

  const handleResetCamera = useCallback(() => {
    GtaAudio.playBack();
    setSelectedLandmark(null);
    setTourActive(false);
    closeVehicle();
    setAboutOpen(false);
    setExploreOpen(false);
    setDropOpen(false);
    cityRef.current?.resetCamera();
    showToast("Camera reset to city overview");
  }, [closeVehicle, showToast]);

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
      city.setNight(isNight);
      cityRef.current = city;
      window.setTimeout(() => {
        if (!disposed) setCityReady(true);
      }, 280);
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

  // Keep 3D theme synced if toggled
  useEffect(() => {
    cityRef.current?.setNight(isNight);
  }, [isNight]);

  // Highlight matching district rings when hovering a legend category
  useEffect(() => {
    if (!cityRef.current) return;
    if (!hoverCategory) {
      cityRef.current.setHighlightedIds(null);
      return;
    }
    const ids = CITY_DISTRICTS.filter((d) => d.catKey === hoverCategory).map((d) => d.id);
    cityRef.current.setHighlightedIds(ids);
  }, [hoverCategory]);

  // 60fps floating pin projection & WASD keyboard navigation loop
  useEffect(() => {
    if (activeGame !== "menu") return;
    let raf = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const city = cityRef.current;
      if (city) {
        const keys = keysRef.current;
        const fwd = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0);
        const yaw = (keys.a || keys.arrowleft ? 1 : 0) - (keys.d || keys.arrowright ? 1 : 0);
        if (fwd !== 0 || yaw !== 0) {
          if (followVehicle) setFollowVehicle(false);
          city.panKeyboard(fwd, yaw, dt);
        }

        if (!selectedLandmark && !aboutOpen) {
          const positions = city.getLandmarkScreenPositions();
          for (let i = 0; i < positions.length; i++) {
            const p = positions[i];
            const el = pinRefs.current[i];
            if (!el) continue;
            if (!p.visible) {
              el.style.opacity = "0";
              el.style.pointerEvents = "none";
            } else {
              el.style.opacity = "";
              el.style.pointerEvents = "";
              el.style.transform = `translate3d(${p.x - 11}px, ${p.y - 30}px, 0)`;
            }
          }
        }
      }

      raf = window.requestAnimationFrame(frame);
    };

    raf = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(raf);
  }, [activeGame, selectedLandmark, aboutOpen, followVehicle]);

  // Poll vehicle telemetry while vehicle card is open
  useEffect(() => {
    if (!selectedVehicleId || activeGame !== "menu") return;
    const id = window.setInterval(() => {
      const t = cityRef.current?.getVehicleTelemetry(selectedVehicleId) ?? null;
      if (t) setVehicleTelemetry(t);
    }, 180);
    return () => window.clearInterval(id);
  }, [selectedVehicleId, activeGame]);

  // Redraw interactive ink sketch canvas cleanly on resize or stroke updates
  const redrawSketch = useCallback(() => {
    const c = sketchCanvasRef.current;
    if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const drawStroke = (s: { color: string; width: number; points: Array<{ x: number; y: number }> }) => {
      if (s.points.length === 0) return;
      ctx.strokeStyle = s.color === "#292929" && isNight ? "#EDE8DC" : s.color;
      ctx.lineWidth = s.width;
      ctx.beginPath();
      if (s.points.length === 1) {
        ctx.arc(s.points[0].x, s.points[0].y, s.width * 0.5, 0, Math.PI * 2);
        ctx.fillStyle = ctx.strokeStyle;
        ctx.fill();
        return;
      }
      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length - 1; i++) {
        const mx = (s.points[i].x + s.points[i + 1].x) * 0.5;
        const my = (s.points[i].y + s.points[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(s.points[i].x, s.points[i].y, mx, my);
      }
      const last = s.points[s.points.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    };

    for (const s of sketchStrokesRef.current) drawStroke(s);
    if (activeStrokeRef.current) drawStroke(activeStrokeRef.current);
  }, [isNight]);

  useEffect(() => {
    if (activeGame !== "menu") return;
    redrawSketch();
    window.addEventListener("resize", redrawSketch);
    return () => window.removeEventListener("resize", redrawSketch);
  }, [activeGame, redrawSketch]);

  const handleSketchUndo = useCallback(() => {
    if (!sketchStrokesRef.current.length) return;
    sketchStrokesRef.current.pop();
    setSketchCount(sketchStrokesRef.current.length);
    redrawSketch();
  }, [redrawSketch]);

  const handleSketchClear = useCallback(() => {
    sketchStrokesRef.current = [];
    activeStrokeRef.current = null;
    setSketchCount(0);
    redrawSketch();
  }, [redrawSketch]);

  const handleSketchSave = useCallback(() => {
    const sceneCanvas = canvasRef.current;
    const inkCanvas = sketchCanvasRef.current;
    if (!sceneCanvas || !inkCanvas) return;
    const out = document.createElement("canvas");
    out.width = sceneCanvas.width;
    out.height = sceneCanvas.height;
    const ctx = out.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = isNight ? "#172036" : "#F4F0E8";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(sceneCanvas, 0, 0, out.width, out.height);
    ctx.drawImage(inkCanvas, 0, 0, out.width, out.height);
    const link = document.createElement("a");
    link.download = "mini-battle-city-sketch.png";
    link.href = out.toDataURL("image/png");
    link.click();
    showToast("Saved city sketch PNG");
  }, [isNight, showToast]);

  // Global keyboard shortcuts matching noviraj.com
  useEffect(() => {
    if (activeGame !== "menu") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest("input,textarea")) return;
      const k = e.key.toLowerCase();
      keysRef.current[k] = true;
      if (["arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
        e.preventDefault();
      }
      if (k === "escape") {
        if (sketchMode) setSketchMode(false);
        else if (aboutOpen) setAboutOpen(false);
        else if (dropOpen) setDropOpen(false);
        else if (exploreOpen) setExploreOpen(false);
        else if (selectedVehicleId) closeVehicle();
        else if (selectedLandmark) deselectDistrict();
      }
      if (k === "n") {
        handleToggleNight(!isNight);
      }
      if (k === "f" && selectedVehicleId) {
        toggleFollowVehicle();
      }
      if (k === "+" || k === "=") {
        cityRef.current?.zoomByFactor(0.8);
      }
      if (k === "-" || k === "_") {
        cityRef.current?.zoomByFactor(1.25);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = false;
    };
    const onBlur = () => {
      keysRef.current = {};
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [
    activeGame,
    aboutOpen,
    dropOpen,
    exploreOpen,
    selectedVehicleId,
    selectedLandmark,
    sketchMode,
    isNight,
    closeVehicle,
    deselectDistrict,
    handleToggleNight,
    toggleFollowVehicle,
  ]);

  // Close menus when clicking outside
  useEffect(() => {
    if (activeGame !== "menu") return;
    const onDocDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (exploreOpen && exploreRef.current && !exploreRef.current.contains(target)) {
        setExploreOpen(false);
      }
      if (dropOpen && dropRef.current && !dropRef.current.contains(target)) {
        const isTrigger = (target as HTMLElement).closest?.("[data-drop-trigger]");
        if (!isTrigger) setDropOpen(false);
      }
    };
    document.addEventListener("pointerdown", onDocDown);
    return () => document.removeEventListener("pointerdown", onDocDown);
  }, [activeGame, exploreOpen, dropOpen]);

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
    if (tourActive) {
      setTourActive(false);
      cityRef.current?.setTourAutoRotate(false);
    }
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
      setTip((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      city.orbitBy(dx, dy);
      return;
    }

    const picked: CityPickResult = city.pickAt(e.clientX, e.clientY);
    if (picked?.type === "vehicle") {
      if (hoveredLandmark !== null) {
        setHoveredLandmark(null);
        city.setHoveredLandmark(null);
      }
      const tel = city.getVehicleTelemetry(picked.id);
      setTip({
        visible: true,
        x: e.clientX,
        y: e.clientY,
        color: "#D98B70",
        label: tel ? `${tel.name} · ${tel.plate}` : "Vehicle",
        sub: "telemetry",
      });
    } else if (picked?.type === "landmark") {
      if (picked.id !== hoveredLandmark) {
        GtaAudio.playHover();
        setHoveredLandmark(picked.id);
        city.setHoveredLandmark(picked.id);
      }
      const d = DISTRICT_BY_ID[picked.id];
      setTip({
        visible: true,
        x: e.clientX,
        y: e.clientY,
        color: d.catColor,
        label: d.name,
        sub: "inspect",
      });
    } else {
      if (hoveredLandmark !== null) {
        setHoveredLandmark(null);
        city.setHoveredLandmark(null);
      }
      if (tip.visible) {
        setTip((prev) => ({ ...prev, visible: false }));
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasClick = dragRef.current.active && dragRef.current.moved < 8;
    dragRef.current.active = false;
    if (!wasClick || !cityRef.current) return;

    const picked = cityRef.current.pickAt(e.clientX, e.clientY);
    if (picked?.type === "vehicle") {
      openVehicle(picked.id, false);
      return;
    }
    if (picked?.type === "landmark") {
      const now = performance.now();
      if (lastClickRef.current.id === picked.id && now - lastClickRef.current.time < 420) {
        launchGame(picked.id);
      } else {
        lastClickRef.current = { id: picked.id, time: now };
        selectDistrict(picked.id);
      }
      return;
    }
    if (selectedVehicleId) closeVehicle();
    if (selectedLandmark) deselectDistrict();
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    cityRef.current?.zoomBy(e.deltaY);
  };

  const selectedMeta = selectedLandmark ? DISTRICT_BY_ID[selectedLandmark] : null;
  const selectedBest = selectedMeta ? progress.bestScores[selectedMeta.id] : undefined;

  const rootClass = [
    "city-hub-root",
    cityReady ? "ready" : "",
    isNight ? "night" : "",
    selectedVehicleId ? "vsel" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={rootClass}>
      <canvas
        ref={canvasRef}
        className="city-hub-canvas"
        aria-label="Interactive 3D miniature city of Mini Battle"
        style={{ cursor: hoveredLandmark || tip.visible ? "pointer" : "grab" }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          dragRef.current.active = false;
          setHoveredLandmark(null);
          cityRef.current?.setHoveredLandmark(null);
          setTip((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        }}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
        onWheel={handleWheel}
      />

      {/* Interactive Fountain-Pen Sketch Overlay */}
      <canvas
        ref={sketchCanvasRef}
        className={`city-sketch-canvas${sketchMode ? " active" : ""}`}
        aria-label="Sketch annotations overlay"
        onPointerDown={(e) => {
          if (!sketchMode) return;
          sketchDrawingRef.current = true;
          activeStrokeRef.current = {
            color: sketchColor,
            width: sketchWidth,
            points: [{ x: e.clientX, y: e.clientY }],
          };
          redrawSketch();
        }}
        onPointerMove={(e) => {
          if (!sketchMode || !sketchDrawingRef.current || !activeStrokeRef.current) return;
          activeStrokeRef.current.points.push({ x: e.clientX, y: e.clientY });
          redrawSketch();
        }}
        onPointerUp={() => {
          if (!sketchDrawingRef.current) return;
          sketchDrawingRef.current = false;
          if (activeStrokeRef.current && activeStrokeRef.current.points.length > 0) {
            sketchStrokesRef.current.push(activeStrokeRef.current);
            setSketchCount(sketchStrokesRef.current.length);
          }
          activeStrokeRef.current = null;
          redrawSketch();
        }}
        onPointerCancel={() => {
          sketchDrawingRef.current = false;
          activeStrokeRef.current = null;
        }}
      />

      {sketchMode && (
        <div className="city-sketch-bar" role="toolbar" aria-label="Sketch tools">
          {[
            { color: "#292929", title: "Ink" },
            { color: "#D98B70", title: "Terracotta" },
            { color: "#8EAD83", title: "Sage" },
            { color: "#E7C96D", title: "Sun" },
          ].map((sw) => (
            <button
              key={sw.color}
              className={`city-swatch${sketchColor === sw.color ? " on" : ""}`}
              style={{ background: sw.color === "#292929" && isNight ? "#EDE8DC" : sw.color }}
              title={sw.title}
              aria-label={sw.title}
              onClick={() => setSketchColor(sw.color)}
            />
          ))}
          <span className="city-sketch-sep" />
          <button
            className={`city-sketch-btn${sketchWidth === 2.5 ? " on" : ""}`}
            onClick={() => setSketchWidth(2.5)}
          >
            Fine
          </button>
          <button
            className={`city-sketch-btn${sketchWidth === 6 ? " on" : ""}`}
            onClick={() => setSketchWidth(6)}
          >
            Brush
          </button>
          <span className="city-sketch-sep" />
          <button className="city-sketch-btn" onClick={handleSketchUndo} disabled={sketchCount === 0}>
            Undo
          </button>
          <button className="city-sketch-btn" onClick={handleSketchClear} disabled={sketchCount === 0}>
            Clear
          </button>
          <button className="city-sketch-btn" onClick={handleSketchSave}>
            Save
          </button>
          <button
            className="city-sketch-btn on"
            onClick={() => setSketchMode(false)}
          >
            Done
          </button>
        </div>
      )}

      {/* Editorial Intro Loader */}
      <div className={`city-loader${cityReady ? " gone" : ""}`}>
        <div className="city-loader-box">
          <h2>
            Mini <em>Battle</em>
          </h2>
          <svg viewBox="0 0 240 40" aria-hidden="true">
            <path d="M2 36 H30 V22 H44 V30 H58 V12 L64 6 L70 12 V30 H86 V18 H100 V36 H120 V26 L132 16 L144 26 V36 H160 V8 H170 V36 H188 V20 H204 V28 H220 V36 H238" />
          </svg>
          <div className="city-mono">Drawing 3D City…</div>
        </div>
      </div>

      {/* Top Editorial Header */}
      <header className="city-hdr city-ui">
        <div className="city-h-left">
          {(selectedLandmark || aboutOpen) && (
            <button
              className="city-h-back"
              onClick={() => {
                if (aboutOpen) setAboutOpen(false);
                else deselectDistrict();
              }}
            >
              ← BACK TO CITY
            </button>
          )}
          <button
            className="city-h-brand"
            aria-label="Mini Battle — back to the city"
            onClick={() => {
              setAboutOpen(false);
              if (selectedLandmark) deselectDistrict();
              else handleResetCamera();
            }}
          >
            <span className="serif">
              MINI <em>Battle</em>
            </span>
            <span className="city-mono">/ 3D City</span>
          </button>
        </div>

        <div className="city-h-right">
          <nav className="city-h-links" aria-label="Main">
            <button
              className={`city-h-link${!aboutOpen && !dropOpen ? " on" : ""}`}
              onClick={() => {
                setAboutOpen(false);
                setDropOpen(false);
                if (selectedLandmark) deselectDistrict();
              }}
            >
              Explore City
            </button>
            <button
              className={`city-h-link${dropOpen ? " on" : ""}`}
              data-drop-trigger="true"
              aria-expanded={dropOpen}
              aria-haspopup="true"
              onClick={() => {
                setAboutOpen(false);
                setDropOpen((v) => !v);
              }}
            >
              Districts ▾
            </button>
            <button
              className={`city-h-link${aboutOpen ? " on" : ""}`}
              onClick={() => {
                setDropOpen(false);
                setExploreOpen(false);
                setAboutOpen((v) => !v);
              }}
            >
              About
            </button>
          </nav>

          <button
            className="city-icon-btn city-h-mobile"
            data-drop-trigger="true"
            aria-label="Districts"
            onClick={() => {
              setAboutOpen(false);
              setDropOpen((v) => !v);
            }}
          >
            <svg viewBox="0 0 24 24">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>

          <div className="city-seg" role="group" aria-label="Lighting">
            <span
              className="knob"
              style={{ width: knobStyle.width, transform: `translateX(${knobStyle.x}px)` }}
            />
            <button
              ref={btnDayRef}
              aria-pressed={!isNight}
              title="Daylight (N)"
              onClick={() => handleToggleNight(false)}
            >
              ☀ <span className="lbl">DAY</span>
            </button>
            <button
              ref={btnNightRef}
              aria-pressed={isNight}
              title="Night (N)"
              onClick={() => handleToggleNight(true)}
            >
              🌙 <span className="lbl">NIGHT</span>
            </button>
          </div>

          <button
            className={`city-icon-btn${sketchMode ? " on" : ""}`}
            title="Sketch on city"
            aria-label="Sketch on city"
            aria-pressed={sketchMode}
            onClick={() => {
              GtaAudio.playTabSwitch();
              const next = !sketchMode;
              setSketchMode(next);
              showToast(next ? "Sketch mode · draw on the paper map" : "Orbit mode restored");
            }}
          >
            <svg viewBox="0 0 24 24">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
          </button>

          <button
            className="city-icon-btn"
            title="Reset camera"
            aria-label="Reset camera"
            onClick={handleResetCamera}
          >
            <svg viewBox="0 0 24 24">
              <path d="M3 12a9 9 0 1 0 3-6.7" />
              <path d="M3 4v5h5" />
              <circle cx="12" cy="12" r="1.6" />
            </svg>
          </button>
        </div>

        {/* Districts Dropdown */}
        <div ref={dropRef} className={`city-drop${dropOpen ? " open" : ""}`} role="menu">
          {CITY_DISTRICTS.map((d) => (
            <button key={d.id} className="city-dl" onClick={() => selectDistrict(d.id)}>
              <span className="city-mono">{String(d.index + 1).padStart(2, "0")}</span>
              <b>{d.name}</b>
              <small>{d.catLabel}</small>
              <i style={{ background: d.catColor }} />
            </button>
          ))}
        </div>
      </header>

      {/* Editorial Subtitle & Live Clock */}
      {!selectedLandmark && !aboutOpen && (
        <div className="city-ui city-home-sub">
          <p>An interactive arcade city, moving in real time.</p>
          <div className="clock city-mono">{clockText}</div>
        </div>
      )}

      {/* Floating 3D-Projected Numbered District Pins */}
      <div className={`city-pins${selectedLandmark || aboutOpen ? " hide" : ""}`}>
        {CITY_DISTRICTS.map((d, idx) => {
          const isHot = hoveredLandmark === d.id;
          const isDim = hoverCategory !== null && d.catKey !== hoverCategory;
          return (
            <button
              key={d.id}
              ref={(el) => {
                pinRefs.current[idx] = el;
              }}
              className={`city-pin${isHot ? " hot" : ""}${isDim ? " dim" : ""}`}
              onClick={() => selectDistrict(d.id)}
              onMouseEnter={() => {
                setHoveredLandmark(d.id);
                cityRef.current?.setHoveredLandmark(d.id);
              }}
              onMouseLeave={() => {
                setHoveredLandmark(null);
                cityRef.current?.setHoveredLandmark(null);
              }}
            >
              <b>{d.index + 1}</b>
              <span>{d.name}</span>
            </button>
          );
        })}
      </div>

      {/* Bottom-Left City Legend */}
      {!selectedLandmark && !aboutOpen && (
        <nav className="city-ui city-legend" aria-label="City legend">
          <div className="city-mono">City Legend</div>
          {DISTRICT_CATEGORIES.map((cat) => (
            <button
              key={cat.key}
              className={hoverCategory === cat.key ? "on" : ""}
              onMouseEnter={() => setHoverCategory(cat.key)}
              onMouseLeave={() => setHoverCategory(null)}
              onClick={() => {
                const match = CITY_DISTRICTS.find((d) => d.catKey === cat.key);
                if (match) selectDistrict(match.id);
              }}
            >
              <i style={{ background: cat.color }} />
              {cat.label}
              <span>{String(categoryCounts[cat.key]).padStart(2, "0")}</span>
            </button>
          ))}
        </nav>
      )}

      {/* Bottom-Center Explore Drawer & Pill CTA */}
      {!aboutOpen && (
        <div ref={exploreRef} className={`city-ui city-explore${exploreOpen ? " open" : ""}`}>
          <div className="city-menu" role="dialog" aria-label="Districts">
            <div className="city-menu-head">
              <h3>Explore the city</h3>
              <span className="city-mono">12 playable districts</span>
            </div>
            <div className="city-menu-grid">
              {CITY_DISTRICTS.map((d) => {
                const best = progress.bestScores[d.id];
                return (
                  <button
                    key={d.id}
                    className={`city-lm-item${selectedLandmark === d.id ? " active" : ""}`}
                    onClick={() => selectDistrict(d.id)}
                  >
                    <span className="n">
                      <span>{String(d.index + 1).padStart(2, "0")}</span>
                      {best ? <span>★ {best}</span> : d.multiplayer ? <span>P2P</span> : null}
                    </span>
                    <b>{d.name}</b>
                    <small>
                      <i style={{ background: d.catColor }} />
                      {d.catLabel}
                    </small>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            className="city-cta"
            aria-expanded={exploreOpen}
            onClick={() => {
              GtaAudio.playTabSwitch();
              setExploreOpen((v) => !v);
            }}
          >
            <span className="dot" />
            EXPLORE THE CITY <span className="chev">⌃</span>
          </button>
          <div className="city-hint city-mono">
            Drag · orbit &nbsp;/&nbsp; Scroll · zoom &nbsp;/&nbsp; WASD · move &nbsp;/&nbsp; Click · districts &amp; vehicles &nbsp;/&nbsp; N · day/night
          </div>
        </div>
      )}

      {/* Bottom-Right Zoom Pill */}
      {!aboutOpen && (
        <div className="city-ui city-zoom">
          <button aria-label="Zoom in" onClick={() => cityRef.current?.zoomByFactor(0.78)}>
            +
          </button>
          <hr />
          <button aria-label="Zoom out" onClick={() => cityRef.current?.zoomByFactor(1.28)}>
            −
          </button>
        </div>
      )}

      {/* Right-Side Editorial Landmark Panel */}
      <aside className={`city-panel${selectedMeta ? " show" : ""}${tourActive ? " mini" : ""}`} aria-live="polite">
        {selectedMeta && (
          <>
            <div className="city-p-top">
              <span className="city-mono">
                {String(selectedMeta.index + 1).padStart(2, "0")} / 12
              </span>
              <button className="city-p-close" aria-label="Close" onClick={deselectDistrict}>
                ×
              </button>
            </div>
            <div className="city-p-cat city-mono">
              <i style={{ background: selectedMeta.catColor }} />
              <span>{selectedMeta.catLabel}</span>
            </div>
            <h2 className="city-p-title">{selectedMeta.name}</h2>
            <svg className="city-sketch-svg-rule" viewBox="0 0 300 8" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 4 Q 75 1, 150 4 T 300 4" />
            </svg>
            <div className="expand">
              <div className="city-p-sub">{selectedMeta.sub}</div>
              <p className="city-p-desc">{selectedMeta.desc}</p>
              <div className="city-p-feats">
                {selectedMeta.feats.map((f) => (
                  <span key={f}>{f}</span>
                ))}
              </div>
              <div className="city-p-meta city-mono">
                <span>{selectedBest ? `BEST · ${selectedBest}` : selectedMeta.zone}</span>
                <span>{selectedMeta.coord}</span>
              </div>
            </div>
            <div className="city-p-actions">
              <button className="city-p-play" onClick={() => launchGame(selectedMeta.id)}>
                <span>{enteringLandmark ? "LOADING…" : "PLAY GAME"}</span>
                <span className="arr">→</span>
              </button>
              <button className={`city-p-tour${tourActive ? " on" : ""}`} onClick={toggleTour}>
                {tourActive ? "Stop Tour" : "Tour Area"}
              </button>
            </div>
            <div className="city-p-nav">
              <button
                onClick={() => {
                  const prev = CITY_DISTRICTS[(selectedMeta.index + 11) % 12];
                  selectDistrict(prev.id);
                }}
              >
                ← PREV
              </button>
              <button
                onClick={() => {
                  const next = CITY_DISTRICTS[(selectedMeta.index + 1) % 12];
                  selectDistrict(next.id);
                }}
              >
                NEXT →
              </button>
            </div>
          </>
        )}
      </aside>

      {/* Left-Side Live Vehicle Telemetry Card */}
      <aside className={`city-vcard${vehicleTelemetry ? " show" : ""}`} aria-live="polite">
        {vehicleTelemetry && (
          <>
            <div className="city-v-top">
              <span className="city-mono">
                <i />
                <span>{vehicleTelemetry.kind}</span>
              </span>
              <button className="city-p-close" aria-label="Close" onClick={closeVehicle}>
                ×
              </button>
            </div>
            <h3 className="city-v-name">{vehicleTelemetry.name}</h3>
            <div className="city-v-sub">{vehicleTelemetry.sub}</div>
            <div className={`city-plate ${vehicleTelemetry.plateType}`}>
              <b>MB</b>
              <span>{vehicleTelemetry.plate}</span>
            </div>
            <div className="city-v-status">
              <i className={vehicleTelemetry.statusCls} />
              <span>{vehicleTelemetry.status}</span>
            </div>
            <div className="city-v-speed">
              <strong>{vehicleTelemetry.speedKmh}</strong>
              <span className="city-mono">km/h</span>
            </div>
            <div className="city-v-bar">
              <i
                style={{
                  width: `${Math.min(100, (vehicleTelemetry.speedKmh / vehicleTelemetry.maxKmh) * 100)}%`,
                }}
              />
            </div>
            <dl className="city-v-grid">
              <div className="wide">
                <dt>Currently on</dt>
                <dd>{vehicleTelemetry.road}</dd>
              </div>
              <div className="wide">
                <dt>Route</dt>
                <dd>{vehicleTelemetry.route}</dd>
              </div>
              <div>
                <dt>Fuel</dt>
                <dd>{vehicleTelemetry.fuel}</dd>
              </div>
              <div>
                <dt>Occupancy</dt>
                <dd>{`${vehicleTelemetry.occ} / ${vehicleTelemetry.cap}`}</dd>
              </div>
              <div>
                <dt>Travelled</dt>
                <dd>
                  {vehicleTelemetry.distanceMeters < 1000
                    ? `${vehicleTelemetry.distanceMeters} m`
                    : `${(vehicleTelemetry.distanceMeters / 1000).toFixed(1)} km`}
                </dd>
              </div>
              <div>
                <dt>Top speed</dt>
                <dd>{vehicleTelemetry.maxKmh} km/h</dd>
              </div>
            </dl>
            <div className="city-v-actions">
              <button className={followVehicle ? "on" : ""} onClick={toggleFollowVehicle}>
                {followVehicle ? "FOLLOWING ◉" : "FOLLOW ◎"}
              </button>
              <button onClick={nextVehicle}>NEXT →</button>
            </div>
          </>
        )}
      </aside>

      {/* Editorial About Overlay */}
      <section className={`city-about${aboutOpen ? " show" : ""}`} aria-label="About">
        <div className="city-about-wrap">
          <div className="city-mono" style={{ color: "var(--faint)" }}>
            About this project
          </div>
          <h2>
            MINI <em>Battle</em>
            <br />
            3D City
          </h2>
          <p className="lead">
            An illustrated, living miniature arcade city — twelve playable districts, real-time traffic,
            day and night lighting, and peer-to-peer multiplayer.
          </p>

          <h3>How to explore</h3>
          <ul>
            <li>
              Drag to orbit the city, scroll (or use <code>+</code> / <code>−</code>) to zoom, and press{" "}
              <code>W</code> <code>A</code> <code>S</code> <code>D</code> or arrow keys to pan and rotate.
            </li>
            <li>
              Click any numbered pin or 3D district to inspect it, tour around its skyline, or launch
              directly into the game. Double-click a district to jump straight in.
            </li>
            <li>
              Click any moving car or Grand Prix racer on the avenues to inspect live speed, route, and
              press <code>F</code> to follow it across the city.
            </li>
            <li>
              Toggle <code>DAY</code> / <code>NIGHT</code> in the top-right (or press <code>N</code>) to
              switch between warm editorial paper daylight and illuminated midnight.
            </li>
          </ul>

          <h3>The 12 districts</h3>
          <div className="city-about-districts">
            {CITY_DISTRICTS.map((d) => (
              <button
                key={d.id}
                className="city-about-dist-btn"
                onClick={() => selectDistrict(d.id)}
              >
                <i style={{ background: d.catColor }} />
                <b>{d.name}</b>
                <span>{d.zone}</span>
              </button>
            ))}
          </div>

          <h3>Built with</h3>
          <p>
            PixiJS 8 and <code>@pixi/3d</code> for the 3D city hub and classroom worlds, React 19 +
            TypeScript for the interface, Kenney Racing assets, and PeerJS WebRTC mesh networking for
            multiplayer arenas.
          </p>

          <p style={{ marginTop: 32 }}>
            <button className="city-btn-ink" onClick={() => setAboutOpen(false)}>
              ← Back to the city
            </button>
          </p>
        </div>
      </section>

      {/* Cursor Tooltip */}
      <div
        className={`city-tip${tip.visible ? " show" : ""}`}
        style={{ left: tip.x, top: tip.y }}
      >
        <i style={{ background: tip.color }} />
        <span>{tip.label}</span>
        <small>{tip.sub}</small>
      </div>

      {/* Toast */}
      <div className={`city-toast${toastText ? " show" : ""}`}>
        <span className="city-mono">City</span>
        <span>{toastText}</span>
      </div>
    </div>
  );
}
