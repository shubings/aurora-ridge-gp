// Tiny WebAudio sound kit: engine hum, countdown beeps, scrape and nitro
// noise, and a simple bass loop. Everything is synthesised; no audio files.

export class SoundKit {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.musicTimer = null;
    this.noteIdx = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // engine: two detuned saws through a lowpass
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const sub = this.ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 28;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter);
    sub.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    sub.start();
    this.engineFilter = filter;
  }

  setEngine(speedPercent, racing) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const freq = 52 + speedPercent * 210;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(500 + speedPercent * 1600, t, 0.08);
    this.engineGain.gain.setTargetAtTime(racing ? 0.05 + speedPercent * 0.05 : 0, t, 0.1);
  }

  beep(freq = 440, dur = 0.16, gain = 0.16) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'square';
    o.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur);
  }

  noiseBurst(dur = 0.18, freq = 1800, gain = 0.12) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
  }

  scrape() { this.noiseBurst(0.14, 2400, 0.1); }
  thud() { this.noiseBurst(0.22, 300, 0.18); }
  whoosh() { this.noiseBurst(0.4, 900, 0.08); }
  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.beep(f, 0.22, 0.14), i * 110));
  }

  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    const bass = [110, 110, 130.8, 98, 110, 110, 146.8, 164.8];
    this.musicTimer = setInterval(() => {
      if (this.muted) return;
      const f = bass[this.noteIdx % bass.length];
      this.noteIdx++;
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.05, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + 0.26);
    }, 250);
  }

  stopMusic() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
