import type { MalangSoftBody3DProfile } from "./game/softbody3d/MalangSoftBody3DProfile";
import { MALANG_3D_PROFILE_PRESETS } from "./game/softbody3d/malangProfilePresets3D";
import type { MalangFacePalette } from "./game/softbody3d/faceTexture";
import type { MalangGeometryColors, MalangGeometryShape } from "./game/softbody3d/buildMalangGeometry";

export type MalangSpeciesId = "potato" | "saltBread" | "beachBall" | "peach" | "custard" | "soap" | "waterMochi" | "cloud";
export type SpeechMood = "press" | "pull" | "spin" | "bounce" | "idle" | "hold" | "morning" | "lunch" | "night";

export interface MalangSpeciesDefinition {
  id: MalangSpeciesId;
  displayName: string;
  mbti: string;
  profile: MalangSoftBody3DProfile;
  geometryColors: MalangGeometryColors;
  interaction: { pressLimit: number; pullLimit: number; throwMultiplier: number; collisionRestitution: number; movementDrag: number; returnForce: number; };
  // 비치볼만 갖는 통통 튀는 "아케이드" 물리 기믹 묶음. 없으면 원래의 말랑말랑한 물성 그대로.
  arcadeLaunch?: {
    // 두 손가락으로 돌리다 놓으면 회전 속도를 그대로 발사 속도로 바꿔 날려보낸다.
    spinGain: number;
    spinLaunchThreshold: number;
    spinLaunchScale: number;
    // 천천히 당기기만 하고 놓아도, 당겨진 거리만큼 발사 속도를 보정해준다.
    pullLaunchScale: number;
    // 두 손가락으로 늘렸다가 한쪽만 놓으면 새총처럼 반대편으로 날아간다.
    slingshotLaunchScale: number;
  };
  accessory?: "leaf";
  geometryShape: MalangGeometryShape;
  facePalette: MalangFacePalette;
  speechLines: Record<SpeechMood, readonly string[]>;
}

const potato: MalangSpeciesDefinition = {
  id: "potato", displayName: "감자콩떡이", mbti: "INTP", profile: MALANG_3D_PROFILE_PRESETS.standard,
  geometryColors: { inner: "#f3d2a0", mid: "#c98d56", outer: "#a3663d" }, geometryShape: { xScale: 1, ySquash: 0.85, wobbleScale: 1 },
  interaction: { pressLimit: 0.77, pullLimit: 1.35, throwMultiplier: 0.55, collisionRestitution: 0.46, movementDrag: 0.965, returnForce: 4.2 },
  facePalette: { expression: "curious", spotColor: "#7f5134", blushColor: "#ef8f83", eyeColor: "#3d2924", mouthColor: "#4d312a", spots: [[0.25, 0.28, 0.018], [0.74, 0.31, 0.014], [0.2, 0.58, 0.013], [0.8, 0.62, 0.018], [0.33, 0.74, 0.011], [0.65, 0.76, 0.012], [0.5, 0.22, 0.01], [0.12, 0.43, 0.01]] },
  speechLines: {
    press: ["앗, 감자전 될 뻔", "포옥 들어갔어", "꾹은 좋아", "말랑 감자 모드", "야르~", "야호 눌림!", "너도? 나도?", "오이쉬~", "말랑말랑"], pull: ["쭈우욱 감자면", "너무 길면 놀라", "놓으면 또르르 돌아가", "야르 길어진다~", "야호~", "말랑말랑 늘어난다"],
    spin: ["빙글감자 출발", "또르르 연구 중", "세상이 둥글다", "회전 데이터 수집중", "야르 빙글!"], bounce: ["통! 착지 완료", "데굴데굴 복귀중", "콩 하고 닿음", "어? 또 튄다", "야호 착지!"],
    idle: ["오늘 기분 야르하다", "생각이 살짝 익었어", "나 지금 꼬물꼬물", "구황작물처럼 포근해", "야르~", "야호!", "너도? 나도?", "오이쉬~", "말랑말랑"], hold: ["꾹 잡아도 괜찮아", "탱글 유지중", "감자도 기대고 싶어"],
    morning: ["좋은 아침! 햇감자야", "아침 말랑 충전", "눈 떴다 야호~"], lunch: ["점심 먹었어?", "밥 먹고 말랑하자", "감자도 간식 궁금해"], night: ["잘자~~", "이불 속으로 포옥", "꿈에서도 말랑말랑"]
  }
};

