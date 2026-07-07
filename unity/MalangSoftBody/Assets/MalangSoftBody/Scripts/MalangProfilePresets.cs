using UnityEngine;

/// <summary>
/// 말랑이 종류별 기본 물성 프리셋을 코드로 만들어내는 팩토리.
/// 에디터의 "Malang/Create Default Presets" 메뉴(<see cref="MalangProfilePresetCreator"/>)에서
/// 이 값들을 읽어 .asset 파일로 저장하지만, 런타임에 코드로 즉석 스폰할 때도
/// (예: MalangPhysicsProfile p = MalangProfilePresets.Jelly();) 그대로 재사용할 수 있다.
/// </summary>
public static class MalangProfilePresets
{
    /// <summary>
    /// 감자말랑이: 둔탁하고 무거움. 많이 출렁이지 않고, 눌리면 천천히 복원된다.
    /// stiffness/damping/weight를 높이고 jiggleStrength/squashAmount를 낮춰서
    /// "눌러도 잘 안 들어가고, 들어갔다가도 출렁임 없이 묵직하게 돌아오는" 촉감을 낸다.
    /// </summary>
    public static MalangPhysicsProfile Potato()
    {
        var p = ScriptableObject.CreateInstance<MalangPhysicsProfile>();
        p.name = "PotatoMalang";
        p.stiffness = 90f;           // 높음 - 형태 유지력이 강해 잘 안 눌림
        p.damping = 14f;             // 높음 - 출렁임이 거의 없이 바로 잦아듦(둔탁)
        p.pressRadius = 0.5f;
        p.pressStrength = 1f;
        p.restoreSpeed = 0.6f;       // 중간 이하 - 복원이 느긋함
        p.jiggleStrength = 0.15f;    // 낮음 - 거의 출렁이지 않음
        p.squashAmount = 0.25f;      // 낮음 - 바닥에서 크게 안 퍼짐
        p.bounce = 0.05f;
        p.surfaceSoftness = 0.25f;   // 표면도 비교적 단단함
        p.volumePreservation = 0.5f;
        p.weight = 2.2f;             // 높음 - 묵직한 관성
        p.maxDeformation = 0.5f;
        return p;
    }

    /// <summary>
    /// 고구마말랑이: 길쭉한 모양에서도 자연스럽게 동작. 감자보다 탄성이 조금 더 있고,
    /// 끝부분을 누르면 부드럽게 휘는 느낌을 내기 위해 volumePreservation을 살짝 낮췄다
    /// (전체 부피를 너무 꽉 붙잡지 않아야 길쭉한 끝이 자연스럽게 휘어 보인다).
    /// </summary>
    public static MalangPhysicsProfile SweetPotato()
    {
        var p = ScriptableObject.CreateInstance<MalangPhysicsProfile>();
        p.name = "SweetPotatoMalang";
        p.stiffness = 55f;           // 중간
        p.damping = 9f;              // 중간
        p.pressRadius = 0.5f;
        p.pressStrength = 1f;
        p.restoreSpeed = 1f;         // 중간
        p.jiggleStrength = 0.4f;     // 중간 - 감자보다 살짝 더 탄력있게 출렁임
        p.squashAmount = 0.5f;       // 중간
        p.bounce = 0.12f;
        p.surfaceSoftness = 0.4f;
        p.volumePreservation = 0.45f; // 중간(살짝 낮음) - 길쭉한 끝이 뻣뻣하지 않게 휘도록
        p.weight = 1.4f;             // 중간
        p.maxDeformation = 0.65f;
        return p;
    }

