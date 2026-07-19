import { MALANG_SPECIES, type MalangSpeciesId } from "./malangSpecies";

// 사업자 등록/수익화를 보류하는 동안에는 해금 대상이 없다 — 출시된 16종을 전부 기본 보유로 제공한다.
// 나중에 새 말랑이를 추가할 때 이 배열에 순서대로 넣으면 친밀도 해금이 다시 켜진다.
export const UNLOCK_ORDER: MalangSpeciesId[] = [];
const TIER_DURATIONS_MS: number[] = [];
const DEFAULT_FUTURE_TIER_DURATION_MS = 10 * 60_000;
export const AFFECTION_TIER_MAX = 50;

export function tierDurationMs(tierIndex: number): number {
  return TIER_DURATIONS_MS[tierIndex] ?? DEFAULT_FUTURE_TIER_DURATION_MS;
}

export type AffectionState = { tierIndex: number; progress: number };
export type RentalState = { speciesId: MalangSpeciesId; expiresAt: number } | null;

const OWNED_KEY = "mallangkong:owned-species";
const AFFECTION_KEY = "mallangkong:affection";
const AFFECTION_INTRO_SEEN_KEY = "mallangkong:affection-intro-seen";
const RENTAL_KEY = "mallangkong:rental";
const RENTAL_DURATION_MS = 5 * 60_000;
// 수익화 보류 기간 동안은 완성된 16종을 전부 기본 보유로 제공한다.
const DEFAULT_OWNED_SPECIES: MalangSpeciesId[] = ["potato", "saltBread", "beachBall", "peach", "custard", "soap", "waterMochi", "cloud", "cottonCandy", "greenApple", "chocolateIceCream", "donut", "crystalBall", "rocket", "fullMoon", "clock"];

function isMalangSpeciesId(value: unknown): value is MalangSpeciesId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(MALANG_SPECIES, value);
}

function readJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

export function loadOwnedSpecies(): MalangSpeciesId[] {
  const stored = readJson<MalangSpeciesId[]>(OWNED_KEY);
  if (!stored || !Array.isArray(stored) || stored.length === 0) return [...DEFAULT_OWNED_SPECIES];
  return [...new Set([...stored.filter(isMalangSpeciesId), ...DEFAULT_OWNED_SPECIES])];
}

export function saveOwnedSpecies(list: MalangSpeciesId[]): void {
  writeJson(OWNED_KEY, list);
}

export function loadAffection(): AffectionState {
  const stored = readJson<AffectionState>(AFFECTION_KEY);
  if (!stored || typeof stored.tierIndex !== "number" || typeof stored.progress !== "number") {
    return { tierIndex: 0, progress: 0 };
  }
  return stored;
}

export function saveAffection(state: AffectionState): void {
  writeJson(AFFECTION_KEY, state);
}

export function getCurrentUnlockTarget(owned: MalangSpeciesId[]): MalangSpeciesId | null {
  return UNLOCK_ORDER.find((id) => !owned.includes(id)) ?? null;
}

export function applyAffectionTick(
  owned: MalangSpeciesId[],
  affection: AffectionState,
  deltaMs: number
): { affection: AffectionState; unlocked: MalangSpeciesId | null } {
  const target = getCurrentUnlockTarget(owned);
  if (!target) return { affection, unlocked: null };
  const duration = tierDurationMs(UNLOCK_ORDER.indexOf(target));
  const nextProgress = affection.progress + deltaMs * (AFFECTION_TIER_MAX / duration);
  if (nextProgress >= AFFECTION_TIER_MAX) {
    return { affection: { tierIndex: affection.tierIndex + 1, progress: 0 }, unlocked: target };
  }
  return { affection: { tierIndex: affection.tierIndex, progress: nextProgress }, unlocked: null };
}

export function hasSeenAffectionIntro(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(AFFECTION_INTRO_SEEN_KEY) === "true";
}

export function markAffectionIntroSeen(): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(AFFECTION_INTRO_SEEN_KEY, "true");
}

export function loadRental(): RentalState {
  const stored = readJson<{ speciesId?: unknown; expiresAt?: unknown }>(RENTAL_KEY);
  if (!stored || !isMalangSpeciesId(stored.speciesId) || typeof stored.expiresAt !== "number") {
    if (stored) saveRental(null);
    return null;
  }
  return { speciesId: stored.speciesId, expiresAt: stored.expiresAt };
}

export function saveRental(state: RentalState): void {
  writeJson(RENTAL_KEY, state);
}

export function startRental(speciesId: MalangSpeciesId, now = Date.now()): RentalState {
  const state: RentalState = { speciesId, expiresAt: now + RENTAL_DURATION_MS };
  saveRental(state);
  return state;
}

export function getActiveRental(now = Date.now()): RentalState {
  const stored = loadRental();
  if (!stored) return null;
  if (stored.expiresAt <= now) {
    saveRental(null);
    return null;
  }
  return stored;
}
