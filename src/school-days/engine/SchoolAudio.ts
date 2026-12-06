/**
 * Synthesized Web Audio sound effects for School Days – The Pen Games 3D.
 * Produces nostalgic classroom sounds: school bell, plastic pen clack,
 * desk wood knock, paper scribble, cap flick, and victory chimes.
 */

const STORAGE_MUTED = 'schoolDays.sfxMuted';

let ctx: AudioContext | null = null;
let muted = false;

try {
  muted = localStorage.getItem(STORAGE_MUTED) === 'true';
} catch {
  // Ignore storage restrictions
}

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

export const SchoolAudio = {
  isMuted(): boolean {
    return muted;
  },

  setMuted(next: boolean): void {
    muted = next;
    try {
      localStorage.setItem(STORAGE_MUTED, String(next));
    } catch {
      // Ignore
    }
  },

  unlock(): void {
    getCtx();
  },

  playHover(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1100, t);
    osc.frequency.exponentialRampToValueAtTime(720, t + 0.03);
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.04);
  },

  playSelect(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.setValueAtTime(780, t + 0.05);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.15);
  },

  playFlick(power = 0.7): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'triangle';
    const base = 180 + power * 180;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(75, t + 0.09);
    g.gain.setValueAtTime(0.14 * Math.max(0.4, power), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.11);
  },

  playPenClack(intensity = 0.8): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    const vol = Math.min(1, Math.max(0.15, intensity)) * 0.22;

    // Sharp plastic transient
    const osc1 = c.createOscillator();
    const g1 = c.createGain();
    osc1.type = 'square';
    osc1.frequency.setValueAtTime(1450 + Math.random() * 250, t);
    osc1.frequency.exponentialRampToValueAtTime(320, t + 0.045);
    g1.gain.setValueAtTime(vol, t);
    g1.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc1.connect(g1);
    g1.connect(c.destination);
    osc1.start(t);
    osc1.stop(t + 0.055);

    // Desk resonance knock
    const osc2 = c.createOscillator();
    const g2 = c.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(210, t);
    osc2.frequency.exponentialRampToValueAtTime(85, t + 0.06);
    g2.gain.setValueAtTime(vol * 0.65, t);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    osc2.connect(g2);
    g2.connect(c.destination);
    osc2.start(t);
    osc2.stop(t + 0.07);
  },

  playDeskDrop(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    [0, 0.09, 0.16].forEach((offset, idx) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280 - idx * 45, t + offset);
      osc.frequency.exponentialRampToValueAtTime(90, t + offset + 0.06);
      g.gain.setValueAtTime(0.16 / (idx + 1), t + offset);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.065);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t + offset);
      osc.stop(t + offset + 0.07);
    });
  },

  playScribble(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    const bufferSize = Math.floor(c.sampleRate * 0.11);
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }
    const noise = c.createBufferSource();
    noise.buffer = buffer;

    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, t);
    filter.Q.setValueAtTime(2.5, t);

    const g = c.createGain();
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

    noise.connect(filter);
    filter.connect(g);
    g.connect(c.destination);
    noise.start(t);
  },

  playCapBounce(intensity = 0.6): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620 + Math.random() * 140, t);
    osc.frequency.exponentialRampToValueAtTime(260, t + 0.04);
    g.gain.setValueAtTime(0.1 * Math.min(1, intensity), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.05);
  },

  playBoxClaim(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.05);
      g.gain.setValueAtTime(0.09, t + i * 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.05 + 0.16);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t + i * 0.05);
      osc.stop(t + i * 0.05 + 0.17);
    });
  },

  playSchoolBell(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    // Nostalgic dual-tone classroom bell ring
    for (let i = 0; i < 6; i++) {
      const offset = i * 0.055;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i % 2 === 0 ? 1567.98 : 1760, t + offset);
      g.gain.setValueAtTime(0.08, t + offset);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.12);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t + offset);
      osc.stop(t + offset + 0.13);
    }
  },

  playVictory(): void {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    const t = c.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.085);
      g.gain.setValueAtTime(0.11, t + i * 0.085);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.085 + 0.35);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t + i * 0.085);
      osc.stop(t + i * 0.085 + 0.36);
    });
  },
};
