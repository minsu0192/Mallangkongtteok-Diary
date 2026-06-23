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
  emotion?: EmotionTag;
}

export interface DailyActivityLog {
  id: string;
  date: string;
  message: string;
  createdAt: string;
}

export interface Malkong {
  id: string;
  species: MalkongSpecies;
  breedId: MalkongBreedId;
  name: string;
  bornFromDate: string;
  areaId: HouseAreaId;
  x: number;
  y: number;
  affection: number;
  personality: MalkongPersonality;
  favoriteDecor?: DecorItemId;
  equippedWearables?: EquippedWearables;
  currentMotion?: MalkongMotion;
  currentExpression?: MalkongExpression;
  lastGiftedAt?: string;
  lastInteractedAt?: string;
}

export type TreatId = "berry-cookie" | "milk-drop";
export type GiftId = "tiny-ribbon" | "warm-blanket";
export type DecorItemId =
  | "round-rug"
  | "bean-cushion"
  | "leaf-plant"
  | "low-table"
  | "window-cushion"
  | "toy-basket"
  | "blanket-nest"
  | "snack-tray"
  | "book-stack"
  | "mini-lamp"
  | "cat-tunnel"
  | "floor-pillow";
export type DecorTag = "rest" | "play" | "hide" | "food" | "inspect" | "warm" | "social";
export type WearableItemId =
  | "crown"
  | "baseball-cap"
  | "ribbon-wig"
  | "round-glasses"
  | "sleep-mask"
  | "star-pin"
  | "chef-hat"
  | "flower-collar";
export type WearableSlot = "head" | "face" | "neck";
export type EquippedWearables = Partial<Record<WearableSlot, WearableItemId>>;
export type AchievementId = "first-gift" | "first-decor" | "close-friend" | "full-house";
export type InventoryBucket<T extends string> = Partial<Record<T, number>>;
export type HomeType = "studio" | "two-room" | "duplex" | "mansion" | "palace";
export type HouseAreaId =
  | "living-room"
  | "yard"
  | "kitchen"
  | "bedroom"
  | "pool"
  | "second-floor"
  | "third-floor"
  | "garden"
  | "atelier"
  | "ballroom";
export type MalkongPersonality = "cheerful" | "shy" | "sleepy" | "curious" | "foodie";
export type MalkongMotion =
  | "idle"
  | "walk"
  | "hop"
  | "sit"
  | "lieDown"
  | "pickedUp"
  | "wiggle"
  | "happyHold"
  | "dropLand"
  | "inspect";
export type MalkongExpression =
  | "neutral"
  | "happy"
  | "delighted"
  | "sleepy"
  | "surprised"
  | "expecting"
  | "grumpy"
  | "relaxed"
  | "full"
  | "flustered";
export type EmotionTag = "joy" | "tired" | "sad" | "anxious" | "calm" | "hopeful";
export type MalkongEventKind = "random" | "emotion" | "decor" | "social";
export type MalkongBreedId =
  | "maltese"
  | "toy-poodle"
  | "siberian-husky"
  | "welsh-corgi"
  | "shiba"
  | "golden-retriever"
  | "cheese-cat"
  | "tuxedo-cat"
  | "russian-blue"
  | "calico-cat"
  | "white-rabbit"
  | "snow-penguin";

export interface Inventory {
  treats: InventoryBucket<TreatId>;
  gifts: InventoryBucket<GiftId>;
  decor: InventoryBucket<DecorItemId>;
  wearables: InventoryBucket<WearableItemId>;
}

export interface PlacedDecor {
  instanceId: string;
  itemId: DecorItemId;
  areaId: HouseAreaId;
  x: number;
  y: number;
}

export interface Achievement {
  id: AchievementId;
  achievedAt: string;
}

export interface DailyEmotion {
  date: string;
  tag: EmotionTag;
}

export interface HealingLogEntry {
  id: string;
  date: string;
  emotion: EmotionTag;
  message: string;
  createdAt: string;
}

export interface MalkongEventEntry {
  id: string;
  date: string;
  kind: MalkongEventKind;
  title: string;
  message: string;
  areaId: HouseAreaId;
  malkongIds: string[];
  createdAt: string;
}

export type TitleId =
  | "first-diary"
  | "three-day-streak"
  | "seven-day-streak"
  | "emotion-explorer"
  | "treat-master"
  | "interior-expert"
  | "close-bond"
  | "full-keeper";

export interface EarnedTitle {
  id: TitleId;
  earnedAt: string;
}


export type OnboardingStep = "intro" | "name" | "diary" | "care" | "decor" | "done";

export interface GameState {
  diaryEntries: DiaryEntry[];
  activityLogs: DailyActivityLog[];
  playerName: string;
  petName: string;
  currentFormId: MalkongBreedId;
  unlockedFormIds: MalkongBreedId[];
  evolutionEffectId?: string;
  ownedMalkong: Malkong[];
  inventory: Inventory;
  placedDecor: PlacedDecor[];
  achievements: Achievement[];
  homeType: HomeType;
  unlockedHomeTypes: HomeType[];
  currentArea: HouseAreaId;
  unlockedAreas: HouseAreaId[];
  careActionCount: number;
  dailyEmotion?: DailyEmotion;
  healingLogs: HealingLogEntry[];
  eventLog: MalkongEventEntry[];
  lastEventAt?: string;
  points: number;
  titles: EarnedTitle[];
  onboardingStep: OnboardingStep;
  diaryStreak: number;
  lastDiaryDate: string | undefined;
  seenEmotions: EmotionTag[];
}

export type MalkongWorldDialogueContext =
  | "ambient"
  | "tap"
  | "emotion"
  | "area"
  | "decor"
  | "care"
  | "affection"
  | "social";

export type MalkongWorldContentStatus = "review" | "approved";
export type MalkongWorldBondLevel = "stranger" | "friend" | "best-friend";
export type MalkongWorldCareAction = "treat" | "gift" | "pickup" | "drop";
export type MalkongWorldElement = "earth" | "fire" | "water" | "metal" | "wood";

export interface MalkongWorldDialogueLine {
  id: string;
  text: string;
  context: MalkongWorldDialogueContext;
  emotions?: EmotionTag[];
  areaIds?: HouseAreaId[];
  decorIds?: DecorItemId[];
  careActions?: MalkongWorldCareAction[];
  bondLevels?: MalkongWorldBondLevel[];
  partnerBreedIds?: MalkongBreedId[];
}

export interface MalkongWorldProfile {
  breedId: MalkongBreedId;
  mbti: string;
  constellation: string;
  element: MalkongWorldElement;
  motto: string;
  voiceGuide: string;
  specialFriendBreedId: MalkongBreedId;
  contentStatus: MalkongWorldContentStatus;
  dialogue: readonly MalkongWorldDialogueLine[];
}
