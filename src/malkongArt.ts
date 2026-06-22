import type { MalkongBreedId, MalkongExpression } from "./types";

import maltese from "./assets/malkongs/maltese.png";
import toyPoodle from "./assets/malkongs/toy-poodle.png";
import siberianHusky from "./assets/malkongs/siberian-husky.png";
import welshCorgi from "./assets/malkongs/welsh-corgi.png";
import shiba from "./assets/malkongs/shiba.png";
import goldenRetriever from "./assets/malkongs/golden-retriever.png";
import cheeseCat from "./assets/malkongs/cheese-cat.png";
import tuxedoCat from "./assets/malkongs/tuxedo-cat.png";
import russianBlue from "./assets/malkongs/russian-blue.png";
import calicoCat from "./assets/malkongs/calico-cat.png";
import whiteRabbit from "./assets/malkongs/white-rabbit.png";
import snowPenguin from "./assets/malkongs/snow-penguin.png";

import neutral from "./assets/faces/neutral.png";
import happy from "./assets/faces/happy.png";
import delighted from "./assets/faces/delighted.png";
import sleepy from "./assets/faces/sleepy.png";
import surprised from "./assets/faces/surprised.png";
import expecting from "./assets/faces/expecting.png";
import grumpy from "./assets/faces/grumpy.png";
import relaxed from "./assets/faces/relaxed.png";
import full from "./assets/faces/full.png";
import flustered from "./assets/faces/flustered.png";

export type MalkongArtStatus = "review" | "approved";

export interface MalkongArtProfile {
  bodyAsset: string;
  thumbnailAsset: string;
  faceAnchor: { x: number; y: number };
  displayScale: number;
  shadowScale: number;
  artStatus: MalkongArtStatus;
}

const sharedArt = {
  faceAnchor: { x: 0, y: 0 },
  displayScale: 0.19,
  shadowScale: 1,
  artStatus: "approved" as MalkongArtStatus
} as const;

export const MALKONG_ART = {
  maltese: { ...sharedArt, bodyAsset: maltese, thumbnailAsset: maltese },
  "toy-poodle": { ...sharedArt, bodyAsset: toyPoodle, thumbnailAsset: toyPoodle },
  "siberian-husky": { ...sharedArt, bodyAsset: siberianHusky, thumbnailAsset: siberianHusky },
  "welsh-corgi": { ...sharedArt, bodyAsset: welshCorgi, thumbnailAsset: welshCorgi },
  shiba: { ...sharedArt, bodyAsset: shiba, thumbnailAsset: shiba },
  "golden-retriever": { ...sharedArt, bodyAsset: goldenRetriever, thumbnailAsset: goldenRetriever },
  "cheese-cat": { ...sharedArt, bodyAsset: cheeseCat, thumbnailAsset: cheeseCat },
  "tuxedo-cat": { ...sharedArt, bodyAsset: tuxedoCat, thumbnailAsset: tuxedoCat },
  "russian-blue": { ...sharedArt, bodyAsset: russianBlue, thumbnailAsset: russianBlue },
  "calico-cat": { ...sharedArt, bodyAsset: calicoCat, thumbnailAsset: calicoCat },
  "white-rabbit": { ...sharedArt, bodyAsset: whiteRabbit, thumbnailAsset: whiteRabbit },
  "snow-penguin": { ...sharedArt, bodyAsset: snowPenguin, thumbnailAsset: snowPenguin }
} satisfies Record<MalkongBreedId, MalkongArtProfile>;

export const FACE_ART = {
  neutral,
  happy,
  delighted,
  sleepy,
  surprised,
  expecting,
  grumpy,
  relaxed,
  full,
  flustered
} satisfies Record<MalkongExpression, string>;

export function getMalkongArt(breedId: MalkongBreedId) {
  return MALKONG_ART[breedId];
}