const saltBread: MalangSpeciesDefinition = {
  // Preserve the historic storage ID so existing collections and selections still work.
  id: "saltBread", displayName: "메론빵콩떡이", mbti: "ISFJ", profile: MALANG_3D_PROFILE_PRESETS.saltBread,
  geometryColors: { inner: "#f5ffc6", mid: "#bddd68", outer: "#78a845" }, geometryShape: { xScale: 1.04, ySquash: 0.91, wobbleScale: 0.06, surfacePattern: "melonBread" },
  interaction: { pressLimit: 0.7, pullLimit: 0.96, throwMultiplier: 0.4, collisionRestitution: 0.22, movementDrag: 0.95, returnForce: 4.35 },
  facePalette: { expression: "gentle", spotColor: "#7fa64a", blushColor: "#ef9a7f", eyeColor: "#4b5a2e", mouthColor: "#536333", spots: [[0.3, 0.24, 0.012], [0.68, 0.27, 0.01], [0.22, 0.6, 0.011], [0.78, 0.58, 0.012], [0.5, 0.18, 0.009], [0.4, 0.68, 0.01], [0.6, 0.7, 0.009]] },
  speechLines: {
    press: ["메롱~", "메롱메롱 폭신!", "헤헤, 잡아봐라~", "쿠키껍질도 포옥", "폭신하게 쏙", "간질간질해!", "메롱! 또 눌렀지?", "장난 한 번 더!", "살살 눌러줘요"], pull: ["메롱~ 안 잡히지?", "쭈우욱 도망간다!", "속은 폭신하게 늘어나", "천천히 돌아갈게요", "헤헤, 다시 돌아갈게", "장난 아니야~"],
    spin: ["메롱빙글~", "빙그르르 메론", "동글동글 굴러요", "잡아봐 잡아봐!", "빵글빵글", "쿠키껍질 반짝!"], bounce: ["톡, 괜찮아요", "천천히 복원중", "폭신하게 콩", "폭신 착지!", "야호, 안 아파요"],
    idle: ["메롱~", "헤헤, 들켰다", "메론빵 등장!", "오늘도 장난칠래", "잡아봐라~", "노릇노릇 기분좋아", "메론향 대기중", "야호~", "말랑말랑"], hold: ["잡혔다!", "그래도 메롱~", "폭신하게 버티는중", "놓치면 또 장난칠 거야", "여기 있어도 좋아요"],
    morning: ["좋은 아침이에요", "달콤한 아침이네요", "메론향 모닝~"], lunch: ["점심 챙겼어요?", "든든하게 먹어요", "한입만큼 행복해요"], night: ["잘 자요, 폭신폭신", "포근한 꿈 꿔요", "이불도 말랑말랑"]
  }
};

