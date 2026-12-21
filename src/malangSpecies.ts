import type { MalangSoftBody3DProfile } from "./game/softbody3d/MalangSoftBody3DProfile";
import { MALANG_3D_PROFILE_PRESETS } from "./game/softbody3d/malangProfilePresets3D";
import type { MalangFacePalette } from "./game/softbody3d/faceTexture";
import type { MalangGeometryColors, MalangGeometryShape } from "./game/softbody3d/buildMalangGeometry";

export type MalangSpeciesId = "potato" | "saltBread" | "beachBall" | "peach" | "custard" | "soap" | "waterMochi" | "cloud" | "cottonCandy" | "greenApple" | "chocolateIceCream" | "donut" | "crystalBall" | "rocket" | "fullMoon" | "clock" | "star";
// 히든 별말랑이(star)는 평소 목록에 없다. 별사탕 100개를 모아야만 나타난다.
export const HIDDEN_SPECIES_ID: MalangSpeciesId = "star";
export const VISIBLE_SPECIES_IDS: MalangSpeciesId[] = ["potato", "saltBread", "beachBall", "peach", "custard", "soap", "waterMochi", "cloud", "cottonCandy", "greenApple", "chocolateIceCream", "donut", "crystalBall", "rocket", "fullMoon", "clock"];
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
  accessory?: "leaf" | "stick" | "sprout";
  geometryShape: MalangGeometryShape;
  facePalette: MalangFacePalette;
  speechLines: Record<SpeechMood, readonly string[]>;
}

const potato: MalangSpeciesDefinition = {
  id: "potato", displayName: "감자콩떡이", mbti: "INTP", profile: MALANG_3D_PROFILE_PRESETS.standard,
  geometryColors: { inner: "#f3d2a0", mid: "#c98d56", outer: "#a3663d" }, geometryShape: { xScale: 1, ySquash: 0.85, wobbleScale: 1 },
  interaction: { pressLimit: 0.77, pullLimit: 1.35, throwMultiplier: 0.55, collisionRestitution: 0.46, movementDrag: 0.965, returnForce: 4.2 }, accessory: "sprout",
  facePalette: { expression: "curious", spotColor: "#7f5134", blushColor: "#ef8f83", eyeColor: "#3d2924", mouthColor: "#4d312a", spots: [[0.25, 0.28, 0.018], [0.74, 0.31, 0.014], [0.2, 0.58, 0.013], [0.8, 0.62, 0.018], [0.33, 0.74, 0.011], [0.65, 0.76, 0.012], [0.5, 0.22, 0.01], [0.12, 0.43, 0.01]] },
  speechLines: {
    press: ["앗, 깜쟈전 될 뻔", "포옥 들어갔어", "꾹은 좋아", "말랑 깜쟈 모드", "야르~", "야호 눌림!", "너도? 나도?", "오이쉬~", "말랑말랑"], pull: ["쭈우욱 깜쟈면", "너무 길면 놀라", "놓으면 또르르 돌아가", "야르 길어진다~", "야호~", "말랑말랑 늘어난다"],
    spin: ["빙글깜쟈 출발", "또르르 연구 중", "세상이 둥글다", "회전 데이터 수집중", "야르 빙글!"], bounce: ["통! 착지 완료", "데굴데굴 복귀중", "콩 하고 닿음", "어? 또 튄다", "야호 착지!"],
    idle: ["오늘 기분 야르하다", "생각이 살짝 익었어", "나 지금 꼬물꼬물", "구황작물처럼 포근해", "야르~", "야호!", "너도? 나도?", "오이쉬~", "말랑말랑"], hold: ["꾹 잡아도 괜찮아", "탱글 유지중", "깜쟈도 기대고 싶어"],
    morning: ["좋은 아침! 햇깜쟈야", "아침 말랑 충전", "눈 떴다 야호~"], lunch: ["점심 먹었어?", "밥 먹고 말랑하자", "깜쟈도 간식 궁금해"], night: ["잘자~~", "이불 속으로 포옥", "꿈에서도 말랑말랑"]
  }
};

const saltBread: MalangSpeciesDefinition = {
  // Preserve the historic storage ID so existing collections and selections still work.
  id: "saltBread", displayName: "메론빵콩떡이", mbti: "ENTP", profile: MALANG_3D_PROFILE_PRESETS.saltBread,
  geometryColors: { inner: "#f4fbd8", mid: "#e2f2bc", outer: "#c4e294" }, geometryShape: { xScale: 1.02, ySquash: 0.92, wobbleScale: 0.01, surfacePattern: "melonBread" },
  interaction: { pressLimit: 0.7, pullLimit: 0.96, throwMultiplier: 0.4, collisionRestitution: 0.22, movementDrag: 0.95, returnForce: 4.35 },
  facePalette: { expression: "gentle", happyArcEyes: true, tongueOnPull: true, surfacePattern: "melonBread", spotColor: "#7fa64a", blushColor: "#ef9a7f", eyeColor: "#4b5a2e", mouthColor: "#536333", spots: [[0.3, 0.24, 0.012], [0.68, 0.27, 0.01], [0.22, 0.6, 0.011], [0.78, 0.58, 0.012], [0.5, 0.18, 0.009], [0.4, 0.68, 0.01], [0.6, 0.7, 0.009]] },
  speechLines: {
    press: ["메롱~", "메롱메롱 폭신!", "헤헤, 잡아봐라~", "쿠키껍질도 포옥", "폭신하게 쏙", "간질간질해!", "메롱! 또 눌렀지?", "장난 한 번 더!", "살살 눌러줘요"], pull: ["메롱~ 안 잡히지?", "쭈우욱 도망간다!", "속은 폭신하게 늘어나", "천천히 돌아갈게요", "헤헤, 다시 돌아갈게", "장난 아니야~"],
    spin: ["메롱빙글~", "빙그르르 메론", "동글동글 굴러요", "잡아봐 잡아봐!", "빵글빵글", "쿠키껍질 반짝!"], bounce: ["톡, 괜찮아요", "천천히 복원중", "폭신하게 콩", "폭신 착지!", "야호, 안 아파요"],
    idle: ["메롱~", "헤헤, 들켰다", "메론빵 등장!", "오늘도 장난칠래", "잡아봐라~", "노릇노릇 기분좋아", "메론향 대기중", "야호~", "말랑말랑"], hold: ["잡혔다!", "그래도 메롱~", "폭신하게 버티는중", "놓치면 또 장난칠 거야", "여기 있어도 좋아요"],
    morning: ["좋은 아침이에요", "달콤한 아침이네요", "메론향 모닝~"], lunch: ["점심 챙겼어요?", "든든하게 먹어요", "한입만큼 행복해요"], night: ["잘 자요, 폭신폭신", "포근한 꿈 꿔요", "이불도 말랑말랑"]
  }
};

const beachBall: MalangSpeciesDefinition = {
  id: "beachBall", displayName: "비치볼콩떡이", mbti: "ENFP", profile: MALANG_3D_PROFILE_PRESETS.beachBall,
  geometryColors: { inner: "#fff8e6", mid: "#fff3d6", outer: "#f6d9a8" }, geometryShape: { xScale: 1, ySquash: 0.98, wobbleScale: 0.04 },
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
  geometryColors: { inner: "#fffaf2", mid: "#ffe9dc", outer: "#ffd3c2" }, geometryShape: { xScale: 0.94, ySquash: 0.88, wobbleScale: 0, silhouette: "peach" },
  interaction: { pressLimit: 0.72, pullLimit: 1.03, throwMultiplier: 0.45, collisionRestitution: 0.32, movementDrag: 0.958, returnForce: 4.6 }, accessory: "leaf",
  facePalette: { expression: "dreamy", happyArcEyes: true, faceOffsetY: 0.07, surfacePattern: "peach", spotColor: "#f59a9c", blushColor: "#ef8794", eyeColor: "#6b4650", mouthColor: "#754c56", spots: [] },
  speechLines: {
    press: ["쫀득쫀득...", "두근두근", "조심히 포옥", "부끄러워...", "살짝 간질간질해", "작게 야호~", "볼 빨개졌어...", "그래도 좋아..."], pull: ["살살 당겨줘...", "구름처럼 늘어나", "조금 부끄러워...", "고마워", "너무 멀리 가면 무서워...", "흐엉... 눈물 날 것 같아"],
    spin: ["빙글빙글 꿈꾸는 중", "잎도 같이 춤춰", "콩떡콩떡", "꽃잎처럼 빙글", "작은 야르..."], bounce: ["포옥, 괜찮아", "두근두근 착지", "살랑 복귀중", "구름 위 같아", "야호... 괜찮아"],
    idle: ["날 선택해주다니.. 감동이야", "작은 행복도 좋아", "콩떡콩떡", "오늘 하늘 예쁘다", "조금 부끄러워...", "작은 야호~", "볼이 뜨거워", "옆에 있어줘..."], hold: ["계속 있어줘...", "여기 기대도 돼", "고마워"],
    morning: ["좋은 아침... 사랑해", "오늘도 두근두근", "햇살이 포근해"], lunch: ["밥 먹고 왔어?", "같이 쉬자", "오이쉬~ 행복해"], night: ["오늘은 감동이야", "잘 자, 사랑해", "꿈에서 또 만나"]
  }
};

