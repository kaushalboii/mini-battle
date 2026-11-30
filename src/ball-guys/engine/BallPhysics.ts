import { BALL_TIERS, type PhysicalBall, type ParticleEffect, type FloatingText, type ContainerBounds } from "./BallTypes";
import { BallAudio } from "./BallAudio";

export interface MergeEvent {
  tier: number;
  x: number;
  y: number;
  combo: number;
  isChain: boolean;
  chainDepth: number;
}

export interface ScreenShake {
  intensity: number;
  duration: number;
  elapsed: number;
}

export class BallPhysicsWorld {
  balls: PhysicalBall[] = [];
  particles: ParticleEffect[] = [];
  floatingTexts: FloatingText[] = [];
  mergeQueue: MergeEvent[] = [];

  // Harmonious, properly proportioned basket container
  bounds: ContainerBounds = {
    topWidth: 380,
    bottomWidth: 300,
    height: 520,
    centerX: 400,
    topY: 100,
    dangerLineY: 185,
  };

  // Snappy, natural arcade gravity
  gravity = 2100;
  private nextId = 1;
  private textSeq = 1;

  onMerge?: (event: MergeEvent) => void;
  onGameOver?: () => void;
  onTierUnlock?: (tier: number) => void;
  onScreenShake?: (intensity: number, duration: number) => void;

  dangerTimer = 0;
  private comboCount = 0;
  private lastMergeTime = 0;
  private chainReactionDepth = 0;
  private pendingMerges: Array<{ a: PhysicalBall; b: PhysicalBall; combo: number }> = [];

  // Screen shake state
  screenShake: ScreenShake = { intensity: 0, duration: 0, elapsed: 0 };

  // Celebration state
  private celebrationTimer = 0;
  private isCelebrating = false;

  constructor() {}

  reset() {
    this.balls = [];
    this.particles = [];
    this.floatingTexts = [];
    this.mergeQueue = [];
    this.dangerTimer = 0;
    this.comboCount = 0;
    this.lastMergeTime = 0;
    this.chainReactionDepth = 0;
    this.pendingMerges = [];
    this.screenShake = { intensity: 0, duration: 0, elapsed: 0 };
    this.celebrationTimer = 0;
    this.isCelebrating = false;
  }

  resize(centerX: number, topY: number, topWidth = 380, bottomWidth = 300, height = 520) {
    this.bounds.centerX = centerX;
    this.bounds.topY = topY;
    this.bounds.topWidth = topWidth;
    this.bounds.bottomWidth = bottomWidth;
    this.bounds.height = height;
    this.bounds.dangerLineY = topY + 80;
  }

  /**
   * Weighted early tier drop distribution
   */
  static getWeightedSpawnTier(): number {
    const r = Math.random();
    if (r < 0.45) return 1;      // Cyan (45%)
    if (r < 0.75) return 2;      // Pink (30%)
    if (r < 0.90) return 3;      // Purple (15%)
    if (r < 0.97) return 4;      // Orange (7%)
    return 5;                    // Amber (3%)
  }

  spawnBall(tier: number, x: number, y: number, isHeavy = false, velocity?: { vx: number; vy: number }): PhysicalBall {
    const cfg = BALL_TIERS[Math.min(tier - 1, BALL_TIERS.length - 1)];
    const baseRadius = isHeavy ? 36 : cfg.radius;
    const ball: PhysicalBall = {
      id: `b-${this.nextId++}`,
      tier,
      x,
      y,
      vx: velocity?.vx ?? 0,
      vy: velocity?.vy ?? 120,
      radius: baseRadius,
      mass: isHeavy ? 22 : Math.PI * baseRadius * baseRadius * 0.002,
      elasticity: isHeavy ? 0.12 : 0.28,
      rotation: 0,
      vRot: (Math.random() - 0.5) * 1.5,
      // Enhanced jiggle soft-body parameters
      jiggleAmp: 0.4,
      jigglePhase: Math.random() * Math.PI * 2,
      jiggleFreq: Math.max(14, 28 - tier * 1.2),
      jiggleAngle: 0,
      squashX: 1,
      squashY: 1,
      squashVx: 0,
      squashVy: 0,
      isMerging: false,
      spawnScale: 0.15,
      eyeLookX: 0,
      eyeLookY: 0,
      eyeLagX: 0,
      eyeLagY: 0,
      blinkTimer: Math.random() * 4 + 2,
      isBlinking: false,
      isHeavy,
      // Expressiveness
      mood: "neutral" as "neutral" | "happy" | "excited" | "surprised" | "sleepy",
      moodTimer: 0,
      // Trail for motion blur
      trailX: new Array(10).fill(x),
      trailY: new Array(10).fill(y),
      // Charge for visual effects
      charge: 0,
      // Hue shift for prism balls
      hueShift: tier >= 12 ? Math.random() * 360 : 0,
      // Wobble state
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleAmp: 0,
      // Squish direction
      squishDirX: 0,
      squishDirY: 1,
    };
    this.balls.push(ball);
    return ball;
  }

