import type {
  Achievement,
  EarnedTitle,
  EmotionTag,
  GameState,
  DailyActivityLog,
  HomeType,
  HouseAreaId,
  Inventory,
  Malkong,
  MalkongBreedId,
  WearableItemId,
  WearableSlot,
  EquippedWearables,
  OnboardingStep,
  DecorItemId,
  PlacedDecor,
  TitleId
} from "./types";

const STORAGE_KEY = "mallangkongtteok-diary:v0.2";

const starterMalkong: Malkong = {
  id: "starter-rabbit",
  species: "rabbit-white",
  breedId: "white-rabbit",
  name: "콩떡이",
  bornFromDate: "starter",
  areaId: "living-room",
  x: 44,
  y: 55,
  affection: 8,
  personality: "sleepy",
  favoriteDecor: "round-rug",
  currentMotion: "idle",
  currentExpression: "neutral",
  equippedWearables: {}
};

export const defaultInventory: Inventory = {
  treats: {
    "berry-cookie": 3,
    "milk-drop": 2
  },
  gifts: {},
  decor: {
    "round-rug": 1,
    "floor-pillow": 1,
    "toy-basket": 1
  },
  wearables: {
    "baseball-cap": 1,
    "round-glasses": 1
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
  activityLogs: [],
  playerName: "",
  petName: "",
  currentFormId: "white-rabbit",
  unlockedFormIds: ["white-rabbit"],
  evolutionEffectId: undefined,
  ownedMalkong: [starterMalkong],
  inventory: defaultInventory,
  placedDecor: initialDecor,
  achievements: [],
  homeType: "studio",
  unlockedHomeTypes: ["studio"],
  currentArea: "living-room",
  unlockedAreas: ["living-room", "kitchen"],
  careActionCount: 0,
  dailyEmotion: undefined,
  healingLogs: [],
  eventLog: [],
  lastEventAt: undefined,
  points: 0,
  titles: [],
  onboardingStep: "intro",
  diaryStreak: 0,
  lastDiaryDate: undefined,
  seenEmotions: []
};

const knownAreas: HouseAreaId[] = [
  "living-room",
  "yard",
  "kitchen",
  "bedroom",
  "pool",
  "second-floor",
  "third-floor",
  "garden",
  "atelier",
  "ballroom"
];

const knownHomeTypes: HomeType[] = ["studio", "two-room", "duplex", "mansion", "palace"];

const knownDecorIds: DecorItemId[] = [
  "round-rug",
  "bean-cushion",
  "leaf-plant",
  "low-table",
  "window-cushion",
  "toy-basket",
  "blanket-nest",
  "snack-tray",
  "book-stack",
  "mini-lamp",
  "cat-tunnel",
  "floor-pillow"
];

const knownWearableIds: WearableItemId[] = [
  "crown",
  "baseball-cap",
  "ribbon-wig",
  "round-glasses",
  "sleep-mask",
  "star-pin",
  "chef-hat",
  "flower-collar"
];

const knownWearableSlots: WearableSlot[] = ["head", "face", "neck"];

const homeAreas: Record<HomeType, HouseAreaId[]> = {
  studio: ["living-room", "kitchen"],
  "two-room": ["living-room", "bedroom", "kitchen", "yard"],
  duplex: ["living-room", "bedroom", "kitchen", "yard", "second-floor", "pool"],
  mansion: ["living-room", "bedroom", "kitchen", "yard", "second-floor", "pool", "garden", "atelier"],
  palace: ["living-room", "bedroom", "kitchen", "yard", "second-floor", "third-floor", "pool", "garden", "atelier", "ballroom"]
};

const knownTitleIds: TitleId[] = [
  "first-diary",
  "three-day-streak",
  "seven-day-streak",
  "emotion-explorer",
  "treat-master",
  "interior-expert",
  "close-bond",
  "full-keeper"
];

const knownEmotions: EmotionTag[] = ["joy", "tired", "sad", "anxious", "calm", "hopeful"];

function normalizeArea(value: unknown): HouseAreaId {
  return typeof value === "string" && knownAreas.includes(value as HouseAreaId)
    ? (value as HouseAreaId)
    : "living-room";
}

function normalizeHomeType(value: unknown): HomeType {
  return typeof value === "string" && knownHomeTypes.includes(value as HomeType)
    ? (value as HomeType)
    : "studio";
}

function normalizeDecorId(value: unknown): DecorItemId {
  return typeof value === "string" && knownDecorIds.includes(value as DecorItemId)
    ? (value as DecorItemId)
    : "round-rug";
}

const knownBreedIds: MalkongBreedId[] = [
  "maltese", "toy-poodle", "siberian-husky", "welsh-corgi", "shiba",
  "golden-retriever", "cheese-cat", "tuxedo-cat", "russian-blue",
  "calico-cat", "white-rabbit", "snow-penguin"
];

function normalizeBreedId(value: unknown): MalkongBreedId {
  return typeof value === "string" && knownBreedIds.includes(value as MalkongBreedId)
    ? (value as MalkongBreedId)
    : "white-rabbit";
}

function normalizeWearableId(value: unknown): WearableItemId | undefined {
  return typeof value === "string" && knownWearableIds.includes(value as WearableItemId)
    ? (value as WearableItemId)
    : undefined;
}

function normalizeEquippedWearables(value: unknown): EquippedWearables {
  if (typeof value !== "object" || value === null) return {};
  const source = value as Partial<Record<WearableSlot, unknown>>;
  const next: EquippedWearables = {};
  for (const slot of knownWearableSlots) {
    const wearableId = normalizeWearableId(source[slot]);
    if (wearableId) next[slot] = wearableId;
  }
  return next;
}

function normalizeMalkong(malkong: Partial<Malkong>, index: number): Malkong {
  return {
    id: malkong.id ?? `malkong-${index}`,
    species: malkong.species ?? "rabbit-white",
    breedId: normalizeBreedId(malkong.breedId),
    name: malkong.name ?? "흰토끼 말콩이",
    bornFromDate: malkong.bornFromDate ?? "starter",
    areaId: normalizeArea(malkong.areaId),
    x: typeof malkong.x === "number" ? malkong.x : 44,
    y: typeof malkong.y === "number" ? malkong.y : 55,
    affection: typeof malkong.affection === "number" ? Math.max(0, Math.min(100, malkong.affection)) : 5,
    personality: malkong.personality ?? "cheerful",
    favoriteDecor: normalizeDecorId(malkong.favoriteDecor),
    equippedWearables: normalizeEquippedWearables(malkong.equippedWearables),
    currentMotion: malkong.currentMotion ?? "idle",
    currentExpression: malkong.currentExpression ?? "neutral",
    lastGiftedAt: malkong.lastGiftedAt,
    lastInteractedAt: malkong.lastInteractedAt
  };
}

function mergeInventory(inventory: Partial<Inventory> | undefined): Inventory {
  const decor = { ...(inventory?.decor ?? {}) } as Inventory["decor"];
  for (const key of Object.keys(decor)) {
    if (!knownDecorIds.includes(key as DecorItemId)) {
      delete decor[key as DecorItemId];
    }
  }
  const wearables = { ...(inventory?.wearables ?? {}) } as Inventory["wearables"];
  for (const key of Object.keys(wearables)) {
    if (!knownWearableIds.includes(key as WearableItemId)) {
      delete wearables[key as WearableItemId];
    }
  }
  return {
    treats: { ...(inventory?.treats ?? {}) },
    gifts: { ...(inventory?.gifts ?? {}) },
    decor,
    wearables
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
      itemId: normalizeDecorId(item.itemId),
      areaId: normalizeArea(item.areaId),
      x: typeof item.x === "number" ? item.x : 50,
      y: typeof item.y === "number" ? item.y : 66
    }));
}

