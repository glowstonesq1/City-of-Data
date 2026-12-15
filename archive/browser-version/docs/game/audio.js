/* Synthesised ambience: no audio files, so the page stays small and offline. Starts after the first user gesture. */
export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.rainAmt = 0; this.trafficAmt = 0; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.8; this.master.connect(ctx.destination);
    const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noiseBuf = noiseBuf;
    const loop = (type, freq, q) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7; const g = ctx.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.master); s.start(); return { g, f }; };
    this.rain = loop('highpass', 1800, 0.5); this.hiss = loop('bandpass', 5200, 0.8); this.hum = loop('lowpass', 260, 0.9); this.rumble = loop('lowpass', 90, 1);
  }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.8; }
  /** rain 0..1, traffic 0..1 (near road), train 0..1 (near moving train), indoors dampens */
  update(rain, traffic, train) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.rain.g.gain.setTargetAtTime(rain * 0.16, t, 0.3); this.hiss.g.gain.setTargetAtTime(rain * 0.07, t, 0.3);
    this.hum.g.gain.setTargetAtTime(0.03 + traffic * 0.18, t, 0.5); this.rumble.g.gain.setTargetAtTime(train * 0.5, t, 0.3);
  }
  tone(freq, dur, type = 'sine', vol = 0.15, slide = 0, when = 0) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + when, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  burst(dur, freq, vol, type = 'bandpass') {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(); s.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; const g = c.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  step(speed) { this.burst(0.06, 300 + Math.random() * 300 + speed * 30, 0.06 + speed * 0.008, 'lowpass'); }
  splash() { this.burst(0.18, 1200, 0.07, 'bandpass'); }
  click() { this.tone(660, 0.07, 'triangle', 0.08); }
  coin() { this.tone(988, 0.1, 'square', 0.06); this.tone(1319, 0.2, 'square', 0.06, 0, 0.08); }
  good() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.1, 0, i * 0.09)); }
  bad() { this.tone(220, 0.25, 'sawtooth', 0.07, -60); }
  horn(low) { this.tone(low ? 330 : 420, 0.45, 'square', 0.06); this.tone(low ? 392 : 520, 0.45, 'square', 0.05); }
  bell() { this.tone(880, 1.2, 'sine', 0.1); this.tone(1320, 0.9, 'sine', 0.05); }
  thunder() { this.burst(2.6, 140, 0.5, 'lowpass'); this.burst(1.2, 70, 0.6, 'lowpass'); }
  engine(speed, on) { if (!this.ctx) return; if (!this.eng) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400; o.connect(f); f.connect(g); g.connect(this.master); o.start(); g.gain.value = 0; this.eng = { o, g }; } const t = this.ctx.currentTime; this.eng.g.gain.setTargetAtTime(on ? 0.05 : 0, t, 0.1); this.eng.o.frequency.setTargetAtTime(38 + Math.abs(speed) * 5, t, 0.1); }
}
