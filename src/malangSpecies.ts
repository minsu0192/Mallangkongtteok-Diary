import type { MalangSoftBody3DProfile } from "./game/softbody3d/MalangSoftBody3DProfile";
import { MALANG_3D_PROFILE_PRESETS } from "./game/softbody3d/malangProfilePresets3D";
import type { MalangFacePalette } from "./game/softbody3d/faceTexture";
import type { MalangGeometryColors, MalangGeometryShape } from "./game/softbody3d/buildMalangGeometry";

export type MalangSpeciesId = "potato" | "saltBread" | "beachBall" | "peach" | "custard" | "soap" | "waterMochi" | "cloud" | "cottonCandy" | "greenApple" | "chocolateIceCream" | "donut" | "crystalBall" | "rocket" | "fullMoon" | "clock" | "poop";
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
  accessory?: "leaf" | "stick";
  waxShell?: { shellColor: string; innerColor: string; postBreakStyle: "fibrous" | "juicy" | "creamy" | "doughy" };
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
  facePalette: { expression: "gentle", tongueOnPull: true, spotColor: "#7fa64a", blushColor: "#ef9a7f", eyeColor: "#4b5a2e", mouthColor: "#536333", spots: [[0.3, 0.24, 0.012], [0.68, 0.27, 0.01], [0.22, 0.6, 0.011], [0.78, 0.58, 0.012], [0.5, 0.18, 0.009], [0.4, 0.68, 0.01], [0.6, 0.7, 0.009]] },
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
  geometryColors: { inner: "#fff1dc", mid: "#ffc0b1", outer: "#ee8f91" }, geometryShape: { xScale: 1.14, ySquash: 0.96, wobbleScale: 0, silhouette: "peach" },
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
  geometryColors: { inner: "#ffd990", mid: "#e7a24f", outer: "#b66d2f", filling: "#fff5c4" }, geometryShape: { xScale: 1.02, ySquash: 0.98, wobbleScale: 0.02, silhouette: "creamPuff", surfacePattern: "chouxCracks" },
  interaction: { pressLimit: 0.7, pullLimit: 0.9, throwMultiplier: 0.38, collisionRestitution: 0.2, movementDrag: 0.95, returnForce: 4.5 },
  facePalette: { expression: "gentle", spotColor: "#a86a31", blushColor: "#ef9a7f", eyeColor: "#5b3b28", mouthColor: "#68432d", spots: [[0.23, 0.28, 0.012], [0.7, 0.22, 0.01], [0.78, 0.57, 0.011]] },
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
  id: "waterMochi", displayName: "물방울떡이", mbti: "ISTP", profile: MALANG_3D_PROFILE_PRESETS.jelly,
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

const waxSpeech = (name: string, signature: string, special: Partial<Record<SpeechMood, readonly string[]>>): Record<SpeechMood, readonly string[]> => ({
  press: [...(special.press ?? []), "야르, 콰삭콩!", "금이 쫘악콩!", "꾸욱꾸욱 콩!", name + " 콰사삭!"],
  pull: [...(special.pull ?? []), "쭈우욱콩~", "늘어난다콩!", "끈적말랑 콩콩", name + " 길쭉콩!"],
  spin: [...(special.spin ?? []), "야르르 빙글콩!", "뱅그르르 콩~", name + " 빙글콩!"],
  bounce: [...(special.bounce ?? []), "통통콩!", "콩! 또 콩!", "착지했콩!", "데굴데굴 콩~"],
  idle: [signature, signature, ...(special.idle ?? []), "야르~ 왁뿌콩 왔콩!", "콰삭 해볼콩?", name + " 준비했콩!"],
  hold: [...(special.hold ?? []), "조금만 더 콩!", "금이 간다콩!", "꾸욱 기다려콩~", "곧 콰삭콩!"],
  morning: [...(special.morning ?? []), "좋은 아침콩!", "일어났콩~", name + " 모닝콩!"],
  lunch: [...(special.lunch ?? []), "냠냠콩!", "간식 먹을콩?", name + " 한입콩!"],
  night: [...(special.night ?? []), "잘 자콩~", "꿈에서 콰삭콩!", "내일 또 놀콩!"]
});

