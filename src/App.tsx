import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BREED_PROFILES,
  DECOR_CATALOG,
  EMOTION_CATALOG,
  EMOTION_LABELS,
  WEARABLE_CATALOG,
  EVENT_CATALOG,
  EXPRESSION_LABELS,
  GIFT_CATALOG,
  HOME_CATALOG,
  HOUSE_AREA_CATALOG,
  MOTION_LABELS,
  PERSONALITY_LABELS,
  TITLE_CATALOG,
  TREAT_CATALOG,
  getBreedProfile,
  getDecorItem,
  getHomeItem,
  getWearableItem
} from "./gameCatalog";
import { GameCanvas } from "./game/GameCanvas";
import { ArtReviewGallery } from "./ArtReviewGallery";
import { MalkongPortrait } from "./MalkongPortrait";
import { platformBridge } from "./platformBridge";
import { defaultGameState, loadGameState, saveGameState } from "./storage";
import type {
  Achievement,
  AchievementId,
  DecorItemId,
  DiaryEntry,
  EarnedTitle,
  EmotionTag,
  GameState,
  GiftId,
  HomeType,
  HouseAreaId,
  InventoryBucket,
  Malkong,
  MalkongBreedId,
  MalkongExpression,
  MalkongEventKind,
  MalkongMotion,
  MalkongPersonality,
  PlacedDecor,
  TitleId,
  TreatId,
  WearableItemId,
  WearableSlot
} from "./types";

type TabId = "home" | "diary" | "care" | "record";
type CareSubTab = "treat" | "decor" | "wearable";
type RecordSubTab = "titles" | "memory" | "collection";

function todayKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function yesterdayKey(fromDate: string) {
  const d = new Date(fromDate + "T00:00:00");
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function createId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function clampAffection(value: number) {
  return Math.max(0, Math.min(100, value));
}

function getCount<T extends string>(bucket: InventoryBucket<T>, id: T) {
  return bucket[id] ?? 0;
}

function changeCount<T extends string>(bucket: InventoryBucket<T>, id: T, delta: number) {
  return { ...bucket, [id]: Math.max(0, (bucket[id] ?? 0) + delta) };
}

function addActivityLog(state: GameState, message: string): GameState {
  const now = new Date().toISOString();
  return {
    ...state,
    activityLogs: [
      { id: createId("activity"), date: todayKey(), message, createdAt: now },
      ...state.activityLogs
    ].slice(0, 80)
  };
}

function addAchievement(items: Achievement[], id: AchievementId, now: string) {
  if (items.some((item) => item.id === id)) return items;
  return [...items, { id, achievedAt: now }];
}

function getHomeAreas(homeType: HomeType) {
  return getHomeItem(homeType).areas;
}

function addHomeType(items: HomeType[], id: HomeType) {
  return items.includes(id) ? items : [...items, id];
}

function evaluateAchievements(state: GameState): GameState {
  const now = new Date().toISOString();
  let achievements = state.achievements;

  if (state.ownedMalkong.some((m) => (m.lastGiftedAt ?? "").length > 0)) {
    achievements = addAchievement(achievements, "first-gift", now);
  }
  if (state.placedDecor.length > 0) {
    achievements = addAchievement(achievements, "first-decor", now);
  }
  if (state.ownedMalkong.some((m) => m.affection >= 30)) {
    achievements = addAchievement(achievements, "close-friend", now);
  }
  if (state.unlockedFormIds.length >= 3 && state.placedDecor.length >= 3) {
    achievements = addAchievement(achievements, "full-house", now);
  }
  return achievements === state.achievements ? state : { ...state, achievements };
}

function evaluateTitles(state: GameState): EarnedTitle[] {
  const now = new Date().toISOString();
  const existing = new Set(state.titles.map((t) => t.id));
  const next: EarnedTitle[] = [];

  const check = (id: TitleId, condition: boolean) => {
    if (condition && !existing.has(id)) {
      next.push({ id, earnedAt: now });
    }
  };

  check("first-diary", state.diaryEntries.length >= 1);
  check("three-day-streak", state.diaryStreak >= 3);
  check("seven-day-streak", state.diaryStreak >= 7);
  check("emotion-explorer", state.seenEmotions.length >= 6);
  check("treat-master", state.careActionCount >= 10);
  check("interior-expert", state.placedDecor.length >= 3);
  check("close-bond", state.ownedMalkong.some((m) => m.affection >= 50));
  check("full-keeper", state.unlockedFormIds.length >= 3);

  return [...state.titles, ...next];
}

function evaluateProgress(state: GameState, _prevTitleIds: Set<TitleId>): GameState {
  const withAchievements = evaluateAchievements(state);
  const nextTitles = evaluateTitles(withAchievements);
  return { ...withAchievements, titles: nextTitles };
}

function cloneDefaultState(): GameState {
  return JSON.parse(JSON.stringify(defaultGameState)) as GameState;
}

function detectEmotion(text: string): EmotionTag {
  const normalized = text.toLowerCase();
  const rules: Array<{ tag: EmotionTag; words: string[] }> = [
    { tag: "joy", words: ["기뻐", "좋아", "행복", "웃", "즐거", "신나", "최고"] },
    { tag: "tired", words: ["피곤", "지쳐", "힘들", "졸려", "쉬고", "기운"] },
    { tag: "sad", words: ["슬퍼", "눈물", "외로", "우울", "속상", "아파"] },
    { tag: "anxious", words: ["불안", "걱정", "무서", "긴장", "초조", "답답"] },
    { tag: "hopeful", words: ["기대", "설레", "해보고", "될 것", "바라", "꿈"] },
    { tag: "calm", words: ["평온", "괜찮", "잔잔", "차분", "포근", "편안"] }
  ];
  return rules.find((rule) => rule.words.some((word) => normalized.includes(word)))?.tag ?? "calm";
}

function getEmotionItem(tag: EmotionTag) {
  return EMOTION_CATALOG.find((item) => item.id === tag) ?? EMOTION_CATALOG[4];
}

export default function App() {
  const reviewEnabled = import.meta.env.DEV && new URLSearchParams(window.location.search).get("art-review") === "1";
  return reviewEnabled ? <ArtReviewGallery /> : <DiaryApp />;
}

function DiaryApp() {
  const [state, setState] = useState<GameState>(() => {
    const loaded = loadGameState();
    return evaluateProgress(loaded, new Set(loaded.titles.map((t) => t.id)));
  });
  const [playerNameDraft, setPlayerNameDraft] = useState(state.petName || state.ownedMalkong[0]?.name || "");
  const [tab, setTab] = useState<TabId>("home");
  const [careTab, setCareTab] = useState<CareSubTab>("treat");
  const [recordTab, setRecordTab] = useState<RecordSubTab>("titles");
  const [homeMode, setHomeMode] = useState<"care" | "decorate">("care");
  const [selectedMalkongId, setSelectedMalkongId] = useState(state.ownedMalkong[0]?.id ?? "starter-rabbit");
  const [headerTapCount, setHeaderTapCount] = useState(0);
  const [adminVisible, setAdminVisible] = useState(false);
  const [newTitleId, setNewTitleId] = useState<TitleId | null>(null);
  const [treatEffect, setTreatEffect] = useState<{ id: string; icon: string; malkongX: number; malkongY: number } | null>(null);
  const date = todayKey();
  const pet = state.ownedMalkong[0];
  const petName = state.petName || pet?.name || "콩떡이";
  const currentForm = getBreedProfile(state.currentFormId);
  const equippedWearables = pet?.equippedWearables ?? {};

  useEffect(() => {
    saveGameState(state);
  }, [state]);

  // Flash new title badge
  useEffect(() => {
    if (newTitleId) {
      const timer = window.setTimeout(() => setNewTitleId(null), 3000);
      return () => window.clearTimeout(timer);
    }
  }, [newTitleId]);

  // Autonomous malkong movement
  useEffect(() => {
    const timer = window.setInterval(() => {
      setState((current) => {
        const homeAreas = getHomeAreas(current.homeType);
        if (homeAreas.length < 2 || Math.random() > 0.28) return current;
        const movable = current.ownedMalkong.slice(0, 1).filter(
          (m) => !["pickedUp", "wiggle", "happyHold"].includes(m.currentMotion ?? "idle")
        );
        if (movable.length === 0) return current;
        const picked = movable[Math.floor(Math.random() * movable.length)];
        const nextArea = pickPreferredArea(picked, homeAreas);
        if (nextArea === picked.areaId) return current;
        return {
          ...current,
          ownedMalkong: current.ownedMalkong.map((m) =>
            m.id === picked.id
              ? { ...m, areaId: nextArea, x: 46 + Math.floor(Math.random() * 16), y: 54 + Math.floor(Math.random() * 18) }
              : m
          )
        };
      });
    }, 45_000);
    return () => window.clearInterval(timer);
  }, []);

  // Random event system
  useEffect(() => {
    const timer = window.setInterval(() => {
      setState((current) => {
        if (Math.random() > 0.38) return current;
        const event = pickEvent(current, date);
        if (!event) return current;
        const now = new Date().toISOString();
        return {
          ...current,
          ownedMalkong: current.ownedMalkong.map((m) =>
            event.malkongs.some((p) => p.id === m.id)
              ? { ...m, currentMotion: event.motion, currentExpression: event.expression }
              : m
          ),
          eventLog: [
            {
              id: createId("event"),
              date,
              kind: event.kind,
              title: event.title,
              message: event.message,
              areaId: current.currentArea,
              malkongIds: event.malkongs.map((m) => m.id),
              createdAt: now
            },
            ...current.eventLog
          ].slice(0, 40),
          healingLogs: [
            {
              id: createId("healing"),
              date,
              emotion: current.dailyEmotion?.tag ?? "calm",
              message: event.message,
              createdAt: now
            },
            ...current.healingLogs
          ].slice(0, 30),
          lastEventAt: now
        };
      });
    }, 35_000);
    return () => window.clearInterval(timer);
  }, [date]);

  const todayEntry = useMemo(
    () => state.diaryEntries.find((e) => e.date === date),
    [date, state.diaryEntries]
  );

  const visibleMalkongs = useMemo(
    () => state.ownedMalkong.slice(0, 1).filter((m) => m.areaId === state.currentArea),
    [state.currentArea, state.ownedMalkong]
  );

  const selectedMalkong = useMemo(
    () => state.ownedMalkong.find((m) => m.id === selectedMalkongId) ?? state.ownedMalkong[0],
    [selectedMalkongId, state.ownedMalkong]
  );
  const selectedBreed = selectedMalkong ? getBreedProfile(selectedMalkong.breedId) : undefined;

  const latestAchievement = state.achievements.at(-1);
  const todayEmotion = state.dailyEmotion?.date === date ? getEmotionItem(state.dailyEmotion.tag) : undefined;
  const latestEvent = state.eventLog[0];
  const currentHome = getHomeItem(state.homeType);
  const visibleHomeAreas = currentHome.areas;
  const currentArea = HOUSE_AREA_CATALOG.find((a) => a.id === state.currentArea) ?? HOUSE_AREA_CATALOG[0];
  const currentAreaMalkongs = visibleMalkongs;
  const currentAreaDecor = useMemo(
    () => state.placedDecor.filter((d) => d.areaId === state.currentArea),
    [state.currentArea, state.placedDecor]
  );
  const memoryDays = useMemo(() => {
    const dates = Array.from(
      new Set([
        ...state.diaryEntries.map((e) => e.date),
        ...state.eventLog.map((e) => e.date),
        ...state.healingLogs.map((l) => l.date)
      ])
    ).sort((a, b) => b.localeCompare(a));
    return dates.slice(0, 12).map((d) => ({
      date: d,
      diary: state.diaryEntries.find((e) => e.date === d),
      events: state.eventLog.filter((e) => e.date === d).slice(0, 3),
      logs: state.healingLogs.filter((l) => l.date === d).slice(0, 2)
    }));
  }, [state.diaryEntries, state.eventLog, state.healingLogs]);

  const selectedRecentEvents = selectedMalkong
    ? state.eventLog.filter((e) => e.malkongIds.includes(selectedMalkong.id)).slice(0, 3)
    : [];

  const pointsPreview = useMemo(() => {
    if (todayEntry) return null;
    const yesterday = yesterdayKey(date);
    const potentialStreak = state.lastDiaryDate === yesterday ? state.diaryStreak + 1 : 1;
    const bonus = potentialStreak >= 7 ? 20 : potentialStreak >= 3 ? 10 : potentialStreak >= 2 ? 5 : 0;
    return { base: 10, bonus, streak: potentialStreak };
  }, [date, todayEntry, state.lastDiaryDate, state.diaryStreak]);


  // ── Handlers ──────────────────────────────────────────────────────────────

  const generateDailyDiary = () => {
    if (todayEntry) return;

    setState((current) => {
      if (current.diaryEntries.some((entry) => entry.date === date)) return current;

      const dayNumber = current.diaryEntries.length + 1;
      const todayEvents = current.eventLog.filter((event) => event.date === date).slice(0, 3);
      const todayLogs = current.activityLogs.filter((log) => log.date === date).slice(0, 4);
      const activeNames = current.ownedMalkong.slice(0, 1).map((malkong) => current.petName || malkong.name.replace(" 말콩이", ""));
      const home = getHomeItem(current.homeType);
      const area = HOUSE_AREA_CATALOG.find((item) => item.id === current.currentArea)?.name ?? "집";
      const eventSentence = todayEvents.length > 0
        ? todayEvents.map((event) => event.title).join(", ")
        : todayLogs.length > 0
          ? todayLogs.map((log) => log.message).join(", ")
          : activeNames.length > 0
            ? activeNames.join(", ") + "와 " + area + "에서 조용히 시간을 보냈다"
            : area + "을 정리하며 " + (current.petName || "말랑이") + "가 쉴 자리를 준비했다";
      const text = dayNumber + "일차. " + home.name + "의 " + area + "에서 " + eventSentence + ". 오늘도 작은 온기가 남았다.";
      const emotion: EmotionTag = todayEvents.some((event) => event.kind === "social")
        ? "joy"
        : todayEvents.some((event) => event.kind === "decor")
          ? "hopeful"
          : "calm";
      const emotionItem = getEmotionItem(emotion);
      const yesterday = yesterdayKey(date);
      const newStreak = current.lastDiaryDate === yesterday ? current.diaryStreak + 1 : 1;
      let pointsEarned = 10;
      if (newStreak >= 7) pointsEarned += 20;
      else if (newStreak >= 3) pointsEarned += 10;
      else if (newStreak >= 2) pointsEarned += 5;

      let giftBonus = { ...current.inventory.gifts };
      if (current.diaryEntries.length % 3 === 2) giftBonus = changeCount(giftBonus, "tiny-ribbon", 1);
      if (current.diaryEntries.length % 5 === 4) giftBonus = changeCount(giftBonus, "warm-blanket", 1);

      const baseState: GameState = {
        ...current,
        diaryEntries: [{ id: createId("diary"), date, text, emotion, createdAt: new Date().toISOString() }, ...current.diaryEntries],
        dailyEmotion: { date, tag: emotion },
        points: current.points + pointsEarned,
        diaryStreak: newStreak,
        lastDiaryDate: date,
        seenEmotions: Array.from(new Set([...current.seenEmotions, emotion])) as EmotionTag[],
        inventory: {
          ...current.inventory,
          treats: changeCount(current.inventory.treats, emotionItem.rewardTreatId, 2),
          gifts: giftBonus
        },
        onboardingStep: current.onboardingStep === "diary" ? "care" : current.onboardingStep
      };

      const prevTitleIds = new Set(current.titles.map((t) => t.id));
      const next = evaluateProgress(baseState, prevTitleIds);
      const newTitle = next.titles.find((t) => !prevTitleIds.has(t.id));
      if (newTitle) setNewTitleId(newTitle.id);
      return next;
    });
    platformBridge.haptic?.("soft");
  };

  const onPlacementChange = useCallback((id: string, x: number, y: number) => {
    setState((current) => ({
      ...current,
      ownedMalkong: current.ownedMalkong.map((m) => (m.id === id ? { ...m, x, y } : m))
    }));
  }, []);

  const onDecorPlacementChange = useCallback((instanceId: string, x: number, y: number) => {
    setState((current) => ({
      ...current,
      placedDecor: current.placedDecor.map((d) => (d.instanceId === instanceId ? { ...d, x, y } : d))
    }));
  }, []);

  const onMalkongInteract = useCallback((id: string) => {
    setSelectedMalkongId(id);
    setState((current) => {
      const now = Date.now();
      const prevTitleIds = new Set(current.titles.map((t) => t.id));
      const updated = {
        ...current,
        ownedMalkong: current.ownedMalkong.map((m) => {
          if (m.id !== id) return m;
          const last = m.lastInteractedAt ? new Date(m.lastInteractedAt).getTime() : 0;
          const canGain = now - last > 30_000;
          return {
            ...m,
            affection: canGain ? clampAffection(m.affection + 1) : m.affection,
            currentMotion: "hop" as MalkongMotion,
            currentExpression: canGain ? ("happy" as MalkongExpression) : ("neutral" as MalkongExpression),
            lastInteractedAt: new Date(now).toISOString()
          };
        }),
        points: current.points + 1
      };
      const touched = current.ownedMalkong.find((m) => m.id === id);
      const logged = touched ? addActivityLog(updated, (current.petName || touched.name.replace(" 말콩이", "")) + "와 인사했다") : updated;
      return evaluateProgress(logged, prevTitleIds);
    });
  }, []);

  const giveTreat = (id: TreatId) => {
    if (!selectedMalkong || getCount(state.inventory.treats, id) <= 0) return;
    const item = TREAT_CATALOG.find((t) => t.id === id);
    if (!item) return;

    setState((current) => {
      const prevTitleIds = new Set(current.titles.map((t) => t.id));
      const updated = {
        ...current,
        inventory: { ...current.inventory, treats: changeCount(current.inventory.treats, id, -1) },
        careActionCount: current.careActionCount + 1,
        points: current.points + 2,
        onboardingStep: (current.onboardingStep === "care" ? "decor" : current.onboardingStep) as GameState["onboardingStep"],
        ownedMalkong: current.ownedMalkong.map((m) =>
          m.id === selectedMalkong.id
            ? {
                ...m,
                affection: clampAffection(
                  m.affection + item.affection + (item.preferredBy?.includes(m.species) ? 2 : 0)
                ),
                currentMotion: "hop" as MalkongMotion,
                currentExpression: "full" as MalkongExpression,
                lastGiftedAt: new Date().toISOString()
              }
            : m
        )
      };
      const logged = addActivityLog(updated, (state.petName || selectedMalkong.name.replace(" 말콩이", "")) + "에게 " + item.name + "을 건넸다");
      const next = evaluateProgress(logged, prevTitleIds);
      const newTitle = next.titles.find((t) => !prevTitleIds.has(t.id));
      if (newTitle) setNewTitleId(newTitle.id);
      return next;
    });
    platformBridge.haptic?.("soft");
    if (selectedMalkong) {
      const icon = id === "berry-cookie" ? "🍪" : "🥛";
      const effectId = createId("treat");
      setTreatEffect({ id: effectId, icon, malkongX: selectedMalkong.x, malkongY: selectedMalkong.y });
      window.setTimeout(() => setTreatEffect((cur) => cur?.id === effectId ? null : cur), 1400);
    }
  };

  const giveGift = (id: GiftId) => {
    if (!selectedMalkong || getCount(state.inventory.gifts, id) <= 0) return;
    const item = GIFT_CATALOG.find((g) => g.id === id);
    if (!item) return;

    setState((current) => {
      const prevTitleIds = new Set(current.titles.map((t) => t.id));
      const updated = {
        ...current,
        inventory: { ...current.inventory, gifts: changeCount(current.inventory.gifts, id, -1) },
        careActionCount: current.careActionCount + 1,
        points: current.points + 5,
        onboardingStep: (current.onboardingStep === "care" ? "decor" : current.onboardingStep) as GameState["onboardingStep"],
        ownedMalkong: current.ownedMalkong.map((m) =>
          m.id === selectedMalkong.id
            ? {
                ...m,
                affection: clampAffection(
                  m.affection + item.affection + (item.preferredBy?.includes(m.species) ? 3 : 0)
                ),
                currentMotion: "hop" as MalkongMotion,
                currentExpression: "delighted" as MalkongExpression,
                lastGiftedAt: new Date().toISOString()
              }
            : m
        )
      };
      const logged = addActivityLog(updated, (state.petName || selectedMalkong.name.replace(" 말콩이", "")) + "에게 " + item.name + "을 선물했다");
      const next = evaluateProgress(logged, prevTitleIds);
      const newTitle = next.titles.find((t) => !prevTitleIds.has(t.id));
      if (newTitle) setNewTitleId(newTitle.id);
      return next;
    });
    platformBridge.haptic?.("soft");
    if (selectedMalkong) {
      const icon = id === "tiny-ribbon" ? "🎀" : "🛏️";
      const effectId = createId("gift");
      setTreatEffect({ id: effectId, icon, malkongX: selectedMalkong.x, malkongY: selectedMalkong.y });
      window.setTimeout(() => setTreatEffect((cur) => cur?.id === effectId ? null : cur), 1400);
    }
  };

  const placeDecor = (itemId: DecorItemId) => {
    if (getCount(state.inventory.decor, itemId) <= 0) return;
    const item = getDecorItem(itemId);
    const placed: PlacedDecor = {
      instanceId: createId("decor"),
      itemId,
      areaId: state.currentArea,
      x: item.defaultX,
      y: item.defaultY
    };

    setState((current) => {
      const prevTitleIds = new Set(current.titles.map((t) => t.id));
      const updated = {
        ...current,
        inventory: { ...current.inventory, decor: changeCount(current.inventory.decor, itemId, -1) },
        placedDecor: [...current.placedDecor, placed],
        points: current.points + 3,
        onboardingStep: (current.onboardingStep === "decor" ? "done" : current.onboardingStep) as GameState["onboardingStep"]
      };
      const logged = addActivityLog(updated, item.name + "을 " + currentArea.name + "에 놓았다");
      const next = evaluateProgress(logged, prevTitleIds);
      const newTitle = next.titles.find((t) => !prevTitleIds.has(t.id));
      if (newTitle) setNewTitleId(newTitle.id);
      return next;
    });
  };

  const collectDecor = (instanceId: string) => {
    const placed = state.placedDecor.find((d) => d.instanceId === instanceId);
    if (!placed) return;
    setState((current) => ({
      ...current,
      inventory: { ...current.inventory, decor: changeCount(current.inventory.decor, placed.itemId, 1) },
      placedDecor: current.placedDecor.filter((d) => d.instanceId !== instanceId)
    }));
  };


  const advanceOnboarding = (step: GameState["onboardingStep"]) => {
    setState((current) => ({ ...current, onboardingStep: step }));
  };

  const clearLocalData = () => {
    const next = cloneDefaultState();
    setState(next);
    setPlayerNameDraft(next.petName || next.ownedMalkong[0]?.name || "");
    setSelectedMalkongId("starter-rabbit");
  };

  const revealAdmin = () => {
    const nextCount = headerTapCount + 1;
    setHeaderTapCount(nextCount);
    if (nextCount >= 5) {
      setAdminVisible(true);
      setHeaderTapCount(0);
    }
  };

  const updateSelectedMalkong = (patch: Partial<Malkong>) => {
    if (!selectedMalkong) return;
    setState((current) => ({
      ...current,
      ownedMalkong: current.ownedMalkong.map((m) => (m.id === selectedMalkong.id ? { ...m, ...patch } : m))
    }));
  };


  const updatePetName = (name: string, nextStep?: GameState["onboardingStep"]) => {
    const trimmed = name.trim().slice(0, 12);
    if (!trimmed) return;
    setState((current) => ({
      ...current,
      petName: trimmed,
      playerName: current.playerName || trimmed,
      onboardingStep: nextStep ?? current.onboardingStep,
      ownedMalkong: current.ownedMalkong.slice(0, 1).map((m) => ({ ...m, name: trimmed }))
    }));
  };

  const performPetAction = (motion: MalkongMotion, expression: MalkongExpression, message: string, affectionGain = 1) => {
    if (!selectedMalkong) return;
    setState((current) => {
      const prevTitleIds = new Set(current.titles.map((t) => t.id));
      const updated = {
        ...current,
        careActionCount: current.careActionCount + 1,
        points: current.points + 1,
        ownedMalkong: current.ownedMalkong.slice(0, 1).map((m) => ({
          ...m,
          affection: clampAffection(m.affection + affectionGain),
          currentMotion: motion,
          currentExpression: expression,
          lastInteractedAt: new Date().toISOString()
        }))
      };
      return evaluateProgress(addActivityLog(updated, message), prevTitleIds);
    });
    platformBridge.haptic?.("soft");
  };

  const equipWearable = (id: WearableItemId) => {
    if (getCount(state.inventory.wearables, id) <= 0) return;
    const item = getWearableItem(id);
    setState((current) => ({
      ...current,
      ownedMalkong: current.ownedMalkong.slice(0, 1).map((m) => ({
        ...m,
        equippedWearables: { ...(m.equippedWearables ?? {}), [item.slot]: id }
      }))
    }));
  };

  const unequipWearable = (slot: WearableSlot) => {
    setState((current) => ({
      ...current,
      ownedMalkong: current.ownedMalkong.slice(0, 1).map((m) => {
        const next = { ...(m.equippedWearables ?? {}) };
        delete next[slot];
        return { ...m, equippedWearables: next };
      })
    }));
  };

  const transformToForm = (formId?: MalkongBreedId) => {
    if (!selectedMalkong) return;
    const nextLocked = BREED_PROFILES.find((profile) => !state.unlockedFormIds.includes(profile.id));
    const currentIndex = BREED_PROFILES.findIndex((profile) => profile.id === state.currentFormId);
    const targetId = formId ?? nextLocked?.id ?? BREED_PROFILES[(currentIndex + 1) % BREED_PROFILES.length].id;
    const target = getBreedProfile(targetId);
    const alreadyUnlocked = state.unlockedFormIds.includes(target.id);
    const unlockCost = alreadyUnlocked ? 0 : 20;
    const availablePoints = state.points;
    if (availablePoints < unlockCost) return;
    const effectId = createId("evolution");
    setState((current) => {
      const prevTitleIds = new Set(current.titles.map((t) => t.id));
      const updated = {
        ...current,
        points: current.points - unlockCost,
        currentFormId: target.id,
        unlockedFormIds: Array.from(new Set([...current.unlockedFormIds, target.id])),
        evolutionEffectId: effectId,
        ownedMalkong: current.ownedMalkong.slice(0, 1).map((m) => ({
          ...m,
          species: target.species,
          breedId: target.id,
          personality: target.defaultPersonality,
          favoriteDecor: target.favoriteDecor,
          currentMotion: "hop" as MalkongMotion,
          currentExpression: "delighted" as MalkongExpression
        }))
      };
      return evaluateProgress(addActivityLog(updated, (current.petName || "말랑이") + "가 " + target.name.replace(" 말콩이", "") + " 폼으로 변신했다"), prevTitleIds);
    });
    window.setTimeout(() => setState((current) => current.evolutionEffectId === effectId ? { ...current, evolutionEffectId: undefined } : current), 1800);
  };

  const buyHome = (homeType: HomeType) => {
    const home = getHomeItem(homeType);
    if (state.unlockedHomeTypes.includes(homeType) || state.points < home.price) return;
    setState((current) => {
      if (current.unlockedHomeTypes.includes(homeType) || current.points < home.price) return current;
      return addActivityLog({
        ...current,
        points: current.points - home.price,
        unlockedHomeTypes: addHomeType(current.unlockedHomeTypes, homeType)
      }, home.name + "을 구매했다");
    });
  };

  const moveToHome = (homeType: HomeType) => {
    if (!state.unlockedHomeTypes.includes(homeType)) return;
    const areas = getHomeAreas(homeType);
    setState((current) => ({
      ...current,
      homeType,
      unlockedAreas: areas,
      currentArea: areas.includes(current.currentArea) ? current.currentArea : areas[0],
      ownedMalkong: current.ownedMalkong.map((m) =>
        areas.includes(m.areaId) ? m : { ...m, areaId: areas[0], x: 44, y: 58 }
      )
    }));
  };

  const moveToArea = (areaId: HouseAreaId) => {
    if (!visibleHomeAreas.includes(areaId)) return;
    setState((current) => ({ ...current, currentArea: areaId }));
  };

  const sendSelectedToArea = (areaId: HouseAreaId) => {
    if (!selectedMalkong || !visibleHomeAreas.includes(areaId)) return;
    setState((current) => ({
      ...current,
      ownedMalkong: current.ownedMalkong.map((m) =>
        m.id === selectedMalkong.id ? { ...m, areaId, x: 48, y: 58 } : m
      ),
      currentArea: areaId
    }));
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <main className="app-shell">
      {/* ── Onboarding overlay ── */}
      {state.onboardingStep === "intro" && (
        <div className="onboarding-full">
          <div className="onboarding-card">
            <div className="onboarding-icon">🐇</div>
            <h2 className="onboarding-title">말랑이 키우기</h2>
            <p className="onboarding-desc">
              한 마리의 말랑한 친구를 키우고, 12개의 폼으로 변신시켜요.<br />
              그날 로그를 모아 <strong>1일차 일기</strong>처럼 자동 정리합니다.
            </p>
            <p className="onboarding-sub">
              포인트로 큰 집과 착용 소품을 사고, 변신 폼을 모아봐!
            </p>
            <button type="button" className="onboarding-btn" onClick={() => advanceOnboarding("name")}>
              시작할게요 🌱
            </button>
          </div>
        </div>
      )}

      {state.onboardingStep === "name" && (
        <div className="onboarding-full">
          <div className="onboarding-card">
            <div className="onboarding-icon">🏷️</div>
            <h2 className="onboarding-title">이 아이 이름을 정해줘</h2>
            <p className="onboarding-desc">설정에서 언제든 바꿀 수 있고, 대화 중에 이름을 불러요.</p>
            <input
              className="name-input"
              value={playerNameDraft}
              placeholder="말랑이 이름"
              maxLength={12}
              onChange={(e) => setPlayerNameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && playerNameDraft.trim()) {
                  updatePetName(playerNameDraft, "diary");
                }
              }}
            />
            <button
              type="button"
              className="onboarding-btn"
              disabled={!playerNameDraft.trim()}
              onClick={() => updatePetName(playerNameDraft, "diary")}
            >
              이 이름으로 시작
            </button>
          </div>
        </div>
      )}

      {/* ── New title toast ── */}
      {newTitleId && (() => {
        const titleItem = TITLE_CATALOG.find((t) => t.id === newTitleId);
        return titleItem ? (
          <div className="title-toast">
            <span>{titleItem.icon}</span>
            <span>칭호 획득: {titleItem.name}</span>
          </div>
        ) : null;
      })()}

      {/* ── Header ── */}
      <header className="app-header">
        <h1 onClick={revealAdmin}>말랑이 키우기</h1>
        <div className="header-right">
          <div className="points-badge">🪙 {state.points}</div>
          <button type="button" className="header-count" onClick={revealAdmin} aria-label="해금 폼 수">
            {state.unlockedFormIds.length}/12
          </button>
        </div>
      </header>

      {/* ── Tab content ── */}
      <div className="tab-content">

        {/* HOME tab */}
        {tab === "home" && (
          <div className="home-panel">
            <div className="home-top-bar">
              <div className="area-strip">
                {visibleHomeAreas.map((areaId) => {
                  const area = HOUSE_AREA_CATALOG.find((item) => item.id === areaId) ?? HOUSE_AREA_CATALOG[0];
                  const count = pet?.areaId === area.id ? 1 : 0;
                  return (
                    <button
                      type="button"
                      key={area.id}
                      className={area.id === state.currentArea ? "active" : ""}
                      onClick={() => moveToArea(area.id)}
                    >
                      {area.name} {count}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className={`decor-toggle${homeMode === "decorate" ? " active" : ""}`}
                onClick={() => setHomeMode((m) => m === "care" ? "decorate" : "care")}
              >
                {homeMode === "decorate" ? "완료" : "🛋️"}
              </button>
            </div>
            <div className="home-type-strip">
              {HOME_CATALOG.map((home) => {
                const isUnlocked = state.unlockedHomeTypes.includes(home.id);
                return (
                  <button
                    type="button"
                    key={home.id}
                    className={home.id === state.homeType ? "active" : ""}
                    onClick={() => isUnlocked ? moveToHome(home.id) : buyHome(home.id)}
                    title={isUnlocked ? home.description : home.unlockHint}
                  >
                    {home.name}{isUnlocked ? "" : " " + home.price + "pt"}
                  </button>
                );
              })}
            </div>
            <div className="game-panel">
              <GameCanvas
                homeType={state.homeType}
                playerName={state.playerName || petName}
                currentArea={state.currentArea}
                unlockedAreas={state.unlockedAreas}
                emotion={todayEmotion?.id}
                malkongs={currentAreaMalkongs}
                placedDecor={currentAreaDecor}
                mode={homeMode}
                treatEffect={treatEffect}
                evolutionEffectId={state.evolutionEffectId}
                onPlacementChange={onPlacementChange}
                onDecorPlacementChange={onDecorPlacementChange}
                onMalkongInteract={onMalkongInteract}
              />
            </div>
          </div>
        )}

        {/* DIARY tab */}
        {tab === "diary" && (
          <div className="diary-panel">
            {state.onboardingStep === "diary" && (
              <div className="onboarding-tip-bubble">
                📔 오늘 로그를 모아 1일차 일기로 정리해봐
              </div>
            )}
            <div className="date-row">
              <span>{date}</span>
              <span>{todayEntry ? state.diaryEntries.length + "일차 기록 완료" : "오늘 로그 정리 대기"}</span>
            </div>
            <div className="diary-generate-card">
              <strong>{todayEntry ? "오늘의 일기" : "오늘 로그로 일기 쓰기"}</strong>
              <p>{todayEntry ? todayEntry.text : "이동, 이벤트, 돌봄 기록을 바탕으로 하루 일기를 자동으로 정리해요."}</p>
              <button type="button" onClick={generateDailyDiary} disabled={!!todayEntry}>
                {todayEntry ? "오늘 일기 완료" : state.diaryEntries.length + 1 + "일차 일기 생성"}
              </button>
            </div>
            {pointsPreview && !todayEntry ? (
              <p className="diary-reward-preview">
                📝 +{pointsPreview.base + pointsPreview.bonus}pt · 간식 2개
                {pointsPreview.streak >= 2 ? " · " + pointsPreview.streak + "일 연속 보너스!" : ""}
              </p>
            ) : (
              todayEntry && <p className="diary-streak-note">✅ 오늘 완료 · {state.diaryStreak}일 연속</p>
            )}
            {todayEntry ? <p className="today-entry">"{todayEntry.text}"</p> : null}
            {todayEmotion ? <p className="emotion-note">{todayEmotion.tone}</p> : null}
            {latestEvent ? (
              <div className="event-card">
                <strong>{latestEvent.title}</strong>
                <span>{latestEvent.message}</span>
              </div>
            ) : null}
            {latestAchievement ? <p className="achievement-toast">업적 달성!</p> : null}
          </div>
        )}

        {/* CARE tab */}
        {tab === "care" && (
          <div className="care-tab-panel">
            <div className="sub-tabs sub-tabs-3">
              <button type="button" className={careTab === "treat" ? "active" : ""} onClick={() => setCareTab("treat")}>
                돌보기
              </button>
              <button type="button" className={careTab === "decor" ? "active" : ""} onClick={() => setCareTab("decor")}>
                {state.onboardingStep === "decor" ? "🛋️ 꾸미기" : "꾸미기"}
              </button>
              <button type="button" className={careTab === "wearable" ? "active" : ""} onClick={() => setCareTab("wearable")}>
                착용
              </button>
            </div>

            {careTab === "treat" && (
              <>
                {state.onboardingStep === "care" && (
                  <div className="onboarding-tip-bubble" style={{ marginTop: 10 }}>
                    🍪 간식, 놀이, 쓰다듬기로 친밀도를 올려봐!
                  </div>
                )}
                {selectedMalkong && (
                  <div className="care-panel">
                    <div className="friend-card">
                      <strong>{petName}</strong>
                      <span>친밀도 {selectedMalkong.affection}/100</span>
                      <span>
                        {PERSONALITY_LABELS[selectedMalkong.personality]} ·{" "}
                        {MOTION_LABELS[selectedMalkong.currentMotion ?? "idle"]} ·{" "}
                        {EXPRESSION_LABELS[selectedMalkong.currentExpression ?? "neutral"]}
                      </span>
                      <span>좋아하는 소품 {getDecorItem(selectedMalkong.favoriteDecor ?? "round-rug").name}</span>
                      <span>현재 폼: {currentForm.name.replace(" 말콩이", "")}</span>
                      {selectedBreed ? <span>{selectedBreed.story}</span> : null}
                      <div className="affection-meter">
                        <span style={{ width: `${selectedMalkong.affection}%` }} />
                      </div>
                    </div>
                    {selectedBreed && (
                      <div className="dialogue-book">
                        <strong>대표 대사</strong>
                        {selectedBreed.lines.map((line) => <span key={line}>{line}</span>)}
                      </div>
                    )}
                    {selectedRecentEvents.length > 0 && (
                      <div className="profile-events">
                        {selectedRecentEvents.map((event) => (
                          <div key={event.id}>
                            <strong>{event.title}</strong>
                            <span>{event.message}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="quick-care-row">
                      <button type="button" onClick={() => performPetAction("happyHold", "happy", petName + "를 쓰다듬었다", 2)}>쓰다듬기</button>
                      <button type="button" onClick={() => performPetAction("wiggle", "delighted", petName + "와 놀아줬다", 2)}>놀아주기</button>
                      <button type="button" onClick={() => performPetAction("lieDown", "sleepy", petName + "가 낮잠을 잤다", 1)}>재우기</button>
                      <button type="button" onClick={() => performPetAction("inspect", "surprised", petName + "가 목욕 후 반짝였다", 1)}>씻기</button>
                      <button type="button" onClick={() => transformToForm()} disabled={state.unlockedFormIds.length < 12 && state.points < 20}>변신 시도{state.unlockedFormIds.length < 12 ? " 20pt" : ""}</button>
                    </div>
                    <div className="area-send-row">
                      {HOUSE_AREA_CATALOG.filter((a) => visibleHomeAreas.includes(a.id)).map((area) => (
                        <button type="button" key={area.id} onClick={() => sendSelectedToArea(area.id)}>
                          {area.name} 보내기
                        </button>
                      ))}
                    </div>
                    <div className="item-list">
                      {[...TREAT_CATALOG, ...GIFT_CATALOG].map((item) => {
                        const count = item.kind === "treat"
                          ? getCount(state.inventory.treats, item.id as TreatId)
                          : getCount(state.inventory.gifts, item.id as GiftId);
                        return (
                          <button type="button" key={item.id}
                            onClick={() => item.kind === "treat" ? giveTreat(item.id as TreatId) : giveGift(item.id as GiftId)}
                            disabled={count <= 0}
                          >
                            <span>{item.name}</span>
                            <small>+{item.affection} 친밀 · {count}개</small>
                          </button>
                        );
                      })}
                    </div>
                    {state.inventory.treats["berry-cookie"] === 0 &&
                      state.inventory.treats["milk-drop"] === 0 &&
                      state.inventory.gifts["tiny-ribbon"] === 0 &&
                      state.inventory.gifts["warm-blanket"] === 0 && (
                        <p className="empty-state">일기를 쓰면 간식을 받을 수 있어요 ✏️</p>
                      )}
                  </div>
                )}
              </>
            )}

            {careTab === "decor" && (
              <div className="decor-panel">
                {state.onboardingStep === "decor" && (
                  <div className="onboarding-tip-bubble" style={{ marginBottom: 10 }}>
                    🛋️ 소품을 배치하고 홈 탭에서 위치를 조정해봐!
                    <button type="button" className="onboarding-skip" onClick={() => advanceOnboarding("done")}>
                      건너뛰기
                    </button>
                  </div>
                )}
                <div className="item-list">
                  {DECOR_CATALOG.filter((item) => item.homeTypes.includes(state.homeType)).map((item) => {
                    const count = getCount(state.inventory.decor, item.id);
                    return (
                      <button type="button" key={item.id} onClick={() => placeDecor(item.id)} disabled={count <= 0}>
                        <span>{item.name}</span>
                        <small>보유 {count}</small>
                      </button>
                    );
                  })}
                </div>
                {DECOR_CATALOG.filter((item) => item.homeTypes.includes(state.homeType)).every((item) => getCount(state.inventory.decor, item.id) === 0) && (
                  <p className="empty-state">일기를 쓰면 소품을 받을 수 있어요 ✏️</p>
                )}
                <div className="placed-list">
                  {currentAreaDecor.map((decor) => (
                    <button type="button" key={decor.instanceId} onClick={() => collectDecor(decor.instanceId)}>
                      {getDecorItem(decor.itemId).name} 회수
                    </button>
                  ))}
                </div>
              </div>
            )}

            {careTab === "wearable" && (
              <div className="decor-panel">
                <div className="friend-card">
                  <strong>{petName} 착용 소품</strong>
                  <span>머리: {equippedWearables.head ? getWearableItem(equippedWearables.head).name : "없음"}</span>
                  <span>얼굴: {equippedWearables.face ? getWearableItem(equippedWearables.face).name : "없음"}</span>
                  <span>목: {equippedWearables.neck ? getWearableItem(equippedWearables.neck).name : "없음"}</span>
                  <div className="area-send-row">
                    <button type="button" onClick={() => unequipWearable("head")}>머리 해제</button>
                    <button type="button" onClick={() => unequipWearable("face")}>얼굴 해제</button>
                    <button type="button" onClick={() => unequipWearable("neck")}>목 해제</button>
                  </div>
                </div>
                <div className="item-list">
                  {WEARABLE_CATALOG.map((item) => {
                    const count = getCount(state.inventory.wearables, item.id);
                    const equipped = equippedWearables[item.slot] === item.id;
                    return (
                      <button type="button" key={item.id} onClick={() => equipWearable(item.id)} disabled={count <= 0}>
                        <span>{item.icon} {item.name}{equipped ? " ✓" : ""}</span>
                        <small>{item.description} · 보유 {count}</small>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* RECORD tab */}
        {tab === "record" && (
          <div className="record-tab-panel">
            <div className="sub-tabs sub-tabs-3">
              <button type="button" className={recordTab === "titles" ? "active" : ""} onClick={() => setRecordTab("titles")}>
                칭호{state.titles.length > 0 ? ` ${state.titles.length}` : ""}
              </button>
              <button type="button" className={recordTab === "memory" ? "active" : ""} onClick={() => setRecordTab("memory")}>
                추억
              </button>
              <button type="button" className={recordTab === "collection" ? "active" : ""} onClick={() => setRecordTab("collection")}>
                도감
              </button>
            </div>

            {recordTab === "titles" && (
              <div className="title-grid">
                {TITLE_CATALOG.map((titleItem) => {
                  const earned = state.titles.find((t) => t.id === titleItem.id);
                  return (
                    <div key={titleItem.id} className={earned ? "title-card earned" : "title-card"}>
                      <span className="title-icon">{titleItem.icon}</span>
                      <div className="title-info">
                        <strong>{titleItem.name}</strong>
                        <span>{earned ? titleItem.description : titleItem.hint}</span>
                        {earned && <small>{earned.earnedAt.slice(0, 10)} 달성</small>}
                      </div>
                    </div>
                  );
                })}
                <div className="pet-settings">
                  <p className="pet-settings-heading">설정</p>
                  <div className="pet-name-editor">
                    <input className="name-input" value={playerNameDraft} maxLength={12} onChange={(e) => setPlayerNameDraft(e.target.value)} placeholder="말랑이 이름" />
                    <button type="button" onClick={() => updatePetName(playerNameDraft)}>이름 변경</button>
                  </div>
                </div>
              </div>
            )}

            {recordTab === "memory" && (
              <div className="memory-panel">
                {memoryDays.length === 0 ? (
                  <p className="empty-state">아직 쌓인 추억이 없어요.</p>
                ) : (
                  memoryDays.map((memory) => (
                    <article className="memory-card" key={memory.date}>
                      <div>
                        <strong>{memory.date}</strong>
                        <span>{memory.diary?.emotion ? EMOTION_LABELS[memory.diary.emotion] : "감정 기록 없음"}</span>
                      </div>
                      {memory.diary ? <p>"{memory.diary.text}"</p> : null}
                      {memory.events.map((event) => (
                        <small key={event.id}>{event.title} · {event.message}</small>
                      ))}
                    </article>
                  ))
                )}
              </div>
            )}

            {recordTab === "collection" && (
              <div className="catalog-grid">
                {BREED_PROFILES.map((breed) => {
                  const unlocked = state.unlockedFormIds.includes(breed.id);
                  const current = state.currentFormId === breed.id;
                  const canUnlock = state.points >= 20;
                  const className = "catalog-item" + (unlocked ? " owned" : "") + (current ? " current" : "") + (!unlocked ? " locked" : "");
                  return (
                    <button type="button" key={breed.id} className={className} onClick={() => transformToForm(breed.id)} disabled={!unlocked && !canUnlock}>
                      <MalkongPortrait breedId={breed.id} size="small" muted={!unlocked} equippedWearables={current ? equippedWearables : undefined} />
                      <div className="catalog-item-body">
                        <span>{breed.name.replace(" 말콩이", "")}</span>
                        {current ? <strong>현재 폼</strong> : unlocked ? <strong>변신 가능</strong> : <small>{canUnlock ? "20pt로 해금" : "20pt 필요"}</small>}
                      </div>
                    </button>
                  );
                })}
                <p className="collection-hint">잠긴 폼은 20pt로 해금하고, 해금된 폼은 바로 변신할 수 있어요.</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Bottom tab bar ── */}
      <nav className="bottom-tabs">
        <button type="button" className={tab === "home" ? "active" : ""} onClick={() => setTab("home")}>
          <span className="tab-icon">🏠</span>
          <span className="tab-label">홈</span>
        </button>
        <button type="button" className={tab === "diary" ? "active" : ""} onClick={() => setTab("diary")}>
          <span className="tab-icon">✏️</span>
          <span className="tab-label">일기</span>
          {!todayEntry && state.activityLogs.length > 0 && <span className="tab-dot diary-dot" />}
        </button>
        <button type="button" className={tab === "care" ? "active" : ""} onClick={() => setTab("care")}>
          <span className="tab-icon">🐾</span>
          <span className="tab-label">돌보기</span>
        </button>
        <button type="button" className={tab === "record" ? "active" : ""} onClick={() => setTab("record")}>
          <span className="tab-icon">📖</span>
          <span className="tab-label">기록</span>
        </button>
      </nav>
      {/* ── Admin overlay ── */}
      {adminVisible && selectedMalkong && (
        <div className="admin-overlay" onClick={(e) => e.target === e.currentTarget && setAdminVisible(false)}>
          <div className="admin-panel">
            <div className="admin-heading">
              <strong>개발자 창</strong>
              <button type="button" onClick={() => setAdminVisible(false)}>닫기</button>
            </div>
            <div className="admin-grid">
              <button type="button" onClick={() => updateSelectedMalkong({ affection: clampAffection(selectedMalkong.affection + 10) })}>친밀도 +10</button>
              <button type="button" onClick={() => updateSelectedMalkong({ affection: clampAffection(selectedMalkong.affection - 10) })}>친밀도 -10</button>
              <button type="button" onClick={() => transformToForm()}>폼 해금/변신</button>
              <button type="button" onClick={() => setState((current) => ({
                ...current, points: current.points + 50,
                inventory: {
                  treats: changeCount(changeCount(current.inventory.treats, "berry-cookie", 5) as InventoryBucket<TreatId>, "milk-drop", 3),
                  gifts: changeCount(changeCount(current.inventory.gifts, "tiny-ribbon", 3) as InventoryBucket<GiftId>, "warm-blanket", 2),
                  decor: DECOR_CATALOG.reduce((b, item) => changeCount(b, item.id, 1), current.inventory.decor),
                  wearables: WEARABLE_CATALOG.reduce((b, item) => changeCount(b, item.id, 1), current.inventory.wearables)
                }
              }))}>아이템+포인트 지급</button>
              <button type="button" onClick={() => setState((current) => ({
                ...current, unlockedAreas: Array.from(new Set([...current.unlockedAreas, "kitchen", "bedroom"]))
              }))}>부엌/침실 해금</button>
              <button type="button" onClick={() => { setState((current) => { const event = pickEvent(current, date); if (!event) return current; const now = new Date().toISOString(); return { ...current, ownedMalkong: current.ownedMalkong.map((m) => event.malkongs.some((p) => p.id === m.id) ? { ...m, currentMotion: event.motion, currentExpression: event.expression } : m), eventLog: [{ id: createId("event"), date, kind: event.kind, title: event.title, message: event.message, areaId: current.currentArea, malkongIds: event.malkongs.map((m) => m.id), createdAt: now }, ...current.eventLog].slice(0, 40), lastEventAt: now }; }); }}>이벤트 실행</button>
              <button type="button" onClick={() => { setState((current) => { const prevTitleIds = new Set(current.titles.map((t) => t.id)); return evaluateProgress({ ...current, diaryStreak: current.diaryStreak + 1 }, prevTitleIds); }); }}>연속일기 +1일</button>
              <button type="button" onClick={() => { setState((current) => { const prevTitleIds = new Set(current.titles.map((t) => t.id)); return evaluateProgress({ ...current, seenEmotions: ["joy", "tired", "sad", "anxious", "calm", "hopeful"] as EmotionTag[] }, prevTitleIds); }); }}>감정 탐험 완료</button>
              <button type="button" onClick={clearLocalData} style={{ color: "#b04040" }}>전체 초기화</button>
            </div>
            <div className="admin-section">
              <span>모션 테스트</span>
              <div className="admin-chip-grid">
                {(Object.keys(MOTION_LABELS) as MalkongMotion[]).map((motion) => (
                  <button type="button" key={motion} onClick={() => updateSelectedMalkong({ currentMotion: motion })}>{MOTION_LABELS[motion]}</button>
                ))}
              </div>
            </div>
            <div className="admin-section">
              <span>표정 테스트</span>
              <div className="admin-chip-grid">
                {(Object.keys(EXPRESSION_LABELS) as MalkongExpression[]).map((expression) => (
                  <button type="button" key={expression} onClick={() => updateSelectedMalkong({ currentExpression: expression })}>{EXPRESSION_LABELS[expression]}</button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

// ── Bottom helpers ────────────────────────────────────────────────────────────

function pickPreferredArea(malkong: Malkong, unlockedAreas: HouseAreaId[]) {
  const preferences: Record<MalkongPersonality, HouseAreaId[]> = {
    cheerful: ["yard", "living-room"],
    shy: ["bedroom", "living-room"],
    sleepy: ["bedroom", "living-room"],
    curious: ["yard", "kitchen", "living-room"],
    foodie: ["kitchen", "living-room"]
  };
  const candidates = preferences[malkong.personality].filter((a) => unlockedAreas.includes(a));
  const fallback = unlockedAreas.filter((a) => a !== malkong.areaId);
  const pool = candidates.length > 0 ? candidates : fallback;
  return pool[Math.floor(Math.random() * pool.length)] ?? malkong.areaId;
}

function pickEvent(state: GameState, date: string) {
  const malkongs = state.ownedMalkong.slice(0, 1).filter((m) => m.areaId === state.currentArea);
  if (malkongs.length === 0) return undefined;

  const decorIds = state.placedDecor
    .filter((d) => d.areaId === state.currentArea)
    .map((d) => d.itemId);
  const emotion = state.dailyEmotion?.date === date ? state.dailyEmotion.tag : undefined;

  const candidates = EVENT_CATALOG.filter((event) => {
    if (event.areaIds && !event.areaIds.includes(state.currentArea)) return false;
    if (event.emotions && (!emotion || !event.emotions.includes(emotion))) return false;
    if (event.decorIds && !event.decorIds.some((id) => decorIds.includes(id))) return false;
    if (event.requiresPair && malkongs.length < 2) return false;
    if (event.personalities && !malkongs.some((m) => event.personalities?.includes(m.personality))) return false;
    return true;
  });

  const event = candidates[Math.floor(Math.random() * candidates.length)];
  if (!event) return undefined;

  const matching = event.personalities
    ? malkongs.filter((m) => event.personalities?.includes(m.personality))
    : malkongs;
  const picked = matching[0] ?? malkongs[0];
  const pair = event.requiresPair
    ? [picked, malkongs.find((m) => m.id !== picked.id) ?? picked]
    : [picked];

  return {
    kind: event.kind as MalkongEventKind,
    title: event.title,
    message: event.message,
    motion: event.motion,
    expression: event.expression,
    malkongs: pair
  };
}
