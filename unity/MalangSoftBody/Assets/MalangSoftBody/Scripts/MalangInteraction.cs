using UnityEngine;

/// <summary>
/// 마우스 클릭/드래그, 터치, 혹은 다른 오브젝트와의 물리 충돌로 말랑이를 누르는 입력 처리 컴포넌트.
/// 실제 변형 계산은 하지 않고, "어디를(pos) 얼마나 넓게(radius) 얼마나 세게(strength)" 눌렀는지만
/// MalangSoftBodyController.ApplyPress()로 전달한다.
///
/// 주의: 이 컴포넌트는 레이캐스트로 오브젝트를 맞히기 위해 Collider가 필요하다.
/// 변형되는 Mesh 자체에 MeshCollider를 매 프레임 갱신하는 것은 비용이 크므로,
/// 대신 대략적인 형태를 감싸는 단순한 Collider(SphereCollider/CapsuleCollider/BoxCollider)를
/// 별도로 붙이는 것을 권장한다. 시각적 메시가 조금 변형돼도 히트 판정은 근사치로 충분하다.
/// </summary>
[RequireComponent(typeof(MalangSoftBodyController))]
public class MalangInteraction : MonoBehaviour
{
    [Header("연결 대상")]
    [Tooltip("눌림을 전달할 대상. 비워두면 같은 오브젝트의 MalangSoftBodyController를 자동으로 사용한다.")]
    public MalangSoftBodyController targetSoftBody;

    [Tooltip("레이캐스트에 사용할 카메라. 비워두면 Camera.main을 사용한다.")]
    public Camera targetCamera;

    [Header("입력 눌림 설정")]
    [Tooltip("0 이하면 profile의 pressRadius를 그대로 사용한다.")]
    public float pressRadius = -1f;

    [Tooltip("0 이하면 profile의 pressStrength를 그대로 사용한다(충돌의 경우 충격 속도로 자동 계산됨).")]
    public float pressStrength = -1f;

    [Tooltip("레이캐스트가 맞힐 레이어. 다른 오브젝트에 가려지는 것을 막고 싶을 때 조정.")]
    public LayerMask raycastLayerMask = ~0;

    [Tooltip("다른 리지드바디와의 충돌 세기를 눌림 강도로 환산할 때 곱하는 배율.")]
    public float collisionImpactMultiplier = 0.3f;

    private bool isPressing;
    private Vector3 currentHitPoint;

    private void Reset()
    {
        targetSoftBody = GetComponent<MalangSoftBodyController>();
        targetCamera = Camera.main;
    }

    private void Awake()
    {
        if (targetSoftBody == null) targetSoftBody = GetComponent<MalangSoftBodyController>();
        if (targetCamera == null) targetCamera = Camera.main;
    }

    private void Update()
    {
        // 터치가 있으면 터치를, 없으면 마우스 입력을 사용한다(에디터/PC와 모바일 공용 처리).
        Vector2 screenPos;
        bool inputHeld;

        if (Input.touchCount > 0)
        {
            Touch touch = Input.GetTouch(0);
            screenPos = touch.position;
            inputHeld = touch.phase == TouchPhase.Began
                        || touch.phase == TouchPhase.Moved
                        || touch.phase == TouchPhase.Stationary;
        }
        else
        {
            screenPos = Input.mousePosition;
            inputHeld = Input.GetMouseButton(0);
        }

        if (inputHeld && targetCamera != null)
        {
            Ray ray = targetCamera.ScreenPointToRay(screenPos);
            if (Physics.Raycast(ray, out RaycastHit hit, 500f, raycastLayerMask))
            {
                if (hit.collider.transform == transform || hit.collider.transform.IsChildOf(transform))
                {
                    isPressing = true;
                    currentHitPoint = hit.point;
                    return;
                }
            }
        }

        isPressing = false;
    }

    private void FixedUpdate()
    {
        // 물리 스텝과 같은 주기로 누르기를 전달해야 프레임레이트에 무관하게 안정적으로 눌린다.
        if (isPressing && targetSoftBody != null)
        {
            targetSoftBody.ApplyPress(currentHitPoint, pressRadius, pressStrength);
        }
    }

    private void OnCollisionEnter(Collision collision)
    {
        HandleCollision(collision);
    }

    private void OnCollisionStay(Collision collision)
    {
        HandleCollision(collision);
    }

    private void HandleCollision(Collision collision)
    {
        if (targetSoftBody == null || collision.contactCount == 0) return;

        ContactPoint contact = collision.GetContact(0);

        // pressStrength를 인스펙터에서 직접 지정했다면 그 값을 쓰고,
        // 아니라면 충돌 상대의 상대 속도에 비례해서 자동으로 세기를 계산한다(세게 부딪힐수록 깊게 눌림).
        float strength = pressStrength > 0f
            ? pressStrength
            : Mathf.Clamp(collision.relativeVelocity.magnitude * collisionImpactMultiplier, 0.2f, 3f);

        targetSoftBody.ApplyPress(contact.point, pressRadius, strength);
    }
}
