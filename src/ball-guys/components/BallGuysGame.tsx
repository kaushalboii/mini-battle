import { useEffect, useRef, useState } from "react";
import { BallPhysicsWorld, MergeEvent } from "../engine/BallPhysics";
import { BALL_TIERS, PhysicalBall } from "../engine/BallTypes";
import { BallAudio } from "../engine/BallAudio";
import { GtaAudio } from "../../racing/utils/gtaAudio";
import "../styles/ball-guys.css";

interface BallGuysGameProps {
  onBackToMenu: () => void;
}

export default function BallGuysGame({ onBackToMenu }: BallGuysGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<BallPhysicsWorld>(new BallPhysicsWorld());
  const hazardPatternRef = useRef<CanvasPattern | null>(null);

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
  const [clawX, setClawX] = useState(window.innerWidth * 0.5);
  const [isClawOpen, setIsClawOpen] = useState(false);
  const [canDrop, setCanDrop] = useState(true);
  const [showAbilityModal, setShowAbilityModal] = useState(false);
  const [isGameOver, setIsGameOver] = useState(false);

  // Ability stocks & states
  const [quakeCharges, setQuakeCharges] = useState(3);
  const [heavyCharges, setHeavyCharges] = useState(2);
  const [twinCharges, setTwinCharges] = useState(2);
  const [shockwaveCharges, setShockwaveCharges] = useState(1);
  const [gravityCharges, setGravityCharges] = useState(1);
  const [laserActive, setLaserActive] = useState(true);
  const [isHeavyNext, setIsHeavyNext] = useState(false);
  const [unlockedTiers, setUnlockedTiers] = useState<number[]>([1, 2]);

  // Pointer position for eye-tracking
  const mousePosRef = useRef({ x: window.innerWidth * 0.5, y: 200 });

  useEffect(() => {
    const world = worldRef.current;
    world.reset();

    world.onMerge = (event: MergeEvent) => {
      const cfg = BALL_TIERS[event.tier - 1] || BALL_TIERS[BALL_TIERS.length - 1];
      const pts = cfg.score * event.combo;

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

      if (event.combo > 1) {
        setCombo(event.combo);
      }

      setUnlockedTiers((prev) => (prev.includes(event.tier) ? prev : [...prev, event.tier]));
    };

    world.onTierUnlock = (tier: number) => {
      setUnlockedTiers((prev) => (prev.includes(tier) ? prev : [...prev, tier]));
    };

    world.onGameOver = () => {
      setIsGameOver(true);
    };

    world.onScreenShake = () => {
      // Screen shake is handled in render via getScreenShakeOffset
    };

    return () => {
      world.reset();
    };
  }, [bestScore]);

  // Main 60 FPS animation & render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let lastTime = performance.now();

    // Create crisp diagonal hazard stripe pattern
    const stripeCanvas = document.createElement("canvas");
    stripeCanvas.width = 24;
    stripeCanvas.height = 24;
    const sCtx = stripeCanvas.getContext("2d");
    if (sCtx) {
      sCtx.fillStyle = "#ffffff";
      sCtx.fillRect(0, 0, 24, 24);
      sCtx.fillStyle = "#111827";
      sCtx.beginPath();
      sCtx.moveTo(0, 24);
      sCtx.lineTo(24, 0);
      sCtx.lineTo(12, 0);
      sCtx.lineTo(0, 12);
      sCtx.closePath();
      sCtx.fill();
      sCtx.beginPath();
      sCtx.moveTo(12, 24);
      sCtx.lineTo(24, 12);
      sCtx.lineTo(24, 24);
      sCtx.closePath();
      sCtx.fill();
      hazardPatternRef.current = ctx.createPattern(stripeCanvas, "repeat");
    }

    const handleResize = () => {
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.resetTransform();
      ctx.scale(dpr, dpr);

      // Balanced, comfortable proportions on all screens
      const cX = w * 0.5;
      const basketW = Math.min(380, Math.max(290, w - 48));
      const basketBottomW = Math.round(basketW * 0.78);
      const basketH = Math.min(520, Math.max(380, h - 230));
      const topY = Math.max(100, Math.round((h - basketH) * 0.44));

      worldRef.current.resize(cX, topY, basketW, basketBottomW, basketH);
      setClawX((prev) => Math.max(cX - basketW * 0.4, Math.min(cX + basketW * 0.4, prev || cX)));
    };

    handleResize();
    window.addEventListener("resize", handleResize);

    const render = (now: number) => {
      const dt = Math.min(0.035, (now - lastTime) / 1000);
      lastTime = now;

      const world = worldRef.current;
      const { centerX, topY, topWidth, bottomWidth, height, dangerLineY } = world.bounds;
      const bottomY = topY + height;

      // Get screen shake offset
      const shake = world.getScreenShakeOffset();

      // Physics update
      if (!isGameOver) {
        world.update(dt, mousePosRef.current.x, mousePosRef.current.y);
      }

      // Clear frame
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      // Apply screen shake
      ctx.save();
      ctx.translate(shake.x, shake.y);

      // 1. Draw Basket Interior Glass
      const leftTopX = centerX - topWidth * 0.5;
      const rightTopX = centerX + topWidth * 0.5;
      const leftBottomX = centerX - bottomWidth * 0.5;
      const rightBottomX = centerX + bottomWidth * 0.5;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(leftTopX, topY);
      ctx.lineTo(leftBottomX, bottomY);
      ctx.lineTo(rightBottomX, bottomY);
      ctx.lineTo(rightTopX, topY);
      ctx.closePath();

      // Soft dark frosted translucent glass
      const glassGrad = ctx.createLinearGradient(centerX, topY, centerX, bottomY);
      glassGrad.addColorStop(0, "rgba(15, 23, 42, 0.72)");
      glassGrad.addColorStop(1, "rgba(8, 12, 22, 0.88)");
      ctx.fillStyle = glassGrad;
      ctx.fill();

      // Delicate vertical reflection sheen
      const sheenGrad = ctx.createLinearGradient(leftTopX, topY, rightTopX, topY);
      sheenGrad.addColorStop(0, "rgba(255, 255, 255, 0.04)");
      sheenGrad.addColorStop(0.18, "rgba(255, 255, 255, 0.08)");
      sheenGrad.addColorStop(0.35, "rgba(255, 255, 255, 0.01)");
      sheenGrad.addColorStop(1, "rgba(255, 255, 255, 0.0)");
      ctx.fillStyle = sheenGrad;
      ctx.fill();
      ctx.restore();

      // 2. Thick Diagonal Hazard Zebra Border along Left, Bottom, and Right walls
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(leftTopX, topY);
      ctx.lineTo(leftBottomX, bottomY);
      ctx.lineTo(rightBottomX, bottomY);
      ctx.lineTo(rightTopX, topY);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      ctx.lineWidth = 14;
      if (hazardPatternRef.current) {
        ctx.strokeStyle = hazardPatternRef.current;
      } else {
        ctx.strokeStyle = "#ffffff";
      }
      ctx.stroke();

      // Crisp outer and inner border outlines
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#000000";
      ctx.stroke();
      ctx.restore();

      // 3. Danger Overflow Line with Gentle Warning Glow
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(leftTopX - 16, dangerLineY);
      ctx.lineTo(rightTopX + 16, dangerLineY);
      const dangerPct = world.dangerTimer / 3.0;

      if (dangerPct > 0) {
        const pulse = Math.sin(now * 0.012) * 0.25;
        ctx.strokeStyle = `rgba(239, 68, 68, ${0.55 + pulse + dangerPct * 0.35})`;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = "#ef4444";
        ctx.shadowBlur = 10;
      } else {
        ctx.strokeStyle = "rgba(239, 68, 68, 0.35)";
        ctx.lineWidth = 1.5;
      }
      ctx.setLineDash([8, 6]);
      ctx.stroke();

      if (dangerPct > 0) {
        ctx.fillStyle = "#ef4444";
        ctx.font = "700 11px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`OVERFLOW WARNING • ${(3.0 - world.dangerTimer).toFixed(1)}s`, centerX, dangerLineY - 8);
      }
      ctx.restore();

      // 4. Trajectory Laser Scope Guide Line
      if (laserActive && canDrop && !isGameOver) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(clawX, topY - 14);
        ctx.lineTo(clawX, bottomY);
        ctx.strokeStyle = "rgba(56, 189, 248, 0.4)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 6]);
        ctx.stroke();
        ctx.restore();
      }

      // 5. Draw Living Balls with Enhanced GIGGLE Soft-Body Dynamics
      for (const b of world.balls) {
        if (b.isMerging) continue;
        const cfg = BALL_TIERS[b.tier - 1] || BALL_TIERS[BALL_TIERS.length - 1];

        ctx.save();
        ctx.translate(b.x, b.y);

        // --- ENHANCED GIGGLE DEFORMATION WITH SQUISH DIRECTION ---
        const jiggleOsc = Math.cos(b.jigglePhase);
        const wobbleOsc = Math.sin(b.wobblePhase || 0) * (b.wobbleAmp || 0);

        // Main jiggle deformation
        const squashJiggle = 1 - b.jiggleAmp * jiggleOsc * 0.5;
        const stretchJiggle = 1 + b.jiggleAmp * jiggleOsc * 0.5;

        // Directional squish from impacts
        const squishDirX = b.squishDirX || 0;
        const squishDirY = b.squishDirY || 1;
        const squishAmount = Math.max(0, b.jiggleAmp * 0.3);

        // Velocity-based stretch
        const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
        const velStretch = Math.min(0.15, speed / 2500);
        const velAngle = Math.atan2(b.vy, b.vx);

        ctx.rotate(b.jiggleAngle);
        ctx.scale(squashJiggle * b.spawnScale, stretchJiggle * b.spawnScale);

        // Apply directional squish
        if (squishAmount > 0.01) {
          ctx.scale(1 - squishAmount * Math.abs(squishDirX), 1 + squishAmount * Math.abs(squishDirY));
        }

        // Velocity stretch
        if (velStretch > 0.01) {
          ctx.rotate(velAngle - b.jiggleAngle);
          ctx.scale(1 - velStretch, 1 + velStretch * 0.5);
          ctx.rotate(-(velAngle - b.jiggleAngle));
        }

        ctx.rotate(-b.jiggleAngle + b.rotation);

        const r = b.radius;

        // Draw motion trail
        if (b.trailX && b.trailY && b.trailX.length > 1) {
          for (let t = b.trailX.length - 1; t > 0; t--) {
            const alpha = (t / b.trailX.length) * 0.15 * (1 - b.spawnScale + 0.5);
            if (alpha < 0.02) continue;
            const tr = r * (0.3 + 0.7 * t / b.trailX.length) * b.spawnScale;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.beginPath();
            ctx.arc(b.trailX[t] - b.x, b.trailY[t] - b.y, tr, 0, Math.PI * 2);
            if (b.isHeavy) {
              ctx.fillStyle = "#475569";
            } else {
              ctx.fillStyle = cfg.color;
            }
            ctx.fill();
            ctx.restore();
          }
        }

        // Ball Body & Specular Radial Gradient
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);

        if (b.isHeavy) {
          const ironGrad = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
          ironGrad.addColorStop(0, "#94a3b8");
          ironGrad.addColorStop(0.65, "#334155");
          ironGrad.addColorStop(1, "#0f172a");
          ctx.fillStyle = ironGrad;
        } else if (b.tier >= 12 && b.hueShift !== undefined) {
          // Prism ball - rainbow shifting
          const hue = b.hueShift % 360;
          const prismGrad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
          prismGrad.addColorStop(0, `hsl(${hue}, 80%, 70%)`);
          prismGrad.addColorStop(0.5, `hsl(${(hue + 60) % 360}, 80%, 55%)`);
          prismGrad.addColorStop(1, `hsl(${(hue + 120) % 360}, 60%, 35%)`);
          ctx.fillStyle = prismGrad;
        } else {
          const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.32, r * 0.12, 0, 0, r);
          grad.addColorStop(0, cfg.highlightColor);
          grad.addColorStop(0.72, cfg.color);
          grad.addColorStop(1, cfg.borderColor);
          ctx.fillStyle = grad;
        }

        ctx.fill();
        ctx.lineWidth = Math.max(2.8, r * 0.07);
        ctx.strokeStyle = "#090d16";
        ctx.stroke();

        // High-Gloss Specular Rim (dynamic based on mood)
        const rimAlpha = b.mood === "excited" ? 0.5 : b.mood === "surprised" ? 0.3 : 0.4;
        ctx.beginPath();
        ctx.ellipse(-r * 0.28, -r * 0.35, r * 0.3, r * 0.15, -0.4, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${rimAlpha})`;
        ctx.fill();

        // Secondary highlight for extra juiciness
        if (b.mood === "excited" || b.mood === "happy") {
          ctx.beginPath();
          ctx.ellipse(r * 0.2, r * 0.25, r * 0.12, r * 0.08, 0.3, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
          ctx.fill();
        }

        // Living Expressive Cartoon Eyes with Mood
        if (!b.isHeavy) {
          const eyeOffX = r * 0.32;
          const eyeY = -r * 0.12;
          const eyeR = Math.max(4.5, r * 0.22);
          const pupilR = eyeR * 0.52;

          // Eye Lag for Inertia
          const lookX = b.eyeLagX * (eyeR - pupilR);
          const lookY = b.eyeLagY * (eyeR - pupilR);

          // Mood-based eye shapes
          const mood = b.mood || "neutral";

          if (b.isBlinking) {
            // Cute Blink Curve Eyes (^ ^)
            ctx.beginPath();
            ctx.arc(-eyeOffX, eyeY, eyeR * 0.75, 0.2, Math.PI - 0.2);
            ctx.arc(eyeOffX, eyeY, eyeR * 0.75, 0.2, Math.PI - 0.2);
            ctx.lineWidth = 2.4;
            ctx.strokeStyle = "#090d16";
            ctx.stroke();
          } else if (mood === "surprised") {
            // Wide O eyes
            ctx.beginPath();
            ctx.arc(-eyeOffX, eyeY, eyeR * 1.1, 0, Math.PI * 2);
            ctx.arc(eyeOffX, eyeY, eyeR * 1.1, 0, Math.PI * 2);
            ctx.fillStyle = "#ffffff";
            ctx.fill();
            ctx.lineWidth = 1.6;
            ctx.strokeStyle = "#090d16";
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(-eyeOffX + lookX * 0.5, eyeY + lookY * 0.5, pupilR * 0.7, 0, Math.PI * 2);
            ctx.arc(eyeOffX + lookX * 0.5, eyeY + lookY * 0.5, pupilR * 0.7, 0, Math.PI * 2);
            ctx.fillStyle = "#090d16";
            ctx.fill();
          } else if (mood === "excited") {
            // Sparkling star eyes
            for (const ex of [-eyeOffX, eyeOffX]) {
              // Star pupil
              ctx.save();
              ctx.translate(ex + lookX, eyeY + lookY);
              ctx.rotate(now * 0.005);
              ctx.beginPath();
              for (let i = 0; i < 5; i++) {
                const angle = (i * Math.PI * 2) / 5 - Math.PI / 2;
                const radius = i % 2 === 0 ? pupilR * 1.2 : pupilR * 0.5;
                ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
              }
              ctx.closePath();
              ctx.fillStyle = "#090d16";
              ctx.fill();
              ctx.restore();
            }
            // Extra catchlights
            ctx.beginPath();
            ctx.arc(-eyeOffX + lookX - pupilR * 0.2, eyeY + lookY - pupilR * 0.2, pupilR * 0.4, 0, Math.PI * 2);
            ctx.arc(-eyeOffX + lookX + pupilR * 0.3, eyeY + lookY - pupilR * 0.3, pupilR * 0.25, 0, Math.PI * 2);
            ctx.arc(eyeOffX + lookX - pupilR * 0.2, eyeY + lookY - pupilR * 0.2, pupilR * 0.4, 0, Math.PI * 2);
            ctx.arc(eyeOffX + lookX + pupilR * 0.3, eyeY + lookY - pupilR * 0.3, pupilR * 0.25, 0, Math.PI * 2);
            ctx.fillStyle = "#ffffff";
            ctx.fill();
          } else if (mood === "sleepy") {
            // Half-closed droopy eyes
            ctx.beginPath();
            ctx.arc(-eyeOffX, eyeY, eyeR * 0.9, 0.3, Math.PI - 0.3);
            ctx.arc(eyeOffX, eyeY, eyeR * 0.9, 0.3, Math.PI - 0.3);
            ctx.lineWidth = 2.4;
            ctx.strokeStyle = "#090d16";
            ctx.stroke();
          } else if (mood === "happy") {
            // Happy squinted eyes with sparkle
            ctx.beginPath();
            ctx.arc(-eyeOffX, eyeY, eyeR * 0.85, 0.4, Math.PI - 0.4);
            ctx.arc(eyeOffX, eyeY, eyeR * 0.85, 0.4, Math.PI - 0.4);
            ctx.lineWidth = 2.2;
            ctx.strokeStyle = "#090d16";
            ctx.stroke();

            // Happy pupils (crescent)
            ctx.beginPath();
            ctx.arc(-eyeOffX + lookX, eyeY + lookY + eyeR * 0.15, pupilR * 0.6, 0, Math.PI);
            ctx.arc(eyeOffX + lookX, eyeY + lookY + eyeR * 0.15, pupilR * 0.6, 0, Math.PI);
            ctx.fillStyle = "#090d16";
            ctx.fill();

            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(-eyeOffX + lookX - pupilR * 0.2, eyeY + lookY, pupilR * 0.35, 0, Math.PI * 2);
            ctx.arc(eyeOffX + lookX - pupilR * 0.2, eyeY + lookY, pupilR * 0.35, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Default neutral eyes
            // Left Eye Sclera
            ctx.beginPath();
            ctx.arc(-eyeOffX, eyeY, eyeR, 0, Math.PI * 2);
            ctx.fillStyle = "#ffffff";
            ctx.fill();
            ctx.lineWidth = 1.6;
            ctx.strokeStyle = "#090d16";
            ctx.stroke();

            // Left Pupil
            ctx.beginPath();
            ctx.arc(-eyeOffX + lookX, eyeY + lookY, pupilR, 0, Math.PI * 2);
            ctx.fillStyle = "#090d16";
            ctx.fill();

            // Left Catchlight Sparkle
            ctx.beginPath();
            ctx.arc(-eyeOffX + lookX - pupilR * 0.35, eyeY + lookY - pupilR * 0.35, pupilR * 0.38, 0, Math.PI * 2);
            ctx.fillStyle = "#ffffff";
            ctx.fill();

            // Right Eye Sclera
            ctx.beginPath();
            ctx.arc(eyeOffX, eyeY, eyeR, 0, Math.PI * 2);
            ctx.fillStyle = "#ffffff";
            ctx.fill();
            ctx.lineWidth = 1.6;
            ctx.strokeStyle = "#090d16";
            ctx.stroke();

            // Right Pupil
            ctx.beginPath();
            ctx.arc(eyeOffX + lookX, eyeY + lookY, pupilR, 0, Math.PI * 2);
            ctx.fillStyle = "#090d16";
            ctx.fill();

            // Right Catchlight Sparkle
            ctx.beginPath();
            ctx.arc(eyeOffX + lookX - pupilR * 0.35, eyeY + lookY - pupilR * 0.35, pupilR * 0.38, 0, Math.PI * 2);
            ctx.fillStyle = "#ffffff";
            ctx.fill();
          }

          // Cute Reactive Mouth with mood variations
          ctx.beginPath();
          if (mood === "surprised" || Math.abs(b.vy) > 180 || b.jiggleAmp > 0.3) {
            // Surprised "O" mouth
            ctx.arc(0, r * 0.34, r * 0.14, 0, Math.PI * 2);
            ctx.fillStyle = "#090d16";
            ctx.fill();
          } else if (mood === "happy") {
            // Big happy smile
            ctx.arc(0, r * 0.18, r * 0.22, 0.25, Math.PI - 0.25);
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = "#090d16";
            ctx.stroke();

            // Dimples
            ctx.beginPath();
            ctx.arc(-r * 0.3, r * 0.28, 2, 0, Math.PI * 2);
            ctx.arc(r * 0.3, r * 0.28, 2, 0, Math.PI * 2);
            ctx.fillStyle = "#090d16";
            ctx.fill();
          } else if (mood === "excited") {
            // Wide open excited mouth
            ctx.arc(0, r * 0.28, r * 0.16, 0, Math.PI * 2);
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = "#090d16";
            ctx.stroke();

            // Tongue
            ctx.beginPath();
            ctx.arc(0, r * 0.32, r * 0.08, 0, Math.PI);
            ctx.fillStyle = "#f43f5e";
            ctx.fill();
          } else if (mood === "sleepy") {
            // Tiny sleepy line
            ctx.moveTo(-r * 0.1, r * 0.3);
            ctx.lineTo(r * 0.1, r * 0.3);
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = "#090d16";
            ctx.stroke();
          } else {
            // Soft smile curve
            ctx.arc(0, r * 0.22, r * 0.18, 0.2, Math.PI - 0.2);
            ctx.lineWidth = 2.2;
            ctx.strokeStyle = "#090d16";
            ctx.stroke();
          }

          // High Tier Label (VII, VIII, IX, X, APEX, VOID, PRISM)
          if (cfg.label) {
            ctx.font = `800 ${Math.round(r * 0.32)}px system-ui, -apple-system, sans-serif`;
            ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(cfg.label, 0, r * 0.6);

            // Label glow for mythic tiers
            if (b.tier >= 11) {
              ctx.shadowColor = cfg.color;
              ctx.shadowBlur = 8;
              ctx.fillText(cfg.label, 0, r * 0.6);
              ctx.shadowBlur = 0;
            }
          }
        } else {
          // Heavy Iron Ball Metallic Core Pattern
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
          ctx.fill();

          // Heavy label
          ctx.font = `700 ${Math.round(r * 0.25)}px system-ui, -apple-system, sans-serif`;
          ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("HEAVY", 0, r * 0.55);
        }

        ctx.restore();
      }

      // 6. Draw Particles (Enhanced with types)
      for (const p of world.particles) {
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);

        if (p.rotation !== undefined) {
          ctx.rotate(p.rotation);
        }

        if (p.type === "confetti" && p.confettiShape) {
          // Confetti rectangles/circles
          if (p.confettiShape === "rect") {
            ctx.fillStyle = p.color;
            ctx.fillRect(-(p.confettiW || 4) / 2, -(p.confettiH || 8) / 2, p.confettiW || 4, p.confettiH || 8);
          } else {
            ctx.beginPath();
            ctx.arc(0, 0, p.size, 0, Math.PI * 2);
            ctx.fillStyle = p.color;
            ctx.fill();
          }
        } else if (p.type === "sparkle" || p.type === "merge") {
          // Sparkle star shape
          ctx.beginPath();
          for (let i = 0; i < 5; i++) {
            const angle = (i * Math.PI * 2) / 5 - Math.PI / 2;
            const radius = i % 2 === 0 ? p.size : p.size * 0.4;
            ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
          }
          ctx.closePath();
          ctx.fillStyle = p.color;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 8;
          ctx.fill();
        } else {
          // Default circle
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 6;
          ctx.fill();
        }
        ctx.restore();
      }

      // 7. Draw Floating Combo & Score Text
      for (const ft of world.floatingTexts) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, ft.alpha);
        ctx.font = `800 ${Math.round(18 * ft.scale)}px system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = ft.color;
        ctx.shadowColor = ft.color;
        ctx.shadowBlur = 8;
        ctx.textAlign = "center";
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      // 8. Draw Chunky, Prominent Mechanical Overhead Claw & Rail
      const clawY = topY - 32;
      ctx.save();

      // Overhead Slider Rail
      ctx.beginPath();
      ctx.rect(leftTopX - 14, topY - 50, topWidth + 28, 8);
      ctx.fillStyle = "#334155";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#090d16";
      ctx.stroke();

      // Vertical Suspension Rod
      ctx.beginPath();
      ctx.moveTo(clawX, topY - 46);
      ctx.lineTo(clawX, clawY - 14);
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 6;
      ctx.stroke();

      // Bold Mechanical Bracket Carriage
      ctx.beginPath();
      ctx.roundRect(clawX - 30, clawY - 22, 60, 22, 6);
      ctx.fillStyle = "#facc15";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#090d16";
      ctx.stroke();

      // Bracket Hardware Rivets
      ctx.beginPath();
      ctx.arc(clawX - 18, clawY - 11, 3.5, 0, Math.PI * 2);
      ctx.arc(clawX + 18, clawY - 11, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = "#1e293b";
      ctx.fill();

      // Active Ball Held in Claw
      const activeCfg = BALL_TIERS[activeTier - 1] || BALL_TIERS[0];
      const heldRadius = isHeavyNext ? 36 : activeCfg.radius;

      if (canDrop && !isGameOver) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(clawX, clawY + heldRadius + 6, heldRadius, 0, Math.PI * 2);
        if (isHeavyNext) {
          const hGrad = ctx.createRadialGradient(clawX - 10, clawY + heldRadius - 5, 4, clawX, clawY + heldRadius + 6, heldRadius);
          hGrad.addColorStop(0, "#94a3b8");
          hGrad.addColorStop(0.7, "#334155");
          hGrad.addColorStop(1, "#0f172a");
          ctx.fillStyle = hGrad;
        } else {
          const bGrad = ctx.createRadialGradient(clawX - heldRadius * 0.3, clawY + heldRadius - heldRadius * 0.3, 3, clawX, clawY + heldRadius + 6, heldRadius);
          bGrad.addColorStop(0, activeCfg.highlightColor);
          bGrad.addColorStop(0.7, activeCfg.color);
          bGrad.addColorStop(1, activeCfg.borderColor);
          ctx.fillStyle = bGrad;
        }
        ctx.fill();
        ctx.lineWidth = 2.8;
        ctx.strokeStyle = "#090d16";
        ctx.stroke();

        // Eyes on Held Ball
        if (!isHeavyNext) {
          const eyeR = Math.max(3.8, heldRadius * 0.2);
          ctx.beginPath();
          ctx.arc(clawX - heldRadius * 0.32, clawY + heldRadius + 3, eyeR, 0, Math.PI * 2);
          ctx.arc(clawX + heldRadius * 0.32, clawY + heldRadius + 3, eyeR, 0, Math.PI * 2);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = "#090d16";
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(clawX - heldRadius * 0.32, clawY + heldRadius + 4, eyeR * 0.5, 0, Math.PI * 2);
          ctx.arc(clawX + heldRadius * 0.32, clawY + heldRadius + 4, eyeR * 0.5, 0, Math.PI * 2);
          ctx.fillStyle = "#090d16";
          ctx.fill();
        }
        ctx.restore();
      }

      // Prominent Articulated Golden Caliper Arms
      const pincerLen = Math.max(46, heldRadius * 1.05 + 16);
      const pincerAngle = isClawOpen ? 0.65 : 0.22;

      // Left Caliper Arm
      ctx.save();
      ctx.translate(clawX - 22, clawY - 2);
      ctx.rotate(-pincerAngle);
      ctx.beginPath();
      ctx.roundRect(-6, 0, 12, pincerLen, 5);
      ctx.fillStyle = "#facc15";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#090d16";
      ctx.stroke();

      // Left Caliper Pivot Bolt
      ctx.beginPath();
      ctx.arc(0, 5, 4, 0, Math.PI * 2);
      ctx.fillStyle = "#0f172a";
      ctx.fill();
      ctx.restore();

      // Right Caliper Arm
      ctx.save();
      ctx.translate(clawX + 22, clawY - 2);
      ctx.rotate(pincerAngle);
      ctx.beginPath();
      ctx.roundRect(-6, 0, 12, pincerLen, 5);
      ctx.fillStyle = "#facc15";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#090d16";
      ctx.stroke();

      // Right Caliper Pivot Bolt
      ctx.beginPath();
      ctx.arc(0, 5, 4, 0, Math.PI * 2);
      ctx.fillStyle = "#0f172a";
      ctx.fill();
      ctx.restore();

      ctx.restore();

      // Restore screen shake transform
      ctx.restore();

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
    };
  }, [clawX, isClawOpen, canDrop, activeTier, isHeavyNext, laserActive, isGameOver, bestScore]);

  // Snappy Claw Tracking
  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const world = worldRef.current;
    const { centerX, topWidth } = world.bounds;
    const activeR = isHeavyNext ? 36 : BALL_TIERS[activeTier - 1].radius;
    const minX = centerX - topWidth * 0.5 + activeR + 10;
    const maxX = centerX + topWidth * 0.5 - activeR - 10;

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
    world.spawnBall(activeTier, clawX, topY - 10, isHeavyNext);

    if (isHeavyNext) {
      setIsHeavyNext(false);
    }

    // Fast snappy reload (200ms)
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
        setClawX((prev) => Math.max(worldRef.current.bounds.centerX - worldRef.current.bounds.topWidth * 0.44, prev - 24));
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        setClawX((prev) => Math.min(worldRef.current.bounds.centerX + worldRef.current.bounds.topWidth * 0.44, prev + 24));
      } else if (e.code === "KeyQ" && quakeCharges > 0) {
        setQuakeCharges((c) => c - 1);
        worldRef.current.applyQuake();
      } else if (e.code === "KeyW" && heavyCharges > 0 && !isHeavyNext) {
        setHeavyCharges((c) => c - 1);
        setIsHeavyNext(true);
      } else if (e.code === "KeyE" && twinCharges > 0) {
        setTwinCharges((c) => c - 1);
        worldRef.current.spawnBall(activeTier, clawX - 22, worldRef.current.bounds.topY - 10);
        worldRef.current.spawnBall(activeTier, clawX + 22, worldRef.current.bounds.topY - 10);
      } else if (e.code === "KeyR") {
        setLaserActive((l) => !l);
      } else if (e.code === "KeyT" && shockwaveCharges > 0) {
        setShockwaveCharges((c) => c - 1);
        const world = worldRef.current;
        world.applyShockwave(clawX, world.bounds.topY + 60);
      } else if (e.code === "KeyY" && gravityCharges > 0) {
        setGravityCharges((c) => c - 1);
        const world = worldRef.current;
        world.applyGravityWell(clawX, world.bounds.topY + 60);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canDrop, isGameOver, clawX, activeTier, nextTier, isHeavyNext, quakeCharges, heavyCharges, twinCharges, shockwaveCharges, gravityCharges]);

  const restartGame = () => {
    worldRef.current.reset();
    setScore(0);
    setCombo(0);
    setActiveTier(1);
    setNextTier(2);
    setQuakeCharges(3);
    setHeavyCharges(2);
    setTwinCharges(2);
    setShockwaveCharges(1);
    setGravityCharges(1);
    setIsGameOver(false);
    setCanDrop(true);
  };

  const nextTierObj = BALL_TIERS[nextTier - 1] || BALL_TIERS[0];

  return (
    <div className="ball-guys-root">
      <div className="ball-guys-ambient" />
      <div className="ball-guys-grid" />

      {/* Main 2D Canvas */}
      <canvas
        ref={canvasRef}
        className="ball-guys-canvas"
        onPointerMove={handlePointerMove}
        onPointerDown={handleDrop}
      />

      {/* Focused Stage Container for Responsive Docking */}
      <div className="ball-guys-stage">
        {/* Soft Minimal Topbar */}
        <header className="bg-topbar">
          <div className="bg-score-pill">
            <div className="bg-score-group">
              <span className="bg-score-label">Score</span>
              <span className="bg-score-num">{score}</span>
            </div>
            <div className="bg-best-group">
              <span className="bg-score-label">Best</span>
              <span className="bg-best-num">{bestScore}</span>
            </div>
            {combo > 1 && <div className="bg-combo-pill">{combo}x Combo</div>}
          </div>

          <div className="bg-top-right">
            {/* Next Ball Pill */}
            <div className="bg-next-pill">
              <span className="bg-next-txt">Next</span>
              <div
                className="bg-next-circle"
                style={{
                  backgroundColor: nextTierObj.color,
                  borderColor: nextTierObj.highlightColor,
                }}
              />
            </div>

            {/* Ability Trigger Pill */}
            <button
              className="bg-ability-pill"
              onClick={() => {
                BallAudio.playWheelTick();
                setShowAbilityModal(true);
              }}
              title="Tactical Upgrade (A)"
            >
              <svg viewBox="0 0 24 24" className="bg-star-icon">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
              <span>Ability (A)</span>
            </button>

            {/* Menu Return Button */}
            <button
              className="bg-btn-menu"
              onClick={() => {
                GtaAudio.playSelect();
                onBackToMenu();
              }}
            >
              <svg viewBox="0 0 24 24" className="bg-menu-icon">
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
                <rect x="14" y="14" width="7" height="7" rx="1.5" />
              </svg>
              <span>Arcade Menu</span>
            </button>
          </div>
        </header>

        {/* Bottom Docked Tray (Evolution & Hotbar) */}
        <div className="bg-bottom-dock">
          {/* 11-Tier Evolution Track */}
          <div className="bg-evolution-pill">
            {BALL_TIERS.map((tier) => (
              <div
                key={tier.tier}
                className={`bg-evo-item ${unlockedTiers.includes(tier.tier) ? "active" : ""}`}
                style={{
                  backgroundColor: tier.color,
                  borderColor: tier.highlightColor,
                  color: tier.color,
                }}
                title={tier.name}
              />
            ))}
            <svg viewBox="0 0 24 24" className="bg-evo-arrow-svg">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </div>

          {/* Soft Minimal Hotbar Tray with Custom Bespoke SVG Icons */}
          <div className="bg-hotbar-tray">
            {/* Quake Ability (Q) */}
            <button
              className="bg-action-btn"
              disabled={quakeCharges <= 0}
              onClick={() => {
                if (quakeCharges > 0) {
                  setQuakeCharges((c) => c - 1);
                  worldRef.current.applyQuake();
                }
              }}
              title="Quake: Shake jar to settle stuck balls (Q)"
            >
              <span className="bg-key-tag">Q</span>
              <svg viewBox="0 0 24 24">
                <path d="M2 12h3l3-7 4 14 3-7h7" />
              </svg>
              <span className="bg-count-tag">{quakeCharges}</span>
            </button>

            {/* Heavy Iron Ball (W) */}
            <button
              className="bg-action-btn"
              disabled={heavyCharges <= 0 || isHeavyNext}
              onClick={() => {
                if (heavyCharges > 0 && !isHeavyNext) {
                  setHeavyCharges((c) => c - 1);
                  setIsHeavyNext(true);
                }
              }}
              title="Heavy Ball: High-density iron ball (W)"
            >
              <span className="bg-key-tag">W</span>
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="14" r="7" />
                <path d="M12 7V4" />
                <circle cx="12" cy="3" r="1.5" />
              </svg>
              <span className="bg-count-tag">{heavyCharges}</span>
            </button>

            {/* Twin Drop (E) */}
            <button
              className="bg-action-btn"
              disabled={twinCharges <= 0}
              onClick={() => {
                if (twinCharges > 0) {
                  setTwinCharges((c) => c - 1);
                  worldRef.current.spawnBall(activeTier, clawX - 22, worldRef.current.bounds.topY - 10);
                  worldRef.current.spawnBall(activeTier, clawX + 22, worldRef.current.bounds.topY - 10);
                }
              }}
              title="Twin Drop: Drops 2 matching balls (E)"
            >
              <span className="bg-key-tag">E</span>
              <svg viewBox="0 0 24 24">
                <polyline points="7 13 7 7 13 7" />
                <polyline points="17 11 17 17 11 17" />
                <line x1="7" y1="7" x2="17" y2="17" />
              </svg>
              <span className="bg-count-tag">{twinCharges}</span>
            </button>

            {/* Laser Scope Toggle (R) */}
            <button
              className={`bg-action-btn ${laserActive ? "active-laser" : ""}`}
              onClick={() => setLaserActive((l) => !l)}
              title="Laser Scope: Toggle aim guide line (R)"
            >
              <span className="bg-key-tag">R</span>
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="8" />
                <line x1="12" y1="2" x2="12" y2="6" />
                <line x1="12" y1="18" x2="12" y2="22" />
                <line x1="2" y1="12" x2="6" y2="12" />
                <line x1="18" y1="12" x2="22" y2="12" />
                <circle cx="12" cy="12" r="1.5" />
              </svg>
              <span className="bg-count-tag">{laserActive ? "ON" : "OFF"}</span>
            </button>

            {/* Shockwave (T) */}
            <button
              className="bg-action-btn"
              disabled={shockwaveCharges <= 0}
              onClick={() => {
                if (shockwaveCharges > 0) {
                  setShockwaveCharges((c) => c - 1);
                  const world = worldRef.current;
                  world.applyShockwave(clawX, world.bounds.topY + 60);
                }
              }}
              title="Shockwave: Radial blast pushes balls outward (T)"
            >
              <span className="bg-key-tag">T</span>
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="3" />
                <circle cx="12" cy="12" r="8" />
                <circle cx="12" cy="12" r="13" />
              </svg>
              <span className="bg-count-tag">{shockwaveCharges}</span>
            </button>

            {/* Gravity Well (Y) */}
            <button
              className="bg-action-btn"
              disabled={gravityCharges <= 0}
              onClick={() => {
                if (gravityCharges > 0) {
                  setGravityCharges((c) => c - 1);
                  const world = worldRef.current;
                  world.applyGravityWell(clawX, world.bounds.topY + 60);
                }
              }}
              title="Gravity Well: Pulls balls toward center (Y)"
            >
              <span className="bg-key-tag">Y</span>
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 8V4M12 20V16M8 12H4M16 12H20" strokeWidth="2" />
                <path d="M16 16 12 12M8 16 12 12M16 8 12 12M8 8 12 12" strokeWidth="1.5" opacity="0.6" />
              </svg>
              <span className="bg-count-tag">{gravityCharges}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Ability Drafting Modal */}
      {showAbilityModal && (
        <div className="bg-modal-backdrop">
          <div className="bg-modal-sheet">
            <h3 className="bg-modal-heading">Tactical Perk</h3>
            <p className="bg-modal-subheading">Select an ability recharge to support your match</p>
            <div className="bg-perk-list">
              <div
                className="bg-perk-item"
                onClick={() => {
                  setQuakeCharges((c) => c + 3);
                  setShowAbilityModal(false);
                }}
              >
                <div className="bg-perk-title">+3 Quake Shakes</div>
                <div className="bg-perk-desc">Dislodge wedged balls and settle congested gaps.</div>
              </div>

              <div
                className="bg-perk-item"
                onClick={() => {
                  setHeavyCharges((c) => c + 2);
                  setShowAbilityModal(false);
                }}
              >
                <div className="bg-perk-title">+2 Heavy Iron Balls</div>
                <div className="bg-perk-desc">High-density bowling ball that pushes small balls aside.</div>
              </div>

              <div
                className="bg-perk-item"
                onClick={() => {
                  setTwinCharges((c) => c + 2);
                  setShowAbilityModal(false);
                }}
              >
                <div className="bg-perk-title">+2 Twin Drops</div>
                <div className="bg-perk-desc">Deploy matching ball pairs for immediate combo merges.</div>
              </div>

              <div
                className="bg-perk-item"
                onClick={() => {
                  setShockwaveCharges((c) => c + 1);
                  setShowAbilityModal(false);
                }}
              >
                <div className="bg-perk-title">+1 Shockwave Blast</div>
                <div className="bg-perk-desc">Radial explosion pushes all nearby balls outward.</div>
              </div>

              <div
                className="bg-perk-item"
                onClick={() => {
                  setGravityCharges((c) => c + 1);
                  setShowAbilityModal(false);
                }}
              >
                <div className="bg-perk-title">+1 Gravity Well</div>
                <div className="bg-perk-desc">Creates a vortex pulling balls toward the center.</div>
              </div>
            </div>
            <button className="bg-btn-primary" onClick={() => setShowAbilityModal(false)}>
              Close
            </button>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {isGameOver && (
        <div className="bg-modal-backdrop">
          <div className="bg-modal-sheet">
            <h3 className="bg-modal-heading" style={{ color: "#ef4444" }}>
              Basket Overflow
            </h3>
            <p className="bg-modal-subheading">Balls remained above the hazard line for 3 seconds.</p>
            <div style={{ margin: "20px 0", fontSize: "32px", fontWeight: "800", color: "#fbbf24" }}>
              {score} PTS
            </div>
            <div style={{ display: "flex", gap: "12px", justifyContent: "center" }}>
              <button className="bg-btn-primary" onClick={restartGame}>
                Play Again
              </button>
              <button
                className="bg-btn-menu"
                style={{ padding: "10px 18px" }}
                onClick={() => {
                  GtaAudio.playSelect();
                  onBackToMenu();
                }}
              >
                Arcade Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
