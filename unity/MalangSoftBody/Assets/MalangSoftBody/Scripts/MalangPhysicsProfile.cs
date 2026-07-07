using UnityEngine;

/// <summary>
/// 말랑이 한 종류(감자, 고구마, 떡, 젤리, 캐릭터 등)의 물성치를 담는 ScriptableObject.
/// MalangSoftBodyController는 이 프로필을 "참조"만 하고 값을 복사해두지 않는다.
/// 따라서 Play 모드 중에 인스펙터에서 값을 바꾸면 다음 FixedUpdate부터 바로 반영된다.
/// 같은 프로필 에셋을 여러 오브젝트가 공유할 수도 있고(같은 종류의 말랑이 여러 개),
/// 오브젝트마다 다른 프로필을 끼우면 서로 다른 촉감을 낼 수도 있다.
/// </summary>
[CreateAssetMenu(fileName = "New Malang Profile", menuName = "Malang/Physics Profile", order = 1)]
public class MalangPhysicsProfile : ScriptableObject
{
    [Header("복원력 / 형태 유지")]
    [Tooltip("원래 정점 위치로 되돌아가려는 스프링 힘. 높을수록 딱딱하고 형태를 잘 유지한다.")]
    [Range(1f, 200f)]
    public float stiffness = 40f;

    [Tooltip("진동을 억제하는 감쇠 계수. 높을수록 출렁임이 빨리 잦아들어 둔탁해지고, 낮을수록 오래 출렁여 탱글해진다.")]
    [Range(0f, 30f)]
    public float damping = 6f;

    [Header("누르기(Press) 상호작용")]
    [Tooltip("누르는 지점의 기본 영향 반경(로컬 단위, 오브젝트 스케일 기준). 클수록 넓은 부위가 같이 눌린다.")]
    [Range(0.05f, 3f)]
    public float pressRadius = 0.5f;

    [Tooltip("누르는 힘의 기본 세기. 클수록 깊게 파고든다.")]
    [Range(0f, 5f)]
    public float pressStrength = 1f;

    [Header("복원 속도 / 출렁임")]
    [Tooltip("손을 뗐을 때 원래 위치로 돌아가려는 힘의 배율(스프링 강도 배율). 낮으면 천천히 느긋하게, 높으면 빠르게 복원을 시작한다.")]
    [Range(0.1f, 5f)]
    public float restoreSpeed = 1f;

    [Tooltip("복원 과정에서 오버슈트(지나치게 튀어나갔다가 되돌아오는 정도). 높을수록 젤리처럼 여러 번 출렁이고, 낮을수록 한 번에 차분히 멈춘다.")]
    [Range(0f, 3f)]
    public float jiggleStrength = 0.5f;

    [Header("바닥 접촉")]
    [Tooltip("바닥에 닿았을 때 납작해지며 옆으로 퍼지는 정도.")]
    [Range(0f, 2f)]
    public float squashAmount = 0.5f;

    [Tooltip("바닥/충격에 부딪혔을 때 반동으로 튕겨 오르는 정도(반발계수 느낌). 0이면 전혀 안 튕기고 그대로 눌러앉는다.")]
    [Range(0f, 1f)]
    public float bounce = 0.1f;

    [Header("표면 / 부피")]
    [Tooltip("표면이 얼마나 쉽게 눌리는지. 높을수록 눌린 지점의 저항이 약해지고 더 넓게 퍼져 들어가 쫀득한 느낌을 낸다.")]
    [Range(0f, 1f)]
    public float surfaceSoftness = 0.3f;

    [Tooltip("전체 부피를 유지하려는 힘. 높을수록 한쪽을 누르면 다른 쪽이 살짝 부풀어 오르며 전체 크기를 지킨다.")]
    [Range(0f, 1f)]
    public float volumePreservation = 0.5f;

    [Header("무게 / 제한")]
    [Tooltip("무게감. 높을수록 관성이 커져 힘에 대한 반응(가속도)이 둔하고 느려진다. F=ma에서 m 역할.")]
    [Range(0.1f, 10f)]
    public float weight = 1f;

    [Tooltip("원래 위치 대비 최대로 찌그러질 수 있는 거리(로컬 단위). 캐릭터 실루엣이 무너지는 것을 막는 안전장치.")]
    [Range(0.05f, 2f)]
    public float maxDeformation = 0.6f;
}
