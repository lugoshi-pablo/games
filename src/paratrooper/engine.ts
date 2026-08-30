import {
  W, H, GROUND_Y, TURRET, SHELL, HELI, TROOP, SCORE, WAVES, PAL, SPRITES, FONT,
} from "./constants";
import type { Hud } from "./constants";
import { Sfx } from "./audio";

type TState = "chute" | "fall" | "march" | "pile";

interface HeliEnt { x: number; y: number; dir: 1 | -1; speed: number; left: number; dropTimer: number; alive: boolean; }
interface Trooper {
  state: TState; x: number; y: number; vy: number; vx: number;
  open: boolean; openTimer: number; swayPhase: number; swayFreq: number; swayAmp: number;
  frame: number; frameTimer: number; pileIndex: number;
}
interface ShellEnt { x: number; y: number; px: number; py: number; vx: number; vy: number; alive: boolean; }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; grav: number; }
interface Star { x: number; y: number; tw: number; }

const PILE_SLOTS: Array<{ dx: number; dy: number }> = [
  { dx: -15, dy: 0 },
  { dx: 15, dy: 0 },
  { dx: -10, dy: -13 },
  { dx: 10, dy: -13 },
];

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export class ParatrooperEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private imgs: Record<string, HTMLCanvasElement> = {};
  private onHud: (h: Hud) => void;
  sfx = new Sfx();

  private stars: Star[] = [];
  private skyline: Array<{ x: number; w: number; h: number }> = [];

  private phase: Hud["phase"] = "attract";
  private time = 0;
  private score = 0;
  private hi = 0;
  private wave = 1;
  private waveTime = 0;
  private spawnTimer = 1;

  private helis: HeliEnt[] = [];
  private troopers: Trooper[] = [];
  private shells: ShellEnt[] = [];
  private particles: Particle[] = [];

  private turret = { angle: 0, cooldown: 0, muzzle: 0, alive: true };
  private pileCount = 0;
  private destroyCountdown = 0;
  private gameOverCountdown = 0;
  private announce = { text: "", t: 0 };
  private shake = 0;

  private keys = { left: false, right: false, fire: false };
  private mouse = { x: 0, y: 0, active: false, down: false };

  private raf = 0;
  private last = 0;
  private hudCache: Hud | null = null;

  constructor(canvas: HTMLCanvasElement, onHud: (h: Hud) => void) {
    this.canvas = canvas;
    this.onHud = onHud;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no 2d context");
    this.ctx = ctx;
    ctx.imageSmoothingEnabled = false;

    for (const [name, rows] of Object.entries(SPRITES)) this.imgs[name] = this.makeSprite(rows);

    for (let i = 0; i < 46; i++)
      this.stars.push({ x: rnd(2, W - 2), y: rnd(4, GROUND_Y - 12), tw: rnd(0.5, 2.5) });
    let sx = 4;
    while (sx < W - 6) {
      const w = rnd(8, 22);
      this.skyline.push({ x: sx, w, h: rnd(6, 20) });
      sx += w + rnd(3, 12);
    }

    try { this.hi = parseInt(localStorage.getItem("paratrooper.hi") || "0", 10) || 0; } catch { this.hi = 0; }

    this.reset();
    this.emit();
  }

  // ── спрайты ──
  private makeSprite(rows: string[]): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = rows[0].length;
    c.height = rows.length;
    const g = c.getContext("2d")!;
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        const col = (PAL as Record<string, string>)[ch];
        if (ch !== "." && col) {
          g.fillStyle = col;
          g.fillRect(x, y, 1, 1);
        }
      }
    });
    return c;
  }

  private sprite(name: string, x: number, y: number, o: { flip?: boolean; anchor?: "bottom" | "center"; rot?: number } = {}) {
    const img = this.imgs[name];
    if (!img) return;
    const g = this.ctx;
    g.save();
    g.translate(Math.round(x), Math.round(y));
    if (o.rot) g.rotate(o.rot);
    if (o.flip) g.scale(-1, 1);
    const w = img.width, h = img.height;
    if (o.anchor === "center") g.drawImage(img, -w / 2, -h / 2);
    else g.drawImage(img, -w / 2, -h);
    g.restore();
  }

  // ── публичное API ──
  init() {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    this.canvas.addEventListener("pointermove", this.onPointerMove);
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointerup", this.onPointerUp);
    document.addEventListener("visibilitychange", this.onVis);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointerup", this.onPointerUp);
    document.removeEventListener("visibilitychange", this.onVis);
  }

  pressStart() {
    if (this.phase === "attract" || this.phase === "gameover") this.startGame();
    else if (this.phase === "paused") this.togglePause();
  }

  startGame() {
    this.sfx.ensure();
    this.reset();
    this.phase = "playing";
    this.announceMsg("WAVE 1");
    this.sfx.start();
    this.emit();
  }

  togglePause() {
    if (this.phase === "playing") {
      this.phase = "paused";
      this.sfx.ui();
      this.emit();
    } else if (this.phase === "paused") {
      this.phase = "playing";
      this.last = performance.now();
      this.sfx.ui();
      this.emit();
    }
  }

  toggleMute() {
    this.sfx.ensure();
    this.sfx.setMuted(!this.sfx.muted);
    this.emit();
  }

  private reset() {
    this.helis = [];
    this.troopers = [];
    this.shells = [];
    this.particles = [];
    this.score = 0;
    this.wave = 1;
    this.waveTime = 0;
    this.spawnTimer = 0.8;
    this.pileCount = 0;
    this.destroyCountdown = 0;
    this.gameOverCountdown = 0;
    this.shake = 0;
    this.turret = { angle: 0, cooldown: 0, muzzle: 0, alive: true };
    this.announce = { text: "", t: 0 };
  }

  private announceMsg(t: string) {
    this.announce = { text: t, t: 1.6 };
  }

  // ── ввод ──
  private onKeyDown = (e: KeyboardEvent) => {
    const c = e.code;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "Space"].includes(c)) e.preventDefault();
    if (c === "ArrowLeft" || c === "KeyA") this.keys.left = true;
    else if (c === "ArrowRight" || c === "KeyD") this.keys.right = true;
    else if (c === "Space" || c === "ArrowUp" || c === "KeyZ" || c === "KeyX") {
      this.sfx.ensure();
      this.keys.fire = true;
    } else if (c === "Enter") {
      this.sfx.ensure();
      this.pressStart();
    } else if (c === "KeyP" || c === "Escape") this.togglePause();
    else if (c === "KeyM") this.toggleMute();
  };
  private onKeyUp = (e: KeyboardEvent) => {
    const c = e.code;
    if (c === "ArrowLeft" || c === "KeyA") this.keys.left = false;
    else if (c === "ArrowRight" || c === "KeyD") this.keys.right = false;
    else if (["Space", "ArrowUp", "KeyZ", "KeyX"].includes(c)) this.keys.fire = false;
  };

  private toGame(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * W,
      y: ((e.clientY - r.top) / r.height) * H,
    };
  }
  private onPointerMove = (e: PointerEvent) => {
    const p = this.toGame(e);
    this.mouse.x = p.x;
    this.mouse.y = p.y;
    this.mouse.active = true;
  };
  private onPointerDown = (e: PointerEvent) => {
    this.sfx.ensure();
    const p = this.toGame(e);
    this.mouse.x = p.x;
    this.mouse.y = p.y;
    this.mouse.active = true;
    if (this.phase === "attract" || this.phase === "gameover") {
      this.startGame();
      return;
    }
    this.mouse.down = true;
  };
  private onPointerUp = () => {
    this.mouse.down = false;
  };
  private onVis = () => {
    if (document.hidden && this.phase === "playing") this.togglePause();
  };

  // ── цикл ──
  private loop = (ts: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (ts - this.last) / 1000);
    this.last = ts;
    this.time += dt;
    this.update(dt);
    this.draw();
  };

  private update(dt: number) {
    this.updateParticles(dt);
    this.shake = Math.max(0, this.shake - this.shake * 6 * dt - 4 * dt);
    if (this.announce.t > 0) this.announce.t -= dt;
    if (this.turret.muzzle > 0) this.turret.muzzle -= dt;
    if (this.turret.cooldown > 0) this.turret.cooldown -= dt;

    if (this.phase === "paused") return;

    if (this.phase === "attract") {
      this.turret.angle = Math.sin(this.time * 0.7) * 0.55;
      this.simWorld(dt, true);
      return;
    }

    if (this.phase === "gameover") {
      this.simWorld(dt, true);
      return;
    }

    // playing
    this.controlTurret(dt);
    if ((this.keys.fire || this.mouse.down) && this.turret.alive) this.tryFire();
    this.simWorld(dt, false);
    this.updateShells(dt);
    this.collide();

    // волны
    this.waveTime += dt;
    if (this.waveTime >= WAVES.seconds) {
      this.waveTime = 0;
      this.wave++;
      this.announceMsg("WAVE " + this.wave);
      this.sfx.wave();
      this.emit();
    }

    // разрушение
    if (this.destroyCountdown > 0) {
      if (this.pileCount < WAVES.pileLimit) this.destroyCountdown = 0;
      else {
        this.destroyCountdown -= dt;
        if (this.destroyCountdown <= 0) this.destroyTurret();
      }
    }
    if (!this.turret.alive && this.gameOverCountdown > 0) {
      this.gameOverCountdown -= dt;
      if (this.gameOverCountdown <= 0) {
        this.phase = "gameover";
        this.saveHi();
        this.sfx.gameover();
        this.emit();
      }
    }
  }

  private controlTurret(dt: number) {
    if (!this.turret.alive) return;
    if (this.keys.left || this.keys.right) {
      if (this.keys.left) this.turret.angle -= TURRET.rotSpeed * dt;
      if (this.keys.right) this.turret.angle += TURRET.rotSpeed * dt;
    } else if (this.mouse.active) {
      const dx = this.mouse.x - TURRET.baseX;
      const dyUp = TURRET.pivotY - this.mouse.y;
      const target = clamp(Math.atan2(dx, Math.max(2, dyUp)), -TURRET.maxAngle, TURRET.maxAngle);
      const d = target - this.turret.angle;
      this.turret.angle += clamp(d, -TURRET.rotSpeed * 1.4 * dt, TURRET.rotSpeed * 1.4 * dt);
    }
    this.turret.angle = clamp(this.turret.angle, -TURRET.maxAngle, TURRET.maxAngle);
  }

  private tryFire() {
    if (this.turret.cooldown > 0) return;
    this.turret.cooldown = TURRET.fireInterval;
    this.turret.muzzle = 0.07;
    const a = this.turret.angle;
    const tx = TURRET.baseX + Math.sin(a) * TURRET.barrelLen;
    const ty = TURRET.pivotY - Math.cos(a) * TURRET.barrelLen;
    this.shells.push({
      x: tx, y: ty, px: tx, py: ty,
      vx: Math.sin(a) * SHELL.speed,
      vy: -Math.cos(a) * SHELL.speed,
      alive: true,
    });
    this.score = Math.max(0, this.score - TURRET.shellCost);
    this.shake = Math.min(6, this.shake + 1);
    this.sfx.fire();
    this.emit();
  }

  // ── мир ──
  private maxHelis() {
    return Math.min(4, this.wave >= 4 ? 4 : this.wave >= 2 ? 3 : 2);
  }
  private spawnInterval() {
    return Math.max(1.3, 4.4 - (this.wave - 1) * 0.45) * rnd(0.7, 1.25);
  }
  private troopersPerHeli() {
    return Math.min(6, 3 + Math.floor((this.wave - 1) / 2));
  }
  private heliSpeed() {
    return Math.min(HELI.maxSpeed, HELI.baseSpeed + (this.wave - 1) * 3 + rnd(0, 8));
  }

  private simWorld(dt: number, ambient: boolean) {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.helis.length < this.maxHelis()) {
      const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
      this.helis.push({
        x: dir === 1 ? -30 : W + 30,
        y: rnd(HELI.altMin, HELI.altMax),
        dir,
        speed: ambient ? rnd(16, 26) : this.heliSpeed(),
        left: ambient ? 4 : this.troopersPerHeli(),
        dropTimer: rnd(0.4, 0.9),
        alive: true,
      });
      this.spawnTimer = this.spawnInterval();
    }

    if (this.helis.length > 0 && this.phase === "playing") this.sfx.rotor(this.time);

    for (const h of this.helis) {
      h.x += h.dir * h.speed * dt;
      h.dropTimer -= dt;
      if (h.left > 0 && h.dropTimer <= 0 && h.x > 12 && h.x < W - 12) {
        this.dropTrooper(h.x, h.y + 9);
        h.left--;
        h.dropTimer = rnd(HELI.dropInterval[0], HELI.dropInterval[1]);
      }
      if (h.x < -45 || h.x > W + 45) h.alive = false;
    }
    this.helis = this.helis.filter((h) => h.alive);

    for (const t of this.troopers) this.updateTrooper(t, dt, ambient);
    this.troopers = this.troopers.filter((t) => t.y < H + 20 && t.state !== ("gone" as TState));
  }

  private dropTrooper(x: number, y: number) {
    this.troopers.push({
      state: "chute", x, y, vy: 14, vx: rnd(-3, 3),
      open: false, openTimer: TROOP.openDelay,
      swayPhase: rnd(0, Math.PI * 2),
      swayFreq: rnd(TROOP.swayFreq[0], TROOP.swayFreq[1]),
      swayAmp: rnd(TROOP.swayAmp[0], TROOP.swayAmp[1]),
      frame: 0, frameTimer: 0, pileIndex: -1,
    });
  }

  private updateTrooper(t: Trooper, dt: number, ambient: boolean) {
    if (t.state === "chute") {
      if (!t.open) {
        t.openTimer -= dt;
        t.vy += TROOP.fallGravity * 0.4 * dt;
        if (t.openTimer <= 0) {
          t.open = true;
          t.vy = TROOP.descent;
          if (!ambient) this.sfx.chuteOpen();
        }
      } else {
        t.vy = TROOP.descent;
        t.swayPhase += t.swayFreq * dt;
        t.x += Math.sin(t.swayPhase) * t.swayAmp * dt + t.vx * dt;
      }
      t.y += t.vy * dt;
      t.x = clamp(t.x, 5, W - 5);
      if (t.y >= GROUND_Y) this.land(t, ambient);
      return;
    }
    if (t.state === "fall") {
      t.vy += TROOP.fallGravity * dt;
      t.y += t.vy * dt;
      t.frameTimer += dt;
      if (t.frameTimer > 0.09) {
        t.frameTimer = 0;
        t.frame = (t.frame + 1) % 2;
      }
      if (t.y >= GROUND_Y) {
        this.burst(t.x, GROUND_Y - 2, PAL.M, 6, 40);
        if (!ambient) this.sfx.land();
        (t as any).state = "gone";
      }
      return;
    }
    if (t.state === "march") {
      const dirTo = Math.sign(TURRET.baseX - t.x);
      t.x += dirTo * TROOP.marchSpeed * dt;
      t.frameTimer += dt;
      if (t.frameTimer > 0.18) {
        t.frameTimer = 0;
        t.frame = (t.frame + 1) % 2;
      }
      if (Math.abs(t.x - TURRET.baseX) <= TURRET.reachDist) this.becomePile(t, ambient);
      return;
    }
    // pile: статичен
  }

  private land(t: Trooper, ambient: boolean) {
    t.y = GROUND_Y;
    if (ambient) {
      (t as any).state = "gone";
      return;
    }
    if (Math.abs(t.x - TURRET.baseX) < TURRET.baseHalf && this.turret.alive) {
      (t as any).state = "gone";
      this.destroyTurret();
      return;
    }
    t.state = "march";
    t.frame = 0;
    this.burst(t.x, GROUND_Y - 1, "#8a8a6a", 4, 25);
    this.sfx.land();
  }

  private becomePile(t: Trooper, ambient: boolean) {
    if (ambient) {
      (t as any).state = "gone";
      return;
    }
    t.state = "pile";
    t.pileIndex = this.pileCount;
    const slot = PILE_SLOTS[Math.min(this.pileCount, PILE_SLOTS.length - 1)];
    t.x = TURRET.baseX + slot.dx;
    t.y = GROUND_Y + slot.dy;
    this.pileCount++;
    this.sfx.land();
    if (this.pileCount >= WAVES.pileLimit && this.destroyCountdown <= 0) {
      this.destroyCountdown = WAVES.destroyDelay;
    }
  }

  // ── снаряды и попадания ──
  private updateShells(dt: number) {
    for (const s of this.shells) {
      s.px = s.x;
      s.py = s.y;
      s.vy += SHELL.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y >= GROUND_Y) {
        this.burst(s.x, GROUND_Y - 1, "#b8b890", 4, 30);
        s.alive = false;
      }
      if (s.x < -4 || s.x > W + 4 || s.y < -4) s.alive = false;
    }
    this.shells = this.shells.filter((s) => s.alive);
  }

  private collide() {
    for (const s of this.shells) {
      if (!s.alive) continue;
      // вертолёты
      for (const h of this.helis) {
        if (!h.alive) continue;
        if ((s.x - h.x) ** 2 + (s.y - h.y) ** 2 < 144) {
          h.alive = false;
          s.alive = false;
          this.addScore(SCORE.heli, h.x, h.y);
          this.burst(h.x, h.y, PAL.O, 14, 90);
          this.burst(h.x, h.y, PAL.Y, 8, 60);
          this.shake = Math.min(10, this.shake + 5);
          this.sfx.heliExplode();
          break;
        }
      }
      if (!s.alive) continue;
      // десантники
      for (const t of this.troopers) {
        if ((t as any).state === "gone") continue;
        let hit = false;
        let pts = 0;
        if (t.state === "chute") {
          const cy = t.y - TROOP.bodyH - TROOP.lineLen - 3;
          if (t.open && (s.x - t.x) ** 2 + (s.y - cy) ** 2 < 49) {
            // купол
            t.state = "fall";
            t.vy = Math.max(t.vy, 30);
            hit = true;
            pts = SCORE.chute;
            this.sfx.chuteHit();
            this.burst(t.x, cy, PAL.O, 8, 50);
          } else if ((s.x - t.x) ** 2 + (s.y - (t.y - 4)) ** 2 < 25) {
            hit = true;
            pts = SCORE.trooper;
            this.killTrooper(t);
          }
        } else if (t.state === "fall") {
          if ((s.x - t.x) ** 2 + (s.y - (t.y - 4)) ** 2 < 25) {
            hit = true;
            pts = SCORE.falling;
            this.killTrooper(t);
          }
        } else if (t.state === "march") {
          if ((s.x - t.x) ** 2 + (s.y - (t.y - 4)) ** 2 < 25) {
            hit = true;
            pts = SCORE.landed;
            this.killTrooper(t);
          }
        } else if (t.state === "pile") {
          if ((s.x - t.x) ** 2 + (s.y - (t.y - 3)) ** 2 < 25) {
            hit = true;
            pts = SCORE.landed;
            this.pileCount = Math.max(0, this.pileCount - 1);
            this.killTrooper(t);
          }
        }
        if (hit) {
          s.alive = false;
          this.addScore(pts, t.x, t.y - 10);
          if (pts !== SCORE.chute) this.sfx.trooperHit();
          break;
        }
      }
    }
    this.shells = this.shells.filter((s) => s.alive);
    this.troopers = this.troopers.filter((t) => (t as any).state !== "gone");
  }

  private killTrooper(t: Trooper) {
    this.burst(t.x, t.y - 4, PAL.M, 8, 60);
    (t as any).state = "gone";
  }

  private addScore(n: number, x: number, y: number) {
    this.score += n;
    if (this.score > this.hi) this.hi = this.score;
    this.popup(x, y, String(n), PAL.Y);
    this.emit();
  }

  // ── разрушение турели ──
  private destroyTurret() {
    if (!this.turret.alive) return;
    this.turret.alive = false;
    this.shake = 10;
    this.burst(TURRET.baseX, GROUND_Y - 12, PAL.O, 22, 120);
    this.burst(TURRET.baseX, GROUND_Y - 12, PAL.W, 14, 80);
    this.burst(TURRET.baseX, GROUND_Y - 12, PAL.M, 10, 60);
    this.sfx.turretExplode();
    this.gameOverCountdown = 1.5;
    this.saveHi();
    this.emit();
  }

  private saveHi() {
    try { localStorage.setItem("paratrooper.hi", String(this.hi)); } catch { /* noop */ }
  }

  // ── частицы / попапы ──
  private popups: Array<{ x: number; y: number; text: string; color: string; t: number }> = [];
  private popup(x: number, y: number, text: string, color: string) {
    this.popups.push({ x, y, text, color, t: 0 });
  }
  private burst(x: number, y: number, color: string, n: number, spd: number) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2);
      const v = rnd(spd * 0.3, spd);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20,
        life: rnd(0.35, 0.8), max: 0.8, color, size: rnd(1, 2.4), grav: 60,
      });
    }
  }
  private updateParticles(dt: number) {
    for (const p of this.particles) {
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const t of this.popups) t.t += dt;
    this.popups = this.popups.filter((t) => t.t < 0.9);
  }

  // ── HUD ──
  private emit() {
    const h: Hud = {
      phase: this.phase,
      score: this.score,
      hi: this.hi,
      wave: this.wave,
      muted: this.sfx.muted,
    };
    const c = this.hudCache;
    if (!c || c.phase !== h.phase || c.score !== h.score || c.hi !== h.hi || c.wave !== h.wave || c.muted !== h.muted) {
      this.hudCache = h;
      this.onHud(h);
    }
  }

  // ── отрисовка ──
  private text(txt: string, x: number, y: number, color: string, scale = 1, align: "left" | "center" | "right" = "left") {
    const g = this.ctx;
    const w = txt.length * 4 * scale;
    if (align === "center") x -= w / 2;
    if (align === "right") x -= w;
    g.fillStyle = color;
    let cx = x;
    for (const ch of txt.toUpperCase()) {
      const gl = FONT[ch] || FONT[" "];
      for (let r = 0; r < 5; r++)
        for (let c = 0; c < 3; c++)
          if (gl[r] & (4 >> c)) g.fillRect(cx + c * scale, y + r * scale, scale, scale);
      cx += 4 * scale;
    }
  }

  private draw() {
    const g = this.ctx;
    g.save();
    if (this.shake > 0.3) g.translate(Math.round(rnd(-this.shake, this.shake) * 0.5), Math.round(rnd(-this.shake, this.shake) * 0.5));

    this.drawSky(g);
    this.drawGround(g);
    this.drawTurret(g);
    for (const t of this.troopers) this.drawTrooper(t);
    for (const h of this.helis) this.drawHeli(h);
    this.drawShells(g);
    this.drawParticles(g);

    g.restore();

    // HUD (без тряски)
    this.text("SCORE " + String(this.score).padStart(6, "0"), 4, 4, PAL.W);
    this.text("HI " + String(this.hi).padStart(6, "0"), W - 4, 4, PAL.W, 1, "right");
    if (this.phase === "playing" || this.phase === "paused")
      this.text("WAVE " + this.wave, W / 2, 4, PAL.Y, 1, "center");

    // попапы
    for (const p of this.popups) {
      g.globalAlpha = Math.max(0, 1 - p.t / 0.9);
      this.text(p.text, p.x, p.y - p.t * 16, p.color, 1, "center");
    }
    g.globalAlpha = 1;

    // анонс волны
    if (this.announce.t > 0 && (this.phase === "playing" || this.phase === "attract")) {
      g.globalAlpha = Math.min(1, this.announce.t);
      this.text(this.announce.text, W / 2, 76, PAL.Y, 2, "center");
      g.globalAlpha = 1;
    }
  }

  private drawSky(g: CanvasRenderingContext2D) {
    const grad = g.createLinearGradient(0, 0, 0, GROUND_Y);
    grad.addColorStop(0, "#03030f");
    grad.addColorStop(0.7, "#0a0d2c");
    grad.addColorStop(1, "#141845");
    g.fillStyle = grad;
    g.fillRect(0, 0, W, GROUND_Y);

    // звёзды
    for (const s of this.stars) {
      const a = 0.25 + 0.6 * Math.abs(Math.sin(this.time * s.tw));
      g.globalAlpha = a;
      g.fillStyle = "#cfd6ff";
      g.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
    }
    g.globalAlpha = 1;

    // луна
    g.fillStyle = "#e9e9d2";
    g.beginPath();
    g.arc(232, 26, 8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#c9c9b0";
    g.fillRect(229, 23, 2, 2);
    g.fillRect(234, 28, 2, 2);
    g.fillRect(231, 30, 1, 1);

    // силуэт города
    g.fillStyle = "#0a0c24";
    for (const b of this.skyline) g.fillRect(Math.round(b.x), GROUND_Y - Math.round(b.h), Math.round(b.w), Math.round(b.h));
  }

  private drawGround(g: CanvasRenderingContext2D) {
    g.fillStyle = "#2a1c0a";
    g.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    g.fillStyle = "#008400";
    g.fillRect(0, GROUND_Y, W, 2);
    g.fillStyle = "#00a800";
    g.fillRect(0, GROUND_Y, W, 1);
    // штриховка
    g.fillStyle = "#1c1206";
    for (let x = 4; x < W; x += 14) g.fillRect(x, GROUND_Y + 6, 6, 1);
    for (let x = 10; x < W; x += 18) g.fillRect(x, GROUND_Y + 12, 5, 1);
  }

  private drawTurret(g: CanvasRenderingContext2D) {
    const bx = TURRET.baseX;
    if (!this.turret.alive) {
      g.fillStyle = "#3a3a44";
      g.fillRect(bx - 10, GROUND_Y - 5, 20, 5);
      g.fillStyle = "#55555f";
      g.fillRect(bx - 6, GROUND_Y - 8, 12, 4);
      g.fillStyle = "#22222a";
      g.fillRect(bx - 3, GROUND_Y - 10, 6, 3);
      return;
    }
    // купол-основание
    g.fillStyle = "#8f93b8";
    g.fillRect(bx - TURRET.baseHalf, GROUND_Y - TURRET.baseH + 4, TURRET.baseHalf * 2, TURRET.baseH - 4);
    g.fillStyle = "#b8bcdd";
    g.beginPath();
    g.arc(bx, GROUND_Y - TURRET.baseH + 4, TURRET.baseHalf, Math.PI, 0);
    g.fill();
    g.fillStyle = "#5c608a";
    g.fillRect(bx - TURRET.baseHalf, GROUND_Y - 2, TURRET.baseHalf * 2, 2);
    g.fillStyle = "#3c4066";
    g.fillRect(bx - 3, GROUND_Y - TURRET.baseH + 2, 6, 4);

    // ствол
    g.save();
    g.translate(bx, TURRET.pivotY);
    g.rotate(this.turret.angle);
    g.fillStyle = "#5c2c00";
    g.fillRect(-TURRET.barrelW / 2 - 1, -TURRET.barrelLen - 1, TURRET.barrelW + 2, TURRET.barrelLen + 2);
    g.fillStyle = PAL.O;
    g.fillRect(-TURRET.barrelW / 2, -TURRET.barrelLen, TURRET.barrelW, TURRET.barrelLen);
    g.fillStyle = "#ffb066";
    g.fillRect(-1, -TURRET.barrelLen, 1, TURRET.barrelLen);
    g.restore();

    // дульная вспышка
    if (this.turret.muzzle > 0) {
      const a = this.turret.angle;
      const tx = bx + Math.sin(a) * (TURRET.barrelLen + 3);
      const ty = TURRET.pivotY - Math.cos(a) * (TURRET.barrelLen + 3);
      g.fillStyle = PAL.Y;
      g.fillRect(Math.round(tx) - 2, Math.round(ty) - 2, 4, 4);
      g.fillStyle = PAL.W;
      g.fillRect(Math.round(tx) - 1, Math.round(ty) - 1, 2, 2);
    }
  }

  private drawTrooper(t: Trooper) {
    if (t.state === "chute") {
      if (!t.open) {
        this.sprite("fallA", t.x, t.y, { anchor: "bottom" });
        return;
      }
      const canopyCY = t.y - TROOP.bodyH - TROOP.lineLen - 3;
      const tilt = Math.sin(t.swayPhase) * 0.35;
      // стропы
      const g = this.ctx;
      g.strokeStyle = "#e8e8e8";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(Math.round(t.x - 5), Math.round(canopyCY + 3));
      g.lineTo(Math.round(t.x - 2), Math.round(t.y - TROOP.bodyH + 1));
      g.moveTo(Math.round(t.x + 5), Math.round(canopyCY + 3));
      g.lineTo(Math.round(t.x + 2), Math.round(t.y - TROOP.bodyH + 1));
      g.stroke();
      this.sprite("canopy", t.x, canopyCY, { anchor: "center", rot: tilt });
      this.sprite("hang", t.x, t.y, { anchor: "bottom" });
      return;
    }
    if (t.state === "fall") {
      this.sprite(t.frame === 0 ? "fallA" : "fallB", t.x, t.y, { anchor: "bottom" });
      return;
    }
    if (t.state === "march") {
      const flip = TURRET.baseX < t.x; // идёт влево → отразить
      this.sprite(t.frame === 0 ? "marchA" : "marchB", t.x, t.y, { anchor: "bottom", flip });
      return;
    }
    this.sprite("sit", t.x, t.y, { anchor: "bottom" });
  }

  private drawHeli(h: HeliEnt) {
    const g = this.ctx;
    g.save();
    g.translate(Math.round(h.x), Math.round(h.y));
    g.scale(h.dir, 1);

    // несущий винт (анимация вращения)
    const ph = Math.sin(this.time * 40 + h.x);
    const rw = 4 + Math.abs(ph) * 9;
    g.fillStyle = "rgba(230,230,255,0.85)";
    g.fillRect(-rw, -9, rw * 2, 1);
    g.fillStyle = "#c0c0d8";
    g.fillRect(-1, -8, 2, 3);

    // хвостовая балка и хвостовой винт
    g.fillStyle = PAL.G;
    g.fillRect(-19, -4, 12, 3);
    g.fillStyle = PAL.D;
    g.fillRect(-21, -7, 2, 8);
    g.fillStyle = "rgba(230,230,255,0.8)";
    g.fillRect(-22, -6 + Math.round(ph * 2), 4, 1);

    // фюзеляж
    g.fillStyle = PAL.G;
    g.fillRect(-8, -5, 15, 8);
    g.fillRect(-6, -6, 11, 1);
    g.fillStyle = PAL.D;
    g.fillRect(-8, 2, 15, 1);
    // кабина
    g.fillStyle = PAL.C;
    g.fillRect(3, -4, 4, 4);
    g.fillRect(2, -3, 1, 2);

    // полозья
    g.fillStyle = "#d8d8e8";
    g.fillRect(-7, 6, 13, 1);
    g.fillRect(-5, 3, 1, 3);
    g.fillRect(3, 3, 1, 3);
    g.restore();
  }

  private drawShells(g: CanvasRenderingContext2D) {
    for (const s of this.shells) {
      g.strokeStyle = "rgba(255,230,120,0.6)";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(Math.round(s.px), Math.round(s.py));
      g.lineTo(Math.round(s.x), Math.round(s.y));
      g.stroke();
      g.fillStyle = PAL.Y;
      g.fillRect(Math.round(s.x) - 1, Math.round(s.y) - 1, 2, 2);
      g.fillStyle = PAL.W;
      g.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
    }
  }

  private drawParticles(g: CanvasRenderingContext2D) {
    for (const p of this.particles) {
      g.globalAlpha = Math.max(0, p.life / p.max);
      g.fillStyle = p.color;
      g.fillRect(Math.round(p.x), Math.round(p.y), Math.ceil(p.size), Math.ceil(p.size));
    }
    g.globalAlpha = 1;
  }
}
