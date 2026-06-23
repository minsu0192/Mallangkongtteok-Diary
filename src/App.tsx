import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BREED_PROFILES,
  DECOR_CATALOG,
  EMOTION_CATALOG,
  EMOTION_LABELS,
  ENCOUNTER_CATALOG,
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
  pickBreedProfile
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
  TreatId
} from "./types";

type TabId = "home" | "diary" | "care" | "record";
type CareSubTab = "treat" | "decor";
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
  if (state.ownedMalkong.length >= 3 && state.placedDecor.length >= 3) {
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
  check("full-keeper", state.ownedMalkong.length >= 3);

  return [...state.titles, ...next];
}

function checkNewEncounters(state: GameState, prevTitleIds: Set<TitleId>): GameState["pendingEncounters"] {
  const claimed = new Set(state.claimedEncounterIds);
  const pendingIds = new Set(state.pendingEncounters.map((e) => e.encounterId));
  const newEncounters: GameState["pendingEncounters"] = [];
  const now = new Date().toISOString();

  for (const encounter of ENCOUNTER_CATALOG) {
    if (claimed.has(encounter.id) || pendingIds.has(encounter.id)) continue;

    let triggered = false;

    if (encounter.triggerTitleId) {
      const titleNowExists = state.titles.some((t) => t.id === encounter.triggerTitleId);
      const titleWasNew = !prevTitleIds.has(encounter.triggerTitleId);
      if (titleNowExists && titleWasNew) triggered = true;
    }

    if (!triggered && encounter.triggerPoints !== undefined && state.points >= encounter.triggerPoints) {
      triggered = true;
    }

    if (triggered) {
      newEncounters.push({
        id: createId("encounter"),
        encounterId: encounter.id,
        breedId: encounter.breedId,
        inviteCost: encounter.inviteCost,
        arrivedAt: now,
        message: encounter.arrivedMessage
      });
    }
  }

  return [...state.pendingEncounters, ...newEncounters];
}

