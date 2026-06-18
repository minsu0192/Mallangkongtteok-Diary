export type MalkongSpecies =
  | "cat-cream"
  | "cat-black"
  | "dog-brown"
  | "dog-cream"
  | "rabbit-pink"
  | "rabbit-white"
  | "penguin-blue"
  | "penguin-snow";

export interface DiaryEntry {
  id: string;
  date: string;
  text: string;
  createdAt: string;
}

export interface Malkong {
  id: string;
  species: MalkongSpecies;
  name: string;
  bornFromDate: string;
  x: number;
  y: number;
  affection: number;
  lastGiftedAt?: string;
  lastInteractedAt?: string;
}

export type TreatId = "berry-cookie" | "milk-drop";
export type GiftId = "tiny-ribbon" | "warm-blanket";
export type DecorItemId = "round-rug" | "bean-cushion" | "leaf-plant" | "low-table";
export type AchievementId = "first-gift" | "first-decor" | "close-friend" | "full-house";
export type InventoryBucket<T extends string> = Partial<Record<T, number>>;

export interface Inventory {
  treats: InventoryBucket<TreatId>;
  gifts: InventoryBucket<GiftId>;
  decor: InventoryBucket<DecorItemId>;
}

export interface PlacedDecor {
  instanceId: string;
  itemId: DecorItemId;
  x: number;
  y: number;
}

export interface Achievement {
  id: AchievementId;
  achievedAt: string;
}

export interface GameState {
  diaryEntries: DiaryEntry[];
  ownedMalkong: Malkong[];
  inventory: Inventory;
  placedDecor: PlacedDecor[];
  achievements: Achievement[];
}
