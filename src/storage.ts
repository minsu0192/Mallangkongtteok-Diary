import type { Achievement, GameState, HouseAreaId, Inventory, Malkong, PlacedDecor } from "./types";

const STORAGE_KEY = "mallangkongtteok-diary:v0.1";

const initialMalkong: Malkong[] = [
  {
    id: "starter-rabbit",
    species: "rabbit-pink",
    breedId: "white-rabbit",
    name: "분홍토끼 말콩이",
    bornFromDate: "starter",
    areaId: "living-room",
    x: 44,
    y: 55,
    affection: 8,
    personality: "cheerful",
    favoriteDecor: "round-rug",
    currentMotion: "idle",
    currentExpression: "neutral"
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
    areaId: "living-room",
    x: 50,
    y: 66
  }
];

export const defaultGameState: GameState = {
  diaryEntries: [],
  ownedMalkong: initialMalkong,
  inventory: defaultInventory,
  placedDecor: initialDecor,
  achievements: [],
  currentArea: "living-room",
  unlockedAreas: ["living-room", "yard"],
  careActionCount: 0,
  dailyEmotion: undefined,
  healingLogs: [],
  eventLog: [],
  lastEventAt: undefined
};

const knownAreas: HouseAreaId[] = [
  "living-room",
  "yard",
  "kitchen",
  "bedroom",
  "pool",
  "second-floor",
  "third-floor"
];

function normalizeArea(value: unknown): HouseAreaId {
  return typeof value === "string" && knownAreas.includes(value as HouseAreaId)
    ? (value as HouseAreaId)
    : "living-room";
}

function normalizeMalkong(malkong: Partial<Malkong>, index: number): Malkong {
  return {
    id: malkong.id ?? `malkong-${index}`,
    species: malkong.species ?? "rabbit-pink",
    breedId: malkong.breedId ?? "white-rabbit",
    name: malkong.name ?? "분홍토끼 말콩이",
    bornFromDate: malkong.bornFromDate ?? "starter",
    areaId: normalizeArea(malkong.areaId),
    x: typeof malkong.x === "number" ? malkong.x : 44,
    y: typeof malkong.y === "number" ? malkong.y : 55,
    affection: typeof malkong.affection === "number" ? Math.max(0, Math.min(100, malkong.affection)) : 5,
    personality: malkong.personality ?? "cheerful",
    favoriteDecor: malkong.favoriteDecor ?? "round-rug",
    currentMotion: malkong.currentMotion ?? "idle",
    currentExpression: malkong.currentExpression ?? "neutral",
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
      areaId: normalizeArea(item.areaId),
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

function normalizeHealingLogs(items: unknown): GameState["healingLogs"] {
  if (!Array.isArray(items)) {
    return [];
  }

  return items.filter((item): item is GameState["healingLogs"][number] => {
    return typeof item === "object" && item !== null && "id" in item && "date" in item && "message" in item;
  });
}

function normalizeEventLog(items: unknown): GameState["eventLog"] {
  if (!Array.isArray(items)) {
    return [];
  }

  return items.filter((item): item is GameState["eventLog"][number] => {
    return typeof item === "object" && item !== null && "id" in item && "title" in item && "message" in item;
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
      achievements: normalizeAchievements(parsed.achievements),
      currentArea: normalizeArea(parsed.currentArea),
      unlockedAreas: Array.isArray(parsed.unlockedAreas)
        ? Array.from(new Set(["living-room", "yard", ...parsed.unlockedAreas.map(normalizeArea)]))
        : ["living-room", "yard"],
      careActionCount: typeof parsed.careActionCount === "number" ? Math.max(0, parsed.careActionCount) : 0,
      dailyEmotion: parsed.dailyEmotion,
      healingLogs: normalizeHealingLogs(parsed.healingLogs),
      eventLog: normalizeEventLog(parsed.eventLog),
      lastEventAt: parsed.lastEventAt
    };
  } catch {
    return defaultGameState;
  }
}

export function saveGameState(state: GameState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