    /// <summary>
    /// 떡말랑이: 가장 말랑하고 쫀득함. stiffness는 낮춰서 잘 눌리게 하고,
    /// restoreSpeed는 크게 낮춰 복원을 느리게, surfaceSoftness는 높여서 눌린 부위가
    /// 넓고 깊게 따라 들어가는 "쫀득함"을 낸다. damping은 높여서 출렁이기보다
    /// 늘어진 채로 붙어있는 점성 느낌을 우선한다(젤리와의 핵심 차이).
    /// </summary>
    public static MalangPhysicsProfile RiceCake()
    {
        var p = ScriptableObject.CreateInstance<MalangPhysicsProfile>();
        p.name = "RiceCakeMalang";
        p.stiffness = 22f;            // 낮음 - 저항 없이 잘 눌림
        p.damping = 16f;              // 높음 - 출렁이기보다 눌린 채로 붙어있는 점성 느낌
        p.pressRadius = 0.55f;
        p.pressStrength = 1.1f;
        p.restoreSpeed = 0.4f;        // 낮음 - 복원이 매우 느림(쫀득)
        p.jiggleStrength = 0.15f;     // 낮음 - 출렁이기보다 늘어짐
        p.squashAmount = 1.4f;        // 높음 - 바닥에 크게 퍼짐
        p.bounce = 0.02f;
        p.surfaceSoftness = 0.85f;    // 높음 - 눌린 부위가 넓고 깊게 따라 들어감
        p.volumePreservation = 0.55f; // 중간 - 퍼지되 완전히 뭉개지진 않음
        p.weight = 1.6f;
        p.maxDeformation = 0.9f;
        return p;
    }

    /// <summary>
    /// 젤리말랑이: 탄성이 강함. damping을 크게 낮추고 jiggleStrength를 크게 높여서
    /// 복원할 때 여러 번 크게 출렁이게 만들고, bounce도 높여서 바닥에서 통통 튀게 한다.
    /// weight를 가볍게 해서 반응 자체는 빠릿하게 시작되도록 한다.
    /// </summary>
    public static MalangPhysicsProfile Jelly()
    {
        var p = ScriptableObject.CreateInstance<MalangPhysicsProfile>();
        p.name = "JellyMalang";
        p.stiffness = 60f;            // 중간
        p.damping = 3f;                // 낮음 - 감쇠가 적어 오래 출렁임
        p.pressRadius = 0.5f;
        p.pressStrength = 1f;
        p.restoreSpeed = 2.2f;        // 높음 - 복원을 빠르게 시작
        p.jiggleStrength = 1.8f;      // 높음 - 복원하며 크게 오버슈트하고 출렁임
        p.squashAmount = 0.6f;
        p.bounce = 0.55f;              // 높음 - 통통 튐
        p.surfaceSoftness = 0.4f;
        p.volumePreservation = 0.4f;
        p.weight = 0.8f;                // 낮음 - 가벼워서 반응이 빠릿함
        p.maxDeformation = 0.7f;
        return p;
    }

    /// <summary>
    /// 캐릭터말랑이: 얼굴/몸 형태(실루엣)가 무너지면 안 되므로 volumePreservation을 크게 높이고
    /// maxDeformation은 낮춰서 "표면만 귀엽게 눌리고 전체 형태는 유지"되도록 한다.
    /// restoreSpeed를 높여서 표정이 금방 원래대로 돌아오게 한다.
    /// </summary>
    public static MalangPhysicsProfile Character()
    {
        var p = ScriptableObject.CreateInstance<MalangPhysicsProfile>();
        p.name = "CharacterMalang";
        p.stiffness = 100f;             // 높음 - 실루엣을 단단히 유지
        p.damping = 10f;                // 중간
        p.pressRadius = 0.4f;
        p.pressStrength = 0.8f;
        p.restoreSpeed = 1.8f;          // 높음 - 표정이 금방 원래대로
        p.jiggleStrength = 0.5f;        // 중간 - 귀엽게 살짝만 출렁
        p.squashAmount = 0.3f;
        p.bounce = 0.15f;
        p.surfaceSoftness = 0.3f;
        p.volumePreservation = 0.9f;    // 높음 - 전체 형태 붕괴 방지
        p.weight = 1.2f;
        p.maxDeformation = 0.25f;       // 낮음 - 표면만 눌리고 크게 안 뭉개짐
        return p;
    }
}
