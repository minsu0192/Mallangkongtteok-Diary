import { useId } from "react";
import { MALANG_SPECIES, type MalangSpeciesId } from "./malangSpecies";

/**
 * 종별 얼굴 썸네일. malangSpecies의 geometryColors/facePalette/geometryShape를
 * 그대로 읽어 SVG 도형만으로 그린다(이모지·이미지 파일 없음).
 * 3D 캐릭터와 같은 색/볼터치/표정을 써서 카드에서도 같은 친구로 보이게 한다.
 */

interface FaceLayout {
  eyeY: number;
  eyeGap: number;
  mouthY: number;
  blushY: number;
  blushGap: number;
  scale?: number;
}

const DEFAULT_FACE: FaceLayout = { eyeY: 64, eyeGap: 15, mouthY: 76, blushY: 74, blushGap: 27 };

const FACE_LAYOUTS: Partial<Record<MalangSpeciesId, FaceLayout>> = {
  crystalBall: { eyeY: 56, eyeGap: 10, mouthY: 67, blushY: 64, blushGap: 17, scale: 0.85 },
  rocket: { eyeY: 47, eyeGap: 6.5, mouthY: 55, blushY: 56, blushGap: 21, scale: 0.8 },
  fullMoon: { eyeY: 70, eyeGap: 14, mouthY: 82, blushY: 80, blushGap: 25 },
  clock: { eyeY: 58, eyeGap: 14, mouthY: 82, blushY: 72, blushGap: 26 },
  chocolateIceCream: { eyeY: 62, eyeGap: 16, mouthY: 86, blushY: 74, blushGap: 28 },
  donut: { eyeY: 66, eyeGap: 16, mouthY: 80, blushY: 76, blushGap: 29 },
  soap: { eyeY: 64, eyeGap: 15, mouthY: 76, blushY: 74, blushGap: 29 },
  waterMochi: { eyeY: 70, eyeGap: 14, mouthY: 82, blushY: 80, blushGap: 25 },
  greenApple: { eyeY: 68, eyeGap: 15, mouthY: 80, blushY: 78, blushGap: 28 },
  cottonCandy: { eyeY: 66, eyeGap: 15, mouthY: 78, blushY: 76, blushGap: 28 },
};

/** 슈크림처럼 둘레가 울퉁불퉁한 실루엣 경로를 만든다. */
function scallopPath(cx: number, cy: number, radius: number, bumps: number, bumpRadius: number): string {
  const points: Array<[number, number]> = [];
  for (let i = 0; i < bumps; i += 1) {
    const angle = (i / bumps) * Math.PI * 2 - Math.PI / 2;
    points.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]);
  }
  let path = `M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  for (let i = 1; i <= bumps; i += 1) {
    const [x, y] = points[i % bumps];
    path += ` A ${bumpRadius} ${bumpRadius} 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return `${path} Z`;
}

