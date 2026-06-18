import { useCallback, useEffect, useMemo, useState } from "react";
import {
  DECOR_CATALOG,
  EMOTION_CATALOG,
  EMOTION_LABELS,
  EVENT_CATALOG,
  EXPRESSION_LABELS,
  GIFT_CATALOG,
  HOUSE_AREA_CATALOG,
  MOTION_LABELS,
  PERSONALITY_LABELS,
  TREAT_CATALOG,
  getBreedProfile,
  getDecorItem,
  pickBreedProfile
} from "./gameCatalog";
import { GameCanvas } from "./game/GameCanvas";
import { MALKONG_CATALOG } from "./malkongCatalog";
import { platformBridge } from "./platformBridge";
import { defaultGameState, loadGameState, saveGameState } from "./storage";
import type {
  Achievement,
  AchievementId,
  DecorItemId,
  DiaryEntry,
  EmotionTag,
  GameState,
  GiftId,
  HouseAreaId,
  InventoryBucket,
  Malkong,
  MalkongExpression,
  MalkongMotion,
  MalkongPersonality,
  MalkongEventKind,
  PlacedDecor,
  TreatId
} from "./types";

type PanelMode = "care" | "decorate" | "collection" | "memory";

function todayKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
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
  return {
    ...bucket,
    [id]: Math.max(0, (bucket[id] ?? 0) + delta)
  };
}

function addAchievement(items: Achievement[], id: AchievementId, now: string) {
  if (items.some((item) => item.id === id)) {
    return items;
  }
  return [...items, { id, achievedAt: now }];
}

