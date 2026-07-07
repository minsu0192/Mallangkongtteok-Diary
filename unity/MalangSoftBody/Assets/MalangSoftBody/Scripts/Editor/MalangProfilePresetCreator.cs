#if UNITY_EDITOR
using UnityEditor;
using UnityEngine;

/// <summary>
/// 에디터 메뉴에서 감자/고구마/떡/젤리/캐릭터 말랑이의 기본 프로필 .asset 파일을
/// Assets/MalangSoftBody/Presets/ 폴더에 한 번에 생성해주는 헬퍼.
/// Unity 상단 메뉴 "Malang > Create Default Presets" 로 실행한다.
/// 이미 같은 이름의 에셋이 있으면 덮어쓰지 않고 값만 갱신한다.
/// </summary>
public static class MalangProfilePresetCreator
{
    private const string BaseFolder = "Assets/MalangSoftBody";
    private const string PresetFolder = BaseFolder + "/Presets";

    [MenuItem("Malang/Create Default Presets")]
    public static void CreateAllPresets()
    {
        EnsureFolder();

        CreateOrUpdatePreset("PotatoMalang", MalangProfilePresets.Potato());
        CreateOrUpdatePreset("SweetPotatoMalang", MalangProfilePresets.SweetPotato());
        CreateOrUpdatePreset("RiceCakeMalang", MalangProfilePresets.RiceCake());
        CreateOrUpdatePreset("JellyMalang", MalangProfilePresets.Jelly());
        CreateOrUpdatePreset("CharacterMalang", MalangProfilePresets.Character());

        AssetDatabase.SaveAssets();
        AssetDatabase.Refresh();
        Debug.Log($"[Malang] 기본 프리셋 5종 생성/갱신 완료: {PresetFolder}");
    }

    private static void EnsureFolder()
    {
        if (!AssetDatabase.IsValidFolder(BaseFolder))
        {
            AssetDatabase.CreateFolder("Assets", "MalangSoftBody");
        }
        if (!AssetDatabase.IsValidFolder(PresetFolder))
        {
            AssetDatabase.CreateFolder(BaseFolder, "Presets");
        }
    }

    private static void CreateOrUpdatePreset(string assetName, MalangPhysicsProfile source)
    {
        string path = $"{PresetFolder}/{assetName}.asset";
        var existing = AssetDatabase.LoadAssetAtPath<MalangPhysicsProfile>(path);

        if (existing != null)
        {
            // 이미 있는 에셋이면 값만 덮어써서, 씬에서 이 에셋을 참조 중인 오브젝트들이 끊기지 않게 한다.
            EditorUtility.CopySerialized(source, existing);
            EditorUtility.SetDirty(existing);
        }
        else
        {
            AssetDatabase.CreateAsset(source, path);
            return; // source가 그대로 에셋이 되었으므로 별도 정리 불필요
        }

        Object.DestroyImmediate(source); // 임시로 만든 in-memory 인스턴스 정리
    }
}
#endif
