import type { MalangSoftBody3DProfile } from "./game/softbody3d/MalangSoftBody3DProfile";
import { MALANG_3D_PROFILE_PRESETS } from "./game/softbody3d/malangProfilePresets3D";
import type { MalangFacePalette } from "./game/softbody3d/faceTexture";
import type { MalangGeometryColors, MalangGeometryShape } from "./game/softbody3d/buildMalangGeometry";

export type MalangSpeciesId = "potato" | "saltBread" | "beachBall" | "peach";

export type SpeechMood = "press" | "pull" | "spin" | "bounce" | "idle" | "hold" | "morning" | "lunch" | "night";

export interface MalangSpeciesDefinition {
  id: MalangSpeciesId;
  displayName: string;
  mbti: string;
  profile: MalangSoftBody3DProfile;
  geometryColors: MalangGeometryColors;
  interaction: {
    pressLimit: number;
    pullLimit: number;
    throwMultiplier: number;
    collisionRestitution: number;
    movementDrag: number;
    returnForce: number;
  };
  accessory?: "salt" | "leaf";
  geometryShape: MalangGeometryShape;
  facePalette: MalangFacePalette;
  speechLines: Record<SpeechMood, readonly string[]>;
}

const potato: MalangSpeciesDefinition = {
  id: "potato",
  displayName: "감자콩떡이",
  mbti: "INTP",
  profile: MALANG_3D_PROFILE_PRESETS.standard,
  geometryColors: { inner: "#f3d2a0", mid: "#c98d56", outer: "#a3663d" },
  interaction: { pressLimit: 0.77, pullLimit: 1.35, throwMultiplier: 0.55, collisionRestitution: 0.46, movementDrag: 0.965, returnForce: 4.2 },
  geometryShape: { xScale: 1, ySquash: 0.85, wobbleScale: 1 },
  facePalette: {
    spotColor: "#7f5134",
    blushColor: "#ef8f83",
    eyeColor: "#3d2924",
    mouthColor: "#4d312a",
    spots: [
      [0.25, 0.28, 0.018],
      [0.74, 0.31, 0.014],
      [0.2, 0.58, 0.013],
      [0.8, 0.62, 0.018],
      [0.33, 0.74, 0.011],
      [0.65, 0.76, 0.012],
      [0.5, 0.22, 0.01],
      [0.12, 0.43, 0.01]
    ]
  },
  speechLines: {
    press: ["꾹 눌림", "말랑 눌림", "폭신하게 포옥", "야르 꾹", "포옥 들어감", "탱글 참는중", "깜쟈 눌림", "깜쟈 포옥", "말랑꾹", "조아!", "쫜득", "쫘압"],
    pull: ["쭈우욱 늘어남", "앗 길어져따", "나 떡가래야?", "살살 당겨죠", "야호 늘어난다", "탱글 길어짐", "놓으면 돌아갈게", "깜쟈 길어짐", "말랑 늘어남", "쫘압", "쫜득"],
    spin: ["빙글감자", "어질야르...", "또르르르", "깜쟈 회전", "신나~~"],
    bounce: ["통! 괜차나", "데굴 복귀중", "콩 하고 닿음", "집에 갈래앵", "깜쟈 통통", "콩떡"],
    idle: ["오늘 기분 야르하다", "구황작물처럼 포근해", "나 지금 꼬물꼬물", "말랑한 하루야", "야호", "야르", "탱글탱글 대기중", "깜쟈 대기중", "깜쟈야르", "조아!", "콩떡", "냠~"],
    hold: ["야르", "야호", "계속 눌림", "말랑 버티는중", "꾹 야르", "탱글 유지", "깜쟈 버티는중", "오오 말랑", "깜쟈야호", "말랑꾹", "조아!", "콩떡", "냠~", "쫜득", "쫘압"],
    morning: ["좋은 아침!", "아침 말랑 충전", "오늘도 폭신하게"],
    lunch: ["점심 먹었어?", "잘 챙겨먹어야지", "밥 먹고 말랑하자"],
    night: ["잘자~~", "밤말랑 꿈꿔", "이불 속으로 포옥"]
  }
};