const cottonCandy: MalangSpeciesDefinition = {
  id: "cottonCandy", displayName: "솜사탕콩떡이", mbti: "ENTP", profile: MALANG_3D_PROFILE_PRESETS.riceCake,
  geometryColors: { inner: "#fffaff", mid: "#f6c9e8", outer: "#b9dcf5" }, geometryShape: { xScale: 0.96, ySquash: 0.94, wobbleScale: 0.02, silhouette: "cloud" },
  interaction: { pressLimit: 0.72, pullLimit: 1.48, throwMultiplier: 0.4, collisionRestitution: 0.24, movementDrag: 0.958, returnForce: 4 }, waxShell: { shellColor: "#f3c6e8", innerColor: "#fff3fb", postBreakStyle: "fibrous" },
  facePalette: { expression: "curious", spotColor: "#94cfe8", blushColor: "#ef91b8", eyeColor: "#563f62", mouthColor: "#62466d", spots: [] }, speechLines: waxSpeech("솜사탕", "근본은 솜사탕이지!", { press: ["솜솜 콰삭콩!", "사르르 금 갔콩!"], pull: ["구름꼬리 쭈욱콩~", "솜결이 늘어난다콩!"], spin: ["솜구름 빙글콩!"], bounce: ["둥실콩!"], idle: ["솜솜한 게 최고콩!", "달콤구름 잡아볼콩?"], hold: ["솜결 속까지 꾸욱콩!"], morning: ["솜구름 모닝콩!"], lunch: ["달콤 한입콩!"], night: ["구름 이불 덮을콩~"] })
};
const greenApple: MalangSpeciesDefinition = {
  id: "greenApple", displayName: "청사과콩떡이", mbti: "ESTP", profile: MALANG_3D_PROFILE_PRESETS.standard,
  geometryColors: { inner: "#f4ffd8", mid: "#aee153", outer: "#63a82d" }, geometryShape: { xScale: 1.04, ySquash: 0.96, wobbleScale: 0.04, silhouette: "apple" }, accessory: "leaf",
  interaction: { pressLimit: 0.7, pullLimit: 1.42, throwMultiplier: 0.54, collisionRestitution: 0.4, movementDrag: 0.968, returnForce: 4.25 }, waxShell: { shellColor: "#9bd944", innerColor: "#eaffba", postBreakStyle: "juicy" },
  facePalette: { expression: "excited", spotColor: "#80b93d", blushColor: "#f19487", eyeColor: "#354722", mouthColor: "#405329", spots: [[0.27, 0.27, 0.01], [0.74, 0.61, 0.012]] }, speechLines: waxSpeech("청사과", "사과가 좋아~", { press: ["아삭 말고 콰삭콩!", "새콤 껍질 쫘악콩!"], pull: ["과즙처럼 쭈욱콩!", "새콤길쭉 콩~"], spin: ["초록 데굴콩!"], bounce: ["사과콩 통통!"], idle: ["새콤한 게 좋다콩!", "초록초록 예쁘콩!"], hold: ["꼭지까지 꾸욱콩!"], morning: ["상큼 모닝콩!"], lunch: ["사과 간식 좋다콩!"], night: ["사과 꿈 꿀콩~"] })
};
const chocolateIceCream: MalangSpeciesDefinition = {
  id: "chocolateIceCream", displayName: "초코아이스크림콩떡이", mbti: "ESFP", profile: MALANG_3D_PROFILE_PRESETS.riceCake,
  geometryColors: { inner: "#f5d4b2", mid: "#8b5238", outer: "#4b291f" }, geometryShape: { xScale: 0.78, ySquash: 1.08, wobbleScale: 0.015, silhouette: "soap" }, accessory: "stick",
  interaction: { pressLimit: 0.75, pullLimit: 1.55, throwMultiplier: 0.38, collisionRestitution: 0.2, movementDrag: 0.955, returnForce: 3.8 }, waxShell: { shellColor: "#613421", innerColor: "#c98256", postBreakStyle: "creamy" },
  facePalette: { expression: "excited", spotColor: "#3b211c", blushColor: "#ef8f92", eyeColor: "#fff3df", mouthColor: "#fff0d8", spots: [[0.25, 0.25, 0.012], [0.72, 0.3, 0.014]] }, speechLines: waxSpeech("초코아이스크림", "쪼꼬쪼꼬~", { press: ["쪼꼬 콰삭콩!", "초코껍질 깨졌콩!"], pull: ["녹아서 쭈욱콩~", "달달말랑 늘어난다콩!"], spin: ["쪼꼬빙글 콩콩!"], bounce: ["아이스 통콩!"], idle: ["쪼꼬쪼꼬 콩콩!", "달달한 내가 왔콩!"], hold: ["녹기 전에 꾸욱콩!"], morning: ["쪼꼬 모닝콩!"], lunch: ["디저트는 나다콩!"], night: ["달달한 꿈 꿔콩~"] })
};
const donut: MalangSpeciesDefinition = {
  id: "donut", displayName: "도넛콩떡이", mbti: "ESFJ", profile: MALANG_3D_PROFILE_PRESETS.saltBread,
  geometryColors: { inner: "#fff0d0", mid: "#df9a5e", outer: "#a75f35" }, geometryShape: { xScale: 1.08, ySquash: 0.86, wobbleScale: 0.02, silhouette: "donut" },
  interaction: { pressLimit: 0.68, pullLimit: 1.4, throwMultiplier: 0.42, collisionRestitution: 0.28, movementDrag: 0.96, returnForce: 4.1 }, waxShell: { shellColor: "#f3a8c5", innerColor: "#f7c98e", postBreakStyle: "doughy" },
  facePalette: { expression: "gentle", spotColor: "#ffffff", blushColor: "#ef879f", eyeColor: "#5b382c", mouthColor: "#684033", spots: [[0.22, 0.25, 0.014], [0.68, 0.23, 0.012], [0.77, 0.58, 0.013]] }, speechLines: waxSpeech("도넛", "내가 우리 중 에이스라구!", { press: ["아이싱 콰삭콩!", "에이스도 눌린다콩!"], pull: ["도넛반죽 쭈욱콩!", "에이스 길쭉콩~"], spin: ["동그랗게 빙글콩!"], bounce: ["에이스 착지콩!"], idle: ["에이스 등장했다콩!", "내가 제일 달콤콩!"], hold: ["에이스 파워로 꾸욱콩!"], morning: ["에이스 출근콩!"], lunch: ["도넛 타임이다콩!"], night: ["에이스도 잘 자콩~"] })
};

