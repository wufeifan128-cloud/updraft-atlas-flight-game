// Synthesized WebAudio: wind bed, engine hum and event chimes. No samples.
export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.windGain = null; this.hum = null; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; ch[i] = last * 3.2; }
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const filt = this.ctx.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = 520; filt.Q.value = 0.6;
    this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0;
    src.connect(filt).connect(this.windGain).connect(this.ctx.destination); src.start();
    this.hum = this.ctx.createOscillator(); this.hum.type = 'triangle'; this.hum.frequency.value = 82;
    const hg = this.ctx.createGain(); hg.gain.value = 0.012;
    this.hum.connect(hg).connect(this.ctx.destination); this.hum.start(); this.humGain = hg;
  }
  setFlight(speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const target = this.muted || !flying ? 0 : 0.02 + Math.max(0, speed - 40) * 0.0011;
    this.windGain.gain.setTargetAtTime(target, t, 0.25);
    this.hum.frequency.setTargetAtTime(64 + speed * 0.55, t, 0.2);
    this.humGain.gain.setTargetAtTime(this.muted || !flying ? 0 : 0.014, t, 0.25);
  }
  tone(freq, dur, type = 'sine', vol = 0.12, when = 0, slide = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  ring(center) { this.tone(center ? 880 : 659, 0.35, 'sine', 0.14); this.tone(center ? 1318 : 988, 0.45, 'sine', 0.1, 0.07); if (center) this.tone(1760, 0.5, 'triangle', 0.08, 0.14); }
  missed() { this.tone(220, 0.3, 'sawtooth', 0.05, 0, -90); }
  dust() { this.tone(1568, 0.16, 'triangle', 0.06); }
  hurt() { this.tone(110, 0.35, 'sawtooth', 0.13, 0, -55); this.tone(73, 0.4, 'square', 0.07, 0.02, -30); }
  thermal() { this.tone(523, 0.5, 'sine', 0.05, 0, 260); }
  win() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.55, 'triangle', 0.12, i * 0.13)); }
  lose() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.6, 'triangle', 0.11, i * 0.16)); }
  click() { this.tone(740, 0.08, 'triangle', 0.07); }
}
