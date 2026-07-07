using System.Collections.Generic;
using UnityEngine;

/// <summary>
/// 범용 말랑이 Soft Body 엔진 (Shape Matching + Position Based Dynamics 스타일).
///
/// FEM/사면체 메시 같은 고정밀 시뮬레이션은 하지 않는다. 대신
///   1) 각 정점을 "원래 위치로 돌아가려는 스프링"으로 취급하고
///   2) 누르는 지점 주변 정점을 표면 안쪽으로 밀어 넣고
///   3) 전체적으로 부피가 너무 무너지지 않게 보정하고
///   4) 바닥에 닿으면 눌러 앉히고
/// 매 프레임 이를 적분해서 "게임에서 그럴싸하게 말랑해 보이는" 결과를 만든다.
///
/// 하나의 MeshFilter를 가진 오브젝트라면 구, 감자형, 길쭉한 고구마형, 캐릭터 메시 등
/// 어떤 형태에도 그대로 붙일 수 있다. 물성(단단함/출렁임/무게 등)은 전부
/// <see cref="MalangPhysicsProfile"/> 에셋으로 분리되어 있어서, 오브젝트마다 다른
/// 프로필을 끼우기만 하면 감자/고구마/떡/젤리/캐릭터 느낌이 달라진다.
///
/// 물리 계산은 FixedUpdate에서(프레임레이트에 영향받지 않도록), 실제 Mesh 반영은
/// LateUpdate에서 처리한다.
///
/// 나중에 FEM/사면체 메시 방식으로 확장하고 싶다면, 이 클래스의 "정점별 힘 계산" 부분만
/// 사면체 요소 기반 계산으로 교체하면 된다. Profile / Interaction 쪽은 그대로 재사용 가능하도록
/// 의도적으로 분리해두었다.
/// </summary>
[RequireComponent(typeof(MeshFilter))]
public class MalangSoftBodyController : MonoBehaviour
{
    [Header("필수 참조")]
    [Tooltip("이 말랑이의 물성치. 런타임에 값을 바꾸거나 다른 프로필로 교체하면 다음 FixedUpdate부터 즉시 반영된다.")]
    public MalangPhysicsProfile profile;

    [Header("바닥 설정")]
    [Tooltip("바닥으로 취급할 월드 Y 좌표.")]
    public float floorY = 0f;

    [Tooltip("바닥 충돌 처리를 사용할지 여부. 공중에 떠 있거나 손에 들린 캐릭터 등은 꺼둘 수 있다.")]
    public bool useFloorCollision = true;

    // ---- 내부 상태 ----
    // originalVertices: 메시가 처음 로드됐을 때의 로컬 정점 위치. 절대 바뀌지 않는 "기준점".
    // currentVertices : 매 프레임 실제로 화면에 그려지는 로컬 정점 위치.
    // velocities      : 정점별 속도(로컬 단위/초). 스프링-댐퍼 적분에 사용.
    private Mesh mesh;
    private Vector3[] originalVertices;
    private Vector3[] originalNormals;
    private Vector3[] currentVertices;
    private Vector3[] velocities;
    private Vector3 originalCenterLocal;
    private float originalAvgRadius;
    private bool isDirty;

    // 이번 FixedUpdate 프레임 동안 적용할 "누르기" 지점 목록.
    // MalangInteraction 등에서 ApplyPress()로 채워 넣고, 처리 후 매 FixedUpdate 끝에 비운다.
    // (계속 누르고 있으려면 매 FixedUpdate마다 다시 ApplyPress를 호출해야 한다.)
    private readonly List<PressPoint> activePresses = new List<PressPoint>();

    private struct PressPoint
    {
        public Vector3 worldPosition;
        public float radius;
        public float strength;
    }

    // 변위/속도가 이 값보다 작고 근처에 눌리는 힘도 없으면 "잠든" 정점으로 보고 계산을 건너뛴다.
    // (affected vertex만 갱신하는 성능 최적화)
    private const float SleepEpsilonSqr = 0.0001f; // 약 0.01 단위 미만이면 정지로 간주

    // 부피 보존 힘의 세기를 조절하는 튜닝 상수. profile.volumePreservation(0~1)과 곱해서 사용.
    private const float VolumeForceScale = 30f;

