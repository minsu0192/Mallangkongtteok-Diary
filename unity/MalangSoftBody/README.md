# Malang Soft Body Engine (Unity)

감자말랑이, 고구마말랑이, 떡말랑이, 젤리말랑이, 캐릭터말랑이처럼 모양은 다르지만
"말랑함"이라는 촉감을 공유하는 오브젝트들에 재사용 가능한 전용 soft body 시스템.

FEM/사면체 메시 같은 고정밀 시뮬레이션이 아니라, Shape Matching + Position Based
Dynamics 느낌의 정점 스프링 시스템으로 "게임에서 그럴싸하게 말랑해 보이는" 것을 목표로 한다.

## 구성 파일

```
Assets/MalangSoftBody/Scripts/
├── MalangPhysicsProfile.cs        # 물성 프리셋 ScriptableObject (stiffness, damping, ...)
├── MalangSoftBodyController.cs    # 실제 정점 변형 처리 (press, restore, floor, volume)
├── MalangInteraction.cs           # 마우스/터치/충돌 입력 -> ApplyPress() 호출
├── MalangProfilePresets.cs        # 5종 기본 프리셋 값(코드, 런타임에서도 바로 사용 가능)
└── Editor/
    └── MalangProfilePresetCreator.cs  # 메뉴 "Malang > Create Default Presets"
```

역할 분리 이유: `MalangSoftBodyController`는 "어떻게 변형하는지"만 알고, 각 말랑이의
"얼마나 말랑한지"는 `MalangPhysicsProfile` 에셋이 갖고 있다. 오브젝트마다 다른 프로필을
끼우기만 하면 감자/고구마/떡/젤리/캐릭터 느낌이 달라진다. 나중에 FEM/사면체 메시로
확장하고 싶다면 Controller 내부의 "정점별 힘 계산" 로직만 교체하면 되고, Profile/Interaction은
그대로 재사용할 수 있다.

## 파라미터 설명 (Inspector)

| 파라미터 | 의미 | 촉감에 미치는 영향 |
|---|---|---|
| stiffness | 원래 형태로 되돌아가려는 스프링 힘 | 높을수록 딱딱하고 잘 안 눌림 |
| damping | 진동 감쇠 계수 | 높을수록 출렁임 없이 둔탁하게 멈춤 |
| pressRadius | 누르는 지점의 영향 반경 | 클수록 넓은 부위가 같이 눌림 |
| pressStrength | 누르는 힘의 세기 | 클수록 깊게 파고듦 |
| restoreSpeed | 복원 스프링 강도 배율 | 낮으면 느긋하게, 높으면 빠르게 복원 시작 |
| jiggleStrength | 복원 시 오버슈트(출렁임) 정도 | 높을수록 젤리처럼 여러 번 출렁임 |
| squashAmount | 바닥에 닿았을 때 퍼지는 정도 | 높을수록 납작하게 퍼짐 |
| bounce | 충돌/바닥에서 반동으로 튕기는 정도 | 높을수록 통통 튐 |
| surfaceSoftness | 표면이 얼마나 쉽게 눌리는지 | 높을수록 눌린 부위가 깊고 넓게 따라 들어감(쫀득) |
| volumePreservation | 전체 부피를 지키려는 힘 | 높을수록 한쪽을 누르면 반대쪽이 부풀어 오르며 전체 크기 유지 |
| weight | 무게감(관성) | 높을수록 반응이 둔하고 느림 |
| maxDeformation | 최대 찌그러짐 제한 | 낮을수록 실루엣이 잘 안 무너짐(캐릭터용) |

## 프리셋 5종 요약

| 프리셋 | 촉감 |
|---|---|
| PotatoMalang | 단단하고 무거움. 거의 안 출렁이고 천천히 복원 |
| SweetPotatoMalang | 감자보다 탄력 있음. 길쭉한 끝부분이 부드럽게 휨 |
| RiceCakeMalang | 가장 잘 눌리고 복원이 느림. 바닥에 넓게 퍼짐(쫀득) |
| JellyMalang | 감쇠가 낮고 출렁임이 큼. 바닥에서 통통 튐 |
| CharacterMalang | 표면만 눌리고 실루엣(부피)은 거의 유지됨 |

## 테스트 씬 만드는 방법

1. **씬 생성**: `Assets/MalangSoftBody/Scenes/`에 새 Scene 생성 (예: `MalangTestScene`).
2. **바닥**: `GameObject > 3D Object > Plane`을 만들고 Y=0에 위치시킨다. 나중에 각
   `MalangSoftBodyController.floorY`도 0으로 맞춘다.
