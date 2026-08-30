import { useEffect, useRef, useState } from "react";
import { Engine } from "./game/engine";
import type { Hud } from "./game/engine";
import type { DirName } from "./game/constants";
import { GHOST_DEFS } from "./game/constants";

// ── SVG-спрайты ──
function GhostSvg({ color, size = 20 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M2 18 V9 a8 8 0 0 1 16 0 V18 l-2.66-2 -2.67 2 -2.67-2 -2.67 2 -2.67-2 Z"
        fill={color}
      />
      <ellipse cx="7" cy="8.4" rx="2.4" ry="3" fill="#fff" />
      <ellipse cx="13" cy="8.4" rx="2.4" ry="3" fill="#fff" />
      <circle cx="7.8" cy="9.2" r="1.3" fill="#2436ff" />
      <circle cx="13.8" cy="9.2" r="1.3" fill="#2436ff" />
    </svg>
  );
}

function PacIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 10 L17.6 4.6 A9.2 9.2 0 1 0 17.6 15.4 Z" fill="#ffe600" />
    </svg>
  );
}

function CherryIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <path d="M7 9 Q9 3 13 2 M13 10 Q13 4 13 2" stroke="#4bd964" strokeWidth="1.6" fill="none" />
      <circle cx="6.5" cy="13" r="4.4" fill="#ff3b30" />
      <circle cx="13.5" cy="14" r="4.4" fill="#ff3b30" />
      <circle cx="5.2" cy="11.6" r="1.2" fill="rgba(255,255,255,.6)" />
    </svg>
  );
}

function Chevron({ rot }: { rot: number }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      style={{ transform: `rotate(${rot}deg)` }}
      aria-hidden="true"
    >
      <path d="M12 5 L20 15 H4 Z" fill="currentColor" />
    </svg>
  );
}

