using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.UI;

// MINI QUIZ: 10 quick questions on the round's words. 7/10 or more = enter the match,
// less = back to the Mission screen.
// HOW TO USE: in the "MiniQuiz" scene, create an empty GameObject named "MiniQuizScreen"
// and attach this script to it.
public class MiniQuizScreen : MonoBehaviour
{
    List<Question> questions;
    int current;
    int score;
    bool answered;
    readonly List<WordEntry> rightWords = new List<WordEntry>();
    readonly List<WordEntry> wrongWords = new List<WordEntry>();

    Transform root;
    Text progressLabel, scoreLabel, instructionLabel, promptLabel, feedbackLabel;
    Image picture;
    Button listenButton;
    readonly Button[] optionButtons = new Button[4];
    GameObject quizGroup;

    void Start()
    {
        Application.targetFrameRate = 30;
        WordDatabase.Load();
        GameSession.PrepareRound(); // does nothing if Mission already prepared it

        questions = QuestionGenerator.MakeQuiz(GameSession.ReviewWords, GameSession.NewWords, GameSession.QuizQuestions);
        BuildUI();
        ShowQuestion(0);
    }

    int PassScore { get { return GameSession.PassScore(questions.Count); } }

    void BuildUI()
    {
        Canvas canvas = UIFactory.CreateCanvas("QuizCanvas");
        root = canvas.transform;
        UIFactory.Panel(root, "Background", Vector2.zero, Vector2.one, UIFactory.Background, false);
        quizGroup = UIFactory.Box(root, "Quiz", Vector2.zero, Vector2.one).gameObject;
        Transform q = quizGroup.transform;

        // ---- Header ----
        Text title = UIFactory.Label(q, "Title", "MINI QUIZ", 36, UIFactory.Accent, TextAnchor.MiddleLeft, true);
        UIFactory.Anchor(title, 0.03f, 0.9f, 0.3f, 0.99f);
        progressLabel = UIFactory.Label(q, "Progress", "", 32, UIFactory.Light, TextAnchor.MiddleCenter, true);
        UIFactory.Anchor(progressLabel, 0.3f, 0.92f, 0.7f, 0.99f);
        Text rule = UIFactory.Label(q, "Rule", "لازم " + PassScore + " من " + questions.Count + " عشان تدخل المعركة", 24, UIFactory.Accent);
        UIFactory.Anchor(rule, 0.3f, 0.875f, 0.7f, 0.93f);
        scoreLabel = UIFactory.Label(q, "Score", "", 32, UIFactory.Light, TextAnchor.MiddleRight, true);
        UIFactory.Anchor(scoreLabel, 0.7f, 0.9f, 0.97f, 0.99f);

        // ---- Question card ----
        Image card = UIFactory.Panel(q, "QuestionCard", new Vector2(0.04f, 0.43f), new Vector2(0.96f, 0.86f), UIFactory.Card);
        instructionLabel = UIFactory.Label(card.transform, "Instruction", "", 26, UIFactory.Gray);
        UIFactory.Anchor(instructionLabel, 0.02f, 0.82f, 0.98f, 0.98f);
        promptLabel = UIFactory.Label(card.transform, "Prompt", "", 72, UIFactory.Dark, TextAnchor.MiddleCenter, true);
        UIFactory.Anchor(promptLabel, 0.04f, 0.06f, 0.78f, 0.82f);
        picture = UIFactory.Picture(card.transform, "Picture", new Vector2(0.3f, 0.04f), new Vector2(0.55f, 0.82f));
        listenButton = UIFactory.MakeButton(card.transform, "Listen", "Listen  اسمع", 28, UIFactory.Blue,
            () => WordSpeaker.Instance.Speak(questions[current].target));
        UIFactory.Anchor(listenButton, 0.79f, 0.08f, 0.97f, 0.3f);
        feedbackLabel = UIFactory.Label(card.transform, "Feedback", "", 34, UIFactory.Green, TextAnchor.MiddleCenter, true);
        UIFactory.Anchor(feedbackLabel, 0.6f, 0.4f, 0.99f, 0.8f);

        // ---- 4 answers (2 x 2) ----
        for (int i = 0; i < 4; i++)
        {
            int captured = i; // each button needs its own copy of i
            Button b = UIFactory.MakeButton(q, "Option" + i, "", 40, UIFactory.Blue, () => Answer(captured));
            float x = (i % 2) * 0.47f;
            float y = (i < 2) ? 0.22f : 0.03f;
            UIFactory.Anchor(b, 0.04f + x, y, 0.49f + x, y + 0.17f);
            optionButtons[i] = b;
        }
    }

    void ShowQuestion(int i)
    {
        current = i;
        answered = false;
        Question q = questions[i];

        UIFactory.SetText(progressLabel, "Question " + (i + 1) + " / " + questions.Count);
        UIFactory.SetText(scoreLabel, "Score " + score);
        UIFactory.SetText(instructionLabel, q.instruction);
        UIFactory.SetText(promptLabel, q.prompt);
        promptLabel.fontSize = q.type == QuestionType.FillBlank ? 46 : 72;
        promptLabel.resizeTextMaxSize = promptLabel.fontSize;
        UIFactory.SetText(feedbackLabel, "");

        Sprite s = q.showImage ? WordDatabase.GetImage(q.target) : null;
        picture.sprite = s;
        picture.enabled = s != null;
        listenButton.gameObject.SetActive(q.playAudio);
        if (q.playAudio) WordSpeaker.Instance.Speak(q.target);

        for (int k = 0; k < optionButtons.Length; k++)
        {
            Button b = optionButtons[k];
            bool used = k < q.options.Count;
            b.gameObject.SetActive(used);
            if (!used) continue;
            b.interactable = true;
            b.GetComponent<Image>().color = UIFactory.Blue;
            UIFactory.SetText(UIFactory.ButtonLabel(b), q.options[k]);
        }
    }

