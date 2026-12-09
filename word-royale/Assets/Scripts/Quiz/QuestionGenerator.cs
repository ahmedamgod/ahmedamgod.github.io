using System.Collections.Generic;
using System.Text.RegularExpressions;
using UnityEngine;

// Makes questions about words. Used by the Mini quiz now and by crates,
// enemies, the safe zone and airdrops in the next phases.
public static class QuestionGenerator
{
    // The order question types rotate in.
    static readonly QuestionType[] Rotation =
    {
        QuestionType.Meaning, QuestionType.Image, QuestionType.Audio,
        QuestionType.FillBlank, QuestionType.Reverse
    };

    public const string Blank = "_____";

    // 'pool' = words used for the 3 wrong answers (normally the round's words).
    public static Question Make(WordEntry target, QuestionType type, List<WordEntry> pool)
    {
        type = MakePossible(target, type);
        Question q = new Question { type = type, target = target };

        bool answersInArabic = false;
        switch (type)
        {
            case QuestionType.Meaning:
                q.prompt = target.word;
                q.instruction = "What does it mean?  ما معناها؟";
                q.playAudio = true;
                answersInArabic = true;
                break;
            case QuestionType.Reverse:
                q.prompt = target.arabic;
                q.instruction = "Choose the English word  اختار الكلمة";
                break;
            case QuestionType.Audio:
                q.prompt = "Listen!";
                q.instruction = "Tap Listen, then choose the word you hear  اسمع واختار";
                q.playAudio = true;
                break;
            case QuestionType.Image:
                q.prompt = "";
                q.instruction = "What is this?  إيه ده؟";
                q.showImage = true;
                break;
            case QuestionType.FillBlank:
                q.prompt = SentenceWithBlank(target);
                q.instruction = "Fill the missing word  كمّل الجملة";
                break;
            case QuestionType.Spelling:
                q.prompt = target.arabic;
                q.instruction = "Type the English word  اكتب الكلمة";
                q.playAudio = true;
                return q; // no options
        }

        // 1 correct + 3 different wrong answers.
        List<WordEntry> wrong = PickDistractors(target, pool, 3, answersInArabic);
        List<WordEntry> all = new List<WordEntry>(wrong);
        all.Add(target);
        Shuffle(all);
        foreach (WordEntry w in all) q.options.Add(answersInArabic ? w.arabic : w.word);
        q.correctIndex = all.IndexOf(target);
        return q;
    }

    // Mini quiz: 'count' questions. Review (missed) words first, then new words,
    // each word at most once, question types rotate.
    public static List<Question> MakeQuiz(List<WordEntry> reviewWords, List<WordEntry> newWords, int count)
    {
        List<WordEntry> review = new List<WordEntry>(reviewWords);
        List<WordEntry> fresh = new List<WordEntry>(newWords);
        Shuffle(review);
        Shuffle(fresh);
        List<WordEntry> picked = new List<WordEntry>();
        foreach (WordEntry w in review) if (picked.Count < count / 2) picked.Add(w);
        foreach (WordEntry w in fresh) if (picked.Count < count) picked.Add(w);
        foreach (WordEntry w in review) if (picked.Count < count && !picked.Contains(w)) picked.Add(w);
        Shuffle(picked);

        List<WordEntry> pool = new List<WordEntry>(reviewWords);
        pool.AddRange(newWords);

        List<Question> list = new List<Question>();
        int start = Random.Range(0, Rotation.Length);
        for (int i = 0; i < picked.Count; i++)
            list.Add(Make(picked[i], Rotation[(start + i) % Rotation.Length], pool));
        return list;
    }

    public static QuestionType NextType(int counter)
    {
        return Rotation[counter % Rotation.Length];
    }

    // If a type can't work for this word (no picture, no sound, sentence missing the word)
    // use a type that can.
    static QuestionType MakePossible(WordEntry w, QuestionType t)
    {
        if (t == QuestionType.Image && WordDatabase.GetImage(w) == null) t = QuestionType.FillBlank;
        if (t == QuestionType.FillBlank && SentenceWithBlank(w) == null) t = QuestionType.Reverse;
        if (t == QuestionType.Audio && !WordSpeaker.Instance.CanSpeak(w)) t = QuestionType.Meaning;
        return t;
    }

    public static string SentenceWithBlank(WordEntry w)
    {
        if (string.IsNullOrEmpty(w.sentence)) return null;
        string pattern = "\\b" + Regex.Escape(w.word) + "\\b";
        if (!Regex.IsMatch(w.sentence, pattern, RegexOptions.IgnoreCase)) return null;
        return Regex.Replace(w.sentence, pattern, Blank, RegexOptions.IgnoreCase);
    }

    static List<WordEntry> PickDistractors(WordEntry target, List<WordEntry> pool, int n, bool arabic)
    {
        List<WordEntry> result = new List<WordEntry>();
        // 1) same round words, 2) same level, 3) any word.
        List<List<WordEntry>> sources = new List<List<WordEntry>>
        {
            new List<WordEntry>(pool ?? new List<WordEntry>()),
            WordDatabase.GetLevel(target.level),
            new List<WordEntry>(WordDatabase.All)
        };
        foreach (List<WordEntry> src in sources)
        {
            Shuffle(src);
            foreach (WordEntry w in src)
            {
                if (result.Count >= n) return result;
                if (w == target || result.Contains(w)) continue;
                string text = arabic ? w.arabic : w.word;
                string targetText = arabic ? target.arabic : target.word;
                if (text == targetText) continue;
                bool dup = false;
                foreach (WordEntry r in result) if ((arabic ? r.arabic : r.word) == text) dup = true;
                if (!dup) result.Add(w);
            }
        }
        return result;
    }

    public static void Shuffle<T>(List<T> list)
    {
        for (int i = list.Count - 1; i > 0; i--)
        {
            int j = Random.Range(0, i + 1);
            T tmp = list[i]; list[i] = list[j]; list[j] = tmp;
        }
    }
}
