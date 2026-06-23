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
  OnboardingStep,
  DecorItemId,
  PendingEncounter,
  PlacedDecor,
  TitleId
} from "./types";

const STORAGE_KEY = "mallangkongtteok-diary:v0.2";

const starterMalkong: Malkong = {
  id: "starter-rabbit",
  species: "rabbit-white",
  breedId: "white-rabbit",
  name: "흰토끼 말콩이",
  bornFromDate: "starter",
  areaId: "living-room",
  x: 44,
  y: 55,
  affection: 8,
  personality: "sleepy",
  favoriteDecor: "round-rug",
  currentMotion: "idle",
  currentExpression: "neutral"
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
  pendingEncounters: [],
  onboardingStep: "intro",
  diaryStreak: 0,
  lastDiaryDate: undefined,
  seenEmotions: [],
  claimedEncounterIds: []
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

function normalizeBreedId(value: unknown): MalkongBreedId {
  const knownBreeds: MalkongBreedId[] = [
    "maltese", "toy-poodle", "siberian-husky", "welsh-corgi", "shiba",
    "golden-retriever", "cheese-cat", "tuxedo-cat", "russian-blue",
    "calico-cat", "white-rabbit", "snow-penguin"
  ];
  return typeof value === "string" && knownBreeds.includes(value as MalkongBreedId)
    ? (value as MalkongBreedId)
    : "white-rabbit";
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
  return {
    treats: { ...(inventory?.treats ?? {}) },
    gifts: { ...(inventory?.gifts ?? {}) },
    decor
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

function normalizePendingEncounters(items: unknown): PendingEncounter[] {
  if (!Array.isArray(items)) return [];
  return items.filter((item): item is PendingEncounter => {
    return (
      typeof item === "object" &&
      item !== null &&
      "id" in item &&
      "encounterId" in item &&
      "breedId" in item &&
      "inviteCost" in item &&
      "arrivedAt" in item &&
      "message" in item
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
    const ownedMalkong = Array.isArray(parsed.ownedMalkong)
      ? parsed.ownedMalkong.map((malkong, index) => normalizeMalkong(malkong, index))
      : [starterMalkong];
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
      pendingEncounters: normalizePendingEncounters(parsed.pendingEncounters),
      onboardingStep: normalizeOnboardingStep(parsed.onboardingStep),
      diaryStreak: typeof parsed.diaryStreak === "number" ? Math.max(0, parsed.diaryStreak) : 0,
      lastDiaryDate: typeof parsed.lastDiaryDate === "string" ? parsed.lastDiaryDate : undefined,
      seenEmotions: normalizeSeenEmotions(parsed.seenEmotions),
      claimedEncounterIds: Array.isArray(parsed.claimedEncounterIds)
        ? parsed.claimedEncounterIds.filter((id): id is string => typeof id === "string")
        : []
    };
  } catch {
    return defaultGameState;
  }
}

export function saveGameState(state: GameState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