  spawnParticles(x: number, y: number, color: string, count = 18, type: ParticleEffect["type"] = "pop") {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = 80 + Math.random() * 280;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        color,
        size: 3 + Math.random() * 5,
        alpha: 1,
        life: 0,
        maxLife: 0.5 + Math.random() * 0.4,
        type,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 8,
      });
    }
  }

  spawnSparkleParticles(x: number, y: number, color: string, count = 12) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 30 + Math.random() * 150;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        color,
        size: 2 + Math.random() * 4,
        alpha: 1,
        life: 0,
        maxLife: 0.7 + Math.random() * 0.5,
        type: "sparkle",
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 14,
      });
    }
  }

  spawnConfetti(x: number, y: number, count = 30) {
    const colors = ["#facc15", "#38bdf8", "#f43f5e", "#a855f7", "#fb923c", "#10b981", "#ec4899", "#ffffff"];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 100 + Math.random() * 300;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 200,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: 4 + Math.random() * 3,
        alpha: 1,
        life: 0,
        maxLife: 1.5 + Math.random() * 1.0,
        type: "confetti",
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 20,
        // Confetti specific
        confettiShape: Math.random() < 0.5 ? "rect" : "circle",
        confettiW: 4 + Math.random() * 3,
        confettiH: 8 + Math.random() * 4,
      });
    }
  }

  spawnTrailParticles(x: number, y: number, color: string, count = 3) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 40,
        vy: (Math.random() - 0.5) * 40 - 30,
        color,
        size: 2 + Math.random() * 3,
        alpha: 0.7,
        life: 0,
        maxLife: 0.3 + Math.random() * 0.2,
        type: "trail",
      });
    }
  }

  spawnFloatingText(text: string, x: number, y: number, color = "#facc15", type: FloatingText["type"] = "score", scale = 1) {
    this.floatingTexts.push({
      id: `ft-${this.textSeq++}`,
      text,
      x,
      y,
      color,
      alpha: 1,
      scale,
      vy: -50 - Math.random() * 30,
      type,
    });
  }

  /**
   * Trigger screen shake
   */
  triggerScreenShake(intensity: number, duration: number) {
    this.screenShake.intensity = Math.max(this.screenShake.intensity, intensity);
    this.screenShake.duration = Math.max(this.screenShake.duration, duration);
    this.screenShake.elapsed = 0;
    this.onScreenShake?.(intensity, duration);
  }

  /**
   * Quake / Jar Shaker ability
   */
  applyQuake(impulseX = 0) {
    BallAudio.playQuake();
    this.triggerScreenShake(8, 0.4);
    for (const b of this.balls) {
      b.vy -= 280 + Math.random() * 180;
      b.vx += (impulseX !== 0 ? impulseX : (Math.random() - 0.5) * 320);
      b.vRot += (Math.random() - 0.5) * 6;
      b.jiggleAmp = Math.min(0.6, b.jiggleAmp + 0.5);
      b.jigglePhase = 0;
      b.wobbleAmp = 0.4;
      b.mood = "surprised";
      b.moodTimer = 1.5;
      // Add screen shake particles
      this.spawnParticles(b.x, b.y, "#facc15", 10, "quake");
    }
  }

  /**
   * Shockwave ability - pushes balls outward from center
   */
  applyShockwave(centerX: number, centerY: number, radius: number = 220) {
    BallAudio.playAbilityActivate("shockwave");
    this.triggerScreenShake(12, 0.5);
    for (const b of this.balls) {
      const dx = b.x - centerX;
      const dy = b.y - centerY;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      if (dist < radius) {
        const force = (1 - dist / radius) * 500;
        b.vx += (dx / dist) * force;
        b.vy += (dy / dist) * force - 200;
        b.vRot += (Math.random() - 0.5) * 8;
        b.jiggleAmp = Math.min(0.7, b.jiggleAmp + 0.6);
        b.jigglePhase = 0;
        b.wobbleAmp = 0.5;
        b.mood = "excited";
        b.moodTimer = 1.0;
      }
    }
    // Visual effect - expanding ring + particles
    this.spawnParticles(centerX, centerY, "#facc15", 40, "merge");
    this.spawnSparkleParticles(centerX, centerY, "#ffffff", 25);
    this.spawnConfetti(centerX, centerY, 20);
  }

  /**
   * Gravity Well - pulls balls toward a point
   */
  applyGravityWell(centerX: number, centerY: number, strength: number = 1000, radius: number = 320) {
    BallAudio.playAbilityActivate("gravity");
    this.triggerScreenShake(6, 0.6);
    for (const b of this.balls) {
      const dx = centerX - b.x;
      const dy = centerY - b.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      if (dist < radius) {
        const force = (1 - dist / radius) * strength;
        b.vx += (dx / dist) * force;
        b.vy += (dy / dist) * force;
        // Add swirl
        const tangentX = -dy / dist;
        const tangentY = dx / dist;
        b.vx += tangentX * force * 0.4;
        b.vy += tangentY * force * 0.4;
        b.jiggleAmp = Math.min(0.5, b.jiggleAmp + 0.3);
        b.wobbleAmp = 0.3;
        b.mood = "excited";
        b.moodTimer = 1.5;
      }
    }
    // Visual vortex effect
    for (let i = 0; i < 3; i++) {
      setTimeout(() => {
        this.spawnParticles(centerX, centerY, "#38bdf8", 15, "sparkle");
      }, i * 100);
    }
  }

  /**
   * Laser ability - precise merge helper
   */
  applyLaser(centerX: number, centerY: number, angle: number) {
    BallAudio.playAbilityActivate("laser");
    const length = 400;
    const endX = centerX + Math.cos(angle) * length;
    const endY = centerY + Math.sin(angle) * length;
    const dx = endX - centerX;
    const dy = endY - centerY;
    // Push balls along laser line
    for (const b of this.balls) {
      // Distance from point to line
      const t = ((b.x - centerX) * dx + (b.y - centerY) * dy) / (dx * dx + dy * dy);
      if (t >= 0 && t <= 1) {
        const projX = centerX + t * dx;
        const projY = centerY + t * dy;
        const dist = Math.sqrt((b.x - projX) ** 2 + (b.y - projY) ** 2);
        if (dist < 30) {
          const force = (1 - dist / 30) * 300;
          const nx = (b.x - projX) / (dist || 1);
          const ny = (b.y - projY) / (dist || 1);
          b.vx += nx * force;
          b.vy += ny * force;
          b.jiggleAmp = Math.min(0.5, b.jiggleAmp + 0.4);
        }
      }
    }
    // Laser beam particles
    for (let i = 0; i < 20; i++) {
      const t = i / 20;
      const px = centerX + dx * t + (Math.random() - 0.5) * 8;
      const py = centerY + dy * t + (Math.random() - 0.5) * 8;
      this.particles.push({
        x: px, y: py,
        vx: (Math.random() - 0.5) * 20,
        vy: (Math.random() - 0.5) * 20,
        color: "#38bdf8",
        size: 2 + Math.random() * 3,
        alpha: 1, life: 0, maxLife: 0.5,
        type: "sparkle",
      });
    }
  }

  update(dt: number, cursorX: number, cursorY: number) {
    // Update screen shake
    if (this.screenShake.intensity > 0) {
      this.screenShake.elapsed += dt;
      if (this.screenShake.elapsed >= this.screenShake.duration) {
        this.screenShake.intensity = 0;
        this.screenShake.duration = 0;
      } else {
        const progress = this.screenShake.elapsed / this.screenShake.duration;
        this.screenShake.intensity *= Math.pow(0.5, dt * 10);
      }
    }

    // 4 substeps for numerical stability and zero tunneling
    const substeps = 4;
    const subDt = dt / substeps;

    for (let s = 0; s < substeps; s++) {
      this.integrate(subDt);
      this.resolveCollisions(subDt);
      this.constrainWalls();
    }

    this.updateJuiceAndExpressions(dt, cursorX, cursorY);
    this.checkDangerLine(dt);
    this.processMergeQueue();
  }

  private processMergeQueue() {
    // Process any queued merge events for visual effects
    while (this.mergeQueue.length > 0) {
      const event = this.mergeQueue.shift()!;
      this.onMerge?.(event);
    }
  }

  private integrate(dt: number) {
    for (const b of this.balls) {
      if (b.isMerging) continue;

      // Gravity
      b.vy += this.gravity * dt;

      // Air resistance - less for heavier balls
      const drag = b.isHeavy ? 0.9995 : 0.997;
      b.vx *= drag;
      b.vy *= 0.9985;
      b.vRot *= 0.99;

      // Position update
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rotation += b.vRot * dt;

      // Rolling rotation proportional to horizontal movement
      b.rotation += (b.vx / Math.max(10, b.radius)) * dt;

      // Spawn pop-in scale with bounce
      if (b.spawnScale < 1) {
        b.spawnScale = Math.min(1, b.spawnScale + dt * 10);
        if (b.spawnScale > 0.95 && b.spawnScale - dt * 10 <= 0.95) {
          b.jiggleAmp = 0.5;
          b.jigglePhase = 0;
          b.wobbleAmp = 0.3;
        }
      }

      // Update trail positions
      if (b.trailX && b.trailY) {
        b.trailX.unshift(b.x);
        b.trailY.unshift(b.y);
        if (b.trailX.length > 10) b.trailX.pop();
        if (b.trailY.length > 10) b.trailY.pop();
      }

      // Update charge for prism balls
      if (b.tier >= 12 && b.charge !== undefined) {
        b.charge = Math.min(1, b.charge + dt * 0.5);
        b.hueShift = (b.hueShift || 0) + dt * 80;
      }

      // Mood timer
      if ((b.moodTimer ?? 0) > 0) {
        b.moodTimer = (b.moodTimer ?? 0) - dt;
        if ((b.moodTimer ?? 0) <= 0) b.mood = "neutral";
      }

      // Wobble animation
      b.wobblePhase = (b.wobblePhase ?? 0) + dt * 8;
      b.wobbleAmp = (b.wobbleAmp ?? 0) * Math.exp(-3 * dt);
    }
  }

  private resolveCollisions(dt: number) {
    const len = this.balls.length;
    const mergesToPerform: Array<{ a: PhysicalBall; b: PhysicalBall }> = [];

    for (let i = 0; i < len; i++) {
      const a = this.balls[i];
      if (a.isMerging) continue;

      for (let j = i + 1; j < len; j++) {
        const b = this.balls[j];
        if (b.isMerging) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distSq = dx * dx + dy * dy;
        const radSum = (a.radius + b.radius) * Math.min(a.spawnScale, b.spawnScale);

        if (distSq < radSum * radSum && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const overlap = radSum - dist;
          const nx = dx / dist;
          const ny = dy / dist;

          // Check identical tier merge (but not for heavy balls or max tier)
          const maxTier = BALL_TIERS.length;
          if (a.tier === b.tier && a.tier < maxTier && !a.isHeavy && !b.isHeavy) {
            mergesToPerform.push({ a, b });
            a.isMerging = true;
            b.isMerging = true;
            continue;
          }

          // Positional separation proportional to inverse masses
          const invMassA = 1 / a.mass;
          const invMassB = 1 / b.mass;
          const totalInvMass = invMassA + invMassB;

          const sepA = (invMassA / totalInvMass) * overlap;
          const sepB = (invMassB / totalInvMass) * overlap;

          a.x -= nx * sepA;
          a.y -= ny * sepA;
          b.x += nx * sepB;
          b.y += ny * sepB;

          // Relative velocity impulse
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;

          if (velAlongNormal < 0) {
            const restitution = (a.elasticity + b.elasticity) * 0.5;
            const jImpulse = -(1 + restitution) * velAlongNormal / totalInvMass;

            const ix = nx * jImpulse;
            const iy = ny * jImpulse;

            a.vx -= ix * invMassA;
            a.vy -= iy * invMassA;
            b.vx += ix * invMassB;
            b.vy += iy * invMassB;

            // Trigger soft-body jiggle deformation on firm impacts
            const impactMagnitude = Math.abs(velAlongNormal);
            if (impactMagnitude > 40) {
              BallAudio.playBounce(Math.min(1, impactMagnitude / 400));
              const jiggleBoost = Math.min(0.5, (impactMagnitude / 500) * 0.45);
              const angle = Math.atan2(ny, nx);

              a.jiggleAmp = Math.min(0.6, a.jiggleAmp + jiggleBoost);
              a.jiggleAngle = angle;
              a.jigglePhase = 0;
              a.wobbleAmp = Math.min(0.4, (a.wobbleAmp ?? 0) + jiggleBoost * 0.5);
              a.squishDirX = nx;
              a.squishDirY = ny;

              b.jiggleAmp = Math.min(0.6, b.jiggleAmp + jiggleBoost);
              b.jiggleAngle = angle + Math.PI;
              b.jigglePhase = 0;
              b.wobbleAmp = Math.min(0.4, (b.wobbleAmp ?? 0) + jiggleBoost * 0.5);
              b.squishDirX = -nx;
              b.squishDirY = -ny;

              // Set mood based on impact
              a.mood = impactMagnitude > 200 ? "excited" : "surprised";
              a.moodTimer = 0.8;
              b.mood = impactMagnitude > 200 ? "excited" : "surprised";
              b.moodTimer = 0.8;

              // Add impact particles
              const impactX = (a.x + b.x) * 0.5;
              const impactY = (a.y + b.y) * 0.5;
              const cfgA = BALL_TIERS[a.tier - 1] || BALL_TIERS[0];
              this.spawnParticles(impactX, impactY, cfgA.color, Math.min(10, Math.floor(impactMagnitude / 40)), "pop");

              // Glancing spin torque
              const tangentX = -ny;
              const tangentY = nx;
              const tangentVel = rvx * tangentX + rvy * tangentY;
              a.vRot += (tangentVel / a.radius) * 0.2;
              b.vRot -= (tangentVel / b.radius) * 0.2;

              // Screen shake for big impacts
              if (impactMagnitude > 300) {
                this.triggerScreenShake(Math.min(6, impactMagnitude / 80), 0.15);
              }
            }
          }
        }
      }
    }

    // Process detected merges
    if (mergesToPerform.length > 0) {
      const now = performance.now();
      if (now - this.lastMergeTime < 1200) {
        this.comboCount++;
        this.chainReactionDepth++;
      } else {
        this.comboCount = 1;
        this.chainReactionDepth = 0;
      }
      this.lastMergeTime = now;

      for (const { a, b } of mergesToPerform) {
        this.executeMerge(a, b, this.comboCount, this.chainReactionDepth > 0);
      }
    }
  }

  private executeMerge(a: PhysicalBall, b: PhysicalBall, combo: number, isChain: boolean) {
    const newTier = a.tier + 1;
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5;

    // Remove merged balls
    this.balls = this.balls.filter((ball) => ball.id !== a.id && ball.id !== b.id);

    // Spawn upgraded ball with a juicy jiggle bounce
    const newBall = this.spawnBall(newTier, mx, my);
    newBall.vy = -180;
    newBall.vx = (Math.random() - 0.5) * 60;
    newBall.jiggleAmp = 0.7;
    newBall.jigglePhase = 0;
    newBall.wobbleAmp = 0.5;
    newBall.charge = 1;
    newBall.mood = "excited";
    newBall.moodTimer = 2.0;
    newBall.spawnScale = 0.3;

    // Visual & audio juice
    const cfg = BALL_TIERS[newTier - 1] || BALL_TIERS[BALL_TIERS.length - 1];

    // MERGE PARTY CELEBRATION!
    const isBigMerge = newTier >= 7;
    const isHugeMerge = newTier >= 11;
    const isMaxTier = newTier >= BALL_TIERS.length;

    // Massive particle explosion
    const particleCount = 25 + newTier * 4 + combo * 8 + (isChain ? 20 : 0);
    this.spawnParticles(mx, my, cfg.color, particleCount, "merge");
    this.spawnSparkleParticles(mx, my, cfg.highlightColor, 20 + newTier * 2 + combo * 3);
    this.spawnConfetti(mx, my, 15 + newTier * 2 + combo * 3);

    // Screen shake based on tier
    if (isMaxTier) {
      this.triggerScreenShake(20, 0.8);
      this.celebrationTimer = 2.0;
      this.isCelebrating = true;
    } else if (isHugeMerge) {
      this.triggerScreenShake(15, 0.6);
      this.celebrationTimer = 1.5;
      this.isCelebrating = true;
    } else if (isBigMerge) {
      this.triggerScreenShake(10, 0.4);
      this.celebrationTimer = 1.0;
      this.isCelebrating = true;
    } else if (combo > 1) {
      this.triggerScreenShake(5 + combo, 0.25);
    } else {
      this.triggerScreenShake(3, 0.15);
    }

    // Make all nearby balls celebrate
    for (const ball of this.balls) {
      const dist = Math.sqrt((ball.x - mx) ** 2 + (ball.y - my) ** 2);
      if (dist < 200) {
        ball.jiggleAmp = Math.min(0.6, ball.jiggleAmp + 0.25);
        ball.wobbleAmp = Math.min(0.4, (ball.wobbleAmp ?? 0) + 0.2);
        ball.mood = "happy";
        ball.moodTimer = 1.5;
      }
    }

    BallAudio.playMergePop(newTier, combo);

    if (combo > 1 || isChain) {
      BallAudio.playComboFanfare(combo);
    }

    if (isBigMerge || isHugeMerge || isMaxTier) {
      BallAudio.playTierUnlocked(newTier);
    }

    const comboBonus = combo > 1 ? ` ${combo}x COMBO!` : "";
    const chainBonus = isChain ? " CHAIN!" : "";
    this.spawnFloatingText(`+${cfg.score * combo}${comboBonus}${chainBonus}`, mx, my - 20, cfg.color, "score", 1.2);

    if (combo > 1) {
      this.spawnFloatingText(`${combo}x COMBO!`, mx, my + 15, "#facc15", "combo", 1.1);
    }
    if (isChain) {
      this.spawnFloatingText(`CHAIN x${this.chainReactionDepth + 1}!`, mx, my + 40, "#ec4899", "combo", 1.0);
    }

    // Special effects for high tier merges
    if (newTier >= 7) {
      this.spawnFloatingText(cfg.label || `TIER ${newTier}`, mx, my + (isChain ? 60 : 45), "#f8fafc", "tier", 1.3);
      this.onTierUnlock?.(newTier);
    }

    // Queue merge event for UI
    this.mergeQueue.push({
      tier: newTier,
      x: mx,
      y: my,
      combo,
      isChain,
      chainDepth: this.chainReactionDepth,
    });
  }

  private constrainWalls() {
    const { centerX, topY, topWidth, bottomWidth, height } = this.bounds;
    const bottomY = topY + height;

    const leftTopX = centerX - topWidth * 0.5;
    const rightTopX = centerX + topWidth * 0.5;
    const leftBottomX = centerX - bottomWidth * 0.5;
    const rightBottomX = centerX + bottomWidth * 0.5;

    for (const b of this.balls) {
      if (b.isMerging) continue;
      const r = b.radius * b.spawnScale;

      // 1. Bottom Floor
      if (b.y + r > bottomY) {
        b.y = bottomY - r;
        if (b.vy > 0) {
          if (b.vy > 50) {
            BallAudio.playBounce(Math.min(1, b.vy / 400));
            const jiggleBoost = Math.min(0.5, (b.vy / 450) * 0.4);
            b.jiggleAmp = Math.min(0.55, b.jiggleAmp + jiggleBoost);
            b.jiggleAngle = Math.PI * 0.5;
            b.jigglePhase = 0;
            b.wobbleAmp = Math.min(0.4, (b.wobbleAmp ?? 0) + jiggleBoost * 0.5);
            // Floor impact particles
            const cfg = BALL_TIERS[b.tier - 1] || BALL_TIERS[0];
            this.spawnParticles(b.x, bottomY, cfg.color, 8, "pop");
          }
          b.vy = -b.vy * b.elasticity;
          b.vx *= 0.85; // ground friction
          b.vRot *= 0.9;
        }
      }

      // 2. Left Sloped Wall
      const tLeft = Math.max(0, Math.min(1, (b.y - topY) / height));
      const curLeftX = leftTopX + (leftBottomX - leftTopX) * tLeft;
      if (b.x - r < curLeftX) {
        b.x = curLeftX + r;
        if (b.vx < 0) {
          if (Math.abs(b.vx) > 50) {
            b.jiggleAmp = Math.min(0.5, b.jiggleAmp + 0.3);
            b.jiggleAngle = 0;
            b.jigglePhase = 0;
            b.wobbleAmp = 0.25;
            // Wall impact particles
            const cfg = BALL_TIERS[b.tier - 1] || BALL_TIERS[0];
            this.spawnParticles(curLeftX, b.y, cfg.color, 5, "pop");
          }
          b.vx = -b.vx * b.elasticity;
          b.vy *= 0.92;
          b.vRot *= 0.95;
        }
      }

      // 3. Right Sloped Wall
      const tRight = Math.max(0, Math.min(1, (b.y - topY) / height));
      const curRightX = rightTopX + (rightBottomX - rightTopX) * tRight;
      if (b.x + r > curRightX) {
        b.x = curRightX - r;
        if (b.vx > 0) {
          if (Math.abs(b.vx) > 50) {
            b.jiggleAmp = Math.min(0.5, b.jiggleAmp + 0.3);
            b.jiggleAngle = Math.PI;
            b.jigglePhase = 0;
            b.wobbleAmp = 0.25;
            // Wall impact particles
            const cfg = BALL_TIERS[b.tier - 1] || BALL_TIERS[0];
            this.spawnParticles(curRightX, b.y, cfg.color, 5, "pop");
          }
          b.vx = -b.vx * b.elasticity;
          b.vy *= 0.92;
          b.vRot *= 0.95;
        }
      }
    }
  }

  private updateJuiceAndExpressions(dt: number, cursorX: number, cursorY: number) {
    for (const b of this.balls) {
      // 1. Damped Jiggle Soft-Body Oscillations (enhanced with squish direction)
      b.jigglePhase += b.jiggleFreq * dt;
      b.jiggleAmp *= Math.exp(-5.0 * dt);
      if (b.jiggleAmp < 0.005) b.jiggleAmp = 0;

      // 2. Dynamic squash/stretch based on velocity
      const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      if (speed > 100) {
        const stretchFactor = Math.min(0.15, speed / 2000);
        const angle = Math.atan2(b.vy, b.vx);
        b.squashX = 1 - stretchFactor;
        b.squashY = 1 + stretchFactor * 0.5;
        // Rotate squash to align with velocity
        b.jiggleAngle = angle;
      } else {
        b.squashX += (1 - b.squashX) * dt * 8;
        b.squashY += (1 - b.squashY) * dt * 8;
      }

      // 3. Dynamic Cartoon Eye Tracking with natural inertia
      const dx = cursorX - b.x;
      const dy = cursorY - b.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const targetLookX = (dx / dist) * 0.5;
      const targetLookY = (dy / dist) * 0.5;

      b.eyeLookX += (targetLookX - b.eyeLookX) * Math.min(1, dt * 12);
      b.eyeLookY += (targetLookY - b.eyeLookY) * Math.min(1, dt * 12);

      // Eye lag for natural spring follow
      b.eyeLagX += (b.eyeLookX - b.eyeLagX) * Math.min(1, dt * 8);
      b.eyeLagY += (b.eyeLookY - b.eyeLagY) * Math.min(1, dt * 8);

      // Blinking animation with mood influence
      b.blinkTimer -= dt;
      const blinkInterval = b.mood === "sleepy" ? 6 : b.mood === "excited" ? 1.5 : 3;
      const blinkDuration = b.mood === "excited" ? 0.08 : 0.14;
      if (b.blinkTimer <= 0) {
        if (!b.isBlinking) {
          b.isBlinking = true;
          b.blinkTimer = blinkDuration;
        } else {
          b.isBlinking = false;
          b.blinkTimer = Math.random() * blinkInterval + blinkInterval * 0.5;
        }
      }

      // Mood-based expressions
      if (b.mood === "happy" && Math.random() < dt * 0.5) {
        // Happy balls occasionally look at each other
      }
    }

    // 4. Update Particles with enhanced physics
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }

      const lifeRatio = p.life / p.maxLife;

      // Different physics per particle type
      if (p.type === "sparkle") {
        p.vy += 80 * dt; // Float up slowly
        p.vx *= 0.97;
        p.vy *= 0.97;
        if (p.rotation !== undefined && p.vRot !== undefined) {
          p.rotation += p.vRot * dt;
        }
      } else if (p.type === "trail") {
        p.vy += 150 * dt;
        p.vx *= 0.93;
        p.vy *= 0.93;
      } else if (p.type === "quake") {
        p.vy += 250 * dt;
        p.vx *= 0.95;
        p.vy *= 0.95;
      } else if (p.type === "merge") {
        p.vy += 150 * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;
        // Merge particles expand
        p.size *= 1 + dt * 0.5;
      } else if (p.type === "confetti") {
        // Confetti flutters down
        p.vy += 400 * dt;
        p.vx += Math.sin(p.life * 10) * 50 * dt;
        p.vx *= 0.99;
        p.vy *= 0.995;
        if (p.rotation !== undefined && p.vRot !== undefined) {
          p.rotation += p.vRot * dt;
        }
      } else {
        p.vy += 350 * dt;
        p.vx *= 0.97;
        p.vy *= 0.97;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha = 1 - lifeRatio;
    }

    // 5. Update Floating Texts
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.vy *= 0.98; // gradual slowdown
      ft.alpha -= dt * 0.8;
      ft.scale = Math.min(1.3, ft.scale + dt * 0.5);
      if (ft.alpha <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }

    // 6. Update celebration timer
    if (this.celebrationTimer > 0) {
      this.celebrationTimer -= dt;
      if (this.celebrationTimer <= 0) {
        this.isCelebrating = false;
      }
    }
  }

  private checkDangerLine(dt: number) {
    let hasOverflow = false;
    for (const b of this.balls) {
      if (b.isMerging || b.spawnScale < 0.9) continue;
      // If the ball has settled above danger line
      if (b.y - b.radius < this.bounds.dangerLineY && Math.abs(b.vy) < 80) {
        hasOverflow = true;
        // Make overflow balls nervous
        b.mood = "surprised";
        b.moodTimer = 0.5;
        break;
      }
    }

    if (hasOverflow) {
      this.dangerTimer += dt;
      if (this.dangerTimer >= 3.0) {
        this.onGameOver?.();
      }
    } else {
      this.dangerTimer = Math.max(0, this.dangerTimer - dt * 2);
    }
  }

  getScreenShakeOffset(): { x: number; y: number } {
    if (this.screenShake.intensity <= 0) return { x: 0, y: 0 };
    const progress = this.screenShake.elapsed / this.screenShake.duration;
    const currentIntensity = this.screenShake.intensity * (1 - progress * 0.5);
    return {
      x: (Math.random() - 0.5) * currentIntensity * 2,
      y: (Math.random() - 0.5) * currentIntensity * 2,
    };
  }

  isInCelebration(): boolean {
    return this.isCelebrating;
  }
}