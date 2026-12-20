import { MALANG_SPECIES, type MalangSpeciesId } from "./malangSpecies";
import { SPECIES_THUMBNAIL_IMAGES } from "./speciesThumbnailImages";
import { SPECIES_LOCKED_THUMBNAIL_IMAGES } from "./speciesLockedThumbnailImages";
import { preloadImagesWhenIdle } from "./preloadImages";

export function preloadSpeciesThumbnailsWhenIdle() {
  preloadImagesWhenIdle([
    ...Object.values(SPECIES_THUMBNAIL_IMAGES),
    ...Object.values(SPECIES_LOCKED_THUMBNAIL_IMAGES),
  ]);
}

/**
 * 종별 단독 수채화 일러스트 썸네일 (320px WebP).
 * 캐릭터 전신이 여백 안에 들어 있어 카드에서 잘리지 않는다.
 * 달토끼는 기존 디자인(하얀 토끼 + 이마 초승달 + 분홍 목도리) 유지.
 */
export default function SpeciesThumbnail({
  speciesId,
  locked = false,
  className = "",
}: {
  speciesId: MalangSpeciesId;
  locked?: boolean;
  className?: string;
}) {
  return (
    <img
      className={`species-thumbnail${locked ? " locked" : ""} ${className}`.trim()}
      src={locked ? SPECIES_LOCKED_THUMBNAIL_IMAGES[speciesId] : SPECIES_THUMBNAIL_IMAGES[speciesId]}
      alt={MALANG_SPECIES[speciesId].displayName}
      draggable={false}
      // No decoding="async": on iOS WebView it can defer painting these
      // small filtered (locked silhouette) images indefinitely, leaving
      // blank cards. They are a few KB and pre-decoded at startup.
      loading="eager"
      width={320}
      height={320}
      style={{
        objectFit: "cover",
        borderRadius: "28%",
        backgroundColor: locked ? "#e7ded0" : "rgba(255, 248, 240, 0.72)",
      }}
    />
  );
}
