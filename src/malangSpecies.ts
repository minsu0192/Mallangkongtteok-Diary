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
  geometryColors: { inner: "#fff1a8", mid: "#e9ad4d", outer: "#a9682f" }, geometryShape: { xScale: 1.04, ySquash: 0.9, wobbleScale: 0.12, silhouette: "choux", surfacePattern: "chouxCracks" },
  interaction: { pressLimit: 0.7, pullLimit: 0.9, throwMultiplier: 0.38, collisionRestitution: 0.2, movementDrag: 0.95, returnForce: 4.5 },
  facePalette: { expression: "gentle", spotColor: "#a86a31", blushColor: "#ef9a7f", eyeColor: "#5b3b28", mouthColor: "#68432d", spots: [[0.23, 0.28, 0.012], [0.7, 0.22, 0.01], [0.78, 0.57, 0.011]] },
  speechLines: {
    press: ["정량만큼 쭈욱", "슈크림 나온다", "차근차근 짜는 중"], pull: ["너무 길면 흐트러져", "규칙대로 쭈욱", "제자리로 돌아갈게"],
    spin: ["정확히 한 바퀴", "빙글, 점검 완료", "순서대로 돌아요"], bounce: ["착지 확인", "흐트러짐 없음", "제자리 완료"],
    idle: ["오늘도 반듯하게", "빵 굽는 시간 확인", "준비는 완벽해"], hold: ["안정적으로 잡아줘", "여기서 기다릴게", "모양 유지 중"],
    morning: ["오븐 예열 완료", "좋은 아침, 제시간이야", "오늘 일정 시작"], lunch: ["점심 시간 확인", "정해진 만큼 먹자", "크림 충전 완료"], night: ["마감 점검 완료", "내일도 제시간에", "잘 자, 정리 끝"]
  }
};

const soap: MalangSpeciesDefinition = {
  id: "soap", displayName: "비누콩떡이", mbti: "ENFJ", profile: MALANG_3D_PROFILE_PRESETS.riceCake,
  geometryColors: { inner: "#efffff", mid: "#aee8df", outer: "#65bdb7" }, geometryShape: { xScale: 1.12, ySquash: 0.78, wobbleScale: 0.02, silhouette: "soap" },
  interaction: { pressLimit: 0.78, pullLimit: 1.12, throwMultiplier: 0.42, collisionRestitution: 0.28, movementDrag: 0.956, returnForce: 4.2 },
  facePalette: { expression: "dreamy", spotColor: "#71c9c1", blushColor: "#f2a5ac", eyeColor: "#3f716f", mouthColor: "#4d7b78", spots: [] },
  speechLines: {
    press: ["보글보글 괜찮아?", "몽글몽글 씻어줄게", "거품이 피어났어"], pull: ["내가 곁에 있을게", "마음까지 쭈욱", "천천히 놓아줘"],
    spin: ["거품 동그라미", "함께 빙글빙글", "보글보글 한 바퀴"], bounce: ["폭신하게 받았어", "괜찮아, 다시 가자", "몽글 착지"],
    idle: ["오늘 마음은 어때?", "따뜻하게 쉬어도 돼", "내가 응원할게"], hold: ["편하게 기대", "잘하고 있어", "따뜻하게 안아줄게"],
    morning: ["좋은 아침, 개운하게", "오늘도 함께할게", "몽글한 아침이야"], lunch: ["밥은 꼭 챙겨", "잠깐 쉬어가자", "오후도 응원해"], night: ["오늘도 수고했어", "따뜻하게 잘 자", "걱정은 씻어낼게"]
  }
};

const waterMochi: MalangSpeciesDefinition = {
  id: "waterMochi", displayName: "물방울떡이", mbti: "ISTP", profile: MALANG_3D_PROFILE_PRESETS.jelly,
  geometryColors: { inner: "#f4ffff", mid: "#aee9f2", outer: "#5bb8cf" }, geometryShape: { xScale: 1.1, ySquash: 0.72, wobbleScale: 0.01, silhouette: "raindropCake" },
  interaction: { pressLimit: 0.82, pullLimit: 1.25, throwMultiplier: 0.62, collisionRestitution: 0.62, movementDrag: 0.975, returnForce: 3.8 },
  facePalette: { expression: "curious", spotColor: "#8bdce7", blushColor: "#eda7af", eyeColor: "#285e70", mouthColor: "#356a79", spots: [] },
  speechLines: {
    press: ["출렁", "눌리면 흐르면 돼", "투명하게 쏙"], pull: ["잡히긴 하네", "한계까지 가볼까", "도구 없이도 쭈욱"],
    spin: ["회전은 간단해", "또르르", "균형 잡는 중"], bounce: ["탄성 확인", "물처럼 착지", "다시 올라가"],
    idle: ["필요하면 불러", "일단 관찰 중", "조용한 게 좋아"], hold: ["이 정도면 편해", "손이 따뜻하네", "잠깐 있어도 돼"],
    morning: ["아침 공기 맑네", "오늘도 가볍게", "준비됐어"], lunch: ["간단히 먹자", "잠깐 쉬면 돼", "시원한 물 한 잔"], night: ["조용한 밤이네", "충전하러 갈게", "잘 자"]
  }
};

const cloud: MalangSpeciesDefinition = {
  id: "cloud", displayName: "구름콩떡이", mbti: "INTJ", profile: MALANG_3D_PROFILE_PRESETS.character,
  geometryColors: { inner: "#ffffff", mid: "#dcecff", outer: "#a7bee2" }, geometryShape: { xScale: 1.12, ySquash: 0.82, wobbleScale: 0.03, silhouette: "cloud" },
  interaction: { pressLimit: 0.64, pullLimit: 1.04, throwMultiplier: 0.46, collisionRestitution: 0.34, movementDrag: 0.963, returnForce: 4.05 },
  facePalette: { expression: "curious", spotColor: "#b7cae7", blushColor: "#e7a3b5", eyeColor: "#40516d", mouthColor: "#4b5d78", spots: [] },
  speechLines: {
    press: ["압력 변화 확인", "생각이 납작해졌어", "계획에는 있었어"], pull: ["가능 범위 계산 중", "구름선이 늘어나", "예상보다 흥미롭네"],
    spin: ["궤도 계산 완료", "관점을 바꾸는 중", "한 바퀴면 충분해"], bounce: ["착지 오차 없음", "다음 경로 계산", "복귀하겠다"],
    idle: ["생각을 정리하는 중", "하늘은 좋은 작업실이야", "다음 수를 보고 있어"], hold: ["조용하면 괜찮아", "잠시 머물러도 돼", "안정적이군"],
    morning: ["계획대로 시작하자", "맑은 아침이군", "오늘 목표 확인"], lunch: ["효율적으로 쉬자", "점심도 계획 안에 있어", "에너지 보충"], night: ["오늘 분석은 끝", "생각을 접어둘게", "내일 이어서 하자"]
  }
};

export const MALANG_SPECIES: Record<MalangSpeciesId, MalangSpeciesDefinition> = { potato, saltBread, beachBall, peach, custard, soap, waterMochi, cloud };
export const DEFAULT_SPECIES_ID: MalangSpeciesId = "potato";
