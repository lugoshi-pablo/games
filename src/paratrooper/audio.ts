// ─── Chiptune-звук Paratrooper на WebAudio ───

type Osc = OscillatorType;

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  muted = false;
  private lastRotor = 0;

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.32;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx)
      this.master.gain.setTargetAtTime(m ? 0 : 0.32, this.ctx.currentTime, 0.02);
  }

  private tone(f0: number, f1: number, dur: number, type: Osc, vol: number, delay = 0) {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, freq: number, delay = 0) {
    if (!this.ctx || !this.master || !this.noiseBuf || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t);
    s.stop(t + dur + 0.02);
  }

  fire() { this.tone(720, 120, 0.12, "square", 0.5); this.noise(0.08, 0.3, 3000); }
  rotor(now: number) {
    if (now - this.lastRotor < 0.12) return;
    this.lastRotor = now;
    this.tone(70, 55, 0.07, "square", 0.16);
  }
  chuteOpen() { this.tone(300, 620, 0.14, "sine", 0.25); }
  chuteHit() { this.noise(0.25, 0.4, 1200); this.tone(880, 180, 0.5, "sine", 0.2, 0.05); }
  fall() { this.tone(900, 150, 0.45, "sawtooth", 0.12); }
  land() { this.tone(120, 60, 0.1, "sine", 0.3); }
  trooperHit() { this.tone(1200, 300, 0.09, "square", 0.35); }
  heliExplode() { this.noise(0.5, 0.7, 900); this.tone(300, 40, 0.4, "sawtooth", 0.5); }
  turretExplode() { this.noise(0.9, 0.9, 500); this.tone(160, 25, 0.8, "sawtooth", 0.7); }
  wave() { this.tone(440, 440, 0.09, "square", 0.3); this.tone(660, 660, 0.12, "square", 0.3, 0.11); }
  gameover() {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, f, 0.16, "square", 0.3, i * 0.16));
  }
  start() {
    [262, 330, 392, 523].forEach((f, i) => this.tone(f, f, 0.1, "square", 0.3, i * 0.09));
  }
  ui() { this.tone(900, 700, 0.05, "square", 0.2); }
}
