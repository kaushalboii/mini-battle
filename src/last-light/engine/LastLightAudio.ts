/**
 * Synthesized storm, lighthouse beam burn, creature scorch, glass shatter,
 * and dawn fanfare audio for Last Light 3D.
 */
let ctx: AudioContext | null = null;
let muted = false;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

  playBurnTick(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140 + Math.random() * 60, t);
    g.gain.setValueAtTime(0.025, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.085);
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
    osc.frequency.exponentialRampToValueAtTime(160, t + 0.16);
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.18);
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

  playUpgrade(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.06);
      g.gain.setValueAtTime(0.09, t + i * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.06 + 0.22);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t + i * 0.06);
      osc.stop(t + i * 0.06 + 0.23);
    });
  },

  playViewSwitch(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, t);
    osc.frequency.linearRampToValueAtTime(460, t + 0.14);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.16);
  },

  playVictory(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + i * 0.11);
      g.gain.setValueAtTime(0.11, t + i * 0.11);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.11 + 0.45);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t + i * 0.11);
      osc.stop(t + i * 0.11 + 0.46);
    });
  },
};
