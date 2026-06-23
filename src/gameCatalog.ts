import type {
  AchievementId,
  DecorItemId,
  DecorTag,
  EmotionTag,
  GiftId,
  HomeType,
  HouseAreaId,
  MalkongBreedId,
  MalkongEventKind,
  MalkongExpression,
  MalkongMotion,
  MalkongPersonality,
  MalkongSpecies,
  TitleId,
  TreatId
} from "./types";

export type ConsumableKind = "treat" | "gift";

export interface ConsumableCatalogItem {
  id: TreatId | GiftId;
  kind: ConsumableKind;
  name: string;
  description: string;
  affection: number;
  preferredBy?: MalkongSpecies[];
}

export interface DecorCatalogItem {
  id: DecorItemId;
  name: string;
  color: number;
  accent: number;
  defaultX: number;
  defaultY: number;
  tags: DecorTag[];
  homeTypes: HomeType[];
  interactions: DecorInteraction[];
}

export interface AchievementCatalogItem {
  id: AchievementId;
  name: string;
  description: string;
}

export interface HouseAreaCatalogItem {
  id: HouseAreaId;
  name: string;
  description: string;
  availableInB1: boolean;
  unlockHint: string;
  homeTypes: HomeType[];
}

export interface HomeCatalogItem {
  id: HomeType;
  name: string;
  description: string;
  unlockHint: string;
  price: number;
  areas: HouseAreaId[];
}

export interface EmotionCatalogItem {
  id: EmotionTag;
  name: string;
  tone: string;
  rewardTreatId: TreatId;
  expression: MalkongExpression;
  message: string;
}

export interface MalkongEventCatalogItem {
  id: string;
  kind: MalkongEventKind;
  title: string;
  message: string;
  motion: MalkongMotion;
  expression: MalkongExpression;
  areaIds?: HouseAreaId[];
  emotions?: EmotionTag[];
  personalities?: MalkongPersonality[];
  decorIds?: DecorItemId[];
  requiresPair?: boolean;
}

export interface PersonalityGuideItem {
  id: MalkongPersonality;
  summary: string;
  favoriteAreas: HouseAreaId[];
  favoriteMotions: MalkongMotion[];
  sampleLines: string[];
}

export interface BreedProfile {
  id: MalkongBreedId;
  species: MalkongSpecies;
  name: string;
  animalGroup: "dog" | "cat" | "rabbit" | "penguin";
  defaultPersonality: MalkongPersonality;
  favoriteDecor: DecorItemId;
  favoriteAreas: HouseAreaId[];
  story: string;
  lines: string[];
  render: BreedRenderProfile;
}

export interface BreedRenderProfile {
  body: string;
  belly: string;
  accent: string;
  outline: string;
  ear: "floppy" | "pointy" | "round" | "long" | "upright" | "penguin";
  tail: "curl" | "fluffy" | "short" | "none";
  pattern: "none" | "spots" | "mask" | "tuxedo" | "calico" | "husky" | "cheeks";
}

export interface DecorInteraction {
  id:
    | "sitBeside"
    | "lieOn"
    | "sitOn"
    | "inspect"
    | "playWith"
    | "hideIn"
    | "warmUp"
    | "snackWait"
    | "readBeside";
  motion: MalkongMotion;
  expression: MalkongExpression;
  durationMs: [number, number];
}

export const EXPRESSION_LABELS: Record<MalkongExpression, string> = {
  neutral: "기본",
  happy: "기쁨",
  delighted: "매우기쁨",
  sleepy: "졸림",
  surprised: "놀람",
  expecting: "기대",
  grumpy: "삐짐",
  relaxed: "편안함",
  full: "배부름",
  flustered: "당황"
};

export const MOTION_LABELS: Record<MalkongMotion, string> = {
  idle: "쉬는 중",
  walk: "산책 중",
  hop: "폴짝 중",
  sit: "앉아 있음",
  lieDown: "누워 있음",
  pickedUp: "들려 있음",
  wiggle: "바둥 중",
  happyHold: "좋아하는 중",
  dropLand: "착지 중",
  inspect: "구경 중"
};

export const PERSONALITY_LABELS: Record<MalkongPersonality, string> = {
  cheerful: "활발함",
  shy: "소심함",
  sleepy: "잠꾸러기",
  curious: "호기심",
  foodie: "먹보"
};