    void Answer(int option)
    {
        if (answered) return;
        answered = true;
        Question q = questions[current];
        bool correct = q.Check(option);
        ProgressManager.RecordAnswer(q.target.id, correct);

        if (correct) { score++; rightWords.Add(q.target); }
        else wrongWords.Add(q.target);

        // Colors: correct answer green, wrong choice red, the rest gray.
        for (int k = 0; k < q.options.Count; k++)
        {
            Image img = optionButtons[k].GetComponent<Image>();
            if (k == q.correctIndex) img.color = UIFactory.Green;
            else if (k == option) img.color = UIFactory.Red;
            else img.color = UIFactory.Gray;
        }
        feedbackLabel.color = correct ? UIFactory.Green : UIFactory.Red;
        UIFactory.SetText(feedbackLabel, correct ? "Correct!  صح" : "Wrong!  غلط");
        UIFactory.SetText(scoreLabel, "Score " + score);

        // After the answer, show the word + meaning so the player learns from mistakes.
        if (!correct || q.type == QuestionType.FillBlank || q.type == QuestionType.Audio || q.type == QuestionType.Image)
        {
            UIFactory.SetText(promptLabel, q.target.word);
            promptLabel.fontSize = 72;
            promptLabel.resizeTextMaxSize = 72;
            picture.enabled = false;
        }
        WordSpeaker.Instance.Speak(q.target);

        StartCoroutine(NextAfter(correct ? 1.2f : 2.2f));
    }

    IEnumerator NextAfter(float seconds)
    {
        yield return new WaitForSeconds(seconds);
        if (current + 1 < questions.Count) ShowQuestion(current + 1);
        else ShowResult();
    }

    void ShowResult()
    {
        ProgressManager.Save();
        quizGroup.SetActive(false);
        bool passed = score >= PassScore;
        GameSession.QuizPassed = passed;

        Image panel = UIFactory.Panel(root, "ResultPanel", new Vector2(0.12f, 0.06f), new Vector2(0.88f, 0.94f), UIFactory.Card);
        Transform p = panel.transform;

        Text head = UIFactory.Label(p, "Head", passed ? "PASSED!  نجحت" : "NOT YET  لسه", 56,
                                    passed ? UIFactory.Green : UIFactory.Red, TextAnchor.MiddleCenter, true);
        UIFactory.Anchor(head, 0.03f, 0.82f, 0.97f, 0.97f);
        Text sc = UIFactory.Label(p, "Score", "Score: " + score + " / " + questions.Count, 40, UIFactory.Dark, TextAnchor.MiddleCenter, true);
        UIFactory.Anchor(sc, 0.03f, 0.72f, 0.97f, 0.83f);

        string info;
        if (wrongWords.Count == 0) info = "Perfect! You know all the words.";
        else
        {
            info = "Words to practice:";
            foreach (WordEntry w in wrongWords) info += "\n" + w.word + "  =  " + w.arabic;
        }
        Text list = UIFactory.Label(p, "Words", info, 30, UIFactory.Dark);
        UIFactory.Anchor(list, 0.05f, 0.27f, 0.95f, 0.71f);

        if (passed)
        {
            bool matchReady = Application.CanStreamedLevelBeLoaded(SceneNames.Match);
            if (matchReady)
            {
                Button go = UIFactory.MakeButton(p, "EnterMatch", "Enter the Match  >", 36, UIFactory.Green,
                    () => SceneManager.LoadScene(SceneNames.Match));
                UIFactory.Anchor(go, 0.25f, 0.05f, 0.75f, 0.22f);
            }
            else
            {
                // Phase 1 only: there is no match yet. This button finishes the round so you can
                // test the next rounds and the "missed words come back" feature.
                Text note = UIFactory.Label(p, "Note", "The 3D match comes in Phase 2", 24, UIFactory.Gray);
                UIFactory.Anchor(note, 0.05f, 0.2f, 0.95f, 0.27f);
                Button test = UIFactory.MakeButton(p, "TestFinish", "Test: finish round  >", 30, UIFactory.Green, FinishRoundForTest);
                UIFactory.Anchor(test, 0.52f, 0.04f, 0.95f, 0.19f);
                Button back = UIFactory.MakeButton(p, "Back", "Back to words", 30, UIFactory.Blue, BackToMission);
                UIFactory.Anchor(back, 0.05f, 0.04f, 0.48f, 0.19f);
            }
        }
        else
        {
            Text need = UIFactory.Label(p, "Need", "You need " + PassScore + " / " + questions.Count + ". Study the words again!", 26, UIFactory.Gray);
            UIFactory.Anchor(need, 0.05f, 0.2f, 0.95f, 0.27f);
            Button back = UIFactory.MakeButton(p, "Back", "Back to the Mission  <", 34, UIFactory.Accent, BackToMission);
            UIFactory.Anchor(back, 0.22f, 0.04f, 0.78f, 0.19f);
        }
    }

    void BackToMission()
    {
        SceneManager.LoadScene(SceneNames.Mission);
    }

    void FinishRoundForTest()
    {
        List<string> learned = new List<string>();
        List<string> missed = new List<string>();
        foreach (WordEntry w in rightWords) learned.Add(w.id);
        foreach (WordEntry w in wrongWords) missed.Add(w.id);
        ProgressManager.CompleteRound(learned, missed);
        WordDatabase.ClearMediaCache();
        SceneManager.LoadScene(SceneNames.Mission);
    }

    void Update()
    {
        if (Input.GetKeyDown(KeyCode.Escape)) BackToMission(); // Android back button
    }
}
