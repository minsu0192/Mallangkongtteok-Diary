import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { MalangSpeciesId } from "./malangSpecies";

// Touch ripple + per-species signature particles, drawn with CSS shapes only
// (no emoji, no image assets), so the bundle does not grow.
type ParticleShape = "dot" | "star" | "heart" | "drop" | "crumb" | "puff" | "ring";

const SPECIES_PARTICLES: Record<MalangSpeciesId, { shape: ParticleShape; colors: string[]; rise?: boolean }> = {
  potato: { shape: "dot", colors: ["#c98d56", "#a3663d", "#e8c39a"] }, // 흙먼지
  saltBread: { shape: "crumb", colors: ["#bddd68", "#78a845", "#f5ffc6"] }, // 메론 부스러기
  beachBall: { shape: "crumb", colors: ["#ff8fa3", "#ffd166", "#6ec6e8", "#95d66e"] }, // 색종이
  peach: { shape: "heart", colors: ["#ff9db0", "#ffc0b1", "#ee8f91"] },
  custard: { shape: "drop", colors: ["#fff5c4", "#ffd990", "#ffffff"] }, // 크림 방울
  soap: { shape: "ring", colors: ["#bfe9ff", "#ffd9f2", "#fff3b0"], rise: true }, // 거품
  waterMochi: { shape: "drop", colors: ["#aee9f2", "#5bb8cf", "#e6fbff"] },
  cloud: { shape: "puff", colors: ["#ffffff", "#eef4ff", "#dce9f8"], rise: true }, // 솜뭉치
  greenApple: { shape: "crumb", colors: ["#e8ad61", "#bd743b", "#fff0bd"] }, // 바삭 부스러기 (군만두)
  cottonCandy: { shape: "puff", colors: ["#ffe5a1", "#f7c873", "#fff3d6"], rise: true }, // 김 (꿀호떡)
  chocolateIceCream: { shape: "dot", colors: ["#d9c3a5", "#b08968", "#ffffff"] }, // 곰돌이 발자국 톤
  donut: { shape: "heart", colors: ["#ffb7c9", "#ffd9e2", "#f7f3ea"] }, // 야옹이
  crystalBall: { shape: "dot", colors: ["#ffcf4d", "#ffe89a", "#ffffff"] }, // 노른자 점 (계란후라이)
  rocket: { shape: "star", colors: ["#ffb35c", "#ffd166", "#ff8f5c"] },
  fullMoon: { shape: "star", colors: ["#ffe89a", "#fff6cf", "#ffffff"] },
  clock: { shape: "crumb", colors: ["#d9b878", "#b29161", "#f7e5bd"] }, // 톱니 조각 톤
  star: { shape: "star", colors: ["#ffd166", "#fff3b0", "#ffffff"], rise: true }, // 소원 별빛
};

type Burst = {
  id: number;
  x: number;
  y: number;
  speciesId: MalangSpeciesId;
  strong: boolean;
  seed: number;
};

export default function TouchEffects({ speciesId }: { speciesId: MalangSpeciesId }) {
  const [bursts, setBursts] = useState<Burst[]>([]);
  const idRef = useRef(0);
  const speciesRef = useRef(speciesId);
  speciesRef.current = speciesId;

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target?.closest?.(".softbody-app")) return;
      // Menu sheet has no dialog role, so exclude it (and the dock/chip
      // chrome) explicitly: particles must not burst inside menus.
      if (target.closest("button, a, input, summary, [role='dialog'], .menu-sheet, .quick-dock, .progress-chip, .mission-toast")) return;
      const id = ++idRef.current;
      const burst: Burst = {
        id,
        x: event.clientX,
        y: event.clientY,
        speciesId: speciesRef.current,
        strong: event.pressure >= 0.72,
        seed: Math.random(),
      };
      setBursts((prev) => [...prev.slice(-5), burst]);
      window.setTimeout(() => {
        setBursts((prev) => prev.filter((entry) => entry.id !== id));
      }, 950);
    };
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, []);

  return (
    <div className="touch-effects" aria-hidden="true">
      {bursts.map((burst) => {
        const config = SPECIES_PARTICLES[burst.speciesId];
        // 별말랑이는 만질 때 별이 뾰로롱 더 많이, 더 멀리 튀어나온다.
        const isStar = burst.speciesId === "star";
        const count = isStar ? (burst.strong ? 26 : 18) : burst.strong ? 14 : 9;
        return (
          <div key={burst.id} className="touch-burst" style={{ left: burst.x, top: burst.y }}>
            <span className="touch-ripple" />
            {Array.from({ length: count }, (_, i) => {
              const angle = (360 / count) * i + burst.seed * 40;
              const distance = (isStar ? (burst.strong ? 112 : 88) : burst.strong ? 74 : 54) * (0.7 + ((i * 37 + Math.floor(burst.seed * 100)) % 10) / 18);
              const rise = config.rise ? -34 : 16;
              const style = {
                "--fx-x": `${Math.cos((angle * Math.PI) / 180) * distance}px`,
                "--fx-y": `${Math.sin((angle * Math.PI) / 180) * distance + rise}px`,
                "--fx-color": config.colors[i % config.colors.length],
                "--fx-delay": `${(i % 4) * 24}ms`,
                "--fx-size": `${(isStar ? 13 : 9) + ((i * 13) % 8)}px`,
              } as CSSProperties;
              return <span key={i} className={`touch-particle fx-${config.shape}`} style={style} />;
            })}
            {burst.strong &&
              Array.from({ length: 5 }, (_, i) => {
                const angle = (360 / 5) * i + 24;
                const style = {
                  "--fx-x": `${Math.cos((angle * Math.PI) / 180) * 96}px`,
                  "--fx-y": `${Math.sin((angle * Math.PI) / 180) * 96 - 10}px`,
                  "--fx-color": "#ffd166",
                  "--fx-delay": "40ms",
                  "--fx-size": "15px",
                } as CSSProperties;
                return <span key={`star-${i}`} className="touch-particle fx-star" style={style} />;
              })}
          </div>
        );
      })}
    </div>
  );
}