export const EMOTION_CATALOG: EmotionCatalogItem[] = [
  {
    id: "joy",
    name: "기쁨",
    tone: "햇살이 집 안에 오래 머물러요",
    rewardTreatId: "berry-cookie",
    expression: "delighted",
    message: "말콩이들이 오늘의 기쁜 마음을 폴짝폴짝 나눠 가졌어요."
  },
  {
    id: "tired",
    name: "피곤함",
    tone: "조명이 낮아지고 쉬는 시간이 길어져요",
    rewardTreatId: "milk-drop",
    expression: "sleepy",
    message: "말콩이가 조용히 옆자리를 비워 두었어요."
  },
  {
    id: "sad",
    name: "슬픔",
    tone: "집이 조금 더 부드럽고 조용해져요",
    rewardTreatId: "milk-drop",
    expression: "relaxed",
    message: "말콩이가 말없이 곁에 앉아 있어 주었어요."
  },
  {
    id: "anxious",
    name: "불안",
    tone: "작은 숨 고르기 이벤트가 잘 생겨요",
    rewardTreatId: "milk-drop",
    expression: "flustered",
    message: "말콩이가 천천히 고개를 갸웃하며 기다려 주었어요."
  },
  {
    id: "calm",
    name: "평온",
    tone: "집 전체가 잔잔한 하루로 흘러가요",
    rewardTreatId: "berry-cookie",
    expression: "relaxed",
    message: "말콩이들이 포근한 자리에서 느긋하게 쉬었어요."
  },
  {
    id: "hopeful",
    name: "기대",
    tone: "말콩이들이 새 소품과 공간을 더 자주 살펴봐요",
    rewardTreatId: "berry-cookie",
    expression: "expecting",
    message: "말콩이가 반짝이는 눈으로 다음 일을 기다렸어요."
  }
];

export const EMOTION_LABELS: Record<EmotionTag, string> = EMOTION_CATALOG.reduce(
  (labels, item) => ({ ...labels, [item.id]: item.name }),
  {} as Record<EmotionTag, string>
);

export const PERSONALITY_GUIDE: PersonalityGuideItem[] = [
  {
    id: "cheerful",
    summary: "먼저 다가오고 폴짝이는 빈도가 높은 밝은 성격",
    favoriteAreas: ["yard", "living-room"],
    favoriteMotions: ["hop", "happyHold"],
    sampleLines: ["나 오늘도 폴짝 준비됐어!", "여기서 같이 놀자!"]
  },
  {
    id: "shy",
    summary: "처음엔 조심스럽지만 친밀도가 오르면 오래 곁에 머무는 성격",
    favoriteAreas: ["bedroom", "living-room"],
    favoriteMotions: ["sit", "wiggle"],
    sampleLines: ["조금만 천천히 다가와줘.", "옆에 있어도 괜찮아?"]
  },
  {
    id: "sleepy",
    summary: "담요 둥지와 따뜻한 조명을 좋아하고 긴 휴식 이벤트가 자주 나오는 성격",
    favoriteAreas: ["bedroom", "living-room"],
    favoriteMotions: ["lieDown", "idle"],
    sampleLines: ["여기 폭신해서 눈이 감겨.", "조금만 같이 쉬자."]
  },
  {
    id: "curious",
    summary: "새 공간과 소품을 먼저 살피는 탐색형 성격",
    favoriteAreas: ["yard", "kitchen"],
    favoriteMotions: ["inspect", "walk"],
    sampleLines: ["저건 뭐야? 가까이 가봐도 돼?", "새 냄새가 나!"]
  },
  {
    id: "foodie",
    summary: "부엌과 테이블 근처를 좋아하고 간식 반응이 큰 성격",
    favoriteAreas: ["kitchen", "living-room"],
    favoriteMotions: ["sit", "hop"],
    sampleLines: ["혹시 간식 시간이야?", "테이블 앞에서 기다릴게."]
  }
];

