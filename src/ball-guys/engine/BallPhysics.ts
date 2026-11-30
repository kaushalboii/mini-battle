import { BALL_TIERS, type PhysicalBall, type ParticleEffect, type FloatingText } from "./BallTypes";
import { BallAudio } from "./BallAudio";

export interface ContainerBounds {
  topWidth: number;
  bottomWidth: number;
  height: number;
  centerX: number;
  topY: number;
  dangerLineY: number;
}

export class BallPhysicsWorld {
  balls: PhysicalBall[] = [];
  particles: ParticleEffect[] = [];
  floatingTexts: FloatingText[] = [];

  bounds: ContainerBounds = {
    topWidth: 350,
    bottomWidth: 290,
    height: 460,
    centerX: 200,
    topY: 100,
    dangerLineY: 170,
  };

  gravity = 1450;
  private nextId = 1;
  private textSeq = 1;

  onMerge?: (tier: number, x: number, y: number, comboCount: number) => void;
  onGameOver?: () => void;

  dangerTimer = 0; // Counts seconds with balls above danger line
  private comboCount = 0;
  private lastMergeTime = 0;

  constructor() {}

  reset() {
    this.balls = [];
    this.particles = [];
    this.floatingTexts = [];
    this.dangerTimer = 0;
    this.comboCount = 0;
    this.lastMergeTime = 0;
  }

  resize(centerX: number, topY: number, topWidth = 350, bottomWidth = 290, height = 460) {
    this.bounds.centerX = centerX;
    this.bounds.topY = topY;
    this.bounds.topWidth = topWidth;
    this.bounds.bottomWidth = bottomWidth;
    this.bounds.height = height;
    this.bounds.dangerLineY = topY + 70;
  }

  spawnBall(tier: number, x: number, y: number, isHeavy = false): PhysicalBall {
    const cfg = BALL_TIERS[Math.min(tier - 1, BALL_TIERS.length - 1)];
    const ball: PhysicalBall = {
      id: `b-${this.nextId++}`,
      tier,
      x,
      y,
      vx: 0,
      vy: 60,
      radius: isHeavy ? 38 : cfg.radius,
      mass: isHeavy ? 15 : Math.PI * cfg.radius * cfg.radius * 0.0018,
      elasticity: isHeavy ? 0.15 : 0.28,
      rotation: 0,
      vRot: (Math.random() - 0.5) * 1.5,
      squashX: 1,
      squashY: 1,
      squashVx: 0,
      squashVy: 0,
      isMerging: false,
      spawnScale: 0.15,
      eyeLookX: 0,
      eyeLookY: 0,
      blinkTimer: Math.random() * 4 + 2,
      isHeavy,
    };
    this.balls.push(ball);
    return ball;
  }

