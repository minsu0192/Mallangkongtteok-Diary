import { useEffect, useRef, useState, type CSSProperties } from "react";
import MalangCharacter3D, { type TutorialAction } from "./MalangCharacter3D";
import { getHapticsEnabled, platformBridge, setHapticsEnabled } from "./platformBridge";
import { DEFAULT_SPECIES_ID, HIDDEN_SPECIES_ID, MALANG_SPECIES, VISIBLE_SPECIES_IDS, type MalangSpeciesId } from "./malangSpecies";
import { useMalangProgress } from "./useMalangProgress";
import { todayKey, AD_BOOST_DAILY_LIMIT, AD_BOOST_GLOBAL_DAILY_LIMIT, AD_BOOST_PERCENT, DAILY_MISSIONS, TUTORIAL_BONUS_CHOICES, TUTORIAL_SPECIES, TUTORIAL_TOUR_STEPS, adBoostsUsedToday, getUnlockQueue, loadOwnedSpecies, getActiveRental } from "./malangProgress";
import { adsBridge, type RewardAdResult } from "./adsBridge";
import { safeStorageGet, safeStorageSet } from "./safeStorage";
import { getMusicEnabled, getSoundEnabled, setMusicEnabled, setSoundEnabled, soundEngine, type AmbienceKind } from "./soundEngine";
import TouchEffects from "./TouchEffects";
import SpeciesThumbnail, { preloadSpeciesThumbnailsWhenIdle } from "./SpeciesThumbnail";
import { getNotificationConsent, isNotificationConfigured, requestNotificationConsent } from "./notificationBridge";
import { BACKGROUND_IMAGES, BACKGROUND_LOCKED_THUMBNAILS, BACKGROUND_THUMBNAILS, preloadBackground, preloadBackgroundsWhenIdle, preloadBackgroundThumbnailsWhenIdle } from "./backgrounds";
import { SPECIES_STORIES } from "./speciesStories";
import { SEASON_STAMP_GOAL, STAR_HIDDEN_GOAL, STAR_PER_AD_PREVIEW, STAR_PER_ATTENDANCE, STAR_PER_MISSION, STAR_PER_UNLOCK, STAR_PLAY_MISSION_DAILY_MAX, STAMP_BOARD_SIZE, canClaimStamp, luckySpeciesIndex, seasonOf, LAST_STAMP_DATE_KEY } from "./starCandy";
import UnlockVideo, { preloadUnlockVideo } from "./UnlockVideo";

type MenuSection = "collection" | "shop" | "progress" | "settings";
type ItemSort = "mbti" | "name" | "owned";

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

const BACKGROUND_KEY = "mallangkong:background";
const ACTIVE_SPECIES_KEY = "mallangkong:active-species";
const UPDATE_NOTICE_DISMISSED_KEY = "mallangkong:first-guide:controls-v1";

const SECTION_TITLES: Record<MenuSection, string> = {
  collection: "보관함",
  shop: "도감",
  progress: "별 모으기",
  settings: "설정",
};
const SECTION_DESCRIPTIONS: Record<MenuSection, string> = {
  collection: "내 콩떡이 보기",
  shop: "모든 콩떡이",
  progress: "별사탕 모아 소원 빌기",
  settings: "진동과 배경",
};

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
  star: "wishStar",
};

const backgroundOptions: BackgroundOption[] = [
  { id: "basic", name: "콩떡마을", value: "linear-gradient(135deg, #fff8f0 0%, #f4d6bf 52%, #ddeee4 100%)" },
  { id: "wishStar", name: "소원 별하늘", value: "linear-gradient(180deg, #17192d 0%, #2d2a59 48%, #70517b 100%)" },
  { id: "meadow", name: "메론 하우스", value: "linear-gradient(180deg, #dff7ff 0%, #f8fff1 46%, #a9dc88 47%, #6fbf67 100%)" },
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
  { mbti: "ISFP", trait: "토끼", name: "달토끼 다리 콩떡이", description: "자유로운 ISFP, 움직이면 반짝이는 초승달이 튀어나와요.", speciesId: "fullMoon" },
  { mbti: "ISTP", trait: "출렁", name: "물방울콩떡이", description: "실용적인 ISTP, 손끝을 따라 출렁여요.", speciesId: "waterMochi" },
  { mbti: "ESTP", trait: "회전", name: "군만두콩떡이", description: "행동파 ESTP, 던지고 돌릴수록 빨라져요.", speciesId: "greenApple" },
  { mbti: "ISTJ", trait: "크림", name: "슈크림콩떡이", description: "꼼꼼한 ISTJ, 꾹 누르면 크림이 나와요.", speciesId: "custard" },
  { mbti: "ISFJ", trait: "쫀득", name: "꿀호떡콩떡이", description: "포근한 ISFJ, 따끈하고 쫀득한 꿀호떡이에요.", speciesId: "cottonCandy" },
  { mbti: "INTJ", trait: "피젯", name: "구름콩떡이", description: "집중하는 INTJ, 빠르게 돌리면 바람이 불어요.", speciesId: "cloud" },
  { mbti: "ESTJ", trait: "알람", name: "시계콩떡이", description: "정확한 ESTJ, 누르거나 당기면 알람이 울려요.", speciesId: "clock" },
];

// 히든 별말랑이는 해금 전에는 도감에도 나타나지 않는다.
const STAR_SHOP_ITEM: ShopItem = { mbti: "히든", trait: "소원", name: "별말랑이", description: "시즌1 최종 보상. 별사탕 100개를 모아 소원이 이뤄진 날 찾아온 히든 친구예요.", speciesId: "star" };

const TUTORIAL_MISSIONS: Record<string, { title: string; guide: string; target: number; unit: string }> = {
  cloud: { title: "구름 피젯스피너", guide: "양손 엄지를 위아래로 번갈아 밀어 돌려보세요", target: 3, unit: "바퀴" },
  beachBall: { title: "비치볼 옆으로 당기기", guide: "옆으로 쭉 당겼다 놓아 퉁퉁 튕겨보세요", target: 5, unit: "번 옆으로 당기기" },
  potato: { title: "감자 쭉쭉 늘리기", guide: "양손 엄지로 양쪽을 잡고 쫘압 당겨보세요", target: 3, unit: "번 늘리기" },
  rocket: { title: "로켓 발사하기", guide: "한 손가락으로 로켓보다 아래쪽을 잡고 쭉 당겼다 놓아보세요", target: 1, unit: "발사" },
};
// UI 투어: 네모 표시된 곳을 한 번씩 눌러보며 익힌다.
const TUTORIAL_TOUR_GUIDES = [
  { title: "캐릭터 바꾸기", guide: "아래 네모 표시된 보관함을 눌러보세요" },
  { title: "캐릭터 바꾸기", guide: "네모 표시된 다른 친구의 만지기 버튼을 눌러보세요" },
  { title: "배경 바꾸기", guide: "아래 네모 표시된 설정을 눌러보세요" },
  { title: "배경 바꾸기", guide: "네모 표시된 배경을 눌러 바꿔보세요" },
  { title: "도감 보기", guide: "아래 네모 표시된 도감을 눌러보세요" },
  { title: "별 모으기 보기", guide: "아래 네모 표시된 별 모으기를 눌러보세요" },
  { title: "달성도 오르는 법", guide: "놀이 10초마다 +1%, 오늘 미션, 광고 +50%로 올라요. 네모 표시된 미션을 눌러보세요" },
  { title: "집중 친구 고르기", guide: "아래로 내려가 네모 표시된 집중 버튼을 눌러보세요. 집중한 친구의 달성도가 올라가요" },
  { title: "진행 칩 보기", guide: "왼쪽 위 네모 표시된 칩이 집중 친구 달성도예요. 눌러보세요" },
];

const DEFAULT_BACKGROUND_ID = "potatoField";
const MBTI_GROUP_ORDER = ["IN", "EN", "IS", "ES"];

