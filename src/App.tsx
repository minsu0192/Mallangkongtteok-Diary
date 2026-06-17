import { useCallback, useEffect, useMemo, useState } from "react";
import { GameCanvas } from "./game/GameCanvas";
import { MALKONG_CATALOG, pickMalkong } from "./malkongCatalog";
import { platformBridge } from "./platformBridge";
import { loadGameState, saveGameState } from "./storage";
import type { DiaryEntry, GameState, Malkong } from "./types";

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

export default function App() {
  const [state, setState] = useState<GameState>(() => loadGameState());
  const [diaryText, setDiaryText] = useState("");
  const date = todayKey();

  useEffect(() => {
    saveGameState(state);
  }, [state]);

  const todayEntry = useMemo(
    () => state.diaryEntries.find((entry) => entry.date === date),
    [date, state.diaryEntries]
  );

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
        y: 48 + ((current.ownedMalkong.length * 11) % 24)
      };

      platformBridge.haptic?.("soft");

      return {
        diaryEntries: nextEntries,
        ownedMalkong: [...current.ownedMalkong, newMalkong]
      };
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

  const clearLocalData = () => {
    setState({
      diaryEntries: [],
      ownedMalkong: [
        {
          id: "starter-rabbit",
          species: "rabbit-pink",
          name: "분홍토끼 말콩이",
          bornFromDate: "starter",
          x: 44,
          y: 55
        }
      ]
    });
    setDiaryText("");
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
        <GameCanvas malkongs={state.ownedMalkong} onPlacementChange={onPlacementChange} />
      </section>

      <section className="diary-panel" aria-label="오늘의 일기">
        <div className="date-row">
          <span>{date}</span>
          <span>{state.ownedMalkong.length} 말콩이</span>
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
      </section>

      <section className="collection-panel" aria-label="말콩이 도감">
        <div className="panel-heading">
          <h2>말콩이 도감</h2>
          <button type="button" onClick={clearLocalData}>
            정리
          </button>
        </div>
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
      </section>
    </main>
  );
}
