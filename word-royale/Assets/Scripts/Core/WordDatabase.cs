using System.Collections.Generic;
using UnityEngine;

// Loads every word from Assets/Resources/Data/words.json (once) and gives
// the other scripts easy ways to find words, pictures and sounds.
public static class WordDatabase
{
    const string JsonPath = "Data/words"; // = Assets/Resources/Data/words.json

    static List<WordEntry> all;
    static Dictionary<string, WordEntry> byId;
    static readonly Dictionary<string, Sprite> spriteCache = new Dictionary<string, Sprite>();
    static readonly Dictionary<string, AudioClip> audioCache = new Dictionary<string, AudioClip>();

    public static List<WordEntry> All { get { Load(); return all; } }

    public static void Load()
    {
        if (all != null) return;
        all = new List<WordEntry>();
        byId = new Dictionary<string, WordEntry>();

        TextAsset file = Resources.Load<TextAsset>(JsonPath);
        if (file == null)
        {
            Debug.LogError("words.json not found. It must be at Assets/Resources/Data/words.json");
            return;
        }

        WordList list = JsonUtility.FromJson<WordList>(file.text);
        if (list == null || list.words == null)
        {
            Debug.LogError("words.json could not be read. Check commas and quotes (paste it into jsonlint.com).");
            return;
        }

        foreach (WordEntry w in list.words)
        {
            if (w == null || string.IsNullOrEmpty(w.word)) continue;
            w.word = w.word.Trim();
            if (string.IsNullOrEmpty(w.id)) w.id = "L" + w.level + "_" + w.word.ToLowerInvariant();
            if (byId.ContainsKey(w.id))
            {
                Debug.LogWarning("Duplicate word id in words.json: " + w.id + " (second one ignored)");
                continue;
            }
            byId[w.id] = w;
            all.Add(w);
        }
        Debug.Log("WordDatabase: loaded " + all.Count + " words");
    }

    public static WordEntry Get(string id)
    {
        Load();
        WordEntry w;
        return id != null && byId.TryGetValue(id, out w) ? w : null;
    }

    public static List<WordEntry> GetRound(int level, int round)
    {
        return All.FindAll(w => w.level == level && w.round == round);
    }

    public static List<WordEntry> GetLevel(int level)
    {
        return All.FindAll(w => w.level == level);
    }

    public static int MaxLevel()
    {
        int max = 1;
        foreach (WordEntry w in All) if (w.level > max) max = w.level;
        return max;
    }

    // Picture from Assets/Resources/<imagePath>.png (null if missing).
    public static Sprite GetImage(WordEntry w)
    {
        if (w == null || string.IsNullOrEmpty(w.imagePath)) return null;
        Sprite s;
        if (spriteCache.TryGetValue(w.imagePath, out s)) return s;
        s = Resources.Load<Sprite>(w.imagePath);
        if (s == null)
        {
            // Image was imported as "Default" instead of "Sprite": still usable.
            Texture2D tex = Resources.Load<Texture2D>(w.imagePath);
            if (tex != null) s = Sprite.Create(tex, new Rect(0, 0, tex.width, tex.height), new Vector2(0.5f, 0.5f));
        }
        spriteCache[w.imagePath] = s;
        return s;
    }

    // Recorded pronunciation from Assets/Resources/<audioPath>.mp3/.ogg/.wav (null if missing,
    // then WordSpeaker uses the phone's Text-to-Speech instead).
    public static AudioClip GetAudio(WordEntry w)
    {
        if (w == null || string.IsNullOrEmpty(w.audioPath)) return null;
        AudioClip c;
        if (audioCache.TryGetValue(w.audioPath, out c)) return c;
        c = Resources.Load<AudioClip>(w.audioPath);
        audioCache[w.audioPath] = c;
        return c;
    }

    // Free memory between rounds (important on old phones).
    public static void ClearMediaCache()
    {
        spriteCache.Clear();
        audioCache.Clear();
        Resources.UnloadUnusedAssets();
    }
}