function sortShopItems(items: ShopItem[], sort: ItemSort) {
  return [...items].sort((a, b) => {
    if (a.speciesId === HIDDEN_SPECIES_ID) return 1;
    if (b.speciesId === HIDDEN_SPECIES_ID) return -1;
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

// 튜토리얼 제스처 가이드: 폰을 잡은 손의 엄지처럼 크고 두툼하게, 손톱도 크게.
// 반투명 채움 + 점선 윤곽으로 부드럽게 보이고, 눌러야 할 자리의 점선
// 동그라미가 작아졌다 커졌다 하며 알려준다.
function GestureThumb({ x = 0, y = 0, angle = -32, className = "" }: { x?: number; y?: number; angle?: number; className?: string }) {
  return (
    <g className={className} transform={`translate(${x} ${y})`}>
      <circle className="gesture-touch-ring" cx="0" cy="0" r="32" />
      <circle className="gesture-touch-dot" cx="0" cy="0" r="7" />
      {/* 엄지 전체가 180×180 가이드 안에 들어오도록 줄인다. */}
      <g className="gesture-thumb" transform={`rotate(${angle}) scale(0.62)`}>
        <path className="gesture-thumb-body" d="M -37 74 C -41 46 -38 18 -20 5 C -8 -4 14 -4 24 7 C 37 20 40 46 36 74 C 34 88 18 96 0 96 C -20 96 -35 88 -37 74 Z" />
        <path className="gesture-thumb-shade" d="M 24 8 C 36 21 39 46 35 72 C 33 84 25 92 13 95 C 21 66 23 36 24 8 Z" />
        {/* 실제 엄지손톱처럼 가로로 넓고 위쪽이 완만한 곡선, 아래는 큐티클 곡선 */}
        <path className="gesture-thumb-nail" d="M -21 39 C -23 28 -22 18 -15 13 C -7 8 9 8 16 13 C 22 17 23 28 21 39 C 11 44 -11 44 -21 39 Z" />
        <path className="gesture-thumb-nail-shine" d="M -14 17 C -8 13 2 12 8 14 C 2 17 -8 18 -14 17 Z" />
        <path className="gesture-thumb-crease" d="M -25 60 Q 0 70 25 60" />
      </g>
    </g>
  );
}

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<MenuSection>("collection");
  const [hapticsOn, setHapticsOn] = useState(() => getHapticsEnabled());
  const [soundsOn, setSoundsOn] = useState(() => getSoundEnabled());
  const [musicOn, setMusicOn] = useState(() => getMusicEnabled());
  const [progressChipOn, setProgressChipOn] = useState(() => safeStorageGet("mallangkong:progressChip") !== "off");
  const [updateNoticeOpen, setUpdateNoticeOpen] = useState(() =>
    safeStorageGet(UPDATE_NOTICE_DISMISSED_KEY) !== "true"
  );
  const [itemSort, setItemSort] = useState<ItemSort>("mbti");
  const [backgroundId, setBackgroundId] = useState(readStoredBackground);
  const [activeSpeciesId, setActiveSpeciesId] = useState<MalangSpeciesId>(readStoredActiveSpecies);
  const [bgSuggestion, setBgSuggestion] = useState<{ speciesId: MalangSpeciesId; backgroundId: string } | null>(null);
  // 해금 스토리 영상: 릴스처럼 찾아오는 영상 + 스킵, 도감에서 다시보기 가능
  const [storySpeciesId, setStorySpeciesId] = useState<MalangSpeciesId | null>(null);
  const [storyEnded, setStoryEnded] = useState(false);
  // 광고 제한 중 대체 보상: 스토리 영상을 끝까지 보면 광고와 같은 보상.
  const [storyReward, setStoryReward] = useState<{ speciesId: MalangSpeciesId; granted: boolean; grants: number; unlocked: boolean; failed?: boolean; denied?: boolean } | null>(null);
  const [adLoadingSpeciesId, setAdLoadingSpeciesId] = useState<MalangSpeciesId | null>(null);
  // 앱인토스 정책: 광고 제한(1005) 상태에서는 광고 버튼을 숨긴다.
  const [adRestricted, setAdRestricted] = useState(() => adsBridge.isRestricted());
  const [adReady, setAdReady] = useState(() => adsBridge.isReady());
  const adSupported = adsBridge.isSupported();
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
    nextUnlockTarget,
    registerAffectionTick,
    selectFocusSpecies,
    grantAdReward,
    refreshRental,
    dismissUnlockAnnouncement,
    dismissMissionToast,
    dismissStarToast,
    claimStamp
  } = useMalangProgress();

  // 매칭 배경은 그 친구를 해금할 때 함께 열린다. 매칭이 없는 배경(콩떡마을 등)은 항상 열린다.
  const backgroundOwnerId = (id: string): MalangSpeciesId | undefined =>
    (Object.entries(RECOMMENDED_BACKGROUND).find(([, bgId]) => bgId === id)?.[0] as MalangSpeciesId | undefined);
  const isBackgroundUnlocked = (id: string) => {
    const owner = backgroundOwnerId(id);
    if (!owner || ownedSpecies.includes(owner)) return true;
    // 튜토리얼 진행 중인 친구는 매칭 배경에서 만난다 (획득 전이라도).
    return !tutorial.done && tutorial.step < TUTORIAL_SPECIES.length && TUTORIAL_SPECIES[tutorial.step] === owner;
  };
  // 다시 보기 시작 전 배경·캐릭터. 종료하면 원래 자리로 돌려보낸다.
  const preReplayRef = useRef<{ backgroundId: string; speciesId: MalangSpeciesId } | null>(null);
  // 저장된 배경이 아직 잠겨 있으면(초기화·옛 저장값·다시 보기 종료) 되돌린다.
  // 튜토리얼 진행 중에는 단계 친구 배경을 쓰는 게 정상이라 건드리지 않는다.
  // (단계가 바뀐 직후 옛 배경이 잠긴 것으로 보이는 순간에 끼어들면 깜빡인다.)
  useEffect(() => {
    if (!tutorial.done) return;
    if (preReplayRef.current) {
      const prev = preReplayRef.current;
      preReplayRef.current = null;
      if (isBackgroundUnlocked(prev.backgroundId)) {
        setBackgroundId(prev.backgroundId);
        safeStorageSet(BACKGROUND_KEY, prev.backgroundId);
      } else if (!isBackgroundUnlocked(backgroundId)) {
        setBackgroundId("basic");
        safeStorageSet(BACKGROUND_KEY, "basic");
      }
      if (ownedSpecies.includes(prev.speciesId) || rental?.speciesId === prev.speciesId) {
        setActiveSpeciesId(prev.speciesId);
      }
      return;
    }
    if (!isBackgroundUnlocked(backgroundId)) {
      setBackgroundId("basic");
      safeStorageSet(BACKGROUND_KEY, "basic");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backgroundId, ownedSpecies, tutorial.done]);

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
  // is off (the two toggles are independent). Not `once`: after an ad,
  // unlock video, or backgrounding, iOS may leave the context suspended
  // or "interrupted" and only a later user gesture can revive it, so
  // every touch retries recovery (throttled inside the engine).
  useEffect(() => {
    const unlockAudio = () => { void soundEngine.unlockFromGesture().catch(() => undefined); };
    window.addEventListener("pointerdown", unlockAudio, { passive: true });
    return () => window.removeEventListener("pointerdown", unlockAudio);
  }, []);

  // Preload the current and recommended backgrounds while idle so switching
  // paints instantly instead of decoding on tap.
  useEffect(() => {
    preloadBackgroundsWhenIdle([backgroundId, RECOMMENDED_BACKGROUND[activeSpeciesId]]);
  }, [backgroundId, activeSpeciesId]);

  // Warm only the small locked/unlocked previews while idle. Opening
  // 보관함·도감·설정 then paints silhouettes and backgrounds immediately
  // instead of decoding every original image at sheet-open time.
  useEffect(() => {
    preloadBackgroundThumbnailsWhenIdle();
    preloadSpeciesThumbnailsWhenIdle();
  }, []);

  // Background ambience follows the scene: waves / birds / crickets / room tone.
  useEffect(() => {
    const ambienceByBackground: Record<string, AmbienceKind> = {
      sea: "sea", outdoorPool: "sea",
      meadow: "forest", potatoField: "forest", peachOrchard: "forest", japan: "forest", amusementPark: "forest",
      wishStar: "night", moonNight: "night", bearAurora: "night", launchPad: "night",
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

  const rentalSpeciesId = rental?.speciesId ?? null;
  const rentalExpiresAt = rental?.expiresAt ?? null;
  useEffect(() => {
    if (!rentalSpeciesId || !rentalExpiresAt) return;
    setNow(Date.now());
    const id = window.setInterval(() => {
      setNow(Date.now());
      refreshRental();
    }, 1_000);
    return () => window.clearInterval(id);
  }, [rentalSpeciesId, rentalExpiresAt, refreshRental]);

  const tutorialActive = !tutorial.done;
  const tutorialSpeciesId = tutorialActive && tutorial.step < TUTORIAL_SPECIES.length ? TUTORIAL_SPECIES[tutorial.step] : null;
  const [tutorialMissionProgress, setTutorialMissionProgress] = useState(0);
  const tutorialMissionProgressRef = useRef(0);
  const lastTutorialProgressPaintAtRef = useRef(0);
  const rocketLaunchTimerRef = useRef<number | null>(null);
  const tutorialPlayMsRef = useRef(0);
  const tutorialCompletingStepRef = useRef(-1);
  const lastTutorialSkipTapRef = useRef(0);
  // 전체 건너뛰기/다시 보기 시작으로 단계가 0으로 돌아갈 때 완료 가드를 풀지
  // 않으면, 예전에 완료했던 같은 단계 번호에서 첫 미션이 영원히 막힌다.
  const resetTutorialCompletionGuard = () => {
    tutorialCompletingStepRef.current = -1;
    tutorialPlayMsRef.current = 0;
    lastTutorialSkipTapRef.current = 0;
    tutorialMissionProgressRef.current = 0;
    setTutorialMissionProgress(0);
    if (rocketLaunchTimerRef.current !== null) {
      window.clearTimeout(rocketLaunchTimerRef.current);
      rocketLaunchTimerRef.current = null;
    }
  };
  const completeCurrentTutorialStep = () => {
    if (!tutorialSpeciesId || tutorialCompletingStepRef.current === tutorial.step) return;
    tutorialCompletingStepRef.current = tutorial.step;
    tutorialPlayMsRef.current = 0;
    celebrate("unlock");
    completeTutorialStep();
  };
  const handleTutorialAction = (action: TutorialAction, amount = 1) => {
    if (!tutorialSpeciesId || tutorialCompletingStepRef.current === tutorial.step) return;
    const mission = TUTORIAL_MISSIONS[tutorialSpeciesId];
    let next = tutorialMissionProgressRef.current;
    if (tutorialSpeciesId === "cloud" && action === "spinRadians") next += amount / (Math.PI * 2);
    else if (tutorialSpeciesId === "beachBall" && action === "sidePull") next += 1;
    else if (tutorialSpeciesId === "potato" && action === "pullCycle") next += 1;
    else if (tutorialSpeciesId === "rocket" && action === "rocketLaunch") next = 1;
    else return;
    next = Math.min(mission.target, next);
    tutorialMissionProgressRef.current = next;
    // 구름 회전은 프레임마다 들어온다. 표시값은 0.1바퀴 단위라 매번
    // 전체 앱을 리렌더하면 그 단계에서만 버벅인다. 완료 시점만 즉시 반영하고
    // 중간값은 100ms 간격으로만 그린다.
    const paintAt = performance.now();
    if (next >= mission.target || paintAt - lastTutorialProgressPaintAtRef.current >= 100) {
      lastTutorialProgressPaintAtRef.current = paintAt;
      setTutorialMissionProgress(next);
    }
    if (next < mission.target) return;
    if (tutorialSpeciesId === "rocket") {
      // 날아가는 연출을 충분히 보여준 뒤 완료한다.
      if (rocketLaunchTimerRef.current !== null) return;
      rocketLaunchTimerRef.current = window.setTimeout(() => {
        rocketLaunchTimerRef.current = null;
        completeCurrentTutorialStep();
      }, 2_400);
    } else {
      completeCurrentTutorialStep();
    }
  };
  const handleAffectionTick = (deltaMs: number) => {
    registerAffectionTick(deltaMs, activeSpeciesId);
    if (!tutorialSpeciesId || activeSpeciesId !== tutorialSpeciesId) return;
    // 보조 판정: 동작이 어려워도 한참 만져주면 완료된다 (실패 없음).
    // 미션을 1초 만에 끝내지 않도록 충분히 길게 둔다.
    tutorialPlayMsRef.current += Math.min(deltaMs, 1_500);
    if (tutorialPlayMsRef.current >= 14_000) completeCurrentTutorialStep();
  };
  // 튜토리얼 단계 친구와 매칭 배경으로 자동 전환한다.
  useEffect(() => {
    if (!tutorialSpeciesId) return;
    tutorialPlayMsRef.current = 0;
    tutorialMissionProgressRef.current = 0;
    setTutorialMissionProgress(0);
    if (rocketLaunchTimerRef.current !== null) {
      window.clearTimeout(rocketLaunchTimerRef.current);
      rocketLaunchTimerRef.current = null;
    }
    setActiveSpeciesId(tutorialSpeciesId);
    setBackgroundId(RECOMMENDED_BACKGROUND[tutorialSpeciesId]);
    safeStorageSet(BACKGROUND_KEY, RECOMMENDED_BACKGROUND[tutorialSpeciesId]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tutorialSpeciesId]);
  // 짧은 등장 컷은 흐름을 막지 않고 잠시 뒤 자동으로 사라진다.
  useEffect(() => {
    if (!tutorialIntro) return;
    const timer = window.setTimeout(() => dismissTutorialIntro(), 3_600);
    return () => window.clearTimeout(timer);
  }, [tutorialIntro, dismissTutorialIntro]);

  const focusPercent = focusSpecies ? Math.floor(progressMap[focusSpecies] ?? 0) : 0;
  // 별 모으기 페이지 계산값
  const starTotal = starCandy.totalCandies;
  const starRemaining = Math.max(0, STAR_HIDDEN_GOAL - starTotal);
  const starOwned = ownedSpecies.includes(HIDDEN_SPECIES_ID);
  const ownedForLucky = ownedSpecies.filter((id) => id !== HIDDEN_SPECIES_ID);
  const remainingFriends = getUnlockQueue(ownedSpecies).length;
  const missionsDoneToday = DAILY_MISSIONS.filter((m) => daily.claimedMissionIds.includes(m.id)).length;
  const playStarsToday = Math.min(STAR_PLAY_MISSION_DAILY_MAX, daily.starPlayClaimed ?? 0);
  const adStarsUsedToday = Object.values(daily.adBoosts).reduce((sum, v) => sum + (v ?? 0), 0);
  const adStarsLeftToday = Math.max(0, AD_BOOST_GLOBAL_DAILY_LIMIT - adStarsUsedToday);
  // 실제로 오늘 볼 수 있는 광고 횟수: 전체 캡, 미보유 종별 남은 횟수(해금되면
  // 그 종은 더 못 보므로 달성도 기준 필요 횟수까지만), 광고 제한을 모두 반영한다.
  const adPossibleToday = Math.min(
    adStarsLeftToday,
    getUnlockQueue(ownedSpecies).reduce((sum, speciesId) => {
      const boostsLeft = Math.max(0, AD_BOOST_DAILY_LIMIT - adBoostsUsedToday(daily, speciesId));
      const adsToUnlock = Math.ceil(Math.max(0, 100 - (progressMap[speciesId] ?? 0)) / AD_BOOST_PERCENT);
      return sum + Math.min(boostsLeft, adsToUnlock);
    }, 0)
  );
  // 오늘 최대로 모을 수 있는 별. 100개 안내 문구는 실제로 닿을 때만 쓴다.
  const maxStarsToday = remainingFriends * STAR_PER_UNLOCK
    + (DAILY_MISSIONS.length - missionsDoneToday) * STAR_PER_MISSION
    + (canClaimStamp(starCandy) ? STAR_PER_ATTENDANCE : 0)
    + adPossibleToday * STAR_PER_AD_PREVIEW
    + Math.max(0, STAR_PLAY_MISSION_DAILY_MAX - playStarsToday);
  const prevFocusRef = useRef<{ species: MalangSpeciesId | null; percent: number }>({ species: null, percent: 0 });
  const menuSheetRef = useRef<HTMLElement | null>(null);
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

  // 섹션을 바꿀 때 메뉴 시트 스크롤을 맨 위로 되돌린다.
  useEffect(() => { menuSheetRef.current?.scrollTo({ top: 0 }); }, [activeSection, menuOpen]);

  // 앱을 켜 둔 채 날짜가 바뀌면 일일 캡·출석·미션이 새 날짜로 갱신되게 한다.
  // 단, 광고 시청 중이거나 해금 영상이 떠 있을 때 새로고침하면 보상·영상이
  // 끊기므로 끝날 때까지 미룬다.
  const midnightBusyRef = useRef(false);
  midnightBusyRef.current = adLoadingSpeciesId !== null || adsBridge.isInFlight() || justUnlocked !== null || storySpeciesId !== null;
  useEffect(() => {
    const openedDate = todayKey();
    const timer = window.setInterval(() => {
      if (todayKey() !== openedDate && !midnightBusyRef.current) window.location.reload();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const rentalRemainingMs = rental ? Math.max(0, rental.expiresAt - now) : 0;
  const rentalRemainingLabel = (() => {
    const totalSeconds = Math.ceil(rentalRemainingMs / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return minutes + ":" + String(seconds).padStart(2, "0");
  })();

  useEffect(() => {
    const stillUsable = ownedSpecies.includes(activeSpeciesId) || rental?.speciesId === activeSpeciesId || tutorialSpeciesId === activeSpeciesId;
    if (!stillUsable && ownedSpecies.length > 0) setActiveSpeciesId(ownedSpecies[0]);
  }, [ownedSpecies, rental, activeSpeciesId, tutorialSpeciesId]);

  const closeUpdateNotice = () => {
    // "알겠어요"를 눌러도 저장해 다음 진입에 매번 다시 뜨지 않게 한다.
    safeStorageSet(UPDATE_NOTICE_DISMISSED_KEY, "true");
    setUpdateNoticeOpen(false);
  };

  // 데이터 초기화: 보유·달성도·별사탕·도장판·튜토리얼·설정 등 이 앱의
  // 저장 데이터를 지운다. 단, 오늘의 광고·미션 기록(일일 한도 우회 방지),
  // 광고 제한 기록, 출석 도장 수령일(같은 날 재수령 방지), 알림 동의 기록은
  // 유지한다. 업데이트 전부터 오늘 도장을 받은 경우를 위해 지우기 전에
  // 별사탕 기록의 수령일을 따로 옮겨 둔다.
  const resetSavedData = () => {
    try {
      for (const key of ["mallangkong:star-candy", "mallangkong:star-candy-backup"]) {
        const raw = window.localStorage.getItem(key);
        const lastStampDate = raw ? (JSON.parse(raw) as { lastStampDate?: unknown }).lastStampDate : null;
        if (typeof lastStampDate === "string" && lastStampDate) {
          const kept = window.localStorage.getItem(LAST_STAMP_DATE_KEY);
          if (!kept || lastStampDate > kept) window.localStorage.setItem(LAST_STAMP_DATE_KEY, lastStampDate);
          break;
        }
      }
    } catch { /* 수령일을 못 읽어도 초기화 자체는 진행한다 */ }
    try {
      const keep = new Set([
        "mallangkong:daily-missions",
        "mallangkong:daily-missions-backup",
        "mallangkong:ad-restricted-date",
        "mallangkong:notification-consent",
        LAST_STAMP_DATE_KEY,
      ]);
      Object.keys(window.localStorage)
        .filter((key) => key.startsWith("mallangkong:") && !keep.has(key))
        .forEach((key) => window.localStorage.removeItem(key));
    } catch { /* 저장소 접근이 막혀도 새로고침으로 현재 상태를 다시 읽는다 */ }
    window.location.reload();
  };

  const playSoftTap = () => {
    platformBridge.haptic?.("soft");
    soundEngine.play("touch", { intensity: 0.28, speciesId: activeSpeciesId });
  };

  const openSection = (section: MenuSection) => {
    playSoftTap();
    refreshRental();
    setActiveSection(section);
    setMenuOpen(true);
  };

  const getItemStatus = (item: ShopItem): "owned" | "rented" | "locked" => {
    if (!item.speciesId) return "locked";
    if (ownedSpecies.includes(item.speciesId)) return "owned";
    if (rental?.speciesId === item.speciesId) return "rented";
    return "locked";
  };

  const visibleShopItems = ownedSpecies.includes(HIDDEN_SPECIES_ID) ? [...shopItems, STAR_SHOP_ITEM] : shopItems;
  const collectionItems = visibleShopItems.filter((item) => item.speciesId && getItemStatus(item) !== "locked");
  const sortByOwnership = (items: ShopItem[]) => [...items].sort((a, b) => {
    const statusRank = (item: ShopItem) => getItemStatus(item) === "owned" ? 0 : getItemStatus(item) === "rented" ? 1 : 2;
    const rankDifference = statusRank(a) - statusRank(b);
    if (rankDifference) return rankDifference;
    const ownedDifference = (a.speciesId ? ownedSpecies.indexOf(a.speciesId) : -1) - (b.speciesId ? ownedSpecies.indexOf(b.speciesId) : -1);
    return ownedDifference || a.name.localeCompare(b.name, "ko");
  });
  const sortedCollectionItems = itemSort === "owned" ? sortByOwnership(collectionItems) : sortShopItems(collectionItems, itemSort);
  const sortedShopItems = itemSort === "owned" ? sortByOwnership(visibleShopItems) : sortShopItems(visibleShopItems, itemSort);
  const tourStep = tutorial.tourStep ?? (tutorial.guideSeen ? TUTORIAL_TOUR_STEPS : 0);
  const tourActive = tutorial.done && !tutorial.guideSeen && tourStep < TUTORIAL_TOUR_STEPS && !justUnlocked && !storySpeciesId;
  const tourCollectionTargetId = sortedCollectionItems.find((item) => item.speciesId && item.speciesId !== activeSpeciesId)?.speciesId ?? null;
  const tourFocusTargetId = getUnlockQueue(ownedSpecies).find((speciesId) => speciesId !== focusSpecies) ?? null;
  const tourBackgroundTargetId = backgroundOptions.find((option) => option.id === "basic" && option.id !== backgroundId && isBackgroundUnlocked(option.id))?.id
    ?? backgroundOptions.find((option) => option.id !== backgroundId && option.id !== "wishStar" && isBackgroundUnlocked(option.id))?.id
    ?? null;
  // 네모 표시된 곳이 화면 밖에 있으면 보이게 스크롤한다.
  useEffect(() => {
    if (!tourActive) return;
    const timer = window.setTimeout(() => {
      document.querySelector(".tour-highlight")?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 320);
    return () => window.clearTimeout(timer);
  }, [tourActive, tourStep, menuOpen, activeSection]);

  // 광고 보상 1회 = 5분 체험 + 달성도 +50% + 별사탕 1개. 달성도가 100%에
  // 닿아 해금되는 회차에는 체험 없이 해금되고 해금 별사탕까지 함께 받는다.
  // 클릭 전에 보상을 알 수 있게 버튼 문구에 그대로 적는다.
  const adRewardLabel = (speciesId: MalangSpeciesId) =>
    (progressMap[speciesId] ?? 0) + AD_BOOST_PERCENT >= 100
      ? `광고 보고 달성도 +${AD_BOOST_PERCENT}%로 해금 · 별사탕 ${STAR_PER_AD_PREVIEW + STAR_PER_UNLOCK}개 (체험 없음)`
      : `광고 보고 5분 체험 + 달성도 +${AD_BOOST_PERCENT}% · 별사탕 ${STAR_PER_AD_PREVIEW}개`;
  const storyRewardLabel = (speciesId: MalangSpeciesId) =>
    (progressMap[speciesId] ?? 0) + AD_BOOST_PERCENT >= 100
      ? `스토리 보고 달성도 +${AD_BOOST_PERCENT}%로 해금 · 별사탕 ${STAR_PER_AD_PREVIEW + STAR_PER_UNLOCK}개`
      : `스토리 보고 5분 체험 + 달성도 +${AD_BOOST_PERCENT}% · 별사탕 ${STAR_PER_AD_PREVIEW}개`;
  const handleAdReward = (speciesId: MalangSpeciesId) => {
    if (adLoadingSpeciesId) return;
    // 전체 캡을 다 썼으면 광고를 보여주기 전에 막는다(보고 나서 거절 금지).
    if (adStarsLeftToday <= 0 || AD_BOOST_DAILY_LIMIT - adBoostsUsedToday(daily, speciesId) <= 0) { setAdNotice("오늘 광고 보상을 다 썼어요. 내일 다시 만나요."); return; }
    if (!adSupported) { setAdNotice("이 환경에서는 광고를 볼 수 없어요. 토스 앱에서 열면 광고 보상을 받을 수 있어요."); return; }
    if (!adReady) { setAdNotice("광고를 준비하고 있어요. 잠시 후 다시 시도해 주세요."); adsBridge.preload(true); return; }
    if (rental && rental.speciesId !== speciesId) { setAdNotice("지금 체험 중인 친구의 남은 시간을 먼저 즐겨 주세요."); return; }
    playSoftTap();
    setAdNotice(null);
    setAdLoadingSpeciesId(speciesId);
    adsBridge.requestRewardedAd((result: RewardAdResult) => {
      setAdLoadingSpeciesId(null);
      if (result === "earned") {
        const granted = grantAdReward(speciesId);
        if (!granted) { setAdNotice("오늘은 이 콩떡이 광고 보상을 다 썼어요. 미션과 놀이로도 해금할 수 있어요."); return; }
        celebrate("boost");
        // 체험/해금된 친구로 바로 전환한다. 체험 시간이 메뉴 안에서 녹지 않게 한다.
        setActiveSpeciesId(speciesId);
        setMenuOpen(false);
        setMainToast(granted.unlocked
          ? `${MALANG_SPECIES[speciesId].displayName} 해금! 매칭 배경도 열렸어요.`
          : `체험 시작! 달성도 +${AD_BOOST_PERCENT}%와 별사탕 1개, 5분 동안 미리 만져볼 수 있어요.`);
      } else if (result === "no-reward") {
        setAdNotice("광고를 끝까지 보지 않아 보상이 지급되지 않았어요.");
      } else if (result === "unsupported") {
        setAdNotice("지금은 광고 보상을 이용할 수 없어요. 미션과 놀이로도 해금할 수 있어요.");
      } else {
        setAdNotice("광고를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
    });
  };

  const closeMenu = () => {
    // 닫기 단계는 없다. 시트 안에서 하는 단계(캐릭터·배경·미션·집중)에서는
    // 실수로 닫히지 않게만 막고, 다음 화면으로 넘어갈 때 자동으로 닫힌다.
    if (tourActive && (tourStep === 1 || tourStep === 3 || tourStep === 6 || tourStep === 7)) return;
    playSoftTap();
    setMenuOpen(false);
  };

  // 투어 단계 하나만 건너뛰기: 다음 단계 화면 상태까지 맞춰 이동한다.
  const skipTutorialTourStep = (silent = false) => {
    if (!silent) playSoftTap();
    const next = tourStep + 1;
    if (tourStep === 0) { openSection("collection"); }
    else if (tourStep === 1 || tourStep === 3 || tourStep === 7) { setMenuOpen(false); }
    else if (tourStep === 2) { openSection("settings"); }
    else if (tourStep === 4) { openSection("shop"); }
    else if (tourStep === 5 || tourStep === 8) { openSection("progress"); }
    advanceTutorialTour(next);
  };

  // 대상이 없는 단계는 자동으로 건너뛴다: 전 종 보유 시 집중 대상 없음(9),
  // 진행 칩 대상 없음(11), 바꿀 캐릭터/배경 없음(1·3), 그리고 저장된 단계와
  // 현재 화면(메뉴 열림/닫힘)이 어긋나 네모 표시 대상이 없는 경우.
  useEffect(() => {
    if (!tourActive) return;
    const sheetSteps = [1, 3, 6, 7];
    const dockSteps = [0, 2, 4];
    const noTarget =
      (tourStep === 1 && !tourCollectionTargetId) ||
      (tourStep === 3 && !tourBackgroundTargetId) ||
      (tourStep === 7 && !tourFocusTargetId) ||
      (tourStep === 8 && !focusSpecies) ||
      (sheetSteps.includes(tourStep) && !menuOpen) ||
      (dockSteps.includes(tourStep) && menuOpen);
    if (noTarget) skipTutorialTourStep(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourActive, tourStep, menuOpen, tourCollectionTargetId, tourBackgroundTargetId, tourFocusTargetId, focusSpecies]);

  // 도감(4→5)·집중(7→8) 다음 단계는 하단 독/진행 칩이라 시트가 덮고 있다.
  // 닫기 단계를 따로 보여주지 않고, 잠깐 보여준 뒤 자동으로 닫아 넘어간다.
  useEffect(() => {
    if (!tourActive || !menuOpen || (tourStep !== 5 && tourStep !== 8)) return;
    const timer = window.setTimeout(() => setMenuOpen(false), tourStep === 5 ? 1100 : 700);
    return () => window.clearTimeout(timer);
  }, [tourActive, tourStep, menuOpen]);

  // 투어 중에는 네모 표시된 곳과 안내 배너만 눌린다. 다른 조작으로 화면
  // 상태가 단계와 어긋나 하이라이트 대상이 사라지는 이탈을 막는다.
  const guardTourClick = (event: React.MouseEvent) => {
    if (!tourActive) return;
    const target = event.target as HTMLElement;
    if (target.closest(".tour-highlight, .tutorial-tour-banner, .mission-toast")) return;
    event.preventDefault();
    event.stopPropagation();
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

  const replayTutorial = () => {
    playSoftTap();
    resetTutorialCompletionGuard();
    preReplayRef.current = { backgroundId, speciesId: activeSpeciesId };
    if (startTutorialReplay()) {
      setMenuOpen(false);
      setActiveSpeciesId(TUTORIAL_SPECIES[0]);
      setBackgroundId(RECOMMENDED_BACKGROUND[TUTORIAL_SPECIES[0]]);
    } else { preReplayRef.current = null; }
  };

  const chooseBackground = (id: string) => {
    if (!isBackgroundUnlocked(id)) return;
    playSoftTap();
    const changed = id !== backgroundId;
    setBackgroundId(id);
    safeStorageSet(BACKGROUND_KEY, id);
    if (tourActive && tourStep === 3 && changed) { advanceTutorialTour(4); setMenuOpen(false); }
  };

  const openStory = (speciesId: MalangSpeciesId) => {
    playSoftTap();
    setStoryReward(null);
    setStoryEnded(false);
    setStorySpeciesId(speciesId);
  };

  // 광고 제한(1005) 중에는 광고 대신 스토리 시청으로 같은 보상을 준다.
  // 끝까지 봐야 지급되고, 두 번 보면 달성도 100%로 해금된다.
  const openStoryReward = (speciesId: MalangSpeciesId) => {
    // 종별 한도와 전체 한도를 모두 시청 전에 막는다(보고 나서 거절 금지).
    if (adStarsLeftToday <= 0) { setAdNotice("오늘 스토리 보상을 다 받았어요. 내일 다시 만나요."); return; }
    if (AD_BOOST_DAILY_LIMIT - adBoostsUsedToday(daily, speciesId) <= 0) { setAdNotice("오늘은 이 콩떡이 스토리 보상을 다 받았어요. 미션과 놀이로도 해금할 수 있어요."); return; }
    if (rental && rental.speciesId !== speciesId) { setAdNotice("지금 체험 중인 친구의 남은 시간을 먼저 즐겨 주세요."); return; }
    playSoftTap();
    setAdNotice(null);
    setStoryReward({ speciesId, granted: false, grants: 0, unlocked: false });
    setStoryEnded(false);
    setStorySpeciesId(speciesId);
  };

  const storyGrantingRef = useRef(false);
  const handleStoryEnded = () => {
    if (storyGrantingRef.current) return; storyGrantingRef.current = true; window.setTimeout(() => { storyGrantingRef.current = false; }, 1000);
    setStoryEnded(true);
    if (!storyReward || storyReward.granted || storyReward.speciesId !== storySpeciesId) return;
    const granted = grantAdReward(storyReward.speciesId, "story");
    if (!granted) { setStoryReward({ ...storyReward, denied: true }); return; }
    celebrate("boost");
    setStoryReward({ speciesId: storyReward.speciesId, granted: true, grants: storyReward.grants + 1, unlocked: granted.unlocked });
    if (granted.unlocked) {
      // 해금 안내 모달이 이어서 뜨도록 스토리 모달은 닫는다.
      setStorySpeciesId(null);
      setStoryEnded(false);
      setActiveSpeciesId(storyReward.speciesId);
      setMenuOpen(false);
    }
  };

  // 영상 로드 실패는 시청 완료가 아니다. 보상을 지급하지 않고 안내만 한다.
  const handleStoryFailed = () => {
    setStoryEnded(true);
    setStoryReward((prev) => (prev && !prev.granted ? { ...prev, failed: true } : prev));
  };

  // 다시 보기로 두 번째 시청을 시작하면 이번 시청의 지급 상태를 풀어
  // 끝까지 봤을 때 두 번째 보상(해금)이 지급되게 한다.
  const handleStoryReplay = () => {
    setStoryEnded(false);
    setStoryReward((prev) => (prev?.granted && !prev.unlocked ? { ...prev, granted: false, failed: false, denied: false } : prev));
  };

  const closeStory = () => {
    playSoftTap();
    // 체험이 시작됐으면 그 친구로 바로 전환해 메뉴 안에서 시간이 녹지 않게 한다.
    if (storyReward && storyReward.grants > 0 && !storyReward.unlocked) {
      setActiveSpeciesId(storyReward.speciesId);
      setMenuOpen(false);
      setMainToast(`체험 시작! 달성도 +${AD_BOOST_PERCENT}%와 별사탕 1개, 5분 동안 미리 만져볼 수 있어요.${adStarsLeftToday > 0 && AD_BOOST_DAILY_LIMIT - adBoostsUsedToday(daily, storyReward.speciesId) > 0 ? " 한 번 더 보면 해금돼요." : " 오늘 보상은 여기까지예요."}`);
    }
    setStoryReward(null);
    setStorySpeciesId(null);
    setStoryEnded(false);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key !== "Escape") return; if (resetConfirmOpen) setResetConfirmOpen(false); else if (storySpeciesId) closeStory(); else if (menuOpen) setMenuOpen(false); };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => {
    if (justUnlocked) setStoryEnded(false);
  }, [justUnlocked]);

  const selectSpecies = (speciesId: MalangSpeciesId) => {
    playSoftTap();
    setActiveSpeciesId(speciesId);
    if (tourActive && tourStep === 1 && speciesId !== activeSpeciesId) advanceTutorialTour(2);
    setMenuOpen(false);
    const recommendedBackgroundId = RECOMMENDED_BACKGROUND[speciesId];
    if (!tourActive && recommendedBackgroundId !== backgroundId && isBackgroundUnlocked(recommendedBackgroundId)) {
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

  // 모달 큐: 한 번에 하나만 보여주고, 닫으면 다음 안내가 이어서 뜬다.
  const activeModal = tutorialActive && tutorial.step >= TUTORIAL_SPECIES.length
    ? "tutorialBonus"
    : justUnlocked
      ? "unlock"
      : storySpeciesId
        ? "story"
        : tutorial.done && !tutorial.guideSeen && tourStep >= TUTORIAL_TOUR_STEPS
          ? "tutorialGuide"
      : updateNoticeOpen && !tutorialActive && !tourActive
        ? "update"
        : bgSuggestion && !tutorialActive && !tourActive
          ? "bg"
          : null;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (resetConfirmOpen) setResetConfirmOpen(false);
      else if (menuOpen && !activeModal) {
        // Escape도 투어 규칙을 따른다. 시트 안 단계에서는 닫히지 않는다.
        if (tourActive && (tourStep === 1 || tourStep === 3 || tourStep === 6 || tourStep === 7)) return;
        setMenuOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [menuOpen, activeModal, resetConfirmOpen, tourActive, tourStep, advanceTutorialTour]);

  // 별사탕 알림: 렌더 조건과 자동 사라짐 타이머가 같은 가시성 값을 본다.
  // 미션 알림(4.2초)이나 해금 등 모달에 가려진 동안 타이머가 먼저 끝나면
  // 보상/업적 알림이 보이기 전에 삭제된다. 보이게 되는 순간부터 3.5초를
  // 세고, 다시 가려지면 타이머를 취소해 다음 표시 때 새로 센다.
  const starToastVisible = Boolean(starToast) && completedMissionTitles.length === 0 && !activeModal;
  useEffect(() => {
    if (!starToastVisible) return;
    const timer = window.setTimeout(() => dismissStarToast(), 3500);
    return () => window.clearTimeout(timer);
  }, [starToast, starToastVisible, dismissStarToast]);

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

  const activeTitle = SECTION_TITLES[activeSection];

  return (
    <main className="softbody-app" data-background={background.id} style={{ "--softbody-bg": background.value } as CSSProperties} onClickCapture={guardTourClick}>
      <div
        className={BACKGROUND_IMAGES[background.id] ? "background-scene painted" : "background-scene"}
        aria-hidden="true"
        style={BACKGROUND_IMAGES[background.id] ? { backgroundImage: BACKGROUND_THUMBNAILS[background.id] ? `url(${BACKGROUND_IMAGES[background.id]}), url(${BACKGROUND_THUMBNAILS[background.id]})` : `url(${BACKGROUND_IMAGES[background.id]})`, backgroundPosition: "center", backgroundSize: "cover", backgroundRepeat: "no-repeat" } : undefined}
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
        onAffectionTick={handleAffectionTick}
        onTutorialAction={handleTutorialAction}
        tutorialActive={Boolean(tutorialSpeciesId)}
        paused={menuOpen || activeModal !== null}
      />
      <TouchEffects speciesId={activeSpeciesId} />
      {tutorialSpeciesId && (
        <section className="tutorial-banner" aria-label="튜토리얼 미션">
          <span className="tutorial-step">{tutorial.step + 1} / {TUTORIAL_SPECIES.length}</span>
          <div className="tutorial-copy">
            <strong>{TUTORIAL_MISSIONS[tutorialSpeciesId].title}</strong>
            <span>{tutorialSpeciesId === "rocket" && tutorialMissionProgress >= 1 ? "발사! 날아가는 모습을 지켜보세요" : TUTORIAL_MISSIONS[tutorialSpeciesId].guide}</span>
            <span className="tutorial-progress" aria-label={`미션 진행 ${tutorialMissionProgress.toFixed(tutorialSpeciesId === "cloud" ? 1 : 0)} / ${TUTORIAL_MISSIONS[tutorialSpeciesId].target} ${TUTORIAL_MISSIONS[tutorialSpeciesId].unit}`}>
              <span className="tutorial-progress-bar" aria-hidden="true"><span style={{ width: `${Math.min(100, (tutorialMissionProgress / TUTORIAL_MISSIONS[tutorialSpeciesId].target) * 100)}%` }} /></span>
              <b>{tutorialSpeciesId === "cloud" ? tutorialMissionProgress.toFixed(1) : Math.floor(tutorialMissionProgress)} / {TUTORIAL_MISSIONS[tutorialSpeciesId].target} {TUTORIAL_MISSIONS[tutorialSpeciesId].unit}</b>
            </span>
          </div>
          <div className="tutorial-actions" aria-label="튜토리얼 건너뛰기 선택">
            <button
              type="button"
              className="tutorial-skip-step"
              aria-label={tutorial.replay ? "현재 단계만 건너뛰고 다음 단계로 가기" : "현재 단계만 건너뛰고 이 친구 받기"}
              onClick={() => {
                // 더블탭이 다음 미션까지 연달아 건너뛰지 않게 짧게 잠근다.
                const tappedAt = Date.now();
                if (tappedAt - lastTutorialSkipTapRef.current < 1200) return;
                lastTutorialSkipTapRef.current = tappedAt;
                playSoftTap();
                completeCurrentTutorialStep();
              }}
            >
              <span>현재 단계만</span>
              <strong>{tutorial.replay ? "다음 단계로" : "건너뛰고 받기"}</strong>
            </button>
            <button
              type="button"
              className="tutorial-skip-all"
              aria-label={tutorial.replay ? "튜토리얼 미션 전체 건너뛰고 안내로 가기" : "튜토리얼 미션 전체 건너뛰고 모두 받은 뒤 보너스 친구 고르기"}
              onClick={() => { playSoftTap(); resetTutorialCompletionGuard(); skipTutorialMissions(); }}
            >
              <span>미션 전체</span>
              <strong>{tutorial.replay ? "안내로 바로 가기" : "모두 받고 보너스 선택"}</strong>
            </button>
          </div>
        </section>
      )}
      {tutorialSpeciesId && !(tutorialSpeciesId === "rocket" && tutorialMissionProgress >= 1) && (
        <div className={`tutorial-gesture tutorial-gesture-${tutorialSpeciesId}`} aria-hidden="true">
          <svg viewBox="0 0 180 180" role="presentation">
            <defs>
              <marker id="tutorial-arrow-head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#e76f51" />
              </marker>
            </defs>
            {tutorialSpeciesId === "cloud" && (
              <g>
                {/* 양손 엄지를 위아래로 번갈아 민다: 왼엄지 위로, 오른엄지 아래로 */}
                <path className="gesture-arrow" d="M 54 110 L 54 56" markerEnd="url(#tutorial-arrow-head)" />
                <path className="gesture-arrow" d="M 126 56 L 126 110" markerEnd="url(#tutorial-arrow-head)" />
                <GestureThumb className="gesture-thumb-left-spin" angle={32} />
                <GestureThumb className="gesture-thumb-right-spin" angle={-32} />
              </g>
            )}
            {tutorialSpeciesId === "beachBall" && (
              <g>
                {/* 돌리지 않고 옆으로 쭉 당겼다 놓는다 */}
                <path className="gesture-arrow" d="M 56 62 L 118 62" markerEnd="url(#tutorial-arrow-head)" />
                <GestureThumb className="gesture-finger-side-pull" />
              </g>
            )}
            {tutorialSpeciesId === "potato" && (
              <g>
                {/* 양손 엄지로 양쪽을 잡고 바깥쪽으로 쫘압 당긴다 */}
                <path className="gesture-arrow" d="M 70 62 L 46 62" markerEnd="url(#tutorial-arrow-head)" />
                <path className="gesture-arrow" d="M 110 62 L 134 62" markerEnd="url(#tutorial-arrow-head)" />
                <GestureThumb className="gesture-thumb-left-pull" angle={32} />
                <GestureThumb className="gesture-thumb-right-pull" angle={-32} />
              </g>
            )}
            {tutorialSpeciesId === "rocket" && (
              <g>
                {/* 한 손가락으로 로켓 몸통보다 아래(발사 부위)를 잡고 아래로 쭉 당겼다 놓는다 */}
                <path className="gesture-arrow gesture-rocket-down" d="M 58 58 L 58 126" markerEnd="url(#tutorial-arrow-head)" />
                <path className="gesture-arrow gesture-rocket-up" d="M 126 126 L 126 30" markerEnd="url(#tutorial-arrow-head)" />
                <GestureThumb className="gesture-finger-rocket" />
              </g>
            )}
          </svg>
        </div>
      )}
      {tourActive && !(menuOpen && (tourStep === 5 || tourStep === 8)) && (
        <section className={tourStep === 8 ? "tutorial-banner tutorial-tour-banner tour-chip-step" : "tutorial-banner tutorial-tour-banner"} aria-label="화면 안내">
          <span className="tutorial-step">{tourStep + 1} / {TUTORIAL_TOUR_STEPS}</span>
          <div className="tutorial-copy">
            <strong>{TUTORIAL_TOUR_GUIDES[tourStep].title}</strong>
            <span>{TUTORIAL_TOUR_GUIDES[tourStep].guide}</span>
          </div>
          <div className="tutorial-actions">
            <button type="button" className="tutorial-skip-tour-step" onClick={() => skipTutorialTourStep()}>이 단계 건너뛰기</button>
            <button type="button" className="tutorial-skip-tour" onClick={() => { playSoftTap(); skipTutorialTour(); }}>화면 안내 전체 건너뛰기</button>
          </div>
        </section>
      )}
      {tutorialIntro && (
        <section className="tutorial-intro-card" role="status" aria-live="polite" aria-label="새 친구 등장">
          <SpeciesThumbnail speciesId={tutorialIntro.speciesId} className="tutorial-intro-thumbnail" />
          <div>
            <strong>{MALANG_SPECIES[tutorialIntro.speciesId].displayName}{tutorialIntro.replay ? " 다시 만나기" : " 획득!"}</strong>
            <span>“{SPECIES_STORIES[tutorialIntro.speciesId].quote}”</span>
            <small>{tutorialIntro.replay ? "다시 보기 중이라 별사탕은 다시 받지 않아요." : `별사탕 +${STAR_PER_UNLOCK}개 · 풀 이야기는 도감에서 다시 볼 수 있어요.`}</small>
          </div>
          <button type="button" onClick={dismissTutorialIntro} aria-label="등장 안내 닫기">×</button>
        </section>
      )}
      {activeModal === "tutorialBonus" && (
        <div className="starter-choice-backdrop" role="dialog" aria-modal="true" aria-label="튜토리얼 보너스 친구 고르기">
          <section className="starter-choice tutorial-bonus">
            <span className="update-notice-kicker">튜토리얼 완료!</span>
            <strong>보너스로 한 친구 더 골라보세요</strong>
            <p>원하는 친구를 골라요. 고른 친구는 등장 영상으로 만나고, 매칭 배경과 별사탕 5개도 함께 받아요.</p>
            <div className="starter-choice-grid tutorial-bonus-grid">
              {TUTORIAL_BONUS_CHOICES.map((speciesId) => {
                const item = shopItems.find((entry) => entry.speciesId === speciesId);
                const alreadyOwned = ownedSpecies.includes(speciesId);
                return (
                  <button type="button" key={speciesId} disabled={alreadyOwned} aria-label={alreadyOwned ? `${MALANG_SPECIES[speciesId].displayName}, 이미 보유 중` : undefined} onClick={() => { playSoftTap(); if (chooseTutorialBonus(speciesId)) { setActiveSpeciesId(speciesId); setBackgroundId(RECOMMENDED_BACKGROUND[speciesId]); safeStorageSet(BACKGROUND_KEY, RECOMMENDED_BACKGROUND[speciesId]); } }}>
                    <SpeciesThumbnail speciesId={speciesId} className="starter-thumbnail" />
                    <span className="mbti-tag">{alreadyOwned ? "보유 중" : item?.mbti}</span>
                    <strong>{MALANG_SPECIES[speciesId].displayName}</strong>
                    <span className="starter-choice-description">{alreadyOwned ? "이미 함께해요" : item?.trait}</span>
                  </button>
                );
              })}
            </div>
            <button type="button" className="tutorial-bonus-skip" onClick={() => { playSoftTap(); skipTutorialBonus(); }}>
              {TUTORIAL_BONUS_CHOICES.every((speciesId) => ownedSpecies.includes(speciesId)) ? "모두 함께하고 있어요 · 시작하기" : "보너스 없이 시작하기"}
            </button>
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
      {starToastVisible && (
        <div className="mission-toast star-toast" role="status" aria-live="polite">
          <span>{starToast}</span>
          <button type="button" onClick={dismissStarToast} aria-label="별사탕 알림 닫기">×</button>
        </div>
      )}
      {activeModal === "tutorialGuide" && (
        <div className="update-notice-backdrop" role="dialog" aria-modal="true" aria-label="콩떡마을 시작 안내">
          <section className="update-notice tutorial-guide">
            <span className="update-notice-kicker">튜토리얼 완료!</span>
            <strong>이제 콩떡마을 시작해요</strong>
            <div className="tutorial-guide-list">
              <p><b>⭐ 별 100개 모으기</b><span>해금·미션·출석·광고로 별사탕을 모아요. 100개가 되면 히든 별말랑이가 찾아와요.</span></p>
              <p><b>📺 광고 보면 달성도 +50%</b><span>광고를 끝까지 보면 5분 체험과 달성도 +50%, 별사탕 1개를 받아요. 해금되는 회차엔 체험 없이 바로 해금돼요.</span></p>
              <p><b>💗 진행도 보기</b><span>왼쪽 위 칩에서 집중 중인 친구 달성도를 봐요. 별 모으기 탭에서 집중 친구를 바꿀 수 있어요.</span></p>
              <p><b>🖼️ 배경 바꾸기</b><span>설정에서 배경을 바꿔요. 친구를 해금하면 그 친구 매칭 배경도 함께 열려요.</span></p>
            </div>
            <div className="update-notice-actions">
              <button type="button" onClick={() => { playSoftTap(); dismissTutorialGuide(); closeUpdateNotice(); }}>시작하기</button>
            </div>
          </section>
        </div>
      )}
      {activeModal === "update" && (
        <div className="update-notice-backdrop" role="dialog" aria-modal="true" aria-label="콩떡이 이용 안내">
          <section className="update-notice">
            <span className="update-notice-kicker">처음 오셨나요?</span>
            <strong>내 MBTI 콩떡이, 직접 만져보세요</strong>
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
                <span>🔄 <b>양손 엄지로 돌리기</b></span>
              </div>
            </div>
            <div className="update-notice-actions">
              <button type="button" onClick={() => { playSoftTap(); closeUpdateNotice(); }}>만져보기</button>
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
      {activeModal === "bg" && bgSuggestion && (
        <div className="bg-suggestion-backdrop" role="dialog" aria-modal="true" aria-label="추천 배경 안내">
          <section className="bg-suggestion">
            <strong>{shopItems.find((item) => item.speciesId === bgSuggestion.speciesId)?.name ?? MALANG_SPECIES[bgSuggestion.speciesId].displayName}에게 어울리는 배경으로 바꿀까요?</strong>
            <span>{backgroundOptions.find((option) => option.id === bgSuggestion.backgroundId)?.name} 배경을 추천해요.</span>
            <div className="bg-suggestion-actions">
              <button type="button" onClick={dismissBgSuggestion}>괜찮아요</button>
              <button type="button" onClick={acceptBgSuggestion}>배경 바꾸기</button>
            </div>
          </section>
        </div>
      )}
      {activeModal === "unlock" && justUnlocked && (
        <div className="unlock-announcement-backdrop" role="dialog" aria-modal="true" aria-label="새로운 콩떡이 이야기">
          <section className="unlock-announcement story-modal">
            <button type="button" className="story-skip" onClick={() => { playSoftTap(); dismissUnlockAnnouncement(); }} aria-label="영상 닫기">✕ 닫기</button>
            <UnlockVideo speciesId={justUnlocked} onEnded={() => setStoryEnded(true)} onReplay={() => setStoryEnded(false)} />
            <span className="story-kicker">새로운 말랑이가 나타났어요!</span>
            <strong>{MALANG_SPECIES[justUnlocked].displayName} · {SPECIES_STORIES[justUnlocked].title}</strong>
            <span className="story-role">{SPECIES_STORIES[justUnlocked].role} · 매칭 배경 {backgroundOptions.find((option) => option.id === RECOMMENDED_BACKGROUND[justUnlocked])?.name}도 함께 열렸어요</span>
            {storyEnded && (
              <blockquote className="story-quote">“{SPECIES_STORIES[justUnlocked].quote}”</blockquote>
            )}
            <div className="unlock-announcement-actions">
              {storyEnded && (
                <>
                  <button type="button" onClick={() => { playSoftTap(); dismissUnlockAnnouncement(); }}>만져보기</button>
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
                    매칭 배경에서 지금 만나기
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
            <UnlockVideo
              key={storySpeciesId}
              speciesId={storySpeciesId}
              onEnded={handleStoryEnded}
              onFailed={handleStoryFailed}
              onReplay={handleStoryReplay}
              hideReplay={!!storyReward?.granted && !storyReward.unlocked && (adStarsLeftToday <= 0 || AD_BOOST_DAILY_LIMIT - adBoostsUsedToday(daily, storyReward.speciesId) <= 0)}
            />
            <span className="story-kicker">{storyReward ? "광고 대신 스토리 보고 달성도 올리기" : "이야기 다시보기"}</span>
            <strong>{MALANG_SPECIES[storySpeciesId].displayName} · {SPECIES_STORIES[storySpeciesId].title}</strong>
            <span className="story-role">{SPECIES_STORIES[storySpeciesId].role} · 매칭 배경 {backgroundOptions.find((option) => option.id === RECOMMENDED_BACKGROUND[storySpeciesId])?.name}</span>
            {storyReward?.failed && !storyReward.granted && (
              <p className="ad-restricted-note">영상을 불러오지 못해 보상이 지급되지 않았어요. 닫고 다시 시도해 주세요.</p>
            )}
            {storyReward?.denied && !storyReward.granted && (
              <p className="ad-restricted-note">오늘 받을 수 있는 보상을 다 받았어요. 내일 다시 만나요.</p>
            )}
            {storyReward && !storyReward.granted && !storyReward.failed && !storyReward.denied && (
              <p className="ad-restricted-note">{storyReward.grants > 0 ? "한 번 더 끝까지 보면 해금돼요." : (progressMap[storyReward.speciesId] ?? 0) + AD_BOOST_PERCENT >= 100 ? `끝까지 보면 달성도 +${AD_BOOST_PERCENT}%로 바로 해금돼요.` : `끝까지 보면 달성도 +${AD_BOOST_PERCENT}%와 별사탕 1개를 받아요. 한 번 더 보면 해금돼요.`}</p>
            )}
            {storyReward?.granted && !storyReward.unlocked && (
              <p className="ad-restricted-note">달성도 +{AD_BOOST_PERCENT}% 받았어요! {adStarsLeftToday > 0 && AD_BOOST_DAILY_LIMIT - adBoostsUsedToday(daily, storyReward.speciesId) > 0 ? "영상 다시 보기로 한 번 더 보면 해금돼요." : "오늘은 여기까지예요. 내일 한 번 더 보면 해금돼요."}</p>
            )}
            {storyEnded && (
              <blockquote className="story-quote">“{SPECIES_STORIES[storySpeciesId].quote}”</blockquote>
            )}
            <div className="unlock-announcement-actions">
              {storyEnded && (
                <button type="button" onClick={closeStory}>{storyReward && storyReward.grants > 0 && !storyReward.unlocked ? "체험하러 가기" : "닫기"}</button>
              )}
            </div>
          </section>
        </div>
      )}
      {(progressChipOn || (tourActive && tourStep === 8)) && !menuOpen && focusSpecies && !tutorialActive && (!tourActive || tourStep === 8) && (
        <button
          type="button"
          className={tourActive && tourStep === 8 ? "progress-chip tour-highlight" : "progress-chip"}
          aria-label={`${MALANG_SPECIES[focusSpecies].displayName} 달성도 ${focusPercent}%, 별 모으기 탭 열기`}
          onClick={() => { if (tourActive && tourStep === 8) advanceTutorialTour(9); openSection("progress"); }}
        >
          <SpeciesThumbnail speciesId={focusSpecies} className="progress-chip-thumbnail" />
          <span className="progress-chip-copy">
            <span>{MALANG_SPECIES[focusSpecies].displayName} {focusPercent}%</span>
            <span className="affection-bar" aria-hidden="true"><span style={{ width: focusPercent + "%" }} /></span>
          </span>
          {percentGain && <span className="percent-gain" key={percentGain.id}>+{percentGain.amount}%</span>}
        </button>
      )}
      {mainToast && !menuOpen && !starToastVisible && completedMissionTitles.length === 0 && (
        <div className="mission-toast" role="status" aria-live="polite">
          <span>{mainToast}</span>
          <button type="button" onClick={() => setMainToast(null)} aria-label="알림 닫기">×</button>
        </div>
      )}
      {!menuOpen && !tutorialActive && (
        <nav className="quick-dock" aria-label="빠른 메뉴">
          <button type="button" className={tourActive && tourStep === 0 ? "tour-highlight" : undefined} onClick={() => { if (tourActive && tourStep === 0) advanceTutorialTour(1); openSection("collection"); }}>보관함</button>
          <button type="button" className={tourActive && tourStep === 4 ? "tour-highlight" : undefined} onClick={() => { if (tourActive && tourStep === 4) advanceTutorialTour(5); openSection("shop"); }}>도감</button>
          <button type="button" className={tourActive && tourStep === 5 ? "tour-highlight" : undefined} onClick={() => { if (tourActive && tourStep === 5) advanceTutorialTour(6); openSection("progress"); }}>별 모으기</button>
          <button type="button" className={tourActive && tourStep === 2 ? "tour-highlight" : undefined} onClick={() => { if (tourActive && tourStep === 2) advanceTutorialTour(3); openSection("settings"); }}>설정</button>
        </nav>
      )}
      {resetConfirmOpen && (
        <div className="update-notice-backdrop" role="dialog" aria-modal="true" aria-label="데이터 초기화 확인">
          <section className="update-notice">
            <strong>저장된 데이터를 지울까요?</strong>
            <span>보유한 콩떡이·달성도·별사탕·도장판·튜토리얼 진행·배경과 소리 등 설정이 삭제되며 되돌릴 수 없어요. 튜토리얼과 이용 안내가 다시 표시돼요. 오늘의 광고·미션 기록, 광고 제한 기록, 오늘 출석 도장을 받은 기록(오늘은 다시 받을 수 없어요), 알림 동의 기록은 유지돼요. 연속 방문·계절 도장·최고 기록도 삭제돼요.</span>
            <div className="update-notice-actions">
              <button type="button" onClick={() => setResetConfirmOpen(false)}>취소</button>
              <button type="button" onClick={resetSavedData}>지우기</button>
            </div>
          </section>
        </div>
      )}
      {menuOpen && (
        <button type="button" className="menu-backdrop" aria-label="메뉴 닫기" onClick={closeMenu} />
      )}
      {menuOpen && (
        <section className="menu-sheet" aria-label="말랑말랑콩떡이 메뉴" ref={menuSheetRef}>
          <div className="menu-header">
            <div>
              <strong>{activeTitle}</strong>
              <span>{SECTION_DESCRIPTIONS[activeSection]}</span>
            </div>
            <button type="button" onClick={closeMenu} aria-label="메뉴 닫기">×</button>
          </div>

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
                  const label = item.speciesId === activeSpeciesId ? "만지는 중" : status === "rented" ? "체험 " + rentalRemainingLabel + " 남음" : "보유 중";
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
                        <button type="button" className={tourActive && tourStep === 1 && item.speciesId === tourCollectionTargetId ? "tour-highlight" : undefined} disabled={item.speciesId === activeSpeciesId} onClick={() => selectSpecies(item.speciesId!)}>
                          {item.speciesId === activeSpeciesId ? "만지는 중" : "이 콩떡이 만지기"}
                        </button>
                        {item.speciesId && <button type="button" onPointerDown={() => void preloadUnlockVideo(item.speciesId!)} onClick={() => openStory(item.speciesId!)}>스토리 다시보기</button>}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {activeSection === "settings" && (
            <section className="settings-panel" aria-label="설정">
              <div className="settings-row settings-replay-row">
                <div>
                  <strong>튜토리얼 다시 보기</strong>
                  <span>미션과 화면 안내를 처음부터 다시 볼 수 있어요</span>
                </div>
                <button type="button" className="settings-replay-tutorial" onClick={replayTutorial}>다시 보기</button>
              </div>
              <div className="settings-row">
                <div>
                  <strong>진동</strong>
                  <span>켜면 콩떡이의 말랑한 반응이 더 잘 느껴져요</span>
                </div>
                <button className={hapticsOn ? "toggle-button on" : "toggle-button"} type="button" onClick={toggleHaptics} aria-pressed={hapticsOn} aria-label="진동">
                  <span>{hapticsOn ? "ON" : "OFF"}</span>
                </button>
              </div>
              <div className="settings-row">
                <div>
                  <strong>효과음</strong>
                  <span>콩떡이를 만질 때 귀여운 소리가 나요</span>
                </div>
                <button className={soundsOn ? "toggle-button on" : "toggle-button"} type="button" onClick={toggleSounds} aria-pressed={soundsOn} aria-label="효과음">
                  <span>{soundsOn ? "ON" : "OFF"}</span>
                </button>
              </div>
              <div className="settings-row">
                <div>
                  <strong>배경음악</strong>
                  <span>오르골 BGM과 배경 소리(파도·새소리·풀벌레)가 흘러요</span>
                </div>
                <button className={musicOn ? "toggle-button on" : "toggle-button"} type="button" onClick={toggleMusic} aria-pressed={musicOn} aria-label="배경음악">
                  <span>{musicOn ? "ON" : "OFF"}</span>
                </button>
              </div>
              <div className="settings-row">
                <div>
                  <strong>진행 칩</strong>
                  <span>메인 화면 왼쪽 위 달성도 퍼센트 칩을 보여요</span>
                </div>
                <button className={progressChipOn ? "toggle-button on" : "toggle-button"} type="button" onClick={toggleProgressChip} aria-pressed={progressChipOn} aria-label="진행 표시">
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
                <button className={notificationOn ? "toggle-button on" : "toggle-button"} type="button" onClick={toggleNotification} aria-pressed={notificationOn} aria-label="알림">
                  <span>{notificationOn ? "ON" : "OFF"}</span>
                </button>
              </div>
              )}
              <div className="settings-row colors">
                <div>
                  <strong>배경</strong>
                  <span>친구를 해금하면 매칭 배경도 함께 열려요</span>
                </div>
                <div className="background-options" role="list" aria-label="배경 선택">
                  {backgroundOptions
                    .filter((option) => option.id !== "wishStar" || starOwned)
                    .map((option) => {
                      const owner = backgroundOwnerId(option.id);
                      const unlocked = isBackgroundUnlocked(option.id);
                      return (
                        <button
                          className={`${option.id === backgroundId ? "background-option selected" : "background-option"}${unlocked ? "" : " locked"}${tourActive && tourStep === 3 && option.id === tourBackgroundTargetId ? " tour-highlight" : ""}`}
                          data-background-preview={option.id}
                          key={option.id}
                          type="button"
                          disabled={!unlocked}
                          onClick={() => chooseBackground(option.id)}
                          onPointerDown={() => unlocked && preloadBackground(option.id)}
                          onMouseEnter={() => unlocked && preloadBackground(option.id)}
                          style={{ "--background-preview": option.value, ...((unlocked ? BACKGROUND_THUMBNAILS[option.id] : BACKGROUND_LOCKED_THUMBNAILS[option.id]) ? { backgroundImage: `url(${unlocked ? BACKGROUND_THUMBNAILS[option.id] : BACKGROUND_LOCKED_THUMBNAILS[option.id]}), ${option.value}` } : {}) } as CSSProperties}
                          aria-label={unlocked ? option.name + " 배경" : `${option.name} 배경, ${owner ? MALANG_SPECIES[owner].displayName : ""} 해금 시 열림`}
                          aria-pressed={option.id === backgroundId}
                        >
                          <span>{unlocked ? option.name : <><b>{option.name}</b><small>{owner ? MALANG_SPECIES[owner].displayName.replace(/콩떡이$/, "") : ""} 해금 시 열림</small></>}</span>
                        </button>
                      );
                    })}
                </div>
              </div>
              <div className="settings-row">
                <div>
                  <strong>앱 정보</strong>
                  <span>말랑말랑콩떡이 · 버전 0.2.0</span>
                  <span>© 2026 말랑말랑콩떡이. All rights reserved.</span>
                  <span>문의: minsu0192@naver.com</span>
                  <span className="sns-note">인스타그램에서 @ddoksoon_dari 검색해 보세요</span>
                  <span className="sns-note">유튜브에서 말랑말랑콩떡이 검색해 보세요</span>
                </div>
              </div>
              <details className="settings-row">
                <summary><strong>도움말</strong></summary>
                <p><b>⭐ 별 100개 모으기</b><br />친구 해금(5개), 오늘 미션·출석·광고 미리보기(1개씩), 놀이 미션(2분마다 1개, 하루 최대 10개)으로 별사탕을 모아요. 100개가 되면 시즌1 최종 보상 히든 별말랑이가 찾아와요. 진행 상황은 별 모으기 탭에서 볼 수 있어요.</p>
                <p><b>📺 광고 보상</b><br />광고를 끝까지 보면 5분 체험과 달성도 +50%, 별사탕 1개를 함께 받아요. 달성도가 100%에 닿아 해금되는 회차에는 체험 없이 바로 해금되고, 해금 별사탕 5개도 함께 받아요. 캐릭터별 하루 2회, 전체 하루 6회까지예요.</p>
                <p><b>💗 진행도(달성도)</b><br />콩떡이를 만지는 동안 집중 중인 친구의 달성도가 올라가요. 왼쪽 위 칩에서 현재 달성도를 보고, 별 모으기 탭에서 집중 친구를 바꿀 수 있어요. 100%가 되면 해금되고 매칭 배경도 열려요.</p>
                <p><b>🖼️ 배경 바꾸기</b><br />설정 &gt; 배경에서 바꿀 수 있어요. 매칭 배경은 해당 친구를 해금할 때 함께 열리고, 보관함에서 친구를 고르면 어울리는 배경을 추천해줘요.</p>
                <p><b>🎬 광고 제한 중 스토리 보상</b><br />광고가 잠시 쉬는 동안에는 스토리를 끝까지 보면 광고와 같은 보상(5분 체험·달성도 +50%·별사탕 1개)을 받아요. 캐릭터별 하루 2회, 전체 하루 6회로 광고와 한도를 함께 써요.</p>
                <p><b>🎬 스토리 다시보기</b><br />튜토리얼 친구들의 풀 이야기는 도감·보관함의 스토리 다시보기에서 볼 수 있어요.</p>
                <p>다시 보기에서는 캐릭터와 별사탕을 다시 받지 않고, 보너스 선택 구간은 건너뛰어요.</p>
              </details>
              <details className="settings-row">
                <summary><strong>개인정보처리방침</strong></summary>
                <p>이 앱은 회원가입 없이 이용할 수 있으며, 앱 안에서 이름·연락처를 입력받지 않습니다. 보유한 콩떡이, 달성도·미션·별사탕·도장 기록, 체험 상태, 튜토리얼 진행, 선택한 콩떡이와 배경, 진동·효과음·배경음악·진행 칩 설정, 오늘의 광고 보상·미션 기록과 광고 제한 기록, 출석 도장 수령일, 알림 동의 여부, 안내 확인 여부는 기기 안 저장소(localStorage)에 저장됩니다(일부 기록은 복구를 위한 백업 사본도 함께 저장됩니다). 이 기기 저장 데이터는 운영자 서버로 전송되지 않으며, 앱을 이용하는 동안 기기에 보관되고, 아래 데이터 초기화로 삭제할 수 있습니다. 다만 오늘의 광고·미션 기록, 출석 도장 수령일, 알림 동의 기록은 초기화 후에도 유지됩니다.</p>
                <p>보상형 광고는 시청할 때 바로 불러오지 않고 앱 이용 중 미리 불러와 둡니다. 이 광고 사전 로드와 광고 시청 과정에서 토스애즈 등 광고 사업자가 광고 제공을 위해 광고 식별자, 기기 정보 등을 처리할 수 있으며, 이는 해당 사업자의 개인정보처리방침을 따릅니다. 오류 분석 도구(Sentry)가 설정된 빌드에서는 서비스 안정성 개선을 위해 오류 및 성능 정보(기기·브라우저 정보와 오류 내용)가 Sentry로 전송될 수 있습니다. 이 정보는 오류 확인과 서비스 개선 목적으로만 이용하고, 목적을 달성하거나 보유기간이 지나면 지체 없이 파기합니다.</p>
                <p>알림 받기에 동의한 경우 토스 앱 푸시·알림으로 기능성 알림이 발송될 수 있으며, 동의 철회는 토스 앱 전체 탭 &gt; 설정 &gt; 알림 &gt; 서비스별 알림에서 할 수 있습니다. 광고·혜택 안내 같은 마케팅 알림은 보내지 않습니다.</p>
                <p>문의 메일로 보내주신 내용과 이메일 주소는 문의 답변 목적으로만 이용하고, 답변 완료 후 1년간 보관한 뒤 파기합니다. 개인정보 열람·삭제 등 권리 행사는 아래 문의 이메일로 요청할 수 있습니다. 개인정보 보호 담당: minsu0192@naver.com. 시행일: 2026년 12월 21일.</p>
              </details>
              <details className="settings-row">
                <summary><strong>이용약관</strong></summary>
                <p>말랑말랑콩떡이는 캐릭터를 만지며 즐기는 힐링 미니앱입니다. 앱인토스는 만 19세 이상 이용자를 대상으로 제공됩니다. “소원을 이뤄주는 별말랑이”, “힐링” 같은 표현은 오락 목적의 연출이며 실제 효과를 보장하지 않습니다.</p>
                <p>말랑말랑콩떡이의 캐릭터, 이름, 일러스트, 영상, 대사, 음악 등 앱 내 콘텐츠에 대한 권리는 운영자 또는 정당한 권리자에게 있습니다. 사전 허락 없이 복제·배포·전송하거나 상업적으로 이용하거나, 이를 이용한 상품·이모티콘 등을 제작·판매할 수 없습니다. 개인적인 감상 목적의 화면 캡처와 출처를 밝힌 비영리 공유는 가능합니다.</p>
                <p>보상형 광고는 이용자가 직접 선택해 시청하는 경우에만 재생되며, 보상은 광고 시청 완료가 확인된 경우에만 지급됩니다. 광고 재고·네트워크 사정으로 광고가 제공되지 않거나 보상이 지급되지 않을 수 있으며, 이 경우에도 기본 기능은 이용할 수 있습니다. 광고 콘텐츠와 광고를 통해 이동한 외부 서비스에 대한 책임은 해당 광고주에게 있습니다. 자동화 도구나 변조된 방법으로 광고 보상을 부정하게 취득하는 행위는 금지됩니다. 별사탕 등 앱 내 재화는 현금 가치가 없으며 환전·양도·환불 대상이 아닙니다.</p>
                <p>기기 저장 데이터가 삭제되면 보유·달성도 등 기록이 복구되지 않을 수 있습니다. 광고 보상은 5분 체험과 달성도 +50%, 별사탕 1개를 함께 지급하며, 해금되는 회차에는 체험 없이 해금됩니다. 광고 제한 중에는 스토리 시청으로 같은 보상을 받을 수 있습니다. 일일 한도가 있습니다. 운영자의 고의 또는 중대한 과실이 없는 한, 기기·네트워크 사정으로 생긴 이용 장애나 데이터 손실에 대해서는 책임을 지지 않습니다.</p>
                <p>서비스 내용은 운영 사정에 따라 변경되거나 종료될 수 있으며, 중요한 변경이나 종료는 앱 안에서 미리 알립니다. 약관이 바뀌면 앱 안에 변경 내용과 시행일을 알리고, 시행일 이후 계속 이용하면 변경된 약관에 동의한 것으로 봅니다. 이 약관은 대한민국 법률을 따릅니다. 시행일: 2026년 12월 18일. 문의: minsu0192@naver.com</p>
              </details>
              <details className="settings-row">
                <summary><strong>서비스 안내</strong></summary>
                <p>이 앱의 캐릭터 성격 유형 코드(INTP, ENFP 등)와 설명은 재미를 위한 캐릭터 설정으로, 자체적으로 창작한 내용입니다. 공식 성격 검사나 심리 진단이 아니며, 검사 문항·공식 설명문을 사용하지 않았습니다.</p>
                <p>MBTI®는 Myers &amp; Briggs Foundation, Inc.의 등록상표이며, 본 앱은 해당 재단 및 The Myers-Briggs Company와 제휴·후원·승인 관계가 없습니다.</p>
                <p>“소원을 이뤄주는 별말랑이”와 “힐링” 표현은 오락 목적의 연출이며 실제 효과를 보장하지 않습니다.</p>
              </details>
              <details className="settings-row">
                <summary><strong>오픈소스 라이선스</strong></summary>
                <p>나눔스퀘어라운드 폰트: NAVER. SIL Open Font License 1.1에 따라 사용합니다.</p>
                <p>React, Three.js, Sentry 등 오픈소스 소프트웨어는 각 MIT 라이선스에 따라 사용합니다.</p>
              </details>
              <div className="settings-row">
                <div>
                  <strong>데이터 초기화</strong>
                  <span>보유·달성도·별사탕·튜토리얼·설정을 지워요. 오늘의 광고·미션·출석 기록과 알림 동의는 유지돼요</span>
                </div>
                <button
                  className="reset-button"
                  type="button"
                  onClick={() => setResetConfirmOpen(true)}
                >
                  초기화
                </button>
              </div>
            </section>
          )}

          {activeSection === "progress" && (
            <div className="shop-preview star-page" aria-label="별 모으기">
              <div className="shop-preview-header">
                <strong>별 모으기</strong>
                <span>별사탕 100개를 모으면 소원을 이뤄주는 별말랑이가 찾아와요</span>
              </div>
              {adNotice && <p className="ad-notice" role="status" aria-live="polite">{adNotice}</p>}

              <section className="star-hero" aria-label="소원 별사탕 병">
                <div className="star-hero-top">
                  <div>
                    <strong>{starOwned ? "소원이 이뤄졌어요!" : `소원까지 ${starRemaining}개`}</strong>
                    <span>{starOwned ? "시즌1 최종 보상 별말랑이와 함께하고 있어요." : "병이 가득 차는 날, 별말랑이가 찾아와요."}</span>
                  </div>
                  <div className="star-hero-count" aria-label={`별사탕 ${Math.min(starTotal, STAR_HIDDEN_GOAL)}개, ${STAR_HIDDEN_GOAL}개 중`}>
                    <strong>{Math.min(starTotal, STAR_HIDDEN_GOAL)}</strong>
                    <span>/ {STAR_HIDDEN_GOAL}개</span>
                  </div>
                </div>
                <div className="star-board" aria-hidden="true">
                  {Array.from({ length: STAR_HIDDEN_GOAL }, (_, i) => (
                    <span key={i} className={i < Math.min(starTotal, STAR_HIDDEN_GOAL) ? "star-candy filled" : "star-candy"} style={{ "--star-delay": `${(i % 10) * 90}ms` } as CSSProperties} />
                  ))}
                </div>
                <span className="affection-bar star-hero-bar" aria-hidden="true"><span style={{ width: Math.min(100, (starTotal / STAR_HIDDEN_GOAL) * 100) + "%" }} /></span>
                <p className="star-hero-note">
                  친구 해금 {STAR_PER_UNLOCK}개씩 · 미션·출석·광고 미리보기 {STAR_PER_MISSION}개씩 · 놀이 미션 하루 최대 {STAR_PLAY_MISSION_DAILY_MAX}개.
                  {starOwned
                    ? " 별말랑이와 함께하고 있어요."
                    : starTotal + maxStarsToday >= STAR_HIDDEN_GOAL
                      ? " 전부 모으면 오늘 100개를 채울 수 있어요."
                      : ` 오늘 모을 수 있는 별은 최대 ${maxStarsToday}개예요.`}
                </p>
              </section>

              <section className="star-ways" aria-label="오늘 별 모으는 법">
                <strong>오늘 별 모으는 법</strong>
                <div className="star-way-grid">
                  <div className="star-way">
                    <span className="star-way-icon" aria-hidden="true" />
                    <strong>친구 해금 +{STAR_PER_UNLOCK}개</strong>
                    <span>{remainingFriends > 0 ? `아직 ${remainingFriends}종 · 최대 ${remainingFriends * STAR_PER_UNLOCK}개` : "모든 친구와 함께해요"}</span>
                  </div>
                  <div className="star-way">
                    <span className="star-way-icon" aria-hidden="true" />
                    <strong>오늘 미션 +{STAR_PER_MISSION}개씩</strong>
                    <span>{missionsDoneToday}/{DAILY_MISSIONS.length}개 완료</span>
                  </div>
                  <div className="star-way">
                    <span className="star-way-icon" aria-hidden="true" />
                    <strong>출석 도장 +{STAR_PER_ATTENDANCE}개</strong>
                    <span>{canClaimStamp(starCandy) ? "오늘 아직 안 받았어요" : "오늘 받았어요"}</span>
                  </div>
                  <div className="star-way">
                    <span className="star-way-icon" aria-hidden="true" />
                    <strong>{adRestricted ? "스토리 시청" : "광고 미리보기"} +{STAR_PER_AD_PREVIEW}개씩</strong>
                    <span>{adRestricted ? "광고 제한 중이라 스토리 시청으로 받아요" : `오늘 보상 ${adPossibleToday}번 남음`}</span>
                  </div>
                  <div className="star-way">
                    <span className="star-way-icon" aria-hidden="true" />
                    <strong>놀이 미션 +1개씩</strong>
                    <span>2분마다 · 오늘 {playStarsToday}/{STAR_PLAY_MISSION_DAILY_MAX}개</span>
                  </div>
                  <div className="star-way star-way-wish">
                    <span className="star-way-icon" aria-hidden="true" />
                    <strong>소원 별말랑이</strong>
                    <span>{starOwned ? "함께하고 있어요" : `100개 모으면 찾아와요`}</span>
                  </div>
                </div>
              </section>

              <section className={tourActive && tourStep === 6 ? "mission-panel tour-highlight tour-tappable" : "mission-panel"} aria-label="오늘의 미션" onClick={() => { if (tourActive && tourStep === 6) { playSoftTap(); advanceTutorialTour(7); } }}>
                <strong>오늘의 미션</strong>
                <span>오늘 놀아준 시간 {Math.floor(daily.playMs / 60_000)}분 {Math.floor((daily.playMs % 60_000) / 1000)}초 · 보상은 집중 중인 콩떡이에게 가요</span>
                {DAILY_MISSIONS.map((mission) => {
                  const done = daily.claimedMissionIds.includes(mission.id);
                  const percent = Math.min(100, Math.round((daily.playMs / mission.goalPlayMs) * 100));
                  return (
                    <div className="mission-row" key={mission.id}>
                      <span>{done ? "완료" : "진행 중"} · {mission.title} (+{mission.rewardPercent}% · 별사탕 {STAR_PER_MISSION}개)</span>
                      <span className="affection-bar" aria-hidden="true"><span style={{ width: percent + "%" }} /></span>
                    </div>
                  );
                })}
                <div className="mission-row">
                  <span>놀이 미션 · 2분 놀 때마다 별사탕 1개 (오늘 {playStarsToday}/{STAR_PLAY_MISSION_DAILY_MAX}개)</span>
                  <span className="affection-bar" aria-hidden="true"><span style={{ width: (playStarsToday / STAR_PLAY_MISSION_DAILY_MAX) * 100 + "%" }} /></span>
                </div>
              </section>

              <section className="mission-panel stamp-panel" aria-label="출석 도장판">
                <strong>오늘의 출석 도장</strong>
                <span>
                  매일 도장을 받으면 별사탕 {STAR_PER_ATTENDANCE}개를 병에 넣어요.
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
                </span>
                <span>
                  오늘의 행운 친구는 {MALANG_SPECIES[ownedForLucky[luckySpeciesIndex() % Math.max(1, ownedForLucky.length)] ?? VISIBLE_SPECIES_IDS[0]].displayName}예요.
                  오늘 이 친구와 놀면 집중 친구 달성도가 1.5배로 쌓여요.
                </span>
                <button type="button" disabled={!canClaimStamp(starCandy)} onClick={() => { playSoftTap(); claimStamp(); }}>
                  {canClaimStamp(starCandy) ? `오늘 도장 받고 별 ${STAR_PER_ATTENDANCE}개 받기` : "오늘 도장 받았어요 · 내일 또 만나요"}
                </button>
              </section>

              <div className="star-friends-head">
                <strong>친구 만나기</strong>
                <span>{ownedSpecies.filter((id) => id !== HIDDEN_SPECIES_ID).length}종과 함께하고 있어요 · 해금하면 별 {STAR_PER_UNLOCK}개와 매칭 배경이 열려요</span>
              </div>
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
                        <p className="star-unlock-note">해금하면 별사탕 {STAR_PER_UNLOCK}개 + {backgroundOptions.find((option) => option.id === RECOMMENDED_BACKGROUND[speciesId])?.name} 배경 열림</p>
                      </div>
                      <div className="shop-preview-actions">
                        <button type="button" className={tourActive && tourStep === 7 && speciesId === tourFocusTargetId ? "tour-highlight" : undefined} disabled={focusSpecies === speciesId} onClick={() => { playSoftTap(); selectFocusSpecies(speciesId); if (tourActive && tourStep === 7) advanceTutorialTour(8); }}>
                          {focusSpecies === speciesId ? "집중 중" : "이 콩떡이에 집중"}
                        </button>
                        {adRestricted ? (
                          <>
                            <p className="ad-restricted-note">광고는 잠시 쉬는 중이에요. 대신 스토리를 끝까지 보면 같은 보상을 받아요.</p>
                            <button type="button" disabled={boostsLeft <= 0 || adStarsLeftToday <= 0} onPointerDown={() => void preloadUnlockVideo(speciesId)} onClick={() => openStoryReward(speciesId)}>
                              {boostsLeft <= 0 || adStarsLeftToday <= 0 ? "오늘 스토리 보상 완료" : storyRewardLabel(speciesId)}
                            </button>
                          </>
                        ) : (
                          <button type="button" disabled={adLoadingSpeciesId !== null || boostsLeft <= 0 || adStarsLeftToday <= 0} onClick={() => handleAdReward(speciesId)}>
                            {adLoadingSpeciesId === speciesId ? "광고 불러오는 중…" : boostsLeft <= 0 || adStarsLeftToday <= 0 ? "오늘 광고 보상 완료" : !adSupported ? "광고는 토스 앱에서 볼 수 있어요" : !adReady ? "광고 준비 중…" : adRewardLabel(speciesId)}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
                {getUnlockQueue(ownedSpecies).length === 0 && <p className="all-friends-note">모든 콩떡이와 함께하고 있어요!</p>}
              </div>
            </div>
          )}

          {activeSection === "shop" && (
            <div className="shop-preview" aria-label="콩떡이 도감">
              <div className="shop-preview-header">
                <strong>콩떡이 도감</strong>
                <span>총 {visibleShopItems.length}종 · {ownedSpecies.filter((id) => id !== HIDDEN_SPECIES_ID).length}종과 함께하고 있어요</span>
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
                  const label = status === "owned" ? "보유 중" : status === "rented" ? "체험 " + rentalRemainingLabel + " 남음" : "아직 만나지 못함";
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
                          <button type="button" onPointerDown={() => void preloadUnlockVideo(item.speciesId!)} onClick={() => openStory(item.speciesId!)}>스토리 다시보기</button>
                        )}
                        {status === "locked" && item.speciesId && (adRestricted ? (
                          <>
                            <p className="ad-restricted-note">광고는 잠시 쉬는 중이에요. 대신 스토리를 끝까지 보면 같은 보상을 받아요.</p>
                            <button type="button" disabled={adStarsLeftToday <= 0 || AD_BOOST_DAILY_LIMIT - adBoostsUsedToday(daily, item.speciesId) <= 0} onPointerDown={() => void preloadUnlockVideo(item.speciesId!)} onClick={() => openStoryReward(item.speciesId!)}>
                              {adStarsLeftToday <= 0 || AD_BOOST_DAILY_LIMIT - adBoostsUsedToday(daily, item.speciesId) <= 0 ? "오늘 스토리 보상 완료" : storyRewardLabel(item.speciesId)}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={adLoadingSpeciesId !== null || adStarsLeftToday <= 0 || AD_BOOST_DAILY_LIMIT - adBoostsUsedToday(daily, item.speciesId) <= 0}
                            onClick={() => handleAdReward(item.speciesId!)}
                          >
                            {adLoadingSpeciesId === item.speciesId ? "광고 불러오는 중…" : adStarsLeftToday <= 0 || AD_BOOST_DAILY_LIMIT - adBoostsUsedToday(daily, item.speciesId) <= 0 ? "오늘 광고 보상 완료" : !adSupported ? "광고는 토스 앱에서 볼 수 있어요" : !adReady ? "광고 준비 중…" : adRewardLabel(item.speciesId)}
                          </button>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
              <p className="collection-notice">성격 유형 코드는 재미를 위한 캐릭터 설정이며 공식 검사·진단과 무관해요.</p>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