export default function SpeciesThumbnail({
  speciesId,
  locked = false,
  className = "",
}: {
  speciesId: MalangSpeciesId;
  locked?: boolean;
  className?: string;
}) {
  const species = MALANG_SPECIES[speciesId];
  const { geometryColors: colors, facePalette: face, geometryShape: shape } = species;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const gradientId = `thumb-grad-${uid}`;
  const clipId = `thumb-clip-${uid}`;
  const fill = `url(#${gradientId})`;
  const stroke = colors.outer;
  const layout = FACE_LAYOUTS[speciesId] ?? DEFAULT_FACE;
  const faceScale = layout.scale ?? 1;

  const body = (() => {
    switch (speciesId) {
      case "saltBread":
        return (
          <>
            <clipPath id={clipId}>
              <ellipse cx="60" cy="66" rx="46" ry="40" />
            </clipPath>
            <ellipse cx="60" cy="66" rx="46" ry="40" fill={fill} stroke={stroke} strokeWidth="2.5" />
            <g clipPath={`url(#${clipId})`} stroke={stroke} strokeWidth="3" opacity="0.4">
              {[-56, -42, -28, -14, 0, 14, 28, 42, 56].map((offset) => (
                <line key={`a${offset}`} x1={60 + offset - 34} y1="18" x2={60 + offset + 34} y2="114" />
              ))}
              {[-56, -42, -28, -14, 0, 14, 28, 42, 56].map((offset) => (
                <line key={`b${offset}`} x1={60 + offset + 34} y1="18" x2={60 + offset - 34} y2="114" />
              ))}
            </g>
          </>
        );
      case "beachBall":
        return (
          <>
            <circle cx="60" cy="64" r="42" fill="#ffffff" stroke={stroke} strokeWidth="2.5" />
            <path d="M60 22 A42 42 0 0 0 60 106 C42 88 42 40 60 22 Z" fill="#ff7d7d" />
            <path d="M60 22 A42 42 0 0 1 60 106 C78 88 78 40 60 22 Z" fill="#ffd94d" />
            <path d="M60 22 C44 42 44 86 60 106 C76 86 76 42 60 22 Z" fill="#6ec6e8" />
            <ellipse cx="60" cy="25" rx="11" ry="5.5" fill="#ffffff" stroke={stroke} strokeWidth="2" />
          </>
        );
      case "peach":
        return (
          <>
            <path d="M62 30 C70 15 87 12 94 14 C92 27 79 35 64 33 Z" fill="#7fbf6a" stroke="#5a9a4a" strokeWidth="2.5" strokeLinejoin="round" />
            <path
              d="M60 36 C52 25 34 25 27 41 C19 59 30 93 48 103 C55 107 65 107 72 103 C90 93 101 59 93 41 C86 25 68 25 60 36 Z"
              fill={fill}
              stroke={stroke}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <path d="M60 38 C56 57 56 82 60 101" fill="none" stroke={stroke} strokeWidth="2.5" opacity="0.35" strokeLinecap="round" />
          </>
        );
      case "custard":
        return (
          <>
            <path d={scallopPath(60, 68, 34, 10, 13)} fill={fill} stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" />
            <g fill="none" stroke={face.spotColor} strokeWidth="2.2" opacity="0.5" strokeLinecap="round">
              <path d="M34 48 L42 56 L38 64" />
              <path d="M84 44 L78 53 L84 60" />
              <path d="M46 96 L54 90" />
            </g>
            <circle cx="60" cy="31" r="10" fill={colors.filling ?? "#fff5c4"} stroke={stroke} strokeWidth="2.5" />
            <circle cx="56" cy="27" r="3" fill="#ffffff" opacity="0.8" />
          </>
        );
      case "soap":
        return (
          <>
            <rect x="14" y="42" width="92" height="52" rx="24" fill={fill} stroke={stroke} strokeWidth="2.5" />
            <rect x="24" y="50" width="72" height="36" rx="17" fill="none" stroke="#ffffff" strokeWidth="2.5" opacity="0.55" />
            <g fill="#ffffff" fillOpacity="0.75" stroke={stroke} strokeWidth="2">
              <circle cx="34" cy="36" r="8" />
              <circle cx="53" cy="27" r="11" />
              <circle cx="73" cy="31" r="7" />
              <circle cx="89" cy="38" r="5" />
            </g>
          </>
        );
      case "waterMochi":
        return (
          <>
            <path
              d="M60 16 C60 16 25 55 25 76 A35 31 0 0 0 95 76 C95 55 60 16 60 16 Z"
              fill={fill}
              stroke={stroke}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <ellipse cx="44" cy="66" rx="6" ry="12" fill="#ffffff" opacity="0.65" transform="rotate(-18 44 66)" />
            <path d="M36 94 Q48 88 60 94 Q72 100 84 94" fill="none" stroke={stroke} strokeWidth="2.5" opacity="0.4" strokeLinecap="round" />
          </>
        );
      case "cloud":
        return (
          <path
            d="M30 95 C15 95 11 74 26 67 C28 51 46 43 56 52 C64 39 85 41 91 56 C105 58 109 77 99 87 C94 93 86 95 78 95 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        );
      case "crystalBall":
        return (
          <>
            <path
              d="M60 25 C79 19 101 34 103 55 C105 75 94 97 74 103 C54 109 28 103 20 85 C12 67 20 44 36 36 C44 32 51 28 60 25 Z"
              fill="#ffffff"
              stroke="#e3d3b8"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <circle cx="60" cy="59" r="22" fill="#ffb340" stroke="#f08c1e" strokeWidth="2.5" />
            <ellipse cx="50" cy="48" rx="7" ry="4.5" fill="#ffffff" opacity="0.55" transform="rotate(-24 50 48)" />
          </>
        );
      case "cottonCandy":
        return (
          <>
            <ellipse cx="60" cy="68" rx="47" ry="36" fill={fill} stroke={stroke} strokeWidth="2.5" />
            <g fill={face.spotColor} opacity="0.75">
              {[
                [34, 52], [48, 44], [66, 43], [82, 50], [90, 64], [28, 68], [40, 90], [78, 90],
              ].map(([x, y], index) => (
                <ellipse key={index} cx={x} cy={y} rx="3.4" ry="2" transform={`rotate(${index * 37} ${x} ${y})`} />
              ))}
            </g>
            <path d="M28 56 Q60 40 92 56" fill="none" stroke="#ffffff" strokeWidth="4" opacity="0.4" strokeLinecap="round" />
          </>
        );
      case "greenApple":
        return (
          <>
            <g fill={fill} stroke={stroke} strokeWidth="2.5">
              {[[24, 68], [32, 53], [45, 43], [60, 39], [75, 43], [88, 53], [96, 68]].map(([x, y], index) => (
                <circle key={index} cx={x} cy={y} r="8.5" />
              ))}
            </g>
            <clipPath id={clipId}>
              <path d="M15 85 C15 54 37 35 60 35 C83 35 105 54 105 85 C88 96 32 96 15 85 Z" />
            </clipPath>
            <path
              d="M15 85 C15 54 37 35 60 35 C83 35 105 54 105 85 C88 96 32 96 15 85 Z"
              fill={fill}
              stroke={stroke}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <path d="M10 88 Q60 76 110 88 L110 104 L10 104 Z" fill={stroke} opacity="0.45" clipPath={`url(#${clipId})`} />
          </>
        );
      case "chocolateIceCream":
        return (
          <>
            <g fill={colors.mid} stroke={stroke} strokeWidth="2.5">
              <circle cx="30" cy="37" r="14" />
              <circle cx="90" cy="37" r="14" />
            </g>
            <g fill="#f6c3c8">
              <circle cx="30" cy="37" r="7" />
              <circle cx="90" cy="37" r="7" />
            </g>
            <ellipse cx="60" cy="68" rx="42" ry="40" fill={fill} stroke={stroke} strokeWidth="2.5" />
            <ellipse cx="60" cy="83" rx="17" ry="12" fill="#ffffff" stroke={stroke} strokeWidth="2" opacity="0.95" />
            <ellipse cx="60" cy="77" rx="6" ry="4.5" fill={face.eyeColor} />
          </>
        );
      case "donut":
        return (
          <>
            <g fill={fill} stroke={stroke} strokeWidth="2.5" strokeLinejoin="round">
              <path d="M29 54 L23 22 L51 38 Z" />
              <path d="M91 54 L97 22 L69 38 Z" />
            </g>
            <g fill="#f6b8c1">
              <path d="M31 46 L28 31 L43 39 Z" />
              <path d="M89 46 L92 31 L77 39 Z" />
            </g>
            <clipPath id={clipId}>
              <ellipse cx="60" cy="68" rx="43" ry="39" />
            </clipPath>
            <ellipse cx="60" cy="68" rx="43" ry="39" fill={fill} stroke={stroke} strokeWidth="2.5" />
            <ellipse cx="60" cy="31" rx="27" ry="15" fill={face.spotColor} opacity="0.88" clipPath={`url(#${clipId})`} />
            <g stroke={face.eyeColor} strokeWidth="2" opacity="0.55" strokeLinecap="round">
              <line x1="14" y1="72" x2="30" y2="75" />
              <line x1="15" y1="82" x2="30" y2="80" />
              <line x1="106" y1="72" x2="90" y2="75" />
              <line x1="105" y1="82" x2="90" y2="80" />
            </g>
          </>
        );
      case "rocket":
        return (
          <>
            <path d="M48 86 C52 99 58 107 60 112 C62 107 68 99 72 86 C64 91 56 91 48 86 Z" fill="#ffb340" stroke="#f08c1e" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M54 88 C56 96 59 100 60 103 C61 100 64 96 66 88 C61 91 59 91 54 88 Z" fill="#ff7d5c" />
            <g fill="#ff8a6b" stroke={stroke} strokeWidth="2.5" strokeLinejoin="round">
              <path d="M41 66 C30 74 25 86 26 94 L42 88 Z" />
              <path d="M79 66 C90 74 95 86 94 94 L78 88 Z" />
            </g>
            <path
              d="M60 12 C77 29 83 52 81 86 L39 86 C37 52 43 29 60 12 Z"
              fill={fill}
              stroke={stroke}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <path d="M41 74 L79 74 L80 86 L40 86 Z" fill={colors.mid} opacity="0.65" />
            <circle cx="60" cy="49" r="14" fill="#dff3fb" stroke={stroke} strokeWidth="3" />
          </>
        );
      case "fullMoon":
        return (
          <>
            <g fill={colors.inner} stroke={stroke} strokeWidth="2.5">
              <ellipse cx="41" cy="27" rx="10" ry="24" transform="rotate(-13 41 27)" />
              <ellipse cx="79" cy="27" rx="10" ry="24" transform="rotate(13 79 27)" />
            </g>
            <g fill="#f6b8c1">
              <ellipse cx="41" cy="28" rx="4.8" ry="16" transform="rotate(-13 41 28)" />
              <ellipse cx="79" cy="28" rx="4.8" ry="16" transform="rotate(13 79 28)" />
            </g>
            <circle cx="60" cy="71" r="38" fill={fill} stroke={stroke} strokeWidth="2.5" />
            <g fill={face.spotColor} opacity="0.45">
              {face.spots.map(([x, y, r], index) => (
                <circle key={index} cx={60 + (x - 0.5) * 66} cy={71 + (y - 0.5) * 66} r={r * 300} />
              ))}
            </g>
            <g fill="#ffd94d">
              <path d="M14 44 L16.5 51 L23 53.5 L16.5 56 L14 63 L11.5 56 L5 53.5 L11.5 51 Z" />
              <path d="M104 34 L106 39.5 L111 41.5 L106 43.5 L104 49 L102 43.5 L97 41.5 L102 39.5 Z" />
            </g>
          </>
        );
      case "clock":
        return (
          <>
            <g fill="#f2b04f" stroke={stroke} strokeWidth="2.5">
              <ellipse cx="30" cy="30" rx="13" ry="8" transform="rotate(-32 30 30)" />
              <ellipse cx="90" cy="30" rx="13" ry="8" transform="rotate(32 90 30)" />
            </g>
            <g stroke={stroke} strokeWidth="4" strokeLinecap="round">
              <line x1="38" y1="99" x2="31" y2="111" />
              <line x1="82" y1="99" x2="89" y2="111" />
            </g>
            <circle cx="60" cy="66" r="41" fill={fill} stroke={stroke} strokeWidth="4" />
            <circle cx="60" cy="66" r="33" fill="#fffdf5" stroke={colors.mid} strokeWidth="2" />
            <g stroke={face.spotColor} strokeWidth="2.6" strokeLinecap="round">
              {Array.from({ length: 12 }, (_, i) => {
                const angle = (i / 12) * Math.PI * 2;
                const inner = i % 3 === 0 ? 25 : 28;
                return (
                  <line
                    key={i}
                    x1={60 + Math.sin(angle) * inner}
                    y1={66 - Math.cos(angle) * inner}
                    x2={60 + Math.sin(angle) * 31}
                    y2={66 - Math.cos(angle) * 31}
                  />
                );
              })}
            </g>
            <g stroke={face.eyeColor} strokeWidth="3.6" strokeLinecap="round">
              <line x1="60" y1="66" x2="60" y2="45" />
              <line x1="60" y1="66" x2="77" y2="73" />
            </g>
            <circle cx="60" cy="66" r="3.6" fill={face.eyeColor} />
          </>
        );
      default: {
        // 감자 등 기본형: geometryShape의 가로/세로 비율을 반영한 타원 + 반점
        const rx = Math.min(47, 42 * shape.xScale);
        const ry = Math.min(44, 42 * shape.ySquash + 4);
        return (
          <>
            <ellipse cx="60" cy="66" rx={rx} ry={ry} fill={fill} stroke={stroke} strokeWidth="2.5" />
            <g fill={face.spotColor} opacity="0.55">
              {face.spots.map(([x, y, r], index) => (
                <circle key={index} cx={60 + (x - 0.5) * rx * 1.7} cy={66 + (y - 0.5) * ry * 1.7} r={Math.max(2, r * 260)} />
              ))}
            </g>
          </>
        );
      }
    }
  })();

  const eyes = (() => {
    const leftX = 60 - layout.eyeGap;
    const rightX = 60 + layout.eyeGap;
    const y = layout.eyeY;
    switch (face.expression) {
      case "gentle":
        return (
          <g fill="none" stroke={face.eyeColor} strokeWidth={3.2 * faceScale} strokeLinecap="round">
            <path d={`M ${leftX - 5.5 * faceScale} ${y + 2} Q ${leftX} ${y - 5 * faceScale} ${leftX + 5.5 * faceScale} ${y + 2}`} />
            <path d={`M ${rightX - 5.5 * faceScale} ${y + 2} Q ${rightX} ${y - 5 * faceScale} ${rightX + 5.5 * faceScale} ${y + 2}`} />
          </g>
        );
      case "dreamy":
        return (
          <g fill="none" stroke={face.eyeColor} strokeWidth={3.2 * faceScale} strokeLinecap="round">
            <path d={`M ${leftX - 5.5 * faceScale} ${y - 2} Q ${leftX} ${y + 4.5 * faceScale} ${leftX + 5.5 * faceScale} ${y - 2}`} />
            <path d={`M ${rightX - 5.5 * faceScale} ${y - 2} Q ${rightX} ${y + 4.5 * faceScale} ${rightX + 5.5 * faceScale} ${y - 2}`} />
          </g>
        );
      default: {
        const r = (face.expression === "excited" ? 4.2 : 3.5) * faceScale;
        return (
          <g fill={face.eyeColor}>
            <circle cx={leftX} cy={y} r={r} />
            <circle cx={rightX} cy={y} r={r} />
            <g fill="#ffffff">
              <circle cx={leftX + r * 0.35} cy={y - r * 0.35} r={r * 0.32} />
              <circle cx={rightX + r * 0.35} cy={y - r * 0.35} r={r * 0.32} />
            </g>
          </g>
        );
      }
    }
  })();

  const mouth = (() => {
    const y = layout.mouthY;
    if (speciesId === "donut") {
      return (
        <>
          <path d="M56 74 L64 74 L60 79 Z" fill="#ef879f" strokeLinejoin="round" />
          <g fill="none" stroke={face.mouthColor} strokeWidth="2.6" strokeLinecap="round">
            <path d="M60 79 Q56 84 51.5 80.5" />
            <path d="M60 79 Q64 84 68.5 80.5" />
          </g>
        </>
      );
    }
    if (speciesId === "chocolateIceCream") {
      return (
        <path d="M60 81 L60 85 M60 85 Q55 89 51 86 M60 85 Q65 89 69 86" fill="none" stroke={face.mouthColor} strokeWidth="2.6" strokeLinecap="round" />
      );
    }
    if (face.expression === "excited") {
      return (
        <>
          <ellipse cx="60" cy={y + 2} rx={5.5 * faceScale} ry={6.5 * faceScale} fill={face.mouthColor} />
          <ellipse cx="60" cy={y + 5.5} rx={3.6 * faceScale} ry={2.8 * faceScale} fill="#f28ba0" />
        </>
      );
    }
    return (
      <>
        <path
          d={`M ${60 - 6 * faceScale} ${y} Q 60 ${y + 6.5 * faceScale} ${60 + 6 * faceScale} ${y}`}
          fill="none"
          stroke={face.mouthColor}
          strokeWidth={3 * faceScale}
          strokeLinecap="round"
        />
        {face.tongueOnPull && (
          <path d="M55 79 Q60 92 65 79 Q60 83 55 79 Z" fill="#f28ba0" stroke="#e06a86" strokeWidth="1.6" strokeLinejoin="round" />
        )}
      </>
    );
  })();

  return (
    <span className={`species-thumbnail${locked ? " locked" : ""}${className ? ` ${className}` : ""}`} aria-hidden="true">
      <svg viewBox="0 0 120 120" focusable="false">
        <defs>
          <radialGradient id={gradientId} cx="35%" cy="28%" r="85%">
            <stop offset="0%" stopColor={colors.inner} />
            <stop offset="55%" stopColor={colors.mid} />
            <stop offset="100%" stopColor={colors.outer} />
          </radialGradient>
        </defs>
        <ellipse cx="60" cy="110" rx="34" ry="6" fill="#8a6248" opacity="0.16" />
        {body}
        <g fill={face.blushColor} opacity="0.55">
          <ellipse cx={60 - layout.blushGap} cy={layout.blushY} rx={7.5 * faceScale} ry={4.6 * faceScale} />
          <ellipse cx={60 + layout.blushGap} cy={layout.blushY} rx={7.5 * faceScale} ry={4.6 * faceScale} />
        </g>
        {eyes}
        {mouth}
      </svg>
    </span>
  );
}
