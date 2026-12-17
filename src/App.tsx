import { useEffect, useRef, useState, type CSSProperties } from "react";
import MalangCharacter3D from "./MalangCharacter3D";
import { getHapticsEnabled, platformBridge, setHapticsEnabled } from "./platformBridge";
import { DEFAULT_SPECIES_ID, MALANG_SPECIES, type MalangSpeciesId } from "./malangSpecies";
import { useMalangProgress } from "./useMalangProgress";
import { AD_BOOST_DAILY_LIMIT, AD_BOOST_PERCENT, DAILY_MISSIONS, STARTER_CHOICES, adBoostsUsedToday, getUnlockQueue, hasSeenAffectionIntro, markAffectionIntroSeen, loadOwnedSpecies, getActiveRental } from "./malangProgress";
import { adsBridge, type RewardAdResult } from "./adsBridge";
import { safeStorageGet, safeStorageSet } from "./safeStorage";
import { getMusicEnabled, getSoundEnabled, setMusicEnabled, setSoundEnabled, soundEngine, type AmbienceKind } from "./soundEngine";
import TouchEffects from "./TouchEffects";
import SpeciesThumbnail from "./SpeciesThumbnail";
import { getNotificationConsent, isNotificationConfigured, requestNotificationConsent } from "./notificationBridge";
import { BACKGROUND_IMAGES, preloadBackground, preloadBackgroundsWhenIdle } from "./backgrounds";
import { SPECIES_STORIES } from "./speciesStories";
import { ACHIEVEMENTS, SEASON_STAMP_GOAL, STAMP_BOARD_SIZE, VILLAGE_RECORDS, canClaimStamp, displayTitle, jarProgress, luckySpeciesIndex, myRecordRank, myRecordTier, RECORD_TIERS, seasonOf, wishCards } from "./starCandy";
import UnlockVideo from "./UnlockVideo";

type MenuSection = "collection" | "shop" | "progress" | "settings";
type ItemSort = "mbti" | "name" | "owned";

type MenuItem = {
  id: MenuSection;
  title: string;
  description: string;
  status: "준비중" | "사용 가능";
};

type ShopItem = {
  mbti: string;
  trait: string;
  name: string;
  description: string;
  speciesId?: MalangSpeciesId;
};

type BackgroundOption = {
  id: string;
  name: string;
  value: string;
};

const HAPTIC_NOTICE_HIDE_DATE_KEY = "mallangkong:haptic-notice-hide-date";
const BACKGROUND_KEY = "mallangkong:background";
const ACTIVE_SPECIES_KEY = "mallangkong:active-species";
const UPDATE_NOTICE_DISMISSED_KEY = "mallangkong:first-guide:controls-v1";

const menuItems: MenuItem[] = [
  { id: "collection", title: "보관함", description: "내 콩떡이 보기", status: "사용 가능" },
  { id: "shop", title: "도감", description: "모든 콩떡이", status: "사용 가능" },
  { id: "progress", title: "달성도", description: "미션과 해금 진행", status: "사용 가능" },
  { id: "settings", title: "설정", description: "진동과 배경", status: "사용 가능" }
];

const RECOMMENDED_BACKGROUND: Record<MalangSpeciesId, string> = {
  potato: "potatoField",
  peach: "peachOrchard",
  beachBall: "sea",
  saltBread: "meadow",
  custard: "bakery",
  soap: "sauna",
  waterMochi: "japan",
  cloud: "sky",
  greenApple: "gyozaKitchen",
  cottonCandy: "hotteokStall",
  chocolateIceCream: "bearAurora",
  donut: "kittyRoom",
  crystalBall: "fryingPanKitchen",
  rocket: "launchPad",
  fullMoon: "moonNight",
  clock: "clockWorkshop",
};

const backgroundOptions: BackgroundOption[] = [
  { id: "basic", name: "콩떡마을", value: "linear-gradient(135deg, #fff8f0 0%, #f4d6bf 52%, #ddeee4 100%)" },
  { id: "space", name: "우주", value: "linear-gradient(180deg, #17192d 0%, #2d2a59 48%, #70517b 100%)" },
  { id: "meadow", name: "메론밭", value: "linear-gradient(180deg, #dff7ff 0%, #f8fff1 46%, #a9dc88 47%, #6fbf67 100%)" },
  { id: "sea", name: "바다", value: "linear-gradient(180deg, #dff8ff 0%, #a9e3f3 42%, #59b7db 43%, #2479b9 100%)" },
  { id: "potatoField", name: "감자밭", value: "linear-gradient(180deg, #cfeaf5 0%, #eef2c9 42%, #c9a86a 43%, #8a6a3f 100%)" },
  { id: "peachOrchard", name: "복숭아밭", value: "linear-gradient(180deg, #bfe6f7 0%, #ffe8d8 45%, #8fbd69 100%)" },
  { id: "bakery", name: "빵집", value: "linear-gradient(180deg, #ffe8b7, #c48142)" },
  { id: "sauna", name: "거품 목욕탕", value: "linear-gradient(180deg, #e8fff9, #efc49d)" },
  { id: "japan", name: "정원 개울", value: "linear-gradient(180deg, #dff6ff, #9cc49b)" },
  { id: "sky", name: "하늘", value: "linear-gradient(180deg, #5da8f4, #dff5ff)" },
  { id: "donutShop", name: "도넛가게", value: "linear-gradient(180deg, #ffd8c3, #db8c69)" },
  { id: "outdoorPool", name: "야외수영장", value: "linear-gradient(180deg, #6bdcf3, #fff1cf)" },
  { id: "amusementPark", name: "놀이동산", value: "linear-gradient(180deg, #f6c9ee, #bcd8ff)" },
  { id: "gyozaKitchen", name: "따끈한 만두 가게", value: "linear-gradient(180deg, #f5c879, #9b542e)" },
  { id: "bearAurora", name: "곰돌이 오로라", value: "linear-gradient(180deg, #657bdd, #dff6ff)" },
  { id: "kittyRoom", name: "야옹이 방", value: "linear-gradient(180deg, #ffd9af, #f6edc9)" },
  { id: "fryingPanKitchen", name: "아침 주방", value: "linear-gradient(180deg, #f5d79c, #4b3a31)" },
  { id: "hotteokStall", name: "달콤한 꿀호떡 가게", value: "linear-gradient(180deg, #f3ba5e, #713716)" },
  { id: "crystalSanctum", name: "새벽 토스트 주방", value: "linear-gradient(180deg, #f9dfbf, #d6a66d)" },
  { id: "launchPad", name: "발사대", value: "linear-gradient(180deg, #152748 0%, #5688ae 58%, #344356 59%, #151b25 100%)" },
  { id: "moonNight", name: "달밤", value: "radial-gradient(circle at 70% 18%, #fff4bf 0 7%, #40558b 8%, #172444 58%, #0c132b 100%)" },
  { id: "clockWorkshop", name: "시계 공방", value: "linear-gradient(135deg, #f7e5bd 0%, #b98c5c 52%, #574332 100%)" },
  { id: "restroom", name: "화장실", value: "linear-gradient(180deg, #eafff2 0%, #eafff2 58%, #bfe8cf 59%, #8fbfa2 100%)" },
];