const custard: MalangSpeciesDefinition = {
  id: "custard", displayName: "슈크림콩떡이", mbti: "ISTJ", profile: MALANG_3D_PROFILE_PRESETS.saltBread,
  geometryColors: { inner: "#fff6d8", mid: "#ffe0aa", outer: "#f2c078", filling: "#fff5c4" }, geometryShape: { xScale: 1.04, ySquash: 0.9, wobbleScale: 0.01, silhouette: "creamPuff", surfacePattern: "chouxCracks" },
  interaction: { pressLimit: 0.7, pullLimit: 0.9, throwMultiplier: 0.38, collisionRestitution: 0.2, movementDrag: 0.95, returnForce: 4.5 },
  facePalette: { expression: "gentle", happyArcEyes: true, surfacePattern: "custard", spotColor: "#a86a31", blushColor: "#ef9a7f", eyeColor: "#5b3b28", mouthColor: "#68432d", spots: [[0.23, 0.28, 0.012], [0.7, 0.22, 0.01], [0.78, 0.57, 0.011]] },
  speechLines: {
    press: ["와랄라라! 슈크림 토!", "웨에엑~ 전부 나온다!", "크림 쭈우우욱!"], pull: ["슈슈슈~ 늘어난다!", "쭈욱 늘어났슈~", "살살 잡아줘슈"],
    spin: ["슈슈슈 슈크림빵~", "슈르르 빙글!", "크림도 빙글빙글"], bounce: ["슈콩! 착지~", "슈슈슈, 통통!", "크림은 무사해슈"],
    idle: ["슈슈슈 슈크림빵!", "달콤한 슈 한입~", "크림이 포오옥"], hold: ["슈크림 꼬옥~", "포옥 잡아줘슈", "따끈따끈하슈"],
    morning: ["슈슈슈 좋은 아침!", "슈크림도 일어났슈", "달콤하게 시작하슈~"], lunch: ["슈슈슈 냠냠!", "슈크림 한입 할래?", "배가 꼬르륵이슈"], night: ["슈슈슈 잘 자~", "슈크림 꿈 꿔슈", "내일 또 만나슈!"]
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
  id: "waterMochi", displayName: "물방울콩떡이", mbti: "ISTP", profile: MALANG_3D_PROFILE_PRESETS.jelly,
  geometryColors: { inner: "#f4ffff", mid: "#aee9f2", outer: "#5bb8cf" }, geometryShape: { xScale: 1.02, ySquash: 0.9, wobbleScale: 0.01, silhouette: "raindropCake" },
  interaction: { pressLimit: 0.82, pullLimit: 1.25, throwMultiplier: 0.62, collisionRestitution: 0.62, movementDrag: 0.975, returnForce: 3.8 },
  facePalette: { expression: "curious", spotColor: "#8bdce7", blushColor: "#eda7af", eyeColor: "#285e70", mouthColor: "#356a79", spots: [] },
  speechLines: {
    press: ["오이데 오이데~", "앗, 출렁!", "오이쉬~"], pull: ["마뗴루요~", "오이데 오이데!", "쭈욱 출렁~"],
    spin: ["야호~!", "또르르 빙글!", "오이데 오이데~"], bounce: ["야호! 퐁당콩~", "통통 출렁!", "오이쉬~"],
    idle: ["오이데 오이데~", "마뗴루요~", "야호!"], hold: ["오이데~", "꼬옥 있어줘", "오이쉬~"],
    morning: ["야호, 아사다요~", "오이데 오이데!", "맑게 출렁~"], lunch: ["오이쉬~", "같이 냠냠!", "찰랑찰랑~"], night: ["마뗴루요~", "오야스미~", "달빛이 찰랑~"]
  }
};

const cloud: MalangSpeciesDefinition = {
  id: "cloud", displayName: "구름콩떡이", mbti: "INTJ", profile: MALANG_3D_PROFILE_PRESETS.character,
  geometryColors: { inner: "#ffffff", mid: "#f5f9ff", outer: "#dce9f8" }, geometryShape: { xScale: 1.05, ySquash: 0.84, wobbleScale: 0, silhouette: "cloud" },
  interaction: { pressLimit: 0.64, pullLimit: 1.04, throwMultiplier: 0.46, collisionRestitution: 0.34, movementDrag: 0.963, returnForce: 4.05 },
  facePalette: { expression: "curious", spotColor: "#b7cae7", blushColor: "#e7a3b5", eyeColor: "#40516d", mouthColor: "#4b5d78", spots: [] },
  speechLines: {
    press: ["꾸릉꾸릉~", "포그으은 꾸욱!", "몽글 납작~"], pull: ["슈우웅~", "꾸릉꾸릉 늘어난다!", "구름꼬리 쭈욱~"],
    spin: ["슈우웅~!", "붕붕 빙글~", "꾸릉꾸릉~"], bounce: ["붕붕, 폭신콩!", "포그으은 착지~", "다시 슈우웅!"],
    idle: ["꾸릉꾸릉~", "붕붕 떠다닐래?", "포그으은 구름이야"], hold: ["포그으은 안아줘", "꾸릉꾸릉 꼬옥~", "붕붕 붙어있자"],
    morning: ["꾸릉꾸릉 좋은 아침!", "슈우웅 일어났어~", "포그으은 햇살"], lunch: ["붕붕 쉬어가자~", "꾸릉꾸릉 냠냠", "포그으은 낮잠"], night: ["포그으은 꿈 꿔~", "꾸릉꾸릉 잘 자", "별 옆으로 슈우웅~"]
  }
};

const malangSpeech = (name: string, signature: string, special: Partial<Record<SpeechMood, readonly string[]>>): Record<SpeechMood, readonly string[]> => ({
  press: [...(special.press ?? []), "포옥 눌렸콩!", "말랑콩!", "꾸욱꾸욱 콩!", name + " 말랑!"],
  pull: [...(special.pull ?? []), "쭈우욱콩~", "늘어난다콩!", "말랑말랑 콩콩", name + " 길쭉콩!"],
  spin: [...(special.spin ?? []), "빙글빙글 콩!", "뱅그르르 콩~", name + " 빙글콩!"],
  bounce: [...(special.bounce ?? []), "통통콩!", "콩! 또 콩!", "착지했콩!", "데굴데굴 콩~"],
  idle: [signature, signature, ...(special.idle ?? []), "오늘도 말랑콩!", "같이 놀콩?", name + " 준비했콩!"],
  hold: [...(special.hold ?? []), "조금만 더 콩!", "포근하게 안겨있콩!", "꾸욱 기다려콩~", "말랑말랑 편안콩!"],
  morning: [...(special.morning ?? []), "좋은 아침콩!", "일어났콩~", name + " 모닝콩!"],
  lunch: [...(special.lunch ?? []), "냠냠콩!", "간식 먹을콩?", name + " 한입콩!"],
  night: [...(special.night ?? []), "잘 자콩~", "말랑한 꿈 꿀콩!", "내일 또 놀콩!"]
});

const crystalBall: MalangSpeciesDefinition = {
  // Reuse the former milk-toast ID and collection slot.
  id: "crystalBall", displayName: "계란후라이콩떡이", mbti: "INFJ", profile: MALANG_3D_PROFILE_PRESETS.friedEgg,
  geometryColors: { inner: "#ffffff", mid: "#ffffff", outer: "#fffdf9" }, geometryShape: { xScale: 1.0, ySquash: 1.02, wobbleScale: 0, silhouette: "friedEgg" },
  interaction: { pressLimit: 0.68, pullLimit: 1.18, throwMultiplier: 0.4, collisionRestitution: 0.26, movementDrag: 0.958, returnForce: 4 },
  facePalette: { expression: "gentle", surfacePattern: "friedEgg", spotColor: "#f0b52d", blushColor: "#ee927f", eyeColor: "#5b3b24", mouthColor: "#6b3d29", spots: [] },
  speechLines: malangSpeech("계란후라이", "따뜻한 마음을 노른자처럼 품고 있다콩!", {
    press: ["노른자가 포옥 눌렸다콩!"], pull: ["흰자가 쭈욱 늘어난다콩!"], spin: ["프라이팬 위에서 빙글콩!"],
    bounce: ["반숙처럼 탱글 착지콩!"], idle: ["천천히 익어도 괜찮다콩!", "마음까지 따뜻하게 데워줄콩!"],
    hold: ["노른자 온기 나누는 중콩!"], morning: ["햇살 같은 아침이다콩!"], lunch: ["노른자는 반숙이 좋다콩!"], night: ["포근하게 덮어 잘콩~"]
  })
};

const cottonCandy: MalangSpeciesDefinition = {
  // Keep the former turtle storage ID so it returns in the same collection slot.
  id: "cottonCandy", displayName: "꿀호떡콩떡이", mbti: "ISFJ", profile: MALANG_3D_PROFILE_PRESETS.hotteok,
  geometryColors: { inner: "#fff6dc", mid: "#ffe2ae", outer: "#f4c47c" }, geometryShape: { xScale: 0.9, ySquash: 0.88, wobbleScale: 0, silhouette: "hotteok" },
  interaction: { pressLimit: 0.62, pullLimit: 1.12, throwMultiplier: 0.42, collisionRestitution: 0.28, movementDrag: 0.96, returnForce: 4.2 },
  facePalette: { expression: "gentle", faceOffsetY: -0.22, surfacePattern: "hotteok", spotColor: "#8d4c22", blushColor: "#ec866f", eyeColor: "#4a291c", mouthColor: "#5a3020", spots: [] },
  speechLines: malangSpeech("꿀호떡", "속에 달콤한 꿀이 가득 찼다콩!", {
    press: ["꿀이 포옥 퍼진다콩!"], pull: ["쫀득하게 늘어난다콩!"], spin: ["노릇노릇 빙글콩!"],
    bounce: ["따끈하게 착지콩!"], idle: ["갓 구워져서 따끈하다콩!", "한입 베어 물면 달콤하다콩!"],
    hold: ["손이 따뜻해진다콩!"], morning: ["따끈한 아침 간식콩!"], lunch: ["꿀 한 방울 나눠줄콩?"], night: ["달콤한 꿈 꿀콩~"]
  })
};

const greenApple: MalangSpeciesDefinition = {
  // Reuse the former dog storage ID for the remaining ESTP slot.
  id: "greenApple", displayName: "군만두콩떡이", mbti: "ESTP", profile: MALANG_3D_PROFILE_PRESETS.standard,
  geometryColors: { inner: "#fff0cd", mid: "#f7d493", outer: "#e9b96e" }, geometryShape: { xScale: 1.12, ySquash: 0.86, wobbleScale: 0, silhouette: "gyoza" },
  interaction: { pressLimit: 0.58, pullLimit: 1.08, throwMultiplier: 0.58, collisionRestitution: 0.5, movementDrag: 0.972, returnForce: 5.1 },
  facePalette: { expression: "excited", surfacePattern: "gyoza", faceOffsetY: -0.06, spotColor: "#c98d4e", blushColor: "#ee9a7f", eyeColor: "#68402b", mouthColor: "#73462f", spots: [] },
  speechLines: malangSpeech("군만두", "노릇노릇 바삭하게 구워졌만두!", {
    press: ["만두피가 포옥 눌렸만두!"], pull: ["쫄깃하게 쭈욱 늘어났만두!"], spin: ["팬 위에서 빙글만두!"],
    bounce: ["바삭하게 통통 튀었만두!"], idle: ["한쪽 면이 노릇노릇 익었만두!", "따끈할 때 같이 놀만두?"],
    hold: ["따뜻하게 안아줄만두!"], morning: ["아침 군만두 준비됐만두!"], lunch: ["간장 없이도 맛있만두!"], night: ["포근한 찜기 꿈 꿀만두~"]
  })
};

const chocolateIceCream: MalangSpeciesDefinition = {
  id: "chocolateIceCream", displayName: "곰돌이콩떡이", mbti: "ESFP", profile: MALANG_3D_PROFILE_PRESETS.bear,
  geometryColors: { inner: "#f2cd9c", mid: "#e0a869", outer: "#c98a52" }, geometryShape: { xScale: 0.97, ySquash: 1.1, wobbleScale: 0.004, silhouette: "bear" },
  interaction: { pressLimit: 0.34, pullLimit: 0.42, throwMultiplier: 0.38, collisionRestitution: 0.2, movementDrag: 0.955, returnForce: 3.8 },
  facePalette: { expression: "gentle", surfacePattern: "bear", spotColor: "#b97a42", blushColor: "#f28c82", eyeColor: "#4a2f22", mouthColor: "#7a3b32", spots: [] }, speechLines: malangSpeech("곰돌이", "포근한 눈밭처럼 안아줄곰!", { press: ["볼이 포옥 눌렸곰!"], pull: ["빙하처럼 쭈욱 늘어났곰!"], spin: ["눈송이처럼 빙글곰!"], bounce: ["폭신하게 착지했곰!"], idle: ["같이 눈밭에서 놀곰?", "포근하게 곁에 있을곰!"], hold: ["따뜻하게 안아줘서 좋곰!"], morning: ["하얀 아침이 반갑곰!"], lunch: ["달콤한 간식 먹을곰?"], night: ["포근한 꿈 꿀곰~"] })
};
const donut: MalangSpeciesDefinition = {
  id: "donut", displayName: "야옹이콩떡이", mbti: "ESFJ", profile: MALANG_3D_PROFILE_PRESETS.saltBread,
  geometryColors: { inner: "#fffdf8", mid: "#faf3e8", outer: "#e9dbc8" }, geometryShape: { xScale: 0.94, ySquash: 1.1, wobbleScale: 0.004, silhouette: "cat" },
  interaction: { pressLimit: 0.34, pullLimit: 0.42, throwMultiplier: 0.42, collisionRestitution: 0.28, movementDrag: 0.96, returnForce: 4.1 },
  facePalette: { expression: "gentle", surfacePattern: "cat", spotColor: "#35302f", blushColor: "#f49a7a", eyeColor: "#5a4038", mouthColor: "#8a5a52", spots: [] }, speechLines: malangSpeech("야옹이", "다 챙겼는지 확인할게냥!", { press: ["포근하게 눌렸냥!"], pull: ["도와주러 쭈욱냥!"], spin: ["빙글빙글 돌아간다냥!"], bounce: ["사뿐 착지냥!"], idle: ["오늘 기분은 어때냥?", "내가 옆에 있어줄게냥!"], hold: ["꼬옥 챙겨줄게냥!"], morning: ["모두 좋은 아침냥!"], lunch: ["간식 나눠먹자냥!"], night: ["이불 덮어줄게냥~"] })
};

const applySpeechStyles = () => {
  const enrichSpeech = (species: MalangSpeciesDefinition, lines: Partial<Record<SpeechMood, readonly string[]>>) => {
    for (const mood of Object.keys(lines) as SpeechMood[]) species.speechLines[mood] = [...(lines[mood] ?? []), ...species.speechLines[mood]];
  };
  enrichSpeech(potato, { press: ["깜쟈 납작해졌쟈!", "폭신하게 포옥쟈~"], pull: ["생각도 쭈우욱 늘어났쟈!", "긴 깜쟈는 처음이쟈?"], spin: ["빙글빙글 답 찾는 중이쟈!", "어라, 생각이 또르르쟈~"], bounce: ["콩! 깜쟈 착지했쟈!"], idle: ["깜쟈는 지금 말랑한 생각 중이쟈.", "궁금한 건 일단 굴려보쟈!"], hold: ["가만히 안아주면 따뜻하쟈."], morning: ["햇깜쟈처럼 반짝이는 아침이쟈!"], lunch: ["간식 생각이 몽글몽글쟈."], night: ["꿈속에서도 또르르 굴러가쟈~"] });
  enrichSpeech(beachBall, { press: ["꺄! 파도보다 더 짜릿해!"], pull: ["저기까지 단숨에 날아가자!"], spin: ["우리 지금 완전 축제 같아!"], bounce: ["한 번 더! 이번엔 더 높이!"], idle: ["재밌는 생각 났어! 일단 같이 가자!", "친구가 많으면 신남도 커져!"], hold: ["다음 놀이도 같이 하는 거지?"], morning: ["햇빛이다! 오늘은 무조건 좋은 날!"], lunch: ["간식 챙기고 바로 모험 가자!"], night: ["별빛 아래서도 파티는 계속이야!"] });
  enrichSpeech(peach, { press: ["마음까지 몽글해진 것 같아…"], pull: ["멀어져도 마음은 여기 남아 있어…"], spin: ["꽃잎이 된 기분이야…"], bounce: ["구름이 살짝 받아준 것 같아."], idle: ["오늘 네 마음은 무슨 색이야?", "작은 행복은 오래 바라볼수록 예뻐."], hold: ["말하지 않아도 이대로면 좋아…"], morning: ["햇살이 조용히 인사하네."], lunch: ["조금 쉬어도 괜찮아. 같이 있을게."], night: ["오늘 마음은 달빛 옆에 내려놓자."] });
  enrichSpeech(custard, { press: ["정량보다 세게 누르면 크림이 샌다슈!"], pull: ["순서대로, 천천히 당겨주슈."], spin: ["한 바퀴씩 정확하게 돈다슈."], bounce: ["착지 확인, 크림 확인, 이상 없슈!"], idle: ["약속한 만큼 크림을 꼭 채웠슈.", "차근차근 하면 흐트러질 일 없슈."], hold: ["정해진 시간까진 가만히 있겠슈."], morning: ["이불 정리부터 하고 시작하슈."], lunch: ["식사 시간은 거르면 안 된다슈."], night: ["오늘 할 일은 전부 확인했슈."] });
  enrichSpeech(soap, { press: ["걱정까지 보글보글 씻어줄게!"], pull: ["도움이 필요한 곳까지 닿아볼게!"], spin: ["좋은 기분을 모두에게 나눠주자!"], bounce: ["괜찮아? 같이 다시 일어나자!"], idle: ["네가 웃으면 나도 뽀득하게 기뻐!", "오늘 힘든 친구는 내가 먼저 챙길게."], hold: ["마음이 편해질 때까지 곁에 있을게."], morning: ["오늘도 서로 반짝이게 도와주자!"], lunch: ["너부터 잘 챙겨야 모두를 도울 수 있어."], night: ["오늘 애쓴 마음까지 깨끗이 쉬자."] });
  enrichSpeech(waterMochi, { press: ["압력 확인. 이 정도면 문제없어."], pull: ["도구는 없어도 손으로 해결 가능."], spin: ["균형점 찾았어. 그대로 가."], bounce: ["착지 완료. 다음은?"], idle: ["설명은 짧게, 해결은 확실하게.", "고장 난 거 있어? 잠깐 줘봐."], hold: ["움직이지 마. 금방 맞출게."], morning: ["준비 끝. 필요한 것부터 하자."], lunch: ["잠깐 충전하고 다시 움직이자."], night: ["정리 끝. 이제 쉬어."] });
  enrichSpeech(cloud, { press: ["포옥 누르면 집중 완료."], pull: ["쭉 늘리면 머릿속도 맑아져."], spin: ["휘이잉, 손끝에 바람이 모여!", "더 빠르게, 피젯 모드 시작."], bounce: ["구름처럼 사뿐 착지."], idle: ["생각날 때까지 천천히 만져봐.", "손이 심심하면 내가 빙글 돌아줄게."], hold: ["잠깐 멈추고 숨 한번."], morning: ["가볍게 굴리며 시작하자."], lunch: ["머리 식힐 겸 한 바퀴."], night: ["복잡한 생각은 바람에 보내자."] });
  enrichSpeech(crystalBall, { press: ["말하지 않아도 지친 마음이 느껴진다콩."], pull: ["멀리 있는 마음까지 따뜻하게 닿을콩."], spin: ["네 생각을 천천히 정리해볼콩?"], bounce: ["넘어져도 네 속도대로 일어나면 된다콩."], idle: ["괜찮다는 말보다 곁에 있어줄콩.", "네가 숨긴 마음도 소중히 데워둘콩."], hold: ["오늘은 아무 말 없이 기대도 된다콩."], morning: ["서두르지 않아도 좋은 아침이다콩."], lunch: ["마음까지 든든하게 챙겨 먹을콩."], night: ["오늘 못한 말은 꿈이 들어줄콩."] });
  enrichSpeech(greenApple, { press: ["일단 눌러봐야 감이 오지, 만두!"], pull: ["쭉 당겼으면 바로 놓아볼만두!"], spin: ["생각은 짧게, 회전은 빠르게 돌만두!"], bounce: ["착지했으면 바로 다음 판 갈만두!"], idle: ["재밌어 보이면 먼저 해보는 편이만두!", "가만히 고민할 시간에 한 번 더 돌만두!"], hold: ["준비됐으면 바로 출발할만두!"], morning: ["오늘도 몸부터 움직일만두!"], lunch: ["빨리 먹고 다시 놀만두!"], night: ["내일 할 건 내일 뛰면서 정할만두!"] });
  enrichSpeech(chocolateIceCream, { press: ["포옥 눌려도 금방 돌아올곰!"], pull: ["쭈욱 늘어나도 포근할곰!"], spin: ["눈밭처럼 신나게 빙글곰!"], bounce: ["폭신 착지! 한 번 더 놀곰!"], idle: ["오늘도 꼭 안아줄곰?", "포근한 자리는 여기라곰!"], hold: ["가만히 기대도 좋곰."], morning: ["기지개 쭉, 좋은 아침곰!"], lunch: ["간식 먹고 힘낼곰!"], night: ["따뜻한 꿈 꾸고 잘곰~"] });
  enrichSpeech(donut, { press: ["앗, 볼이 포옥 들어갔다냥~", "조금만 살살 눌러달라냥!"], pull: ["쭈우욱 늘어나도 우아하다냥~", "저기 간식 있는 데까지 닿겠다냥!"], spin: ["꼬리 쫓듯 빙글빙글 돈다냥!", "어지러워도 티 안 낼 거다냥~"], bounce: ["사뿐! 역시 고양이다냥.", "발부터 착지하는 건 기본이다냥!"], idle: ["가만히 있으면 먼저 다가갈지도 모른다냥~", "네 옆자리는 벌써 내가 찜했다냥.", "안 보는 척해도 다 보고 있다냥~"], hold: ["조금만 더 쓰다듬어달라냥~", "따뜻하니까 아직 놓지 말라냥."], morning: ["기지개 쭈우욱, 좋은 아침이다냥~", "햇빛 드는 자리는 내 자리다냥!"], lunch: ["간식 봉지 소리, 분명히 들었다냥!", "한입만 주면 얌전히 있을지도 모른다냥~"], night: ["이불 위는 내가 먼저 찜했다냥.", "골골골, 오늘은 곁에서 잘 거다냥~"] });
saltBread.speechLines = {
  press: ["메롱, 눌러도 아이디어는 안 납작해!", "앗! 이건 새로운 장난 방법인데?"],
  pull: ["잡을 수 있으면 잡아봐, 메롱~", "쭈욱 늘어나면 더 멀리 장난칠 수 있지!"],
  spin: ["정답 말고 재밌는 쪽으로 빙글!", "메롱 회전 실험 시작!"],
  bounce: ["예상 밖 착지 성공!", "또 튀면 더 재밌겠는데?"],
  idle: ["뻔한 건 재미없어, 메롱!", "새 장난 하나 떠올랐어!", "왜 꼭 얌전히 있어야 해?"],
  hold: ["잡혔지만 계획대로야!", "다음 장난 생각하는 중~"],
  morning: ["오늘은 뭘 뒤집어볼까?", "굿모닝, 메롱부터 시작!"],
  lunch: ["간식 조합 실험해볼래?", "메론빵이랑 뭐든 섞어보자!"],
  night: ["꿈에서도 새 작전 짤 거야!", "잘 자, 내일 또 놀라게 해줄게~"]
};
cottonCandy.speechLines = {
  press: ["살살 눌러, 안의 꿀이 뜨거울 수 있다콩.", "폭신하게 데워줄게콩."],
  pull: ["천천히 당겨도 괜찮다콩.", "쫀득한 만큼 오래 곁에 있을게콩."],
  spin: ["서두르지 말고 노릇하게 빙글콩.", "골고루 따뜻해지는 중콩."],
  bounce: ["다치지 않게 포근히 착지콩.", "괜찮아? 놀라진 않았콩?"],
  idle: ["따뜻할 때 한입 챙겨 먹을콩?", "네 몫의 꿀은 남겨뒀다콩.", "오늘도 든든하게 곁에 있을게콩."],
  hold: ["손 시리지 않게 데워줄게콩.", "편해질 때까지 이렇게 있을콩."],
  morning: ["따끈한 아침 챙겨왔콩.", "오늘도 천천히 시작할콩?"],
  lunch: ["바빠도 간식은 꼭 챙길콩.", "꿀 한 방울 나눠 먹을콩?"],
  night: ["식기 전에 이불 속으로 갈콩.", "달콤하고 포근한 꿈 꿀콩."]
};
rocket.speechLines = { press: ["꾹 눌러도 추진력은 안 꺼진다, 야르!"], pull: ["쭈우욱 충전! 화성 갈 끄니까!"], spin: ["궤도 계산 끝, 야르르~"], bounce: ["착지 성공! 다음은 화성 갈 끄니까!"], idle: ["화성 갈 끄니까, 꽉 잡아!", "야르! 목표는 크게 잡는 거야"], hold: ["카운트다운 중이야, 화성 갈 끄니까!"], morning: ["굿모닝 야르! 오늘도 화성 갈 끄니까!"], lunch: ["연료 냠냠! 화성 갈 끄니까!"], night: ["별길 저장 완료, 내일 화성 갈 끄니까!"] };
fullMoon.speechLines = { press: ["달빛 볼이 포옥 들어갔다리~", "살짝 눌렀더니 초승달이 됐다리!"], pull: ["마음 가는 만큼 둥실 늘어난다리~", "달빛 꼬리가 길게 이어진다리!"], spin: ["달무리도 내 리듬대로 빙글 돈다리~", "밤하늘에 동그란 길을 그린다리!"], bounce: ["토끼 얼굴이 깡충 인사했다리!", "달토끼들이 깜짝 놀라 튀어나왔다리~"], idle: ["오늘 달빛은 무슨 색으로 보인다리?", "조용한 밤도 나만의 무대가 된다리~", "예쁜 순간은 서두르지 않고 느낀다리."], hold: ["달빛 아래 말없이 같이 있는다리~", "가만히 안고 있으면 마음도 둥실해진다리."], morning: ["낮빛 속에서도 은은하게 반짝인다리!", "아침 구름 뒤에서 살짝 구경한다리~"], lunch: ["잠깐 멈춰 구름 모양을 볼래다리?", "햇빛 아래서도 달토끼는 쉬지 않는다리!"], night: ["오늘 밤은 마음 가는 대로 반짝인다리!", "별들 사이에 네 소원도 띄워둔다리~"] };
clock.speechLines = { press: ["띠리링! 일정 시작!", "알람 점검 완료!"], pull: ["시간을 쭈욱 맞춰봐요!"], spin: ["분침이 바쁘게 빙글빙글!"], bounce: ["정각에 착지 완료!"], idle: ["다음 알람은 몇 시로 할까요?", "째깍째깍, 준비 완료!"], hold: ["잠깐 정지 모드예요."], morning: ["띠리링! 좋은 아침!"], lunch: ["점심 알람이 울렸어요!"], night: ["오늘 일정 끝, 알람도 잘 자요."] };
  // 인스타 감성 대사 레이어: 기존 대사를 지우지 않고 앞에 얹어 자주 나오게 한다.
  enrichSpeech(potato, { press: ["폼 미쳤다… 납작해졌잖아", "이 말랑함, 실화냐"], idle: ["오늘 무드: 포근 그 잡채", "갓생은 모르겠고 갓말랑은 가능", "TMI인데 나 생각보다 감성적이야"], hold: ["이 순간 저장해두고 싶다"], pull: ["쭈욱 늘어나는 게 내 매력 포인트"] });
  enrichSpeech(saltBread, { press: ["메롱~ 이건 못 참지", "장난 폼 미쳤다"], idle: ["오늘도 텐션 찐텐으로 간다", "뻔한 하루는 노잼이잖아", "내 무드는 달달+장난 그 잡채"], hold: ["잡혔는데 왜 기분 좋지?"] });
  enrichSpeech(beachBall, { press: ["텐션 폭발 직전이야!", "이 바이브 실화냐고"], idle: ["오늘 인생샷 각이다", "바다 무드 장착 완료", "신남이 과해? 그게 나야"], bounce: ["하늘까지 폼 미쳤다!"] });
  enrichSpeech(peach, { press: ["심쿵… 방금 그거 뭐야", "볼 빨개진 거 티 나?"], idle: ["오늘 무드는 몽글몽글", "작은 행복 수집 중이야", "이 감성, 나만 느끼는 거 아니지?"], hold: ["이대로 시간 멈췄으면 좋겠다"] });
  enrichSpeech(custard, { press: ["크림 대방출 사태 발생", "이건 계획에 없던 폭신함인데"], idle: ["오늘도 갓생 루틴 완료", "달달함은 정량대로, 마음은 듬뿍"], hold: ["안정감 그 잡채야 지금"] });
  enrichSpeech(soap, { press: ["거품 폼 미쳤다 보글보글", "뽀득함이 차올라"], idle: ["오늘 기분 리프레시 완료", "힐링 무드 제대로 장착했어"], hold: ["마음까지 뽀득해지는 중"] });
  enrichSpeech(waterMochi, { press: ["출렁임 감지. 나쁘지 않아"], idle: ["무드는 맑음, 텐션은 잔잔", "설명 생략, 그냥 좋아"], pull: ["늘어나는 폼이 꽤 괜찮아"] });
  enrichSpeech(cloud, { press: ["몽글함 MAX 찍었어"], idle: ["오늘 바이브는 구름 위", "복잡한 건 바람에 맡기자", "힐링 그 잡채인 하루야"], spin: ["피젯 폼 미쳤다 휘이잉"] });
  enrichSpeech(crystalBall, { press: ["노른자 심쿵했잖아"], idle: ["따뜻함은 내 시그니처야", "오늘 무드: 반숙처럼 몽글"], hold: ["온기 충전 중, 방해 금지"] });
  enrichSpeech(cottonCandy, { press: ["꿀맛 폼 미쳤다"], idle: ["달달함 과다 섭취 주의", "오늘도 따끈한 무드야"], hold: ["이 포근함, 저장해두고 싶다"] });
  enrichSpeech(greenApple, { press: ["바삭함이 살아있네!"], idle: ["고민은 짧게, 텐션은 길게", "일단 해보는 게 내 스타일"], bounce: ["착지 폼 미쳤다 만두!"] });
  enrichSpeech(chocolateIceCream, { press: ["포근함 폭발했곰"], idle: ["오늘 무드는 눈밭 힐링", "안아주면 텐션 올라가곰"], hold: ["이 순간 박제하고 싶곰"] });
  enrichSpeech(donut, { press: ["흥, 귀여운 건 인정한다냥"], idle: ["오늘 무드는 시크+다정", "츤데레 폼 미쳤다냥"], hold: ["조금만 더, 이건 특별 허락이다냥"] });
  enrichSpeech(rocket, { press: ["추진력 폼 미쳤다, 야르!"], idle: ["목표는 크게, 텐션은 더 크게", "오늘도 갓생 궤도 진입"], pull: ["충전 완료. 이제 쏜다"] });
  enrichSpeech(fullMoon, { press: ["달빛 심쿵했다리"], idle: ["밤 무드 제대로 탔다리", "이 감성, 달도 인정할 듯"], hold: ["조용한 힐링 그 잡채다리"] });
  enrichSpeech(clock, { press: ["알람 폼 미쳤어요, 띠리링!"], idle: ["오늘 일정, 갓생으로 정리 완료", "시간 관리 폼이 남달라요"], bounce: ["정각 착지, 완벽해요"] });

  // 전 종 대사 검수본: 과하게 트렌디하게, 종별 말투 유지. 기존 대사를 전부 교체한다.
  potato.speechLines = { press: ["폼 미쳤다… 납작해졌쟈", "이 말랑함 실화냐쟈", "꾹 눌리니까 생각도 포옥쟈", "납작 깜쟈 등장쟈"], pull: ["쭈욱 늘어난 게 매력 포인트쟈", "긴 깜쟈 폼 미쳤쟈", "생각도 같이 늘어났쟈", "놓으면 또르르 복귀쟈"], spin: ["빙글빙글 답 찾는 중이쟈", "회전 데이터 수집 완료쟈", "세상이 둥근 이유 알겠쟈", "또르르 폼 미쳤쟈"], bounce: ["콩! 착지 폼 미쳤쟈", "데굴데굴 복귀 완료쟈", "또 튀는 거 실화냐쟈", "깜쟈 착지 각도 완벽쟈"], idle: ["오늘 무드: 포근 그 잡채쟈", "갓생 말고 갓말랑 하쟈", "TMI인데 나 감성적이쟈", "궁금하면 일단 굴려보쟈"], hold: ["이 순간 저장해두고 싶쟈", "가만히 안아주면 따뜻하쟈", "탱글 유지 중이쟈", "기대도 되는 거 맞쟈?"], morning: ["햇깜쟈 모닝 폼 미쳤쟈", "눈 떴쟈, 오늘도 말랑하쟈", "아침 충전 완료쟈"], lunch: ["간식 생각 몽글몽글쟈", "밥 먹고 말랑하쟈", "깜쟈도 한입 궁금하쟈"], night: ["꿈에서도 또르르 굴러가쟈", "이불 속으로 포옥쟈", "잘 자쟈, 내일 또 말랑하쟈"] };
  saltBread.speechLines = { press: ["메롱~ 이건 못 참지", "장난 폼 미쳤다, 메롱!", "눌러도 아이디어는 안 납작해", "앗 들켰다, 메롱메롱"], pull: ["잡을 수 있으면 잡아봐 메롱~", "쭈욱 도망가는 폼 미쳤다", "속은 폭신, 겉은 장난꾸러기", "놓치면 또 메롱이다?"], spin: ["메롱 회전 실험 시작!", "정답 말고 재밌는 쪽으로 빙글", "빵글빵글 폼 미쳤다", "잡아봐 잡아봐 메롱~"], bounce: ["예상 밖 착지 성공 메롱", "폭신 착지, 안 아파요", "또 튀면 더 재밌겠는데?", "톡! 장난 재개각"], idle: ["뻔한 하루는 노잼이잖아", "오늘 텐션 찐텐으로 간다", "새 장난 하나 떠올랐어 메롱", "내 무드: 달달+장난 그 잡채"], hold: ["잡혔는데 왜 기분 좋지?", "잡혔지만 계획대로야 메롱", "놓치면 또 장난칠 거야", "폭신하게 버티는 중"], morning: ["굿모닝, 메롱부터 시작!", "오늘은 뭘 뒤집어볼까?", "메론향 모닝 폼 미쳤다"], lunch: ["간식 조합 실험해볼래?", "든든하게 먹고 장난치자", "한입만큼 행복해 메롱"], night: ["꿈에서도 새 작전 짤 거야", "잘 자, 내일 또 놀라게 해줄게", "이불도 말랑말랑 메롱"] };
  beachBall.speechLines = { press: ["텐션 폭발 직전이야!!", "이 바이브 실화냐고!", "꺄아아악 더 눌러봐!", "바람 꽉 찼어, 폼 미쳤다!"], pull: ["저기까지 단숨에 날아가자!", "바람 빠진다아~ 꺄악!", "대박대박 길어진다!", "놓치지 마, 레츠고!"], spin: ["레츠고 파도타기!!", "우리 지금 완전 축제 같아!", "빙글빙글 야호호호~", "하늘도 바다도 파랑!"], bounce: ["하늘까지 폼 미쳤다!", "통! 또 간다 또 가!", "한 번 더, 더 높이!", "모래 위 착지 야호~"], idle: ["오늘 인생샷 각이다!", "바다 무드 장착 완료!", "신남이 과해? 그게 나야!", "같이 소리 질러, 레츠고!"], hold: ["다음 놀이도 같이 하는 거지?", "파티는 아직 안 끝났어!", "잡고 있으면 안심돼 야호", "다음엔 어디로 튈까?"], morning: ["햇빛이다! 오늘 무조건 좋은 날!", "굿모닝 야호~ 레츠고!", "오늘도 텐션 MAX로 가자!"], lunch: ["간식 챙기고 바로 모험 가자!", "시원한 바람 폼 미쳤다!", "에너지 충전 완료 야호!"], night: ["별빛 파티 레츠고!", "오늘 밤도 반짝이자!", "밤바다 무드 미쳤다!"] };
  peach.speechLines = { press: ["심쿵… 방금 그거 뭐야", "볼 빨개진 거 티 나…?", "마음까지 몽글해졌어…", "조심히 포옥… 두근두근"], pull: ["살살 당겨줘… 부끄러워", "멀어져도 마음은 여기 있어…", "구름처럼 늘어나…", "너무 멀리 가면 무서워…"], spin: ["꽃잎이 된 기분이야…", "빙글빙글 꿈꾸는 중", "잎도 같이 춤춰…", "작은 야르… 두근"], bounce: ["구름이 살짝 받아줬어", "포옥, 괜찮아… 두근", "살랑살랑 복귀 중", "야호… 괜찮아 다행이야"], idle: ["오늘 무드는 몽글몽글", "작은 행복 수집 중이야", "날 선택해줘서 감동이야…", "옆에 있어줘… 그걸로 돼"], hold: ["이대로 시간 멈췄으면…", "말 안 해도 이대로 좋아…", "계속 있어줘… 고마워"], morning: ["햇살이 조용히 인사하네", "좋은 아침… 사랑해", "오늘도 두근두근이야"], lunch: ["조금 쉬어도 괜찮아, 같이 있을게", "밥 먹고 왔어? 다행이야", "같이 쉬자, 몽글몽글"], night: ["오늘 마음은 달빛 옆에 놓자", "잘 자, 사랑해", "꿈에서 또 만나…"] };
  custard.speechLines = { press: ["크림 대방출 사태 발생슈!", "정량 초과! 크림 샌다슈!", "와랄라라 슈크림 토슈!", "이건 계획에 없던 폭신함슈"], pull: ["순서대로 천천히 당겨주슈", "슈슈슈 늘어난다슈!", "쭈욱 늘어났슈, 확인 완료", "살살 잡아줘슈"], spin: ["한 바퀴씩 정확하게 돈다슈", "슈르르 빙글 폼 미쳤슈", "크림도 빙글빙글슈"], bounce: ["착지 확인, 크림 확인, 이상 없슈!", "슈콩! 착지 완료슈", "크림은 무사해슈"], idle: ["오늘도 갓생 루틴 완료슈", "달달함은 정량, 마음은 듬뿍슈", "약속한 만큼 크림 채웠슈", "차근차근 하면 안 흐트러져슈"], hold: ["안정감 그 잡채슈", "정해진 시간까지 가만히 있겠슈", "슈크림 꼬옥, 따끈하슈"], morning: ["이불 정리부터 하고 시작하슈", "슈슈슈 좋은 아침슈!", "달콤하게 시작하슈~"], lunch: ["식사 시간은 거르면 안 된다슈", "슈크림 한입 할래슈?", "배가 꼬르륵이슈"], night: ["오늘 할 일 전부 확인했슈", "슈슈슈 잘 자슈~", "내일 또 만나슈!"] };
  soap.speechLines = { press: ["거품 폼 미쳤다 보글보글!", "걱정까지 씻어줄게 꾸욱!", "뽀득함이 차올라!", "몽글몽글 간지러워!"], pull: ["도움 필요한 곳까지 닿아볼게!", "쭈우욱 미끌~ 거품도 따라가", "살살 당겨줘, 보글보글"], spin: ["좋은 기분 모두에게 나눠주자!", "보글빙글 거품 춤춘다!", "뱅글뱅글 씻자 씻자!"], bounce: ["괜찮아? 같이 다시 일어나자!", "뽀득콩 착지 완료!", "거품 폭신, 안 아파!"], idle: ["오늘 기분 리프레시 완료!", "힐링 무드 제대로 장착했어", "네가 웃으면 나도 뽀득해!", "힘든 친구는 내가 챙길게"], hold: ["마음까지 뽀득해지는 중", "편해질 때까지 곁에 있을게", "손이 따뜻해, 꼬옥 잡아줘"], morning: ["뽀득한 아침, 잘 잤어?", "오늘도 서로 반짝이게 돕자!", "몽글몽글 일어나~"], lunch: ["너부터 챙겨야 모두를 도와", "밥 먹고 뽀득하게 쉬자", "거품 간식 냠냠"], night: ["오늘 애쓴 마음까지 쉬자", "거품 이불 덮고 잘 자", "몽글한 꿈 꿔~"] };
  waterMochi.speechLines = { press: ["출렁임 감지. 나쁘지 않아", "압력 확인. 문제없어", "앗 출렁, 오이쉬~", "오이데 오이데~"], pull: ["늘어나는 폼 꽤 괜찮아", "마뗴루요~ 쭈욱 출렁", "도구 없어도 해결 가능"], spin: ["균형점 찾았어. 그대로 가", "또르르 빙글, 오이데~", "야호~ 출렁 회전"], bounce: ["착지 완료. 다음은?", "퐁당콩, 오이쉬~", "통통 출렁, 문제없어"], idle: ["무드는 맑음, 텐션은 잔잔", "설명 생략, 그냥 좋아", "고장 난 거 있어? 줘봐", "오이데 오이데~"], hold: ["움직이지 마. 금방 맞출게", "꼬옥 있어줘, 오이데~", "오이쉬~ 이대로 좋아"], morning: ["준비 끝. 필요한 것부터 하자", "맑게 출렁, 야호~", "오이데 오이데, 아침이야"], lunch: ["잠깐 충전하고 다시 움직이자", "같이 냠냠, 찰랑찰랑", "오이쉬~ 에너지 충전"], night: ["정리 끝. 이제 쉬어", "오야스미~ 달빛 찰랑", "마뗴루요~ 잘 자"] };
  cloud.speechLines = { press: ["몽글함 MAX 찍었어", "포옥 누르면 집중 완료", "꾸릉꾸릉 납작해졌어", "포그으은 꾸욱!"], pull: ["쭉 늘리면 머릿속도 맑아져", "구름꼬리 쭈욱~ 슈우웅", "꾸릉꾸릉 늘어난다!"], spin: ["피젯 폼 미쳤다 휘이잉!", "더 빠르게, 피젯 모드 시작", "손끝에 바람이 모여!"], bounce: ["구름처럼 사뿐 착지", "붕붕 폭신콩!", "포그으은 착지 완료"], idle: ["오늘 바이브는 구름 위", "복잡한 건 바람에 맡기자", "힐링 그 잡채인 하루야", "손 심심하면 빙글 돌아줄게"], hold: ["잠깐 멈추고 숨 한번", "포그으은 안아줘", "붕붕 붙어있자 꾸릉"], morning: ["가볍게 굴리며 시작하자", "꾸릉꾸릉 좋은 아침!", "포그으은 햇살이야"], lunch: ["머리 식힐 겸 한 바퀴", "붕붕 쉬어가자~", "포그으은 낮잠 각"], night: ["복잡한 생각은 바람에 보내자", "포그으은 꿈 꿔~", "별 옆으로 슈우웅~"] };
  cottonCandy.speechLines = { press: ["꿀맛 폼 미쳤다콩!", "살살 눌러, 꿀이 뜨거울 수 있다콩", "폭신하게 데워줄게콩", "꿀이 포옥 퍼진다콩"], pull: ["천천히 당겨도 괜찮다콩", "쫀득한 만큼 오래 곁에 있을게콩", "쫀득하게 늘어난다콩"], spin: ["서두르지 말고 노릇하게 빙글콩", "골고루 따뜻해지는 중콩", "노릇노릇 빙글콩!"], bounce: ["다치지 않게 포근히 착지콩", "괜찮아? 놀라진 않았콩?", "따끈하게 착지콩!"], idle: ["달달함 과다 섭취 주의콩", "오늘도 따끈한 무드다콩", "네 몫의 꿀은 남겨뒀다콩", "든든하게 곁에 있을게콩"], hold: ["이 포근함 저장해두고 싶다콩", "손 시리지 않게 데워줄게콩", "편해질 때까지 이렇게 있을콩"], morning: ["따끈한 아침 챙겨왔콩", "오늘도 천천히 시작할콩?", "갓 구워져서 따끈하다콩"], lunch: ["바빠도 간식은 꼭 챙길콩", "꿀 한 방울 나눠 먹을콩?", "한입 베어 물면 달콤하다콩"], night: ["식기 전에 이불 속으로 갈콩", "달콤하고 포근한 꿈 꿀콩", "잘 자콩, 따뜻하게"] };
  greenApple.speechLines = { press: ["바삭함이 살아있네만두!", "일단 눌러봐야 감이 오지 만두!", "만두피 포옥 눌렸만두!", "노릇노릇 폼 미쳤만두!"], pull: ["쭉 당겼으면 바로 놓아볼만두!", "쫄깃하게 쭈욱 늘어났만두!", "준비됐으면 출발할만두!"], spin: ["생각은 짧게, 회전은 빠르게만두!", "팬 위에서 빙글만두!", "고민할 시간에 한 번 더 돌만두!"], bounce: ["착지 폼 미쳤다 만두!", "바삭하게 통통 튀었만두!", "착지했으면 바로 다음 판만두!"], idle: ["고민은 짧게, 텐션은 길게만두", "일단 해보는 게 내 스타일만두", "재밌어 보이면 먼저 해볼만두!", "따끈할 때 같이 놀만두?"], hold: ["준비됐으면 바로 출발할만두!", "따뜻하게 안아줄만두!", "가만히는 내 스타일 아니만두"], morning: ["오늘도 몸부터 움직일만두!", "아침 군만두 준비됐만두!", "노릇하게 시작할만두!"], lunch: ["빨리 먹고 다시 놀만두!", "간장 없이도 맛있만두!", "한입 먹고 텐션 올릴만두!"], night: ["내일 할 건 뛰면서 정할만두!", "포근한 찜기 꿈 꿀만두~", "오늘도 바삭했만두, 잘 자만두"] };
  chocolateIceCream.speechLines = { press: ["포근함 폭발했곰!", "볼이 포옥 눌렸곰!", "포옥 눌려도 금방 돌아올곰", "말랑 폼 미쳤곰!"], pull: ["쭈욱 늘어나도 포근할곰!", "빙하처럼 쭈욱 늘어났곰!", "늘어나도 안아줄곰!"], spin: ["눈밭처럼 신나게 빙글곰!", "눈송이처럼 빙글곰!", "신나서 텐션 올랐곰!"], bounce: ["폭신 착지! 한 번 더 놀곰!", "폭신하게 착지했곰!", "눈밭 착지 폼 미쳤곰!"], idle: ["오늘 무드는 눈밭 힐링곰", "안아주면 텐션 올라가곰", "오늘도 꼭 안아줄곰?", "포근한 자리는 여기라곰!"], hold: ["이 순간 박제하고 싶곰", "가만히 기대도 좋곰", "따뜻하게 안아줘서 좋곰!"], morning: ["기지개 쭉, 좋은 아침곰!", "하얀 아침이 반갑곰!", "포근하게 시작할곰!"], lunch: ["간식 먹고 힘낼곰!", "달콤한 간식 먹을곰?", "든든하게 챙겨 먹을곰!"], night: ["따뜻한 꿈 꾸고 잘곰~", "포근한 꿈 꿀곰~", "이불 속으로 포옥곰"] };
  donut.speechLines = { press: ["흥, 귀여운 건 인정한다냥", "앗 볼이 포옥 들어갔다냥~", "조금만 살살 눌러달라냥!", "츤데레 폼 미쳤다냥"], pull: ["쭈우욱 늘어나도 우아하다냥~", "간식 있는 데까지 닿겠다냥!", "도와주러 쭈욱냥!"], spin: ["꼬리 쫓듯 빙글빙글 돈다냥!", "어지러워도 티 안 낼 거다냥~", "빙글빙글 돌아간다냥!"], bounce: ["사뿐! 역시 고양이다냥", "발부터 착지하는 건 기본이다냥!", "사뿐 착지냥, 완벽하다냥"], idle: ["오늘 무드는 시크+다정냥", "네 옆자리는 내가 찜했다냥", "안 보는 척해도 다 보고 있다냥~", "가만히 있으면 다가갈지도냥~"], hold: ["조금만 더, 특별 허락이다냥", "따뜻하니까 아직 놓지 말라냥", "꼬옥 챙겨줄게냥!"], morning: ["기지개 쭈우욱, 좋은 아침이다냥~", "햇빛 드는 자리는 내 자리다냥!", "모두 좋은 아침냥!"], lunch: ["간식 봉지 소리, 분명히 들었다냥!", "한입만 주면 얌전할지도냥~", "간식 나눠먹자냥!"], night: ["이불 위는 내가 먼저 찜했다냥", "골골골, 곁에서 잘 거다냥~", "이불 덮어줄게냥~"] };
  crystalBall.speechLines = { press: ["노른자 심쿵했잖아콩", "말 안 해도 지친 마음 느껴진다콩", "노른자가 포옥 눌렸다콩!", "따뜻하게 눌렸콩"], pull: ["멀리 있는 마음까지 닿을콩", "흰자가 쭈욱 늘어난다콩!", "마음까지 쭈욱 이어질콩"], spin: ["네 생각 천천히 정리해볼콩?", "프라이팬 위에서 빙글콩!", "둥글게 굴러가도 괜찮다콩"], bounce: ["넘어져도 네 속도대로 일어나면 된다콩", "반숙처럼 탱글 착지콩!", "포옥 착지, 괜찮다콩"], idle: ["따뜻함은 내 시그니처다콩", "오늘 무드: 반숙처럼 몽글콩", "괜찮다는 말보다 곁에 있어줄콩", "숨긴 마음도 소중히 데워둘콩"], hold: ["온기 충전 중, 방해 금지콩", "오늘은 말없이 기대도 된다콩", "노른자 온기 나누는 중콩!"], morning: ["서두르지 않아도 좋은 아침이다콩", "햇살 같은 아침이다콩!", "천천히 익어도 괜찮다콩"], lunch: ["마음까지 든든하게 챙겨 먹을콩", "노른자는 반숙이 좋다콩!", "따뜻하게 한입 할콩?"], night: ["오늘 못한 말은 꿈이 들어줄콩", "포근하게 덮어 잘콩~", "달빛 아래 쉬어갈콩"] };
  rocket.speechLines = { press: ["추진력 폼 미쳤다, 야르!", "꾹 눌러도 추진력은 안 꺼진다!", "목표 압축 완료, 야르!"], pull: ["충전 완료. 이제 쏜다, 야르!", "쭈우욱 충전! 화성 갈 끄니까!", "추진력 MAX 찍었다!"], spin: ["궤도 계산 끝, 야르르~", "진로 계산 완료!", "회전 폼 미쳤다, 야르!"], bounce: ["착지 성공! 다음은 화성 갈 끄니까!", "다음 목표로 전진, 야르!", "착지 폼 완벽하다!"], idle: ["목표는 크게, 텐션은 더 크게!", "오늘도 갓생 궤도 진입, 야르!", "화성 갈 끄니까, 꽉 잡아!", "목표 정하면 바로 출발!"], hold: ["카운트다운 중이야, 화성 갈 끄니까!", "발사 준비 완료, 야르!", "꽉 잡아, 곧 쏜다!"], morning: ["굿모닝 야르! 오늘도 화성 갈 끄니까!", "오늘 목표, 발사 준비!", "아침부터 추진력 MAX!"], lunch: ["연료 냠냠! 화성 갈 끄니까!", "에너지 보급 완료, 야르!", "든든하게 충전하자!"], night: ["별길 저장 완료, 내일 화성 갈 끄니까!", "내일의 궤도 설정 완료!", "잘 자, 내일 또 쏜다 야르!"] };
  fullMoon.speechLines = { press: ["달빛 심쿵했다리", "달빛 볼이 포옥 들어갔다리~", "살짝 눌렀더니 초승달 됐다리!"], pull: ["마음 가는 만큼 둥실 늘어난다리~", "달빛 꼬리가 길게 이어진다리!", "둥실 길어졌어다리~"], spin: ["달무리도 내 리듬대로 빙글 돈다리~", "밤하늘에 동그란 길 그린다리!", "달무리 빙글 폼 미쳤다리"], bounce: ["토끼 얼굴이 깡충 인사했다리!", "달토끼들이 깜짝 놀라 튀어나왔다리~", "깡충 착지 완료다리!"], idle: ["밤 무드 제대로 탔다리", "이 감성, 달도 인정할 듯다리", "오늘 달빛은 무슨 색이다리?", "조용한 밤도 내 무대다리~"], hold: ["조용한 힐링 그 잡채다리", "달빛 아래 말없이 같이 있는다리~", "안고 있으면 마음도 둥실해진다리"], morning: ["낮빛 속에서도 은은하게 반짝인다리!", "아침 구름 뒤에서 구경한다리~", "낮에도 은은하게 빛날게다리"], lunch: ["잠깐 멈춰 구름 모양 볼래다리?", "햇빛 아래서도 달토끼는 쉰다리!", "둥실 쉬어가자다리~"], night: ["오늘 밤은 마음 가는 대로 반짝인다리!", "별들 사이에 네 소원도 띄워둔다리~", "오늘 밤은 보름달이다리"] };
  clock.speechLines = { press: ["알람 폼 미쳤어요, 띠리링!", "띠리링! 일정 시작!", "알람 점검 완료!"], pull: ["시간을 쭈욱 맞춰봐요!", "쭈욱 늘려도 정각은 지켜요", "분침 폼 미쳤어요"], spin: ["분침이 바쁘게 빙글빙글!", "착착 돌아가는 폼 미쳤어요", "회전도 정확하게!"], bounce: ["정각 착지, 완벽해요!", "정각에 착지 완료!", "다시 제시간이에요!"], idle: ["오늘 일정, 갓생으로 정리 완료!", "시간 관리 폼이 남달라요", "다음 알람은 몇 시로 할까요?", "째깍째깍 준비 완료!"], hold: ["잠깐 정지 모드예요", "정시 모드 충전 중이에요", "이 시간은 저장해둘게요"], morning: ["띠리링! 좋은 아침!", "오늘 일정 시작해요!", "아침 알람 폼 미쳤어요"], lunch: ["점심 알람이 울렸어요!", "점심 시간도 정확하게!", "든든하게 먹고 다음 일정!"], night: ["오늘 일정 끝, 알람도 잘 자요", "오늘 일정 완료!", "내일 알람 맞춰뒀어요"] };
};
const rocket: MalangSpeciesDefinition = { id: "rocket", displayName: "로켓콩떡이", mbti: "ENTJ", profile: MALANG_3D_PROFILE_PRESETS.character, geometryColors: { inner: "#fffdf6", mid: "#fffaf0", outer: "#f9e8d2" }, geometryShape: { xScale: 0.92, ySquash: 1.04, wobbleScale: 0, silhouette: "rocket" }, interaction: { pressLimit: 0.38, pullLimit: 0.82, throwMultiplier: 1.32, collisionRestitution: 0.72, movementDrag: 0.988, returnForce: 2.8 }, facePalette: { expression: "excited", faceOffsetY: 0.07, spotColor: "#f1b04f", blushColor: "#f2a48f", eyeColor: "#4a3428", mouthColor: "#6b4a35", spots: [] }, speechLines: { press: ["목표 압축 완료!"], pull: ["추진력 충전 중!"], spin: ["진로 계산 완료!"], bounce: ["다음 목표로 전진!"], idle: ["목표를 정하면 바로 출발!"], hold: ["카운트다운 준비!"], morning: ["오늘 목표, 발사 준비!"], lunch: ["에너지 보급 완료!"], night: ["내일의 궤도 설정 완료!"] } };
const fullMoon: MalangSpeciesDefinition = { id: "fullMoon", displayName: "달토끼콩떡이", mbti: "ISFP", profile: MALANG_3D_PROFILE_PRESETS.riceCake, geometryColors: { inner: "#fffdf8", mid: "#fdf1e3", outer: "#ecd6c2" }, geometryShape: { xScale: 0.88, ySquash: 1.12, wobbleScale: 0.003, silhouette: "bunny" }, interaction: { pressLimit: 0.34, pullLimit: 0.42, throwMultiplier: 0.62, collisionRestitution: 0.48, movementDrag: 0.982, returnForce: 2.2 }, facePalette: { expression: "dreamy", surfacePattern: "bunny", spotColor: "#ecdde6", blushColor: "#f2a0ae", eyeColor: "#5a4038", mouthColor: "#8a5a52", spots: [] }, speechLines: { press: ["달빛이 포옥~"], pull: ["둥실 길어졌어"], spin: ["달무리 빙글~"], bounce: ["토끼들이 깡충!"], idle: ["마음 가는 대로 둥실~"], hold: ["달빛 아래 같이 있자"], morning: ["낮에도 은은하게 빛날게"], lunch: ["잠깐 둥실 쉬어가자"], night: ["오늘 밤은 보름달이야"] } };
const clock: MalangSpeciesDefinition = { id: "clock", displayName: "시계콩떡이", mbti: "ESTJ", profile: MALANG_3D_PROFILE_PRESETS.standard, geometryColors: { inner: "#fffaf0", mid: "#f7ead2", outer: "#e3c491" }, geometryShape: { xScale: 1, ySquash: 1, wobbleScale: 0 }, interaction: { pressLimit: 0.28, pullLimit: 0.52, throwMultiplier: 0.52, collisionRestitution: 0.38, movementDrag: 0.97, returnForce: 4.4 }, facePalette: { expression: "curious", surfacePattern: "clock", spotColor: "#b29161", blushColor: "#e6a08e", eyeColor: "#493d31", mouthColor: "#594a3b", spots: [] }, speechLines: { press: ["일정 확인!"], pull: ["시간을 맞춰봐요"], spin: ["분침이 착착!"], bounce: ["다시 제시간!"], idle: ["할 일을 반듯하게 정리해요"], hold: ["정시 모드 충전 중"], morning: ["오늘 일정 시작!"], lunch: ["점심 시간도 정확하게"], night: ["오늘 일정 완료!"] } };
const star: MalangSpeciesDefinition = { id: "star", displayName: "별말랑이", mbti: "히든", profile: MALANG_3D_PROFILE_PRESETS.character, geometryColors: { inner: "#fff3a0", mid: "#ffe14d", outer: "#ffc21f" }, geometryShape: { xScale: 0.98, ySquash: 1, wobbleScale: 0, silhouette: "star" }, interaction: { pressLimit: 0.5, pullLimit: 0.8, throwMultiplier: 0.95, collisionRestitution: 0.72, movementDrag: 0.985, returnForce: 2.2 }, facePalette: { expression: "dreamy", surfacePattern: "star", spotColor: "#f5c542", blushColor: "#f6a97e", eyeColor: "#4a2c17", mouthColor: "#6b3d1c", spots: [] }, speechLines: { press: ["뾰로롱! 별이 튀어나왔별!", "소원이 포옥 눌렸별!", "반짝, 심쿵했별"], pull: ["미끄러지듯 슝~ 별 날린다별!", "별빛이 쭈욱 이어져별~", "소원 꼬리가 길어져별"], spin: ["빙글빙글, 은하수 회전별!", "반짝반짝 회전별"], bounce: ["별똥별처럼 착지별!", "통통, 소원 배달 완료별"], idle: ["네 소원, 내가 들어줄게별", "100개의 별사탕이 나를 불렀별", "오늘 소원은 뭐야별?"], hold: ["꼬옥 안으면 소원이 이뤄져별", "반짝반짝, 곁에 있을게별"], morning: ["새벽별 인사야별~", "오늘 소원도 반짝일 거야별"], lunch: ["별사탕 간식은 아껴둘게별", "소원 충전 중이야별"], night: ["잘 자, 소원은 내가 지킬게별", "별빛 아래서 만나별~"] } };
applySpeechStyles();
export const REPEAT_REACTIONS: Record<MalangSpeciesId, readonly string[]> = {
  potato: ["같은 조건 세 번… 대조군도 필요하쟈", "반복 실험 폼 미쳤쟈, 기록 중이쟈"],
  saltBread: ["또 똑같이? 패턴 읽었다 메롱!", "세 번이면 내가 먼저 속일 차례야!"],
  beachBall: ["세 번이나? 기록 경신 가자!!", "멈출 생각 없지? 나도 없어!"],
  peach: ["자꾸 그러면 마음이 어지러워…", "잠깐 숨 고르고 다시 놀자…?"],
  custard: ["같은 동작 세 번 확인했슈. 다음 순서슈!", "반복 횟수 초과슈, 잠깐 정리하겠슈"],
  soap: ["신나는 건 알지만 손도 쉬어야 해!", "이번엔 내가 네 기분 살펴줄게"],
  waterMochi: ["세 번이면 충분해. 다른 방법 써보자", "같은 입력 확인 완료. 다음"],
  cloud: ["반복 패턴 파악 완료. 변수 바꿔봐", "같은 수는 계산했어. 다음 수로"],
  cottonCandy: ["급하게 안 해도 여기 있을콩", "손 피곤할까 걱정된다콩, 쉴콩?"],
  greenApple: ["또 뒤집을만두? 더 노릇하게만두!", "세 번 구워도 바삭함 계속이만두!"],
  chocolateIceCream: ["벌써 세 번째 눈장난이곰! 신난다곰!", "포근한 냄새 난다곰! 같이 찾자곰!"],
  donut: ["계속 쓰다듬는 건 특별 허락이다냥~", "손목 쉬는 동안 옆에 있으라냥"],
  crystalBall: ["마음이 급한가 보다콩. 천천히 해도 된다콩", "세 번이나 찾았구나, 곁에 있을콩"],
  rocket: ["반복 추진 데이터 확보! 다음 단계 야르!", "세 번 충전 완료! 발사할 끄니까!"],
  fullMoon: ["몇 번 눌러도 토끼들은 신난다리~", "잠깐 쉬면 더 예쁜 달빛 보여준다리!"],
  clock: ["동일 행동 3회 완료! 다음 일정으로!", "반복 점검 끝! 다음 항목 시작!"],
  star: ["소원을 세 번 빌면 더 반짝여별!", "반짝임 과다 주의별~"],
};
export const MALANG_SPECIES: Record<MalangSpeciesId, MalangSpeciesDefinition> = { potato, saltBread, beachBall, peach, custard, soap, waterMochi, cloud, cottonCandy, greenApple, chocolateIceCream, donut, crystalBall, rocket, fullMoon, clock, star };
export const DEFAULT_SPECIES_ID: MalangSpeciesId = "potato";
