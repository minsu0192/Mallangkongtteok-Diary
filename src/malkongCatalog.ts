import type { MalkongSpecies } from "./types";

export interface MalkongCatalogItem {
  species: MalkongSpecies;
  name: string;
  body: string;
  belly: string;
  accent: string;
  outline: string;
  kind: "cat" | "dog" | "rabbit" | "penguin";
}

export const MALKONG_CATALOG: MalkongCatalogItem[] = [
  {
    species: "cat-cream",
    name: "크림고양이 말콩이",
    body: "#f4cda5",
    belly: "#fff1dc",
    accent: "#8e5d46",
    outline: "#5d4037",
    kind: "cat"
  },
  {
    species: "cat-black",
    name: "밤고양이 말콩이",
    body: "#3c3a44",
    belly: "#6c6470",
    accent: "#f2c85b",
    outline: "#23212a",
    kind: "cat"
  },
  {
    species: "dog-brown",
    name: "밤톨강아지 말콩이",
    body: "#b97845",
    belly: "#f0d0a8",
    accent: "#7c4b2f",
    outline: "#563524",
    kind: "dog"
  },
  {
    species: "dog-cream",
    name: "우유강아지 말콩이",
    body: "#f5ddb8",
    belly: "#fff6e8",
    accent: "#ba8050",
    outline: "#79513a",
    kind: "dog"
  },
  {
    species: "rabbit-pink",
    name: "분홍토끼 말콩이",
    body: "#f6b8c6",
    belly: "#ffe8ef",
    accent: "#d87e96",
    outline: "#8f5262",
    kind: "rabbit"
  },
  {
    species: "rabbit-white",
    name: "눈토끼 말콩이",
    body: "#fff5ef",
    belly: "#f7dfe7",
    accent: "#e2a0b6",
    outline: "#94707a",
    kind: "rabbit"
  },
  {
    species: "penguin-blue",
    name: "파랑펭귄 말콩이",
    body: "#526f98",
    belly: "#f6efe2",
    accent: "#f0a84c",
    outline: "#324055",
    kind: "penguin"
  },
  {
    species: "penguin-snow",
    name: "눈펭귄 말콩이",
    body: "#91aeca",
    belly: "#fff9ec",
    accent: "#e8a654",
    outline: "#4f6378",
    kind: "penguin"
  }
];

export function pickMalkong(seed: string) {
  let hash = 0;
  for (const char of seed) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }

  return MALKONG_CATALOG[hash % MALKONG_CATALOG.length];
}

export function getCatalogItem(species: MalkongSpecies) {
  return MALKONG_CATALOG.find((item) => item.species === species) ?? MALKONG_CATALOG[0];
}