export const BREED_PROFILES: BreedProfile[] = [
  {
    id: "maltese",
    species: "dog-cream",
    name: "말티즈 말콩이",
    animalGroup: "dog",
    defaultPersonality: "shy",
    favoriteDecor: "bean-cushion",
    favoriteAreas: ["living-room", "bedroom"],
    story: "폭신한 곳을 좋아하고 작은 칭찬에도 오래 꼬리를 흔드는 말콩이.",
    lines: ["작게 불러줘도 다 들려.", "쿠션 옆에 있으면 마음이 보송해져."],
    render: { body: "#fff6e8", belly: "#ffffff", accent: "#f0cfc0", outline: "#7a5a4d", ear: "floppy", tail: "fluffy", pattern: "none" }
  },
  {
    id: "toy-poodle",
    species: "dog-brown",
    name: "토이푸들 말콩이",
    animalGroup: "dog",
    defaultPersonality: "cheerful",
    favoriteDecor: "toy-basket",
    favoriteAreas: ["living-room", "yard"],
    story: "빙글빙글 도는 놀이를 좋아하고 기쁜 날 가장 먼저 폴짝이는 말콩이.",
    lines: ["나 방금 멋지게 돌았지?", "오늘은 같이 뛰어도 될 것 같아!"],
    render: { body: "#b97845", belly: "#f0d0a8", accent: "#7c4b2f", outline: "#563524", ear: "floppy", tail: "curl", pattern: "spots" }
  },
  {
    id: "siberian-husky",
    species: "dog-brown",
    name: "허스키 말콩이",
    animalGroup: "dog",
    defaultPersonality: "curious",
    favoriteDecor: "book-stack",
    favoriteAreas: ["yard", "kitchen"],
    story: "먼 곳을 바라보는 걸 좋아하지만 사실은 집 안의 새 냄새가 제일 궁금한 말콩이.",
    lines: ["저쪽에 새 냄새가 있어.", "마당 한 바퀴만 더 돌자."],
    render: { body: "#8fa1b5", belly: "#fff3e5", accent: "#4e6178", outline: "#344150", ear: "upright", tail: "fluffy", pattern: "husky" }
  },
  {
    id: "welsh-corgi",
    species: "dog-brown",
    name: "웰시코기 말콩이",
    animalGroup: "dog",
    defaultPersonality: "foodie",
    favoriteDecor: "snack-tray",
    favoriteAreas: ["kitchen", "living-room"],
    story: "짧은 다리로 부엌까지 가장 빠르게 도착하는 간식 탐지 말콩이.",
    lines: ["테이블 밑은 내가 지킬게.", "혹시 바삭한 소리 났어?"],
    render: { body: "#d69a55", belly: "#fff0cf", accent: "#9f5f34", outline: "#684226", ear: "upright", tail: "short", pattern: "cheeks" }
  },
  {
    id: "shiba",
    species: "dog-brown",
    name: "시바 말콩이",
    animalGroup: "dog",
    defaultPersonality: "shy",
    favoriteDecor: "cat-tunnel",
    favoriteAreas: ["yard", "living-room"],
    story: "혼자 있는 척하지만 유저가 돌아오면 가장 먼저 귀를 세우는 말콩이.",
    lines: ["기다린 건 아니야. 그냥 여기 있었어.", "마당은 괜찮네."],
    render: { body: "#c98545", belly: "#fff1d6", accent: "#8f4f2c", outline: "#5f3924", ear: "upright", tail: "curl", pattern: "cheeks" }
  },
  {
    id: "golden-retriever",
    species: "dog-cream",
    name: "리트리버 말콩이",
    animalGroup: "dog",
    defaultPersonality: "cheerful",
    favoriteDecor: "window-cushion",
    favoriteAreas: ["yard", "living-room"],
    story: "집 안의 분위기를 밝게 만드는 햇살 같은 말콩이.",
    lines: ["오늘도 네 편이야!", "햇빛 좋은 데로 같이 가자."],
    render: { body: "#f2c777", belly: "#fff2cf", accent: "#d99a4d", outline: "#76512e", ear: "floppy", tail: "fluffy", pattern: "none" }
  },
  {
    id: "cheese-cat",
    species: "cat-cream",
    name: "치즈고양이 말콩이",
    animalGroup: "cat",
    defaultPersonality: "foodie",
    favoriteDecor: "snack-tray",
    favoriteAreas: ["kitchen", "living-room"],
    story: "테이블 근처에서 식빵 자세를 하고 간식 시간을 예측하는 말콩이.",
    lines: ["난 우연히 테이블 앞에 있었을 뿐이야.", "간식 소리 들렸어."],
    render: { body: "#f4c26f", belly: "#fff1dc", accent: "#d28337", outline: "#6b493e", ear: "pointy", tail: "short", pattern: "cheeks" }
  },
  {
    id: "tuxedo-cat",
    species: "cat-black",
    name: "턱시도고양이 말콩이",
    animalGroup: "cat",
    defaultPersonality: "curious",
    favoriteDecor: "book-stack",
    favoriteAreas: ["living-room", "bedroom"],
    story: "차분한 얼굴로 가장 엉뚱한 구석을 탐색하는 말콩이.",
    lines: ["이 선반, 수상해.", "나는 그냥 확인 중이야."],
    render: { body: "#34323c", belly: "#fff4e6", accent: "#23212a", outline: "#1f1d24", ear: "pointy", tail: "short", pattern: "tuxedo" }
  },
  {
    id: "russian-blue",
    species: "cat-black",
    name: "러시안블루 말콩이",
    animalGroup: "cat",
    defaultPersonality: "shy",
    favoriteDecor: "mini-lamp",
    favoriteAreas: ["bedroom", "living-room"],
    story: "조용한 공간에서 마음을 천천히 열고 곁에 앉는 말콩이.",
    lines: ["오늘은 조용히 있어도 좋아.", "조금 가까이 앉을게."],
    render: { body: "#79899b", belly: "#c9d3dd", accent: "#526171", outline: "#3d4855", ear: "pointy", tail: "short", pattern: "none" }
  },
  {
    id: "calico-cat",
    species: "cat-cream",
    name: "삼색고양이 말콩이",
    animalGroup: "cat",
    defaultPersonality: "curious",
    favoriteDecor: "floor-pillow",
    favoriteAreas: ["living-room", "yard"],
    story: "좋아하는 자리가 매일 조금씩 바뀌는 기분파 말콩이.",
    lines: ["오늘의 자리는 여기야.", "새로운 구석을 발견했어."],
    render: { body: "#fff0d8", belly: "#fff8ed", accent: "#d87e54", outline: "#6b493e", ear: "pointy", tail: "short", pattern: "calico" }
  },
  {
    id: "white-rabbit",
    species: "rabbit-white",
    name: "흰토끼 말콩이",
    animalGroup: "rabbit",
    defaultPersonality: "sleepy",
    favoriteDecor: "blanket-nest",
    favoriteAreas: ["bedroom", "living-room"],
    story: "포근한 러그 위에서 작게 몸을 말고 쉬는 걸 좋아하는 말콩이.",
    lines: ["러그가 나를 부르는 것 같아.", "잠깐만 눈 감을게."],
    render: { body: "#fffaf2", belly: "#ffffff", accent: "#f2b7c8", outline: "#8f6f78", ear: "long", tail: "fluffy", pattern: "none" }
  },
  {
    id: "snow-penguin",
    species: "penguin-snow",
    name: "눈펭귄 말콩이",
    animalGroup: "penguin",
    defaultPersonality: "sleepy",
    favoriteDecor: "mini-lamp",
    favoriteAreas: ["living-room", "bedroom"],
    story: "느리지만 한 번 정한 친구 옆에는 오래 머무는 말콩이.",
    lines: ["천천히 가도 괜찮아.", "여기 온도가 마음에 들어."],
    render: { body: "#91aeca", belly: "#fff9ec", accent: "#e8a654", outline: "#4f6378", ear: "penguin", tail: "none", pattern: "mask" }
  }
];

