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
  loadPlayPercentCarry,
  loadProgressMap,
  needsStarterChoice,
  recoverCompletedProgress,
  saveDailyState,
  saveFocusSpecies,
  saveOwnedSpecies,
  savePlayPercentCarry,
  saveProgressMap,
  saveRental,
  loadTutorialState,
  saveTutorialState,
  TUTORIAL_BONUS_CHOICES,
  TUTORIAL_SPECIES,
  TUTORIAL_TOUR_STEPS,
  startRental,
  todayKey,
  type DailyState,
  type ProgressMap,
  type RentalState,
  type TutorialState
} from "./malangProgress";
import { HIDDEN_SPECIES_ID, MALANG_SPECIES, VISIBLE_SPECIES_IDS } from "./malangSpecies";
import {
  LUCKY_PLAY_MULTIPLIER,
  STAR_HIDDEN_GOAL,
  STAR_PER_AD_PREVIEW,
  STAR_PER_ATTENDANCE,
  STAR_PER_MISSION,
  STAR_PER_UNLOCK,
  STAR_PLAY_MISSION_DAILY_MAX,
  STAR_PLAY_MISSION_INTERVAL_MS,
  claimDailyStamp,
  loadStarCandyState,
  luckySpeciesIndex,
  saveStarCandyState,
  touchVisitDay,
  type StarCandyState
} from "./starCandy";

