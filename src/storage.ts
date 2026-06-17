import type { GameState, Malkong } from "./types";

const STORAGE_KEY = "mallangkongtteok-diary:v0.1";

const initialMalkong: Malkong[] = [
  {
    id: "starter-rabbit",
    species: "rabbit-pink",
    name: "분홍토끼 말콩이",
    bornFromDate: "starter",
    x: 44,
    y: 55
  }
];

export const defaultGameState: GameState = {
  diaryEntries: [],
  ownedMalkong: initialMalkong
};

export function loadGameState(): GameState {
  const raw = window.localStorage.getItem(STORAGE_KEY);

  if (!raw) {
    return defaultGameState;
  }

  try {
    const parsed = JSON.parse(raw) as GameState;
    return {
      diaryEntries: Array.isArray(parsed.diaryEntries) ? parsed.diaryEntries : [],
      ownedMalkong: Array.isArray(parsed.ownedMalkong) ? parsed.ownedMalkong : initialMalkong
    };
  } catch {
    return defaultGameState;
  }
}

export function saveGameState(state: GameState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