3. **조명/카메라**: 기본 Main Camera가 오브젝트를 비추도록 배치 (Directional Light는 기본값 사용).
4. **테스트용 말랑이 3종 준비** (모양이 달라도 같은 스크립트가 동작하는 것을 보여주기 위함):
   - **구(Sphere)**: `GameObject > 3D Object > Sphere`
   - **감자형 메시**: Sphere를 복제한 뒤 `Cinemachine`이 아니라 아무 3D 모델링 툴에서
     불규칙하게 찌그러뜨린 메시를 임포트하거나, 임시로는 Sphere의 Scale을 (1, 0.8, 1.15)로
     비대칭하게 만들어 감자 느낌을 낸다.
   - **길쭉한 고구마형 메시**: `Capsule`을 사용하거나, Scale을 (0.6, 1.6, 0.6)로 만들어
     길쭉하게 만든다.
   (실제 프로젝트에서는 아티스트가 만든 감자/고구마/떡/캐릭터 메시를 그대로 써도 된다 —
   이 시스템은 "정점 배열"만 있으면 형태를 가리지 않는다.)
5. **각 오브젝트에 컴포넌트 추가**:
   - `MalangSoftBodyController` 추가 → `Profile` 필드에 아래 프리셋 중 하나를 연결.
   - `MalangInteraction` 추가 (Controller가 이미 있으면 자동으로 참조됨).
   - **레이캐스트용 Collider**를 하나 추가한다. 변형되는 Mesh에 MeshCollider를 매 프레임
     갱신하는 것은 비용이 크므로, `SphereCollider`나 `CapsuleCollider`로 대략적인 형태만
     감싸면 충분하다(히트 판정은 근사치로 충분히 자연스럽다).
   - 바닥과 부딪히는 낙하 테스트를 하려면 `Rigidbody`도 추가하고 `Is Kinematic`을 끈다
     (단, soft body 변형 자체는 Rigidbody 없이도 동작한다 — `useFloorCollision`이 정점
     단위로 직접 바닥 Y를 체크하기 때문).
6. **프리셋 에셋 생성**: Unity 메뉴에서 `Malang > Create Default Presets` 실행 →
   `Assets/MalangSoftBody/Presets/`에 5개 `.asset` 파일이 생성된다.
7. **프로필 연결 예시**:
   - 구 오브젝트 → `JellyMalang.asset` (통통 튀는 느낌 확인하기 좋음)
   - 감자형 오브젝트 → `PotatoMalang.asset`
   - 고구마형 오브젝트 → `SweetPotatoMalang.asset`
   - (떡/캐릭터 메시가 준비되면) → `RiceCakeMalang.asset` / `CharacterMalang.asset`
8. **재생(Play)** 후 마우스로 각 오브젝트를 클릭+드래그해서 눌러보고, 놓았을 때 복원되는
   느낌과 바닥에 떨어뜨렸을 때 찌그러지는 느낌을 프리셋별로 비교한다.
9. **런타임 튜닝 확인**: Play 모드 상태에서 Inspector로 profile 에셋의 값(예: damping,
   jiggleStrength)을 직접 바꿔보면, 다음 FixedUpdate부터 바로 결과가 달라지는 것을
   확인할 수 있다 (Controller가 profile 참조를 매 프레임 그대로 읽기 때문).

## 개발 순서 (참고)

1. **MVP**: Controller가 press → restore-spring → floor clamp 만 처리하는 최소 버전으로
   sphere 하나에서 먼저 눌림/복원이 되는지 확인.
2. **프로필화**: 하드코딩된 물성값을 `MalangPhysicsProfile` 참조로 분리하고, 감자형/
   고구마형 메시에도 같은 스크립트를 붙여서 형태와 무관하게 동작하는지 확인.
3. **현실감 개선** (현재 버전에 포함됨): 표면 노멀 방향 press, 반대편 bulge, squash 퍼짐,
   jiggle 오버슈트, maxDeformation 제한, affected-vertex 스킵 최적화.
4. **향후 확장 지점**: 정점 스프링 대신 사면체(tetrahedral) 요소 기반 FEM 계산으로
   `FixedUpdate` 내부 힘 계산 부분만 교체하면, Profile/Interaction 구조를 그대로 유지한 채
   더 정교한 물리로 업그레이드할 수 있다.