export function pickBreedProfile(seed: string) {
  let hash = 0;
  for (const char of seed) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }

  return BREED_PROFILES[hash % BREED_PROFILES.length];
}

export function getBreedProfile(id: MalkongBreedId) {
  return BREED_PROFILES.find((profile) => profile.id === id) ?? BREED_PROFILES[0];
}

export const EVENT_CATALOG: MalkongEventCatalogItem[] = [
  {
    id: "quiet-company",
    kind: "emotion",
    title: "말없는 옆자리",
    message: "말콩이가 조용히 다가와 옆에 앉았어요.",
    motion: "sit",
    expression: "relaxed",
    emotions: ["sad", "anxious", "tired"],
    personalities: ["shy", "sleepy"]
  },
  {
    id: "happy-hop",
    kind: "emotion",
    title: "기쁨 폴짝",
    message: "기쁜 기운을 받은 말콩이가 작은 원을 그리며 폴짝였어요.",
    motion: "hop",
    expression: "delighted",
    emotions: ["joy", "hopeful"],
    personalities: ["cheerful", "curious"]
  },
  {
    id: "rug-nap",
    kind: "decor",
    title: "러그 낮잠",
    message: "러그 위에서 말콩이가 납작하게 누워 숨을 고르고 있어요.",
    motion: "lieDown",
    expression: "sleepy",
    decorIds: ["round-rug"],
    personalities: ["sleepy", "shy"]
  },
  {
    id: "table-wait",
    kind: "decor",
    title: "테이블 기다림",
    message: "말콩이가 테이블 옆에 앉아 반짝이는 눈으로 기다려요.",
    motion: "sit",
    expression: "expecting",
    areaIds: ["kitchen", "living-room"],
    decorIds: ["low-table"],
    personalities: ["foodie", "curious"]
  },
  {
    id: "yard-sniff",
    kind: "random",
    title: "마당 냄새 탐험",
    message: "마당에서 말콩이가 꽃밭 근처를 킁킁 살펴봤어요.",
    motion: "inspect",
    expression: "expecting",
    areaIds: ["yard"],
    personalities: ["curious", "cheerful"]
  },
  {
    id: "soft-greeting",
    kind: "social",
    title: "살짝 인사",
    message: "두 말콩이가 마주 보고 고개를 갸웃했어요.",
    motion: "sit",
    expression: "happy",
    requiresPair: true
  }
];

