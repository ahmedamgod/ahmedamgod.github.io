using System.Collections.Generic;
using System.Text;

// Unity's UI Text can't join Arabic letters or write right-to-left by itself:
// "أحمر" would show as separate letters, backwards.
// Fix() turns the letters into their joined shapes (Unicode "presentation forms")
// and puts them in the order the screen needs. The font must contain those shapes
// (Amiri, included in Resources/Fonts, does).
// Keep Arabic texts short (one line): long Arabic text that wraps shows its lines in the wrong order.
public static class ArabicFixer
{
    // letter -> (isolated form, number of forms). 4 forms = iso, final, initial, medial. 2 = iso, final.
    static readonly Dictionary<char, int[]> Forms = new Dictionary<char, int[]>
    {
        {'ء', new[]{0xFE80, 1}}, {'آ', new[]{0xFE81, 2}}, {'أ', new[]{0xFE83, 2}},
        {'ؤ', new[]{0xFE85, 2}}, {'إ', new[]{0xFE87, 2}}, {'ئ', new[]{0xFE89, 4}},
        {'ا', new[]{0xFE8D, 2}}, {'ب', new[]{0xFE8F, 4}}, {'ة', new[]{0xFE93, 2}},
        {'ت', new[]{0xFE95, 4}}, {'ث', new[]{0xFE99, 4}}, {'ج', new[]{0xFE9D, 4}},
        {'ح', new[]{0xFEA1, 4}}, {'خ', new[]{0xFEA5, 4}}, {'د', new[]{0xFEA9, 2}},
        {'ذ', new[]{0xFEAB, 2}}, {'ر', new[]{0xFEAD, 2}}, {'ز', new[]{0xFEAF, 2}},
        {'س', new[]{0xFEB1, 4}}, {'ش', new[]{0xFEB5, 4}}, {'ص', new[]{0xFEB9, 4}},
        {'ض', new[]{0xFEBD, 4}}, {'ط', new[]{0xFEC1, 4}}, {'ظ', new[]{0xFEC5, 4}},
        {'ع', new[]{0xFEC9, 4}}, {'غ', new[]{0xFECD, 4}}, {'ف', new[]{0xFED1, 4}},
        {'ق', new[]{0xFED5, 4}}, {'ك', new[]{0xFED9, 4}}, {'ل', new[]{0xFEDD, 4}},
        {'م', new[]{0xFEE1, 4}}, {'ن', new[]{0xFEE5, 4}}, {'ه', new[]{0xFEE9, 4}},
        {'و', new[]{0xFEED, 2}}, {'ى', new[]{0xFEEF, 2}}, {'ي', new[]{0xFEF1, 4}},
    };

    // lam + alef -> one letter (isolated form; +1 = final form)
    static readonly Dictionary<char, int> LamAlef = new Dictionary<char, int>
    {
        {'آ', 0xFEF5}, {'أ', 0xFEF7}, {'إ', 0xFEF9}, {'ا', 0xFEFB},
    };

    const char Tatweel = 'ـ';
    const char Lam = 'ل';

    public static bool HasArabic(string s)
    {
        if (string.IsNullOrEmpty(s)) return false;
        foreach (char c in s) if (IsArabic(c)) return true;
        return false;
    }

    public static string Fix(string s)
    {
        if (!HasArabic(s)) return s;
        StringBuilder result = new StringBuilder();
        string[] lines = s.Split('\n');
        for (int i = 0; i < lines.Length; i++)
        {
            if (i > 0) result.Append('\n');
            result.Append(Reorder(Shape(lines[i])));
        }
        return result.ToString();
    }

    static bool IsArabic(char c)
    {
        return (c >= '؀' && c <= 'ۿ') || (c >= 'ﭐ' && c <= '﷿') || (c >= 'ﹰ' && c <= '﻿');
    }

    static bool IsHaraka(char c) { return c >= 'ً' && c <= 'ْ'; } // vowel marks: don't break joining

    static int FormCount(char c)
    {
        if (c == Tatweel) return 4;
        int[] f;
        return Forms.TryGetValue(c, out f) ? f[1] : 0;
    }

    // Previous / next real letter, skipping vowel marks.
    static char Neighbor(string s, int i, int step)
    {
        for (int j = i + step; j >= 0 && j < s.Length; j += step)
            if (!IsHaraka(s[j])) return s[j];
        return '\0';
    }

    static string Shape(string s)
    {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < s.Length; i++)
        {
            char c = s[i];
            int count = FormCount(c);
            if (count == 0 || c == Tatweel) { sb.Append(c); continue; }

            char prev = Neighbor(s, i, -1);
            bool joinPrev = FormCount(prev) == 4 && count >= 2;

            // lam-alef ligature
            if (c == Lam)
            {
                int k = i + 1;
                while (k < s.Length && IsHaraka(s[k])) k++;
                int lig;
                if (k < s.Length && LamAlef.TryGetValue(s[k], out lig))
                {
                    sb.Append((char)(lig + (joinPrev ? 1 : 0)));
                    for (int h = i + 1; h < k; h++) sb.Append(s[h]); // keep vowel marks
                    i = k;
                    continue;
                }
            }

            char next = Neighbor(s, i, +1);
            bool joinNext = count == 4 && FormCount(next) >= 2;
            int iso = Forms[c][0];
            int form;
            if (joinPrev && joinNext) form = iso + 3;      // medial
            else if (joinPrev) form = iso + 1;             // final
            else if (joinNext) form = iso + 2;             // initial
            else form = iso;                               // isolated
            sb.Append((char)form);
        }
        return sb.ToString();
    }

    // 1 = right-to-left (Arabic), -1 = left-to-right (English/numbers), 0 = neutral (space, punctuation)
    static int Dir(char c)
    {
        if (IsArabic(c) && !(c >= '٠' && c <= '٩')) return 1;
        if (char.IsLetterOrDigit(c)) return -1;
        return 0;
    }

    static string Reorder(string s)
    {
        int n = s.Length;
        int[] dir = new int[n];
        int baseDir = 0;
        for (int i = 0; i < n; i++)
        {
            dir[i] = Dir(s[i]);
            if (baseDir == 0 && dir[i] != 0) baseDir = dir[i];
        }
        if (baseDir == 0) baseDir = 1;

        // Neutrals take the direction of their neighbours if both agree, else the line's direction.
        for (int i = 0; i < n; i++)
        {
            if (dir[i] != 0) continue;
            int before = 0, after = 0;
            for (int j = i - 1; j >= 0 && before == 0; j--) before = Dir(s[j]);
            for (int j = i + 1; j < n && after == 0; j++) after = Dir(s[j]);
            dir[i] = (before == after && before != 0) ? before : baseDir;
        }

        // Split into runs of the same direction.
        List<string> runs = new List<string>();
        int start = 0;
        for (int i = 1; i <= n; i++)
        {
            if (i == n || dir[i] != dir[start])
            {
                string run = s.Substring(start, i - start);
                if (dir[start] == 1) run = ReverseRtl(run);
                runs.Add(run);
                start = i;
            }
        }
        if (baseDir == 1) runs.Reverse();
        return string.Concat(runs.ToArray());
    }

    static string ReverseRtl(string run)
    {
        char[] a = run.ToCharArray();
        System.Array.Reverse(a);
        for (int i = 0; i < a.Length; i++)
        {
            switch (a[i]) // brackets point the other way in RTL
            {
                case '(': a[i] = ')'; break;
                case ')': a[i] = '('; break;
                case '[': a[i] = ']'; break;
                case ']': a[i] = '['; break;
            }
        }
        return new string(a);
    }
}
