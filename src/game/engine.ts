// ─── Движок PAC-MAN (уровень 1) ────────────────────────────────────────────
// Тайловое перемещение «от центра к центру» с буфером поворотов, ИИ призраков
// по характерам (Тень/Хитруга/Слабак/Глупыш), scatter/chase, frighten,
// туннель-телепорт, домик призраков, фрукт, частицы, тряска, демо-режим.

import {
  TILE, COLS, ROWS, W, H,
  MAZE_LAYOUT, CELL_WALL, CELL_DOOR, CELL_PELLET, CELL_POWER,
  DIRS, OPPOSITE, TURN_ORDER, SPEED, MODE_TIMES,
  FRIGHT_TIME, READY_TIME, DYING_TIME, CLEAR_BLINK_TIME,
  EXTRA_LIFE_SCORE, FRUIT_SCORE, FRUIT_DOTS, FRUIT_TTL, FRUIT_POS,
  PAC_SPAWN_TILE, PAC_SPAWN_X, PAC_SPAWN_Y,
  DOOR_TILE, HOUSE_EXIT_X, HOUSE_TOP_Y, HOUSE_Y,
  GHOST_DEFS, COLORS,
} from "./constants";
import type { DirName, Vec, GhostDef } from "./constants";
import { Sfx } from "./audio";

export type Phase = "attract" | "ready" | "playing" | "dying" | "paused" | "gameover" | "cleared";

export interface Hud {
  phase: Phase;
  score: number;
  high: number;
  lives: number;
  muted: boolean;
  clearedShow: boolean;
}

// ── вспомогательное ──
const cx = (t: Vec) => t.x * TILE + TILE / 2;
const cy = (t: Vec) => t.y * TILE + TILE / 2;
const d2 = (ax: number, ay: number, bx: number, by: number) => {
  const dx = ax - bx, dy = ay - by;
  return dx * dx + dy * dy;
};
const rand = (a: number, b: number) => a + Math.random() * (b - a);

interface Mover {
  fromTile: Vec;
  toTile: Vec | null;
  fromX: number;
  fromY: number;
  progress: number;
  dir: DirName | null;
}

interface Ghost extends Mover {
  def: GhostDef;
  state: "house" | "leaving" | "out" | "eyes" | "entering";
  x: number;
  y: number;
  frightened: boolean;
  leaveDelay: number;
}

interface Pellet { x: number; y: number; power: boolean; active: boolean; }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; }
interface Popup { x: number; y: number; text: string; color: string; t: number; }

const moverPos = (m: Mover): Vec => {
  if (!m.toTile) return { x: m.fromX, y: m.fromY };
  const tx = cx(m.toTile), ty = cy(m.toTile);
  return { x: m.fromX + (tx - m.fromX) * m.progress, y: m.fromY + (ty - m.fromY) * m.progress };
};