const beachBall: MalangSpeciesDefinition = {
  id: "beachBall", displayName: "비치볼콩떡이", mbti: "ENFP", profile: MALANG_3D_PROFILE_PRESETS.beachBall,
  geometryColors: { inner: "#ffffff", mid: "#e8f7fb", outer: "#91d3e8" }, geometryShape: { xScale: 1, ySquash: 0.98, wobbleScale: 0.04 },
  interaction: { pressLimit: 0.32, pullLimit: 0.52, throwMultiplier: 1.32, collisionRestitution: 0.98, movementDrag: 0.994, returnForce: 3.25 },
  arcadeLaunch: { spinGain: 2.2, spinLaunchThreshold: 4, spinLaunchScale: 0.5, pullLaunchScale: 4.4, slingshotLaunchScale: 3.6 },
  facePalette: { expression: "excited", spotColor: "#ffffff", blushColor: "#f58b93", eyeColor: "#4c3e55", mouthColor: "#4c3e55", surfacePattern: "beachBall", spots: [] },
  speechLines: {
    press: ["파도처럼 통통!", "바람은 꽉 찼어!", "암쏘 핫!", "야호~", "야르 통통!", "너도? 나도?", "오이쉬~", "말랑말랑", "꺄아아악!", ">.< 더 눌러봐!", "헐 완전 신나!"], pull: ["살살~ 비치볼은 덜 늘어나!", "바람 빠진다아~", "다시 통통해질게", "으쌰, 공기 충전!", "야르~ 놓치지 마!", "꺄아아악 길어진다!", "대박대박대박!"],
    spin: ["레츠고 파도타기!", "빙글빙글 야호~", "하늘도 바다도 파랑!", "야호호호~", "야르 회전!", "말랑말랑 빙글!"], bounce: ["통! 또 간다!", "모래 위 착지!", "야호~~~~", "한 번 더 통통!", "하늘까지 갈래!", ">.< 야호!"],
    idle: ["레츠고 파티!", "햇빛 충전 완료!", "파도 소리 좋다", "같이 놀자!", "야호~", "야르야르 파티!", "너도? 나도?", "오이쉬~", "말랑말랑", "꺄아아악 바다다!", "오늘 나 완전 최고야!", "같이 소리 질러!" ], hold: ["잡고 있으면 안심돼", "파티 시작이야!", "다음엔 어디로 튈까?", "야호, 계속 놀자!"],
    morning: ["굿모닝 야호~", "오늘도 레츠고!", ">.< 햇빛이다!"], lunch: ["점심 먹고 파도타기?", "시원한 바람이다!", "오이쉬~ 에너지 충전!"], night: ["별빛 파티 레츠고!", "오늘 밤도 반짝이자", "야호, 밤바다다!"]
  }
};

const peach: MalangSpeciesDefinition = {
  id: "peach", displayName: "복숭아콩떡이", mbti: "INFP", profile: MALANG_3D_PROFILE_PRESETS.peach,
  geometryColors: { inner: "#fff1dc", mid: "#ffc0b1", outer: "#ee8f91" }, geometryShape: { xScale: 0.98, ySquash: 0.94, wobbleScale: 0.18, silhouette: "peach" },
  interaction: { pressLimit: 0.72, pullLimit: 1.03, throwMultiplier: 0.45, collisionRestitution: 0.32, movementDrag: 0.958, returnForce: 4.6 }, accessory: "leaf",
  facePalette: { expression: "dreamy", spotColor: "#f59a9c", blushColor: "#ef8794", eyeColor: "#6b4650", mouthColor: "#754c56", spots: [[0.3, 0.28, 0.012], [0.72, 0.25, 0.01], [0.22, 0.61, 0.01]] },
  speechLines: {
    press: ["쫀득쫀득...", "두근두근", "조심히 포옥", "부끄러워...", "살짝 간질간질해", "작게 야호~", "볼 빨개졌어...", "그래도 좋아..."], pull: ["살살 당겨줘...", "구름처럼 늘어나", "조금 부끄러워...", "고마워", "너무 멀리 가면 무서워...", "흐엉... 눈물 날 것 같아"],
    spin: ["빙글빙글 꿈꾸는 중", "잎도 같이 춤춰", "콩떡콩떡", "꽃잎처럼 빙글", "작은 야르..."], bounce: ["포옥, 괜찮아", "두근두근 착지", "살랑 복귀중", "구름 위 같아", "야호... 괜찮아"],
    idle: ["날 선택해주다니.. 감동이야", "작은 행복도 좋아", "콩떡콩떡", "오늘 하늘 예쁘다", "조금 부끄러워...", "작은 야호~", "볼이 뜨거워", "옆에 있어줘..."], hold: ["계속 있어줘...", "여기 기대도 돼", "고마워"],
    morning: ["좋은 아침... 사랑해", "오늘도 두근두근", "햇살이 포근해"], lunch: ["밥 먹고 왔어?", "같이 쉬자", "오이쉬~ 행복해"], night: ["오늘은 감동이야", "잘 자, 사랑해", "꿈에서 또 만나"]
  }
};

