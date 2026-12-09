using System.Collections.Generic;

public enum QuestionType
{
    Meaning,     // English word shown -> choose the Arabic meaning
    Reverse,     // Arabic meaning shown -> choose the English word
    Audio,       // listen -> choose the English word
    Image,       // picture shown -> choose the English word
    FillBlank,   // sentence with a missing word -> choose the word
    Spelling     // type the word (boss round, Phase 4)
}

public class Question
{
    public QuestionType type;
    public WordEntry target;            // the word being tested
    public string prompt;               // big text at the top
    public string instruction;          // small help text
    public List<string> options = new List<string>();
    public int correctIndex;
    public bool showImage;
    public bool playAudio;

    public bool IsTyping { get { return type == QuestionType.Spelling; } }

    public bool Check(int optionIndex) { return optionIndex == correctIndex; }

    public bool CheckTyped(string typed)
    {
        return typed != null && typed.Trim().ToLowerInvariant() == target.word.ToLowerInvariant();
    }

    public string CorrectText { get { return IsTyping ? target.word : options[correctIndex]; } }
}