function normalizeAchievements(items: unknown): Achievement[] {
  if (!Array.isArray(items)) return [];
  return items.filter((item): item is Achievement => {
    return typeof item === "object" && item !== null && "id" in item && "achievedAt" in item;
  });
}

function normalizeTitles(items: unknown): EarnedTitle[] {
  if (!Array.isArray(items)) return [];
  return items.filter((item): item is EarnedTitle => {
    return (
      typeof item === "object" &&
      item !== null &&
      "id" in item &&
      "earnedAt" in item &&
      knownTitleIds.includes((item as EarnedTitle).id)
    );
  });
}

function normalizeOnboardingStep(value: unknown): OnboardingStep {
  const valid: OnboardingStep[] = ["intro", "name", "diary", "care", "decor", "done"];
  return typeof value === "string" && valid.includes(value as OnboardingStep)
    ? (value as OnboardingStep)
    : "done";
}

function normalizeSeenEmotions(items: unknown): EmotionTag[] {
  if (!Array.isArray(items)) return [];
  return items.filter((item): item is EmotionTag => knownEmotions.includes(item as EmotionTag));
}

function normalizeHealingLogs(items: unknown): GameState["healingLogs"] {
  if (!Array.isArray(items)) return [];
  return items.filter((item): item is GameState["healingLogs"][number] => {
    return typeof item === "object" && item !== null && "id" in item && "date" in item && "message" in item;
  });
}

