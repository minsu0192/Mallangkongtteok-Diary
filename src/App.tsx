import { useCallback, useEffect, useMemo, useState } from "react";
import { DECOR_CATALOG, GIFT_CATALOG, TREAT_CATALOG, getDecorItem } from "./gameCatalog";
import { GameCanvas } from "./game/GameCanvas";
import { MALKONG_CATALOG, pickMalkong } from "./malkongCatalog";
import { platformBridge } from "./platformBridge";
import { defaultGameState, loadGameState, saveGameState } from "./storage";
import type {
  Achievement,
  AchievementId,
  DecorItemId,
  DiaryEntry,
  GameState,
  GiftId,
  InventoryBucket,
  Malkong,
  PlacedDecor,
  TreatId
} from "./types";

type PanelMode = "care" | "decorate" | "collection";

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

  return achievements === state.achievements ? state : { ...state, achievements };
}

function cloneDefaultState(): GameState {
  return JSON.parse(JSON.stringify(defaultGameState)) as GameState;
}

export default function App() {
  const [state, setState] = useState<GameState>(() => evaluateAchievements(loadGameState()));
  const [diaryText, setDiaryText] = useState("");
  const [mode, setMode] = useState<PanelMode>("care");
  const [selectedMalkongId, setSelectedMalkongId] = useState(state.ownedMalkong[0]?.id ?? "");
  const date = todayKey();

  useEffect(() => {
    saveGameState(state);
  }, [state]);

  const todayEntry = useMemo(
    () => state.diaryEntries.find((entry) => entry.date === date),
    [date, state.diaryEntries]
  );

  const visibleMalkongs = useMemo(
    () => [...state.ownedMalkong].sort((a, b) => b.affection - a.affection).slice(0, 6),
    [state.ownedMalkong]
  );

  const selectedMalkong = useMemo(() => {
    return state.ownedMalkong.find((malkong) => malkong.id === selectedMalkongId) ?? state.ownedMalkong[0];
  }, [selectedMalkongId, state.ownedMalkong]);

  const latestAchievement = state.achievements.at(-1);

  const onSubmitDiary = () => {
    const text = diaryText.trim();
    if (!text) {
      return;
    }

    setState((current) => {
      const existing = current.diaryEntries.find((entry) => entry.date === date);
      const nextEntries: DiaryEntry[] = existing
        ? current.diaryEntries.map((entry) => (entry.date === date ? { ...entry, text } : entry))
        : [
            {
              id: createId("diary"),
              date,
              text,
              createdAt: new Date().toISOString()
            },
            ...current.diaryEntries
          ];

      if (existing) {
        return {
          ...current,
          diaryEntries: nextEntries
        };
      }

      const item = pickMalkong(`${date}:${text}`);
      const newMalkong: Malkong = {
        id: createId("malkong"),
        species: item.species,
        name: item.name,
        bornFromDate: date,
        x: 35 + ((current.ownedMalkong.length * 17) % 34),
        y: 48 + ((current.ownedMalkong.length * 11) % 24),
        affection: 5
      };

      platformBridge.haptic?.("soft");

      return evaluateAchievements({
        ...current,
        diaryEntries: nextEntries,
        ownedMalkong: [...current.ownedMalkong, newMalkong],
        inventory: {
          treats: changeCount(current.inventory.treats, "berry-cookie", 1),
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
        ownedMalkong: current.ownedMalkong.map((malkong) =>
          malkong.id === selectedMalkong.id
            ? {
                ...malkong,
                affection: clampAffection(
                  malkong.affection + item.affection + (item.preferredBy?.includes(malkong.species) ? 2 : 0)
                ),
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
        ownedMalkong: current.ownedMalkong.map((malkong) =>
          malkong.id === selectedMalkong.id
            ? {
                ...malkong,
                affection: clampAffection(
                  malkong.affection + item.affection + (item.preferredBy?.includes(malkong.species) ? 3 : 0)
                ),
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

  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <p>오늘의 작은 마음</p>
          <h1>말랑콩떡 다이어리</h1>
        </div>
        <span>{state.ownedMalkong.length}</span>
      </header>

      <section className="game-panel">
        <GameCanvas
          malkongs={visibleMalkongs}
          placedDecor={state.placedDecor}
          mode={mode}
          onPlacementChange={onPlacementChange}
          onDecorPlacementChange={onDecorPlacementChange}
          onMalkongInteract={onMalkongInteract}
        />
      </section>

      <section className="diary-panel" aria-label="오늘의 일기">
        <div className="date-row">
          <span>{date}</span>
          <span>간식 {Object.values(state.inventory.treats).reduce((sum, count) => sum + (count ?? 0), 0)}</span>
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
        {latestAchievement ? <p className="achievement-toast">업적 {latestAchievement.id}</p> : null}
      </section>

      <section className="collection-panel" aria-label="말콩이 관리">
        <div className="panel-heading">
          <h2>{mode === "care" ? "말콩이 돌보기" : mode === "decorate" ? "집 꾸미기" : "말콩이 도감"}</h2>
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
        </div>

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
              <div className="affection-meter">
                <span style={{ width: `${selectedMalkong.affection}%` }} />
              </div>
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
              {state.placedDecor.map((decor) => (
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
      </section>
    </main>
  );
}
