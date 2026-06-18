import type { AchievementId, DecorItemId, GiftId, MalkongSpecies, TreatId } from "./types";

export type ConsumableKind = "treat" | "gift";

export interface ConsumableCatalogItem {
  id: TreatId | GiftId;
  kind: ConsumableKind;
  name: string;
  description: string;
  affection: number;
  preferredBy?: MalkongSpecies[];
}

export interface DecorCatalogItem {
  id: DecorItemId;
  name: string;
  color: number;
  accent: number;
  defaultX: number;
  defaultY: number;
}

export interface AchievementCatalogItem {
  id: AchievementId;
  name: string;
  description: string;
}

export const TREAT_CATALOG: ConsumableCatalogItem[] = [
  {
    id: "berry-cookie",
    kind: "treat",
    name: "베리 쿠키",
    description: "가볍게 친해지는 간식",
    affection: 4,
    preferredBy: ["rabbit-pink", "rabbit-white"]
  },
  {
    id: "milk-drop",
    kind: "treat",
    name: "우유 방울",
    description: "말랑하게 기분 좋아지는 간식",
    affection: 3,
    preferredBy: ["cat-cream", "dog-cream"]
  }
];

export const GIFT_CATALOG: ConsumableCatalogItem[] = [
  {
    id: "tiny-ribbon",
    kind: "gift",
    name: "작은 리본",
    description: "오래 간직하는 선물",
    affection: 8,
    preferredBy: ["rabbit-pink", "cat-cream", "penguin-snow"]
  },
  {
    id: "warm-blanket",
    kind: "gift",
    name: "포근 담요",
    description: "집에 머물고 싶게 만드는 선물",
    affection: 10,
    preferredBy: ["dog-brown", "dog-cream", "penguin-blue"]
  }
];

export const DECOR_CATALOG: DecorCatalogItem[] = [
  { id: "round-rug", name: "동그란 러그", color: 0x9dc7b0, accent: 0xf9efd7, defaultX: 50, defaultY: 66 },
  { id: "bean-cushion", name: "콩 쿠션", color: 0xf3a7b4, accent: 0xffdce4, defaultX: 30, defaultY: 74 },
  { id: "leaf-plant", name: "잎사귀 화분", color: 0x79a47c, accent: 0xd7b38a, defaultX: 78, defaultY: 48 },
  { id: "low-table", name: "낮은 탁자", color: 0xca916b, accent: 0xffd7a8, defaultX: 62, defaultY: 58 }
];

export const ACHIEVEMENT_CATALOG: AchievementCatalogItem[] = [
  { id: "first-gift", name: "첫 마음", description: "말콩이에게 간식이나 선물 주기" },
  { id: "first-decor", name: "새 자리", description: "집에 소품 배치하기" },
  { id: "close-friend", name: "친한 사이", description: "친밀도 30 달성하기" },
  { id: "full-house", name: "북적북적", description: "말콩이 3마리와 소품 3개 모으기" }
];

export function getConsumable(id: TreatId | GiftId) {
  return [...TREAT_CATALOG, ...GIFT_CATALOG].find((item) => item.id === id);
}

export function getDecorItem(id: DecorItemId) {
  return DECOR_CATALOG.find((item) => item.id === id) ?? DECOR_CATALOG[0];
}
