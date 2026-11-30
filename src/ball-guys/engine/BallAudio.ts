/**
 * Procedural Web Audio synthesizer for Ball Guys.
 * Generates juicy pop chords, bouncy squishes, mechanical claw sounds, and combo fanfares.
 */
class BallAudioEngine {
  private ctx: AudioContext | null = null;
  private isMuted = false;
  private masterGain: GainNode | null = null;

  private getContext(): AudioContext | null {
    if (this.isMuted) return null;
    if (typeof window === "undefined") return null;

    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.connect(this.ctx.destination);
        this.masterGain.gain.value = 0.7;
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted: boolean) {
    this.isMuted = muted;
  }

  toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    return this.isMuted;
  }

  getIsMuted(): boolean {
    return this.isMuted;
  }

  setVolume(vol: number) {
    if (this.masterGain) {
      this.masterGain.gain.value = Math.max(0, Math.min(1, vol));
    }
  }

  /**
   * Ascending pentatonic pop sound based on the merged ball tier
   */
  playMergePop(tier: number, comboCount = 1) {
    const ctx = this.getContext();
    if (!ctx) return;

    // Musical scale (C pentatonic: C4, D4, E4, G4, A4, C5, D5, E5, G5, A5, C6)
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const baseFreq = scale[Math.min(tier - 1, scale.length - 1)] || 300;
    const freq = baseFreq * (1 + (comboCount - 1) * 0.08);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    const now = ctx.currentTime;

    // Bubbly pitch sweep (starts higher, drops slightly then pops)
    osc.frequency.setValueAtTime(freq * 1.4, now);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.06);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.masterGain!);

    osc.start(now);
    osc.stop(now + 0.19);

    // Harmonic sparkle overlay for higher tiers / combos
    if (tier >= 4 || comboCount > 1) {
      const spark = ctx.createOscillator();
      const sparkGain = ctx.createGain();
      spark.type = "triangle";
      spark.frequency.setValueAtTime(freq * 2, now);
      sparkGain.gain.setValueAtTime(0.1, now);
      sparkGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      spark.connect(sparkGain);
      sparkGain.connect(this.masterGain!);
      spark.start(now);
      spark.stop(now + 0.23);
    }

    // Epic tier: add chord
    if (tier >= 7) {
      const chordNotes = [freq, freq * 1.25, freq * 1.5, freq * 2];
      chordNotes.forEach((noteFreq, i) => {
        const chordOsc = ctx.createOscillator();
        const chordGain = ctx.createGain();
        chordOsc.type = i === 0 ? "sine" : "triangle";
        chordOsc.frequency.setValueAtTime(noteFreq, now + i * 0.02);
        chordGain.gain.setValueAtTime(0.08, now + i * 0.02);
        chordGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3 + i * 0.05);
        chordOsc.connect(chordGain);
        chordGain.connect(this.masterGain!);
        chordOsc.start(now + i * 0.02);
        chordOsc.stop(now + 0.35 + i * 0.05);
      });
    }
  }

  /**
   * Soft squish / bounce impact against walls or other balls
   */
  playBounce(intensity = 0.5) {
    const ctx = this.getContext();
    if (!ctx || intensity < 0.12) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;

    const vol = Math.min(0.18, intensity * 0.15);
    osc.type = "sine";
    osc.frequency.setValueAtTime(140 + intensity * 60, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.08);

    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.masterGain!);

    osc.start(now);
    osc.stop(now + 0.1);
  }

  /**
   * Claw release click
   */
  playDrop() {
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.07);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.09);
  }

  /**
   * Quake / Jar Shaker Nudge
   */
  playQuake() {
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(80, now);
    osc.frequency.linearRampToValueAtTime(40, now + 0.25);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.29);
  }

  /**
   * Heavy Iron Ball impact
   */
  playHeavyImpact() {
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(50, now + 0.35);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.4);
  }

  /**
   * Ability wheel tick
   */
  playWheelTick() {
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "square";
    osc.frequency.setValueAtTime(880, now);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.04);
  }

  /**
   * New: Ability activation sound
   */
  playAbilityActivate(ability: "quake" | "heavy" | "twin" | "laser" | "shockwave" | "gravity") {
    const ctx = this.getContext();
    const masterGain = this.masterGain;
    if (!ctx || !masterGain) return;

    const now = ctx.currentTime;

    switch (ability) {
      case "quake":
        this.playQuake();
        break;
      case "heavy": {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(400, now);
        osc.frequency.exponentialRampToValueAtTime(150, now + 0.15);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.22);
        break;
      }
      case "twin": {
        // Two quick notes
        [880, 1100].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now + i * 0.05);
          gain.gain.setValueAtTime(0.12, now + i * 0.05);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1 + i * 0.05);
          osc.connect(gain);
          gain.connect(masterGain);
          osc.start(now + i * 0.05);
          osc.stop(now + 0.12 + i * 0.05);
        });
        break;
      }
      case "laser": {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(1200, now);
        osc.frequency.exponentialRampToValueAtTime(600, now + 0.1);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.13);
        break;
      }
      case "shockwave": {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(100, now);
        osc.frequency.exponentialRampToValueAtTime(400, now + 0.1);
        osc.frequency.exponentialRampToValueAtTime(60, now + 0.3);
        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.38);
        break;
      }
      case "gravity": {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(200, now);
        osc.frequency.exponentialRampToValueAtTime(50, now + 0.5);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.6);
        break;
      }
    }
  }

  /**
   * New: Combo fanfare
   */
  playComboFanfare(comboCount: number) {
    const ctx = this.getContext();
    const masterGain = this.masterGain;
    if (!ctx || !masterGain || comboCount < 2) return;

    const now = ctx.currentTime;
    const baseFreq = 523.25; // C5

    // Play a quick ascending arpeggio
    const notes = [baseFreq, baseFreq * 1.25, baseFreq * 1.5, baseFreq * 2];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(freq, now + i * 0.04);
      gain.gain.setValueAtTime(0.1, now + i * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2 + i * 0.04);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now + i * 0.04);
      osc.stop(now + 0.25 + i * 0.04);
    });
  }

  /**
   * New: Tier unlocked fanfare
   */
  playTierUnlocked(tier: number) {
    const ctx = this.getContext();
    const masterGain = this.masterGain;
    if (!ctx || !masterGain) return;

    const now = ctx.currentTime;
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const freq = scale[Math.min(tier - 1, scale.length - 1)];

    // Major chord: root, major third, perfect fifth, octave
    const chord = [freq, freq * 1.25, freq * 1.5, freq * 2];
    chord.forEach((noteFreq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i < 2 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(noteFreq, now + i * 0.03);
      gain.gain.setValueAtTime(0.12, now + i * 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4 + i * 0.05);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now + i * 0.03);
      osc.stop(now + 0.5 + i * 0.05);
    });
  }
}

export const BallAudio = new BallAudioEngine();