export const HOME_CATALOG: HomeCatalogItem[] = [
  {
    id: "studio",
    name: "원룸",
    description: "부엌과 거실이 붙어 있는 작고 포근한 시작 집",
    unlockHint: "처음부터 열려 있어요",
    price: 0,
    areas: ["living-room", "kitchen"]
  },
  {
    id: "two-room",
    name: "투룸",
    description: "침실과 마당이 분리되어 말콩이들이 각자 쉴 자리가 생긴 집",
    unlockHint: "상점에서 120pt로 구매",
    price: 120,
    areas: ["living-room", "bedroom", "kitchen", "yard"]
  },
  {
    id: "duplex",
    name: "이층집",
    description: "2층과 수영장까지 열린 넓고 개성 있는 말콩이 하우스",
    unlockHint: "상점에서 260pt로 구매",
    price: 260,
    areas: ["living-room", "bedroom", "kitchen", "yard", "second-floor", "pool"]
  },
  {
    id: "mansion",
    name: "저택",
    description: "정원과 작업실이 붙은 넓은 말콩이 저택",
    unlockHint: "상점에서 520pt로 구매",
    price: 520,
    areas: ["living-room", "bedroom", "kitchen", "yard", "second-floor", "pool", "garden", "atelier"]
  },
  {
    id: "palace",
    name: "궁전",
    description: "무도회장과 3층까지 열린 최고급 말콩이 궁전",
    unlockHint: "상점에서 980pt로 구매",
    price: 980,
    areas: ["living-room", "bedroom", "kitchen", "yard", "second-floor", "third-floor", "pool", "garden", "atelier", "ballroom"]
  }
];

export function getHomeItem(id: HomeType) {
  return HOME_CATALOG.find((item) => item.id === id) ?? HOME_CATALOG[0];
}

export const HOUSE_AREA_CATALOG: HouseAreaCatalogItem[] = [
  {
    id: "living-room",
    name: "거실",
    description: "말콩이들이 쉬고 모이는 포근한 시작 공간",
    availableInB1: true,
    unlockHint: "처음부터 열려 있어요",
    homeTypes: ["studio", "two-room", "duplex", "mansion", "palace"]
  },
  {
    id: "yard",
    name: "마당",
    description: "잔디 위에서 폴짝이고 햇빛을 쬐는 공간",
    availableInB1: true,
    unlockHint: "처음부터 열려 있어요",
    homeTypes: ["two-room", "duplex", "mansion", "palace"]
  },
  {
    id: "kitchen",
    name: "부엌",
    description: "간식과 선물 반응이 커지는 공간",
    availableInB1: false,
    unlockHint: "간식/선물 5회 사용",
    homeTypes: ["studio", "two-room", "duplex", "mansion", "palace"]
  },
  {
    id: "bedroom",
    name: "침실",
    description: "잠꾸러기 말콩이들이 좋아할 조용한 공간",
    availableInB1: false,
    unlockHint: "친밀도 30 이상",
    homeTypes: ["two-room", "duplex", "mansion", "palace"]
  },
  {
    id: "pool",
    name: "수영장",
    description: "좋은 집 해금 보상 공간",
    availableInB1: false,
    unlockHint: "후속 확장",
    homeTypes: ["duplex", "mansion", "palace"]
  },
  {
    id: "second-floor",
    name: "2층",
    description: "집이 커지면 열리는 확장 공간",
    availableInB1: false,
    unlockHint: "후속 확장",
    homeTypes: ["duplex", "mansion", "palace"]
  },
  {
    id: "third-floor",
    name: "3층",
    description: "장기 성장용 확장 공간",
    availableInB1: false,
    unlockHint: "후속 확장",
    homeTypes: ["palace"]
  },
  {
    id: "garden",
    name: "정원",
    description: "저택부터 열리는 꽃길과 분수의 야외 공간",
    availableInB1: false,
    unlockHint: "저택 구매",
    homeTypes: ["mansion", "palace"]
  },
  {
    id: "atelier",
    name: "작업실",
    description: "소품과 기록이 쌓이는 창작 방",
    availableInB1: false,
    unlockHint: "저택 구매",
    homeTypes: ["mansion", "palace"]
  },
  {
    id: "ballroom",
    name: "무도회장",
    description: "궁전에서 열리는 넓고 반짝이는 놀이 공간",
    availableInB1: false,
    unlockHint: "궁전 구매",
    homeTypes: ["palace"]
  },
];

