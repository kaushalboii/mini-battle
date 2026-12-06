/**
 * Synthesized storm, lighthouse beam burn, deflection tink, Kraken roar,
 * glass shatter, and dawn chord audio for Last Light.
 */
let ctx: AudioContext | null = null;
let muted = false;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) ctx = new AudioCtx();
  }
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

export const LastLightAudio = {
  isMuted(): boolean {
    return muted;
  },

  setMuted(next: boolean): void {
    muted = next;
  },

  unlock(): void {
    getCtx();
  },

  playThump(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.14);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.16);
  },

  playBurnTick(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135 + Math.random() * 65, t);
    g.gain.setValueAtTime(0.022, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.085);
  },

  playTink(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1650 + Math.random() * 240, t);
    osc.frequency.exponentialRampToValueAtTime(920, t + 0.09);
    g.gain.setValueAtTime(0.075, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  },

  playCreatureBanish(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.18);
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  },

  playGlassShatter(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    [980, 1420, 660].forEach((freq, i) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t + i * 0.025);
      osc.frequency.exponentialRampToValueAtTime(220, t + i * 0.025 + 0.12);
      g.gain.setValueAtTime(0.09, t + i * 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.025 + 0.13);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t + i * 0.025);
      osc.stop(t + i * 0.025 + 0.14);
    });
  },

  playFlotsamBreak(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    [330, 495, 660, 880].forEach((f, i) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.045);
      g.gain.setValueAtTime(0.085, t + i * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.045 + 0.2);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t + i * 0.045);
      osc.stop(t + i * 0.045 + 0.21);
    });
  },

  playUpgrade(): void {
    this.playFlotsamBreak();
  },

  playViewSwitch(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.linearRampToValueAtTime(480, t + 0.16);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.18);
  },

  playRoar(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(92, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.65);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.68);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.7);
  },

  playDawnChord(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    [261.63, 329.63, 392.0, 523.25].forEach((f, i) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + i * 0.08);
      g.gain.setValueAtTime(0.08, t + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 0.9);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t + i * 0.08);
      osc.stop(t + i * 0.08 + 0.95);
    });
  },

  playVictory(): void {
    this.playDawnChord();
  },
};
