// ─── PAC-MAN • Level 1 — оригинальная сетка 28×31 (Atari/Namco, 1980) ───
// '#' стена • '.' точка • 'o' энерджайзер • '-' дверь домика • ' ' пустое место

export const TILE = 20;
export const COLS = 28;
export const ROWS = 31;
export const W = COLS * TILE; // 560
export const H = ROWS * TILE; // 620

export const MAZE_LAYOUT: string[] = [
  "############################",
  "#............##............#",
  "#.####.#####.##.#####.####.#",
  "#o####.#####.##.#####.####o#",
  "#.####.#####.##.#####.####.#",
  "#..........................#",
  "#.####.##.########.##.####.#",
  "#.####.##.########.##.####.#",
  "#......##....##....##......#",
  "######.#####.##.#####.######",
  "     #.#####.##.#####.#     ",
  "     #.##          ##.#     ",
  "     #.## ###--### ##.#     ",
  "######.## #      # ##.######",
  "      .   #      #   .      ",
  "######.## #      # ##.######",
  "     #.## ######## ##.#     ",
  "     #.##          ##.#     ",
  "     #.## ######## ##.#     ",
  "######.## ######## ##.######",
  "#............##............#",
  "#.####.#####.##.#####.####.#",
  "#.####.#####.##.#####.####.#",
  "#o..##.......  .......##..o#",
  "###.##.##.########.##.##.###",
  "###.##.##.########.##.##.###",
  "#......##....##....##......#",
  "#.##########.##.##########.#",
  "#.##########.##.##########.#",
  "#..........................#",
  "############################",
];

export const CELL_EMPTY = 0;
export const CELL_WALL = 1;
export const CELL_DOOR = 2;
export const CELL_PELLET = 3;
export const CELL_POWER = 4;

export type DirName = "up" | "down" | "left" | "right";

export interface Vec {
  x: number;
  y: number;
}

export const DIRS: Record<DirName, Vec> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export const OPPOSITE: Record<DirName, DirName> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};

// Классический приоритет на развилках (при равенстве дистанций): up > left > down > right
export const TURN_ORDER: DirName[] = ["up", "left", "down", "right"];

// Скорости, px/s (тайл = 20px)
export const SPEED = {
  pac: 170,
  ghost: 156,
  blinkyAngry: 172, // «Cruise Elroy», когда точек мало
  frightened: 96,
  eyes: 310,
  tunnelMult: 0.55,
};

// Scatter/Chase расписание (секунды), после — вечная погоня
export const MODE_TIMES = [7, 20, 7, 20, 5, 20, 5];

export const FRIGHT_TIME = 6; // уровень 1
export const READY_TIME = 2.0;
export const DYING_TIME = 1.9;
export const CLEAR_BLINK_TIME = 2.2;
export const EXTRA_LIFE_SCORE = 10000;
export const FRUIT_SCORE = 100;
export const FRUIT_DOTS = [70, 170];
export const FRUIT_TTL = 9;

// Точка появления фрукта — под домиком призраков
export const FRUIT_POS = { x: 14 * TILE, y: 17 * TILE + TILE / 2 };

export const PAC_SPAWN_TILE = { x: 14, y: 23 };
export const PAC_SPAWN_X = 14 * TILE; // 280, между тайлами — как в оригинале
export const PAC_SPAWN_Y = 23 * TILE + TILE / 2;

export const DOOR_TILE = { x: 14, y: 11 }; // тайл над дверью, куда слетаются «глаза»
export const HOUSE_EXIT_X = 14 * TILE + TILE / 2; // 290
export const HOUSE_TOP_Y = 11 * TILE + TILE / 2; // 230
export const HOUSE_Y = 280; // центр домика между 13 и 14 рядом

export interface GhostDef {
  key: "blinky" | "pinky" | "inky" | "clyde";
  name: string; // японское имя
  nick: string; // характеристика
  color: string;
  scatter: Vec; // уголscatter-зоны
  spawn: Vec; // стартовая позиция в пикселях
  inHouse: boolean;
  dotLimit: number; // выходит после N съеденных точек
  timeLimit: number; // ...или через N секунд
}

export const GHOST_DEFS: GhostDef[] = [
  {
    key: "blinky",
    name: "БЛИНКИ",
    nick: "ТЕНЬ",
    color: "#ff3b30",
    scatter: { x: 25, y: 0 },
    spawn: { x: HOUSE_EXIT_X, y: HOUSE_TOP_Y },
    inHouse: false,
    dotLimit: 0,
    timeLimit: 0,
  },
  {
    key: "pinky",
    name: "ПИНКИ",
    nick: "ХИТРУГА",
    color: "#ffb8ff",
    scatter: { x: 2, y: 0 },
    spawn: { x: 14 * TILE, y: HOUSE_Y },
    inHouse: true,
    dotLimit: 0,
    timeLimit: 1.5,
  },
  {
    key: "inky",
    name: "ИНКИ",
    nick: "СЛАБАК",
    color: "#00ffff",
    scatter: { x: 27, y: 30 },
    spawn: { x: 250, y: HOUSE_Y },
    inHouse: true,
    dotLimit: 30,
    timeLimit: 12,
  },
  {
    key: "clyde",
    name: "КЛАЙД",
    nick: "ГЛУПЫШ",
    color: "#ffb852",
    scatter: { x: 0, y: 30 },
    spawn: { x: 310, y: HOUSE_Y },
    inHouse: true,
    dotLimit: 60,
    timeLimit: 26,
  },
];

export const COLORS = {
  wallDark: "#10106e",
  wallBright: "#3d3dff",
  door: "#ffb8ff",
  pellet: "#ffb897",
  pac: "#ffe600",
  frightBody: "#2121de",
  frightFace: "#ffb8ae",
  flashBody: "#f4f4ff",
  text: "#ffe600",
};
