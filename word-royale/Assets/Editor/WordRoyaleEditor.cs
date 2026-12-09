using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;

// Editor-only helpers. This file MUST stay inside a folder named "Editor".
// They appear in the top menu bar of Unity: "Word Royale".
public static class WordRoyaleEditor
{
    // ------------------------------------------------------------------
    [MenuItem("Word Royale/1. Setup Android (KitKat 4.4 + new phones)")]
    static void SetupAndroid()
    {
        if (EditorUserBuildSettings.activeBuildTarget != BuildTarget.Android)
            EditorUserBuildSettings.SwitchActiveBuildTarget(BuildTargetGroup.Android, BuildTarget.Android);

        PlayerSettings.companyName = "AhmedAmgad";
        PlayerSettings.productName = "Word Royale";
        PlayerSettings.SetApplicationIdentifier(BuildTargetGroup.Android, "com.ahmedamgad.wordroyale");
        PlayerSettings.bundleVersion = "0.1";
        PlayerSettings.Android.bundleVersionCode = 1;

        // Android 4.4 KitKat = API level 19 (the lowest this Unity version allows).
        PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel19;

        // IL2CPP lets us include BOTH 32-bit (old KitKat phone) and 64-bit (new Xiaomi) code.
        PlayerSettings.SetScriptingBackend(BuildTargetGroup.Android, ScriptingImplementation.IL2CPP);
        PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARMv7 | AndroidArchitecture.ARM64;

        // Old phones only have OpenGL ES 2.0. ES 2.0 needs the "Gamma" color space.
        PlayerSettings.colorSpace = ColorSpace.Gamma;
        PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.Android, false);
        PlayerSettings.SetGraphicsAPIs(BuildTarget.Android, new[] { GraphicsDeviceType.OpenGLES2 });

        // Landscape only (like PUBG), both directions.
        PlayerSettings.defaultInterfaceOrientation = UIOrientation.AutoRotation;
        PlayerSettings.allowedAutorotateToPortrait = false;
        PlayerSettings.allowedAutorotateToPortraitUpsideDown = false;
        PlayerSettings.allowedAutorotateToLandscapeLeft = true;
        PlayerSettings.allowedAutorotateToLandscapeRight = true;

        // Re-import the word pictures as Sprites (see WordImageImporter below).
        if (AssetDatabase.IsValidFolder("Assets/Resources/WordImages"))
            AssetDatabase.ImportAsset("Assets/Resources/WordImages", ImportAssetOptions.ImportRecursive | ImportAssetOptions.ForceUpdate);