    private void Awake()
    {
        // mesh.vertices를 직접 쓰면 원본 에셋(공유 메시)이 오염될 수 있으므로,
        // GetComponent<MeshFilter>().mesh 를 사용해 인스턴스화된 메시를 확보한다.
        mesh = GetComponent<MeshFilter>().mesh;
        CacheOriginalData();
    }

    /// <summary>
    /// 메시의 원본 정점/노멀을 캐싱하고, 부피 보존 계산에 쓸 중심점/평균 반지름을 미리 구해둔다.
    /// 구, 감자형, 길쭉한 고구마형, 캐릭터 메시 등 어떤 형태든 정점 배열만 있으면 동일하게 동작한다.
    /// </summary>
    private void CacheOriginalData()
    {
        originalVertices = mesh.vertices;
        originalNormals = mesh.normals;

        int count = originalVertices.Length;
        currentVertices = new Vector3[count];
        velocities = new Vector3[count];
        System.Array.Copy(originalVertices, currentVertices, count);

        originalCenterLocal = ComputeCenter(originalVertices, count);
        originalAvgRadius = ComputeAvgRadius(originalVertices, originalCenterLocal, count);
    }

    /// <summary>
    /// 월드 좌표의 한 지점을 이번 프레임 동안 누른다.
    /// radiusOverride/strengthOverride를 생략(또는 0 이하로 전달)하면 profile의 기본값을 사용한다.
    /// 지속적으로 누르는 효과를 내려면(마우스 드래그, 충돌 지속 등) 이 메서드를 매 FixedUpdate마다 다시 호출해야 한다.
    /// </summary>
    public void ApplyPress(Vector3 worldPosition, float radiusOverride = -1f, float strengthOverride = -1f)
    {
        if (profile == null) return;

        activePresses.Add(new PressPoint
        {
            worldPosition = worldPosition,
            radius = radiusOverride > 0f ? radiusOverride : profile.pressRadius,
            strength = strengthOverride > 0f ? strengthOverride : profile.pressStrength
        });
    }