export const TREAT_CATALOG: ConsumableCatalogItem[] = [
  {
    id: "berry-cookie",
    kind: "treat",
    name: "베리 쿠키",
    description: "가볍게 친해지는 간식",
    affection: 4,
    preferredBy: ["rabbit-pink", "rabbit-white"]
  },
  {
    id: "milk-drop",
    kind: "treat",
    name: "우유 방울",
    description: "말랑하게 기분 좋아지는 간식",
    affection: 3,
    preferredBy: ["cat-cream", "dog-cream"]
  }
];

export const GIFT_CATALOG: ConsumableCatalogItem[] = [
  {
    id: "tiny-ribbon",
    kind: "gift",
    name: "작은 리본",
    description: "오래 간직하는 선물",
    affection: 8,
    preferredBy: ["rabbit-pink", "cat-cream", "penguin-snow"]
  },
  {
    id: "warm-blanket",
    kind: "gift",
    name: "포근 담요",
    description: "집에 머물고 싶게 만드는 선물",
    affection: 10,
    preferredBy: ["dog-brown", "dog-cream", "penguin-blue"]
  }
];

export const DECOR_CATALOG: DecorCatalogItem[] = [
  {
    id: "round-rug",
    name: "동그란 러그",
    color: 0x9dc7b0,
    accent: 0xf9efd7,
    defaultX: 50,
    defaultY: 70,
    tags: ["rest", "social"],
    homeTypes: ["studio", "two-room", "duplex", "mansion", "palace"],
    interactions: [{ id: "lieOn", motion: "lieDown", expression: "relaxed", durationMs: [7000, 13000] }]
  },
  {
    id: "bean-cushion",
    name: "콩 쿠션",
    color: 0xf3a7b4,
    accent: 0xffdce4,
    defaultX: 27,
    defaultY: 75,
    tags: ["rest", "warm"],
    homeTypes: ["studio", "two-room", "duplex", "mansion", "palace"],
    interactions: [
      { id: "sitOn", motion: "sit", expression: "happy", durationMs: [7000, 14000] },
      { id: "lieOn", motion: "lieDown", expression: "sleepy", durationMs: [9000, 16000] }
    ]
  },
  {
    id: "leaf-plant",
    name: "잎사귀 화분",
    color: 0x79a47c,
    accent: 0xd7b38a,
    defaultX: 80,
    defaultY: 42,
    tags: ["inspect"],
    homeTypes: ["studio", "two-room", "duplex", "mansion", "palace"],
    interactions: [{ id: "inspect", motion: "inspect", expression: "expecting", durationMs: [4500, 9000] }]
  },
  {
    id: "low-table",
    name: "낮은 탁자",
    color: 0xca916b,
    accent: 0xffd7a8,
    defaultX: 65,
    defaultY: 56,
    tags: ["food", "social", "inspect"],
    homeTypes: ["studio", "two-room", "duplex", "mansion", "palace"],
    interactions: [{ id: "sitBeside", motion: "sit", expression: "expecting", durationMs: [6500, 13000] }]
  },
  {
    id: "window-cushion",
    name: "창가 쿠션",
    color: 0xffd6a5,
    accent: 0x9dc7d8,
    defaultX: 22,
    defaultY: 58,
    tags: ["rest", "warm", "inspect"],
    homeTypes: ["two-room", "duplex", "mansion", "palace"],
    interactions: [{ id: "warmUp", motion: "sit", expression: "relaxed", durationMs: [7000, 15000] }]
  },
  {
    id: "toy-basket",
    name: "장난감 바구니",
    color: 0xf6bd60,
    accent: 0x84a59d,
    defaultX: 73,
    defaultY: 76,
    tags: ["play", "social"],
    homeTypes: ["studio", "two-room", "duplex", "mansion", "palace"],
    interactions: [{ id: "playWith", motion: "hop", expression: "delighted", durationMs: [5000, 10000] }]
  },
  {
    id: "blanket-nest",
    name: "담요 둥지",
    color: 0xcdb4db,
    accent: 0xffc8dd,
    defaultX: 35,
    defaultY: 78,
    tags: ["rest", "hide", "warm"],
    homeTypes: ["two-room", "duplex", "mansion", "palace"],
    interactions: [{ id: "hideIn", motion: "lieDown", expression: "sleepy", durationMs: [9000, 18000] }]
  },
  {
    id: "snack-tray",
    name: "간식 트레이",
    color: 0xf4a261,
    accent: 0xfff1c1,
    defaultX: 64,
    defaultY: 63,
    tags: ["food", "social"],
    homeTypes: ["studio", "two-room", "duplex", "mansion", "palace"],
    interactions: [{ id: "snackWait", motion: "sit", expression: "expecting", durationMs: [5500, 11000] }]
  },
  {
    id: "book-stack",
    name: "책 더미",
    color: 0x8ecae6,
    accent: 0xffb703,
    defaultX: 20,
    defaultY: 48,
    tags: ["inspect", "rest"],
    homeTypes: ["two-room", "duplex", "mansion", "palace"],
    interactions: [{ id: "readBeside", motion: "inspect", expression: "expecting", durationMs: [5000, 9500] }]
  },
  {
    id: "mini-lamp",
    name: "미니 램프",
    color: 0xfff3b0,
    accent: 0xb08968,
    defaultX: 82,
    defaultY: 52,
    tags: ["warm", "rest"],
    homeTypes: ["two-room", "duplex", "mansion", "palace"],
    interactions: [{ id: "warmUp", motion: "sit", expression: "relaxed", durationMs: [6500, 14000] }]
  },
  {
    id: "cat-tunnel",
    name: "숨숨 터널",
    color: 0xa3b18a,
    accent: 0x588157,
    defaultX: 44,
    defaultY: 82,
    tags: ["hide", "play"],
    homeTypes: ["two-room", "duplex", "mansion", "palace"],
    interactions: [{ id: "hideIn", motion: "wiggle", expression: "happy", durationMs: [5000, 11000] }]
  },
  {
    id: "floor-pillow",
    name: "납작 방석",
    color: 0xbde0fe,
    accent: 0xa2d2ff,
    defaultX: 56,
    defaultY: 80,
    tags: ["rest", "social"],
    homeTypes: ["studio", "two-room", "duplex", "mansion", "palace"],
    interactions: [{ id: "lieOn", motion: "lieDown", expression: "relaxed", durationMs: [7000, 15000] }]
  }
];

