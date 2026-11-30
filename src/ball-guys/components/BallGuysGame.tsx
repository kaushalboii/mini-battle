import { useEffect, useRef, useState } from "react";
import { BallPhysicsWorld } from "../engine/BallPhysics";
import { BALL_TIERS } from "../engine/BallTypes";
import { BallAudio } from "../engine/BallAudio";
import { GtaAudio } from "../../racing/utils/gtaAudio";
import "../styles/ball-guys.css";

interface BallGuysGameProps {
  onBackToMenu: () => void;
}

export default function BallGuysGame({ onBackToMenu }: BallGuysGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<BallPhysicsWorld>(new BallPhysicsWorld());

  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => {
    try {
      return parseInt(localStorage.getItem("ballguys_best") || "0", 10);
    } catch {
      return 0;
    }
  });

  const [combo, setCombo] = useState(0);
  const [activeTier, setActiveTier] = useState(1);
  const [nextTier, setNextTier] = useState(2);
  const [clawX, setClawX] = useState(200);
  const [isClawOpen, setIsClawOpen] = useState(false);
  const [canDrop, setCanDrop] = useState(true);
  const [showAbilityModal, setShowAbilityModal] = useState(false);
  const [isGameOver, setIsGameOver] = useState(false);

  // Ability stocks & states
  const [quakeCharges, setQuakeCharges] = useState(3);
  const [heavyCharges, setHeavyCharges] = useState(2);
  const [twinCharges, setTwinCharges] = useState(2);
  const [laserActive, setLaserActive] = useState(true);
  const [isHeavyNext, setIsHeavyNext] = useState(false);
  const [unlockedTiers, setUnlockedTiers] = useState<number[]>([1, 2]);

  // Pointer position for eye-tracking
  const mousePosRef = useRef({ x: 200, y: 150 });

  useEffect(() => {
    const world = worldRef.current;
    world.reset();

    world.onMerge = (newTier, _x, _y, comboCount) => {
      const cfg = BALL_TIERS[newTier - 1] || BALL_TIERS[BALL_TIERS.length - 1];
      const pts = cfg.score * comboCount;

      setScore((prev) => {
        const next = prev + pts;
        if (next > bestScore) {
          setBestScore(next);
          try {
            localStorage.setItem("ballguys_best", String(next));
          } catch {}
        }
        return next;
      });

      if (comboCount > 1) {
        setCombo(comboCount);
      }

      setUnlockedTiers((prev) => (prev.includes(newTier) ? prev : [...prev, newTier]));
    };

    world.onGameOver = () => {
      setIsGameOver(true);
    };

    return () => {
      world.reset();
    };
  }, []);

  // Main 60 FPS animation & render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let lastTime = performance.now();

    const handleResize = () => {
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.scale(dpr, dpr);

      const cX = window.innerWidth * 0.5;
      const topY = Math.max(90, window.innerHeight * 0.17);
      // Compact, challenging basket bounds matching reference game
      const topW = 295;
      const botW = 235;
      const h = 445;

      worldRef.current.resize(cX, topY, topW, botW, h);
    };

    handleResize();
    window.addEventListener("resize", handleResize);

    const render = (now: number) => {
      const dt = Math.min(0.035, (now - lastTime) / 1000);
      lastTime = now;

      const world = worldRef.current;
      const { centerX, topY, topWidth, bottomWidth, height, dangerLineY } = world.bounds;
      const bottomY = topY + height;

      // Physics update
      if (!isGameOver) {
        world.update(dt, mousePosRef.current.x, mousePosRef.current.y);
      }

      // Clear frame
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      // 1. Draw Striped Hazard Basket Container
      const leftTopX = centerX - topWidth * 0.5;
      const rightTopX = centerX + topWidth * 0.5;
      const leftBottomX = centerX - bottomWidth * 0.5;
      const rightBottomX = centerX + bottomWidth * 0.5;

      // Inner Container Dark Fill
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(leftTopX, topY);
      ctx.lineTo(leftBottomX, bottomY);
      ctx.lineTo(rightBottomX, bottomY);
      ctx.lineTo(rightTopX, topY);
      ctx.closePath();
      ctx.fillStyle = "rgba(10, 14, 22, 0.82)";
      ctx.fill();

      // Outer Hazard Diagonal Stripes on Container Rim
      ctx.lineWidth = 14;
      ctx.strokeStyle = "#ffffff";
      ctx.setLineDash([12, 10]);
      ctx.lineJoin = "round";
      ctx.stroke();

      ctx.lineWidth = 7;
      ctx.strokeStyle = "#000000";
      ctx.setLineDash([]);
      ctx.stroke();
      ctx.restore();

      // Danger Overflow Line with Warning Glow
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(leftTopX - 12, dangerLineY);
      ctx.lineTo(rightTopX + 12, dangerLineY);
      const dangerPct = world.dangerTimer / 3.0;
      ctx.strokeStyle = dangerPct > 0 ? `rgba(239, 68, 68, ${0.4 + dangerPct * 0.6})` : "rgba(239, 68, 68, 0.4)";
      ctx.lineWidth = dangerPct > 0 ? 3 : 1.5;
      ctx.setLineDash([8, 6]);
      ctx.stroke();

      if (dangerPct > 0) {
        ctx.fillStyle = "#ef4444";
        ctx.font = "bold 11px monospace";
        ctx.fillText(`⚠️ OVERFLOW DANGER: ${(3.0 - world.dangerTimer).toFixed(1)}s`, centerX - 78, dangerLineY - 8);
      }
      ctx.restore();

      // 2. Trajectory Laser Scope Guide Line
      if (laserActive && canDrop && !isGameOver) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(clawX, topY - 10);
        ctx.lineTo(clawX, bottomY);
        ctx.strokeStyle = "rgba(0, 229, 255, 0.45)";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 6]);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Draw Living Balls with Authentic JIGGLE Soft-Body Dynamics
      for (const b of world.balls) {
        if (b.isMerging) continue;
        const cfg = BALL_TIERS[b.tier - 1] || BALL_TIERS[BALL_TIERS.length - 1];

        ctx.save();
        ctx.translate(b.x, b.y);

        // --- AUTHENTIC JIGGLE DEFORMATION IN IMPACT NORMAL FRAME ---
        ctx.rotate(b.jiggleAngle);
        const jiggleSquash = 1 - b.jiggleAmp * Math.cos(b.jigglePhase);
        const jiggleStretch = 1 + b.jiggleAmp * Math.cos(b.jigglePhase);
        ctx.scale(jiggleSquash * b.spawnScale, jiggleStretch * b.spawnScale);
        ctx.rotate(-b.jiggleAngle + b.rotation);

        const r = b.radius;

        // Ball Body & Specular Gradient
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);

        if (b.isHeavy) {
          const ironGrad = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
          ironGrad.addColorStop(0, "#94a3b8");
          ironGrad.addColorStop(0.6, "#334155");
          ironGrad.addColorStop(1, "#0f172a");
          ctx.fillStyle = ironGrad;
        } else {
          const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.15, 0, 0, r);
          grad.addColorStop(0, cfg.highlightColor);
          grad.addColorStop(0.7, cfg.color);
          grad.addColorStop(1, cfg.borderColor);
          ctx.fillStyle = grad;
        }

        ctx.fill();
        ctx.lineWidth = Math.max(3, r * 0.08);
        ctx.strokeStyle = "#000000";
        ctx.stroke();

        // Living Expressive Cartoon Eyes
        if (!b.isHeavy) {
          const eyeOffX = r * 0.32;
          const eyeY = -r * 0.12;
          const eyeR = Math.max(4.5, r * 0.22);
          const pupilR = eyeR * 0.52;

          // Eye Lag for Jiggle Inertia
          const lookX = b.eyeLagX * (eyeR - pupilR);
          const lookY = b.eyeLagY * (eyeR - pupilR);

          if (b.isBlinking) {
            // Cute Blink Curve Eyes (^ ^)
            ctx.beginPath();
            ctx.arc(-eyeOffX, eyeY, eyeR * 0.8, 0.2, Math.PI - 0.2);
            ctx.arc(eyeOffX, eyeY, eyeR * 0.8, 0.2, Math.PI - 0.2);
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = "#000000";
            ctx.stroke();
          } else {
            // Left Eye Sclera
            ctx.beginPath();
            ctx.arc(-eyeOffX, eyeY, eyeR, 0, Math.PI * 2);
            ctx.fillStyle = "#ffffff";
            ctx.fill();
            ctx.lineWidth = 1.8;
            ctx.strokeStyle = "#000000";
            ctx.stroke();

            // Left Pupil
            ctx.beginPath();
            ctx.arc(-eyeOffX + lookX, eyeY + lookY, pupilR, 0, Math.PI * 2);
            ctx.fillStyle = "#000000";
            ctx.fill();

            // Left Catchlight Sparkle
            ctx.beginPath();
            ctx.arc(-eyeOffX + lookX - pupilR * 0.35, eyeY + lookY - pupilR * 0.35, pupilR * 0.35, 0, Math.PI * 2);
            ctx.fillStyle = "#ffffff";
            ctx.fill();

            // Right Eye Sclera
            ctx.beginPath();
            ctx.arc(eyeOffX, eyeY, eyeR, 0, Math.PI * 2);
            ctx.fillStyle = "#ffffff";
            ctx.fill();
            ctx.lineWidth = 1.8;
            ctx.strokeStyle = "#000000";
            ctx.stroke();

            // Right Pupil
            ctx.beginPath();
            ctx.arc(eyeOffX + lookX, eyeY + lookY, pupilR, 0, Math.PI * 2);
            ctx.fillStyle = "#000000";
            ctx.fill();

            // Right Catchlight Sparkle
            ctx.beginPath();
            ctx.arc(eyeOffX + lookX - pupilR * 0.35, eyeY + lookY - pupilR * 0.35, pupilR * 0.35, 0, Math.PI * 2);
            ctx.fillStyle = "#ffffff";
            ctx.fill();
          }

          // Cute Mouth Reaction
          ctx.beginPath();
          if (Math.abs(b.vy) > 140 || b.jiggleAmp > 0.3) {
            // Surprised "O" mouth when jiggling or dropping fast
            ctx.arc(0, r * 0.34, r * 0.12, 0, Math.PI * 2);
            ctx.fillStyle = "#000000";
            ctx.fill();
          } else {
            // Happy Smile curve
            ctx.arc(0, r * 0.22, r * 0.18, 0.2, Math.PI - 0.2);
            ctx.lineWidth = 2.4;
            ctx.strokeStyle = "#000000";
            ctx.stroke();
          }

          // High Tier Emblem (🪐, 🐾, 🐉)
          if (cfg.icon) {
            ctx.font = `bold ${Math.round(r * 0.42)}px sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(cfg.icon, 0, r * 0.65);
          }
        } else {
          // Heavy Iron Bomb Icon
          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 20px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("💣", 0, 0);
        }

        ctx.restore();
      }

      // 4. Draw Particles (Star Bursts & Pop Dust)
      for (const p of world.particles) {
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 8;
        ctx.fill();
        ctx.restore();
      }

      // 5. Draw Floating Combo & Score Text
      for (const ft of world.floatingTexts) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, ft.alpha);
        ctx.font = `900 ${Math.round(20 * ft.scale)}px 'Chakra Petch', sans-serif`;
        ctx.fillStyle = ft.color;
        ctx.shadowColor = ft.color;
        ctx.shadowBlur = 10;
        ctx.textAlign = "center";
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      // 6. Draw Chunky, Prominent Mechanical Overhead Claw & Rail
      const clawY = topY - 32;
      ctx.save();

      // Industrial Top Rail
      ctx.beginPath();
      ctx.rect(leftTopX - 10, topY - 48, topWidth + 20, 8);
      ctx.fillStyle = "#334155";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#000000";
      ctx.stroke();

      // Suspension Arm from Top Rail
      ctx.beginPath();
      ctx.moveTo(clawX, topY - 44);
      ctx.lineTo(clawX, clawY - 14);
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 6;
      ctx.stroke();

      // Heavy Hydraulic Cylinder Bracket
      ctx.beginPath();
      ctx.roundRect(clawX - 26, clawY - 20, 52, 20, 4);
      ctx.fillStyle = "#facc15";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#000000";
      ctx.stroke();

      // Bracket Bolt Rivets
      ctx.beginPath();
      ctx.arc(clawX - 16, clawY - 10, 3, 0, Math.PI * 2);
      ctx.arc(clawX + 16, clawY - 10, 3, 0, Math.PI * 2);
      ctx.fillStyle = "#1e293b";
      ctx.fill();

      // Active Ball Held in Claw
      const activeCfg = BALL_TIERS[activeTier - 1] || BALL_TIERS[0];
      const r = isHeavyNext ? 36 : activeCfg.radius;

      if (canDrop && !isGameOver) {
        ctx.beginPath();
        ctx.arc(clawX, clawY + r + 4, r, 0, Math.PI * 2);
        if (isHeavyNext) {
          ctx.fillStyle = "#334155";
        } else {
          ctx.fillStyle = activeCfg.color;
        }
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#000";
        ctx.stroke();

        // Eyes on Held Ball
        const eyeR = Math.max(3.5, r * 0.2);
        ctx.beginPath();
        ctx.arc(clawX - r * 0.32, clawY + r, eyeR, 0, Math.PI * 2);
        ctx.arc(clawX + r * 0.32, clawY + r, eyeR, 0, Math.PI * 2);
        ctx.fillStyle = "#fff";
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(clawX - r * 0.32, clawY + r + 1, eyeR * 0.5, 0, Math.PI * 2);
        ctx.arc(clawX + r * 0.32, clawY + r + 1, eyeR * 0.5, 0, Math.PI * 2);
        ctx.fillStyle = "#000";
        ctx.fill();
      }

      // Prominent Articulated Golden Claw Pincer Arms
      const pincerLen = Math.max(38, r * 1.05 + 14);
      const pincerAngle = isClawOpen ? 0.65 : 0.2;

      // Left Claw Arm
      ctx.save();
      ctx.translate(clawX - 18, clawY);
      ctx.rotate(-pincerAngle);
      ctx.beginPath();
      ctx.roundRect(-5, 0, 10, pincerLen, 4);
      ctx.fillStyle = "#facc15";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#000";
      ctx.stroke();

      // Left Pivot Bolt
      ctx.beginPath();
      ctx.arc(0, 4, 4, 0, Math.PI * 2);
      ctx.fillStyle = "#0f172a";
      ctx.fill();
      ctx.restore();

      // Right Claw Arm
      ctx.save();
      ctx.translate(clawX + 18, clawY);
      ctx.rotate(pincerAngle);
      ctx.beginPath();
      ctx.roundRect(-5, 0, 10, pincerLen, 4);
      ctx.fillStyle = "#facc15";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#000";
      ctx.stroke();

      // Right Pivot Bolt
      ctx.beginPath();
      ctx.arc(0, 4, 4, 0, Math.PI * 2);
      ctx.fillStyle = "#0f172a";
      ctx.fill();
      ctx.restore();

      ctx.restore();

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
    };
  }, [clawX, isClawOpen, canDrop, activeTier, isHeavyNext, laserActive, isGameOver, bestScore]);

  // Snappy Claw Tracking with zero lag
  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const world = worldRef.current;
    const { centerX, topWidth } = world.bounds;
    const activeR = isHeavyNext ? 36 : BALL_TIERS[activeTier - 1].radius;
    const minX = centerX - topWidth * 0.5 + activeR + 8;
    const maxX = centerX + topWidth * 0.5 - activeR - 8;

    const clampedX = Math.max(minX, Math.min(maxX, e.clientX));
    setClawX(clampedX);
    mousePosRef.current = { x: e.clientX, y: e.clientY };
  };

  // Instant Snappy Drop Action
  const handleDrop = () => {
    if (!canDrop || isGameOver) return;
    setCanDrop(false);
    setIsClawOpen(true);
    BallAudio.playDrop();

    const world = worldRef.current;
    const { topY } = world.bounds;

    // Spawn falling ball at claw position
    world.spawnBall(activeTier, clawX, topY - 8, isHeavyNext);

    if (isHeavyNext) {
      setIsHeavyNext(false);
    }

    // Fast snappy reload (200ms instead of 450ms)
    setTimeout(() => {
      setIsClawOpen(false);
      setActiveTier(nextTier);
      setNextTier(BallPhysicsWorld.getWeightedSpawnTier());
      setCanDrop(true);
    }, 200);
  };

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isGameOver) return;
      if (e.code === "Space" || e.code === "ArrowDown" || e.code === "KeyS") {
        e.preventDefault();
        handleDrop();
      } else if (e.code === "ArrowLeft" || e.code === "KeyA") {
        setClawX((prev) => Math.max(worldRef.current.bounds.centerX - worldRef.current.bounds.topWidth * 0.45, prev - 22));
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        setClawX((prev) => Math.min(worldRef.current.bounds.centerX + worldRef.current.bounds.topWidth * 0.45, prev + 22));
      } else if (e.code === "KeyQ" && quakeCharges > 0) {
        setQuakeCharges((c) => c - 1);
        worldRef.current.applyQuake();
      } else if (e.code === "KeyW" && heavyCharges > 0 && !isHeavyNext) {
        setHeavyCharges((c) => c - 1);
        setIsHeavyNext(true);
      } else if (e.code === "KeyE" && twinCharges > 0) {
        setTwinCharges((c) => c - 1);
        worldRef.current.spawnBall(activeTier, clawX - 22, worldRef.current.bounds.topY - 8);
        worldRef.current.spawnBall(activeTier, clawX + 22, worldRef.current.bounds.topY - 8);
      } else if (e.code === "KeyR") {
        setLaserActive((l) => !l);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canDrop, isGameOver, clawX, activeTier, nextTier, isHeavyNext, quakeCharges, heavyCharges, twinCharges]);

  const restartGame = () => {
    worldRef.current.reset();
    setScore(0);
    setCombo(0);
    setActiveTier(1);
    setNextTier(2);
    setQuakeCharges(3);
    setHeavyCharges(2);
    setTwinCharges(2);
    setIsGameOver(false);
    setCanDrop(true);
  };

  const nextTierObj = BALL_TIERS[nextTier - 1] || BALL_TIERS[0];

  return (
    <div className="ball-guys-root">
      <div className="ball-guys-grid-bg" />
      <div className="ball-guys-vignette" />

      {/* GTA-Style Top Header Bar */}
      <header className="bg-header-bar">
        <div className="bg-score-card">
          <span className="bg-score-label">MATCH SCORE</span>
          <span className="bg-score-main">{score}</span>
          <span className="bg-score-sub">BEST: {bestScore} • GOAL: 193,330</span>
          {combo > 1 && <div className="bg-combo-banner">🔥 {combo}x COMBO!</div>}
        </div>

        <div className="bg-right-panel">
          <button
            className="bg-menu-btn"
            onClick={() => {
              GtaAudio.playSelect();
              onBackToMenu();
            }}
          >
            <span>🕹️</span>
            <span>ARCADE MENU</span>
          </button>

          {/* Next Ball Card */}
          <div className="bg-next-card">
            <span className="bg-next-label">NEXT BALL</span>
            <div
              className="bg-next-preview-box"
              style={{
                backgroundColor: nextTierObj.color,
                borderColor: nextTierObj.highlightColor,
              }}
            />
          </div>

          {/* Ability Wheel Button */}
          <button
            className="bg-ability-wheel-btn"
            onClick={() => {
              BallAudio.playWheelTick();
              setShowAbilityModal(true);
            }}
          >
            <span className="wheel-badge">1</span>
            <span className="wheel-text">GET ABILITY (A)</span>
          </button>
        </div>
      </header>

      {/* Main 2D Canvas */}
      <canvas
        ref={canvasRef}
        className="ball-guys-canvas"
        onPointerMove={handlePointerMove}
        onPointerDown={handleDrop}
      />

      {/* Bottom Evolution Bar & Hotbar Abilities */}
      <div className="bg-bottom-container">
        {/* 11-Tier Evolution Scale */}
        <div className="bg-evolution-bar">
          {BALL_TIERS.map((tier) => (
            <div
              key={tier.tier}
              className={`bg-evo-dot ${unlockedTiers.includes(tier.tier) ? "active" : ""}`}
              style={{
                backgroundColor: tier.color,
                color: tier.color,
              }}
              title={tier.name}
            >
              {tier.icon || ""}
            </div>
          ))}
          <span className="bg-evo-arrow">➔</span>
        </div>

        {/* GTA-Style Hotbar Abilities Bar */}
        <div className="bg-hotbar">
          <button
            className="bg-hotbar-btn btn-q"
            disabled={quakeCharges <= 0}
            onClick={() => {
              if (quakeCharges > 0) {
                setQuakeCharges((c) => c - 1);
                worldRef.current.applyQuake();
              }
            }}
            title="Quake: Shake Jar to settle stuck balls (Q)"
          >
            <span className="bg-key-badge">Q</span>
            <span className="bg-icon">🔄</span>
            <span className="bg-count">{quakeCharges}</span>
          </button>

          <button
            className="bg-hotbar-btn btn-w"
            disabled={heavyCharges <= 0 || isHeavyNext}
            onClick={() => {
              if (heavyCharges > 0 && !isHeavyNext) {
                setHeavyCharges((c) => c - 1);
                setIsHeavyNext(true);
              }
            }}
            title="Heavy Iron Ball: Crushes to bottom (W)"
          >
            <span className="bg-key-badge">W</span>
            <span className="bg-icon">💣</span>
            <span className="bg-count">{heavyCharges}</span>
          </button>

          <button
            className="bg-hotbar-btn btn-e"
            disabled={twinCharges <= 0}
            onClick={() => {
              if (twinCharges > 0) {
                setTwinCharges((c) => c - 1);
                worldRef.current.spawnBall(activeTier, clawX - 22, worldRef.current.bounds.topY - 8);
                worldRef.current.spawnBall(activeTier, clawX + 22, worldRef.current.bounds.topY - 8);
              }
            }}
            title="Twin Drop: Drops 2 matched balls (E)"
          >
            <span className="bg-key-badge">E</span>
            <span className="bg-icon">👥</span>
            <span className="bg-count">{twinCharges}</span>
          </button>

          <button
            className="bg-hotbar-btn btn-r"
            onClick={() => setLaserActive((l) => !l)}
            title="Laser Scope: Toggle aim line (R)"
          >
            <span className="bg-key-badge">R</span>
            <span className="bg-icon">🎯</span>
            <span className="bg-count">{laserActive ? "ON" : "OFF"}</span>
          </button>
        </div>
      </div>

      {/* Ability Drafting Modal */}
      {showAbilityModal && (
        <div className="bg-modal-overlay">
          <div className="bg-modal-card">
            <h3 className="bg-modal-title">⭐ ACQUIRE ABILITY</h3>
            <p className="bg-modal-desc">SELECT A TACTICAL UPGRADE FOR THIS MATCH:</p>
            <div className="bg-draft-cards">
              <div
                className="bg-draft-card"
                onClick={() => {
                  setQuakeCharges((c) => c + 3);
                  setShowAbilityModal(false);
                }}
              >
                <div className="bg-draft-name">🌪️ +3 QUAKE SHAKES</div>
                <div className="bg-draft-text">Dislodge stuck balls and settle crowded crevices.</div>
              </div>

              <div
                className="bg-draft-card"
                onClick={() => {
                  setHeavyCharges((c) => c + 2);
                  setShowAbilityModal(false);
                }}
              >
                <div className="bg-draft-name">💣 +2 HEAVY IRON BALLS</div>
                <div className="bg-draft-text">High-density bowling ball that pushes small balls aside.</div>
              </div>

              <div
                className="bg-draft-card"
                onClick={() => {
                  setTwinCharges((c) => c + 2);
                  setShowAbilityModal(false);
                }}
              >
                <div className="bg-draft-name">👥 +2 TWIN DROPS</div>
                <div className="bg-draft-text">Deploy matched pairs for immediate chain combos.</div>
              </div>
            </div>
            <button className="bg-action-btn-gold" onClick={() => setShowAbilityModal(false)}>
              CLOSE
            </button>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {isGameOver && (
        <div className="bg-modal-overlay">
          <div className="bg-modal-card">
            <h3 className="bg-modal-title" style={{ color: "#ef4444" }}>
              💥 BASKET OVERFLOW!
            </h3>
            <p className="bg-modal-desc">BALLS REMAINED ABOVE DANGER LINE FOR 3.0 SECONDS.</p>
            <div style={{ margin: "20px 0", fontSize: "36px", fontFamily: "'Bebas Neue', Impact, sans-serif", color: "#facc15" }}>
              FINAL SCORE: {score}
            </div>
            <div style={{ display: "flex", gap: "12px", justifyContent: "center" }}>
              <button className="bg-action-btn-gold" onClick={restartGame}>
                PLAY AGAIN
              </button>
              <button
                className="bg-menu-btn"
                style={{ padding: "10px 18px" }}
                onClick={() => {
                  GtaAudio.playSelect();
                  onBackToMenu();
                }}
              >
                ARCADE MENU
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