function evaluateProgress(state: GameState, prevTitleIds: Set<TitleId>): GameState {
  const withAchievements = evaluateAchievements(state);
  const nextTitles = evaluateTitles(withAchievements);
  const withTitles = { ...withAchievements, titles: nextTitles };
  const nextEncounters = checkNewEncounters(withTitles, prevTitleIds);
  return { ...withTitles, pendingEncounters: nextEncounters };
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
  const [playerNameDraft, setPlayerNameDraft] = useState(state.playerName);
  const [tab, setTab] = useState<TabId>("home");
  const [careTab, setCareTab] = useState<CareSubTab>("treat");
  const [recordTab, setRecordTab] = useState<RecordSubTab>("titles");
  const [homeMode, setHomeMode] = useState<"care" | "decorate">("care");
  const [selectedMalkongId, setSelectedMalkongId] = useState(state.ownedMalkong[0]?.id ?? "");
  const [headerTapCount, setHeaderTapCount] = useState(0);
  const [adminVisible, setAdminVisible] = useState(false);
  const [newTitleId, setNewTitleId] = useState<TitleId | null>(null);
  const [justInvited, setJustInvited] = useState<{ name: string; story: string; breedId: MalkongBreedId } | null>(null);
  const [treatEffect, setTreatEffect] = useState<{ id: string; icon: string; malkongX: number; malkongY: number } | null>(null);
  const date = todayKey();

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
        const movable = current.ownedMalkong.filter(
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
    () =>
      [...state.ownedMalkong]
        .filter((m) => m.areaId === state.currentArea)
        .sort((a, b) => b.affection - a.affection)
        .slice(0, 6),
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

  const nextEncounterHint = useMemo(() => {
    const claimed = new Set(state.claimedEncounterIds);
    const pendingIds = new Set(state.pendingEncounters.map((e) => e.encounterId));
    const earnedTitleIds = new Set(state.titles.map((t) => t.id));
    const maxAffection = state.ownedMalkong.length > 0 ? Math.max(...state.ownedMalkong.map((m) => m.affection)) : 0;

    const candidates = ENCOUNTER_CATALOG
      .filter((enc) => !claimed.has(enc.id) && !pendingIds.has(enc.id))
      .map((enc) => {
        if (enc.triggerPoints !== undefined) {
          const needed = Math.max(0, enc.triggerPoints - state.points);
          return { enc, kind: "points" as const, needed, progress: state.points, target: enc.triggerPoints };
        }
        const tid = enc.triggerTitleId!;
        const titleItem = TITLE_CATALOG.find((t) => t.id === tid);
        const earned = earnedTitleIds.has(tid);
        let prog = 0, tgt = 1;
        if (tid === "three-day-streak")  { prog = state.diaryStreak; tgt = 3; }
        else if (tid === "seven-day-streak") { prog = state.diaryStreak; tgt = 7; }
        else if (tid === "treat-master") { prog = state.careActionCount; tgt = 10; }
        else if (tid === "emotion-explorer") { prog = state.seenEmotions.length; tgt = 6; }
        else if (tid === "interior-expert")  { prog = state.placedDecor.length; tgt = 3; }
        else if (tid === "close-bond")   { prog = maxAffection; tgt = 50; }
        else if (tid === "full-keeper")  { prog = state.ownedMalkong.length; tgt = 3; }
        const needed = earned ? 0 : Math.max(0, tgt - prog);
        return { enc, kind: "title" as const, needed, progress: prog, target: tgt, titleItem };
      });

    candidates.sort((a, b) => a.needed - b.needed);
    return candidates[0] ?? null;
  }, [state.claimedEncounterIds, state.pendingEncounters, state.titles, state.points,
      state.diaryStreak, state.careActionCount, state.seenEmotions, state.placedDecor, state.ownedMalkong]);

  const streakEncounterHint = useMemo(() => {
    const claimed = new Set(state.claimedEncounterIds);
    const pendingIds = new Set(state.pendingEncounters.map((e) => e.encounterId));
    const withGap = ENCOUNTER_CATALOG
      .filter((enc) => (enc.triggerTitleId === "three-day-streak" || enc.triggerTitleId === "seven-day-streak")
        && !claimed.has(enc.id) && !pendingIds.has(enc.id))
      .map((enc) => {
        const target = enc.triggerTitleId === "three-day-streak" ? 3 : 7;
        return { enc, target, gap: Math.max(0, target - state.diaryStreak) };
      })
      .filter((item) => item.gap > 0);
    withGap.sort((a, b) => a.gap - b.gap);
    return withGap[0] ?? null;
  }, [state.claimedEncounterIds, state.pendingEncounters, state.diaryStreak]);

  // ── Handlers ──────────────────────────────────────────────────────────────

  const generateDailyDiary = () => {
    if (todayEntry) return;

    setState((current) => {
      if (current.diaryEntries.some((entry) => entry.date === date)) return current;

      const dayNumber = current.diaryEntries.length + 1;
      const todayEvents = current.eventLog.filter((event) => event.date === date).slice(0, 3);
      const todayLogs = current.activityLogs.filter((log) => log.date === date).slice(0, 4);
      const activeNames = current.ownedMalkong
        .filter((malkong) => malkong.areaId === current.currentArea)
        .slice(0, 3)
        .map((malkong) => malkong.name.replace(" 말콩이", ""));
      const home = getHomeItem(current.homeType);
      const area = HOUSE_AREA_CATALOG.find((item) => item.id === current.currentArea)?.name ?? "집";
      const eventSentence = todayEvents.length > 0
        ? todayEvents.map((event) => event.title).join(", ")
        : todayLogs.length > 0
          ? todayLogs.map((log) => log.message).join(", ")
          : activeNames.length > 0
            ? activeNames.join(", ") + "와 " + area + "에서 조용히 시간을 보냈다"
            : area + "을 정리하며 말콩이들이 돌아올 자리를 준비했다";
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
      const logged = touched ? addActivityLog(updated, touched.name.replace(" 말콩이", "") + "와 인사했다") : updated;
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
      const logged = addActivityLog(updated, selectedMalkong.name.replace(" 말콩이", "") + "에게 " + item.name + "을 건넸다");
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
      const logged = addActivityLog(updated, selectedMalkong.name.replace(" 말콩이", "") + "에게 " + item.name + "을 선물했다");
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

  const inviteEncounter = (pendingId: string) => {
    const encounter = state.pendingEncounters.find((e) => e.id === pendingId);
    if (!encounter || state.points < encounter.inviteCost) return;
    const breed = getBreedProfile(encounter.breedId);
    const newMalkongId = createId("malkong");

    setState((current) => {
      const enc = current.pendingEncounters.find((e) => e.id === pendingId);
      if (!enc || current.points < enc.inviteCost) return current;
      const newMalkong: Malkong = {
        id: newMalkongId,
        species: breed.species,
        breedId: breed.id,
        name: breed.name,
        bornFromDate: date,
        areaId: current.currentArea,
        x: 38 + ((current.ownedMalkong.length * 17) % 34),
        y: 50 + ((current.ownedMalkong.length * 11) % 24),
        affection: 5,
        personality: breed.defaultPersonality,
        favoriteDecor: breed.favoriteDecor,
        currentMotion: "hop",
        currentExpression: "happy"
      };
      const prevTitleIds = new Set(current.titles.map((t) => t.id));
      const updated: GameState = {
        ...current,
        points: current.points - enc.inviteCost,
        ownedMalkong: [...current.ownedMalkong, newMalkong],
        pendingEncounters: current.pendingEncounters.filter((e) => e.id !== pendingId),
        claimedEncounterIds: [...current.claimedEncounterIds, enc.encounterId]
      };
      const next = evaluateProgress(updated, prevTitleIds);
      const newTitle = next.titles.find((t) => !prevTitleIds.has(t.id));
      if (newTitle) setNewTitleId(newTitle.id);
      return next;
    });

    setSelectedMalkongId(newMalkongId);
    platformBridge.haptic?.("soft");
    setJustInvited({ name: breed.name, story: breed.story, breedId: breed.id });
    window.setTimeout(() => setJustInvited(null), 4000);
  };

  const dismissEncounter = (pendingId: string) => {
    setState((current) => {
      const encounter = current.pendingEncounters.find((e) => e.id === pendingId);
      if (!encounter) return current;
      return {
        ...current,
        pendingEncounters: current.pendingEncounters.filter((e) => e.id !== pendingId),
        claimedEncounterIds: [...current.claimedEncounterIds, encounter.encounterId]
      };
    });
  };

  const advanceOnboarding = (step: GameState["onboardingStep"]) => {
    setState((current) => ({ ...current, onboardingStep: step }));
  };

  const clearLocalData = () => {
    const next = cloneDefaultState();
    setState(next);
    setPlayerNameDraft(next.playerName);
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

  const summonStarterFriend = () => {
    const item = pickBreedProfile(`admin:${state.ownedMalkong.length}`);
    const newMalkong: Malkong = {
      id: createId("admin-malkong"),
      species: item.species,
      breedId: item.id,
      name: item.name,
      bornFromDate: "admin",
      areaId: state.currentArea,
      x: 42 + ((state.ownedMalkong.length * 13) % 24),
      y: 52 + ((state.ownedMalkong.length * 9) % 26),
      affection: 18,
      personality: item.defaultPersonality,
      favoriteDecor: item.favoriteDecor,
      currentMotion: "idle",
      currentExpression: "neutral"
    };
    setState((current) => ({ ...current, ownedMalkong: [...current.ownedMalkong, newMalkong] }));
    setSelectedMalkongId(newMalkong.id);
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
            <h2 className="onboarding-title">안녕, 나는 흰토끼 말콩이야!</h2>
            <p className="onboarding-desc">
              너의 하루 한 줄이 나한테 큰 선물이야.<br />
              일기를 쓰면 <strong>콩떡 포인트</strong>와 <strong>간식</strong>을 받을 수 있어.
            </p>
            <p className="onboarding-sub">
              포인트로 새 친구들을 초대하고, 칭호를 모아봐!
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
            <h2 className="onboarding-title">뭐라고 불러줄까?</h2>
            <p className="onboarding-desc">말콩이들이 가끔 이름을 불러주며 다가올 거야.</p>
            <input
              className="name-input"
              value={playerNameDraft}
              placeholder="닉네임"
              maxLength={12}
              onChange={(e) => setPlayerNameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && playerNameDraft.trim()) {
                  setState((current) => ({ ...current, playerName: playerNameDraft.trim(), onboardingStep: "diary" }));
                }
              }}
            />
            <button
              type="button"
              className="onboarding-btn"
              disabled={!playerNameDraft.trim()}
              onClick={() => setState((current) => ({ ...current, playerName: playerNameDraft.trim(), onboardingStep: "diary" }))}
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
        <h1 onClick={revealAdmin}>말랑콩떡 다이어리</h1>
        <div className="header-right">
          <div className="points-badge">🪙 {state.points}</div>
          <button type="button" className="header-count" onClick={revealAdmin} aria-label="말콩이 수">
            {state.ownedMalkong.length}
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
                  const count = state.ownedMalkong.filter((m) => m.areaId === area.id).length;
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
                playerName={state.playerName}
                currentArea={state.currentArea}
                unlockedAreas={state.unlockedAreas}
                emotion={todayEmotion?.id}
                malkongs={currentAreaMalkongs}
                placedDecor={currentAreaDecor}
                mode={homeMode}
                treatEffect={treatEffect}
                onPlacementChange={onPlacementChange}
                onDecorPlacementChange={onDecorPlacementChange}
                onMalkongInteract={onMalkongInteract}
              />
            </div>
            {state.pendingEncounters.length > 0 && (
              <section className="encounter-banner">
                <p className="encounter-heading">🐾 누군가 찾아왔어요!</p>
                {state.pendingEncounters.map((encounter) => {
                  const breed = getBreedProfile(encounter.breedId);
                  const canAfford = state.points >= encounter.inviteCost;
                  return (
                    <div className="encounter-card" key={encounter.id}>
                      <MalkongPortrait breedId={breed.id} size="small" />
                      <div className="encounter-info">
                        <strong>{breed.name}</strong>
                        <span>{encounter.message}</span>
                        <span className={`encounter-cost ${canAfford ? "can-afford" : "cant-afford"}`}>
                          초대 {encounter.inviteCost}pt · 보유 {state.points}pt
                        </span>
                      </div>
                      <div className="encounter-actions">
                        <button type="button" className="encounter-invite" onClick={() => inviteEncounter(encounter.id)} disabled={!canAfford}>
                          초대
                        </button>
                        <button type="button" className="encounter-dismiss" onClick={() => dismissEncounter(encounter.id)}>
                          나중에
                        </button>
                      </div>
                    </div>
                  );
                })}
              </section>
            )}
            {state.pendingEncounters.length === 0 && nextEncounterHint && (
              <section className="next-friend-hint">
                <p className="hint-label">🐾 다음 친구 힌트</p>
                <div className="hint-content">
                  <MalkongPortrait breedId={nextEncounterHint.enc.breedId} size="small" muted />
                  <div className="hint-info">
                    <strong>{getBreedProfile(nextEncounterHint.enc.breedId).name}</strong>
                    {nextEncounterHint.kind === "points" ? (
                      <>
                        <span>{nextEncounterHint.progress}/{nextEncounterHint.target}pt · {nextEncounterHint.needed}pt 더 모으면 만날 수 있어!</span>
                        <div className="hint-progress-bar">
                          <span style={{ width: `${Math.min(100, (nextEncounterHint.progress / nextEncounterHint.target) * 100)}%` }} />
                        </div>
                      </>
                    ) : (
                      <span>
                        {nextEncounterHint.titleItem?.icon} {nextEncounterHint.titleItem?.hint}
                        {nextEncounterHint.target > 1 ? ` (${nextEncounterHint.progress}/${nextEncounterHint.target})` : ""}
                      </span>
                    )}
                  </div>
                </div>
              </section>
            )}
          </div>
        )}

        {/* DIARY tab */}
        {tab === "diary" && (
          <div className="diary-panel">
            {state.onboardingStep === "diary" && (
              <div className="onboarding-tip-bubble">
                📔 오늘 말콩이 로그를 모아 일기로 정리해봐
              </div>
            )}
            <div className="date-row">
              <span>{date}</span>
              <span>{todayEntry ? state.diaryEntries.length + "일차 기록 완료" : "오늘 로그 정리 대기"}</span>
            </div>
            <div className="diary-generate-card">
              <strong>{todayEntry ? "오늘의 일기" : "오늘 로그로 일기 쓰기"}</strong>
              <p>{todayEntry ? todayEntry.text : "말콩이들의 이동, 이벤트, 돌봄 기록을 바탕으로 하루 일기를 자동으로 정리해요."}</p>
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
            {streakEncounterHint && (
              <p className="streak-encounter-hint">
                🌱 {streakEncounterHint.gap}일 더 쓰면{" "}
                <strong>{getBreedProfile(streakEncounterHint.enc.breedId).name}</strong>를 만날 수 있어!
                ({state.diaryStreak}/{streakEncounterHint.target}일)
              </p>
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
            <div className="sub-tabs">
              <button type="button" className={careTab === "treat" ? "active" : ""} onClick={() => setCareTab("treat")}>
                돌보기
              </button>
              <button type="button" className={careTab === "decor" ? "active" : ""} onClick={() => setCareTab("decor")}>
                {state.onboardingStep === "decor" ? "🛋️ 꾸미기" : "꾸미기"}
              </button>
            </div>

            {careTab === "treat" && (
              <>
                {state.onboardingStep === "care" && (
                  <div className="onboarding-tip-bubble" style={{ marginTop: 10 }}>
                    🍪 말콩이를 선택하고 간식이나 선물을 줘봐!
                  </div>
                )}
                {selectedMalkong && (
                  <div className="care-panel">
                    <div className="malkong-picker">
                      {state.ownedMalkong.map((m) => (
                        <button type="button" key={m.id} className={m.id === selectedMalkong.id ? "selected" : ""} onClick={() => setSelectedMalkongId(m.id)}>
                          {m.name.replace(" 말콩이", "")}
                        </button>
                      ))}
                    </div>
                    <div className="friend-card">
                      <strong>{selectedMalkong.name}</strong>
                      <span>친밀도 {selectedMalkong.affection}/100</span>
                      <span>
                        {PERSONALITY_LABELS[selectedMalkong.personality]} ·{" "}
                        {MOTION_LABELS[selectedMalkong.currentMotion ?? "idle"]} ·{" "}
                        {EXPRESSION_LABELS[selectedMalkong.currentExpression ?? "neutral"]}
                      </span>
                      <span>좋아하는 소품 {getDecorItem(selectedMalkong.favoriteDecor ?? "round-rug").name}</span>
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
                <div className="encounter-unlock-list">
                  <p className="encounter-unlock-heading">칭호·포인트로 만나는 친구들</p>
                  {ENCOUNTER_CATALOG.map((enc) => {
                    const breed = getBreedProfile(enc.breedId);
                    const claimed = state.claimedEncounterIds.includes(enc.id);
                    const pending = state.pendingEncounters.some((p) => p.encounterId === enc.id);
                    const triggerTitle = enc.triggerTitleId ? TITLE_CATALOG.find((t) => t.id === enc.triggerTitleId) : undefined;
                    const titleEarned = enc.triggerTitleId ? state.titles.some((t) => t.id === enc.triggerTitleId) : false;
                    const maxAff = state.ownedMalkong.length > 0 ? Math.max(...state.ownedMalkong.map((m) => m.affection)) : 0;
                    let progressLabel = "";
                    if (!claimed && !pending) {
                      if (enc.triggerPoints !== undefined) {
                        progressLabel = `현재 ${state.points}pt / ${enc.triggerPoints}pt`;
                      } else if (enc.triggerTitleId && !titleEarned) {
                        const tid = enc.triggerTitleId;
                        if (tid === "three-day-streak") progressLabel = `${state.diaryStreak}일 / 3일 연속`;
                        else if (tid === "seven-day-streak") progressLabel = `${state.diaryStreak}일 / 7일 연속`;
                        else if (tid === "treat-master") progressLabel = `${state.careActionCount}회 / 10회 케어`;
                        else if (tid === "emotion-explorer") progressLabel = `${state.seenEmotions.length}가지 / 6가지 감정`;
                        else if (tid === "interior-expert") progressLabel = `소품 ${state.placedDecor.length}개 / 3개`;
                        else if (tid === "close-bond") progressLabel = `친밀도 ${maxAff} / 50`;
                        else if (tid === "full-keeper") progressLabel = `말콩이 ${state.ownedMalkong.length}마리 / 3마리`;
                      }
                    }
                    return (
                      <div key={enc.id} className={`encounter-unlock-item ${claimed ? "claimed" : pending ? "pending" : ""}`}>
                        <MalkongPortrait breedId={breed.id} size="small" muted={!claimed} />
                        <div className="encounter-unlock-body">
                          <span className="encounter-unlock-name">{breed.name.replace(" 말콩이", "")}</span>
                          <span className="encounter-unlock-condition">
                            {claimed ? "✅ 입주" : pending ? "🐾 방문중" : triggerTitle ? `${triggerTitle.icon} ${triggerTitle.name}` : `🪙 ${enc.triggerPoints}pt`}
                          </span>
                          {progressLabel && (
                            <span className="encounter-unlock-progress">{progressLabel}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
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
                  const owned = state.ownedMalkong.some((m) => m.breedId === breed.id);
                  const enc = ENCOUNTER_CATALOG.find((e) => e.breedId === breed.id);
                  const pending = enc ? state.pendingEncounters.some((p) => p.encounterId === enc.id) : false;
                  let progressText = "";
                  let progressPct = 0;
                  if (!owned && enc) {
                    if (enc.triggerPoints !== undefined) {
                      progressPct = Math.min(100, (state.points / enc.triggerPoints) * 100);
                      progressText = `${state.points}/${enc.triggerPoints}pt`;
                    } else if (enc.triggerTitleId) {
                      const titleItem = TITLE_CATALOG.find((t) => t.id === enc.triggerTitleId);
                      const earned = state.titles.some((t) => t.id === enc.triggerTitleId);
                      progressText = earned ? "칭호 달성 완료!" : `${titleItem?.icon} ${titleItem?.name}`;
                      progressPct = earned ? 100 : 0;
                    }
                  }
                  return (
                    <div key={breed.id} className={`catalog-item${owned ? " owned" : ""}`}>
                      <MalkongPortrait breedId={breed.id} size="small" muted={!owned} />
                      <div className="catalog-item-body">
                        <span>{breed.name.replace(" 말콩이", "")}</span>
                        {owned ? (
                          <strong>입주 ✓</strong>
                        ) : pending ? (
                          <strong className="catalog-status-pending">방문중</strong>
                        ) : progressText ? (
                          <div className="catalog-unlock-info">
                            <small>{progressText}</small>
                            {enc?.triggerPoints !== undefined && (
                              <div className="catalog-progress-bar">
                                <span style={{ width: `${progressPct}%` }} />
                              </div>
                            )}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
                <p className="collection-hint">새 말콩이는 칭호 달성이나 포인트를 모으면 찾아와요 🐾</p>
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
          {state.pendingEncounters.length > 0 && <span className="tab-dot" />}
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

      {/* ── Invite celebration overlay ── */}
      {justInvited && (
        <div className="invite-celebration" onClick={() => setJustInvited(null)}>
          <div className="invite-card">
            {[0,1,2,3,4,5].map((i) => (
              <span key={i} className={`invite-sparkle invite-sparkle-${i}`}>✦</span>
            ))}
            <MalkongPortrait breedId={justInvited.breedId} expression="delighted" size="large" />
            <p className="invite-name">{justInvited.name}</p>
            <p className="invite-msg">이사왔어요! 🎉</p>
            <p className="invite-story">{justInvited.story}</p>
            <p className="invite-tap">탭하면 닫혀요</p>
          </div>
        </div>
      )}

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
              <button type="button" onClick={summonStarterFriend}>말콩이 소환</button>
              <button type="button" onClick={() => setState((current) => ({
                ...current, points: current.points + 50,
                inventory: {
                  treats: changeCount(changeCount(current.inventory.treats, "berry-cookie", 5) as InventoryBucket<TreatId>, "milk-drop", 3),
                  gifts: changeCount(changeCount(current.inventory.gifts, "tiny-ribbon", 3) as InventoryBucket<GiftId>, "warm-blanket", 2),
                  decor: DECOR_CATALOG.reduce((b, item) => changeCount(b, item.id, 1), current.inventory.decor)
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
  const malkongs = state.ownedMalkong.filter((m) => m.areaId === state.currentArea);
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