export const ACHIEVEMENT_CATALOG: AchievementCatalogItem[] = [
  { id: "first-gift", name: "첫 마음", description: "말콩이에게 간식이나 선물 주기" },
  { id: "first-decor", name: "새 자리", description: "집에 소품 배치하기" },
  { id: "close-friend", name: "친한 사이", description: "친밀도 30 달성하기" },
  { id: "full-house", name: "북적북적", description: "말콩이 3마리와 소품 3개 모으기" }
];

export function getConsumable(id: TreatId | GiftId) {
  return [...TREAT_CATALOG, ...GIFT_CATALOG].find((item) => item.id === id);
}

export function getDecorItem(id: DecorItemId) {
  return DECOR_CATALOG.find((item) => item.id === id) ?? DECOR_CATALOG[0];
}

export interface TitleCatalogItem {
  id: TitleId;
  name: string;
  description: string;
  icon: string;
  hint: string;
}

export const TITLE_CATALOG: TitleCatalogItem[] = [
  {
    id: "first-diary",
    name: "첫 마음",
    description: "처음으로 오늘의 마음을 남겼어요",
    icon: "📖",
    hint: "일기를 한 번 써보세요"
  },
  {
    id: "three-day-streak",
    name: "사흘 친구",
    description: "3일 연속으로 마음을 적었어요",
    icon: "🌱",
    hint: "3일 연속 일기 쓰기"
  },
  {
    id: "seven-day-streak",
    name: "일주일 동반자",
    description: "7일 연속으로 일기를 썼어요",
    icon: "🌟",
    hint: "7일 연속 일기 쓰기"
  },
  {
    id: "emotion-explorer",
    name: "감정 탐험가",
    description: "6가지 감정을 모두 경험했어요",
    icon: "🌈",
    hint: "기쁨·피곤·슬픔·불안·평온·기대 모두 써보기"
  },
  {
    id: "treat-master",
    name: "간식 달인",
    description: "말콩이에게 간식·선물을 10번 주었어요",
    icon: "🍪",
    hint: "케어 액션 10회"
  },
  {
    id: "interior-expert",
    name: "인테리어 고수",
    description: "소품을 3개 이상 배치했어요",
    icon: "🛋️",
    hint: "소품 동시 배치 3개"
  },
  {
    id: "close-bond",
    name: "단짝 친구",
    description: "말콩이와 친밀도 50을 달성했어요",
    icon: "💕",
    hint: "친밀도 50 달성"
  },
  {
    id: "full-keeper",
    name: "말콩이 집사",
    description: "말콩이 3마리와 함께 살아요",
    icon: "🏠",
    hint: "말콩이 3마리 초대"
  }
];