const custard: MalangSpeciesDefinition = {
  id: "custard", displayName: "슈크림콩떡이", mbti: "ISTJ", profile: MALANG_3D_PROFILE_PRESETS.saltBread,
  geometryColors: { inner: "#ffd990", mid: "#e7a24f", outer: "#b66d2f", filling: "#fff5c4" }, geometryShape: { xScale: 1.02, ySquash: 0.88, wobbleScale: 0.02, silhouette: "creamPuff", surfacePattern: "chouxCracks" },
  interaction: { pressLimit: 0.7, pullLimit: 0.9, throwMultiplier: 0.38, collisionRestitution: 0.2, movementDrag: 0.95, returnForce: 4.5 },
  facePalette: { expression: "gentle", spotColor: "#a86a31", blushColor: "#ef9a7f", eyeColor: "#5b3b28", mouthColor: "#68432d", spots: [[0.23, 0.28, 0.012], [0.7, 0.22, 0.01], [0.78, 0.57, 0.011]] },
  speechLines: {
    press: ["크림 쭈우욱~", "앗, 삐져나와!", "말랑하게 꾸욱!"], pull: ["쭈욱 늘어났슈~", "살살 잡아줘~", "크림 안 놓칠래"],
    spin: ["슈르르 빙글~", "크림도 빙글빙글", "한 바퀴 슈웅!"], bounce: ["슈콩! 착지~", "크림은 무사해!", "통통 다시 왔슈"],
    idle: ["나랑 놀아줄래?", "크림 한입 줄까?", "오늘도 달콤해~"], hold: ["포옥 잡아줘", "손이 따끈따끈", "조금만 더 안아줘"],
    morning: ["잘 잤슈~?", "달콤한 아침이야", "크림도 일어났어!"], lunch: ["냠냠 같이 먹자", "크림 간식 어때?", "배가 꼬르륵~"], night: ["폭신하게 잘 자", "달콤한 꿈 꿔~", "내일 또 놀자!"]
  }
};

const soap: MalangSpeciesDefinition = {
  id: "soap", displayName: "비누콩떡이", mbti: "ENFJ", profile: MALANG_3D_PROFILE_PRESETS.riceCake,
  geometryColors: { inner: "#fff9b8", mid: "#f4d84f", outer: "#d5aa22" }, geometryShape: { xScale: 1.04, ySquash: 0.7, wobbleScale: 0, silhouette: "soap" },
  interaction: { pressLimit: 0.42, pullLimit: 0.68, throwMultiplier: 1.08, collisionRestitution: 0.52, movementDrag: 0.991, returnForce: 2.65 },
  facePalette: { expression: "dreamy", spotColor: "#e1bd35", blushColor: "#f1a19d", eyeColor: "#66531e", mouthColor: "#725d20", spots: [] },
  speechLines: {
    press: ["보글보글 간지러!", "거품 몽글몽글~", "꾸욱 씻겨줘!"], pull: ["쭈우욱 미끌~", "살살 당겨줘잉", "거품도 따라가~"],
    spin: ["보글빙글~", "거품 춤춘다!", "뱅글뱅글 씻자"], bounce: ["뽀득콩! 착지~", "거품 폭신!", "통통 다시 왔어"],
    idle: ["보글이랑 놀자!", "뽀득뽀득 기분 좋아", "거품 한가득~"], hold: ["포옥 안아줘", "손이 따뜻해~", "꼬옥 잡아줘!"],
    morning: ["뽀득한 아침!", "잘 잤어 보글?", "몽글몽글 일어나~"], lunch: ["밥 먹고 뽀득!", "거품 간식 냠냠", "같이 쉬자~"], night: ["거품 이불 덮자", "뽀득하게 잘 자", "몽글한 꿈 꿔~"]
  }
};

