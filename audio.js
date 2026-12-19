// Gentle Web Audio API Synthesizer for 3RDCLIPS — Color Gravity Puzzle
// No external assets, soft anime chimes & electronic lo-fi loop

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.enabled = true;
    this.bgmPlaying = false;
    this.bgmTimer = null;
    this.stepIndex = 0;

    // Gentle Japanese-inspired pentatonic / major-7th progression (Hz)
    // Fmaj7 -> G6 -> Em7 -> Am7
    this.chords = [
      [174.61, 220.00, 261.63, 329.63], // Fmaj7
      [196.00, 246.94, 293.66, 329.63], // G6
      [164.81, 196.00, 246.94, 293.66], // Em7
      [220.00, 261.63, 329.63, 392.00]  // Am7
    ];
    this.melody = [
      523.25, 659.25, 587.33, 440.00,
      523.25, 659.25, 783.99, 659.25,
      587.33, 523.25, 493.88, 392.00,
      440.00, 523.25, 659.25, 523.25
    ];
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") {
        this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.enabled ? 0.55 : 0;

    // Gentle lowpass filter to keep everything warm and non-harsh
    const masterFilter = this.ctx.createBiquadFilter();
    masterFilter.type = "lowpass";
    masterFilter.frequency.value = 3400;
    masterFilter.Q.value = 0.7;

    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = 0.28;

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.65;

    this.bgmGain.connect(masterFilter);
    this.sfxGain.connect(masterFilter);
    masterFilter.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    try {
      if (typeof this.ctx.createMediaStreamDestination === "function") {
        this.streamDest = this.ctx.createMediaStreamDestination();
        this.masterGain.connect(this.streamDest);
      }
    } catch (e) {
      this.streamDest = null;
    }
  }

  setPaused(paused) {
    if (!this.ctx) return;
    if (paused && this.ctx.state === "running") {
      this.ctx.suspend().catch(() => {});
    } else if (!paused && this.enabled && this.bgmPlaying && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  getAudioStream() {
    this.init();
    return this.streamDest ? this.streamDest.stream : null;
  }

  setEnabled(val) {
    this.enabled = val;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(val ? 0.55 : 0, this.ctx.currentTime, 0.05);
    }
  }

  toggle() {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  startBGM() {
    this.init();
    if (!this.ctx || this.bgmPlaying) return;
    this.bgmPlaying = true;
    this.stepIndex = 0;

    const tick = () => {
      if (!this.bgmPlaying) return;
      if (this.enabled && this.ctx.state === "running") {
        this._playBGMStep(this.stepIndex);
      }
      this.stepIndex = (this.stepIndex + 1) % 16;
      this.bgmTimer = setTimeout(tick, 340); // ~88 BPM eighth-notes
    };
    tick();
  }

  stopBGM() {
    this.bgmPlaying = false;
    if (this.bgmTimer) {
      clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  _playBGMStep(step) {
    const now = this.ctx.currentTime;

    // Warm pad every 4 steps
    if (step % 4 === 0) {
      const chord = this.chords[Math.floor(step / 4) % this.chords.length];
      chord.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);

        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.06 / (i * 0.3 + 1), now + 0.15);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);

        osc.connect(g);
        g.connect(this.bgmGain);
        osc.start(now);
        osc.stop(now + 1.35);
      });
    }

    // Soft celesta-like bell melody
    if (step % 2 === 0 || step % 4 === 3) {
      const note = this.melody[step % this.melody.length];
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(note, now);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.055, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

      osc.connect(g);
      g.connect(this.bgmGain);
      osc.start(now);
      osc.stop(now + 0.48);
    }
  }

  _playTone(freq, duration, type = "sine", vol = 0.18, delay = 0, slideTo = null) {
    if (!this.enabled || !this.ctx) return;
    if (this.ctx.state === "suspended") this.ctx.resume();

    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
    }

    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(vol, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  playHop() {
    this._playTone(360, 0.11, "sine", 0.14, 0, 520);
  }

  playBlueAttract() {
    // Gentle magnetic rising chime
    this._playTone(440, 0.28, "sine", 0.16, 0, 587.33);
    this._playTone(659.25, 0.32, "triangle", 0.12, 0.06);
  }

  playPinkRepel() {
    // Soft pastel pop + outward chime
    this._playTone(620, 0.22, "triangle", 0.14, 0, 392.00);
    this._playTone(523.25, 0.26, "sine", 0.12, 0.05);
  }

  playYellowRotate() {
    // Sparkling 90-deg rotation arpeggio
    this._playTone(523.25, 0.18, "sine", 0.13, 0.00);
    this._playTone(659.25, 0.18, "sine", 0.13, 0.05);
    this._playTone(783.99, 0.24, "triangle", 0.13, 0.10);
  }

  playWin() {
    // Warm celebratory anime chord
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.50];
    notes.forEach((n, idx) => {
      this._playTone(n, 0.45, "triangle", 0.13, idx * 0.06);
    });
  }

  playCoin() {
    this._playTone(987.77, 0.10, "triangle", 0.12, 0);
    this._playTone(1318.51, 0.22, "sine", 0.12, 0.07);
  }

  playPortal() {
    this._playTone(300, 0.30, "sine", 0.13, 0, 900);
    this._playTone(900, 0.30, "triangle", 0.09, 0.08, 400);
  }

  playCrumble() {
    this._playTone(220, 0.20, "triangle", 0.10, 0, 90);
  }

  playPower() {
    this._playTone(659.25, 0.14, "sine", 0.13, 0);
    this._playTone(880.00, 0.14, "sine", 0.13, 0.07);
    this._playTone(1174.66, 0.26, "triangle", 0.12, 0.14);
  }

  playBuy() {
    this._playTone(783.99, 0.10, "triangle", 0.12, 0);
    this._playTone(1046.50, 0.10, "triangle", 0.12, 0.08);
    this._playTone(1567.98, 0.28, "sine", 0.11, 0.16);
  }

  playDeny() {
    this._playTone(200, 0.16, "sine", 0.12, 0, 150);
  }

  playFail() {
    this._playTone(392.00, 0.22, "triangle", 0.12, 0, 330);
    this._playTone(329.63, 0.30, "triangle", 0.12, 0.16, 196);
  }

  playStar(n) {
    this._playTone(523.25 * Math.pow(1.122, n), 0.30, "triangle", 0.12, 0);
  }

  playFall() {
    this._playTone(340, 0.28, "sine", 0.12, 0, 170);
  }
}

window.soundEngine = new SoundEngine();