  spawnParticles(x: number, y: number, color: string, count = 16) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 70 + Math.random() * 210;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        color,
        size: 3 + Math.random() * 4,
        alpha: 1,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
      });
    }
  }

  spawnFloatingText(text: string, x: number, y: number, color = "#fde047") {
    this.floatingTexts.push({
      id: `ft-${this.textSeq++}`,
      text,
      x,
      y,
      color,
      alpha: 1,
      scale: 1,
      vy: -55,
    });
  }

  /**
   * Quake / Jar Shaker ability
   */
  applyQuake(impulseX = 0) {
    BallAudio.playQuake();
    for (const b of this.balls) {
      b.vy -= 180 + Math.random() * 120;
      b.vx += (impulseX !== 0 ? impulseX : (Math.random() - 0.5) * 220);
      b.vRot += (Math.random() - 0.5) * 3;
      b.squashVy -= 0.6;
    }
  }

  update(dt: number, cursorX: number, cursorY: number) {
    // Sub-stepping for physics stability (prevents circle tunneling)
    const substeps = 4;
    const subDt = dt / substeps;

    for (let s = 0; s < substeps; s++) {
      this.integrate(subDt);
      this.resolveCollisions(subDt);
      this.constrainWalls();
    }

    this.updateJuiceAndExpressions(dt, cursorX, cursorY);
    this.checkDangerLine(dt);
  }

  private integrate(dt: number) {
    for (const b of this.balls) {
      if (b.isMerging) continue;

      // Gravity
      b.vy += this.gravity * dt;

      // Air resistance
      b.vx *= 0.998;
      b.vy *= 0.999;
      b.vRot *= 0.995;

      // Position update
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rotation += b.vRot * dt;

      // Spawn pop-in scale
      if (b.spawnScale < 1) {
        b.spawnScale = Math.min(1, b.spawnScale + dt * 6.5);
      }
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

          // Check identical tier merge
          if (a.tier === b.tier && a.tier < BALL_TIERS.length && !a.isHeavy && !b.isHeavy) {
            mergesToPerform.push({ a, b });
            a.isMerging = true;
            b.isMerging = true;
            continue;
          }

          // Positional correction based on inverse masses
          const invMassA = 1 / a.mass;
          const invMassB = 1 / b.mass;
          const totalInvMass = invMassA + invMassB;

          const sepA = (invMassA / totalInvMass) * overlap;
          const sepB = (invMassB / totalInvMass) * overlap;

          a.x -= nx * sepA;
          a.y -= ny * sepA;
          b.x += nx * sepB;
          b.y += ny * sepB;

          // Velocity impulse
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

            // Soft-body squish trigger on firm impacts
            const impactMagnitude = Math.abs(velAlongNormal);
            if (impactMagnitude > 75) {
              BallAudio.playBounce(Math.min(1, impactMagnitude / 400));
              const squishFactor = Math.min(0.22, impactMagnitude * 0.00035);
              a.squashVx -= squishFactor * 8;
              b.squashVx -= squishFactor * 8;
            }
          }
        }
      }
    }

    // Process detected merges
    if (mergesToPerform.length > 0) {
      const now = performance.now();
      if (now - this.lastMergeTime < 1400) {
        this.comboCount++;
      } else {
        this.comboCount = 1;
      }
      this.lastMergeTime = now;

      for (const { a, b } of mergesToPerform) {
        this.executeMerge(a, b, this.comboCount);
      }
    }
  }

  private executeMerge(a: PhysicalBall, b: PhysicalBall, combo: number) {
    const newTier = a.tier + 1;
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5;

    // Remove merged balls
    this.balls = this.balls.filter((ball) => ball.id !== a.id && ball.id !== b.id);

    // Spawn upgraded ball
    const newBall = this.spawnBall(newTier, mx, my);
    newBall.vy = -75; // slight pop upwards
    newBall.squashVx = -0.3;

    // Visual & audio juice
    const cfg = BALL_TIERS[newTier - 1] || BALL_TIERS[BALL_TIERS.length - 1];
    this.spawnParticles(mx, my, cfg.color, 18 + newTier * 2);
    BallAudio.playMergePop(newTier, combo);

    const comboBonus = combo > 1 ? ` (${combo}x Combo!)` : "";
    this.spawnFloatingText(`+${cfg.score * combo}${comboBonus}`, mx, my - 15, cfg.color);

    this.onMerge?.(newTier, mx, my, combo);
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
          if (b.vy > 80) BallAudio.playBounce(Math.min(1, b.vy / 400));
          b.vy = -b.vy * b.elasticity;
          b.vx *= 0.88; // ground friction
        }
      }

      // 2. Left Sloped Wall
      const tLeft = Math.max(0, Math.min(1, (b.y - topY) / height));
      const curLeftX = leftTopX + (leftBottomX - leftTopX) * tLeft;
      if (b.x - r < curLeftX) {
        b.x = curLeftX + r;
        if (b.vx < 0) {
          b.vx = -b.vx * b.elasticity;
        }
      }

      // 3. Right Sloped Wall
      const tRight = Math.max(0, Math.min(1, (b.y - topY) / height));
      const curRightX = rightTopX + (rightBottomX - rightTopX) * tRight;
      if (b.x + r > curRightX) {
        b.x = curRightX - r;
        if (b.vx > 0) {
          b.vx = -b.vx * b.elasticity;
        }
      }
    }
  }

  private updateJuiceAndExpressions(dt: number, cursorX: number, cursorY: number) {
    // 1. Squash & Stretch Spring
    for (const b of this.balls) {
      const k = 160; // spring tension
      const d = 11;  // damping
      const ax = -k * (b.squashX - 1) - d * b.squashVx;
      b.squashVx += ax * dt;
      b.squashX += b.squashVx * dt;
      b.squashY = 1 / Math.max(0.4, b.squashX); // preserve area

      // 2. Dynamic Cartoon Eye Tracking
      const dx = cursorX - b.x;
      const dy = cursorY - b.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const targetLookX = (dx / dist) * 0.45;
      const targetLookY = (dy / dist) * 0.45;

      b.eyeLookX += (targetLookX - b.eyeLookX) * Math.min(1, dt * 8);
      b.eyeLookY += (targetLookY - b.eyeLookY) * Math.min(1, dt * 8);

      // Blinking
      b.blinkTimer -= dt;
      if (b.blinkTimer <= 0) {
        b.blinkTimer = Math.random() * 4 + 2.5;
      }
    }

    // 3. Update Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += 350 * dt; // gravity on particles
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha = 1 - p.life / p.maxLife;
    }

    // 4. Update Floating Texts
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.alpha -= dt * 1.1;
      ft.scale = Math.min(1.3, ft.scale + dt * 0.6);
      if (ft.alpha <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  private checkDangerLine(dt: number) {
    let hasOverflow = false;
    for (const b of this.balls) {
      if (b.isMerging || b.spawnScale < 0.95) continue;
      // If the ball has settled above danger line
      if (b.y - b.radius < this.bounds.dangerLineY && Math.abs(b.vy) < 65) {
        hasOverflow = true;
        break;
      }
    }

    if (hasOverflow) {
      this.dangerTimer += dt;
      if (this.dangerTimer >= 3.0) {
        this.onGameOver?.();
      }
    } else {
      this.dangerTimer = Math.max(0, this.dangerTimer - dt * 1.5);
    }
  }
}
