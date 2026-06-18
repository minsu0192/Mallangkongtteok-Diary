import type { Achievement, GameState, Inventory, Malkong, PlacedDecor } from "./types";

const STORAGE_KEY = "mallangkongtteok-diary:v0.1";

const initialMalkong: Malkong[] = [
  {
    id: "starter-rabbit",
    species: "rabbit-pink",
    name: "분홍토끼 말콩이",
    bornFromDate: "starter",
    x: 44,
    y: 55,
    affection: 8
  }
];

export const defaultInventory: Inventory = {
  treats: {
    "berry-cookie": 3,
    "milk-drop": 3
  },
  gifts: {
    "tiny-ribbon": 1,
    "warm-blanket": 1
  },
  decor: {
    "round-rug": 1,
    "bean-cushion": 1,
    "leaf-plant": 1,
    "low-table": 1
  }
};

const initialDecor: PlacedDecor[] = [
  {
    instanceId: "starter-rug",
    itemId: "round-rug",
    x: 50,
    y: 66
  }
];

export const defaultGameState: GameState = {
  diaryEntries: [],
  ownedMalkong: initialMalkong,
  inventory: defaultInventory,
  placedDecor: initialDecor,
  achievements: []
};

function normalizeMalkong(malkong: Partial<Malkong>, index: number): Malkong {
  return {
    id: malkong.id ?? `malkong-${index}`,
    species: malkong.species ?? "rabbit-pink",
    name: malkong.name ?? "분홍토끼 말콩이",
    bornFromDate: malkong.bornFromDate ?? "starter",
    x: typeof malkong.x === "number" ? malkong.x : 44,
    y: typeof malkong.y === "number" ? malkong.y : 55,
    affection: typeof malkong.affection === "number" ? Math.max(0, Math.min(100, malkong.affection)) : 5,
    lastGiftedAt: malkong.lastGiftedAt,
    lastInteractedAt: malkong.lastInteractedAt
  };
}

function mergeInventory(inventory: Partial<Inventory> | undefined): Inventory {
  return {
    treats: { ...defaultInventory.treats, ...(inventory?.treats ?? {}) },
    gifts: { ...defaultInventory.gifts, ...(inventory?.gifts ?? {}) },
    decor: { ...defaultInventory.decor, ...(inventory?.decor ?? {}) }
  };
}

function normalizeDecor(items: unknown): PlacedDecor[] {
  if (!Array.isArray(items)) {
    return initialDecor;
  }

  return items
    .filter((item): item is Partial<PlacedDecor> => typeof item === "object" && item !== null)
    .map((item, index) => ({
      instanceId: item.instanceId ?? `decor-${index}`,
      itemId: item.itemId ?? "round-rug",
      x: typeof item.x === "number" ? item.x : 50,
      y: typeof item.y === "number" ? item.y : 66
    }));
}

function normalizeAchievements(items: unknown): Achievement[] {
  if (!Array.isArray(items)) {
    return [];
  }

  return items.filter((item): item is Achievement => {
    return typeof item === "object" && item !== null && "id" in item && "achievedAt" in item;
  });
}

export function loadGameState(): GameState {
  const raw = window.localStorage.getItem(STORAGE_KEY);

  if (!raw) {
    return defaultGameState;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<GameState>;
    const ownedMalkong = Array.isArray(parsed.ownedMalkong)
      ? parsed.ownedMalkong.map((malkong, index) => normalizeMalkong(malkong, index))
      : initialMalkong;

    return {
      diaryEntries: Array.isArray(parsed.diaryEntries) ? parsed.diaryEntries : [],
      ownedMalkong,
      inventory: mergeInventory(parsed.inventory),
      placedDecor: normalizeDecor(parsed.placedDecor),
      achievements: normalizeAchievements(parsed.achievements)
    };
  } catch {
    return defaultGameState;
  }
}

export function saveGameState(state: GameState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
