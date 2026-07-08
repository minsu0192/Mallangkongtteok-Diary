import * as THREE from "three";

export interface Ray {
  origin: THREE.Vector3;
  direction: THREE.Vector3;
}

const scratchOc = new THREE.Vector3();
const scratchClosestDir = new THREE.Vector3();
const scratchNear = new THREE.Vector3();
const scratchFar = new THREE.Vector3();

/**
 * NDC(-1~1) 포인터 좌표를 카메라 기준 월드 공간 레이로 변환해 out에 채운다. near/far 평면을
 * 각각 언프로젝션해서 방향을 구하는 방식이라, perspective뿐 아니라 orthographic 카메라(레이가
 * camera.position 한 점에서 퍼지지 않고 서로 평행한 경우)에서도 정확하다.
 */
export function pointerToWorldRay(ndcX: number, ndcY: number, camera: THREE.Camera, out: Ray): Ray {
  scratchNear.set(ndcX, ndcY, -1).unproject(camera);
  scratchFar.set(ndcX, ndcY, 1).unproject(camera);
  out.origin.copy(scratchNear);
  out.direction.subVectors(scratchFar, scratchNear).normalize();
  return out;
}

/**
 * 레이와 고정 반경 구(sphereCenter/sphereRadius)의 애널리틱 교차점을 구한다. 변형되는 메시
 * 자체에 레이캐스트하지 않고 이 보이지 않는 프록시 구를 쓰는 이유는 Unity 참고 구현
 * (MalangInteraction.cs)과 동일 — 매 프레임 변형된 메시에 콜라이더를 갱신하는 비용을 피하기
 * 위해서다.
 *
 * 레이가 구를 완전히 벗어나도(포인터가 실루엣 밖으로 살짝 나가도) 그랩을 놓치지 않도록, 교차하지
 * 않으면 레이 위에서 구 중심과 가장 가까운 점을 구 표면에 투영해 반환한다 — 항상 값을 반환하며
 * 2D 앱이 포인터 좌표를 지오메트리와 무관하게 그대로 추적하던 관대한 동작과 동일하다.
 */
export function raycastProxySphere(
  rayOrigin: THREE.Vector3,
  rayDirection: THREE.Vector3,
  sphereCenter: THREE.Vector3,
  sphereRadius: number,
  out: THREE.Vector3
): THREE.Vector3 {
  const oc = scratchOc.subVectors(rayOrigin, sphereCenter);
  const b = rayDirection.dot(oc);
  const c = oc.dot(oc) - sphereRadius * sphereRadius;
  const discriminant = b * b - c;

  if (discriminant >= 0) {
    const sqrtD = Math.sqrt(discriminant);
    const t1 = -b - sqrtD;
    const t2 = -b + sqrtD;
    const t = t1 >= 0 ? t1 : t2 >= 0 ? t2 : null;
    if (t !== null) {
      return out.copy(rayOrigin).addScaledVector(rayDirection, t);
    }
  }

  const tClosest = Math.max(0, -b);
  scratchClosestDir.copy(rayOrigin).addScaledVector(rayDirection, tClosest).sub(sphereCenter);
  if (scratchClosestDir.lengthSq() < 1e-8) scratchClosestDir.set(0, 0, 1);
  scratchClosestDir.normalize();
  return out.copy(sphereCenter).addScaledVector(scratchClosestDir, sphereRadius);
}

/**
 * 레이와 planeZ 평면(로컬 Z 고정)의 교차점을 구한다. raycastProxySphere와 달리 구 표면에
 * 클램프되지 않으므로, 손가락을 실루엣 밖으로 아무리 멀리 끌어도 결과 좌표가 화면 드래그 거리에
 * 비례해 계속 벌어진다 — 두 손가락 사이 "당긴 거리" 자체가 중요한 스트레치 제스처에 쓴다(누르는
 * 지점을 표면에 붙여야 하는 raycastProxySphere와는 목적이 다르다).
 */
export function intersectPlaneZ(rayOrigin: THREE.Vector3, rayDirection: THREE.Vector3, planeZ: number, out: THREE.Vector3): THREE.Vector3 {
  if (Math.abs(rayDirection.z) < 1e-6) {
    return out.copy(rayOrigin);
  }
  const t = (planeZ - rayOrigin.z) / rayDirection.z;
  return out.copy(rayOrigin).addScaledVector(rayDirection, t);
}