        AssetDatabase.SaveAssets();
        Debug.Log("Word Royale: Android settings done (min API 19, ARMv7 + ARM64, IL2CPP, OpenGL ES 2, landscape).");
        EditorUtility.DisplayDialog("Word Royale", "Android settings are ready.\n\nmin API 19 (KitKat), ARMv7 + ARM64, IL2CPP, OpenGL ES 2, landscape.", "OK");
    }

    // ------------------------------------------------------------------
    // Shortcut for Phase 1 step 6. Creates the scenes only if they don't exist yet.
    [MenuItem("Word Royale/2. Create Phase 1 scenes (Mission + MiniQuiz)")]
    static void CreatePhase1Scenes()
    {
        if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
        if (!AssetDatabase.IsValidFolder("Assets/Scenes")) AssetDatabase.CreateFolder("Assets", "Scenes");

        CreateScene("Mission", typeof(MissionScreen));
        CreateScene("MiniQuiz", typeof(MiniQuizScreen));
        AddToBuild("Assets/Scenes/Mission.unity", "Assets/Scenes/MiniQuiz.unity");
        EditorSceneManager.OpenScene("Assets/Scenes/Mission.unity");
    }

    static void CreateScene(string name, System.Type screenScript)
    {
        string path = "Assets/Scenes/" + name + ".unity";
        if (File.Exists(path))
        {
            Debug.Log(path + " already exists, not touched.");
            return;
        }
        var scene = EditorSceneManager.NewScene(NewSceneSetup.DefaultGameObjects, NewSceneMode.Single);
        Camera cam = Camera.main;
        if (cam != null)
        {
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = UIFactory.Background;
        }
        new GameObject(name + "Screen", screenScript);
        EditorSceneManager.SaveScene(scene, path);
        Debug.Log("Created " + path);
    }

    // Puts the given scenes first in File > Build Settings (Mission = scene 0 = opens first).
    static void AddToBuild(params string[] paths)
    {
        List<EditorBuildSettingsScene> list = new List<EditorBuildSettingsScene>();
        foreach (string p in paths) list.Add(new EditorBuildSettingsScene(p, true));
        foreach (EditorBuildSettingsScene s in EditorBuildSettings.scenes)
        {
            bool already = false;
            foreach (string p in paths) if (s.path == p) already = true;
            if (!already) list.Add(s);
        }
        EditorBuildSettings.scenes = list.ToArray();
    }

    // ------------------------------------------------------------------
    // Checks words.json for mistakes after you add words.
    [MenuItem("Word Royale/Check words.json")]
    static void CheckWords()
    {
        TextAsset file = AssetDatabase.LoadAssetAtPath<TextAsset>("Assets/Resources/Data/words.json");
        if (file == null) { Debug.LogError("Assets/Resources/Data/words.json not found"); return; }
        WordList list = null;
        try { list = JsonUtility.FromJson<WordList>(file.text); }
        catch (System.Exception e) { Debug.LogError("words.json is broken: " + e.Message); return; }
        if (list == null || list.words == null || list.words.Count == 0) { Debug.LogError("words.json has no words (check the format)."); return; }

        int problems = 0;
        HashSet<string> ids = new HashSet<string>();
        SortedDictionary<string, int> perRound = new SortedDictionary<string, int>();
        foreach (WordEntry w in list.words)
        {
            string name = "'" + w.word + "'";
            if (string.IsNullOrEmpty(w.word) || string.IsNullOrEmpty(w.arabic)) { Debug.LogWarning("A word is missing 'word' or 'arabic'"); problems++; continue; }
            string id = string.IsNullOrEmpty(w.id) ? "L" + w.level + "_" + w.word.ToLowerInvariant() : w.id;
            if (!ids.Add(id)) { Debug.LogWarning(name + ": duplicate id " + id); problems++; }
            if (w.level < 1 || w.round < 1 || w.round > 5) { Debug.LogWarning(name + ": level must be >= 1 and round 1..5"); problems++; }
            if (QuestionGenerator.SentenceWithBlank(w) == null) { Debug.LogWarning(name + ": the sentence must contain the exact word"); problems++; }
            if (!string.IsNullOrEmpty(w.imagePath) && Resources.Load<Texture2D>(w.imagePath) == null) { Debug.LogWarning(name + ": picture not found at Assets/Resources/" + w.imagePath + ".png"); problems++; }
            string key = "Level " + w.level + " Round " + w.round;
            int c; perRound.TryGetValue(key, out c); perRound[key] = c + 1;
        }
        string summary = "";
        foreach (var kv in perRound) summary += kv.Key + ": " + kv.Value + " words\n";
        Debug.Log("words.json: " + list.words.Count + " words, " + problems + " problems\n" + summary);
        EditorUtility.DisplayDialog("Check words.json", list.words.Count + " words, " + problems + " problems.\n\n" + summary + "\nDetails are in the Console window.", "OK");
    }

    // ------------------------------------------------------------------
    [MenuItem("Word Royale/Reset saved progress")]
    static void ResetProgress()
    {
        if (Application.isPlaying) { ProgressManager.ResetAll(); }
        string path = Path.Combine(Application.persistentDataPath, "progress.json");
        if (File.Exists(path)) File.Delete(path);
        Debug.Log("Progress deleted: " + path);
    }
}

// Every picture put in Assets/Resources/WordImages is automatically imported as a Sprite (UI picture).
public class WordImageImporter : AssetPostprocessor
{
    void OnPreprocessTexture()
    {
        if (!assetPath.Contains("/Resources/WordImages/")) return;
        TextureImporter ti = (TextureImporter)assetImporter;
        ti.textureType = TextureImporterType.Sprite;
        ti.spriteImportMode = SpriteImportMode.Single;
        ti.mipmapEnabled = false;
        ti.maxTextureSize = 256;
        ti.textureCompression = TextureImporterCompression.Uncompressed; // sharp, and works on every old GPU
    }
}