const shopItems: ShopItem[] = [
  { mbti: "INTP", trait: "말랑", name: "감자콩떡이", description: "궁리하기 좋아하는 INTP, 말랑말랑한 감자콩떡이예요.", speciesId: "potato" },
  { mbti: "ENTP", trait: "메롱", name: "메론빵콩떡이", description: "장난꾸러기 ENTP, 당기면 메롱해요.", speciesId: "saltBread" },
  { mbti: "ENFP", trait: "탱글", name: "비치볼콩떡이", description: "신나는 ENFP, 탱글탱글 튀어 올라요.", speciesId: "beachBall" },
  { mbti: "INFP", trait: "하트", name: "복숭아콩떡이", description: "감성적인 INFP, 만질수록 하트가 피어나요.", speciesId: "peach" },
  { mbti: "INFJ", trait: "복원", name: "계란후라이콩떡이", description: "따뜻한 INFJ, 눌려도 빠르게 복원돼요.", speciesId: "crystalBall" },
  { mbti: "ESFP", trait: "포근", name: "곰돌이콩떡이", description: "활발한 ESFP, 포근포근한 곰돌이랑 놀아요.", speciesId: "chocolateIceCream" },
  { mbti: "ESFJ", trait: "야옹", name: "야옹이콩떡이", description: "다정한 ESFJ, 야옹이랑 놀아주세요.", speciesId: "donut" },
  { mbti: "ENFJ", trait: "거품", name: "비누콩떡이", description: "응원하는 ENFJ, 꾹 모으면 거품이 나와요.", speciesId: "soap" },
  { mbti: "ENTJ", trait: "로켓", name: "로켓콩떡이", description: "추진력 강한 ENTJ, 충전하면 발사돼요.", speciesId: "rocket" },
  { mbti: "ISFP", trait: "토끼", name: "달토끼콩떡이", description: "자유로운 ISFP, 움직이면 토끼가 나와요.", speciesId: "fullMoon" },
  { mbti: "ISTP", trait: "출렁", name: "물방울콩떡이", description: "실용적인 ISTP, 손끝을 따라 출렁여요.", speciesId: "waterMochi" },
  { mbti: "ESTP", trait: "회전", name: "군만두콩떡이", description: "행동파 ESTP, 던지고 돌릴수록 빨라져요.", speciesId: "greenApple" },
  { mbti: "ISTJ", trait: "크림", name: "슈크림콩떡이", description: "꼼꼼한 ISTJ, 꾹 누르면 크림이 나와요.", speciesId: "custard" },
  { mbti: "ISFJ", trait: "쫀득", name: "꿀호떡콩떡이", description: "포근한 ISFJ, 따끈하고 쫀득한 꿀호떡이에요.", speciesId: "cottonCandy" },
  { mbti: "INTJ", trait: "피젯", name: "구름콩떡이", description: "집중하는 INTJ, 빠르게 돌리면 바람이 불어요.", speciesId: "cloud" },
  { mbti: "ESTJ", trait: "알람", name: "시계콩떡이", description: "정확한 ESTJ, 누르거나 당기면 알람이 울려요.", speciesId: "clock" },
];

const DEFAULT_BACKGROUND_ID = "potatoField";
const MBTI_GROUP_ORDER = ["IN", "EN", "IS", "ES"];

function sortShopItems(items: ShopItem[], sort: ItemSort) {
  return [...items].sort((a, b) => {
    if (sort === "name") return a.name.localeCompare(b.name, "ko");
    const groupDifference = MBTI_GROUP_ORDER.indexOf(a.mbti.slice(0, 2)) - MBTI_GROUP_ORDER.indexOf(b.mbti.slice(0, 2));
    return groupDifference || a.mbti.localeCompare(b.mbti) || a.name.localeCompare(b.name, "ko");
  });
}

function readStoredBackground() {
  const stored = safeStorageGet(BACKGROUND_KEY);
  return backgroundOptions.some((option) => option.id === stored) ? (stored as string) : DEFAULT_BACKGROUND_ID;
}

