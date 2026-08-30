// ─── PARATROOPER (Orion Software, 1982) · Apple II · логическое разрешение 280×192 ───

export const W = 280;
export const H = 192;
export const GROUND_Y = 170;

export const TURRET = {
  baseX: 140,
  baseHalf: 13,
  baseH: 14,
  pivotY: 158,
  barrelLen: 17,
  barrelW: 4,
  maxAngle: (85 * Math.PI) / 180,
  rotSpeed: 2.6, // рад/с с клавиатуры
  fireInterval: 0.3,
  shellCost: 2,
  reachDist: 15, // дистанция, с которой бегущий «залезает» на турель
};

export const SHELL = { speed: 245, gravity: 55 };

export const HELI = {
  altMin: 26,
  altMax: 92,
  baseSpeed: 20,
  maxSpeed: 46,
  dropInterval: [0.62, 1.0] as const,
};

export const TROOP = {
  openDelay: 0.42, // через сколько раскроется купол
  descent: 25, // скорость снижения с куполом
  swayFreq: [1.8, 3.0] as const,
  swayAmp: [9, 19] as const,
  fallGravity: 210,
  marchSpeed: 12.5,
  bodyH: 8,
  lineLen: 6,
};

export const SCORE = {
  heli: 25,
  trooper: 10, // в воздухе с куполом (попал в тело)
  chute: 5, // прострелен купол
  falling: 5, // падающий без купола
  landed: 5, // бегущий/сидящий
  extraLifeAt: 10000,
};

export const WAVES = { seconds: 18, pileLimit: 4, destroyDelay: 1.15 };

// ─── Палитра Apple II hi-res ───
export const PAL = {
  W: "#ffffff",
  P: "#ffb8de",
  M: "#dd0033", // десантник
  O: "#ff6a00", // купол / ствол
  Y: "#ffe600",
  G: "#00c800", // корпус вертолёта
  D: "#007800",
  C: "#00e5e5",
  R: "#f03030",
  B: "#3030ff",
};

// ─── Спрайты (пиксель-карты) ───
export const SPRITES: Record<string, string[]> = {
  canopy: [
    "....OOOOO....",
    "..OOOOOOOOO..",
    ".OOOOOOOOOOO.",
    ".OYOYOYOYOYO.",
    ".OOOOOOOOOOO.",
    "..O..O..O..O.",
  ],
  hang: [
    "..WWW..",
    "..WPW..",
    ".MMMMM.",
    "MMMMMMM",
    ".MMMMM.",
    ".MMMMM.",
    "..M.M..",
    ".M...M.",
  ],
  fallA: [
    "M.......M",
    ".M.....M.",
    "..WWWWW..",
    "..WPWPW..",
    "..WWWWW..",
    ".MMMMMMM.",
    ".MMMMMMM.",
    "..MMMMM..",
    "...M.M...",
  ],
  fallB: [
    ".........",
    "..WWWWW..",
    "..WPWPW..",
    "..WWWWW..",
    "MMMMMMMMM",
    ".MMMMMMM.",
    "..MMMMM..",
    "..M...M..",
    ".M.....M.",
  ],
  marchA: [
    "...WWW...",
    "...WPW...",
    "..MMMMM..",
    "..MMMMM..",
    ".MMMMMMMW",
    "..MMMMM..",
    "...MMM...",
    "..M...M..",
    ".M.....M.",
  ],
  marchB: [
    "...WWW...",
    "...WPW...",
    "..MMMMM..",
    "..MMMMM..",
    ".MMMMMMMW",
    "..MMMMM..",
    "...MMM...",
    "...M.M...",
    "...M.M...",
  ],
  sit: [
    "..WWW..",
    "..WPW..",
    ".MMMMM.",
    "MMMMMMM",
    "MMMMMMM",
    ".M...M.",
  ],
};

// ─── Пиксельный шрифт 3×5 (строки = 3-битные маски) ───
export const FONT: Record<string, number[]> = {
  "0": [7, 5, 5, 5, 7], "1": [2, 6, 2, 2, 7], "2": [7, 1, 7, 4, 7],
  "3": [7, 1, 7, 1, 7], "4": [5, 5, 7, 1, 1], "5": [7, 4, 7, 1, 7],
  "6": [7, 4, 7, 5, 7], "7": [7, 1, 1, 2, 2], "8": [7, 5, 7, 5, 7],
  "9": [7, 5, 7, 1, 7],
  A: [2, 5, 7, 5, 5], B: [6, 5, 6, 5, 6], C: [3, 4, 4, 4, 3],
  D: [6, 5, 5, 5, 6], E: [7, 4, 7, 4, 7], F: [7, 4, 7, 4, 4],
  G: [3, 4, 5, 5, 3], H: [5, 5, 7, 5, 5], I: [7, 2, 2, 2, 7],
  J: [1, 1, 1, 5, 2], K: [5, 5, 6, 5, 5], L: [4, 4, 4, 4, 7],
  M: [5, 7, 7, 5, 5], N: [7, 5, 5, 5, 7], O: [2, 5, 5, 5, 2],
  P: [7, 5, 7, 4, 4], Q: [2, 5, 5, 6, 3], R: [6, 5, 6, 5, 5],
  S: [3, 4, 2, 1, 6], T: [7, 2, 2, 2, 2], U: [5, 5, 5, 5, 7],
  V: [5, 5, 5, 5, 2], W: [5, 5, 5, 7, 7], X: [5, 5, 2, 5, 5],
  Y: [5, 5, 2, 2, 2], Z: [7, 1, 2, 4, 7],
  "-": [0, 0, 7, 0, 0], ".": [0, 0, 0, 0, 2], ":": [0, 2, 0, 2, 0],
  " ": [0, 0, 0, 0, 0],
};

export interface Hud {
  phase: "attract" | "playing" | "gameover" | "paused";
  score: number;
  hi: number;
  wave: number;
  muted: boolean;
}
