using System;
using System.Collections.Generic;

// One word from Resources/Data/words.json.
// The field names here MUST match the names in the JSON file.
[Serializable]
public class WordEntry
{
    public string id;         // unique key, e.g. "L1_red"
    public string word;       // English word, e.g. "red"
    public string arabic;     // Arabic meaning, e.g. "أحمر"
    public string sentence;   // short example that contains the word
    public string imagePath;  // inside Assets/Resources, WITHOUT extension: "WordImages/red"
    public string audioPath;  // inside Assets/Resources, WITHOUT extension: "WordAudio/red" (optional)
    public string category;   // colors, numbers, animals, food ...
    public int level;         // 1, 2, 3 ...
    public int round;         // 1..5
}

// JsonUtility cannot read a bare array, so the JSON file is { "words": [ ... ] }.
[Serializable]
public class WordList
{
    public List<WordEntry> words = new List<WordEntry>();
}