export function useMalangProgress() {
  // 달성도 100%인데 미보유인 종(레거시 마이그레이션·저장 도중 종료)은
  // 첫 로드에서 해금으로 복구한다. 복구 결과는 저장되므로 뒤의 로드들도 일치한다.
  const [initialProgressState] = useState(() => {
    const owned = loadOwnedSpecies();
    return recoverCompletedProgress(owned, loadProgressMap(owned));
  });
  const [ownedSpecies, setOwnedSpecies] = useState<MalangSpeciesId[]>(initialProgressState.owned);
  const [progressMap, setProgressMap] = useState<ProgressMap>(initialProgressState.map);
  const [focusSpecies, setFocusSpecies] = useState<MalangSpeciesId | null>(() => loadFocusSpecies(loadOwnedSpecies()));
  const [daily, setDaily] = useState<DailyState>(() => loadDailyState());
  const [rental, setRental] = useState<RentalState>(() => getActiveRental());
  const [tutorial, setTutorial] = useState<TutorialState>(() => loadTutorialState(loadOwnedSpecies()));
  const tutorialRef = useRef(tutorial);
  useEffect(() => { tutorialRef.current = tutorial; }, [tutorial]);
  // 튜토리얼 4종은 짧은 등장 컷만 보여준다 (풀 영상은 도감 다시보기).
  // 등장 컷은 완료 시점의 replay 여부를 함께 들고 있는다. 마지막 단계 완료 시
  // tutorial.replay가 false로 바뀌므로, 렌더에서 tutorial.replay를 보면
  // 다시 보기인데도 "획득! 별사탕 +5"로 잘못 표시된다.
  const [tutorialIntro, setTutorialIntro] = useState<{ speciesId: MalangSpeciesId; replay: boolean } | null>(null);
  const [unlockQueue, setUnlockQueue] = useState<MalangSpeciesId[]>([]);
  const justUnlocked = unlockQueue[0] ?? null;
  // 미션 달성 토스트용: 방금 완료된 미션 제목들
  const [completedMissionTitles, setCompletedMissionTitles] = useState<string[]>([]);
  const [starCandy, setStarCandy] = useState<StarCandyState>(() => touchVisitDay(loadStarCandyState(loadOwnedSpecies().length)));
  // 별사탕 획득 토스트용
  const [starToast, setStarToast] = useState<string | null>(null);
  const starRef = useRef(starCandy);
  useEffect(() => { starRef.current = starCandy; }, [starCandy]);
  // 첫 진입 시 방문일 기록 저장 + 이미 별사탕 100개를 모은 기존 사용자 소급 해금
  useEffect(() => {
    saveStarCandyState(starRef.current);
    if (starRef.current.totalCandies >= STAR_HIDDEN_GOAL && !stateRef.current.ownedSpecies.includes(HIDDEN_SPECIES_ID)) {
      const nextOwned = [...stateRef.current.ownedSpecies, HIDDEN_SPECIES_ID];
      saveOwnedSpecies(nextOwned);
      setOwnedSpecies(nextOwned);
      stateRef.current = { ...stateRef.current, ownedSpecies: nextOwned };
      setUnlockQueue((q) => q.includes(HIDDEN_SPECIES_ID) ? q : [...q, HIDDEN_SPECIES_ID]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateStarCandy = useCallback((mutate: (prev: StarCandyState) => StarCandyState, toast?: string) => {
    const finalState = touchVisitDay(mutate(starRef.current));
    saveStarCandyState(finalState);
    starRef.current = finalState;
    setStarCandy(finalState);
    // 별사탕 100개: 소원이 이뤄져 시즌1 최종 보상 별말랑이가 찾아온다.
    if (finalState.totalCandies >= STAR_HIDDEN_GOAL && !stateRef.current.ownedSpecies.includes(HIDDEN_SPECIES_ID)) {
      const nextOwned = [...stateRef.current.ownedSpecies, HIDDEN_SPECIES_ID];
      saveOwnedSpecies(nextOwned);
      setOwnedSpecies(nextOwned);
      stateRef.current = { ...stateRef.current, ownedSpecies: nextOwned };
      setUnlockQueue((q) => q.includes(HIDDEN_SPECIES_ID) ? q : [...q, HIDDEN_SPECIES_ID]);
      setStarToast("소원이 이뤄졌어요! 별사탕 100개로 별말랑이가 찾아왔어요.");
      return;
    }
    if (toast) setStarToast(toast);
  }, []);

  const stateRef = useRef({ ownedSpecies, progressMap, focusSpecies, daily });
  useEffect(() => { stateRef.current = { ownedSpecies, progressMap, focusSpecies, daily }; }, [ownedSpecies, progressMap, focusSpecies, daily]);
  // 놀아주기 달성도는 1% 미만 소수점을 종별로 따로 누적한다. 한 개로 공유하면
  // 집중 종을 바꿨을 때 다른 종 몫이 엉뚱한 종으로 넘어가고, 세션이 끝나면
  // 사라져 짧게 자주 놀수록 달성도가 영원히 안 오른다. 종별 맵을 저장해
  // 세션을 넘어 유지한다.
  const playPercentCarryRef = useRef<Partial<Record<MalangSpeciesId, number>>>(loadPlayPercentCarry());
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
    if (result.unlocked) {
      const nextOwned = [...owned, result.unlocked];
      // 보유를 달성도보다 먼저 저장한다. 사이에서 종료돼도 해금이 사라지지 않고,
      // 남은 달성도는 loadProgressMap이 보유 종이라 걸러낸다.
      saveOwnedSpecies(nextOwned);
      saveProgressMap(result.map);
      setProgressMap(result.map);
      stateRef.current = { ...stateRef.current, progressMap: result.map };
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
      if (getActiveRental()?.speciesId === result.unlocked) { saveRental(null); setRental(null); }
      setUnlockQueue((q) => q.includes(result.unlocked!) ? q : [...q, result.unlocked!]);
      updateStarCandy(
        (prev) => ({ ...prev, totalCandies: prev.totalCandies + STAR_PER_UNLOCK, totalUnlocks: prev.totalUnlocks + 1 }),
        `${MALANG_SPECIES[result.unlocked].displayName} 해금! 별사탕 ${STAR_PER_UNLOCK}개를 넣고 매칭 배경도 열렸어요.`
      );
    } else {
      saveProgressMap(result.map);
      setProgressMap(result.map);
      stateRef.current = { ...stateRef.current, progressMap: result.map };
    }
  }, [updateStarCandy]);

  // 캐릭터를 만지는 동안 호출된다. 오늘 놀이 시간(미션)과 달성도를 함께 올린다.
  // 광고 체험 중인 친구를 만지면 그 친구의 달성도가 오른다. 광고 보상으로 받은
  // +50% 외에, 체험 중 놀아준 시간만큼도 달성도가 쌓인다.
  const registerAffectionTick = useCallback((rawDeltaMs: number, activeSpeciesId?: MalangSpeciesId) => {
    if (!Number.isFinite(rawDeltaMs) || rawDeltaMs <= 0) return;
    // 백그라운드 복귀/긴 프레임이 한 번에 미션·별을 몰아 지급하지 않게 상한을 둔다.
    const deltaMs = Math.min(rawDeltaMs, 1_500);
    const { focusSpecies: focus } = stateRef.current;
    const activeRental = getActiveRental();
    const target = activeRental && activeSpeciesId === activeRental.speciesId && !stateRef.current.ownedSpecies.includes(activeRental.speciesId) ? activeRental.speciesId : focus;
    const currentDaily = currentDailyState();
    const nextDaily: DailyState = { ...currentDaily, playMs: currentDaily.playMs + deltaMs, claimedMissionIds: [...currentDaily.claimedMissionIds], adBoosts: { ...currentDaily.adBoosts } };
    // 미션 자동 완료: 달성 즉시 포커스 종에 보상 지급
    const newlyCompleted = DAILY_MISSIONS.filter(
      (mission) => nextDaily.playMs >= mission.goalPlayMs && !nextDaily.claimedMissionIds.includes(mission.id)
    );
    // 놀이 미션: 오늘 2분 놀 때마다 별사탕 1개, 하루 최대 10개.
    const playStarsEarned = Math.min(STAR_PLAY_MISSION_DAILY_MAX, Math.floor(nextDaily.playMs / STAR_PLAY_MISSION_INTERVAL_MS));
    const playStarsGained = Math.max(0, playStarsEarned - (currentDaily.starPlayClaimed ?? 0));
    nextDaily.starPlayClaimed = playStarsEarned;
    const missionStars = newlyCompleted.length * STAR_PER_MISSION;
    if (newlyCompleted.length > 0) {
      nextDaily.claimedMissionIds = [...nextDaily.claimedMissionIds, ...newlyCompleted.map((m) => m.id)];
      setCompletedMissionTitles(newlyCompleted.map((m) => m.title));
    }
    if (missionStars + playStarsGained > 0) {
      const gained = missionStars + playStarsGained;
      updateStarCandy(
        (prev) => ({ ...prev, totalCandies: prev.totalCandies + gained, totalMissions: prev.totalMissions + newlyCompleted.length }),
        `별사탕 ${gained}개를 병에 넣었어요.`
      );
    }
    // 누적 놀이 시간은 10초 단위로 모아 저장한다
    playMsCarryRef.current += deltaMs;
    if (playMsCarryRef.current >= 10_000) {
      const flushed = playMsCarryRef.current;
      playMsCarryRef.current = 0;
      updateStarCandy((prev) => ({ ...prev, totalPlayMs: prev.totalPlayMs + flushed }));
    }
    saveDailyState(nextDaily);
    setDaily(nextDaily);
    stateRef.current = { ...stateRef.current, daily: nextDaily };
    if (!target) return;
    for (const mission of newlyCompleted) { const t = stateRef.current.focusSpecies ?? target; if (!stateRef.current.ownedSpecies.includes(t)) applyGain(t, mission.rewardPercent); }
    const ownedForLucky = stateRef.current.ownedSpecies.filter((id) => id !== HIDDEN_SPECIES_ID); const luckyId = ownedForLucky[luckySpeciesIndex() % Math.max(1, ownedForLucky.length)];
    const multiplier = activeSpeciesId === luckyId ? LUCKY_PLAY_MULTIPLIER : 1;
    const carry = (playPercentCarryRef.current[target] ?? 0) + (deltaMs / PLAY_MS_PER_PERCENT) * multiplier;
    const wholePercent = Math.floor(carry);
    playPercentCarryRef.current = { ...playPercentCarryRef.current, [target]: carry - wholePercent };
    savePlayPercentCarry(playPercentCarryRef.current);
    if (wholePercent >= 1) applyGain(target, wholePercent);
  }, [applyGain, currentDailyState, updateStarCandy]);

  const grantTutorialSpecies = useCallback((speciesId: MalangSpeciesId) => {
    if (stateRef.current.ownedSpecies.includes(speciesId)) return;
    const nextOwned = [...stateRef.current.ownedSpecies, speciesId];
    saveOwnedSpecies(nextOwned);
    setOwnedSpecies(nextOwned);
    const nextFocus = getNextUnlockTarget(nextOwned);
    saveFocusSpecies(nextFocus);
    setFocusSpecies(nextFocus);
    stateRef.current = { ...stateRef.current, ownedSpecies: nextOwned, focusSpecies: nextFocus };
    updateStarCandy((prev) => ({
      ...prev,
      totalCandies: prev.totalCandies + STAR_PER_UNLOCK,
      totalUnlocks: prev.totalUnlocks + 1
    }));
  }, [updateStarCandy]);

  // 튜토리얼 미션 1개 완료(동작 성공·보조 판정·건너뛰기 공통): 해당 종 획득 + 짧은 등장 컷.
  const completeTutorialStep = useCallback((): MalangSpeciesId | null => {
    const current = tutorialRef.current;
    if (current.done || current.step >= TUTORIAL_SPECIES.length) return null;
    const speciesId = TUTORIAL_SPECIES[current.step];
    // 다시 보기에서는 캐릭터·별사탕을 다시 지급하지 않는다.
    if (!current.replay) grantTutorialSpecies(speciesId);
    const step = current.step + 1;
    // 다시 보기는 보너스 선택 구간을 건너뛰고 안내로 마무리한다(선택권은 최초 1회만).
    const next: TutorialState = current.replay && step >= TUTORIAL_SPECIES.length
      ? { ...current, step, done: true, guideSeen: false, replay: false, tourStep: 0 }
      : { ...current, step };
    saveTutorialState(next);
    tutorialRef.current = next;
    setTutorial(next);
    setTutorialIntro({ speciesId, replay: current.replay === true });
    return speciesId;
  }, [grantTutorialSpecies]);

  // 구간 스킵: 미션 구간 전체를 건너뛰면 남은 4종을 모두 받고 보너스 선택으로 간다.
  // 다시 보기 중이면 보상 없이 안내 구간으로 간다.
  const skipTutorialMissions = useCallback(() => {
    const current = tutorialRef.current;
    if (current.done || current.step >= TUTORIAL_SPECIES.length) return;
    if (!current.replay) {
      for (const speciesId of TUTORIAL_SPECIES.slice(current.step)) grantTutorialSpecies(speciesId);
    }
    const next: TutorialState = current.replay
      ? { ...current, step: TUTORIAL_SPECIES.length, done: true, guideSeen: false, replay: false, tourStep: 0 }
      : { ...current, step: TUTORIAL_SPECIES.length };
    saveTutorialState(next);
    tutorialRef.current = next;
    setTutorial(next);
    setTutorialIntro(null);
  }, [grantTutorialSpecies]);

  // 설정에서 튜토리얼 다시 보기: 완료한 사용자만, 보상 중복 없이 미션 구간부터.
  const startTutorialReplay = useCallback((): boolean => {
    const current = tutorialRef.current;
    if (!current.done) return false;
    const next: TutorialState = { ...current, step: 0, done: false, guideSeen: true, replay: true, tourStep: 0 };
    saveTutorialState(next);
    tutorialRef.current = next;
    setTutorial(next);
    setTutorialIntro(null);
    return true;
  }, []);

  // 보너스 선택 1종: 기존 해금 영상 풀버전을 보여준다.
  const chooseTutorialBonus = useCallback((speciesId: MalangSpeciesId): boolean => {
    const current = tutorialRef.current;
    if (current.done || current.step < TUTORIAL_SPECIES.length) return false;
    if (!TUTORIAL_BONUS_CHOICES.includes(speciesId) || stateRef.current.ownedSpecies.includes(speciesId)) return false;
    grantTutorialSpecies(speciesId);
    const next: TutorialState = { step: TUTORIAL_SPECIES.length, bonusSpeciesId: speciesId, done: true, guideSeen: false, tourStep: 0 };
    saveTutorialState(next);
    tutorialRef.current = next;
    setTutorial(next);
    setTutorialIntro(null);
    setUnlockQueue((q) => q.includes(speciesId) ? q : [...q, speciesId]);
    return true;
  }, [grantTutorialSpecies]);

  // 보너스 선택 탈출구: 후보를 이미 다 보유했거나 저장값이 어긋난 상태에서도
  // 닫기 버튼 없는 화면에 갇히지 않게 한다. 보너스를 포기하는 선택이므로
  // 별사탕·캐릭터는 지급하지 않고 안내 구간으로 넘어간다.
  const skipTutorialBonus = useCallback(() => {
    const current = tutorialRef.current;
    if (current.done || current.step < TUTORIAL_SPECIES.length) return;
    const next: TutorialState = { step: TUTORIAL_SPECIES.length, bonusSpeciesId: current.bonusSpeciesId, done: true, guideSeen: false, tourStep: 0 };
    saveTutorialState(next);
    tutorialRef.current = next;
    setTutorial(next);
    setTutorialIntro(null);
  }, []);

  const dismissTutorialIntro = useCallback(() => setTutorialIntro(null), []);
  // UI 투어: 눌러야 할 곳을 네모 표시로 안내하며 한 단계씩 진행한다.
  const advanceTutorialTour = useCallback((toStep: number) => {
    const current = tutorialRef.current;
    if (!current.done || current.guideSeen) return;
    const tourStep = Math.max(current.tourStep ?? 0, Math.min(TUTORIAL_TOUR_STEPS, toStep));
    if (tourStep === (current.tourStep ?? 0)) return;
    const next: TutorialState = { ...current, tourStep };
    saveTutorialState(next);
    tutorialRef.current = next;
    setTutorial(next);
  }, []);
  const skipTutorialTour = useCallback(() => advanceTutorialTour(TUTORIAL_TOUR_STEPS), [advanceTutorialTour]);
  const dismissTutorialGuide = useCallback(() => {
    const next: TutorialState = { ...tutorialRef.current, guideSeen: true };
    saveTutorialState(next);
    tutorialRef.current = next;
    setTutorial(next);
  }, []);

  const chooseStarterSpecies = useCallback((speciesId: MalangSpeciesId) => {
    // 더블탭/중복 호출로 스타터 별이 두 번 지급되지 않게 한다.
    if (stateRef.current.ownedSpecies.length > 0) return;
    const owned = chooseStarter(speciesId);
    const focus = getNextUnlockTarget(owned);
    saveFocusSpecies(focus);
    setOwnedSpecies(owned);
    setFocusSpecies(focus);
    stateRef.current = { ...stateRef.current, ownedSpecies: owned, focusSpecies: focus };
    // 첫 친구와 만나면 별사탕 5개부터 병에 넣고 시작한다.
    updateStarCandy(
      (prev) => ({ ...prev, totalCandies: prev.totalCandies + STAR_PER_UNLOCK }),
      `첫 친구와 만났어요! 별사탕 ${STAR_PER_UNLOCK}개를 병에 넣었어요.`
    );
  }, [updateStarCandy]);

  const selectFocusSpecies = useCallback((speciesId: MalangSpeciesId) => {
    if (speciesId === HIDDEN_SPECIES_ID || stateRef.current.ownedSpecies.includes(speciesId)) return;
    saveFocusSpecies(speciesId);
    setFocusSpecies(speciesId);
    stateRef.current = { ...stateRef.current, focusSpecies: speciesId };
  }, []);

  // 광고 보상은 시청 완료(earned) 후에만 호출한다. 1회 = 5분 체험 + 달성도 +50%.
  // 해금되는 회차(두 번째 등)에는 체험 없이 해금만 된다. 하루 한도 초과 시 null.
  // 광고 제한(1005) 중에는 스토리 영상을 끝까지 보는 것으로 같은 보상을 준다
  // (source="story"). 카운터를 광고와 공유해 하루 총량이 늘지 않는다.
  const grantAdReward = useCallback((speciesId: MalangSpeciesId, source: "ad" | "story" = "ad"): { unlocked: boolean; trialStarted: boolean } | null => {
    // 히든 별말랑이는 광고 체험·부스트로 얻을 수 없다.
    if (speciesId === HIDDEN_SPECIES_ID || stateRef.current.ownedSpecies.includes(speciesId)) return null;
    const currentDaily = currentDailyState();
    if (!canAdBoost(currentDaily, speciesId)) return null;
    const willUnlock = (stateRef.current.progressMap[speciesId] ?? 0) + AD_BOOST_PERCENT >= 100;
    const nextDaily: DailyState = {
      ...currentDaily,
      adBoosts: { ...currentDaily.adBoosts, [speciesId]: (currentDaily.adBoosts[speciesId] ?? 0) + 1 },
      adTrials: (currentDaily.adTrials ?? 0) + (willUnlock ? 0 : 1)
    };
    // 보상을 먼저 확정하고 일일 카운터를 나중에 저장한다. 사이에서 종료돼도
    // 시청한 광고 보상이 횟수만 소모된 채 사라지지 않는다.
    applyGain(speciesId, AD_BOOST_PERCENT);
    saveDailyState(nextDaily);
    setDaily(nextDaily);
    stateRef.current = { ...stateRef.current, daily: nextDaily };
    // 광고 미리보기 보상: 별사탕 1개. 해금 회차에는 해금 별과 합쳐서 알린다.
    updateStarCandy(
      (prev) => ({ ...prev, totalCandies: prev.totalCandies + STAR_PER_AD_PREVIEW }),
      starRef.current.totalCandies >= STAR_HIDDEN_GOAL
        ? undefined
        : willUnlock
          ? `해금 별 ${STAR_PER_UNLOCK}개와 ${source === "story" ? "스토리" : "광고"} 별 ${STAR_PER_AD_PREVIEW}개를 병에 넣었어요.`
          : `${source === "story" ? "스토리 시청" : "광고 미리보기"}로 별사탕 ${STAR_PER_AD_PREVIEW}개를 병에 넣었어요.`
    );
    if (willUnlock) {
      // 해금됐으니 체험 타이머는 필요 없다. 같은 종 체험 중이었으면 정리한다.
      if (getActiveRental()?.speciesId === speciesId) { saveRental(null); setRental(null); }
      return { unlocked: true, trialStarted: false };
    }
    setRental(startRental(speciesId));
    return { unlocked: false, trialStarted: true };
  }, [applyGain, currentDailyState, updateStarCandy]);

  const refreshRental = useCallback(() => {
    const next = getActiveRental();
    // 같은 체험이면 객체를 갈아끼우지 않는다. 매초 새 객체가 되면
    // 타이머 이펙트와 전체 앱이 불필요하게 다시 돈다.
    setRental((prev) => (prev?.speciesId === next?.speciesId && prev?.expiresAt === next?.expiresAt ? prev : next));
  }, []);
  const dismissUnlockAnnouncement = useCallback(() => { setUnlockQueue((q) => q.slice(1)); }, []);
  const dismissMissionToast = useCallback(() => { setCompletedMissionTitles([]); }, []);
  const dismissStarToast = useCallback(() => { setStarToast(null); }, []);
  const claimStamp = useCallback((): boolean => {
    const result = claimDailyStamp(starRef.current);
    if (!result) return false;
    updateStarCandy(
      () => result.state,
      result.boardCompleted
        ? `도장판 완성! 출석 별사탕 ${STAR_PER_ATTENDANCE}개를 병에 넣었어요.`
        : `오늘 출석 도장! 별사탕 ${STAR_PER_ATTENDANCE}개를 병에 넣었어요.`
    );
    return true;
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
    tutorial,
    tutorialIntro,
    completeTutorialStep,
    skipTutorialMissions,
    startTutorialReplay,
    chooseTutorialBonus,
    skipTutorialBonus,
    dismissTutorialIntro,
    dismissTutorialGuide,
    advanceTutorialTour,
    skipTutorialTour,
    nextUnlockTarget: focusSpecies,
    registerAffectionTick,
    chooseStarterSpecies,
    selectFocusSpecies,
    grantAdReward,
    refreshRental,
    dismissUnlockAnnouncement,
    dismissMissionToast,
    dismissStarToast,
    claimStamp
  };
}
