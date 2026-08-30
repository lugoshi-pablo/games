// ─── Крошечный WebAudio-синтезатор в духе аркадных чипов конца 70-х ───

type Wave = OscillatorType;

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenLfo: OscillatorNode | null = null;
  muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem("pacman.muted") === "1";
    } catch {
      this.muted = false;
    }
  }

  /** Создать/разбудить контекст (только по жесту пользователя). */
  ensure() {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.32;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    try {
      localStorage.setItem("pacman.muted", m ? "1" : "0");
    } catch {
      /* noop */
    }
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.32, this.ctx.currentTime, 0.02);
    }
  }

  private tone(
    freq: number,
    dur: number,
    opts: { type?: Wave; vol?: number; slide?: number; delay?: number } = {},
  ) {
    if (!this.ctx || !this.master) return;
    const { type = "square", vol = 0.5, slide, delay = 0 } = opts;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  private wakaAlt = false;
  /** Знаменитое «вака-вака» при поедании точки. */
  waka() {
    this.wakaAlt = !this.wakaAlt;
    this.tone(this.wakaAlt ? 540 : 380, 0.07, { type: "square", vol: 0.32, slide: this.wakaAlt ? 300 : 210 });
  }

  power() {
    for (let i = 0; i < 5; i++) this.tone(180 + i * 90, 0.07, { delay: i * 0.05, vol: 0.34 });
  }

  eatGhost() {
    this.tone(220, 0.28, { type: "sawtooth", vol: 0.4, slide: 900 });
    this.tone(440, 0.22, { type: "square", vol: 0.3, slide: 1400, delay: 0.04 });
  }

  death() {
    const seq = [620, 560, 500, 440, 380, 320, 260, 200];
    seq.forEach((f, i) => this.tone(f, 0.09, { delay: i * 0.09, vol: 0.4, slide: f * 0.82 }));
    this.tone(180, 0.5, { delay: 0.76, vol: 0.4, slide: 40 });
  }

  fruit() {
    this.tone(880, 0.09, { vol: 0.38 });
    this.tone(1320, 0.14, { delay: 0.09, vol: 0.38 });
  }

  extraLife() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.1, { delay: i * 0.09, vol: 0.4 }));
  }

  ready() {
    this.tone(440, 0.12, { vol: 0.34 });
    this.tone(660, 0.16, { delay: 0.13, vol: 0.34 });
  }

  /** Укороченная стартовая джингл-мелодия. */
  startJingle() {
    const notes: Array<[number, number]> = [
      [494, 0.14], [988, 0.1], [740, 0.1], [622, 0.1],
      [988, 0.14], [740, 0.1], [622, 0.16], [622, 0.08],
      [659, 0.08], [698, 0.08], [698, 0.08], [740, 0.08],
      [784, 0.08], [784, 0.08], [831, 0.08], [880, 0.14],
    ];
    let t = 0.05;
    for (const [f, d] of notes) {
      this.tone(f, d + 0.02, { delay: t, vol: 0.3 });
      t += d;
    }
  }

  levelClear() {
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) =>
      this.tone(f, 0.16, { delay: i * 0.11, vol: 0.36 }),
    );
  }

  ui() {
    this.tone(700, 0.05, { vol: 0.22 });
  }

  /** Воющая сирена на время действия энерджайзера. */
  startSiren() {
    if (!this.ctx || !this.master || this.sirenOsc) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = 240;
    lfo.type = "triangle";
    lfo.frequency.value = 3.2;
    lfoGain.gain.value = 120;
    lfo.connect(lfoGain).connect(osc.frequency);
    g.gain.value = 0.05;
    osc.connect(g).connect(this.master);
    osc.start();
    lfo.start();
    this.sirenOsc = osc;
    this.sirenGain = g;
    this.sirenLfo = lfo;
  }

  stopSiren() {
    if (this.sirenOsc) {
      try {
        this.sirenOsc.stop();
        this.sirenLfo?.stop();
      } catch {
        /* уже остановлен */
      }
      this.sirenOsc.disconnect();
      this.sirenGain?.disconnect();
      this.sirenLfo?.disconnect();
      this.sirenOsc = null;
      this.sirenGain = null;
      this.sirenLfo = null;
    }
  }
}
