import type { MalangSoftBody3DProfile } from "./game/softbody3d/MalangSoftBody3DProfile";
import { MALANG_3D_PROFILE_PRESETS } from "./game/softbody3d/malangProfilePresets3D";
import type { MalangFacePalette } from "./game/softbody3d/faceTexture";
import type { MalangGeometryColors, MalangGeometryShape } from "./game/softbody3d/buildMalangGeometry";

export type MalangSpeciesId = "potato" | "saltBread" | "beachBall" | "peach" | "custard" | "soap" | "waterMochi" | "cloud" | "cottonCandy" | "greenApple" | "chocolateIceCream" | "donut" | "crystalBall" | "rocket" | "fullMoon" | "clock";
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
  id: "saltBread", displayName: "메론빵콩떡이", mbti: "ENTP", profile: MALANG_3D_PROFILE_PRESETS.saltBread,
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
  id: "crystalBall", displayName: "계란후라이콩떡이", mbti: "INFJ", profile: MALANG_3D_PROFILE_PRESETS.riceCake,
  geometryColors: { inner: "#ffffff", mid: "#ffffff", outer: "#fffdf9" }, geometryShape: { xScale: 1.18, ySquash: 0.88, wobbleScale: 0, silhouette: "friedEgg" },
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
  id: "cottonCandy", displayName: "꿀호떡콩떡이", mbti: "ISFJ", profile: MALANG_3D_PROFILE_PRESETS.riceCake,
  geometryColors: { inner: "#ffd987", mid: "#e3a04b", outer: "#ad652f" }, geometryShape: { xScale: 1.02, ySquash: 1.02, wobbleScale: 0, silhouette: "hotteok" },
  interaction: { pressLimit: 0.62, pullLimit: 1.12, throwMultiplier: 0.42, collisionRestitution: 0.28, movementDrag: 0.96, returnForce: 4.2 },
  facePalette: { expression: "gentle", surfacePattern: "hotteok", spotColor: "#8d4c22", blushColor: "#ec866f", eyeColor: "#4a291c", mouthColor: "#5a3020", spots: [] },
  speechLines: malangSpeech("꿀호떡", "속에 달콤한 꿀이 가득 찼다콩!", {
    press: ["꿀이 포옥 퍼진다콩!"], pull: ["쫀득하게 늘어난다콩!"], spin: ["노릇노릇 빙글콩!"],
    bounce: ["따끈하게 착지콩!"], idle: ["갓 구워져서 따끈하다콩!", "한입 베어 물면 달콤하다콩!"],
    hold: ["손이 따뜻해진다콩!"], morning: ["따끈한 아침 간식콩!"], lunch: ["꿀 한 방울 나눠줄콩?"], night: ["달콤한 꿈 꿀콩~"]
  })
};

const greenApple: MalangSpeciesDefinition = {
  // Reuse the former dog storage ID for the remaining ESTP slot.
  id: "greenApple", displayName: "붕어빵콩떡이", mbti: "ESTP", profile: MALANG_3D_PROFILE_PRESETS.standard,
  geometryColors: { inner: "#ffe4a3", mid: "#dfa04a", outer: "#985225" }, geometryShape: { xScale: 1.12, ySquash: 0.8, wobbleScale: 0, silhouette: "fishBread" },
  interaction: { pressLimit: 0.64, pullLimit: 1.16, throwMultiplier: 0.54, collisionRestitution: 0.42, movementDrag: 0.968, returnForce: 4.2 },
  facePalette: { expression: "excited", surfacePattern: "fishBread", spotColor: "#8a4821", blushColor: "#eb8b72", eyeColor: "#4f2b1c", mouthColor: "#603522", spots: [] },
  speechLines: malangSpeech("붕어빵", "따끈할 때 바로 출발한다빵!", {
    press: ["팥이 포옥 퍼진다빵!"], pull: ["꼬리까지 쭈욱이다빵!"], spin: ["노릇노릇 빙글이다빵!"],
    bounce: ["봉투 밖으로 통통이다빵!"], idle: ["가만있으면 식는다빵!", "재밌는 곳부터 달려간다빵!"],
    hold: ["따끈하게 준비 끝이다빵!"], morning: ["첫 붕어빵 출발이다빵!"], lunch: ["팥 한입 충전이다빵!"], night: ["내일도 뜨겁게 달린다빵~"]
  })
};

