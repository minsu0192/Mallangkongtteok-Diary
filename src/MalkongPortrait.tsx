import { FACE_ART, getMalkongArt } from "./malkongArt";
import type { EquippedWearables, MalkongBreedId, MalkongExpression } from "./types";

interface MalkongPortraitProps {
  breedId: MalkongBreedId;
  expression?: MalkongExpression;
  size?: "small" | "medium" | "large";
  muted?: boolean;
  equippedWearables?: EquippedWearables;
}

export function MalkongPortrait({
  breedId,
  expression = "neutral",
  size = "medium",
  muted = false,
  equippedWearables
}: MalkongPortraitProps) {
  const art = getMalkongArt(breedId);
  return (
    <span className={`malkong-portrait malkong-portrait-${size}${muted ? " muted" : ""}`} aria-hidden="true">
      <img src={art.thumbnailAsset} alt="" />
      <img src={FACE_ART[expression]} alt="" />
      {equippedWearables?.head ? <span className={`wearable-overlay wearable-${equippedWearables.head}`} /> : null}
      {equippedWearables?.face ? <span className={`wearable-overlay wearable-${equippedWearables.face}`} /> : null}
      {equippedWearables?.neck ? <span className={`wearable-overlay wearable-${equippedWearables.neck}`} /> : null}
    </span>
  );
}