const crystalBall: MalangSpeciesDefinition = { id: "crystalBall", displayName: "우유식빵콩떡이", mbti: "INFJ", profile: MALANG_3D_PROFILE_PRESETS.riceCake, geometryColors: { inner: "#f5d99e", mid: "#c98a4d", outer: "#8d552f" }, geometryShape: { xScale: 0.88, ySquash: 0.92, wobbleScale: 0.012, silhouette: "toast" }, interaction: { pressLimit: 0.72, pullLimit: 1.18, throwMultiplier: 0.42, collisionRestitution: 0.24, movementDrag: 0.958, returnForce: 3.7 }, facePalette: { expression: "gentle", spotColor: "#e9c47f", blushColor: "#eca49a", eyeColor: "#5b3b2a", mouthColor: "#684534", spots: [] }, speechLines: { press: ["포슥, 폭신하게 들어갔콩"], pull: ["빵결이 쫘아악 늘어난다콩"], spin: ["토스트 빙글콩~"], bounce: ["폭신 착지콩!"], idle: ["조용한 아침 같이 먹을콩?", "따뜻하게 곁에 있을콩"], hold: ["속까지 따뜻해지는 중콩"], morning: ["갓 구운 아침콩!"], lunch: ["버터 한 조각 올릴콩?"], night: ["포근한 식빵 이불 덮을콩"] } };
const applySpeechStyles = () => {
rocket.speechLines = { press: ["꾹 눌러도 추진력은 안 꺼진다, 야르!"], pull: ["쭈우욱 충전! 화성 갈 끄니까!"], spin: ["궤도 계산 끝, 야르르~"], bounce: ["착지 성공! 다음은 화성 갈 끄니까!"], idle: ["화성 갈 끄니까, 꽉 잡아!", "야르! 목표는 크게 잡는 거야"], hold: ["카운트다운 중이야, 화성 갈 끄니까!"], morning: ["굿모닝 야르! 오늘도 화성 갈 끄니까!"], lunch: ["연료 냠냠! 화성 갈 끄니까!"], night: ["별길 저장 완료, 내일 화성 갈 끄니까!"] };
fullMoon.speechLines = { press: ["달빛이 포옥 들어왔다리~"], pull: ["둥실둥실 늘어났다리!"], spin: ["달무리 빙글 돈다리~", "야르르, 별도 돈다리!"], bounce: ["토끼들이 깡충했다리!"], idle: ["오늘도 예쁘게 떴다리~", "야르, 마음 가는 대로 둥실한다리"], hold: ["달빛 아래 같이 있는다리"], morning: ["낮에도 은은하게 빛난다리"], lunch: ["잠깐 둥실 쉬었다리~"], night: ["보름달이 제일 반짝인다리!"] };
fullMoon.speechLines.idle = [...fullMoon.speechLines.idle, "내가 제일 예쁘다리!", "내가 제일 잘나간다리!"];
clock.speechLines = { press: ["일정 콕! 야르, 확인 완료!"], pull: ["시간을 착착 맞춰보자, 야르!"], spin: ["분침이 야르르 돌아간다!"], bounce: ["제시간에 착지 완료!"], idle: ["야르, 오늘 할 일도 반듯하게!", "째깍째깍 준비 완료!"], hold: ["정시 모드 충전 중, 야르~"], morning: ["좋은 아침! 일정 시작!"], lunch: ["점심 시간도 정확하게 냠!"], night: ["오늘 일정 완료, 참 잘했어!"] };
};
const rocket: MalangSpeciesDefinition = { id: "rocket", displayName: "로켓콩떡이", mbti: "ENTJ", profile: MALANG_3D_PROFILE_PRESETS.character, geometryColors: { inner: "#f8fbff", mid: "#9dbce0", outer: "#4d6f9e" }, geometryShape: { xScale: 0.72, ySquash: 1.16, wobbleScale: 0.01, silhouette: "soap" }, interaction: { pressLimit: 0.38, pullLimit: 0.82, throwMultiplier: 1.32, collisionRestitution: 0.72, movementDrag: 0.988, returnForce: 2.8 }, facePalette: { expression: "excited", spotColor: "#f1b04f", blushColor: "#ed8d83", eyeColor: "#263e60", mouthColor: "#314d70", spots: [] }, speechLines: { press: ["목표 압축 완료!"], pull: ["추진력 충전 중!"], spin: ["진로 계산 완료!"], bounce: ["다음 목표로 전진!"], idle: ["목표를 정하면 바로 출발!"], hold: ["카운트다운 준비!"], morning: ["오늘 목표, 발사 준비!"], lunch: ["에너지 보급 완료!"], night: ["내일의 궤도 설정 완료!"] } };
const fullMoon: MalangSpeciesDefinition = { id: "fullMoon", displayName: "달토끼콩떡이", mbti: "ISFP", profile: MALANG_3D_PROFILE_PRESETS.riceCake, geometryColors: { inner: "#fffdf0", mid: "#ffe89a", outer: "#d9ad55" }, geometryShape: { xScale: 1, ySquash: 1, wobbleScale: 0.025 }, interaction: { pressLimit: 0.64, pullLimit: 1.08, throwMultiplier: 0.62, collisionRestitution: 0.48, movementDrag: 0.982, returnForce: 2.2 }, facePalette: { expression: "dreamy", spotColor: "#d7b667", blushColor: "#e8a49c", eyeColor: "#604f39", mouthColor: "#6d5940", spots: [[0.2,0.22,0.028],[0.76,0.3,0.038],[0.25,0.68,0.022],[0.7,0.7,0.017]] }, speechLines: { press: ["달빛이 포옥~"], pull: ["둥실 길어졌어"], spin: ["달무리 빙글~"], bounce: ["토끼들이 깡충!"], idle: ["마음 가는 대로 둥실~"], hold: ["달빛 아래 같이 있자"], morning: ["낮에도 은은하게 빛날게"], lunch: ["잠깐 둥실 쉬어가자"], night: ["오늘 밤은 보름달이야"] } };
const clock: MalangSpeciesDefinition = { id: "clock", displayName: "시계콩떡이", mbti: "ESTJ", profile: MALANG_3D_PROFILE_PRESETS.standard, geometryColors: { inner: "#fffdf5", mid: "#e9d9b9", outer: "#987a54" }, geometryShape: { xScale: 1, ySquash: 1, wobbleScale: 0 }, interaction: { pressLimit: 0.28, pullLimit: 0.52, throwMultiplier: 0.52, collisionRestitution: 0.38, movementDrag: 0.97, returnForce: 4.4 }, facePalette: { expression: "curious", spotColor: "#b29161", blushColor: "#e6a08e", eyeColor: "#493d31", mouthColor: "#594a3b", spots: [] }, speechLines: { press: ["일정 확인!"], pull: ["시간을 맞춰봐요"], spin: ["분침이 착착!"], bounce: ["다시 제시간!"], idle: ["할 일을 반듯하게 정리해요"], hold: ["정시 모드 충전 중"], morning: ["오늘 일정 시작!"], lunch: ["점심 시간도 정확하게"], night: ["오늘 일정 완료!"] } };
const poop: MalangSpeciesDefinition = { id: "poop", displayName: "응가콩떡이", mbti: "ESFP", profile: MALANG_3D_PROFILE_PRESETS.riceCake, geometryColors: { inner: "#a9754a", mid: "#7c5330", outer: "#4a2f1a" }, geometryShape: { xScale: 0.88, ySquash: 1.2, wobbleScale: 0.4, silhouette: "raindropCake" }, interaction: { pressLimit: 0.76, pullLimit: 1.36, throwMultiplier: 0.44, collisionRestitution: 0.32, movementDrag: 0.962, returnForce: 4 }, facePalette: { expression: "excited", spotColor: "#5c3c22", blushColor: "#e89a86", eyeColor: "#2c1c12", mouthColor: "#3a2416", spots: [] }, speechLines: { press: ["뿌직! 눌렸다!"], pull: ["쭈우욱 늘어난 응가!"], spin: ["빙글빙글 어지러워!"], bounce: ["통! 튕겨 나왔다!"], idle: ["파리들아 그만 좀 앉아!", "나도 봐줘, 구리지만 귀엽잖아!", "모락모락~ 냄새 좀 나도 이해해줘"], hold: ["꼬옥 잡아줘, 안 구려!"], morning: ["상쾌한 아침 응가!"], lunch: ["점심 먹고 나온 거 아니야!"], night: ["오늘도 잘 쌌다... 아니 잘 잤다!"] } };
applySpeechStyles();
export const MALANG_SPECIES: Record<MalangSpeciesId, MalangSpeciesDefinition> = { potato, saltBread, beachBall, peach, custard, soap, waterMochi, cloud, cottonCandy, greenApple, chocolateIceCream, donut, crystalBall, rocket, fullMoon, clock, poop };
export const DEFAULT_SPECIES_ID: MalangSpeciesId = "beachBall";