const chocolateIceCream: MalangSpeciesDefinition = {
  id: "chocolateIceCream", displayName: "강아지콩떡이", mbti: "ESFP", profile: MALANG_3D_PROFILE_PRESETS.riceCake,
  geometryColors: { inner: "#f2c98e", mid: "#d99a59", outer: "#a76536" }, geometryShape: { xScale: 1.03, ySquash: 0.98, wobbleScale: 0, silhouette: "dog" },
  interaction: { pressLimit: 0.75, pullLimit: 1.55, throwMultiplier: 0.38, collisionRestitution: 0.2, movementDrag: 0.955, returnForce: 3.8 },
  facePalette: { expression: "excited", surfacePattern: "dog", spotColor: "#8c512f", blushColor: "#ec8e84", eyeColor: "#50362b", mouthColor: "#654033", spots: [[0.7, 0.2, 0.13, "#b76f3d"]] }, speechLines: malangSpeech("강아지", "오늘도 신나게 놀자멍!", { press: ["볼이 포옥 눌렸멍!"], pull: ["귀까지 쭈욱 늘어났멍!"], spin: ["꼬리 대신 빙글멍!"], bounce: ["통통 착지멍!"], idle: ["같이 뛰어놀자멍!", "부르면 바로 달려갈멍!"], hold: ["쓰다듬어줘서 좋다멍!"], morning: ["산책 가기 좋은 아침멍!"], lunch: ["간식 냄새 난다멍!"], night: ["네 옆에서 잘 거멍~"] })
};
const donut: MalangSpeciesDefinition = {
  id: "donut", displayName: "얼룩고양이콩떡이", mbti: "ESFJ", profile: MALANG_3D_PROFILE_PRESETS.saltBread,
  geometryColors: { inner: "#fffdf8", mid: "#f7f3ea", outer: "#e7dfd2" }, geometryShape: { xScale: 1.08, ySquash: 0.98, wobbleScale: 0, silhouette: "cat" },
  interaction: { pressLimit: 0.68, pullLimit: 1.4, throwMultiplier: 0.42, collisionRestitution: 0.28, movementDrag: 0.96, returnForce: 4.1 },
  facePalette: { expression: "gentle", surfacePattern: "cat", spotColor: "#242126", spotOpacity: 0.98, blushColor: "#ef879f", eyeColor: "#242126", mouthColor: "#4e4045", spots: [[0.14,0.13,0.24,"#242126"],[0.78,0.18,0.22,"#d16f36"],[0.9,0.62,0.22,"#242126"],[0.18,0.78,0.2,"#d16f36"],[0.55,0.04,0.14,"#d16f36"],[0.48,0.72,0.1,"#242126"]] }, speechLines: malangSpeech("얼룩고양이", "다 챙겼는지 확인할게냥!", { press: ["포근하게 눌렸냥!"], pull: ["도와주러 쭈욱냥!"], spin: ["빙글빙글 돌아간다냥!"], bounce: ["사뿐 착지냥!"], idle: ["오늘 기분은 어때냥?", "내가 옆에 있어줄게냥!"], hold: ["꼬옥 챙겨줄게냥!"], morning: ["모두 좋은 아침냥!"], lunch: ["간식 나눠먹자냥!"], night: ["이불 덮어줄게냥~"] })
};