export class Engine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private mazeNorm: HTMLCanvasElement;
  private mazeWhite: HTMLCanvasElement;
  private onHud: (h: Hud) => void;
  private hudCache: Hud;
  sfx = new Sfx();

  private grid: number[][] = [];
  private pellets: Pellet[] = [];
  private totalDots = 0;

  private pac: Mover & { desired: DirName | null };
  private ghosts: Ghost[] = [];

  private phase: Phase = "attract";
  private time = 0;
  private playTime = 0;
  private readyT = 0;
  private dyingT = 0;
  private clearT = 0;
  private clearedShow = false;

  private score = 0;
  private high = 0;
  private lives = 3;
  private dotsEaten = 0;
  private combo = 0;
  private extraLifeGiven = false;

  private modeIndex = 0;
  private modeTime = 0;
  private frightTime = 0;

  private fruit: { x: number; y: number; ttl: number } | null = null;
  private fruitSpawned = [false, false];

  private particles: Particle[] = [];
  private popups: Popup[] = [];
  private shake = 0;
  private freeze = 0;
  private deathBurst = false;
  private wakaGlow = 0;

  private raf = 0;
  private last = 0;
  private autopilot = true;

  constructor(canvas: HTMLCanvasElement, onHud: (h: Hud) => void) {
    this.canvas = canvas;
    this.onHud = onHud;
    this.parseMaze();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no 2d context");
    this.ctx = ctx;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.mazeNorm = this.buildMaze(false);
    this.mazeWhite = this.buildMaze(true);

    try {
      this.high = parseInt(localStorage.getItem("pacman.high") || "0", 10) || 0;
    } catch { this.high = 0; }

    this.pac = {
      fromTile: { ...PAC_SPAWN_TILE }, toTile: null,
      fromX: PAC_SPAWN_X, fromY: PAC_SPAWN_Y, progress: 0, dir: null, desired: null,
    };
    this.resetGhosts();
    this.hudCache = this.buildHud();
    this.onHud(this.hudCache);
  }

  // ── сетка ──
  private parseMaze() {
    this.grid = MAZE_LAYOUT.map((row) =>
      row.split("").map((ch) => {
        if (ch === "#") return CELL_WALL;
        if (ch === "-") return CELL_DOOR;
        if (ch === ".") return CELL_PELLET;
        if (ch === "o") return CELL_POWER;
        return 0;
      }),
    );
    this.refillPellets();
  }

  private refillPellets() {
    this.pellets = [];
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        const c = this.grid[y][x];
        if (c === CELL_PELLET || c === CELL_POWER)
          this.pellets.push({ x: x * TILE + TILE / 2, y: y * TILE + TILE / 2, power: c === CELL_POWER, active: true });
      }
    this.totalDots = this.pellets.length;
  }

  private cell(t: Vec): number {
    if (t.y === 14 && (t.x === -1 || t.x === COLS)) return 0; // туннель
    if (t.x < 0 || t.x >= COLS || t.y < 0 || t.y >= ROWS) return CELL_WALL;
    return this.grid[t.y][t.x];
  }
  private walkable(t: Vec): boolean {
    const c = this.cell(t);
    return c !== CELL_WALL && c !== CELL_DOOR;
  }
  private ghostWalkable(t: Vec, g: Ghost): boolean {
    const c = this.cell(t);
    if (c === CELL_WALL) return false;
    if (c === CELL_DOOR) return g.state === "eyes";
    return true;
  }

  // ── публичное API ──
  init() {
    window.addEventListener("keydown", this.onKey);
    document.addEventListener("visibilitychange", this.onVis);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKey);
    document.removeEventListener("visibilitychange", this.onVis);
    this.sfx.stopSiren();
  }

  startGame() {
    this.sfx.ensure();
    this.sfx.ui();
    this.score = 0;
    this.lives = 3;
    this.dotsEaten = 0;
    this.combo = 0;
    this.extraLifeGiven = false;
    this.fruit = null;
    this.fruitSpawned = [false, false];
    this.modeIndex = 0;
    this.modeTime = 0;
    this.frightTime = 0;
    this.playTime = 0;
    this.particles = [];
    this.popups = [];
    this.refillPellets();
    this.resetPositions();
    this.autopilot = false;
    this.clearedShow = false;
    this.clearT = 0;
    this.phase = "ready";
    this.readyT = READY_TIME;
    this.sfx.stopSiren();
    this.sfx.startJingle();
    this.emit();
  }

  pressStart() {
    if (this.phase === "attract" || this.phase === "gameover" || (this.phase === "cleared" && this.clearedShow)) {
      this.startGame();
    } else if (this.phase === "paused") {
      this.togglePause();
    }
  }

  togglePause() {
    if (this.phase === "playing") {
      this.phase = "paused";
      this.sfx.stopSiren();
      this.sfx.ui();
      this.emit();
    } else if (this.phase === "paused") {
      this.phase = "playing";
      this.last = performance.now();
      this.sfx.ui();
      if (this.frightTime > 0) this.sfx.startSiren();
      this.emit();
    }
  }

  toggleMute() {
    this.sfx.ensure();
    this.sfx.setMuted(!this.sfx.muted);
    this.emit();
  }

  setDir(d: DirName) {
    this.sfx.ensure();
    this.pac.desired = d;
  }

  // ── ввод ──
  private onKey = (e: KeyboardEvent) => {
    const code = e.code;
    const dirMap: Record<string, DirName> = {
      ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
      KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right",
    };
    if (dirMap[code]) {
      e.preventDefault();
      this.sfx.ensure();
      this.pac.desired = dirMap[code];
      return;
    }
    if (code === "Enter" || code === "Space") {
      e.preventDefault();
      this.pressStart();
      return;
    }
    if (code === "KeyP" || code === "Escape") {
      this.togglePause();
      return;
    }
    if (code === "KeyM") this.toggleMute();
  };

  private onVis = () => {
    if (document.hidden && this.phase === "playing") this.togglePause();
  };

  // ── сброс позиций ──
  private resetGhosts() {
    this.ghosts = GHOST_DEFS.map((def) => ({
      def,
      state: def.inHouse ? "house" : "out",
      x: def.spawn.x,
      y: def.spawn.y,
      frightened: false,
      leaveDelay: def.inHouse ? 0.6 : 0,
      fromTile: { x: DOOR_TILE.x, y: DOOR_TILE.y },
      toTile: null,
      fromX: def.spawn.x,
      fromY: def.spawn.y,
      progress: 0,
      dir: null,
    }));
  }

  private resetPositions() {
    this.pac.fromTile = { ...PAC_SPAWN_TILE };
    this.pac.toTile = null;
    this.pac.fromX = PAC_SPAWN_X;
    this.pac.fromY = PAC_SPAWN_Y;
    this.pac.progress = 0;
    this.pac.dir = null;
    this.pac.desired = null;
    this.resetGhosts();
    this.modeIndex = 0;
    this.modeTime = 0;
    this.frightTime = 0;
    this.combo = 0;
    this.fruit = null;
    this.playTime = 0;
    this.sfx.stopSiren();
  }

  // ── главный цикл ──
  private loop = (ts: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (ts - this.last) / 1000);
    this.last = ts;
    this.time += dt;
    this.update(dt);
    this.draw();
  };

  private update(dt: number) {
    switch (this.phase) {
      case "attract":
        this.simUpdate(dt, true);
        break;
      case "ready":
        this.readyT -= dt;
        this.wakaGlow = Math.max(0, this.wakaGlow - dt * 4);
        if (this.readyT <= 0) {
          this.phase = "playing";
          this.sfx.ready();
          this.emit();
        }
        break;
      case "playing":
        this.playTime += dt;
        this.simUpdate(dt, false);
        break;
      case "dying":
        this.dyingT += dt;
        this.shake = Math.max(0, this.shake - this.shake * 6 * dt - 2 * dt);
        if (!this.deathBurst && this.dyingT > DYING_TIME * 0.82) {
          this.deathBurst = true;
          this.burst(PAC_SPAWN_X, PAC_SPAWN_Y, COLORS.pac, 26, 130);
          this.shake = 7;
        }
        this.updateFx(dt);
        if (this.dyingT >= DYING_TIME) {
          if (this.lives <= 0) {
            this.phase = "gameover";
            this.saveHigh();
            this.emit();
          } else {
            this.resetPositions();
            this.phase = "ready";
            this.readyT = READY_TIME;
            this.emit();
          }
        }
        break;
      case "cleared":
        this.clearT += dt;
        this.updateFx(dt);
        if (!this.clearedShow && this.clearT >= CLEAR_BLINK_TIME) {
          this.clearedShow = true;
          this.saveHigh();
          this.emit();
        }
        break;
      case "paused":
        break;
    }
  }

  // ── симуляция ──
  private simUpdate(dt: number, demo: boolean) {
    if (this.freeze > 0) {
      this.freeze -= dt;
      this.updateFx(dt);
      return;
    }
    this.wakaGlow = Math.max(0, this.wakaGlow - dt * 4);
    this.updateModes(dt, demo);
    this.updatePac(dt, demo);
    this.updateGhosts(dt);
    this.checkCollisions(demo);
    this.checkPellets(demo);
    this.updateFruit(dt, demo);
    this.updateFx(dt);
  }

  private currentMode(): "scatter" | "chase" {
    if (this.modeIndex >= MODE_TIMES.length) return "chase";
    return this.modeIndex % 2 === 0 ? "scatter" : "chase";
  }

  private updateModes(dt: number, demo: boolean) {
    if (this.frightTime > 0) {
      this.frightTime -= dt;
      if (this.frightTime <= 0) {
        this.frightTime = 0;
        for (const g of this.ghosts) g.frightened = false;
        this.combo = 0;
        if (!demo) this.sfx.stopSiren();
      }
      return; // режимная пауза на время frighten
    }
    this.modeTime += dt;
    if (this.modeIndex < MODE_TIMES.length && this.modeTime >= MODE_TIMES[this.modeIndex]) {
      this.modeTime = 0;
      this.modeIndex++;
      for (const g of this.ghosts) if (g.state === "out") this.reverseGhost(g);
    }
  }

  private reverseGhost(g: Ghost) {
    if (!g.dir || !g.toTile) return;
    const oldFrom = g.fromTile;
    g.fromTile = g.toTile;
    g.toTile = oldFrom;
    g.fromX = cx(g.fromTile);
    g.fromY = cy(g.fromTile);
    g.progress = 1 - g.progress;
    g.dir = OPPOSITE[g.dir];
  }

  // ── PAC ──
  private updatePac(dt: number, demo: boolean) {
    const p = this.pac;
    // мгновенный разворот
    if (p.desired && p.toTile && p.dir && p.desired === OPPOSITE[p.dir]) {
      const old = p.fromTile;
      p.fromTile = p.toTile;
      p.toTile = old;
      p.fromX = cx(p.fromTile);
      p.fromY = cy(p.fromTile);
      p.progress = 1 - p.progress;
      p.dir = p.desired;
    }
    if (!p.toTile) this.choosePacNext(demo);
    if (!p.toTile) return;
    p.progress += (SPEED.pac * dt) / TILE;
    let guard = 0;
    while (p.progress >= 1 && guard++ < 4) {
      p.progress -= 1;
      p.fromTile = p.toTile;
      this.tunnelWrap(p);
      p.fromX = cx(p.fromTile);
      p.fromY = cy(p.fromTile);
      this.choosePacNext(demo);
      if (!p.toTile) break;
    }
  }

  /** Телепорт через туннель: виртуальные тайлы -1 ↔ COLS на 14-м ряду. */
  private tunnelWrap(m: Mover) {
    if (m.fromTile.y !== 14) return;
    if (m.fromTile.x === -1) m.fromTile = { x: COLS, y: 14 };
    else if (m.fromTile.x === COLS) m.fromTile = { x: -1, y: 14 };
  }

  private choosePacNext(demo: boolean) {
    const p = this.pac;
    const cur = p.fromTile;
    const want = demo ? this.demoChoose(cur) : p.desired;
    let next: DirName | null = null;
    if (want && this.walkable({ x: cur.x + DIRS[want].x, y: cur.y + DIRS[want].y })) next = want;
    else if (p.dir && this.walkable({ x: cur.x + DIRS[p.dir].x, y: cur.y + DIRS[p.dir].y })) next = p.dir;
    if (!next) {
      p.toTile = null;
      return;
    }
    p.dir = next;
    p.toTile = { x: cur.x + DIRS[next].x, y: cur.y + DIRS[next].y };
  }

  /** Демо-ИИ: точки любит, призраков избегает. */
  private demoChoose(cur: Vec): DirName | null {
    const opts: DirName[] = [];
    for (const d of TURN_ORDER) {
      if (this.pac.dir && d === OPPOSITE[this.pac.dir]) continue;
      if (this.walkable({ x: cur.x + DIRS[d].x, y: cur.y + DIRS[d].y })) opts.push(d);
    }
    if (opts.length === 0) return this.pac.dir;
    let best: DirName = opts[0];
    let bestScore = -Infinity;
    for (const d of opts) {
      const t = { x: cur.x + DIRS[d].x, y: cur.y + DIRS[d].y };
      let near = Infinity;
      for (const g of this.ghosts) {
        if (g.state !== "out" && g.state !== "eyes") continue;
        near = Math.min(near, d2(cx(t), cy(t), g.x, g.y));
      }
      near = Math.sqrt(near === Infinity ? 1e6 : near);
      const pl = this.pellets.find(
        (p) => p.active && Math.abs(p.x - cx(t)) < 2 && Math.abs(p.y - cy(t)) < 2,
      );
      let s = near + rand(0, 2.4);
      if (pl) s += pl.power ? 1.2 : 2.2;
      if (near < 2.2 && !this.anyFrightened()) s -= 9;
      if (s > bestScore) {
        bestScore = s;
        best = d;
      }
    }
    return best;
  }

  private anyFrightened() {
    return this.ghosts.some((g) => g.frightened && g.state === "out");
  }

  // ── призраки ──
  private updateGhosts(dt: number) {
    for (const g of this.ghosts) {
      switch (g.state) {
        case "house": {
          g.y = g.def.spawn.y + Math.sin(this.time * 5 + g.def.spawn.x) * 2.5;
          g.x = g.def.spawn.x;
          if (this.phase === "playing" && this.frightTime <= 0) {
            if (this.dotsEaten >= g.def.dotLimit || this.playTime >= g.def.timeLimit) {
              g.leaveDelay -= dt;
              if (g.leaveDelay <= 0) g.state = "leaving";
            }
          }
          break;
        }
        case "leaving": {
          const spd = 62;
          if (Math.abs(g.x - HOUSE_EXIT_X) > 1) {
            g.x += Math.sign(HOUSE_EXIT_X - g.x) * Math.min(spd * dt, Math.abs(HOUSE_EXIT_X - g.x));
          } else if (g.y > HOUSE_TOP_Y) {
            g.y -= Math.min(spd * dt, g.y - HOUSE_TOP_Y);
          } else {
            g.state = "out";
            g.fromTile = { ...DOOR_TILE };
            g.fromX = cx(DOOR_TILE);
            g.fromY = cy(DOOR_TILE);
            g.toTile = null;
            g.progress = 0;
            g.dir = null;
            this.chooseGhostNext(g);
          }
          break;
        }
        case "entering": {
          g.y += Math.min(90 * dt, HOUSE_Y - g.y);
          if (g.y >= HOUSE_Y) {
            g.state = "house";
            g.x = g.def.spawn.x;
            g.frightened = false;
            g.leaveDelay = 0.7;
            // повторно выходит сразу
            if (this.phase === "playing") g.state = "leaving";
          }
          break;
        }
        case "out":
        case "eyes":
          this.stepGhost(g, dt);
          break;
      }
    }
  }

  private ghostSpeed(g: Ghost): number {
    if (g.state === "eyes") return SPEED.eyes;
    if (g.frightened) return SPEED.frightened;
    const col = Math.floor(g.x / TILE);
    const row = Math.floor(g.y / TILE);
    let s = SPEED.ghost;
    if (row === 14 && (col <= 5 || col >= 22)) s *= SPEED.tunnelMult; // туннель
    if (g.def.key === "blinky" && this.totalDots - this.dotsEaten <= 20 && this.frightTime <= 0)
      s = Math.max(s, SPEED.blinkyAngry);
    return s;
  }

  private stepGhost(g: Ghost, dt: number) {
    if (!g.toTile) this.chooseGhostNext(g);
    if (!g.toTile) return;
    g.progress += (this.ghostSpeed(g) * dt) / TILE;
    let guard = 0;
    while (g.progress >= 1 && guard++ < 4) {
      g.progress -= 1;
      g.fromTile = g.toTile;
      this.tunnelWrap(g);
      g.fromX = cx(g.fromTile);
      g.fromY = cy(g.fromTile);
      if (g.state === "eyes" && g.fromTile.x === DOOR_TILE.x && g.fromTile.y === DOOR_TILE.y) {
        g.state = "entering";
        g.x = g.fromX;
        g.y = g.fromY;
        g.toTile = null;
        return;
      }
      this.chooseGhostNext(g);
      if (!g.toTile) break;
    }
    const pos = moverPos(g);
    g.x = pos.x;
    g.y = pos.y;
  }

  private ghostTarget(g: Ghost): Vec {
    if (g.state === "eyes") return { ...DOOR_TILE };
    if (this.frightTime > 0) return { x: 0, y: 0 }; // не используется
    if (this.currentMode() === "scatter") return g.def.scatter;
    const p = this.pac.fromTile;
    const pd = this.pac.dir ?? "left";
    switch (g.def.key) {
      case "blinky":
        return p;
      case "pinky":
        return { x: p.x + DIRS[pd].x * 4, y: p.y + DIRS[pd].y * 4 };
      case "inky": {
        const b = this.ghosts[0].fromTile;
        const ax = p.x + DIRS[pd].x * 2, ay = p.y + DIRS[pd].y * 2;
        return { x: ax * 2 - b.x, y: ay * 2 - b.y };
      }
      case "clyde": {
        const dd = d2(g.fromTile.x, g.fromTile.y, p.x, p.y);
        return dd > 64 ? p : g.def.scatter; // 8 тайлов в квадрате
      }
    }
  }

  private chooseGhostNext(g: Ghost) {
    const cur = g.fromTile;
    const opts: DirName[] = [];
    for (const d of TURN_ORDER) {
      if (g.dir && d === OPPOSITE[g.dir]) continue;
      if (this.ghostWalkable({ x: cur.x + DIRS[d].x, y: cur.y + DIRS[d].y }, g)) opts.push(d);
    }
    if (opts.length === 0) {
      const back = g.dir ? OPPOSITE[g.dir] : "left";
      g.dir = back;
      g.toTile = { x: cur.x + DIRS[back].x, y: cur.y + DIRS[back].y };
      return;
    }
    let pick: DirName;
    if (g.frightened && g.state === "out") {
      pick = opts[Math.floor(Math.random() * opts.length)];
    } else {
      const target = this.ghostTarget(g);
      let best = Infinity;
      pick = opts[0];
      for (const d of opts) {
        const nx = cur.x + DIRS[d].x, ny = cur.y + DIRS[d].y;
        const dd = d2(nx, ny, target.x, target.y);
        if (dd < best) {
          best = dd;
          pick = d;
        }
      }
    }
    g.dir = pick;
    g.toTile = { x: cur.x + DIRS[pick].x, y: cur.y + DIRS[pick].y };
  }

  // ── столкновения ──
  private checkCollisions(demo: boolean) {
    const pp = moverPos(this.pac);
    const r2 = (TILE * 0.62) ** 2;
    for (const g of this.ghosts) {
      if (g.state !== "out" && g.state !== "eyes") continue;
      if (d2(pp.x, pp.y, g.x, g.y) > r2) continue;
      if (g.state === "eyes") continue;
      if (g.frightened) {
        this.combo = Math.min(this.combo + 1, 4);
        const pts = 200 * 2 ** (this.combo - 1);
        g.state = "eyes";
        g.frightened = false;
        this.burst(g.x, g.y, g.def.color, 14, 120);
        if (!demo) {
          this.score += pts;
          this.popup(g.x, g.y - 6, String(pts), "#7ef0ff");
          this.sfx.eatGhost();
          this.freeze = 0.3;
          this.shake = Math.min(10, this.shake + 4);
          this.checkExtraLife();
          this.emit();
        }
        return;
      }
      if (demo) {
        this.demoReset();
      } else {
        this.pacDie();
      }
      return;
    }
  }

  private demoReset() {
    this.resetPositions();
    const left = this.pellets.filter((p) => p.active).length;
    if (left < 60) {
      this.refillPellets();
      this.dotsEaten = 0;
    }
  }

  private pacDie() {
    this.lives--;
    this.phase = "dying";
    this.dyingT = 0;
    this.deathBurst = false;
    this.shake = 9;
    this.sfx.stopSiren();
    this.sfx.death();
    this.emit();
  }

  // ── точки / фрукт ──
  private checkPellets(demo: boolean) {
    const pp = moverPos(this.pac);
    for (const pl of this.pellets) {
      if (!pl.active) continue;
      if (d2(pp.x, pp.y, pl.x, pl.y) > 121) continue; // 11px
      pl.active = false;
      this.dotsEaten++;
      if (pl.power) {
        this.startFrighten(demo);
        if (!demo) {
          this.score += 50;
          this.sfx.power();
        }
        this.burst(pl.x, pl.y, COLORS.pac, 8, 90);
      } else {
        this.wakaGlow = 1;
        if (!demo) {
          this.score += 10;
          this.sfx.waka();
        }
        this.particles.push({
          x: pl.x, y: pl.y, vx: rand(-20, 20), vy: rand(-30, -6),
          life: 0.35, max: 0.35, color: COLORS.pellet, size: 2,
        });
      }
      if (!demo) {
        FRUIT_DOTS.forEach((n, i) => {
          if (!this.fruitSpawned[i] && this.dotsEaten >= n) {
            this.fruitSpawned[i] = true;
            this.fruit = { x: FRUIT_POS.x, y: FRUIT_POS.y, ttl: FRUIT_TTL };
          }
        });
        this.checkExtraLife();
        this.emit();
        if (this.dotsEaten >= this.totalDots) {
          this.phase = "cleared";
          this.clearT = 0;
          this.clearedShow = false;
          this.sfx.stopSiren();
          this.sfx.levelClear();
          this.saveHigh();
          this.emit();
          return;
        }
      } else if (this.pellets.filter((p) => p.active).length < 50) {
        this.refillPellets();
        this.dotsEaten = 0;
      }
      break;
    }
  }

  private startFrighten(demo: boolean) {
    this.frightTime = FRIGHT_TIME;
    this.combo = 0;
    for (const g of this.ghosts) {
      if (g.state === "out") {
        g.frightened = true;
        this.reverseGhost(g);
      } else if (g.state === "house" || g.state === "leaving") {
        g.frightened = true;
      }
    }
    if (!demo) this.sfx.startSiren();
  }

  private checkExtraLife() {
    if (!this.extraLifeGiven && this.score >= EXTRA_LIFE_SCORE) {
      this.extraLifeGiven = true;
      this.lives++;
      this.sfx.extraLife();
      const pp = moverPos(this.pac);
      this.popup(pp.x, pp.y - 12, "1UP", "#7CFC98");
      this.emit();
    }
  }

  private updateFruit(dt: number, demo: boolean) {
    if (!this.fruit) return;
    this.fruit.ttl -= dt;
    if (this.fruit.ttl <= 0) {
      this.fruit = null;
      return;
    }
    if (demo) return;
    const pp = moverPos(this.pac);
    if (d2(pp.x, pp.y, this.fruit.x, this.fruit.y) < 169) {
      this.score += FRUIT_SCORE;
      this.popup(this.fruit.x, this.fruit.y - 6, String(FRUIT_SCORE), "#ff5a5a");
      this.burst(this.fruit.x, this.fruit.y, "#ff3b30", 10, 100);
      this.sfx.fruit();
      this.fruit = null;
      this.emit();
    }
  }

  private saveHigh() {
    if (this.score > this.high) {
      this.high = this.score;
      try {
        localStorage.setItem("pacman.high", String(this.high));
      } catch { /* noop */ }
    }
  }

  // ── эффекты ──
  private burst(x: number, y: number, color: string, n: number, spd: number) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const v = rand(spd * 0.3, spd);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: rand(0.4, 0.9), max: 0.9, color, size: rand(2, 4),
      });
    }
  }

  private popup(x: number, y: number, text: string, color: string) {
    this.popups.push({ x, y, text, color, t: 0 });
  }

  private updateFx(dt: number) {
    this.shake = Math.max(0, this.shake - this.shake * 7 * dt - 3 * dt);
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 60 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const t of this.popups) t.t += dt;
    this.popups = this.popups.filter((t) => t.t < 1.1);
  }

  // ── HUD ──
  private buildHud(): Hud {
    return {
      phase: this.phase,
      score: this.score,
      high: this.high,
      lives: this.lives,
      muted: this.sfx.muted,
      clearedShow: this.clearedShow,
    };
  }

  private emit() {
    const h = this.buildHud();
    const c = this.hudCache;
    if (
      h.phase !== c.phase || h.score !== c.score || h.high !== c.high ||
      h.lives !== c.lives || h.muted !== c.muted || h.clearedShow !== c.clearedShow
    ) {
      this.hudCache = h;
      this.onHud(h);
    }
  }

  // ── отрисовка ──
  private buildMaze(white: boolean): HTMLCanvasElement {
    const c = document.createElement("canvas");
    const scale = Math.min(2, window.devicePixelRatio || 1);
    c.width = W * scale;
    c.height = H * scale;
    const g = c.getContext("2d")!;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    const dark = white ? "#e8e8ff" : COLORS.wallDark;
    const bright = white ? "#ffffff" : COLORS.wallBright;
    g.lineCap = "round";
    const isWall = (x: number, y: number) => {
      if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return false;
      return this.grid[y][x] === CELL_WALL;
    };
    const passes: Array<[number, string]> = [
      [TILE * 0.66, dark],
      [TILE * 0.24, bright],
    ];
    for (const [lw, color] of passes) {
      g.strokeStyle = color;
      g.lineWidth = lw;
      g.beginPath();
      for (let y = 0; y < ROWS; y++)
        for (let x = 0; x < COLS; x++) {
          if (!isWall(x, y)) continue;
          const px = x * TILE + TILE / 2, py = y * TILE + TILE / 2;
          let drawn = false;
          if (isWall(x + 1, y)) { g.moveTo(px, py); g.lineTo(px + TILE, py); drawn = true; }
          if (isWall(x, y + 1)) { g.moveTo(px, py); g.lineTo(px, py + TILE); drawn = true; }
          if (!drawn) { g.moveTo(px + 0.1, py); g.lineTo(px - 0.1, py); }
        }
      g.stroke();
    }
    // дверь домика
    g.strokeStyle = white ? "#ffffff" : COLORS.door;
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(13 * TILE + 2, 12 * TILE + TILE / 2);
    g.lineTo(15 * TILE - 2, 12 * TILE + TILE / 2);
    g.stroke();
    return c;
  }

  private draw() {
    const g = this.ctx;
    g.clearRect(0, 0, W, H);
    g.save();
    if (this.shake > 0.2) {
      g.translate(rand(-this.shake, this.shake) * 0.5, rand(-this.shake, this.shake) * 0.5);
    }

    // лабиринт (мигает белым при очистке уровня)
    const blinking =
      this.phase === "cleared" &&
      this.clearT < CLEAR_BLINK_TIME &&
      Math.floor(this.clearT / 0.18) % 2 === 0;
    g.drawImage(blinking ? this.mazeWhite : this.mazeNorm, 0, 0, W, H);

    // точки
    for (const p of this.pellets) {
      if (!p.active) continue;
      if (p.power) {
        const r = 5 + Math.sin(this.time * 7) * 1.7;
        g.fillStyle = COLORS.pellet;
        g.shadowColor = COLORS.pellet;
        g.shadowBlur = 10;
        g.beginPath();
        g.arc(p.x, p.y, Math.max(2.5, r), 0, Math.PI * 2);
        g.fill();
        g.shadowBlur = 0;
      } else {
        g.fillStyle = COLORS.pellet;
        g.fillRect(p.x - 2, p.y - 2, 4, 4);
      }
    }

    if (this.fruit) this.drawCherry(this.fruit.x, this.fruit.y);

    const showActors = this.phase !== "gameover" && this.phase !== "dying";
    if (showActors || this.phase === "cleared") {
      if (this.phase !== "cleared") for (const gh of this.ghosts) this.drawGhost(gh);
      this.drawPac();
    }
    if (this.phase === "dying") this.drawDyingPac();

    // частицы
    for (const p of this.particles) {
      g.globalAlpha = Math.max(0, p.life / p.max);
      g.fillStyle = p.color;
      g.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    g.globalAlpha = 1;

    // всплывающие очки
    g.textAlign = "center";
    g.font = '10px "Press Start 2P", monospace';
    for (const t of this.popups) {
      g.globalAlpha = Math.max(0, 1 - t.t / 1.1);
      g.fillStyle = t.color;
      g.fillText(t.text, t.x, t.y - t.t * 22);
    }
    g.globalAlpha = 1;
    g.restore();
  }

  private drawCherry(x: number, y: number) {
    const g = this.ctx;
    const bob = Math.sin(this.time * 5) * 1.5;
    g.save();
    g.translate(x, y + bob);
    g.strokeStyle = "#4bd964";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(-3, 1); g.quadraticCurveTo(0, -9, 4, -8);
    g.moveTo(4, 2); g.quadraticCurveTo(4, -6, 4, -8);
    g.stroke();
    g.fillStyle = "#ff3b30";
    g.shadowColor = "#ff3b30";
    g.shadowBlur = 8;
    g.beginPath(); g.arc(-3.5, 4, 4.6, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(4.5, 5, 4.6, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
    g.fillStyle = "rgba(255,255,255,.55)";
    g.beginPath(); g.arc(-5, 2.6, 1.4, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(3, 3.6, 1.4, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  private drawPac() {
    const g = this.ctx;
    const pp = moverPos(this.pac);
    const moving = this.pac.toTile !== null && (this.phase === "playing" || this.phase === "attract");
    const mouth = moving ? Math.abs(Math.sin(this.time * 15)) * 0.85 + 0.04 : 0.14;
    const rot =
      this.pac.dir === "left" ? Math.PI :
      this.pac.dir === "up" ? -Math.PI / 2 :
      this.pac.dir === "down" ? Math.PI / 2 : 0;
    g.save();
    g.translate(pp.x, pp.y);
    g.rotate(rot);
    g.fillStyle = COLORS.pac;
    g.shadowColor = "rgba(255,230,0,.9)";
    g.shadowBlur = 10 + this.wakaGlow * 8;
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, 8.6, mouth, Math.PI * 2 - mouth);
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
    g.restore();
  }

  private drawDyingPac() {
    const g = this.ctx;
    const p = Math.min(1, this.dyingT / (DYING_TIME * 0.85));
    const sweep = Math.max(0, (1 - p) * Math.PI * 2);
    if (sweep <= 0.02) return;
    g.save();
    g.translate(PAC_SPAWN_X, PAC_SPAWN_Y);
    g.rotate(-Math.PI / 2 + p * 2.2);
    g.fillStyle = COLORS.pac;
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, 8.6, Math.PI / 2, Math.PI / 2 + sweep);
    g.closePath();
    g.fill();
    g.restore();
  }

  private drawGhost(gh: Ghost) {
    const g = this.ctx;
    const r = 8.6;
    const flashing = gh.frightened && this.frightTime < 2 && Math.floor(this.time / 0.22) % 2 === 0;
    const body =
      gh.state === "eyes" ? null :
      gh.frightened ? (flashing ? COLORS.flashBody : COLORS.frightBody) :
      gh.def.color;
    const bob = Math.sin(this.time * 11 + gh.def.spawn.x) * 1.3;
    g.save();
    g.translate(gh.x, gh.y + (gh.state === "house" ? 0 : bob * 0.3));

    if (body) {
      g.fillStyle = body;
      if (!gh.frightened) {
        g.shadowColor = gh.def.color;
        g.shadowBlur = 7;
      }
      g.beginPath();
      g.arc(0, -1, r, Math.PI, 0);
      g.lineTo(r, 6);
      // волнистый подол
      const seg = (r * 2) / 3;
      const ph = gh.state === "house" ? 0 : bob;
      for (let i = 0; i < 3; i++) {
        const x0 = r - i * seg;
        const up = (i + Math.floor(this.time * 8)) % 2 === 0 ? ph : -ph;
        g.quadraticCurveTo(x0 - seg / 2, 6 + 3.2 + up, x0 - seg, 6);
      }
      g.closePath();
      g.fill();
      g.shadowBlur = 0;
    }

    // глаза / мордочка
    const lookX = gh.dir === "left" ? -2.2 : gh.dir === "right" ? 2.2 : 0;
    const lookY = gh.dir === "up" ? -2.2 : gh.dir === "down" ? 2.2 : 0;
    if (gh.frightened && gh.state !== "eyes") {
      g.fillStyle = flashing ? "#ff3b30" : COLORS.frightFace;
      g.fillRect(-4.4, -3.4, 2.6, 2.6);
      g.fillRect(1.8, -3.4, 2.6, 2.6);
      g.strokeStyle = g.fillStyle;
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(-5, 3.4);
      g.lineTo(-2.5, 1.6); g.lineTo(0, 3.4); g.lineTo(2.5, 1.6); g.lineTo(5, 3.4);
      g.stroke();
    } else {
      g.fillStyle = "#fff";
      g.beginPath(); g.ellipse(-3.6, -2.6, 3, 3.8, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(3.6, -2.6, 3, 3.8, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#2436ff";
      g.beginPath(); g.arc(-3.6 + lookX, -2.2 + lookY, 1.7, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(3.6 + lookX, -2.2 + lookY, 1.7, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
}