export interface EncounterCatalogItem {
  id: string;
  breedId: MalkongBreedId;
  triggerTitleId?: TitleId;
  triggerPoints?: number;
  inviteCost: number;
  arrivedMessage: string;
}

export const ENCOUNTER_CATALOG: EncounterCatalogItem[] = [
  {
    id: "meet-maltese",
    breedId: "maltese",
    triggerPoints: 30,
    inviteCost: 15,
    arrivedMessage: "말티즈 말콩이가 마당 풀밭에서 귀를 쫑긋 세우고 이쪽을 바라보고 있어요."
  },
  {
    id: "meet-poodle",
    breedId: "toy-poodle",
    triggerTitleId: "three-day-streak",
    inviteCost: 20,
    arrivedMessage: "토이푸들 말콩이가 마당 울타리 앞에서 폴짝폴짝 뛰고 있어요."
  },
  {
    id: "meet-cheese-cat",
    breedId: "cheese-cat",
    triggerPoints: 60,
    inviteCost: 20,
    arrivedMessage: "치즈냥이 말콩이가 창문으로 안을 슬쩍 들여다보고 있어요."
  },
  {
    id: "meet-corgi",
    breedId: "welsh-corgi",
    triggerTitleId: "treat-master",
    inviteCost: 25,
    arrivedMessage: "코기 말콩이가 냄새를 맡으며 문 앞을 서성이고 있어요."
  },
  {
    id: "meet-husky",
    breedId: "siberian-husky",
    triggerTitleId: "emotion-explorer",
    inviteCost: 30,
    arrivedMessage: "허스키 말콩이가 문 앞에 앉아 먼 곳을 바라보고 있어요."
  },
  {
    id: "meet-tuxedo",
    breedId: "tuxedo-cat",
    triggerTitleId: "interior-expert",
    inviteCost: 30,
    arrivedMessage: "턱시도냥이 말콩이가 소품을 살피며 문간을 어슬렁거리고 있어요."
  },
  {
    id: "meet-penguin",
    breedId: "snow-penguin",
    triggerPoints: 80,
    inviteCost: 30,
    arrivedMessage: "눈펭귄 말콩이가 느긋하게 마당 쪽에서 뒤뚱뒤뚱 걸어오고 있어요."
  },
  {
    id: "meet-retriever",
    breedId: "golden-retriever",
    triggerTitleId: "close-bond",
    inviteCost: 35,
    arrivedMessage: "리트리버 말콩이가 꼬리를 흔들며 현관 앞에 앉아 기다리고 있어요."
  },
  {
    id: "meet-calico",
    breedId: "calico-cat",
    triggerPoints: 120,
    inviteCost: 35,
    arrivedMessage: "삼색냥이 말콩이가 좋아하는 자리를 찾는 듯 집 주변을 맴돌고 있어요."
  },
  {
    id: "meet-shiba",
    breedId: "shiba",
    triggerTitleId: "seven-day-streak",
    inviteCost: 40,
    arrivedMessage: "시바 말콩이가 먼 발치에서 이쪽을 무심한 듯 바라보고 있어요."
  },
  {
    id: "meet-russian-blue",
    breedId: "russian-blue",
    triggerTitleId: "full-keeper",
    inviteCost: 45,
    arrivedMessage: "러시안블루 말콩이가 조용히 문 앞에 앉아 기다리고 있어요."
  }
];