const pad = (n: number) => String(n).padStart(6, "0");

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engRef = useRef<Engine | null>(null);
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const [hud, setHud] = useState<Hud>({
    phase: "attract",
    score: 0,
    high: 0,
    lives: 3,
    muted: false,
    clearedShow: false,
  });

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const eng = new Engine(cv, setHud);
    eng.init();
    engRef.current = eng;
    return () => {
      eng.destroy();
      engRef.current = null;
    };
  }, []);

  const dir = (d: DirName) => engRef.current?.setDir(d);
  const eng = () => engRef.current;

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchRef.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touchRef.current;
    touchRef.current = null;
    if (!s) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) dir(dx > 0 ? "right" : "left");
    else dir(dy > 0 ? "down" : "up");
  };

  const newRecord = hud.score > 0 && hud.score >= hud.high;

  return (
    <div className="arcade-bg relative min-h-screen overflow-hidden">
      {/* парящая фоновая живность */}
      <div className="pointer-events-none absolute inset-0 hidden lg:block" aria-hidden="true">
        <div className="floaty absolute left-[6%] top-[18%] opacity-15"><GhostSvg color="#ff3b30" size={46} /></div>
        <div className="floaty-slow absolute right-[7%] top-[30%] opacity-15"><GhostSvg color="#00ffff" size={38} /></div>
        <div className="floaty absolute left-[10%] bottom-[16%] opacity-12"><GhostSvg color="#ffb8ff" size={34} /></div>
        <div className="floaty-slow absolute right-[12%] bottom-[24%] opacity-12"><GhostSvg color="#ffb852" size={52} /></div>
        <div className="floaty absolute left-[20%] top-[55%] opacity-20"><PacIcon size={22} /></div>
        <div className="floaty-slow absolute right-[22%] top-[12%] opacity-20"><PacIcon size={16} /></div>
      </div>

      <main className="relative z-10 mx-auto flex max-w-[700px] flex-col items-center px-3 pb-10 pt-6 md:pt-10">
        {/* ── маркиза ── */}
        <header className="mb-4 text-center">
          <div className="flex items-center justify-center gap-4">
            <GhostSvg color="#ff3b30" size={26} />
            <h1 className="marquee-title font-display text-3xl text-pac md:text-5xl">
              PAC-MAN
            </h1>
            <GhostSvg color="#00ffff" size={26} />
          </div>
          <p className="mt-2 font-body text-lg tracking-[0.35em] text-[#7c84c9] md:text-xl">
            NAMCO · ATARI 2600 · 1980 · УРОВЕНЬ 1
          </p>
        </header>

        {/* ── корпус автомата ── */}
        <section
          className="w-full max-w-[600px] rounded-lg border-[6px] border-[#151737] bg-panel"
          style={{
            boxShadow:
              "0 0 0 2px #05061a, 0 0 44px rgba(61,61,255,.28), 0 0 110px rgba(255,230,0,.07), inset 0 0 34px rgba(0,0,0,.75)",
          }}
        >
          {/* верхний HUD */}
          <div className="flex items-end justify-between px-4 pb-2 pt-3 font-display text-[9px] md:text-[10px]">
            <div>
              <div className="font-body text-base leading-none text-[#7c84c9]">СЧЁТ</div>
              <div className="mt-1 text-pac">{pad(hud.score)}</div>
            </div>
            <div className="text-center">
              <div className="font-body text-base leading-none text-[#7c84c9]">РЕКОРД</div>
              <div className="mt-1 text-ghostcyan">{pad(hud.high)}</div>
            </div>
            <div className="text-right">
              <div className="font-body text-base leading-none text-[#7c84c9]">УРОВЕНЬ</div>
              <div className="mt-1 text-white">1</div>
            </div>
          </div>

          {/* экран */}
          <div
            className="relative mx-auto w-full overflow-hidden bg-[#03040c] select-none"
            style={{ aspectRatio: "560 / 620" }}
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
          >
            <canvas
              ref={canvasRef}
              className="block h-full w-full"
              onClick={() => eng()?.pressStart()}
            />
            <div className="scanlines absolute inset-0" />
            <div className="crt-vignette absolute inset-0" />

            {/* ── ATTRACT ── */}
            {hud.phase === "attract" && (
              <div
                role="button"
                tabIndex={0}
                className="absolute inset-0 flex w-full cursor-pointer flex-col items-center justify-between bg-[rgba(3,4,12,0.72)] py-6 text-center outline-none"
                onClick={() => eng()?.pressStart()}
              >
                <div>
                  <div className="marquee-title font-display text-2xl text-pac md:text-4xl">PAC-MAN</div>
                  <div className="mt-2 font-body text-xl tracking-[0.3em] text-[#8b93d8]">
                    ПЕРВЫЙ УРОВЕНЬ · РИМЕЙК
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <div className="mb-1 font-body text-lg tracking-[0.4em] text-arcade">— ХАРАКТЕРЫ —</div>
                  {GHOST_DEFS.map((g) => (
                    <div key={g.key} className="flex items-center justify-center gap-3">
                      <GhostSvg color={g.color} size={20} />
                      <span className="font-display text-[10px]" style={{ color: g.color }}>
                        {g.name}
                      </span>
                      <span className="font-body text-lg text-[#8b93d8]">— {g.nick}</span>
                    </div>
                  ))}
                </div>
                <div>
                  <div className="blink-arcade font-display text-[10px] text-pac md:text-xs">
                    НАЖМИТЕ ENTER ИЛИ ТАПНИТЕ
                  </div>
                  <div className="mt-2 font-body text-lg text-[#8b93d8]">
                    СТРЕЛКИ / WASD — движение · P — пауза · M — звук
                  </div>
                </div>
              </div>
            )}

            {/* ── READY ── */}
            {hud.phase === "ready" && (
              <div className="pointer-events-none absolute inset-0">
                <div
                  className="blink-arcade absolute left-1/2 -translate-x-1/2 font-display text-xs text-pac md:text-sm"
                  style={{ top: "53%", textShadow: "0 0 14px rgba(255,230,0,.8)" }}
                >
                  ГОТОВЬТЕСЬ!
                </div>
              </div>
            )}

            {/* ── ПАУЗА ── */}
            {hud.phase === "paused" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[rgba(3,4,12,0.78)]">
                <div className="font-display text-xl text-ghostcyan" style={{ textShadow: "0 0 18px rgba(0,255,255,.7)" }}>
                  ПАУЗА
                </div>
                <div className="font-body text-xl text-[#8b93d8]">P или ESC — продолжить</div>
              </div>
            )}

            {/* ── GAME OVER ── */}
            {hud.phase === "gameover" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-[rgba(3,4,12,0.82)] px-4 text-center">
                <div
                  className="font-display text-lg text-ghostred md:text-2xl"
                  style={{ textShadow: "0 0 18px rgba(255,59,48,.75)" }}
                >
                  ИГРА ОКОНЧЕНА
                </div>
                <div className="font-body text-2xl leading-relaxed text-[#dfe3ff]">
                  СЧЁТ: <span className="text-pac">{hud.score}</span>
                  <br />
                  РЕКОРД: <span className="text-ghostcyan">{hud.high}</span>
                </div>
                {newRecord && (
                  <div className="blink-arcade font-display text-[10px] text-pac">★ НОВЫЙ РЕКОРД ★</div>
                )}
                <div className="blink-arcade font-display text-[10px] text-white">ENTER — ИГРАТЬ СНОВА</div>
              </div>
            )}

            {/* ── УРОВЕНЬ ПРОЙДЕН ── */}
            {hud.phase === "cleared" && hud.clearedShow && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-[rgba(3,4,12,0.7)] px-4 text-center">
                <div
                  className="font-display text-base text-pac md:text-xl"
                  style={{ textShadow: "0 0 20px rgba(255,230,0,.8)" }}
                >
                  УРОВЕНЬ 1 ПРОЙДЕН!
                </div>
                <GhostSvg color="#ffe600" size={40} />
                <div className="font-body text-2xl text-[#dfe3ff]">
                  СЧЁТ: <span className="text-pac">{hud.score}</span>
                </div>
                <div className="blink-arcade font-display text-[10px] text-white">ENTER — ЕЩЁ РАЗ</div>
              </div>
            )}
          </div>

          {/* нижний HUD */}
          <div className="flex items-center justify-between gap-2 border-t-2 border-[#151737] px-4 py-2">
            <div className="flex items-center gap-1.5">
              {Array.from({ length: Math.max(0, Math.min(hud.lives, 6)) }).map((_, i) => (
                <PacIcon key={i} size={15} />
              ))}
              {hud.lives > 6 && <span className="font-body text-lg text-pac">×{hud.lives}</span>}
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden items-center gap-1 font-body text-lg text-[#8b93d8] sm:flex">
                <CherryIcon size={16} /> 100
              </span>
              <button className="pixel-btn" onClick={() => eng()?.togglePause()}>
                {hud.phase === "paused" ? "Дальше" : "Пауза"}
              </button>
              <button className="pixel-btn" onClick={() => eng()?.toggleMute()}>
                {hud.muted ? "Звук: выкл" : "Звук: вкл"}
              </button>
            </div>
          </div>
        </section>

        {/* ── сенсорный D-pad ── */}
        <div className="touch-only mt-5 w-48 grid-cols-3 gap-2">
          <div />
          <button className="dpad-btn h-14" onPointerDown={(e) => { e.preventDefault(); dir("up"); }} aria-label="Вверх">
            <Chevron rot={0} />
          </button>
          <div />
          <button className="dpad-btn h-14" onPointerDown={(e) => { e.preventDefault(); dir("left"); }} aria-label="Влево">
            <Chevron rot={-90} />
          </button>
          <button
            className="dpad-btn h-14 font-display text-[9px] text-pac"
            onPointerDown={(e) => { e.preventDefault(); eng()?.pressStart(); }}
            aria-label="Старт"
          >
            ОК
          </button>
          <button className="dpad-btn h-14" onPointerDown={(e) => { e.preventDefault(); dir("right"); }} aria-label="Вправо">
            <Chevron rot={90} />
          </button>
          <div />
          <button className="dpad-btn h-14" onPointerDown={(e) => { e.preventDefault(); dir("down"); }} aria-label="Вниз">
            <Chevron rot={180} />
          </button>
          <div />
        </div>

        {/* ── памятка ── */}
        <footer className="mt-5 text-center font-body text-xl leading-relaxed text-[#7c84c9]">
          <p>
            СТРЕЛКИ / WASD — движение · ENTER — старт · P / ESC — пауза · M — звук · на телефоне — свайпы и D-pad
          </p>
          <p className="text-[#5b63a3]">
            точка 10 · энерджайзер 50 · призрак 200–1600 · вишня 100 · дополнительная жизнь — 10 000 очков
          </p>
        </footer>
      </main>
    </div>
  );
}