function readStoredActiveSpecies(): MalangSpeciesId {
  const stored = safeStorageGet(ACTIVE_SPECIES_KEY) as MalangSpeciesId | null;
  const owned = loadOwnedSpecies();
  if (stored && stored in MALANG_SPECIES && (owned.includes(stored) || getActiveRental()?.speciesId === stored)) {
    return stored;
  }
  return owned[0] ?? DEFAULT_SPECIES_ID;
}

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<MenuSection | null>(null);
  const [hapticsOn, setHapticsOn] = useState(() => getHapticsEnabled());
  const [soundsOn, setSoundsOn] = useState(() => getSoundEnabled());
  const [musicOn, setMusicOn] = useState(() => getMusicEnabled());
  const [progressChipOn, setProgressChipOn] = useState(() => safeStorageGet("mallangkong:progressChip") !== "off");
  const [hapticNoticeOpen, setHapticNoticeOpen] = useState(false);
  const [updateNoticeOpen, setUpdateNoticeOpen] = useState(() =>
    safeStorageGet(UPDATE_NOTICE_DISMISSED_KEY) !== "true"
  );
  const [previewItem, setPreviewItem] = useState<ShopItem | null>(null);
  const [itemSort, setItemSort] = useState<ItemSort>("mbti");
  const [backgroundId, setBackgroundId] = useState(readStoredBackground);
  const [activeSpeciesId, setActiveSpeciesId] = useState<MalangSpeciesId>(readStoredActiveSpecies);
  const [bgSuggestion, setBgSuggestion] = useState<{ speciesId: MalangSpeciesId; backgroundId: string } | null>(null);
  // 해금 스토리 영상: 릴스처럼 찾아오는 영상 + 스킵, 도감에서 다시보기 가능
  const [storySpeciesId, setStorySpeciesId] = useState<MalangSpeciesId | null>(null);
  const [storyEnded, setStoryEnded] = useState(false);
  const [affectionIntroOpen, setAffectionIntroOpen] = useState(false);
  const [adLoadingSpeciesId, setAdLoadingSpeciesId] = useState<MalangSpeciesId | null>(null);
  // 앱인토스 정책: 광고 제한(1005) 상태에서는 광고 버튼을 숨긴다.
  const [adRestricted, setAdRestricted] = useState(() => adsBridge.isRestricted());
  const [adReady, setAdReady] = useState(() => adsBridge.isReady());
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [adNotice, setAdNotice] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [notificationOn, setNotificationOn] = useState(() => getNotificationConsent());
  const [notificationNotice, setNotificationNotice] = useState<string | null>(null);
  const [rewardBurst, setRewardBurst] = useState(0);
  const [mainToast, setMainToast] = useState<string | null>(null);
  const background =
    backgroundOptions.find((option) => option.id === backgroundId) ??
    backgroundOptions.find((option) => option.id === DEFAULT_BACKGROUND_ID) ??
    backgroundOptions[0];
  const {
    ownedSpecies,
    progressMap,
    focusSpecies,
    daily,
    rental,
    justUnlocked,
    completedMissionTitles,
    starCandy,
    starToast,
    needsStarterChoice,
    nextUnlockTarget,
    registerAffectionTick,
    chooseStarterSpecies,
    selectFocusSpecies,
    grantAdBoost,
    refreshRental,
    grantRental,
    dismissUnlockAnnouncement,
    dismissMissionToast,
    dismissStarToast,
    equipTitle,
    claimStamp
  } = useMalangProgress();

  useEffect(() => {
    refreshRental();
  }, [refreshRental]);

  // 마지막으로 만진 캐릭터를 저장해 재방문 시 그대로 이어서 만난다.
  useEffect(() => {
    safeStorageSet(ACTIVE_SPECIES_KEY, activeSpeciesId);
  }, [activeSpeciesId]);

  useEffect(() => {
    if (completedMissionTitles.length === 0) return;
    const timer = window.setTimeout(() => dismissMissionToast(), 4200);
    return () => window.clearTimeout(timer);
  }, [completedMissionTitles, dismissMissionToast]);

  useEffect(() => {
    if (!mainToast) return;
    const timer = window.setTimeout(() => setMainToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [mainToast]);

  // 앱인토스 규정: 인앱 광고는 미리 로드해 둔다.
  useEffect(() => {
    const timer = window.setTimeout(() => adsBridge.preload(), 1200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => adsBridge.subscribeRestricted(setAdRestricted), []);
  useEffect(() => adsBridge.subscribeReady(setAdReady), []);

  // BGM/ambience start on the first touch even when the effects toggle
  // is off (the two toggles are independent).
  useEffect(() => {
    const unlockAudio = () => { void soundEngine.unlock().catch(() => undefined); };
    window.addEventListener("pointerdown", unlockAudio, { once: true, passive: true });
    return () => window.removeEventListener("pointerdown", unlockAudio);
  }, []);

  // Preload the current and recommended backgrounds while idle so switching
  // paints instantly instead of decoding on tap.
  useEffect(() => {
    preloadBackgroundsWhenIdle([backgroundId, RECOMMENDED_BACKGROUND[activeSpeciesId]]);
  }, [backgroundId, activeSpeciesId]);

  // Background ambience follows the scene: waves / birds / crickets / room tone.
  useEffect(() => {
    const ambienceByBackground: Record<string, AmbienceKind> = {
      sea: "sea", outdoorPool: "sea",
      meadow: "forest", potatoField: "forest", peachOrchard: "forest", japan: "forest", amusementPark: "forest",
      space: "night", moonNight: "night", bearAurora: "night", launchPad: "night",
    };
    soundEngine.setAmbience(ambienceByBackground[backgroundId] ?? "indoor");
  }, [backgroundId]);

  const celebrate = (kind: "unlock" | "mission" | "boost") => {
    soundEngine.playReward(kind);
    platformBridge.haptic?.(kind === "unlock" ? "heavy" : "medium");
    setRewardBurst((value) => value + 1);
  };

  useEffect(() => {
    if (justUnlocked) celebrate("unlock");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [justUnlocked]);

  useEffect(() => {
    if (completedMissionTitles.length > 0) celebrate("mission");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completedMissionTitles]);

  useEffect(() => {
    if (!rental) return;
    setNow(Date.now());
    const id = window.setInterval(() => {
      setNow(Date.now());
      refreshRental();
    }, 1_000);
    return () => window.clearInterval(id);
  }, [rental, refreshRental]);

  const focusPercent = focusSpecies ? Math.floor(progressMap[focusSpecies] ?? 0) : 0;
  const prevFocusRef = useRef<{ species: MalangSpeciesId | null; percent: number }>({ species: null, percent: 0 });
  const [percentGain, setPercentGain] = useState<{ id: number; amount: number } | null>(null);
  useEffect(() => {
    const prev = prevFocusRef.current;
    if (prev.species === focusSpecies && focusPercent > prev.percent) {
      setPercentGain({ id: Date.now(), amount: focusPercent - prev.percent });
      const timer = window.setTimeout(() => setPercentGain(null), 1600);
      prevFocusRef.current = { species: focusSpecies, percent: focusPercent };
      return () => window.clearTimeout(timer);
    }
    prevFocusRef.current = { species: focusSpecies, percent: focusPercent };
  }, [focusSpecies, focusPercent]);

  // 별사탕 알림은 X를 누르지 않아도 자동으로 사라진다.
  useEffect(() => {
    if (!starToast) return;
    const timer = window.setTimeout(() => dismissStarToast(), 3500);
    return () => window.clearTimeout(timer);
  }, [starToast, dismissStarToast]);

  const rentalRemainingMs = rental ? Math.max(0, rental.expiresAt - now) : 0;
  const rentalRemainingLabel = (() => {
    const totalSeconds = Math.ceil(rentalRemainingMs / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return minutes + ":" + String(seconds).padStart(2, "0");
  })();

  useEffect(() => {
    const stillUsable = ownedSpecies.includes(activeSpeciesId) || rental?.speciesId === activeSpeciesId;
    if (!stillUsable && ownedSpecies.length > 0) setActiveSpeciesId(ownedSpecies[0]);
  }, [ownedSpecies, rental, activeSpeciesId]);

  const closeHapticNotice = (hideToday = false) => {
    if (hideToday) {
      const today = new Date().toISOString().slice(0, 10);
      safeStorageSet(HAPTIC_NOTICE_HIDE_DATE_KEY, today);
    }
    setHapticNoticeOpen(false);
  };

  const closeUpdateNotice = (_neverShowAgain = false) => {
    safeStorageSet(UPDATE_NOTICE_DISMISSED_KEY, "true");
    setUpdateNoticeOpen(false);
  };

  const playSoftTap = () => {
    platformBridge.haptic?.("soft");
    soundEngine.play("touch", { intensity: 0.28, speciesId: activeSpeciesId });
  };

  const openMenu = () => {
    playSoftTap();
    refreshRental();
    setActiveSection(null);
    setMenuOpen(true);
  };

  const closeAffectionIntro = () => {
    playSoftTap();
    markAffectionIntroSeen();
    setAffectionIntroOpen(false);
  };

  const getItemStatus = (item: ShopItem): "owned" | "rented" | "locked" => {
    if (!item.speciesId) return "locked";
    if (ownedSpecies.includes(item.speciesId)) return "owned";
    if (rental?.speciesId === item.speciesId) return "rented";
    return "locked";
  };

  const collectionItems = shopItems.filter((item) => item.speciesId && getItemStatus(item) !== "locked");
  const sortByOwnership = (items: ShopItem[]) => [...items].sort((a, b) => {
    const statusRank = (item: ShopItem) => getItemStatus(item) === "owned" ? 0 : getItemStatus(item) === "rented" ? 1 : 2;
    const rankDifference = statusRank(a) - statusRank(b);
    if (rankDifference) return rankDifference;
    const ownedDifference = (a.speciesId ? ownedSpecies.indexOf(a.speciesId) : -1) - (b.speciesId ? ownedSpecies.indexOf(b.speciesId) : -1);
    return ownedDifference || a.name.localeCompare(b.name, "ko");
  });
  const sortedCollectionItems = itemSort === "owned" ? sortByOwnership(collectionItems) : sortShopItems(collectionItems, itemSort);
  const sortedShopItems = itemSort === "owned" ? sortByOwnership(shopItems) : sortShopItems(shopItems, itemSort);

  const handleWatchAd = (item: ShopItem) => {
    if (adLoadingSpeciesId) return;
    if (!adReady) { setAdNotice("광고를 준비하고 있어요. 잠시 후 다시 시도해 주세요."); adsBridge.preload(); return; }
    if (rental && item.speciesId && rental.speciesId !== item.speciesId) { setAdNotice("지금 체험 중인 친구의 남은 시간을 먼저 즐겨 주세요."); return; }
    if (rental && item.speciesId === rental.speciesId) { setAdNotice("이미 체험 중이에요. 남은 시간 동안 놀아 주세요."); return; }
    if ((daily.adTrials ?? 0) >= 3) { setAdNotice("오늘 광고 체험은 다 썼어요. 미션과 놀이로도 만날 수 있어요."); return; }
    playSoftTap();
    if (!item.speciesId) {
      openPreviewInfo(item);
      return;
    }
    const speciesId = item.speciesId;
    setAdNotice(null);
    setAdLoadingSpeciesId(speciesId);
    adsBridge.requestRewardedAd((result: RewardAdResult) => {
      setAdLoadingSpeciesId(null);
      if (result === "earned") {
        if (!grantRental(speciesId)) { setAdNotice("오늘 광고 체험은 다 썼어요."); return; }
        celebrate("boost");
        // 체험 시간이 메뉴 안에서 녹지 않게 바로 그 콩떡이로 전환한다.
        setActiveSpeciesId(speciesId);
        setMenuOpen(false);
        setActiveSection(null);
        setMainToast(`체험 시작! 5분 동안 놀아주면 ${MALANG_SPECIES[speciesId].displayName} 달성도가 올라가요.`);
      } else if (result === "no-reward") {
        setAdNotice("광고를 끝까지 보지 않아 체험이 시작되지 않았어요.");
      } else if (result === "unsupported") {
        setAdNotice("지금은 광고 체험을 이용할 수 없어요. 잠시 후 다시 시도해 주세요.");
      } else {
        setAdNotice("광고를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
    });
  };

  const handleAdBoost = (speciesId: MalangSpeciesId) => {
    if (adLoadingSpeciesId) return;
    if (!adReady) { setAdNotice("광고를 준비하고 있어요. 잠시 후 다시 시도해 주세요."); adsBridge.preload(); return; }
    if ((progressMap[speciesId] ?? 0) > 50) setAdNotice("달성도가 거의 다 찼어요. 광고 부스트 일부가 넘칠 수 있어요.");
    playSoftTap();
    setAdNotice(null);
    setAdLoadingSpeciesId(speciesId);
    adsBridge.requestRewardedAd((result: RewardAdResult) => {
      setAdLoadingSpeciesId(null);
      if (result === "earned") {
        const granted = grantAdBoost(speciesId);
        if (granted) celebrate("boost");
        setAdNotice(granted
          ? `광고 시청 완료! ${MALANG_SPECIES[speciesId].displayName} 달성도 +${AD_BOOST_PERCENT}%`
          : "오늘은 이 콩떡이 광고 부스트를 다 썼어요. 미션으로 채워보세요.");
      } else if (result === "no-reward") {
        setAdNotice("광고를 끝까지 보지 않아 달성도가 오르지 않았어요.");
      } else if (result === "unsupported") {
        setAdNotice("지금은 광고 부스트를 이용할 수 없어요. 미션과 놀이로도 해금할 수 있어요.");
      } else {
        setAdNotice("광고를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
    });
  };

  const closeMenu = () => {
    playSoftTap();
    setMenuOpen(false);
    setActiveSection(null);
  };


  const selectSection = (section: MenuSection) => {
    playSoftTap();
    setActiveSection(section);
  };

  const returnToMenu = () => {
    playSoftTap();
    setActiveSection(null);
  };

  const toggleHaptics = () => {
    playSoftTap();
    const next = !hapticsOn;
    setHapticsOn(next);
    setHapticsEnabled(next);
    if (next) platformBridge.haptic?.("medium");
  };

  const toggleSounds = () => {
    const next = !soundsOn;
    setSoundsOn(next);
    setSoundEnabled(next);
    if (next) {
      void soundEngine.unlock().then(() => soundEngine.play("touch", { intensity: 0.42, speciesId: activeSpeciesId }));
    }
  };

  const toggleProgressChip = () => {
    playSoftTap();
    const next = !progressChipOn;
    setProgressChipOn(next);
    try { window.localStorage.setItem("mallangkong:progressChip", next ? "on" : "off"); } catch {}
  };

  const toggleMusic = () => {
    const next = !musicOn;
    setMusicOn(next);
    setMusicEnabled(next);
    if (next) void soundEngine.unlock().catch(() => undefined);
  };

  const toggleNotification = () => {
    playSoftTap();
    if (notificationOn) {
      setNotificationNotice("알림 해제는 토스 앱 전체 탭 > 설정 > 알림 > 서비스별 알림에서 할 수 있어요.");
      return;
    }
    requestNotificationConsent((result) => {
      if (result === "agreed" || result === "already") {
        setNotificationOn(true);
        setNotificationNotice("알림 받기에 동의했어요. 콩떡이 소식을 기능성 알림으로 보내드릴게요.");
      } else if (result === "rejected") {
        setNotificationNotice("알림을 받지 않기로 했어요. 언제든 설정에서 다시 켤 수 있어요.");
      } else if (result === "not-configured") {
        setNotificationNotice("알림 기능은 준비 중이에요. 곧 콩떡이 소식을 보내드릴 수 있게 할게요.");
      } else {
        setNotificationNotice("이 환경에서는 알림 동의를 할 수 없어요. 토스 앱에서 다시 시도해 주세요.");
      }
    });
  };

  const chooseBackground = (id: string) => {
    playSoftTap();
    setBackgroundId(id);
    safeStorageSet(BACKGROUND_KEY, id);
  };

  const openStory = (speciesId: MalangSpeciesId) => {
    playSoftTap();
    setStoryEnded(false);
    setStorySpeciesId(speciesId);
  };

  const closeStory = () => {
    playSoftTap();
    setStorySpeciesId(null);
    setStoryEnded(false);
  };

  useEffect(() => {
    if (justUnlocked) setStoryEnded(false);
  }, [justUnlocked]);

  const selectSpecies = (speciesId: MalangSpeciesId) => {
    playSoftTap();
    setActiveSpeciesId(speciesId);
    closeMenu();
    const recommendedBackgroundId = RECOMMENDED_BACKGROUND[speciesId];
    if (recommendedBackgroundId !== backgroundId) {
      setBgSuggestion({ speciesId, backgroundId: recommendedBackgroundId });
    }
  };

  const acceptBgSuggestion = () => {
    playSoftTap();
    if (bgSuggestion) chooseBackground(bgSuggestion.backgroundId);
    setBgSuggestion(null);
  };

  const dismissBgSuggestion = () => {
    playSoftTap();
    setBgSuggestion(null);
  };

  const openPreviewInfo = (item: ShopItem) => {
    playSoftTap();
    setPreviewItem(item);
  };

  const closePreviewInfo = () => {
    playSoftTap();
    setPreviewItem(null);
  };

  // 모달 큐: 한 번에 하나만 보여주고, 닫으면 다음 안내가 이어서 뜬다.
  const activeModal = needsStarterChoice
    ? "starter"
    : justUnlocked
      ? "unlock"
      : storySpeciesId
        ? "story"
      : updateNoticeOpen
        ? "update"
        : affectionIntroOpen
          ? "affection"
          : hapticNoticeOpen
            ? "haptic"
            : previewItem
              ? "preview"
              : bgSuggestion
                ? "bg"
                : null;

  // Modal focus trap: move focus into the dialog when it opens and keep
  // Tab cycling inside it, so keyboard users cannot operate the canvas
  // or menu behind the modal. Focus returns to the previous element on
  // close.
  useEffect(() => {
    if (!activeModal) return;
    const dialog = document.querySelector<HTMLElement>("[role='dialog']");
    if (!dialog) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const focusables = () =>
      Array.from(dialog.querySelectorAll<HTMLElement>("button:not([disabled]), [href], input, summary, [tabindex]:not([tabindex='-1'])"))
        .filter((element) => element.offsetParent !== null);
    const initial = focusables()[0];
    initial?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) { event.preventDefault(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      } else if (!dialog.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      previouslyFocused?.focus?.();
    };
  }, [activeModal]);

  const activeTitle = activeSection === "collection" ? "보관함" : activeSection === "shop" ? "도감" : activeSection === "progress" ? "달성도" : activeSection === "settings" ? "설정" : "메뉴";

  return (
    <main className="softbody-app" data-background={background.id} style={{ "--softbody-bg": background.value } as CSSProperties}>
      <div
        className={BACKGROUND_IMAGES[background.id] ? "background-scene painted" : "background-scene"}
        aria-hidden="true"
        style={BACKGROUND_IMAGES[background.id] ? { backgroundImage: `url(${BACKGROUND_IMAGES[background.id]})`, backgroundPosition: "center", backgroundSize: "cover", backgroundRepeat: "no-repeat" } : undefined}
      >
        <span className="space-moon" />
        <span className="space-star star-a" />
        <span className="space-star star-b" />
        <span className="space-star star-c" />
        <span className="space-rocket" />
        <span className="space-shooting-star" />
        <span className="meadow-cloud cloud-a" />
        <span className="meadow-cloud cloud-b" />
        <span className="meadow-ridge" />
        <span className="meadow-tree tree-a" />
        <span className="meadow-tree tree-b" />
        <span className="meadow-tree tree-c" />
        <span className="meadow-tree tree-d" />
        <span className="meadow-hill hill-a" />
        <span className="meadow-hill hill-b" />
        <span className="meadow-grass grass-a" />
        <span className="meadow-grass grass-b" />
        <span className="meadow-grass grass-c" />
        <span className="sea-sun" />
        <span className="sea-sailboat" />
        <span className="sea-wave wave-a" />
        <span className="sea-wave wave-b" />
        <span className="sea-wave wave-c" />
        <span className="sea-shoreline" />
        <span className="sea-shell shell-a" />
        <span className="sea-shell shell-b" />
        <span className="sea-sparkle sparkle-a" />
        <span className="sea-sparkle sparkle-b" />
      </div>
      <MalangCharacter3D
        key={activeSpeciesId}
        speciesId={activeSpeciesId}
        onAffectionTick={(deltaMs) => registerAffectionTick(deltaMs, activeSpeciesId)}
        paused={menuOpen || activeModal !== null}
      />
      <TouchEffects speciesId={activeSpeciesId} />
      {activeModal === "starter" && (
        <div className="starter-choice-backdrop" role="dialog" aria-modal="true" aria-label="나만의 콩떡이 고르기">
          <section className="starter-choice">
            <span className="update-notice-kicker">처음 오셨나요?</span>
            <strong>나만의 콩떡이를 골라보세요</strong>
            <p>한 친구를 골라 함께 시작해요. 다른 콩떡이는 미션과 달성도로 만날 수 있어요.</p>
            <div className="starter-choice-grid">
              {STARTER_CHOICES.map((speciesId) => {
                const item = shopItems.find((entry) => entry.speciesId === speciesId);
                return (
                  <button type="button" key={speciesId} onClick={() => { playSoftTap(); chooseStarterSpecies(speciesId); setActiveSpeciesId(speciesId); }}>
                    <SpeciesThumbnail speciesId={speciesId} className="starter-thumbnail" />
                    <span className="mbti-tag">{item?.mbti}</span>
                    <strong>{MALANG_SPECIES[speciesId].displayName}</strong>
                    <span>{item?.description}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}
      {rewardBurst > 0 && (
        <div className="reward-burst" key={rewardBurst} aria-hidden="true">
          {Array.from({ length: 14 }, (_, i) => (
            <span key={i} style={{ "--burst-angle": `${(360 / 14) * i}deg`, "--burst-delay": `${(i % 5) * 28}ms` } as CSSProperties} />
          ))}
        </div>
      )}
      {completedMissionTitles.length > 0 && (
        <div className="mission-toast" role="status" aria-live="polite">
          <span>미션 완료! {completedMissionTitles.join(", ")}{focusSpecies ? ` · ${MALANG_SPECIES[focusSpecies].displayName} 달성도가 올랐어요.` : " 달성도가 올랐어요."}</span>
          <button type="button" onClick={dismissMissionToast} aria-label="미션 알림 닫기">×</button>
        </div>
      )}
      {starToast && completedMissionTitles.length === 0 && !activeModal && (
        <div className="mission-toast star-toast" role="status" aria-live="polite">
          <span>{starToast}</span>
          <button type="button" onClick={dismissStarToast} aria-label="별사탕 알림 닫기">×</button>
        </div>
      )}
      {activeModal === "update" && (
        <div className="update-notice-backdrop" role="dialog" aria-modal="true" aria-label="콩떡이 이용 안내">
          <section className="update-notice">
            <span className="update-notice-kicker">처음 오셨나요?</span>
            <strong>콩떡이 바꾸기와 놀기</strong>
            <div className="first-guide-section">
              <b>콩떡이 바꾸기</b>
              <ol>
                <li><span>1</span>아래 <em>보관함</em> 누르기</li>
                <li><span>2</span><em>보관함</em>에서 원하는 콩떡이 고르기</li>
                <li><span>3</span><em>이 콩떡이 만지기</em> 누르기</li>
              </ol>
            </div>
            <div className="first-guide-section">
              <b>콩떡이랑 놀기</b>
              <div className="gesture-guide">
                <span>☝️ <b>꾹 누르기</b></span>
                <span>↕️ <b>잡고 늘이기</b></span>
                <span>💨 <b>당겼다 놓아 튕기기</b></span>
                <span>🔄 <b>두 손가락으로 돌리기</b></span>
              </div>
            </div>
            <div className="update-notice-actions">
              <button type="button" onClick={() => { playSoftTap(); closeUpdateNotice(false); }}>알겠어요</button>
              <button type="button" onClick={() => { playSoftTap(); closeUpdateNotice(true); }}>다시 보지 않기</button>
            </div>
          </section>
        </div>
      )}
      {rental && (
        <div className={rentalRemainingMs < 60_000 ? "rental-timer urgent" : "rental-timer"} role="timer" aria-label={"체험 남은 시간 " + rentalRemainingLabel}>
          <span>체험 중 · {MALANG_SPECIES[rental.speciesId].displayName}</span>
          <strong>{rentalRemainingLabel}</strong>
          <span className="rental-timer-bar" aria-hidden="true">
            <span style={{ width: Math.min(100, (rentalRemainingMs / (5 * 60_000)) * 100) + "%" }} />
          </span>
        </div>
      )}
      {activeModal === "haptic" && (
        <div className="haptic-notice-backdrop" role="dialog" aria-modal="true" aria-label="진동 안내">
          <section className="haptic-notice">
            <strong>진동을 켜면 콩떡이가 더 잘 느껴져요</strong>
            <span>콩떡이를 누르고 당길 때 손끝에 말랑한 반응이 와요.</span>
            <div className="haptic-guide">
              <p><b>iPhone</b> 설정 앱에서 사운드 및 햅틱을 열고 시스템 햅틱을 켜주세요.</p>
              <p><b>Android</b> 설정 앱에서 진동 또는 햅틱 반응을 켜주세요.</p>
            </div>
            <div className="haptic-notice-actions">
              <button type="button" onClick={() => { playSoftTap(); closeHapticNotice(); }}>닫기</button>
              <button type="button" onClick={() => { playSoftTap(); closeHapticNotice(true); }}>오늘 하루 안 보기</button>
            </div>
          </section>
        </div>
      )}
      {activeModal === "preview" && previewItem && (
        <div className="preview-info-backdrop" role="dialog" aria-modal="true" aria-label="광고 체험 안내">
          <section className="preview-info">
            {previewItem.speciesId && <SpeciesThumbnail speciesId={previewItem.speciesId} className="modal-thumbnail" />}
            <strong>{previewItem.name} 광고 체험</strong>
            <span>광고를 끝까지 보면 5분 동안 미리 만져볼 수 있어요. 체험 중 놀아준 만큼 이 친구의 달성도가 올라가요.</span>
            <p>달성도를 채우면 광고 없이도 만날 수 있어요.</p>
            <button type="button" onClick={closePreviewInfo}>알겠어요</button>
          </section>
        </div>
      )}
      {activeModal === "bg" && bgSuggestion && (
        <div className="bg-suggestion-backdrop" role="dialog" aria-modal="true" aria-label="추천 배경 안내">
          <section className="bg-suggestion">
            <strong>{shopItems.find((item) => item.speciesId === bgSuggestion.speciesId)?.name}에게 어울리는 배경으로 바꿀까요?</strong>
            <span>{backgroundOptions.find((option) => option.id === bgSuggestion.backgroundId)?.name} 배경을 추천해요.</span>
            <div className="bg-suggestion-actions">
              <button type="button" onClick={dismissBgSuggestion}>괜찮아요</button>
              <button type="button" onClick={acceptBgSuggestion}>배경 바꾸기</button>
            </div>
          </section>
        </div>
      )}
      {activeModal === "affection" && (
        <div className="affection-intro-backdrop" role="dialog" aria-modal="true" aria-label="친밀도 안내">
          <section className="affection-intro">
            <strong>달성도가 자라나요</strong>
            <span>콩떡이를 만지는 동안 집중 중인 친구의 달성도가 올라가요. 오늘의 미션과 진행률은 아래 달성도 탭에서 볼 수 있어요.</span>
            <button type="button" onClick={closeAffectionIntro}>알겠어요</button>
          </section>
        </div>
      )}
      {activeModal === "unlock" && justUnlocked && (
        <div className="unlock-announcement-backdrop" role="dialog" aria-modal="true" aria-label="새로운 콩떡이 이야기">
          <section className="unlock-announcement story-modal">
            <button type="button" className="story-skip" onClick={() => { playSoftTap(); dismissUnlockAnnouncement(); }} aria-label="영상 닫기">✕ 닫기</button>
            <UnlockVideo speciesId={justUnlocked} onEnded={() => setStoryEnded(true)} />
            <span className="story-kicker">새로운 말랑이가 나타났어요!</span>
            <strong>{MALANG_SPECIES[justUnlocked].displayName} · {SPECIES_STORIES[justUnlocked].title}</strong>
            <span className="story-role">{SPECIES_STORIES[justUnlocked].role} · 추천 배경 {backgroundOptions.find((option) => option.id === RECOMMENDED_BACKGROUND[justUnlocked])?.name}</span>
            {storyEnded && (
              <blockquote className="story-quote">“{SPECIES_STORIES[justUnlocked].quote}”</blockquote>
            )}
            <div className="unlock-announcement-actions">
              {storyEnded && (
                <>
                  <button type="button" onClick={() => { playSoftTap(); dismissUnlockAnnouncement(); }}>알겠어요</button>
                  <button
                    type="button"
                    onClick={() => {
                      playSoftTap();
                      setActiveSpeciesId(justUnlocked);
                      chooseBackground(RECOMMENDED_BACKGROUND[justUnlocked]);
                      closeMenu();
                      dismissUnlockAnnouncement();
                    }}
                  >
                    추천 배경에서 지금 만나기
                  </button>
                </>
              )}
            </div>
          </section>
        </div>
      )}
      {activeModal === "story" && storySpeciesId && (
        <div className="unlock-announcement-backdrop" role="dialog" aria-modal="true" aria-label="콩떡이 이야기 다시보기">
          <section className="unlock-announcement story-modal">
            <button type="button" className="story-skip" onClick={closeStory} aria-label="영상 닫기">✕ 닫기</button>
            <UnlockVideo speciesId={storySpeciesId} onEnded={() => setStoryEnded(true)} />
            <span className="story-kicker">이야기 다시보기</span>
            <strong>{MALANG_SPECIES[storySpeciesId].displayName} · {SPECIES_STORIES[storySpeciesId].title}</strong>
            <span className="story-role">{SPECIES_STORIES[storySpeciesId].role} · 추천 배경 {backgroundOptions.find((option) => option.id === RECOMMENDED_BACKGROUND[storySpeciesId])?.name}</span>
            {storyEnded && (
              <blockquote className="story-quote">“{SPECIES_STORIES[storySpeciesId].quote}”</blockquote>
            )}
            <div className="unlock-announcement-actions">
              {storyEnded && (
                <button type="button" onClick={closeStory}>닫기</button>
              )}
            </div>
          </section>
        </div>
      )}
      {progressChipOn && !menuOpen && focusSpecies && !needsStarterChoice && (
        <button
          type="button"
          className="progress-chip"
          aria-label={`${MALANG_SPECIES[focusSpecies].displayName} 달성도 ${focusPercent}%, 달성도 탭 열기`}
          onClick={() => { openMenu(); setActiveSection("progress"); }}
        >
          <SpeciesThumbnail speciesId={focusSpecies} className="progress-chip-thumbnail" />
          <span className="progress-chip-copy">
            <span>{MALANG_SPECIES[focusSpecies].displayName} {focusPercent}%</span>
            <span className="affection-bar" aria-hidden="true"><span style={{ width: focusPercent + "%" }} /></span>
          </span>
          {percentGain && <span className="percent-gain" key={percentGain.id}>+{percentGain.amount}%</span>}
        </button>
      )}
      {mainToast && !menuOpen && (
        <div className="mission-toast" role="status" aria-live="polite">
          <span>{mainToast}</span>
          <button type="button" onClick={() => setMainToast(null)} aria-label="알림 닫기">×</button>
        </div>
      )}
      {!menuOpen && (
        <nav className="quick-dock" aria-label="빠른 메뉴">
          <button type="button" onClick={() => { openMenu(); setActiveSection("collection"); }}>보관함</button>
          <button type="button" onClick={() => { openMenu(); setActiveSection("shop"); }}>도감</button>
          <button type="button" onClick={() => { openMenu(); setActiveSection("progress"); }}>달성도</button>
          <button type="button" onClick={() => { openMenu(); setActiveSection("settings"); }}>설정</button>
        </nav>
      )}
      {resetConfirmOpen && (
        <div className="update-notice-backdrop" role="dialog" aria-modal="true" aria-label="데이터 초기화 확인">
          <section className="update-notice">
            <strong>저장된 데이터를 모두 지울까요?</strong>
            <span>보유·달성도·별사탕·설정이 삭제되며 되돌릴 수 없어요. 토스 알림 동의는 유지돼요.</span>
            <div className="update-notice-actions">
              <button type="button" onClick={() => setResetConfirmOpen(false)}>취소</button>
              <button type="button" onClick={() => { try { Object.keys(window.localStorage).filter((key) => key.startsWith("mallangkong:")).forEach((key) => window.localStorage.removeItem(key)); } catch {} window.location.reload(); }}>모두 지우기</button>
            </div>
          </section>
        </div>
      )}
      {menuOpen && (
        <button type="button" className="menu-backdrop" aria-label="메뉴 닫기" onClick={closeMenu} />
      )}
      {menuOpen && (
        <section className="menu-sheet" aria-label="말랑말랑 콩떡이 메뉴">
          <div className="menu-header">
            <div>
              <strong>{activeTitle}</strong>
              <span>{activeSection ? "뒤로 가면 다른 메뉴를 볼 수 있어요" : "원하는 항목을 눌러주세요"}</span>
            </div>
            <button type="button" onClick={closeMenu} aria-label="메뉴 닫기">×</button>
          </div>

          {activeSection && (
            <button className="back-button" type="button" onClick={returnToMenu}>
              메뉴로 돌아가기
            </button>
          )}

          {!activeSection && (
            <div className="menu-list compact">
              {menuItems.map((item) => (
                <button className="menu-card" type="button" key={item.title} onClick={() => selectSection(item.id)}>
                  <div>
                    <strong>{item.title}</strong>
                    <span>{item.description}</span>
                  </div>
                  <em>{item.status}</em>
                </button>
              ))}
            </div>
          )}

          {activeSection === "collection" && (
            <section className="menu-section" aria-label="보관함">
              <div className="item-sort" role="group" aria-label="보관함 정렬">
                <span>정렬</span>
                <button type="button" className={itemSort === "mbti" ? "selected" : ""} aria-pressed={itemSort === "mbti"} onClick={() => { playSoftTap(); setItemSort("mbti"); }}>IN · EN · IS · ES</button>
                <button type="button" className={itemSort === "name" ? "selected" : ""} aria-pressed={itemSort === "name"} onClick={() => { playSoftTap(); setItemSort("name"); }}>가나다순</button>
                <button type="button" className={itemSort === "owned" ? "selected" : ""} aria-pressed={itemSort === "owned"} onClick={() => { playSoftTap(); setItemSort("owned"); }}>획득순</button>
              </div>
              <div className="shop-preview-list collection-list">
                {sortedCollectionItems.map((item) => {
                  const status = getItemStatus(item);
                  const label = item.speciesId === activeSpeciesId ? "만지는 중" : status === "rented" ? "체험 " + rentalRemainingLabel + " 남음" : "보유중";
                  return (
                    <article className={status === "rented" ? "shop-preview-card rented" : "shop-preview-card owned"} key={item.name}>
                      {item.speciesId && <SpeciesThumbnail speciesId={item.speciesId} />}
                      <div className="shop-preview-copy">
                        <div className="shop-preview-meta">
                          <div className="shop-preview-tags">
                            <span className="mbti-tag">{item.mbti}</span>
                            <span className="touch-trait">{item.trait}</span>
                          </div>
                          <em>{label}</em>
                        </div>
                        <strong>{item.name}</strong>
                        <p>{item.description}</p>
                      </div>
                      <div className="shop-preview-actions">
                        <button type="button" disabled={item.speciesId === activeSpeciesId} onClick={() => selectSpecies(item.speciesId!)}>
                          {item.speciesId === activeSpeciesId ? "만지는 중" : "이 콩떡이 만지기"}
                        </button>
                        {item.speciesId && <button type="button" onClick={() => openStory(item.speciesId!)}>스토리 다시보기</button>}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {activeSection === "settings" && (
            <section className="settings-panel" aria-label="설정">
              <div className="settings-row">
                <div>
                  <strong>진동</strong>
                  <span>켜면 콩떡이의 말랑한 반응이 더 잘 느껴져요</span>
                </div>
                <button className={hapticsOn ? "toggle-button on" : "toggle-button"} type="button" onClick={toggleHaptics} aria-pressed={hapticsOn}>
                  <span>{hapticsOn ? "ON" : "OFF"}</span>
                </button>
              </div>
              <div className="settings-row">
                <div>
                  <strong>효과음</strong>
                  <span>콩떡이를 만질 때 귀여운 소리가 나요</span>
                </div>
                <button className={soundsOn ? "toggle-button on" : "toggle-button"} type="button" onClick={toggleSounds} aria-pressed={soundsOn}>
                  <span>{soundsOn ? "ON" : "OFF"}</span>
                </button>
              </div>
              <div className="settings-row">
                <div>
                  <strong>배경음악</strong>
                  <span>오르골 BGM과 배경 소리(파도·새소리·풀벌레)가 흘러요</span>
                </div>
                <button className={musicOn ? "toggle-button on" : "toggle-button"} type="button" onClick={toggleMusic} aria-pressed={musicOn}>
                  <span>{musicOn ? "ON" : "OFF"}</span>
                </button>
              </div>
              <div className="settings-row">
                <div>
                  <strong>진행 칩</strong>
                  <span>메인 화면 왼쪽 위 달성도 퍼센트 칩을 보여요</span>
                </div>
                <button className={progressChipOn ? "toggle-button on" : "toggle-button"} type="button" onClick={toggleProgressChip} aria-pressed={progressChipOn}>
                  <span>{progressChipOn ? "ON" : "OFF"}</span>
                </button>
              </div>
              {isNotificationConfigured() && (
              <div className="settings-row">
                <div>
                  <strong>콩떡이 알림</strong>
                  <span>{isNotificationConfigured() ? "체험 종료 같은 기능성 알림을 받아요" : "알림 기능은 준비 중이에요"}</span>
                  {notificationNotice && <span role="status">{notificationNotice}</span>}
                </div>
                <button className={notificationOn ? "toggle-button on" : "toggle-button"} type="button" onClick={toggleNotification} aria-pressed={notificationOn}>
                  <span>{notificationOn ? "ON" : "OFF"}</span>
                </button>
              </div>
              )}
              <div className="settings-row colors">
                <div>
                  <strong>배경</strong>
                  <span>콩떡이 뒤의 분위기를 바꿔요</span>
                </div>
                <div className="background-options" role="list" aria-label="배경 선택">
                  {backgroundOptions.map((option) => (
                    <button
                      className={option.id === backgroundId ? "background-option selected" : "background-option"}
                      data-background-preview={option.id}
                      key={option.id}
                      type="button"
                      onClick={() => chooseBackground(option.id)}
                      onPointerDown={() => preloadBackground(option.id)}
                      onMouseEnter={() => preloadBackground(option.id)}
                      style={{ "--background-preview": option.value } as CSSProperties}
                      aria-label={option.name + " 배경"}
                      aria-pressed={option.id === backgroundId}
                    >
                      <span>{option.name}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="settings-row">
                <div>
                  <strong>앱 정보</strong>
                  <span>말랑말랑 콩떡이 · 버전 0.2.0</span>
                  <span>문의: minsu0192@naver.com</span>
                </div>
              </div>
              <details className="settings-row">
                <summary><strong>개인정보처리방침</strong></summary>
                <p>이 앱은 회원가입 없이 이용할 수 있으며, 이름·연락처 등 개인정보를 수집하지 않습니다. 보유한 콩떡이, 달성도·미션·별사탕·도장 기록, 체험 상태, 배경·진동·효과음·배경음악 설정은 기기 안 저장소(localStorage)에만 저장되고 서버로 전송되지 않습니다.</p>
                <p>광고를 시청하는 경우 토스애즈 등 광고 사업자가 광고 제공을 위해 광고 식별자 등을 처리할 수 있으며, 이는 해당 사업자의 개인정보처리방침을 따릅니다. 오류가 발생하면 오류 분석 도구(Sentry)로 오류 정보(기기·브라우저 정보와 오류 내용)가 전송될 수 있으며, 이름·연락처는 포함하지 않습니다.</p>
                <p>알림 받기에 동의한 경우 토스 앱 푸시·알림으로 기능성 알림이 발송될 수 있으며, 동의 철회는 토스 앱 전체 탭 &gt; 설정 &gt; 알림 &gt; 서비스별 알림에서 할 수 있습니다. 광고·혜택 안내 같은 마케팅 알림은 보내지 않습니다.</p>
                <p>저장된 데이터는 아래 데이터 초기화로 언제든 삭제할 수 있습니다. 시행일: 2026년 12월 17일. 문의: minsu0192@naver.com</p>
              </details>
              <details className="settings-row">
                <summary><strong>이용약관</strong></summary>
                <p>말랑말랑 콩떡이는 캐릭터를 만지며 즐기는 힐링 미니앱입니다. 앱인토스는 만 19세 이상 이용자를 대상으로 제공됩니다.</p>
                <p>보상형 광고는 이용자가 직접 선택해 시청하는 경우에만 재생되며, 보상은 광고 시청이 완료된 경우에만 지급됩니다. 광고 재고나 네트워크 사정에 따라 광고가 제공되지 않을 수 있으며, 이 경우에도 기본 기능은 이용할 수 있습니다.</p>
                <p>기기 저장 데이터가 삭제되면 보유·달성도 등 기록이 복구되지 않을 수 있습니다. 광고 보상은 5분 체험 또는 달성도 +50%이며 일일 한도가 있습니다. 서비스 내용은 운영 사정에 따라 변경되거나 종료될 수 있습니다. 시행일: 2026년 12월 17일. 문의: minsu0192@naver.com</p>
              </details>
              <details className="settings-row">
                <summary><strong>오픈소스 라이선스</strong></summary>
                <p>Gaegu 폰트: Copyright 2018 The Gaegu Project Authors. SIL Open Font License 1.1에 따라 사용합니다.</p>
                <p>React, Three.js, Sentry 등 오픈소스 소프트웨어는 각 MIT 라이선스에 따라 사용합니다.</p>
                <p>캐릭터의 성격 유형 코드는 재미를 위한 캐릭터 설정이며 공식 검사·진단과 무관합니다.</p>
              </details>
              <div className="settings-row">
                <div>
                  <strong>데이터 초기화</strong>
                  <span>보유·친밀도·설정을 모두 지우고 처음 상태로 돌아가요</span>
                </div>
                <button
                  className="toggle-button"
                  type="button"
                  onClick={() => setResetConfirmOpen(true)}
                >
                  <span>초기화</span>
                </button>
              </div>
            </section>
          )}

          {activeSection === "progress" && (
            <div className="shop-preview" aria-label="달성도">
              <div className="shop-preview-header">
                <strong>달성도</strong>
                <span>{ownedSpecies.length}종과 함께하고 있어요 · 미션과 놀이로 채우면 해금돼요</span>
              </div>
              {adNotice && <p className="ad-notice" role="status" aria-live="polite">{adNotice}</p>}
              <section className="mission-panel" aria-label="오늘의 미션">
                <strong>오늘의 미션</strong>
                <span>오늘 놀아준 시간 {Math.floor(daily.playMs / 60_000)}분 {Math.floor((daily.playMs % 60_000) / 1000)}초 · 보상은 집중 중인 콩떡이에게 가요</span>
                {DAILY_MISSIONS.map((mission) => {
                  const done = daily.claimedMissionIds.includes(mission.id);
                  const percent = Math.min(100, Math.round((daily.playMs / mission.goalPlayMs) * 100));
                  return (
                    <div className="mission-row" key={mission.id}>
                      <span>{done ? "완료" : "진행 중"} · {mission.title} (+{mission.rewardPercent}% · 별사탕 1개)</span>
                      <span className="affection-bar" aria-hidden="true"><span style={{ width: percent + "%" }} /></span>
                    </div>
                  );
                })}
              </section>
                <section className="star-jar-panel" aria-label="별사탕 병">
                <div className="star-jar-head">
                  <strong>별사탕 병</strong>
                  <span className="title-badge">{displayTitle(starCandy, ownedSpecies.length)}</span>
                </div>
                <p>콩떡마을 셋이 함께 모으는 병이에요. 미션을 깨면 별사탕 1개, 새 친구를 만나면 2개를 넣어요. 병이 가득 차면 소원이 이뤄진대요.</p>
                <div className="star-jar" aria-label={`별사탕 ${jarProgress(starCandy.totalCandies).inJar}개, 병 ${jarProgress(starCandy.totalCandies).capacity}개 중`}>
                  {Array.from({ length: jarProgress(starCandy.totalCandies).capacity }, (_, i) => (
                    <span key={i} className={i < jarProgress(starCandy.totalCandies).inJar ? "star-candy filled" : "star-candy"} aria-hidden="true" />
                  ))}
                </div>
                <span className="star-jar-count">
                  {jarProgress(starCandy.totalCandies).jarNumber}번째 병 · {jarProgress(starCandy.totalCandies).inJar}/{jarProgress(starCandy.totalCandies).capacity}개 · 누적 {starCandy.totalCandies}개
                  {wishCards(starCandy.totalCandies) > 0 ? ` · 소원 카드 ${wishCards(starCandy.totalCandies)}장` : ""}
                  {jarProgress(starCandy.totalCandies).capacity - jarProgress(starCandy.totalCandies).inJar <= 5
                    ? ` · 병 완성까지 ${jarProgress(starCandy.totalCandies).capacity - jarProgress(starCandy.totalCandies).inJar}개 남았어요!`
                    : ""}
                </span>
              </section>
              <section className="mission-panel stamp-panel" aria-label="출석 도장판">
                <strong>오늘의 도장</strong>
                <span>
                  매일 한 번 도장을 받아요. 7개를 모으면 도장판 완성으로 별사탕 2개를 병에 넣어요.
                  지금 {starCandy.streakDays}일 연속 방문 중이에요{starCandy.bestStreakDays > starCandy.streakDays ? ` (최고 ${starCandy.bestStreakDays}일)` : ""}.
                  하루 쉬어도 도장은 사라지지 않아요.
                </span>
                <div className="stamp-board" aria-label={`도장 ${starCandy.stampsInBoard}개, ${STAMP_BOARD_SIZE}개 중`}>
                  {Array.from({ length: STAMP_BOARD_SIZE }, (_, i) => (
                    <span key={i} className={i < starCandy.stampsInBoard ? "stamp-cell filled" : "stamp-cell"} aria-hidden="true" />
                  ))}
                </div>
                <span>
                  {seasonOf().label} {seasonOf().stampLabel} {starCandy.seasonKey === seasonOf().key ? Math.min(starCandy.seasonStamps, SEASON_STAMP_GOAL) : 0}/{SEASON_STAMP_GOAL}개
                  {starCandy.stampBoardsCompleted > 0 ? ` · 도장판 ${starCandy.stampBoardsCompleted}판 완성` : ""}
                  {starCandy.stampsInBoard === STAMP_BOARD_SIZE - 1 && canClaimStamp(starCandy) ? " · 도장 1개만 더 받으면 완성!" : ""}
                </span>
                <span>
                  오늘의 행운 친구는 {MALANG_SPECIES[Object.keys(MALANG_SPECIES)[luckySpeciesIndex()] as keyof typeof MALANG_SPECIES].displayName}예요.
                  오늘 이 친구와 놀면 달성도가 1.5배로 쌓여요.
                </span>
                <button type="button" disabled={!canClaimStamp(starCandy)} onClick={() => { playSoftTap(); claimStamp(); }}>
                  {canClaimStamp(starCandy) ? "오늘 도장 받기" : "오늘 도장 받았어요 · 내일 또 만나요"}
                </button>
              </section>
              <section className="mission-panel" aria-label="업적과 칭호">
                <strong>업적과 칭호</strong>
                <span>달성한 업적의 칭호를 눌러 장착할 수 있어요</span>
                {ACHIEVEMENTS.map((achievement) => {
                  const current = achievement.current(starCandy, ownedSpecies.length);
                  const done = current >= achievement.goal;
                  const equipped = displayTitle(starCandy, ownedSpecies.length) === achievement.title;
                  return (
                    <div className="mission-row achievement-row" key={achievement.id}>
                      <span>{done ? "달성" : `${Math.min(current, achievement.goal)}/${achievement.goal}${achievement.unit}`} · {achievement.description} → 「{achievement.title}」</span>
                      {done && (
                        <button type="button" disabled={equipped} onClick={() => { playSoftTap(); equipTitle(achievement.id); }}>
                          {equipped ? "장착 중" : "칭호 장착"}
                        </button>
                      )}
                    </div>
                  );
                })}
              </section>
              <section className="mission-panel" aria-label="말랑 기록판">
                <strong>말랑 기록판</strong>
                <span>말랑말랑이 → 말랑마스터 → 말랑킹 단계로 올라가요. 지금은 {myRecordTier(starCandy.totalCandies).current.name} 단계예요{myRecordTier(starCandy.totalCandies).next ? ` · ${myRecordTier(starCandy.totalCandies).next!.name}까지 별사탕 ${myRecordTier(starCandy.totalCandies).remaining}개` : " · 최고 단계예요!"}.</span>
                <div className="record-tiers">
                  {RECORD_TIERS.map((tier, i) => (
                    <div key={tier.name} className={i === myRecordTier(starCandy.totalCandies).index ? "record-tier current" : i < myRecordTier(starCandy.totalCandies).index ? "record-tier done" : "record-tier"}>
                      <strong>{tier.name}</strong>
                      <span>별사탕 {tier.min}개~</span>
                      <em>{tier.note}</em>
                    </div>
                  ))}
                </div>
                {[...VILLAGE_RECORDS, { name: "나", candies: starCandy.totalCandies, note: displayTitle(starCandy, ownedSpecies.length) }]
                  .sort((a, b) => b.candies - a.candies)
                  .map((entry, index) => (
                    <div className={entry.name === "나" ? "mission-row record-row mine" : "mission-row record-row"} key={entry.name}>
                      <span>{index + 1}위 · {entry.name} · 별사탕 {entry.candies}개</span>
                      <em>{entry.note}</em>
                    </div>
                  ))}
                <span>
                  지금 {myRecordRank(starCandy.totalCandies).rank}위예요.
                  {myRecordRank(starCandy.totalCandies).next
                    ? ` ${myRecordRank(starCandy.totalCandies).next!.name}까지 별사탕 ${myRecordRank(starCandy.totalCandies).next!.candies - starCandy.totalCandies + 1}개 남았어요.`
                    : " 마을 기록판 맨 위예요!"}
                </span>
              </section>
              <div className="shop-preview-list">
                {getUnlockQueue(ownedSpecies).map((speciesId) => {
                  const percent = Math.floor(progressMap[speciesId] ?? 0);
                  const boostsLeft = AD_BOOST_DAILY_LIMIT - adBoostsUsedToday(daily, speciesId);
                  const item = shopItems.find((entry) => entry.speciesId === speciesId);
                  return (
                    <article className={focusSpecies === speciesId ? "shop-preview-card rented" : "shop-preview-card"} key={speciesId}>
                      <SpeciesThumbnail speciesId={speciesId} />
                      <div className="shop-preview-copy">
                        <div className="shop-preview-meta">
                          <div className="shop-preview-tags"><span className="mbti-tag">{item?.mbti}</span></div>
                          <em>{focusSpecies === speciesId ? "집중 중" : "달성도 " + percent + "%"}</em>
                        </div>
                        <strong>{MALANG_SPECIES[speciesId].displayName} · {percent}%</strong>
                        <span className="affection-bar" aria-hidden="true"><span style={{ width: percent + "%" }} /></span>
                        <p>{item?.description}</p>
                      </div>
                      <div className="shop-preview-actions">
                        <button type="button" disabled={focusSpecies === speciesId} onClick={() => { playSoftTap(); selectFocusSpecies(speciesId); }}>
                          {focusSpecies === speciesId ? "집중 중" : "이 콩떡이에 집중"}
                        </button>
                        {!adRestricted && adReady && (
                          <>
                            <button type="button" disabled={adLoadingSpeciesId !== null || boostsLeft <= 0} onClick={() => handleAdBoost(speciesId)}>
                              {adLoadingSpeciesId === speciesId ? "광고 불러오는 중…" : boostsLeft > 0 ? `광고 보고 +${AD_BOOST_PERCENT}% (오늘 ${boostsLeft}번 남음)` : "오늘 광고 부스트 완료"}
                            </button>
                            <button type="button" disabled={adLoadingSpeciesId !== null} onClick={() => item && handleWatchAd(item)}>
                              광고 보고 5분 체험하기
                            </button>
                          </>
                        )}
                      </div>
                    </article>
                  );
                })}
                {getUnlockQueue(ownedSpecies).length === 0 && <p>모든 콩떡이와 함께하고 있어요!</p>}
              </div>
            </div>
          )}

          {activeSection === "shop" && (
            <div className="shop-preview" aria-label="콩떡이 도감">
              <div className="shop-preview-header">
                <strong>콩떡이 도감</strong>
                <span>총 {shopItems.length}종 · {ownedSpecies.length}종과 함께하고 있어요</span>
              </div>
              {adNotice && (
                <p className="ad-notice" role="status" aria-live="polite">{adNotice}</p>
              )}
              <div className="item-sort" role="group" aria-label="도감 정렬">
                <span>정렬</span>
                <button type="button" className={itemSort === "mbti" ? "selected" : ""} aria-pressed={itemSort === "mbti"} onClick={() => { playSoftTap(); setItemSort("mbti"); }}>IN · EN · IS · ES</button>
                <button type="button" className={itemSort === "name" ? "selected" : ""} aria-pressed={itemSort === "name"} onClick={() => { playSoftTap(); setItemSort("name"); }}>가나다순</button>
                <button type="button" className={itemSort === "owned" ? "selected" : ""} aria-pressed={itemSort === "owned"} onClick={() => { playSoftTap(); setItemSort("owned"); }}>획득순</button>
              </div>
              <div className="shop-preview-list">
                {sortedShopItems.map((item) => {
                  const status = getItemStatus(item);
                  const label = status === "owned" ? "보유중" : status === "rented" ? "체험 " + rentalRemainingLabel + " 남음" : "아직 만나지 못함";
                  const cardClassName =
                    status === "owned" ? "shop-preview-card owned" : status === "rented" ? "shop-preview-card rented" : "shop-preview-card";
                  return (
                    <article className={cardClassName} key={item.name}>
                      {item.speciesId && <SpeciesThumbnail speciesId={item.speciesId} locked={status === "locked"} />}
                      <div className="shop-preview-copy">
                        <div className="shop-preview-meta">
                          <div className="shop-preview-tags">
                            <span className="mbti-tag">{item.mbti}</span>
                            <span className="touch-trait">{item.trait}</span>
                          </div>
                          <em>{label}</em>
                        </div>
                        <strong>{item.name}</strong>
                        <p>{item.description}</p>
                      </div>
                      <div className="shop-preview-actions">
                        {status === "locked" ? (
                          <button type="button" disabled>{label}</button>
                        ) : (
                          <button type="button" disabled={item.speciesId === activeSpeciesId} onClick={() => item.speciesId && selectSpecies(item.speciesId)}>
                            {item.speciesId === activeSpeciesId ? "만지는 중" : "이 콩떡이 만지기"}
                          </button>
                        )}
                        {item.speciesId && status !== "locked" && (
                          <button type="button" onClick={() => openStory(item.speciesId!)}>스토리 다시보기</button>
                        )}
                        {status === "locked" && !adRestricted && adReady && (
                          <button
                            type="button"
                            disabled={adLoadingSpeciesId !== null}
                            onClick={() => handleWatchAd(item)}
                          >
                            {adLoadingSpeciesId === item.speciesId ? "광고 불러오는 중…" : "광고 보고 5분 체험하기"}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