    private void FixedUpdate()
    {
        if (profile == null || currentVertices == null) return;

        float dt = Time.fixedDeltaTime;
        int vertCount = currentVertices.Length;
        int pressCount = activePresses.Count;

        // 이번 프레임 press 지점들을 로컬 좌표로 한 번만 변환해둔다(정점마다 반복 변환하지 않기 위해).
        Vector3[] localPressPos = pressCount > 0 ? new Vector3[pressCount] : System.Array.Empty<Vector3>();
        for (int p = 0; p < pressCount; p++)
        {
            localPressPos[p] = transform.InverseTransformPoint(activePresses[p].worldPosition);
        }

        // weight(무게감): F = m*a  ->  a = F/m. 무거울수록 같은 힘에도 가속도가 작아져 반응이 둔해진다.
        float invWeight = 1f / Mathf.Max(0.05f, profile.weight);

        // jiggleStrength가 높을수록 실질 감쇠를 낮춰서, 복원할 때 더 크게/오래 출렁이게 만든다.
        float effectiveDamping = profile.damping / (1f + profile.jiggleStrength);

        // ---- 전체 부피 보존을 위한 기준값 ----
        // 정점들이 중심에서 평균적으로 얼마나 떨어져 있는지를 원래 값과 비교해서
        // "지금 전체적으로 눌려서 쪼그라들었는지" 정도를 하나의 스칼라(volumeError)로 얻는다.
        Vector3 currentCenter = ComputeCenter(currentVertices, vertCount);
        float currentAvgRadius = ComputeAvgRadius(currentVertices, currentCenter, vertCount);
        float volumeError = originalAvgRadius - currentAvgRadius; // 양수 = 지금 전체적으로 눌려서 부피가 줄어든 상태

        bool meshChanged = false;

        for (int i = 0; i < vertCount; i++)
        {
            Vector3 original = originalVertices[i];
            Vector3 current = currentVertices[i];
            Vector3 velocity = velocities[i];
            Vector3 displacement = current - original;

            // ---- 이 정점 근처에 눌리는 힘이 있는지, 있다면 얼마나 센지(falloff) 미리 계산 ----
            // falloff는 press 중심에서 1, 반경 끝에서 0으로 부드럽게 줄어드는 smoothstep 기반 값이다.
            float nearestFalloff = 0f;
            for (int p = 0; p < pressCount; p++)
            {
                float radius = activePresses[p].radius * Mathf.Lerp(1f, 1.6f, profile.surfaceSoftness);
                float dist = Vector3.Distance(original, localPressPos[p]);
                if (dist < radius)
                {
                    float t = dist / Mathf.Max(0.0001f, radius);
                    float falloff = 1f - SmoothStep01(t);
                    if (falloff > nearestFalloff) nearestFalloff = falloff;
                }
            }

            // ---- 정지 상태 최적화 ----
            // 눌리는 힘도 없고, 이미 변위/속도가 거의 0이고, 전체 부피도 정상이면 이 정점은 건너뛴다.
            bool isSettled = displacement.sqrMagnitude < SleepEpsilonSqr && velocity.sqrMagnitude < SleepEpsilonSqr;
            if (isSettled && nearestFalloff <= 0f && Mathf.Abs(volumeError) < 0.0005f)
            {
                continue;
            }

            Vector3 normal = GetVertexNormal(i, original);

            // ---- 1) 복원 스프링 ----
            // surfaceSoftness가 높을수록, 지금 눌리고 있는 지점의 저항(강성)을 낮춰서
            // 표면이 쫀득하게 더 깊이 들어가도록 만든다. 눌리지 않는 부분은 원래 강성 그대로.
            float localStiffness = profile.stiffness * Mathf.Lerp(1f, 1f - 0.6f * profile.surfaceSoftness, nearestFalloff);
            Vector3 restoreForce = -displacement * localStiffness * profile.restoreSpeed;

            // ---- 2) 감쇠 ----
            Vector3 dampingForce = -velocity * effectiveDamping;

            // ---- 3) 누르는 힘(표면 노멀 방향) + 반대편 bulge(부풀어 오름) ----
            Vector3 pressForce = Vector3.zero;
            Vector3 bulgeForce = Vector3.zero;
            for (int p = 0; p < pressCount; p++)
            {
                float radius = activePresses[p].radius * Mathf.Lerp(1f, 1.6f, profile.surfaceSoftness);
                float dist = Vector3.Distance(original, localPressPos[p]);

                if (dist < radius)
                {
                    float t = dist / Mathf.Max(0.0001f, radius);
                    float falloff = 1f - SmoothStep01(t);
                    // 순수하게 중심 방향이 아니라, 표면 노멀의 안쪽 방향으로 눌러 넣는다.
                    pressForce += -normal * (activePresses[p].strength * falloff);
                }

                // 반대편 bulge: press 지점 -> 중심 을 잇는 방향의 "정반대편"에 있는 정점은
                // 눌린 부피만큼 바깥으로 살짝 부풀어 오른다(풍선을 한쪽만 누르면 반대쪽이 부푸는 느낌).
                Vector3 pressDirFromCenter = localPressPos[p] - currentCenter;
                Vector3 vertexDirFromCenter = original - currentCenter;
                if (pressDirFromCenter.sqrMagnitude > 0.0001f && vertexDirFromCenter.sqrMagnitude > 0.0001f && dist < radius * 3f)
                {
                    Vector3 pDir = pressDirFromCenter.normalized;
                    Vector3 vDir = vertexDirFromCenter.normalized;
                    float oppositeness = Vector3.Dot(-pDir, vDir); // 1에 가까울수록 정반대편
                    if (oppositeness > 0.2f)
                    {
                        float bulgeFalloff = Mathf.Clamp01((oppositeness - 0.2f) / 0.8f);
                        bulgeForce += normal * (activePresses[p].strength * bulgeFalloff * 0.35f * profile.volumePreservation);
                    }
                }
            }

            // ---- 4) 전체 부피 보존 힘 ----
            // 정점을 중심 기준 반지름 방향으로 밀어/당겨서 전체 부피가 너무 무너지지 않게 한다.
            Vector3 volumeForce = Vector3.zero;
            Vector3 radialDir = original - currentCenter;
            if (radialDir.sqrMagnitude > 0.0001f)
            {
                volumeForce = radialDir.normalized * (volumeError * profile.volumePreservation * VolumeForceScale);
            }

            // ---- 힘 합산 -> 가속도 -> 속도 -> 위치 (semi-implicit Euler 적분) ----
            Vector3 totalForce = restoreForce + dampingForce + pressForce + bulgeForce + volumeForce;
            velocity += totalForce * invWeight * dt;
            Vector3 newPos = current + velocity * dt;

            // ---- 5) 최대 변형 제한 (캐릭터 실루엣 붕괴 방지) ----
            Vector3 newDisplacement = newPos - original;
            float maxDef = profile.maxDeformation;
            if (newDisplacement.magnitude > maxDef)
            {
                Vector3 clampedDir = newDisplacement.normalized;
                newDisplacement = clampedDir * maxDef;
                newPos = original + newDisplacement;
                // 한계에 부딪힌 방향으로 더 밀어붙이지 않도록, 그 방향의 속도 성분을 흡수한다.
                velocity -= Vector3.Project(velocity, clampedDir);
            }

            // ---- 6) 바닥 충돌 처리 (world space 기준) ----
            if (useFloorCollision)
            {
                Vector3 worldPos = transform.TransformPoint(newPos);
                if (worldPos.y < floorY)
                {
                    float penetration = floorY - worldPos.y;
                    worldPos.y = floorY;

                    if (velocity.y < 0f)
                    {
                        // bounce: 아래로 향하던 속도의 일부를 위로 반사시켜 튕기는 느낌을 낸다.
                        velocity.y = -velocity.y * profile.bounce;
                    }
                    else
                    {
                        velocity.y = 0f;
                    }

                    newPos = transform.InverseTransformPoint(worldPos);

                    // squash: 눌려서 내려간 만큼, 중심 축(Y축) 기준 바깥으로 살짝 퍼지게 만든다.
                    Vector3 outward = new Vector3(newPos.x - originalCenterLocal.x, 0f, newPos.z - originalCenterLocal.z);
                    if (outward.sqrMagnitude > 0.0001f)
                    {
                        newPos += outward.normalized * (penetration * profile.squashAmount * 0.5f);
                    }
                }
            }

            currentVertices[i] = newPos;
            velocities[i] = velocity;
            meshChanged = true;
        }

        if (meshChanged) isDirty = true;

        // 이번 프레임에 등록된 press는 모두 소모했으므로 비운다.
        // 계속 누르는 중이라면 Interaction 쪽에서 다음 FixedUpdate에 다시 채워 넣어야 한다.
        activePresses.Clear();
    }