const waterMochi: MalangSpeciesDefinition = {
  id: "waterMochi", displayName: "물방울떡이", mbti: "ISTP", profile: MALANG_3D_PROFILE_PRESETS.jelly,
  geometryColors: { inner: "#f4ffff", mid: "#aee9f2", outer: "#5bb8cf" }, geometryShape: { xScale: 1.02, ySquash: 0.9, wobbleScale: 0.01, silhouette: "raindropCake" },
  interaction: { pressLimit: 0.82, pullLimit: 1.25, throwMultiplier: 0.62, collisionRestitution: 0.62, movementDrag: 0.975, returnForce: 3.8 },
  facePalette: { expression: "curious", spotColor: "#8bdce7", blushColor: "#eda7af", eyeColor: "#285e70", mouthColor: "#356a79", spots: [] },
  speechLines: {
    press: ["출렁출렁~", "앗, 물결 간지러!", "말랑하게 콕!"], pull: ["쭈욱 물꼬리~", "살살 늘려줘", "나 길어졌어!"],
    spin: ["또르르 빙글~", "물방울 춤춘다!", "빙글빙글 출렁"], bounce: ["퐁당콩!", "통통 물방울~", "다시 출렁 왔어"],
    idle: ["나랑 찰랑 놀자", "투명해서 예쁘지?", "물방울 콩떡이야!"], hold: ["손이 따뜻해~", "꼬옥 잡아줘", "여기 있을래"],
    morning: ["맑은 아침이야!", "찰랑찰랑 일어나~", "잘 잤어?"], lunch: ["시원하게 냠냠", "같이 쉬어가자", "물 한 모금 꼴깍!"], night: ["달빛이 찰랑찰랑", "포롱포롱 잘 자", "맑은 꿈 꿔~"]
  }
};

const cloud: MalangSpeciesDefinition = {
  id: "cloud", displayName: "구름콩떡이", mbti: "INTJ", profile: MALANG_3D_PROFILE_PRESETS.character,
  geometryColors: { inner: "#ffffff", mid: "#f5f9ff", outer: "#dce9f8" }, geometryShape: { xScale: 1.08, ySquash: 0.78, wobbleScale: 0, silhouette: "cloud" },
  interaction: { pressLimit: 0.64, pullLimit: 1.04, throwMultiplier: 0.46, collisionRestitution: 0.34, movementDrag: 0.963, returnForce: 4.05 },
  facePalette: { expression: "curious", spotColor: "#b7cae7", blushColor: "#e7a3b5", eyeColor: "#40516d", mouthColor: "#4b5d78", spots: [] },
  speechLines: {
    press: ["몽실이 꾸욱!", "폭신폭신 간지러~", "앗, 납작해졌어!"], pull: ["구름꼬리 쭈욱~", "살살 늘려줘잉", "나 길어졌몽!"],
    spin: ["몽글빙글~", "둥실둥실 춤춰!", "하늘 한 바퀴!"], bounce: ["폭신콩!", "몽실하게 착지~", "다시 둥실!"],
    idle: ["몽실이랑 놀자!", "구름 한입 할래?", "옆에 둥실 있을게"], hold: ["포옥 안아줘", "꼬옥 붙어있자", "손이 포근해~"],
    morning: ["몽실한 아침!", "햇살이 간질간질~", "둥실 일어났어!"], lunch: ["구름빵 냠냠", "같이 쉬어갈래?", "배가 몽글 고파~"], night: ["달빛 이불 덮자", "포근한 꿈 꿔~", "별 옆에서 잘래"]
  }
};

export const MALANG_SPECIES: Record<MalangSpeciesId, MalangSpeciesDefinition> = { potato, saltBread, beachBall, peach, custard, soap, waterMochi, cloud };
export const DEFAULT_SPECIES_ID: MalangSpeciesId = "potato";