const saltBread: MalangSpeciesDefinition = {
  id: "saltBread",
  displayName: "소금빵콩떡이",
  mbti: "ISFJ",
  profile: MALANG_3D_PROFILE_PRESETS.saltBread,
  geometryColors: { inner: "#fff6e0", mid: "#f3dba0", outer: "#d9a95c" },
  geometryShape: { xScale: 1.38, ySquash: 0.78, wobbleScale: 0.12, silhouette: "croissant" },
  interaction: { pressLimit: 0.67, pullLimit: 0.9, throwMultiplier: 0.42, collisionRestitution: 0.28, movementDrag: 0.952, returnForce: 4.8 },
  accessory: "salt",
  facePalette: {
    spotColor: "#fffaf0",
    blushColor: "#f0a08a",
    eyeColor: "#5a4632",
    mouthColor: "#6b4f36",
    seamColor: "#b8853f",
    spots: [
      [0.3, 0.24, 0.012],
      [0.68, 0.27, 0.01],
      [0.22, 0.6, 0.011],
      [0.78, 0.58, 0.012],
      [0.5, 0.18, 0.009],
      [0.4, 0.68, 0.01],
      [0.6, 0.7, 0.009]
    ]
  },
  speechLines: {
    press: ["보들보들 눌림", "부드럽게 쏙", "포근하게 포옥", "살살 눌러줘요", "따끈하게 쏙", "보들보들 폭"],
    pull: ["보들보들 늘어나", "살살 당겨줘요", "천천히 괜찮아요", "부드럽게 쭉", "결대로 늘어나요"],
    spin: ["빙그르르 보들", "어질하네요", "동글동글 굴러요", "빵글빵글"],
    bounce: ["톡, 괜찮아요", "다시 보들보들", "잘 돌아왔어요", "포근하게 콩"],
    idle: ["오늘도 포근해요", "보들보들 대기중", "곁에 있을게요", "노릇노릇 기분좋아", "따뜻한 하루예요"],
    hold: ["계속 있어줘요", "보들보들 버티는중", "괜찮아요 여기 있어요", "포근하게 유지중"],
    morning: ["좋은 아침이에요", "따끈한 아침이네요", "오늘도 잘 부탁해요"],
    lunch: ["점심 챙겼어요?", "든든하게 먹어요", "잘 먹었어요?"],
    night: ["잘 자요, 보들보들", "오늘도 포근한 꿈", "따뜻하게 쉬어요"]
  }
};

const beachBall: MalangSpeciesDefinition = {
  id: "beachBall", displayName: "비치볼콩떡이", mbti: "ENFP", profile: MALANG_3D_PROFILE_PRESETS.beachBall,
  geometryColors: { inner: "#fff8df", mid: "#f7c94e", outer: "#65b9e5" }, geometryShape: { xScale: 1, ySquash: 0.98, wobbleScale: 0.04 },
  interaction: { pressLimit: 0.42, pullLimit: 0.64, throwMultiplier: 1.1, collisionRestitution: 0.82, movementDrag: 0.986, returnForce: 2.3 },
  facePalette: { spotColor: "#ffffff", blushColor: "#f58b93", eyeColor: "#4c3e55", mouthColor: "#4c3e55", surfacePattern: "beachBall", spots: [] },
  speechLines: {
    press: ["암쏘 핫!", "통통 눌렸어!", "야호~"], pull: ["살살~ 비치볼은 덜 늘어나!", "바람 빠진다아~", "아이 러빗 야~~~르"],
    spin: ["레츠고 파티!", "빙글빙글 야호~", "오늘 밤은 삐딱할 거야"], bounce: ["통! 또 간다!", "야호~~~~", "암쏘 핫!"],
    idle: ["레츠고 파티!", "오늘 밤은 삐딱할 거야", "아이 러빗 야~~~르", "야호~"], hold: ["같이 놀자!", "암쏘 핫!", "파티 시작이야!"],
    morning: ["굿모닝 야호~", "오늘도 레츠고!"], lunch: ["점심 먹고 파티?", "햇빛 충전 완료!"], night: ["오늘 밤은 삐딱할 거야", "별빛 파티 레츠고!"]
  }
};

const peach: MalangSpeciesDefinition = {
  id: "peach", displayName: "복숭아콩떡이", mbti: "INFP", profile: MALANG_3D_PROFILE_PRESETS.peach,
  geometryColors: { inner: "#fff1dc", mid: "#ffc0b1", outer: "#ee8f91" }, geometryShape: { xScale: 0.98, ySquash: 0.94, wobbleScale: 0.18, silhouette: "peach" },
  interaction: { pressLimit: 0.72, pullLimit: 1.03, throwMultiplier: 0.45, collisionRestitution: 0.32, movementDrag: 0.958, returnForce: 4.6 }, accessory: "leaf",
  facePalette: { spotColor: "#f59a9c", blushColor: "#ef8794", eyeColor: "#6b4650", mouthColor: "#754c56", spots: [[0.3, 0.28, 0.012], [0.72, 0.25, 0.01], [0.22, 0.61, 0.01]] },
  speechLines: {
    press: ["쫀득쫀득...", "두근두근", "감동 야르"], pull: ["살살 당겨줘...", "사랑해", "고마워"], spin: ["빙글빙글 꿈꾸는 중", "콩떡콩떡"],
    bounce: ["포옥, 괜찮아", "두근두근 착지"], idle: ["날 선택해주다니.. 감동이야", "사랑해", "고마워", "콩떡콩떡", "두근두근", "감동 야르"],
    hold: ["계속 있어줘...", "쫀득쫀득", "고마워"], morning: ["좋은 아침... 사랑해", "오늘도 두근두근"],
    lunch: ["밥 먹고 왔어?", "고마워, 같이 쉬자"], night: ["오늘은 감동이야", "잘 자, 사랑해"]
  }
};

export const MALANG_SPECIES: Record<MalangSpeciesId, MalangSpeciesDefinition> = { potato, saltBread, beachBall, peach };

export const DEFAULT_SPECIES_ID: MalangSpeciesId = "potato";