    private void LateUpdate()
    {
        // 물리 계산 결과에 변화가 있었을 때만 메시를 갱신해서 불필요한 비용을 줄인다.
        if (!isDirty || mesh == null) return;

        mesh.vertices = currentVertices;
        mesh.RecalculateNormals();
        mesh.RecalculateBounds();
        isDirty = false;
    }

    private Vector3 GetVertexNormal(int index, Vector3 original)
    {
        if (originalNormals != null && index < originalNormals.Length)
        {
            return originalNormals[index];
        }
        // 노멀 정보가 없는 메시라면, 중심에서 바깥으로 향하는 방향을 노멀 대신 사용한다.
        Vector3 radial = original - originalCenterLocal;
        return radial.sqrMagnitude > 0.0001f ? radial.normalized : Vector3.up;
    }

    private static Vector3 ComputeCenter(Vector3[] verts, int count)
    {
        Vector3 sum = Vector3.zero;
        for (int i = 0; i < count; i++) sum += verts[i];
        return count > 0 ? sum / count : Vector3.zero;
    }

    private static float ComputeAvgRadius(Vector3[] verts, Vector3 center, int count)
    {
        float sum = 0f;
        for (int i = 0; i < count; i++) sum += Vector3.Distance(verts[i], center);
        return count > 0 ? sum / count : 0f;
    }

    private static float SmoothStep01(float t)
    {
        t = Mathf.Clamp01(t);
        return t * t * (3f - 2f * t);
    }

    private void OnDrawGizmosSelected()
    {
        // 테스트 씬에서 바닥 높이를 눈으로 확인하기 쉽도록 그려주는 보조 기즈모.
        if (!useFloorCollision) return;
        Gizmos.color = new Color(0.2f, 0.6f, 1f, 0.5f);
        Vector3 center = new Vector3(transform.position.x, floorY, transform.position.z);
        Gizmos.DrawWireCube(center, new Vector3(2f, 0.001f, 2f));
    }
}