function normalizeActivityLogs(items: unknown): DailyActivityLog[] {
  if (!Array.isArray(items)) return [];
  return items.filter((item): item is DailyActivityLog => {
    return typeof item === "object" && item !== null && "id" in item && "date" in item && "message" in item;
  });
}

function normalizeEventLog(items: unknown): GameState["eventLog"] {
  if (!Array.isArray(items)) return [];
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
    const migratedMalkongs = Array.isArray(parsed.ownedMalkong)
      ? parsed.ownedMalkong.map((malkong, index) => normalizeMalkong(malkong, index))
      : [starterMalkong];
    const currentFormId = normalizeBreedId(parsed.currentFormId ?? migratedMalkongs[0]?.breedId);
    const unlockedFormIds = Array.isArray(parsed.unlockedFormIds)
      ? Array.from(new Set([currentFormId, ...parsed.unlockedFormIds.map(normalizeBreedId)]))
      : Array.from(new Set([currentFormId, ...migratedMalkongs.map((m) => m.breedId)]));
    const migratedName = migratedMalkongs[0]?.name?.replace(" 말콩이", "").slice(0, 12) ?? "";
    const petName = typeof parsed.petName === "string" && parsed.petName.trim().length > 0
      ? parsed.petName.trim().slice(0, 12)
      : migratedName;
    const ownedMalkong = [{
      ...(migratedMalkongs[0] ?? starterMalkong),
      breedId: currentFormId,
      name: petName || (migratedMalkongs[0]?.name ?? starterMalkong.name),
      areaId: normalizeArea((migratedMalkongs[0] ?? starterMalkong).areaId),
      equippedWearables: normalizeEquippedWearables(migratedMalkongs[0]?.equippedWearables)
    }];
    const homeType = normalizeHomeType(parsed.homeType);
    const unlockedHomeTypes = Array.isArray(parsed.unlockedHomeTypes)
      ? (Array.from(new Set(["studio" as HomeType, ...parsed.unlockedHomeTypes.map(normalizeHomeType)])) as HomeType[])
      : (["studio"] as HomeType[]);
    const rawAreas = Array.isArray(parsed.unlockedAreas)
      ? parsed.unlockedAreas.map(normalizeArea)
      : homeAreas[homeType];
    const unlockedAreas = Array.from(new Set([...homeAreas[homeType], ...rawAreas]))
      .filter((area) => homeAreas[homeType].includes(area));
    const currentArea = normalizeArea(parsed.currentArea);

    return {
      diaryEntries: Array.isArray(parsed.diaryEntries) ? parsed.diaryEntries : [],
      activityLogs: normalizeActivityLogs(parsed.activityLogs),
      playerName: typeof parsed.playerName === "string" ? parsed.playerName.slice(0, 12) : "",
      petName,
      currentFormId,
      unlockedFormIds: unlockedFormIds.filter((id) => knownBreedIds.includes(id)),
      evolutionEffectId: undefined,
      ownedMalkong,
      inventory: mergeInventory(parsed.inventory),
      placedDecor: normalizeDecor(parsed.placedDecor),
      achievements: normalizeAchievements(parsed.achievements),
      homeType,
      unlockedHomeTypes,
      currentArea: unlockedAreas.includes(currentArea) ? currentArea : homeAreas[homeType][0],
      unlockedAreas,
      careActionCount: typeof parsed.careActionCount === "number" ? Math.max(0, parsed.careActionCount) : 0,
      dailyEmotion: parsed.dailyEmotion,
      healingLogs: normalizeHealingLogs(parsed.healingLogs),
      eventLog: normalizeEventLog(parsed.eventLog),
      lastEventAt: parsed.lastEventAt,
      points: typeof parsed.points === "number" ? Math.max(0, parsed.points) : 0,
      titles: normalizeTitles(parsed.titles),
      onboardingStep: normalizeOnboardingStep(parsed.onboardingStep),
      diaryStreak: typeof parsed.diaryStreak === "number" ? Math.max(0, parsed.diaryStreak) : 0,
      lastDiaryDate: typeof parsed.lastDiaryDate === "string" ? parsed.lastDiaryDate : undefined,
      seenEmotions: normalizeSeenEmotions(parsed.seenEmotions)
    };
  } catch {
    return defaultGameState;
  }
}

export function saveGameState(state: GameState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
