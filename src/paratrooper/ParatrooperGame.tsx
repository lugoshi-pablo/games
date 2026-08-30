import { useEffect, useRef, useState } from "react";
import { ParatrooperEngine } from "./engine";
import type { Hud } from "./constants";

const initialHud: Hud = { phase: "attract", score: 0, hi: 0, wave: 1, muted: false };

export default function ParatrooperGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<ParatrooperEngine | null>(null);
  const [hud, setHud] = useState<Hud>(initialHud);

  useEffect(() => {
    if (!canvasRef.current) return;
    const eng = new ParatrooperEngine(canvasRef.current, setHud);
    engineRef.current = eng;
    eng.init();
    return () => {
      eng.destroy();
      engineRef.current = null;
    };
  }, []);

  const eng = () => engineRef.current;

  return (
    <div className="arcade-bg min-h-screen w-full flex flex-col items-center px-3 py-4 md:py-6 select-none">
      {/* маркиза */}
      <header className="mb-3 text-center md:mb-4">
        <h1 className="marquee-title font-display text-2xl leading-none text-[#ffe600] md:text-4xl tracking-widest">
          PARATROOPER
        </h1>
        <p className="mt-2 font-body text-[13px] tracking-[0.25em] text-[#8b93d8] md:text-sm">
          ORION SOFTWARE · APPLE II · 1982 · РЕМЕЙК
        </p>
      </header>

      {/* экран автомата */}
      <div className="relative w-full max-w-[720px]">
        <div className="rounded-[14px] border-2 border-[#2b2f6e] bg-[#070818] p-2 shadow-[0_0_46px_rgba(61,61,255,0.25),inset_0_0_60px_rgba(0,0,0,0.9)] md:p-3">
          <div className="relative overflow-hidden rounded-[8px]">
            <canvas
              ref={canvasRef}
              className="block h-auto w-full cursor-crosshair touch-none"
              style={{ imageRendering: "pixelated", aspectRatio: "280 / 192" }}
            />
            {/* CRT */}
            <div className="scanlines absolute inset-0" />
            <div className="crt-vignette absolute inset-0" />

            {/* титульный экран */}
            {hud.phase === "attract" && (
              <div
                className="absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-3 bg-[rgba(2,3,12,0.55)] text-center"
                onPointerDown={() => eng()?.startGame()}
              >
                <div className="font-display text-3xl text-[#ffe600] md:text-5xl marquee-title tracking-widest">
                  PARATROOPER
                </div>
                <div className="font-body text-sm text-[#c9cdf5] md:text-base">
                  © 1982 ORION SOFTWARE · РЕМЕЙК
                </div>
                <div className="mt-2 font-display text-[10px] text-[#7ef0ff] blink-arcade md:text-xs">
                  НАЖМИТЕ ENTER ИЛИ ТАПНИТЕ
                </div>
                <div className="mt-3 grid grid-cols-2 gap-x-8 gap-y-1 font-body text-[13px] text-[#9aa3e8] md:text-sm">
                  <span>← → / A D — прицел</span>
                  <span>МЫШЬ — наводка</span>
                  <span>ПРОБЕЛ / КЛИК — огонь</span>
                  <span>P — пауза · M — звук</span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-x-10 gap-y-1 font-body text-[13px] md:text-sm">
                  <span className="text-left text-[#8b93d8]">ВЕРТОЛЁТ</span>
                  <span className="text-right text-[#ffe600]">25</span>
                  <span className="text-left text-[#8b93d8]">ДЕСАНТНИК</span>
                  <span className="text-right text-[#ffe600]">10</span>
                  <span className="text-left text-[#8b93d8]">КУПОЛ / ПАДАЮЩИЙ</span>
                  <span className="text-right text-[#ffe600]">5</span>
                  <span className="text-left text-[#8b93d8]">ВЫСТРЕЛ</span>
                  <span className="text-right text-[#ff6a6a]">−2</span>
                </div>
                <div className="mt-3 max-w-[420px] px-4 font-body text-[12px] leading-snug text-[#6f77bd] md:text-[13px]">
                  Не давайте десанту добраться до турели: четверо на куполе — и пушке конец.
                  Если боец приземлится прямо на орудие — мгновенное поражение.
                </div>
              </div>
            )}

            {/* пауза */}
            {hud.phase === "paused" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[rgba(2,3,12,0.72)]">
                <div className="font-display text-xl text-[#7ef0ff] md:text-2xl">ПАУЗА</div>
                <button className="pixel-btn" onClick={() => eng()?.togglePause()}>
                  Продолжить (P)
                </button>
              </div>
            )}

            {/* game over */}
            {hud.phase === "gameover" && (
              <div
                className="absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-3 bg-[rgba(20,2,6,0.6)] text-center"
                onPointerDown={() => eng()?.startGame()}
              >
                <div className="font-display text-2xl text-[#ff4b3e] md:text-4xl tracking-widest">GAME OVER</div>
                <div className="font-body text-base text-[#c9cdf5] md:text-lg">
                  ТУРЕЛЬ УНИЧТОЖЕНА · ВОЛНА {hud.wave}
                </div>
                <div className="mt-1 font-display text-sm text-[#ffe600] md:text-base">
                  СЧЁТ {hud.score}
                </div>
                {hud.score > 0 && hud.score >= hud.hi && (
                  <div className="blink-arcade font-display text-[10px] text-[#7ef0ff]">НОВЫЙ РЕКОРД!</div>
                )}
                <div className="font-body text-sm text-[#8b93d8]">РЕКОРД {hud.hi}</div>
                <div className="mt-2 font-display text-[10px] text-[#7ef0ff] blink-arcade">
                  ENTER — ЕЩЁ РАЗ
                </div>
              </div>
            )}
          </div>
        </div>

        {/* панель под экраном */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex gap-2">
            <button
              className="pixel-btn"
              onClick={() => eng()?.togglePause()}
              disabled={hud.phase !== "playing" && hud.phase !== "paused"}
            >
              {hud.phase === "paused" ? "Играть" : "Пауза"}
            </button>
            <button className="pixel-btn" onClick={() => eng()?.toggleMute()}>
              {hud.muted ? "Звук: выкл" : "Звук: вкл"}
            </button>
          </div>
          <div className="hidden items-center gap-4 font-body text-[13px] text-[#6f77bd] md:flex">
            <span>СЧЁТ <b className="text-[#ffe600]">{hud.score}</b></span>
            <span>РЕКОРД <b className="text-[#7ef0ff]">{hud.hi}</b></span>
            <span>ВОЛНА <b className="text-[#c9cdf5]">{hud.wave}</b></span>
          </div>
        </div>
      </div>

      <footer className="mt-4 text-center font-body text-[12px] text-[#565d9e] md:text-[13px]">
        ← → — прицел · ПРОБЕЛ — огонь · P — пауза · M — звук · мышь/тач — наводка и выстрел
      </footer>
    </div>
  );
}
