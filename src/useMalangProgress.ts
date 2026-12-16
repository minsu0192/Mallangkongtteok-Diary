import { useCallback, useEffect, useRef, useState } from "react";
import type { MalangSpeciesId } from "./malangSpecies";
import {
  AD_BOOST_PERCENT,
  DAILY_MISSIONS,
  PLAY_MS_PER_PERCENT,
  addProgress,
  canAdBoost,
  chooseStarter,
  getActiveRental,
  getNextUnlockTarget,
  loadDailyState,
  loadFocusSpecies,
  loadOwnedSpecies,
  loadProgressMap,
  needsStarterChoice,
  saveDailyState,
  saveFocusSpecies,
  saveOwnedSpecies,
  saveProgressMap,
  startRental,
  todayKey,
  type DailyState,
  type ProgressMap,
  type RentalState
} from "./malangProgress";
import {
  STAR_PER_MISSION,
  STAR_PER_UNLOCK,
  loadStarCandyState,
  saveStarCandyState,
  touchVisitDay,
  unlockedAchievements,
  type StarCandyState
} from "./starCandy";
import { submitStarCandyScore } from "./leaderboardBridge";

export function useMalangProgress() {
  const [ownedSpecies, setOwnedSpecies] = useState<MalangSpeciesId[]>(() => loadOwnedSpecies());
  const [progressMap, setProgressMap] = useState<ProgressMap>(() => loadProgressMap(loadOwnedSpecies()));
  const [focusSpecies, setFocusSpecies] = useState<MalangSpeciesId | null>(() => loadFocusSpecies(loadOwnedSpecies()));
  const [daily, setDaily] = useState<DailyState>(() => loadDailyState());
  const [rental, setRental] = useState<RentalState>(() => getActiveRental());
  const [justUnlocked, setJustUnlocked] = useState<MalangSpeciesId | null>(null);
  // 미션 달성 토스트용: 방금 완료된 미션 제목들
  const [completedMissionTitles, setCompletedMissionTitles] = useState<string[]>([]);
  const [starCandy, setStarCandy] = useState<StarCandyState>(() => touchVisitDay(loadStarCandyState(loadOwnedSpecies().length)));
  // 별사탕 획득/업적 토스트용
  const [starToast, setStarToast] = useState<string | null>(null);
  const starRef = useRef(starCandy);
  useEffect(() => { starRef.current = starCandy; }, [starCandy]);
  // 첫 진입 시 방문일 기록 저장 + 현재 누적 별사탕을 리더보드에 제출(실패해도 무시)
  useEffect(() => {
    saveStarCandyState(starRef.current);
    void submitStarCandyScore(starRef.current.totalCandies);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateStarCandy = useCallback((mutate: (prev: StarCandyState) => StarCandyState, toast?: string) => {
    const prev = starRef.current;
    const next = touchVisitDay(mutate(prev));
    const ownedCount = stateRef.current.ownedSpecies.length;
    const newlyUnlocked = unlockedAchievements(next, ownedCount).filter(
      (a) => !prev.seenAchievementIds.includes(a.id) && !unlockedAchievements(prev, ownedCount).some((b) => b.id === a.id)
    );
    const finalState = newlyUnlocked.length > 0
      ? { ...next, seenAchievementIds: [...next.seenAchievementIds, ...newlyUnlocked.map((a) => a.id)] }
      : next;
    saveStarCandyState(finalState);
    starRef.current = finalState;
    setStarCandy(finalState);
    if (finalState.totalCandies !== prev.totalCandies) {
      void submitStarCandyScore(finalState.totalCandies);
    }
    if (newlyUnlocked.length > 0) {
      setStarToast(`업적 달성! 칭호 「${newlyUnlocked[newlyUnlocked.length - 1].title}」을 얻었어요.`);
    } else if (toast) {
      setStarToast(toast);
    }
  }, []);

  const stateRef = useRef({ ownedSpecies, progressMap, focusSpecies, daily });
  useEffect(() => { stateRef.current = { ownedSpecies, progressMap, focusSpecies, daily }; }, [ownedSpecies, progressMap, focusSpecies, daily]);
  // 놀아주기 달성도는 소수점으로 누적하다가 정수 % 단위로 반영해 저장 빈도를 줄인다
  const playPercentCarryRef = useRef(0);
  const playMsCarryRef = useRef(0);

  // 일일 상태는 메모리 값을 기준으로 삼는다. 저장(localStorage)이 실패해도
  // 놀이 시간·미션·광고 부스트 한도가 세션 안에서 계속 누적되게 하기 위함이다.
  // 날짜가 바뀐 경우에만 저장본을 다시 읽어 새 날짜로 초기화한다.
  const currentDailyState = useCallback((): DailyState => {
    const inMemory = stateRef.current.daily;
    return inMemory.date === todayKey() ? inMemory : loadDailyState();
  }, []);

  const applyGain = useCallback((speciesId: MalangSpeciesId, percent: number) => {
    const { ownedSpecies: owned, progressMap: map } = stateRef.current;
    const result = addProgress(owned, map, speciesId, percent);
    if (result.map === map && !result.unlocked) return;
    saveProgressMap(result.map);
    setProgressMap(result.map);
    stateRef.current = { ...stateRef.current, progressMap: result.map };
    if (result.unlocked) {
      const nextOwned = [...owned, result.unlocked];
      saveOwnedSpecies(nextOwned);
      setOwnedSpecies(nextOwned);
      // 포커스 종이 해금됐을 때만 다음 목표로 넘긴다. 다른 종을 해금했다고
      // 사용자가 골라 둔 포커스를 멋대로 바꾸지 않는다.
      const currentFocus = stateRef.current.focusSpecies;
      if (!currentFocus || currentFocus === result.unlocked) {
        const nextFocus = getNextUnlockTarget(nextOwned);
        saveFocusSpecies(nextFocus);
        setFocusSpecies(nextFocus);
        stateRef.current = { ...stateRef.current, ownedSpecies: nextOwned, focusSpecies: nextFocus };
      } else {
        stateRef.current = { ...stateRef.current, ownedSpecies: nextOwned };
      }
      setJustUnlocked(result.unlocked);
      updateStarCandy(
        (prev) => ({ ...prev, totalCandies: prev.totalCandies + STAR_PER_UNLOCK, totalUnlocks: prev.totalUnlocks + 1 }),
        `별사탕 ${STAR_PER_UNLOCK}개를 병에 넣었어요.`
      );
    }
  }, [updateStarCandy]);

  // 캐릭터를 만지는 동안 호출된다. 오늘 놀이 시간(미션)과 포커스 종 달성도를 함께 올린다.
  const registerAffectionTick = useCallback((deltaMs: number) => {
    if (deltaMs <= 0) return;
    const { focusSpecies: focus } = stateRef.current;
    const currentDaily = currentDailyState();
    const nextDaily: DailyState = { ...currentDaily, playMs: currentDaily.playMs + deltaMs, claimedMissionIds: [...currentDaily.claimedMissionIds], adBoosts: { ...currentDaily.adBoosts } };
    // 미션 자동 완료: 달성 즉시 포커스 종에 보상 지급
    const newlyCompleted = DAILY_MISSIONS.filter(
      (mission) => nextDaily.playMs >= mission.goalPlayMs && !nextDaily.claimedMissionIds.includes(mission.id)
    );
    if (newlyCompleted.length > 0) {
      nextDaily.claimedMissionIds = [...nextDaily.claimedMissionIds, ...newlyCompleted.map((m) => m.id)];
      setCompletedMissionTitles(newlyCompleted.map((m) => m.title));
      const gained = newlyCompleted.length * STAR_PER_MISSION;
      updateStarCandy(
        (prev) => ({ ...prev, totalCandies: prev.totalCandies + gained, totalMissions: prev.totalMissions + newlyCompleted.length }),
        `별사탕 ${gained}개를 병에 넣었어요.`
      );
    }
    // 누적 놀이 시간은 10초 단위로 모아 저장한다 (업적 판정용)
    playMsCarryRef.current += deltaMs;
    if (playMsCarryRef.current >= 10_000) {
      const flushed = playMsCarryRef.current;
      playMsCarryRef.current = 0;
      updateStarCandy((prev) => ({ ...prev, totalPlayMs: prev.totalPlayMs + flushed }));
    }
    saveDailyState(nextDaily);
    setDaily(nextDaily);
    stateRef.current = { ...stateRef.current, daily: nextDaily };
    if (!focus) return;
    for (const mission of newlyCompleted) applyGain(focus, mission.rewardPercent);
    playPercentCarryRef.current += deltaMs / PLAY_MS_PER_PERCENT;
    const wholePercent = Math.floor(playPercentCarryRef.current);
    if (wholePercent >= 1) {
      playPercentCarryRef.current -= wholePercent;
      applyGain(stateRef.current.focusSpecies ?? focus, wholePercent);
    }
  }, [applyGain, currentDailyState, updateStarCandy]);

  const chooseStarterSpecies = useCallback((speciesId: MalangSpeciesId) => {
    const owned = chooseStarter(speciesId);
    const focus = getNextUnlockTarget(owned);
    saveFocusSpecies(focus);
    setOwnedSpecies(owned);
    setFocusSpecies(focus);
    stateRef.current = { ...stateRef.current, ownedSpecies: owned, focusSpecies: focus };
  }, []);

  const selectFocusSpecies = useCallback((speciesId: MalangSpeciesId) => {
    if (stateRef.current.ownedSpecies.includes(speciesId)) return;
    saveFocusSpecies(speciesId);
    setFocusSpecies(speciesId);
    stateRef.current = { ...stateRef.current, focusSpecies: speciesId };
  }, []);

  // 광고 부스트는 시청 완료(earned) 후에만 호출한다. 하루 한도 초과 시 false.
  const grantAdBoost = useCallback((speciesId: MalangSpeciesId): boolean => {
    const currentDaily = currentDailyState();
    if (!canAdBoost(currentDaily, speciesId)) return false;
    const nextDaily: DailyState = {
      ...currentDaily,
      adBoosts: { ...currentDaily.adBoosts, [speciesId]: (currentDaily.adBoosts[speciesId] ?? 0) + 1 }
    };
    saveDailyState(nextDaily);
    setDaily(nextDaily);
    stateRef.current = { ...stateRef.current, daily: nextDaily };
    applyGain(speciesId, AD_BOOST_PERCENT);
    return true;
  }, [applyGain, currentDailyState, updateStarCandy]);

  const refreshRental = useCallback(() => { setRental(getActiveRental()); }, []);
  const grantRental = useCallback((speciesId: MalangSpeciesId) => { setRental(startRental(speciesId)); }, []);
  const dismissUnlockAnnouncement = useCallback(() => { setJustUnlocked(null); }, []);
  const dismissMissionToast = useCallback(() => { setCompletedMissionTitles([]); }, []);
  const dismissStarToast = useCallback(() => { setStarToast(null); }, []);
  const equipTitle = useCallback((achievementId: string | null) => {
    updateStarCandy((prev) => ({ ...prev, equippedTitleId: achievementId }));
  }, [updateStarCandy]);

  return {
    ownedSpecies,
    progressMap,
    focusSpecies,
    daily,
    rental,
    justUnlocked,
    completedMissionTitles,
    starCandy,
    starToast,
    needsStarterChoice: needsStarterChoice(ownedSpecies),
    nextUnlockTarget: focusSpecies,
    registerAffectionTick,
    chooseStarterSpecies,
    selectFocusSpecies,
    grantAdBoost,
    refreshRental,
    grantRental,
    dismissUnlockAnnouncement,
    dismissMissionToast,
    dismissStarToast,
    equipTitle
  };
}
