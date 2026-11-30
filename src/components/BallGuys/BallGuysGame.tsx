import { useEffect, useRef, useState } from "react";
import { BallPhysicsWorld } from "../../game/ball-guys/BallPhysics";
import { BALL_TIERS, type BallTier } from "../../game/ball-guys/BallTypes";
import { BallAudio } from "../../game/ball-guys/BallAudio";
import "../../styles/ball-guys.css";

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

  // Ability stocks / states
  const [quakeCharges, setQuakeCharges] = useState(3);
  const [heavyCharges, setHeavyCharges] = useState(2);
  const [twinCharges, setTwinCharges] = useState(2);
  const [laserActive, setLaserActive] = useState(true);
  const [isHeavyNext, setIsHeavyNext] = useState(false);
  const [unlockedTiers, setUnlockedTiers] = useState<number[]>([1, 2]);

  // Pointer position for eye-tracking
  const mousePosRef = useRef({ x: 200, y: 150 });

  // Pick random early tier for claw
  const getRandomSpawnTier = () => Math.floor(Math.random() * 3) + 1;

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
      const topY = Math.max(90, window.innerHeight * 0.16);
      const topW = Math.min(390, window.innerWidth * 0.88);
      const botW = topW * 0.82;
      const h = Math.min(520, window.innerHeight * 0.64);

      worldRef.current.resize(cX, topY, topW, botW, h);
    };

    handleResize();
    window.addEventListener("resize", handleResize);

    const render = (now: number) => {
      const dt = Math.min(0.04, (now - lastTime) / 1000);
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

      // Inner container dark fill
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(leftTopX, topY);
      ctx.lineTo(leftBottomX, bottomY);
      ctx.lineTo(rightBottomX, bottomY);
      ctx.lineTo(rightTopX, topY);
      ctx.closePath();
      ctx.fillStyle = "rgba(10, 16, 31, 0.78)";
      ctx.fill();

      // Hazard Diagonal Stripes on Outer Rim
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

      // Danger Overflow Line
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(leftTopX - 10, dangerLineY);
      ctx.lineTo(rightTopX + 10, dangerLineY);
      const dangerPct = world.dangerTimer / 3.0;
      ctx.strokeStyle = dangerPct > 0 ? `rgba(239, 68, 68, ${0.4 + dangerPct * 0.6})` : "rgba(239, 68, 68, 0.35)";
      ctx.lineWidth = dangerPct > 0 ? 3 : 1.5;
      ctx.setLineDash([8, 6]);
      ctx.stroke();

      if (dangerPct > 0) {
        ctx.fillStyle = "#ef4444";
        ctx.font = "bold 11px sans-serif";
        ctx.fillText(`⚠️ OVERFLOW DANGER: ${(3.0 - world.dangerTimer).toFixed(1)}s`, centerX - 80, dangerLineY - 8);
      }
      ctx.restore();

      // 2. Trajectory Laser Scope Guide
      if (laserActive && canDrop && !isGameOver) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(clawX, topY - 20);
        ctx.lineTo(clawX, bottomY);
        ctx.strokeStyle = "rgba(56, 189, 248, 0.4)";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 6]);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Draw All Settled & Falling Balls
      for (const b of world.balls) {
        if (b.isMerging) continue;
        const cfg = BALL_TIERS[b.tier - 1] || BALL_TIERS[BALL_TIERS.length - 1];

        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.scale(b.squashX * b.spawnScale, b.squashY * b.spawnScale);
        ctx.rotate(b.rotation);

        // Ball Body & Specular Gradient
        const r = b.radius;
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
          const eyeR = Math.max(4, r * 0.22);
          const pupilR = eyeR * 0.52;

          const lookX = b.eyeLookX * (eyeR - pupilR);
          const lookY = b.eyeLookY * (eyeR - pupilR);

          // Left Eye Sclera
          ctx.beginPath();
          ctx.arc(-eyeOffX, eyeY, eyeR, 0, Math.PI * 2);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.lineWidth = 1.6;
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
          ctx.lineWidth = 1.6;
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

          // Cute Mouth
          ctx.beginPath();
          if (Math.abs(b.vy) > 180) {
            // Surprised "O" mouth when moving fast
            ctx.arc(0, r * 0.36, r * 0.12, 0, Math.PI * 2);
            ctx.fillStyle = "#000000";
            ctx.fill();
          } else {
            // Smile curve
            ctx.arc(0, r * 0.22, r * 0.18, 0.2, Math.PI - 0.2);
            ctx.lineWidth = 2.2;
            ctx.strokeStyle = "#000000";
            ctx.stroke();
          }

          // Tier Emblem on High Tiers (🪐, 🐾, 🐉)
          if (cfg.icon) {
            ctx.font = `bold ${Math.round(r * 0.42)}px sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(cfg.icon, 0, r * 0.65);
          }
        } else {
          // Heavy Iron Ball icon
          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 20px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("💣", 0, 0);
        }

        ctx.restore();
      }

      // 4. Draw Particles (Star bursts & pop dust)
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
        ctx.font = `900 ${Math.round(20 * ft.scale)}px sans-serif`;
        ctx.fillStyle = ft.color;
        ctx.shadowColor = ft.color;
        ctx.shadowBlur = 10;
        ctx.textAlign = "center";
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      // 6. Draw Top Mechanical Overhead Claw & Held Ball
      const clawY = topY - 26;
      ctx.save();

      // Top suspension chain/track
      ctx.beginPath();
      ctx.moveTo(clawX, 0);
      ctx.lineTo(clawX, clawY - 14);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.6)";
      ctx.lineWidth = 5;
      ctx.stroke();

      // Claw Head Bracket
      ctx.beginPath();
      ctx.rect(clawX - 22, clawY - 18, 44, 16);
      ctx.fillStyle = "#facc15";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#000000";
      ctx.stroke();

      // Active Ball Held in Claw (if ready to drop)
      if (canDrop && !isGameOver) {
        const activeCfg = BALL_TIERS[activeTier - 1] || BALL_TIERS[0];
        const r = isHeavyNext ? 38 : activeCfg.radius;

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

        // Eyes on active ball
        const eyeR = Math.max(3, r * 0.2);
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

      // Claw Pincers (open or closed)
      const pincerAngle = isClawOpen ? 0.6 : 0.15;

      // Left Pincer
      ctx.save();
      ctx.translate(clawX - 16, clawY - 2);
      ctx.rotate(-pincerAngle);
      ctx.beginPath();
      ctx.rect(-4, 0, 8, 38);
      ctx.fillStyle = "#facc15";
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Right Pincer
      ctx.save();
      ctx.translate(clawX + 16, clawY - 2);
      ctx.rotate(pincerAngle);
      ctx.beginPath();
      ctx.rect(-4, 0, 8, 38);
      ctx.fillStyle = "#facc15";
      ctx.fill();
      ctx.stroke();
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

  // Handle Mouse/Touch Move & Clamp to Container Bounds
  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const world = worldRef.current;
    const { centerX, topWidth } = world.bounds;
    const activeR = isHeavyNext ? 38 : BALL_TIERS[activeTier - 1].radius;
    const minX = centerX - topWidth * 0.5 + activeR + 8;
    const maxX = centerX + topWidth * 0.5 - activeR - 8;

    const clampedX = Math.max(minX, Math.min(maxX, e.clientX));
    setClawX(clampedX);
    mousePosRef.current = { x: e.clientX, y: e.clientY };
  };

  // Drop ball
  const handleDrop = () => {
    if (!canDrop || isGameOver) return;
    setCanDrop(false);
    setIsClawOpen(true);
    BallAudio.playDrop();

    const world = worldRef.current;
    const { topY } = world.bounds;

    // Spawn falling ball at claw position
    world.spawnBall(activeTier, clawX, topY - 10, isHeavyNext);

    if (isHeavyNext) {
      setIsHeavyNext(false);
    }

    // Claw animation & reload next ball
    setTimeout(() => {
      setIsClawOpen(false);
      setActiveTier(nextTier);
      setNextTier(getRandomSpawnTier());
      setCanDrop(true);
    }, 450);
  };

  // Keyboard controls (A/D to move, Space/Down to drop, Q/W/E/R for hotbar)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isGameOver) return;
      if (e.code === "Space" || e.code === "ArrowDown" || e.code === "KeyS") {
        e.preventDefault();
        handleDrop();
      } else if (e.code === "ArrowLeft" || e.code === "KeyA") {
        setClawX((prev) => Math.max(worldRef.current.bounds.centerX - worldRef.current.bounds.topWidth * 0.45, prev - 18));
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        setClawX((prev) => Math.min(worldRef.current.bounds.centerX + worldRef.current.bounds.topWidth * 0.45, prev + 18));
      } else if (e.code === "KeyQ" && quakeCharges > 0) {
        setQuakeCharges((c) => c - 1);
        worldRef.current.applyQuake();
      } else if (e.code === "KeyW" && heavyCharges > 0 && !isHeavyNext) {
        setHeavyCharges((c) => c - 1);
        setIsHeavyNext(true);
      } else if (e.code === "KeyE" && twinCharges > 0) {
        setTwinCharges((c) => c - 1);
        worldRef.current.spawnBall(activeTier, clawX - 25, worldRef.current.bounds.topY - 10);
        worldRef.current.spawnBall(activeTier, clawX + 25, worldRef.current.bounds.topY - 10);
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

      {/* Top Header Bar */}
      <header className="bg-header-bar">
        <div className="bg-score-panel">
          <div className="bg-score-main">Score: {score}</div>
          <div className="bg-score-sub">Best: {bestScore} • Goal: #1 - 193330</div>
          {combo > 1 && <div className="bg-combo-banner">{combo}x Combo!</div>}
        </div>

        <div className="bg-right-panel">
          <button className="bg-menu-btn" onClick={onBackToMenu}>
            <span>🕹️</span>
            <span>ARCADE MENU</span>
          </button>

          {/* Next Ball Card */}
          <div className="bg-next-card">
            <span className="bg-next-label">Next Ball:</span>
            <div
              className="bg-next-circle"
              style={{
                backgroundColor: nextTierObj.color,
                borderColor: nextTierObj.highlightColor,
              }}
            />
          </div>

          {/* Get Ability Wheel Button */}
          <button
            className="bg-ability-wheel-btn"
            onClick={() => {
              BallAudio.playWheelTick();
              setShowAbilityModal(true);
            }}
          >
            <span className="wheel-badge">1</span>
            <span className="wheel-text">Get Ability!</span>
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

        {/* Hotbar Abilities Bar */}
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
            title="Quake: Shake Jar to settle balls (Q)"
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
                worldRef.current.spawnBall(activeTier, clawX - 25, worldRef.current.bounds.topY - 10);
                worldRef.current.spawnBall(activeTier, clawX + 25, worldRef.current.bounds.topY - 10);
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
            <h3 className="bg-modal-title">⭐ GET ABILITY</h3>
            <p className="bg-modal-desc">Pick an instant power-up for your run:</p>
            <div className="bg-draft-cards">
              <div
                className="bg-draft-card"
                onClick={() => {
                  setQuakeCharges((c) => c + 3);
                  setShowAbilityModal(false);
                }}
              >
                <div className="bg-draft-name">🌪️ +3 Quake Shakes</div>
                <div className="bg-draft-text">Dislodge stuck balls and settle crowded gaps.</div>
              </div>

              <div
                className="bg-draft-card"
                onClick={() => {
                  setHeavyCharges((c) => c + 2);
                  setShowAbilityModal(false);
                }}
              >
                <div className="bg-draft-name">💣 +2 Heavy Iron Balls</div>
                <div className="bg-draft-text">Crush lower balls with high mass and density.</div>
              </div>

              <div
                className="bg-draft-card"
                onClick={() => {
                  setTwinCharges((c) => c + 2);
                  setShowAbilityModal(false);
                }}
              >
                <div className="bg-draft-name">👥 +2 Twin Split Drops</div>
                <div className="bg-draft-text">Drop matched pairs for immediate combo merges.</div>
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
            <p className="bg-modal-desc">The balls stayed above the danger line for 3 seconds.</p>
            <div style={{ margin: "20px 0", fontSize: "28px", fontWeight: "900", color: "#4ade80" }}>
              FINAL SCORE: {score}
            </div>
            <div style={{ display: "flex", gap: "12px", justifyContent: "center" }}>
              <button className="bg-action-btn-gold" onClick={restartGame}>
                PLAY AGAIN
              </button>
              <button className="bg-menu-btn" style={{ padding: "10px 18px" }} onClick={onBackToMenu}>
                ARCADE MENU
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