const applySpeechStyles = () => {
  const enrichSpeech = (species: MalangSpeciesDefinition, lines: Partial<Record<SpeechMood, readonly string[]>>) => {
    for (const mood of Object.keys(lines) as SpeechMood[]) species.speechLines[mood] = [...(lines[mood] ?? []), ...species.speechLines[mood]];
  };
  enrichSpeech(potato, { press: ["잠깐… 눌린 면적부터 계산해볼게."], pull: ["이 길이면 생각도 더 멀리 닿을까?"], spin: ["회전하면 가설이 정리될지도 몰라."], bounce: ["착지 오차 0.3콩. 흥미롭네."], idle: ["아무것도 안 하는 중이 아니라 생각하는 중이야.", "혹시 감자도 꿈을 꾸는지 궁금하지 않아?"], hold: ["조용해서 생각하기 좋다."], morning: ["아침엔 뇌가 아직 반쯤 감자야."], lunch: ["먹으면서 생각하면 효율이 두 배일까?"], night: ["오늘의 의문은 꿈에 맡겨둘게."] });
  enrichSpeech(beachBall, { press: ["꺄! 파도보다 더 짜릿해!"], pull: ["저기까지 단숨에 날아가자!"], spin: ["우리 지금 완전 축제 같아!"], bounce: ["한 번 더! 이번엔 더 높이!"], idle: ["재밌는 생각 났어! 일단 같이 가자!", "친구가 많으면 신남도 커져!"], hold: ["다음 놀이도 같이 하는 거지?"], morning: ["햇빛이다! 오늘은 무조건 좋은 날!"], lunch: ["간식 챙기고 바로 모험 가자!"], night: ["별빛 아래서도 파티는 계속이야!"] });
  enrichSpeech(peach, { press: ["마음까지 몽글해진 것 같아…"], pull: ["멀어져도 마음은 여기 남아 있어…"], spin: ["꽃잎이 된 기분이야…"], bounce: ["구름이 살짝 받아준 것 같아."], idle: ["오늘 네 마음은 무슨 색이야?", "작은 행복은 오래 바라볼수록 예뻐."], hold: ["말하지 않아도 이대로면 좋아…"], morning: ["햇살이 조용히 인사하네."], lunch: ["조금 쉬어도 괜찮아. 같이 있을게."], night: ["오늘 마음은 달빛 옆에 내려놓자."] });
  enrichSpeech(custard, { press: ["정량보다 세게 누르면 크림이 샌다슈!"], pull: ["순서대로, 천천히 당겨주슈."], spin: ["한 바퀴씩 정확하게 돈다슈."], bounce: ["착지 확인, 크림 확인, 이상 없슈!"], idle: ["약속한 만큼 크림을 꼭 채웠슈.", "차근차근 하면 흐트러질 일 없슈."], hold: ["정해진 시간까진 가만히 있겠슈."], morning: ["이불 정리부터 하고 시작하슈."], lunch: ["식사 시간은 거르면 안 된다슈."], night: ["오늘 할 일은 전부 확인했슈."] });
  enrichSpeech(soap, { press: ["걱정까지 보글보글 씻어줄게!"], pull: ["도움이 필요한 곳까지 닿아볼게!"], spin: ["좋은 기분을 모두에게 나눠주자!"], bounce: ["괜찮아? 같이 다시 일어나자!"], idle: ["네가 웃으면 나도 뽀득하게 기뻐!", "오늘 힘든 친구는 내가 먼저 챙길게."], hold: ["마음이 편해질 때까지 곁에 있을게."], morning: ["오늘도 서로 반짝이게 도와주자!"], lunch: ["너부터 잘 챙겨야 모두를 도울 수 있어."], night: ["오늘 애쓴 마음까지 깨끗이 쉬자."] });
  enrichSpeech(waterMochi, { press: ["압력 확인. 이 정도면 문제없어."], pull: ["도구는 없어도 손으로 해결 가능."], spin: ["균형점 찾았어. 그대로 가."], bounce: ["착지 완료. 다음은?"], idle: ["설명은 짧게, 해결은 확실하게.", "고장 난 거 있어? 잠깐 줘봐."], hold: ["움직이지 마. 금방 맞출게."], morning: ["준비 끝. 필요한 것부터 하자."], lunch: ["잠깐 충전하고 다시 움직이자."], night: ["정리 끝. 이제 쉬어."] });
  enrichSpeech(cloud, { press: ["압축 변수까지 예상 범위야."], pull: ["시야를 넓히면 다음 수가 보여."], spin: ["관점을 돌리면 답은 하나로 모여."], bounce: ["착지 지점도 계획에 있었어."], idle: ["지금은 열 번째 다음 수를 보는 중이야.", "우연처럼 보여도 구름길은 계산되어 있어."], hold: ["잠깐 멈추면 전체 흐름이 보여."], morning: ["오늘의 동선은 이미 그려뒀어."], lunch: ["효율적인 휴식도 계획의 일부야."], night: ["내일의 가능성까지 정리했어."] });
  enrichSpeech(crystalBall, { press: ["말하지 않아도 지친 마음이 느껴진다콩."], pull: ["멀리 있는 마음까지 따뜻하게 닿을콩."], spin: ["네 생각을 천천히 정리해볼콩?"], bounce: ["넘어져도 네 속도대로 일어나면 된다콩."], idle: ["괜찮다는 말보다 곁에 있어줄콩.", "네가 숨긴 마음도 소중히 데워둘콩."], hold: ["오늘은 아무 말 없이 기대도 된다콩."], morning: ["서두르지 않아도 좋은 아침이다콩."], lunch: ["마음까지 든든하게 챙겨 먹을콩."], night: ["오늘 못한 말은 꿈이 들어줄콩."] });
  enrichSpeech(greenApple, { press: ["뜨거울수록 바로 움직이는 거다빵!"], pull: ["목적지는 가면서 정하면 된다빵!"], spin: ["코너는 과감하게 도는 거다빵!"], bounce: ["넘어졌으면 바로 튀어 오르면 된다빵!"], idle: ["고민하다 식는다빵, 일단 출발!", "재밌어 보이면 내가 먼저 해본다빵!"], hold: ["출발 신호만 기다리고 있다빵!"], morning: ["첫 손님보다 먼저 달려간다빵!"], lunch: ["팥 충전 끝, 다음 장소로 간다빵!"], night: ["오늘 길도 화끈하게 잘 달렸다빵!"] });
  enrichSpeech(chocolateIceCream, { press: ["와아! 쓰다듬는 손길 완전 좋다멍!"], pull: ["저기까지 같이 뛰어가자멍!"], spin: ["신나서 빙글빙글 돈다멍!"], bounce: ["공놀이 한 번 더 하자멍!"], idle: ["조용하면 내가 먼저 놀자고 할멍!", "오늘도 같이 있으면 최고다멍!"], hold: ["더 가까이 꼭 안아줘멍!"], morning: ["눈 뜨자마자 산책 가자멍!"], lunch: ["맛있는 건 같이 먹자멍!"], night: ["내일도 신나게 놀자멍!"] });
  enrichSpeech(donut, { press: ["아프진 않지? 내가 먼저 확인할게냥."], pull: ["필요한 친구에게 바로 달려갈게냥."], spin: ["모두 잘 따라오고 있지냥?"], bounce: ["사뿐! 놀란 친구는 없지냥?"], idle: ["오늘 네 표정, 내가 제일 먼저 알아봤다냥.", "혼자 있는 친구가 없게 옆자리를 비워둘게냥."], hold: ["따뜻해질 때까지 꼬옥 있어줄게냥."], morning: ["다들 잘 잤는지 한 명씩 확인할게냥."], lunch: ["네 몫도 챙겨뒀다냥. 같이 먹자냥!"], night: ["이불 모서리까지 꼭 덮어줄게냥."] });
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
fullMoon.speechLines = { press: ["달빛이 포옥 들어왔다리~"], pull: ["둥실둥실 늘어났다리!"], spin: ["달무리 빙글 돈다리~", "야르르, 별도 돈다리!"], bounce: ["토끼들이 깡충했다리!"], idle: ["오늘도 예쁘게 떴다리~", "야르, 마음 가는 대로 둥실한다리"], hold: ["달빛 아래 같이 있는다리"], morning: ["낮에도 은은하게 빛난다리"], lunch: ["잠깐 둥실 쉬었다리~"], night: ["보름달이 제일 반짝인다리!"] };
fullMoon.speechLines.idle = [...fullMoon.speechLines.idle, "내가 제일 예쁘다리!", "내가 제일 잘나간다리!"];
clock.speechLines = { press: ["일정 콕! 야르, 확인 완료!"], pull: ["시간을 착착 맞춰보자, 야르!"], spin: ["분침이 야르르 돌아간다!"], bounce: ["제시간에 착지 완료!"], idle: ["야르, 오늘 할 일도 반듯하게!", "째깍째깍 준비 완료!"], hold: ["정시 모드 충전 중, 야르~"], morning: ["좋은 아침! 일정 시작!"], lunch: ["점심 시간도 정확하게 냠!"], night: ["오늘 일정 완료, 참 잘했어!"] };
};
const rocket: MalangSpeciesDefinition = { id: "rocket", displayName: "로켓콩떡이", mbti: "ENTJ", profile: MALANG_3D_PROFILE_PRESETS.character, geometryColors: { inner: "#f8fbff", mid: "#9dbce0", outer: "#4d6f9e" }, geometryShape: { xScale: 0.72, ySquash: 1.16, wobbleScale: 0.01, silhouette: "soap" }, interaction: { pressLimit: 0.38, pullLimit: 0.82, throwMultiplier: 1.32, collisionRestitution: 0.72, movementDrag: 0.988, returnForce: 2.8 }, facePalette: { expression: "excited", spotColor: "#f1b04f", blushColor: "#ed8d83", eyeColor: "#263e60", mouthColor: "#314d70", spots: [] }, speechLines: { press: ["목표 압축 완료!"], pull: ["추진력 충전 중!"], spin: ["진로 계산 완료!"], bounce: ["다음 목표로 전진!"], idle: ["목표를 정하면 바로 출발!"], hold: ["카운트다운 준비!"], morning: ["오늘 목표, 발사 준비!"], lunch: ["에너지 보급 완료!"], night: ["내일의 궤도 설정 완료!"] } };
const fullMoon: MalangSpeciesDefinition = { id: "fullMoon", displayName: "달토끼콩떡이", mbti: "ISFP", profile: MALANG_3D_PROFILE_PRESETS.riceCake, geometryColors: { inner: "#fffdf0", mid: "#ffe89a", outer: "#d9ad55" }, geometryShape: { xScale: 1, ySquash: 1, wobbleScale: 0.025 }, interaction: { pressLimit: 0.64, pullLimit: 1.08, throwMultiplier: 0.62, collisionRestitution: 0.48, movementDrag: 0.982, returnForce: 2.2 }, facePalette: { expression: "dreamy", spotColor: "#d7b667", blushColor: "#e8a49c", eyeColor: "#604f39", mouthColor: "#6d5940", spots: [[0.2,0.22,0.028],[0.76,0.3,0.038],[0.25,0.68,0.022],[0.7,0.7,0.017]] }, speechLines: { press: ["달빛이 포옥~"], pull: ["둥실 길어졌어"], spin: ["달무리 빙글~"], bounce: ["토끼들이 깡충!"], idle: ["마음 가는 대로 둥실~"], hold: ["달빛 아래 같이 있자"], morning: ["낮에도 은은하게 빛날게"], lunch: ["잠깐 둥실 쉬어가자"], night: ["오늘 밤은 보름달이야"] } };
const clock: MalangSpeciesDefinition = { id: "clock", displayName: "시계콩떡이", mbti: "ESTJ", profile: MALANG_3D_PROFILE_PRESETS.standard, geometryColors: { inner: "#fffdf5", mid: "#e9d9b9", outer: "#987a54" }, geometryShape: { xScale: 1, ySquash: 1, wobbleScale: 0 }, interaction: { pressLimit: 0.28, pullLimit: 0.52, throwMultiplier: 0.52, collisionRestitution: 0.38, movementDrag: 0.97, returnForce: 4.4 }, facePalette: { expression: "curious", surfacePattern: "clock", spotColor: "#b29161", blushColor: "#e6a08e", eyeColor: "#493d31", mouthColor: "#594a3b", spots: [] }, speechLines: { press: ["일정 확인!"], pull: ["시간을 맞춰봐요"], spin: ["분침이 착착!"], bounce: ["다시 제시간!"], idle: ["할 일을 반듯하게 정리해요"], hold: ["정시 모드 충전 중"], morning: ["오늘 일정 시작!"], lunch: ["점심 시간도 정확하게"], night: ["오늘 일정 완료!"] } };
applySpeechStyles();
export const REPEAT_REACTIONS: Record<MalangSpeciesId, readonly string[]> = {
  potato: ["같은 조건을 세 번… 대조군도 필요해.", "반복 실험이야? 기록은 하고 있지?"],
  saltBread: ["또 똑같이? 이번엔 내가 먼저 속일 차례야!", "패턴 읽었다, 메롱! 다음 수를 보여줘!"],
  beachBall: ["세 번이나? 좋아, 기록 경신 가자!", "멈출 생각 없지? 나도 없어!"],
  peach: ["자꾸 그러면 마음이 조금 어지러워…", "잠깐 숨 고르고 다시 놀면 안 될까…?"],
  custard: ["같은 동작 세 번 확인했슈. 이제 다음 순서슈!", "반복 횟수 초과슈. 잠깐 정리하겠슈."],
  soap: ["신나는 건 알지만 네 손도 잠깐 쉬어야 해!", "이번엔 내가 네 기분을 살펴줄 차례야."],
  waterMochi: ["세 번이면 충분해. 다른 방법 써보자.", "같은 입력 확인 완료. 다음."],
  cloud: ["반복 패턴 파악 완료. 이제 변수를 바꿔봐.", "같은 수는 이미 계산했어. 다음 수로 가자."],
  cottonCandy: ["급하게 하지 않아도 여기 그대로 있을콩.", "손이 피곤할까 걱정된다콩. 잠깐 쉴콩?"],
  greenApple: ["또 간다빵? 좋아, 이번엔 더 빠르게!", "세 번으론 부족하다빵! 끝까지 가자빵!"],
  chocolateIceCream: ["공놀이 벌써 세 번째다멍! 최고다멍!", "이 냄새 알겠다멍! 같이 찾아보자멍!"],
  donut: ["신난 건 알겠지만 손목은 괜찮냥?", "잠깐 쉬어도 내가 어디 안 간다냥."],
  crystalBall: ["마음이 급한가 보다콩. 천천히 해도 된다콩.", "세 번이나 찾았구나. 계속 곁에 있을콩."],
  rocket: ["반복 추진 데이터 확보! 다음 단계로 간다, 야르!", "세 번 충전 완료! 이제 발사할 끄니까!"],
  fullMoon: ["세 바퀴째도 내가 제일 반짝인다리!", "또 해도 예쁘게 해낸다리~"],
  clock: ["동일 행동 3회 완료! 다음 일정으로!", "반복 점검 끝, 야르! 다음 항목 시작!"]
};
export const MALANG_SPECIES: Record<MalangSpeciesId, MalangSpeciesDefinition> = { potato, saltBread, beachBall, peach, custard, soap, waterMochi, cloud, cottonCandy, greenApple, chocolateIceCream, donut, crystalBall, rocket, fullMoon, clock };
export const DEFAULT_SPECIES_ID: MalangSpeciesId = "beachBall";
