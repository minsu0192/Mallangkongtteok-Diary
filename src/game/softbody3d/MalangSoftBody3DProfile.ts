/**
 * 3D 말랑이 몸통의 "말랑함" 물성치를 정의하는 데이터.
 *
 * 2D 버전(../softbody/MalangSoftBodyProfile.ts)과 필드 구성은 동일하다. stiffness/damping/
 * restoreSpeed/jiggleStrength/bounce/surfaceSoftness/volumePreservation/weight는 스프링 방정식
 * (omega0 = sqrt(stiffness/weight), zeta = damping / (2*sqrt(stiffness*weight)))의 비율로만
 * 작동하므로 좌표계 단위와 무관해 2D 값을 그대로 재사용할 수 있다.
 *
 * pressRadius/maxDeformation만 실제 거리이므로, 이 파일에서는 "블롭 rest 반지름(1) 대비 비율"로
 * 표현한다. 사용하는 쪽에서 실제 blobRadius를 곱해 절대값으로 환산한다.
 */
export interface MalangSoftBody3DProfile {
  /** 원래 위치로 되돌아가려는 스프링 힘. 높을수록 딱딱하고 눌러도 잘 안 들어감. */
  stiffness: number;
  /** 진동 감쇠 계수. 높을수록 출렁임 없이 둔탁하게 멈춤. */
  damping: number;
  /** 누르는 지점의 기본 영향 반경(블롭 rest 반지름 대비 비율). */
  pressRadiusRatio: number;
  /** 누르는 힘의 기본 세기. */
  pressStrength: number;
  /** 복원 스프링 강도 배율. 낮으면 느긋하게, 높으면 빠르게 복원을 시작. */
  restoreSpeed: number;
  /** 복원 과정의 오버슈트(출렁임) 정도. 높을수록 여러 번 출렁이며 멈춘다. */
  jiggleStrength: number;
  /** (3D 버전에서는 바닥 충돌을 다루지 않으므로 참고용으로만 보존) 바닥에 닿았을 때 옆으로 퍼지는 정도. */
  squashAmount: number;
  /** (3D 버전에서는 바닥 충돌을 다루지 않으므로 참고용으로만 보존) 착지 시 반동으로 튕겨 오르는 정도(0~1). */
  bounce: number;
  /** 표면이 얼마나 쉽게 눌리는지(0~1). 높을수록 눌린 지점이 더 깊고 넓게 따라 들어감(쫀득함). */
  surfaceSoftness: number;
  /** 전체 실루엣(부피)을 유지하려는 힘(0~1). 높을수록 한쪽을 누르면 다른 쪽이 부풀어 오르며 전체 크기를 지킨다. */
  volumePreservation: number;
  /** 무게감(관성). 높을수록 힘에 대한 반응(가속도)이 둔하고 느려짐. */
  weight: number;
  /** 원래 위치 대비 최대 변형 거리(블롭 rest 반지름 대비 비율). 실루엣이 무너지는 것을 막는 안전장치. */
  maxDeformationRatio: number;
}
