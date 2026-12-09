using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;

// Everything we remember about one word for this player.
[Serializable]
public class WordStat
{
    public string id;
    public int seen;      // how many times it was asked
    public int correct;
    public int wrong;
    public int box;       // spaced repetition box 0..5 (0 = weak, comes back often)
    public bool learned;  // answered correctly most of the times in a match
}

// The whole save file.
[Serializable]
public class PlayerData
{
    public int level = 1;
    public int round = 1;                                   // 1..5 normal, 6 = boss
    public List<string> pendingReview = new List<string>(); // missed words -> added to next round
    public List<WordStat> stats = new List<WordStat>();
    public int roundsPlayed;
    public int kills;
    public string skin = "default";
}

// Saves progress to a JSON file on the phone:
// <Application.persistentDataPath>/progress.json
public static class ProgressManager
{
    public const int MaxBox = 5;
    static PlayerData data;

    static string FilePath { get { return Path.Combine(Application.persistentDataPath, "progress.json"); } }

    public static PlayerData Data
    {
        get { if (data == null) Load(); return data; }
    }

    public static void Load()
    {
        data = null;
        try
        {
            if (File.Exists(FilePath)) data = JsonUtility.FromJson<PlayerData>(File.ReadAllText(FilePath));
        }
        catch (Exception e)
        {
            Debug.LogWarning("Could not read progress, starting fresh: " + e.Message);
        }
        if (data == null) data = new PlayerData();
    }

    public static void Save()
    {
        try
        {
            // Write to a temp file first so a crash can't corrupt the save.
            string tmp = FilePath + ".tmp";
            File.WriteAllText(tmp, JsonUtility.ToJson(Data, true));
            if (File.Exists(FilePath)) File.Delete(FilePath);
            File.Move(tmp, FilePath);
        }
        catch (Exception e)
        {
            Debug.LogError("Could not save progress: " + e.Message);
        }
    }

    public static void ResetAll()
    {
        data = new PlayerData();
        Save();
    }

    public static WordStat GetStat(string id)
    {
        foreach (WordStat s in Data.stats) if (s.id == id) return s;
        WordStat n = new WordStat { id = id };
        Data.stats.Add(n);
        return n;
    }

    // Call after every answer (quiz, crate, enemy, zone ...). Does not save to disk
    // every time (slow on old phones); call Save() at the end of a screen.
    public static void RecordAnswer(string id, bool correct)
    {
        WordStat s = GetStat(id);
        s.seen++;
        if (correct)
        {
            s.correct++;
            if (s.box < MaxBox) s.box++;
        }
        else
        {
            s.wrong++;
            s.box = 0; // wrong -> back to the start, the word will come back often
        }
    }

    public static int LearnedCount()
    {
        int n = 0;
        foreach (WordStat s in Data.stats) if (s.learned) n++;
        return n;
    }

    // Finish a round: learned words are marked, missed words go to the next round.
    // (Phase 1 uses this from the "test" button; Phase 3's Results screen will use it for real.)
    public static void CompleteRound(List<string> learnedIds, List<string> missedIds)
    {
        foreach (string id in learnedIds)
        {
            GetStat(id).learned = true;
            Data.pendingReview.Remove(id);
        }
        foreach (string id in missedIds)
        {
            if (!Data.pendingReview.Contains(id)) Data.pendingReview.Add(id);
        }

        Data.roundsPlayed++;
        Data.round++;
        if (Data.round > 6) // after the boss round (Phase 4 will only do this when the boss is passed)
        {
            Data.round = 1;
            if (Data.level < WordDatabase.MaxLevel()) Data.level++;
        }
        Save();
    }
}
