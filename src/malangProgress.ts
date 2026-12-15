import { MALANG_SPECIES, type MalangSpeciesId } from "./malangSpecies";
import { safeStorageGet, safeStorageSet } from "./safeStorage";

// 수익화 해금 순서: 신규 사용자는 STARTER_SPECIES만 보유한 채 시작하고,
// 나머지는 친밀도로 순서대로 해금하거나 광고를 보고 5분 체험(대여)할 수 있다.
// 기존 사용자(아래 마이그레이션 참고)는 16종 전부 보유 상태가 그대로 유지된다.
export const UNLOCK_ORDER: MalangSpeciesId[] = ["custard", "soap", "waterMochi", "cloud", "cottonCandy", "greenApple", "chocolateIceCream", "donut", "crystalBall", "rocket", "fullMoon", "clock"];
// 각 해금 단계에 필요한 친밀도 누적 시간(ms). 뒤로 갈수록 길어진다. 밸런스는 출시 후 조정 대상.
const TIER_DURATIONS_MS: number[] = [3, 4, 5, 6, 8, 10, 12, 15, 18, 22, 26, 30].map((minutes) => minutes * 60_000);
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
// 신규 사용자 기본 보유 종. 나머지는 UNLOCK_ORDER 순서로 해금된다.
const STARTER_SPECIES: MalangSpeciesId[] = ["potato", "saltBread", "beachBall", "peach"];
// 수익화 이전 버전에서 전부 보유였던 기존 사용자를 위한 전체 목록.
const ALL_SPECIES: MalangSpeciesId[] = [...STARTER_SPECIES, ...UNLOCK_ORDER];
// 보유 상태 스키마 버전. 이 키가 없고 이전 사용 흔적이 있으면 기존 사용자로 보고 전부 보유로 마이그레이션한다.
const OWNED_SCHEMA_KEY = "mallangkong:owned-schema-version";
const OWNED_SCHEMA_VERSION = "2";
// 이전 버전 사용 흔적 키들. 하나라도 있으면 기존 사용자로 판단한다.
const LEGACY_USAGE_KEYS = [
  OWNED_KEY,
  AFFECTION_KEY,
  AFFECTION_INTRO_SEEN_KEY,
  RENTAL_KEY,
  "mallangkong:background",
  "mallangkong:first-guide:controls-v1",
  "mallangkong:haptic-enabled",
  "mallangkong:sound-enabled"
];

function isMalangSpeciesId(value: unknown): value is MalangSpeciesId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(MALANG_SPECIES, value);
}

function readJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  const raw = safeStorageGet(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  safeStorageSet(key, JSON.stringify(value));
}

export function loadOwnedSpecies(): MalangSpeciesId[] {
  const stored = readJson<MalangSpeciesId[]>(OWNED_KEY);
  const validStored = Array.isArray(stored) ? stored.filter(isMalangSpeciesId) : [];
  if (safeStorageGet(OWNED_SCHEMA_KEY) === OWNED_SCHEMA_VERSION) {
    // 신규 스키마: 저장된 보유 목록을 그대로 쓰되, 시작 종은 항상 보장한다.
    return [...new Set([...STARTER_SPECIES, ...validStored])];
  }
  const isLegacyUser = LEGACY_USAGE_KEYS.some((key) => safeStorageGet(key) !== null);
  // 기존 사용자는 전부 보유였던 상태를 깨지 않도록 전체 보유로 마이그레이션하고,
  // 신규 사용자는 시작 종만 보유한 채 해금/광고 체험 흐름을 탄다.
  const migrated = isLegacyUser ? [...ALL_SPECIES] : [...STARTER_SPECIES];
  saveOwnedSpecies(migrated);
  safeStorageSet(OWNED_SCHEMA_KEY, OWNED_SCHEMA_VERSION);
  return migrated;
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
  return safeStorageGet(AFFECTION_INTRO_SEEN_KEY) === "true";
}

export function markAffectionIntroSeen(): void {
  safeStorageSet(AFFECTION_INTRO_SEEN_KEY, "true");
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
