import { FACE_ART, getMalkongArt } from "./malkongArt";
import type { MalkongBreedId, MalkongExpression } from "./types";

interface MalkongPortraitProps {
  breedId: MalkongBreedId;
  expression?: MalkongExpression;
  size?: "small" | "medium" | "large";
  muted?: boolean;
}

export function MalkongPortrait({
  breedId,
  expression = "neutral",
  size = "medium",
  muted = false
}: MalkongPortraitProps) {
  const art = getMalkongArt(breedId);
  return (
    <span className={`malkong-portrait malkong-portrait-${size}${muted ? " muted" : ""}`} aria-hidden="true">
      <img src={art.thumbnailAsset} alt="" />
      <img src={FACE_ART[expression]} alt="" />
    </span>
  );
}
