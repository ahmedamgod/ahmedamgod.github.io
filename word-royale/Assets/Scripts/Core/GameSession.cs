using System.Collections.Generic;
using UnityEngine;

// Holds the words of the CURRENT round while the player moves between scenes
// (Mission -> MiniQuiz -> Match -> Results). Static = survives scene changes.
public static class GameSession
{
    public const int MaxReviewWords = 6;     // missed words added on top of the 10 new ones
    public const int QuizQuestions = 10;     // mini quiz length
    public const float PassRatio = 0.7f;     // 7 / 10

    public static int Level { get; private set; }
    public static int Round { get; private set; }
    public static bool Prepared { get; private set; }
    public static bool QuizPassed;

    public static List<WordEntry> NewWords = new List<WordEntry>();
    public static List<WordEntry> ReviewWords = new List<WordEntry>();
    public static List<WordEntry> RoundWords = new List<WordEntry>(); // New + Review

    public static bool IsBossRound { get { return Round == 6; } }

    // Builds the word list for the saved level/round. Safe to call many times:
    // it only rebuilds when the round changed.
    public static void PrepareRound(bool force = false)
    {
        PlayerData p = ProgressManager.Data;
        if (Prepared && !force && Level == p.level && Round == p.round) return;

        Level = p.level;
        Round = p.round;
        QuizPassed = false;
        NewWords = IsBossRound ? WordDatabase.GetLevel(Level) : WordDatabase.GetRound(Level, Round);

        if (NewWords.Count == 0)
        {
            Debug.LogWarning("No words for level " + Level + " round " + Round + " in words.json. Going back to level 1 round 1.");
            p.level = 1; p.round = 1;
            Level = 1; Round = 1;
            NewWords = WordDatabase.GetRound(1, 1);
        }

        ReviewWords = new List<WordEntry>();
        if (!IsBossRound)
        {
            // Weakest words first (lowest spaced-repetition box).
            List<WordEntry> missed = new List<WordEntry>();
            foreach (string id in p.pendingReview)
            {
                WordEntry w = WordDatabase.Get(id);
                if (w != null && !NewWords.Contains(w)) missed.Add(w);
            }
            missed.Sort((a, b) => ProgressManager.GetStat(a.id).box.CompareTo(ProgressManager.GetStat(b.id).box));
            for (int i = 0; i < missed.Count && i < MaxReviewWords; i++) ReviewWords.Add(missed[i]);
        }

        RoundWords = new List<WordEntry>(ReviewWords);
        RoundWords.AddRange(NewWords);
        Prepared = true;
    }

    public static bool IsReview(WordEntry w) { return ReviewWords.Contains(w); }

    public static int PassScore(int questions)
    {
        return Mathf.CeilToInt(questions * PassRatio);
    }
}