function evaluateAchievements(state: GameState): GameState {
  const now = new Date().toISOString();
  let achievements = state.achievements;
  let unlockedAreas = state.unlockedAreas;

  if (state.ownedMalkong.some((malkong) => (malkong.lastGiftedAt ?? "").length > 0)) {
    achievements = addAchievement(achievements, "first-gift", now);
  }
  if (state.placedDecor.length > 0) {
    achievements = addAchievement(achievements, "first-decor", now);
  }
  if (state.ownedMalkong.some((malkong) => malkong.affection >= 30)) {
    achievements = addAchievement(achievements, "close-friend", now);
  }
  if (state.ownedMalkong.length >= 3 && state.placedDecor.length >= 3) {
    achievements = addAchievement(achievements, "full-house", now);
  }

  if (state.careActionCount >= 5 && !unlockedAreas.includes("kitchen")) {
    unlockedAreas = [...unlockedAreas, "kitchen"];
  }
  if (state.ownedMalkong.some((malkong) => malkong.affection >= 30) && !unlockedAreas.includes("bedroom")) {
    unlockedAreas = [...unlockedAreas, "bedroom"];
  }

  return achievements === state.achievements && unlockedAreas === state.unlockedAreas
    ? state
    : { ...state, achievements, unlockedAreas };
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
  const [state, setState] = useState<GameState>(() => evaluateAchievements(loadGameState()));
  const [diaryText, setDiaryText] = useState("");
  const [mode, setMode] = useState<PanelMode>("care");
  const [selectedMalkongId, setSelectedMalkongId] = useState(state.ownedMalkong[0]?.id ?? "");
  const [headerTapCount, setHeaderTapCount] = useState(0);
  const [adminVisible, setAdminVisible] = useState(false);
  const date = todayKey();

  useEffect(() => {
    saveGameState(state);
  }, [state]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setState((current) => {
        if (current.unlockedAreas.length < 2 || Math.random() > 0.28) {
          return current;
        }

        const movable = current.ownedMalkong.filter((malkong) => !["pickedUp", "wiggle", "happyHold"].includes(malkong.currentMotion ?? "idle"));
        if (movable.length === 0) {
          return current;
        }

        const picked = movable[Math.floor(Math.random() * movable.length)];
        const nextArea = pickPreferredArea(picked, current.unlockedAreas);
        if (nextArea === picked.areaId) {
          return current;
        }

        return {
          ...current,
          ownedMalkong: current.ownedMalkong.map((malkong) =>
            malkong.id === picked.id
              ? { ...malkong, areaId: nextArea, x: 46 + Math.floor(Math.random() * 16), y: 54 + Math.floor(Math.random() * 18) }
              : malkong
          )
        };
      });
    }, 45_000);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setState((current) => {
        if (Math.random() > 0.38) {
          return current;
        }

        const event = pickEvent(current, date);
        if (!event) {
          return current;
        }

        const now = new Date().toISOString();
        const eventEntry = {
          id: createId("event"),
          date,
          kind: event.kind,
          title: event.title,
          message: event.message,
          areaId: current.currentArea,
          malkongIds: event.malkongs.map((malkong) => malkong.id),
          createdAt: now
        };

        return {
          ...current,
          ownedMalkong: current.ownedMalkong.map((malkong) =>
            event.malkongs.some((picked) => picked.id === malkong.id)
              ? { ...malkong, currentMotion: event.motion, currentExpression: event.expression }
              : malkong
          ),
          eventLog: [eventEntry, ...current.eventLog].slice(0, 40),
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
    () => state.diaryEntries.find((entry) => entry.date === date),
    [date, state.diaryEntries]
  );

  const visibleMalkongs = useMemo(() => {
    return [...state.ownedMalkong]
      .filter((malkong) => malkong.areaId === state.currentArea)
      .sort((a, b) => b.affection - a.affection)
      .slice(0, 6);
  }, [state.currentArea, state.ownedMalkong]);

  const selectedMalkong = useMemo(() => {
    return state.ownedMalkong.find((malkong) => malkong.id === selectedMalkongId) ?? state.ownedMalkong[0];
  }, [selectedMalkongId, state.ownedMalkong]);
  const selectedBreed = selectedMalkong ? getBreedProfile(selectedMalkong.breedId) : undefined;

  const latestAchievement = state.achievements.at(-1);
  const todayEmotion = state.dailyEmotion?.date === date ? getEmotionItem(state.dailyEmotion.tag) : undefined;
  const latestHealingLog = state.healingLogs[0];
  const latestEvent = state.eventLog[0];
  const currentArea = HOUSE_AREA_CATALOG.find((area) => area.id === state.currentArea) ?? HOUSE_AREA_CATALOG[0];
  const currentAreaMalkongs = visibleMalkongs;
  const currentAreaDecor = useMemo(
    () => state.placedDecor.filter((decor) => decor.areaId === state.currentArea),
    [state.currentArea, state.placedDecor]
  );
  const memoryDays = useMemo(() => {
    const dates = Array.from(
      new Set([
        ...state.diaryEntries.map((entry) => entry.date),
        ...state.eventLog.map((event) => event.date),
        ...state.healingLogs.map((log) => log.date)
      ])
    ).sort((a, b) => b.localeCompare(a));

    return dates.slice(0, 12).map((memoryDate) => ({
      date: memoryDate,
      diary: state.diaryEntries.find((entry) => entry.date === memoryDate),
      events: state.eventLog.filter((event) => event.date === memoryDate).slice(0, 3),
      logs: state.healingLogs.filter((log) => log.date === memoryDate).slice(0, 2)
    }));
  }, [state.diaryEntries, state.eventLog, state.healingLogs]);
  const selectedRecentEvents = selectedMalkong
    ? state.eventLog.filter((event) => event.malkongIds.includes(selectedMalkong.id)).slice(0, 3)
    : [];

  const onSubmitDiary = () => {
    const text = diaryText.trim();
    if (!text) {
      return;
    }

    setState((current) => {
      const existing = current.diaryEntries.find((entry) => entry.date === date);
      const emotion = detectEmotion(text);
      const emotionItem = getEmotionItem(emotion);
      const nextEntries: DiaryEntry[] = existing
        ? current.diaryEntries.map((entry) => (entry.date === date ? { ...entry, text, emotion } : entry))
        : [
            {
              id: createId("diary"),
              date,
              text,
              emotion,
              createdAt: new Date().toISOString()
            },
            ...current.diaryEntries
          ];

      if (existing) {
        return {
          ...current,
          diaryEntries: nextEntries,
          dailyEmotion: { date, tag: emotion }
        };
      }

      const item = pickBreedProfile(`${date}:${text}`);
      const newMalkong: Malkong = {
        id: createId("malkong"),
        species: item.species,
        breedId: item.id,
        name: item.name,
        bornFromDate: date,
        areaId: current.currentArea,
        x: 35 + ((current.ownedMalkong.length * 17) % 34),
        y: 48 + ((current.ownedMalkong.length * 11) % 24),
        affection: 5,
        personality: item.defaultPersonality,
        favoriteDecor: item.favoriteDecor,
        currentMotion: "idle",
        currentExpression: emotionItem.expression
      };

      platformBridge.haptic?.("soft");

      return evaluateAchievements({
        ...current,
        diaryEntries: nextEntries,
        dailyEmotion: { date, tag: emotion },
        healingLogs: [
          {
            id: createId("healing"),
            date,
            emotion,
            message: emotionItem.message,
            createdAt: new Date().toISOString()
          },
          ...current.healingLogs
        ].slice(0, 30),
        ownedMalkong: [...current.ownedMalkong, newMalkong],
        inventory: {
          treats: changeCount(current.inventory.treats, emotionItem.rewardTreatId, 1),
          gifts: current.diaryEntries.length % 2 === 0 ? changeCount(current.inventory.gifts, "tiny-ribbon", 1) : current.inventory.gifts,
          decor:
            current.diaryEntries.length % 3 === 0
              ? changeCount(current.inventory.decor, DECOR_CATALOG[current.diaryEntries.length % DECOR_CATALOG.length].id, 1)
              : current.inventory.decor
        }
      });
    });

    setDiaryText("");
  };

  const onPlacementChange = useCallback((id: string, x: number, y: number) => {
    setState((current) => ({
      ...current,
      ownedMalkong: current.ownedMalkong.map((malkong) =>
        malkong.id === id ? { ...malkong, x, y } : malkong
      )
    }));
  }, []);

  const onDecorPlacementChange = useCallback((instanceId: string, x: number, y: number) => {
    setState((current) => ({
      ...current,
      placedDecor: current.placedDecor.map((decor) =>
        decor.instanceId === instanceId ? { ...decor, x, y } : decor
      )
    }));
  }, []);

  const onMalkongInteract = useCallback((id: string) => {
    setSelectedMalkongId(id);
    setState((current) => {
      const now = Date.now();
      return evaluateAchievements({
        ...current,
        ownedMalkong: current.ownedMalkong.map((malkong) => {
          if (malkong.id !== id) {
            return malkong;
          }

          const last = malkong.lastInteractedAt ? new Date(malkong.lastInteractedAt).getTime() : 0;
          const canGain = now - last > 30_000;
          return {
            ...malkong,
            affection: canGain ? clampAffection(malkong.affection + 1) : malkong.affection,
            currentMotion: "hop",
            currentExpression: canGain ? "happy" : "neutral",
            lastInteractedAt: new Date(now).toISOString()
          };
        })
      });
    });
  }, []);

  const giveTreat = (id: TreatId) => {
    if (!selectedMalkong || getCount(state.inventory.treats, id) <= 0) {
      return;
    }

    const item = TREAT_CATALOG.find((treat) => treat.id === id);
    if (!item) {
      return;
    }

    setState((current) =>
      evaluateAchievements({
        ...current,
        inventory: {
          ...current.inventory,
          treats: changeCount(current.inventory.treats, id, -1)
        },
        careActionCount: current.careActionCount + 1,
        ownedMalkong: current.ownedMalkong.map((malkong) =>
          malkong.id === selectedMalkong.id
            ? {
                ...malkong,
                affection: clampAffection(
                  malkong.affection + item.affection + (item.preferredBy?.includes(malkong.species) ? 2 : 0)
                ),
                currentMotion: "hop",
                currentExpression: "full",
                lastGiftedAt: new Date().toISOString()
              }
            : malkong
        )
      })
    );
    platformBridge.haptic?.("soft");
  };

  const giveGift = (id: GiftId) => {
    if (!selectedMalkong || getCount(state.inventory.gifts, id) <= 0) {
      return;
    }

    const item = GIFT_CATALOG.find((gift) => gift.id === id);
    if (!item) {
      return;
    }

    setState((current) =>
      evaluateAchievements({
        ...current,
        inventory: {
          ...current.inventory,
          gifts: changeCount(current.inventory.gifts, id, -1)
        },
        careActionCount: current.careActionCount + 1,
        ownedMalkong: current.ownedMalkong.map((malkong) =>
          malkong.id === selectedMalkong.id
            ? {
                ...malkong,
                affection: clampAffection(
                  malkong.affection + item.affection + (item.preferredBy?.includes(malkong.species) ? 3 : 0)
                ),
                currentMotion: "hop",
                currentExpression: "delighted",
                lastGiftedAt: new Date().toISOString()
              }
            : malkong
        )
      })
    );
    platformBridge.haptic?.("soft");
  };

  const placeDecor = (itemId: DecorItemId) => {
    if (getCount(state.inventory.decor, itemId) <= 0) {
      return;
    }

    const item = getDecorItem(itemId);
    const placed: PlacedDecor = {
      instanceId: createId("decor"),
      itemId,
      areaId: state.currentArea,
      x: item.defaultX,
      y: item.defaultY
    };

    setState((current) =>
      evaluateAchievements({
        ...current,
        inventory: {
          ...current.inventory,
          decor: changeCount(current.inventory.decor, itemId, -1)
        },
        placedDecor: [...current.placedDecor, placed]
      })
    );
  };

  const collectDecor = (instanceId: string) => {
    const placed = state.placedDecor.find((decor) => decor.instanceId === instanceId);
    if (!placed) {
      return;
    }

    setState((current) => ({
      ...current,
      inventory: {
        ...current.inventory,
        decor: changeCount(current.inventory.decor, placed.itemId, 1)
      },
      placedDecor: current.placedDecor.filter((decor) => decor.instanceId !== instanceId)
    }));
  };

  const clearLocalData = () => {
    setState(cloneDefaultState());
    setDiaryText("");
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
    if (!selectedMalkong) {
      return;
    }

    setState((current) => ({
      ...current,
      ownedMalkong: current.ownedMalkong.map((malkong) =>
        malkong.id === selectedMalkong.id ? { ...malkong, ...patch } : malkong
      )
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

    setState((current) => ({
      ...current,
      ownedMalkong: [...current.ownedMalkong, newMalkong]
    }));
    setSelectedMalkongId(newMalkong.id);
  };

  const moveToArea = (areaId: HouseAreaId) => {
    if (!state.unlockedAreas.includes(areaId)) {
      return;
    }
    setState((current) => ({
      ...current,
      currentArea: areaId
    }));
  };

  const sendSelectedToArea = (areaId: HouseAreaId) => {
    if (!selectedMalkong || !state.unlockedAreas.includes(areaId)) {
      return;
    }

    setState((current) => ({
      ...current,
      ownedMalkong: current.ownedMalkong.map((malkong) =>
        malkong.id === selectedMalkong.id ? { ...malkong, areaId, x: 48, y: 58 } : malkong
      ),
      currentArea: areaId
    }));
  };

  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <p>오늘의 작은 마음</p>
          <h1>말랑콩떡 다이어리</h1>
        </div>
        <button type="button" className="header-count" onClick={revealAdmin} aria-label="말콩이 수">
          {state.ownedMalkong.length}
        </button>
      </header>

      <section className="game-panel">
        <GameCanvas
          currentArea={state.currentArea}
          unlockedAreas={state.unlockedAreas}
          emotion={todayEmotion?.id}
          malkongs={currentAreaMalkongs}
          placedDecor={currentAreaDecor}
          mode={mode === "memory" ? "care" : mode}
          onPlacementChange={onPlacementChange}
          onDecorPlacementChange={onDecorPlacementChange}
          onMalkongInteract={onMalkongInteract}
        />
      </section>

      <section className="minimap-panel" aria-label="집 미니맵">
        <div className="minimap-heading">
          <strong>{currentArea.name}</strong>
          <span>{currentArea.description}</span>
        </div>
        <div className="minimap-grid">
          {HOUSE_AREA_CATALOG.map((area) => {
            const isUnlocked = state.unlockedAreas.includes(area.id);
            const count = state.ownedMalkong.filter((malkong) => malkong.areaId === area.id).length;
            return (
              <button
                type="button"
                key={area.id}
                className={area.id === state.currentArea ? "active" : ""}
                disabled={!isUnlocked}
                onClick={() => moveToArea(area.id)}
              >
                <span>{area.name}</span>
                <small>{isUnlocked ? `${count} 말콩이` : area.unlockHint}</small>
              </button>
            );
          })}
        </div>
      </section>

      <section className="diary-panel" aria-label="오늘의 일기">
        <div className="date-row">
          <span>{date}</span>
          <span>{todayEmotion ? EMOTION_LABELS[todayEmotion.id] : "감정 대기"}</span>
        </div>

        <label htmlFor="diary-input">
          {todayEntry ? "오늘 마음 다시 쓰기" : "오늘 마음 한 줄"}
        </label>
        <div className="input-row">
          <input
            id="diary-input"
            value={diaryText}
            placeholder={todayEntry?.text ?? "오늘은 포근해서 괜찮았어"}
            maxLength={48}
            onChange={(event) => setDiaryText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                onSubmitDiary();
              }
            }}
          />
          <button type="button" onClick={onSubmitDiary} disabled={!diaryText.trim()}>
            콩떡
          </button>
        </div>

        {todayEntry ? <p className="today-entry">"{todayEntry.text}"</p> : null}
        {todayEmotion ? <p className="emotion-note">{todayEmotion.tone}</p> : null}
        {latestEvent ? (
          <div className="event-card">
            <strong>{latestEvent.title}</strong>
            <span>{latestEvent.message}</span>
          </div>
        ) : null}
        {latestAchievement ? <p className="achievement-toast">업적 {latestAchievement.id}</p> : null}
      </section>

      <section className="collection-panel" aria-label="말콩이 관리">
        <div className="panel-heading">
          <h2>
            {mode === "care"
              ? "말콩이 돌보기"
              : mode === "decorate"
                ? "집 꾸미기"
                : mode === "memory"
                  ? "추억장"
                  : "말콩이 도감"}
          </h2>
          <button type="button" onClick={clearLocalData}>
            정리
          </button>
        </div>

        <div className="mode-tabs" role="tablist" aria-label="관리 모드">
          <button type="button" className={mode === "care" ? "active" : ""} onClick={() => setMode("care")}>
            돌보기
          </button>
          <button type="button" className={mode === "decorate" ? "active" : ""} onClick={() => setMode("decorate")}>
            꾸미기
          </button>
          <button type="button" className={mode === "collection" ? "active" : ""} onClick={() => setMode("collection")}>
            도감
          </button>
          <button type="button" className={mode === "memory" ? "active" : ""} onClick={() => setMode("memory")}>
            추억
          </button>
        </div>

        {latestHealingLog ? (
          <div className="healing-log">
            <strong>오늘의 말콩 순간</strong>
            <span>{latestHealingLog.message}</span>
          </div>
        ) : null}

        {mode === "care" && selectedMalkong ? (
          <div className="care-panel">
            <div className="malkong-picker">
              {state.ownedMalkong.map((malkong) => (
                <button
                  type="button"
                  key={malkong.id}
                  className={malkong.id === selectedMalkong.id ? "selected" : ""}
                  onClick={() => setSelectedMalkongId(malkong.id)}
                >
                  {malkong.name.replace(" 말콩이", "")}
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
              <span>현재 위치 {HOUSE_AREA_CATALOG.find((area) => area.id === selectedMalkong.areaId)?.name ?? "거실"}</span>
              <span>최근 순간 {selectedRecentEvents[0]?.title ?? "아직 기록 없음"}</span>
              {selectedBreed ? <span>{selectedBreed.story}</span> : null}
              <div className="affection-meter">
                <span style={{ width: `${selectedMalkong.affection}%` }} />
              </div>
            </div>

            {selectedBreed ? (
              <div className="dialogue-book">
                <strong>대표 대사</strong>
                {selectedBreed.lines.map((line) => (
                  <span key={line}>{line}</span>
                ))}
              </div>
            ) : null}

            {selectedRecentEvents.length > 0 ? (
              <div className="profile-events">
                {selectedRecentEvents.map((event) => (
                  <div key={event.id}>
                    <strong>{event.title}</strong>
                    <span>{event.message}</span>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="area-send-row">
              {HOUSE_AREA_CATALOG.filter((area) => state.unlockedAreas.includes(area.id)).map((area) => (
                <button type="button" key={area.id} onClick={() => sendSelectedToArea(area.id)}>
                  {area.name} 보내기
                </button>
              ))}
            </div>

            <div className="item-list">
              {[...TREAT_CATALOG, ...GIFT_CATALOG].map((item) => {
                const count =
                  item.kind === "treat"
                    ? getCount(state.inventory.treats, item.id as TreatId)
                    : getCount(state.inventory.gifts, item.id as GiftId);
                return (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => (item.kind === "treat" ? giveTreat(item.id as TreatId) : giveGift(item.id as GiftId))}
                    disabled={count <= 0}
                  >
                    <span>{item.name}</span>
                    <small>+{item.affection} · {count}</small>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {mode === "decorate" ? (
          <div className="decor-panel">
            <div className="item-list">
              {DECOR_CATALOG.map((item) => {
                const count = getCount(state.inventory.decor, item.id);
                return (
                  <button type="button" key={item.id} onClick={() => placeDecor(item.id)} disabled={count <= 0}>
                    <span>{item.name}</span>
                    <small>보유 {count}</small>
                  </button>
                );
              })}
            </div>
            <div className="placed-list">
              {currentAreaDecor.map((decor) => (
                <button type="button" key={decor.instanceId} onClick={() => collectDecor(decor.instanceId)}>
                  {getDecorItem(decor.itemId).name} 회수
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {mode === "collection" ? (
          <div className="catalog-grid">
            {MALKONG_CATALOG.map((item) => {
              const count = state.ownedMalkong.filter((malkong) => malkong.species === item.species).length;
              return (
                <div className={count > 0 ? "catalog-item owned" : "catalog-item"} key={item.species}>
                  <span className="catalog-dot" style={{ background: item.body }} />
                  <span>{item.name.replace(" 말콩이", "")}</span>
                  <strong>{count}</strong>
                </div>
              );
            })}
          </div>
        ) : null}

        {mode === "memory" ? (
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
                  {memory.logs.map((log) => (
                    <small key={log.id}>{log.message}</small>
                  ))}
                </article>
              ))
            )}
          </div>
        ) : null}

        {adminVisible && selectedMalkong ? (
          <div className="admin-panel" aria-label="개발자 관리자 창">
            <div className="admin-heading">
              <strong>개발자 창</strong>
              <button type="button" onClick={() => setAdminVisible(false)}>
                닫기
              </button>
            </div>
            <div className="admin-grid">
              <button
                type="button"
                onClick={() => updateSelectedMalkong({ affection: clampAffection(selectedMalkong.affection + 10) })}
              >
                친밀도 +10
              </button>
              <button
                type="button"
                onClick={() => updateSelectedMalkong({ affection: clampAffection(selectedMalkong.affection - 10) })}
              >
                친밀도 -10
              </button>
              <button type="button" onClick={summonStarterFriend}>
                말콩이 소환
              </button>
              <button
                type="button"
                onClick={() =>
                  setState((current) =>
                    evaluateAchievements({
                      ...current,
                      inventory: {
                        treats: changeCount(current.inventory.treats, "berry-cookie", 5),
                        gifts: changeCount(current.inventory.gifts, "tiny-ribbon", 3),
                        decor: DECOR_CATALOG.reduce(
                          (bucket, item) => changeCount(bucket, item.id, 1),
                          current.inventory.decor
                        )
                      }
                    })
                  )
                }
              >
                아이템 지급
              </button>
              <button
                type="button"
                onClick={() =>
                  setState((current) => ({
                    ...current,
                    unlockedAreas: Array.from(new Set([...current.unlockedAreas, "kitchen", "bedroom"]))
                  }))
                }
              >
                부엌/침실 해금
              </button>
              <button
                type="button"
                onClick={() =>
                  setState((current) => {
                    const event = pickEvent(current, date);
                    if (!event) {
                      return current;
                    }
                    const now = new Date().toISOString();
                    return {
                      ...current,
                      ownedMalkong: current.ownedMalkong.map((malkong) =>
                        event.malkongs.some((picked) => picked.id === malkong.id)
                          ? { ...malkong, currentMotion: event.motion, currentExpression: event.expression }
                          : malkong
                      ),
                      eventLog: [
                        {
                          id: createId("event"),
                          date,
                          kind: event.kind,
                          title: event.title,
                          message: event.message,
                          areaId: current.currentArea,
                          malkongIds: event.malkongs.map((malkong) => malkong.id),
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
                  })
                }
              >
                이벤트 실행
              </button>
            </div>
            <div className="admin-section">
              <span>모션 테스트</span>
              <div className="admin-chip-grid">
                {(Object.keys(MOTION_LABELS) as MalkongMotion[]).map((motion) => (
                  <button
                    type="button"
                    key={motion}
                    onClick={() => updateSelectedMalkong({ currentMotion: motion })}
                  >
                    {MOTION_LABELS[motion]}
                  </button>
                ))}
              </div>
            </div>
            <div className="admin-section">
              <span>표정 테스트</span>
              <div className="admin-chip-grid">
                {(Object.keys(EXPRESSION_LABELS) as MalkongExpression[]).map((expression) => (
                  <button
                    type="button"
                    key={expression}
                    onClick={() => updateSelectedMalkong({ currentExpression: expression })}
                  >
                    {EXPRESSION_LABELS[expression]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </main>
  );
}

function pickPersonality(index: number): MalkongPersonality {
  const personalities: MalkongPersonality[] = ["cheerful", "shy", "sleepy", "curious", "foodie"];
  return personalities[index % personalities.length];
}

function pickPreferredArea(malkong: Malkong, unlockedAreas: HouseAreaId[]) {
  const preferences: Record<MalkongPersonality, HouseAreaId[]> = {
    cheerful: ["yard", "living-room"],
    shy: ["bedroom", "living-room"],
    sleepy: ["bedroom", "living-room"],
    curious: ["yard", "kitchen", "living-room"],
    foodie: ["kitchen", "living-room"]
  };

  const candidates = preferences[malkong.personality].filter((area) => unlockedAreas.includes(area));
  const fallback = unlockedAreas.filter((area) => area !== malkong.areaId);
  const pool = candidates.length > 0 ? candidates : fallback;
  return pool[Math.floor(Math.random() * pool.length)] ?? malkong.areaId;
}

function pickEvent(state: GameState, date: string) {
  const malkongs = state.ownedMalkong.filter((malkong) => malkong.areaId === state.currentArea);
  if (malkongs.length === 0) {
    return undefined;
  }

  const decorIds = state.placedDecor
    .filter((decor) => decor.areaId === state.currentArea)
    .map((decor) => decor.itemId);
  const emotion = state.dailyEmotion?.date === date ? state.dailyEmotion.tag : undefined;

  const candidates = EVENT_CATALOG.filter((event) => {
    if (event.areaIds && !event.areaIds.includes(state.currentArea)) {
      return false;
    }
    if (event.emotions && (!emotion || !event.emotions.includes(emotion))) {
      return false;
    }
    if (event.decorIds && !event.decorIds.some((decorId) => decorIds.includes(decorId))) {
      return false;
    }
    if (event.requiresPair && malkongs.length < 2) {
      return false;
    }
    if (event.personalities && !malkongs.some((malkong) => event.personalities?.includes(malkong.personality))) {
      return false;
    }
    return true;
  });

  const event = candidates[Math.floor(Math.random() * candidates.length)];
  if (!event) {
    return undefined;
  }

  const matchingMalkongs = event.personalities
    ? malkongs.filter((malkong) => event.personalities?.includes(malkong.personality))
    : malkongs;
  const picked = matchingMalkongs[0] ?? malkongs[0];
  const pair = event.requiresPair ? [picked, malkongs.find((malkong) => malkong.id !== picked.id) ?? picked] : [picked];

  return {
    kind: event.kind as MalkongEventKind,
    title: event.title,
    message: event.message,
    motion: event.motion,
    expression: event.expression,
    malkongs: pair
  };
}
