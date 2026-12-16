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

export function useMalangProgress() {
  const [ownedSpecies, setOwnedSpecies] = useState<MalangSpeciesId[]>(() => loadOwnedSpecies());
  const [progressMap, setProgressMap] = useState<ProgressMap>(() => loadProgressMap(loadOwnedSpecies()));
  const [focusSpecies, setFocusSpecies] = useState<MalangSpeciesId | null>(() => loadFocusSpecies(loadOwnedSpecies()));
  const [daily, setDaily] = useState<DailyState>(() => loadDailyState());
  const [rental, setRental] = useState<RentalState>(() => getActiveRental());
  const [justUnlocked, setJustUnlocked] = useState<MalangSpeciesId | null>(null);
  // 미션 달성 토스트용: 방금 완료된 미션 제목들
  const [completedMissionTitles, setCompletedMissionTitles] = useState<string[]>([]);
  // 토스트용: 미션 보상을 받은 종. 보상 지급으로 포커스 종이 해금되면
  // focusSpecies가 다음 종으로 넘어가므로, 완료 시점의 포커스를 캡처해 둔다.
  const [completedMissionRewardSpecies, setCompletedMissionRewardSpecies] = useState<MalangSpeciesId | null>(null);

  const stateRef = useRef({ ownedSpecies, progressMap, focusSpecies, daily });
  useEffect(() => { stateRef.current = { ownedSpecies, progressMap, focusSpecies, daily }; }, [ownedSpecies, progressMap, focusSpecies, daily]);
  // 놀아주기 달성도는 소수점으로 누적하다가 정수 % 단위로 반영해 저장 빈도를 줄인다
  const playPercentCarryRef = useRef(0);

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
    }
  }, []);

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
      // 보상이 지급되기 전(applyGain이 포커스를 넘기기 전)의 포커스 종을 캡처한다.
      setCompletedMissionRewardSpecies(focus);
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
  }, [applyGain, currentDailyState]);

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
  }, [applyGain, currentDailyState]);

  const refreshRental = useCallback(() => { setRental(getActiveRental()); }, []);
  const grantRental = useCallback((speciesId: MalangSpeciesId) => { setRental(startRental(speciesId)); }, []);
  const dismissUnlockAnnouncement = useCallback(() => { setJustUnlocked(null); }, []);
  const dismissMissionToast = useCallback(() => {
    setCompletedMissionTitles([]);
    setCompletedMissionRewardSpecies(null);
  }, []);

  return {
    ownedSpecies,
    progressMap,
    focusSpecies,
    daily,
    rental,
    justUnlocked,
    completedMissionTitles,
    completedMissionRewardSpecies,
    needsStarterChoice: needsStarterChoice(ownedSpecies),
    nextUnlockTarget: focusSpecies,
    registerAffectionTick,
    chooseStarterSpecies,
    selectFocusSpecies,
    grantAdBoost,
    refreshRental,
    grantRental,
    dismissUnlockAnnouncement,
    dismissMissionToast
  };
}
