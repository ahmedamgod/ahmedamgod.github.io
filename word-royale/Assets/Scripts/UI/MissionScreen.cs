using System.Collections;
using System.Text.RegularExpressions;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.UI;

// MISSION screen: shows this round's words as flashcards.
// HOW TO USE: in the "Mission" scene, create an empty GameObject named "MissionScreen"
// and attach this script to it. The script builds the whole screen when you press Play.
public class MissionScreen : MonoBehaviour
{
    int index;
    bool showBack;           // false = front of the card, true = meaning side
    bool flipping;
    bool[] seen;
    Vector2 pressPos;
    bool pressed;

    RectTransform card;
    Text levelLabel, counterLabel, badgeLabel, wordLabel, arabicLabel, sentenceLabel, hintLabel, seenLabel;
    Image picture, badge;
    Button prevButton, nextButton, flipButton, quizButton;

    void Start()
    {
        Application.targetFrameRate = 30;  // smooth enough, saves battery on old phones
        Screen.sleepTimeout = SleepTimeout.NeverSleep;
        WordDatabase.Load();
        GameSession.PrepareRound();
        WordSpeaker speaker = WordSpeaker.Instance; // starts Text-to-Speech early

        seen = new bool[GameSession.RoundWords.Count];
        BuildUI();
        ShowCard(0);
    }

    void BuildUI()
    {
        Canvas canvas = UIFactory.CreateCanvas("MissionCanvas");
        Transform root = canvas.transform;
        UIFactory.Panel(root, "Background", Vector2.zero, Vector2.one, UIFactory.Background, false);

        // ---- Header ----
        levelLabel = UIFactory.Label(root, "Level", "", 30, UIFactory.Accent, TextAnchor.MiddleLeft, true);
        UIFactory.Anchor(levelLabel, 0.02f, 0.89f, 0.3f, 0.99f);
        string title = GameSession.IsBossRound ? "BOSS ROUND: review all the level's words" : "MISSION: memorize these words";
        Text titleLabel = UIFactory.Label(root, "Title", title, 34, UIFactory.Light, TextAnchor.MiddleCenter, true);
        UIFactory.Anchor(titleLabel, 0.25f, 0.92f, 0.75f, 0.99f);
        Text arabicTitle = UIFactory.Label(root, "TitleAr", "احفظ الكلمات دي قبل المعركة", 26, UIFactory.Accent);
        UIFactory.Anchor(arabicTitle, 0.25f, 0.87f, 0.75f, 0.93f);
        counterLabel = UIFactory.Label(root, "Counter", "", 32, UIFactory.Light, TextAnchor.MiddleRight, true);
        UIFactory.Anchor(counterLabel, 0.75f, 0.89f, 0.98f, 0.99f);

        // ---- Card ----
        Image cardImg = UIFactory.Panel(root, "Card", new Vector2(0.11f, 0.19f), new Vector2(0.89f, 0.86f), UIFactory.Card);
        card = cardImg.rectTransform;
        Button cardButton = cardImg.gameObject.AddComponent<Button>();
        cardButton.transition = Selectable.Transition.None;
        cardButton.onClick.AddListener(CardTapped);

        picture = UIFactory.Picture(card, "Picture", new Vector2(0.03f, 0.08f), new Vector2(0.42f, 0.86f));

        badge = UIFactory.Panel(card, "Badge", new Vector2(0.02f, 0.87f), new Vector2(0.22f, 0.97f), UIFactory.Blue);
        badge.raycastTarget = false;
        badgeLabel = UIFactory.Label(badge.transform, "Text", "", 22, Color.white, TextAnchor.MiddleCenter, true);

        wordLabel = UIFactory.Label(card, "Word", "", 96, UIFactory.Dark, TextAnchor.MiddleCenter, true);
        UIFactory.Anchor(wordLabel, 0.44f, 0.64f, 0.98f, 0.95f);

        Button listen = UIFactory.MakeButton(card, "Listen", "Listen  اسمع", 28, UIFactory.Blue,
            () => WordSpeaker.Instance.Speak(Current));
        UIFactory.Anchor(listen, 0.56f, 0.5f, 0.86f, 0.62f);

        arabicLabel = UIFactory.Label(card, "Arabic", "", 64, new Color32(0xBF, 0x36, 0x0C, 0xFF), TextAnchor.MiddleCenter, true);
        UIFactory.Anchor(arabicLabel, 0.44f, 0.27f, 0.98f, 0.48f);

        sentenceLabel = UIFactory.Label(card, "Sentence", "", 32, UIFactory.Dark);
        UIFactory.Anchor(sentenceLabel, 0.44f, 0.04f, 0.98f, 0.26f);

        hintLabel = UIFactory.Label(card, "Hint", "Tap the card to see the meaning\nدوس على الكارت عشان تشوف المعنى", 28, UIFactory.Gray);
        UIFactory.Anchor(hintLabel, 0.44f, 0.06f, 0.98f, 0.46f);

        // ---- Arrows ----
        prevButton = UIFactory.MakeButton(root, "Prev", "<", 60, UIFactory.Blue, () => Move(-1));
        UIFactory.Anchor(prevButton, 0.015f, 0.43f, 0.095f, 0.62f);
        nextButton = UIFactory.MakeButton(root, "Next", ">", 60, UIFactory.Blue, () => Move(+1));
        UIFactory.Anchor(nextButton, 0.905f, 0.43f, 0.985f, 0.62f);

        // ---- Bottom bar ----
        seenLabel = UIFactory.Label(root, "Seen", "", 26, UIFactory.Light, TextAnchor.MiddleLeft);
        UIFactory.Anchor(seenLabel, 0.03f, 0.03f, 0.33f, 0.16f);
        flipButton = UIFactory.MakeButton(root, "Flip", "Flip  اقلب", 32, UIFactory.Accent, Flip);
        UIFactory.Anchor(flipButton, 0.38f, 0.035f, 0.6f, 0.155f);
        quizButton = UIFactory.MakeButton(root, "StartQuiz", "Start Quiz  >", 32, UIFactory.Green, StartQuiz);
        UIFactory.Anchor(quizButton, 0.68f, 0.035f, 0.97f, 0.155f);
    }

    WordEntry Current { get { return GameSession.RoundWords[index]; } }

    void ShowCard(int i)
    {
        int count = GameSession.RoundWords.Count;
        if (count == 0) return;
        index = Mathf.Clamp(i, 0, count - 1);
        seen[index] = true;
        showBack = false;
        WordEntry w = Current;

        UIFactory.SetText(levelLabel, "LEVEL " + GameSession.Level + "  -  ROUND " + GameSession.Round);
        UIFactory.SetText(counterLabel, (index + 1) + " / " + count);
        UIFactory.SetText(wordLabel, w.word);
        UIFactory.SetText(arabicLabel, w.arabic);
        sentenceLabel.text = Highlight(w.sentence, w.word);

        bool review = GameSession.IsReview(w);
        badge.color = review ? UIFactory.Red : UIFactory.Blue;
        UIFactory.SetText(badgeLabel, review ? "REVIEW" : (string.IsNullOrEmpty(w.category) ? "NEW" : w.category.ToUpper()));

        Sprite s = WordDatabase.GetImage(w);
        picture.sprite = s;
        picture.enabled = s != null;

        ApplySide();
        prevButton.interactable = index > 0;
        nextButton.interactable = index < count - 1;

        int seenCount = 0;
        foreach (bool b in seen) if (b) seenCount++;
        UIFactory.SetText(seenLabel, "Seen " + seenCount + " / " + count);
        bool allSeen = seenCount == count;
        quizButton.interactable = allSeen;
        UIFactory.SetText(UIFactory.ButtonLabel(quizButton), allSeen ? "Start Quiz  >" : "See all words first");

        CancelInvoke("SayCurrent");
        Invoke("SayCurrent", 0.3f);
    }

    void SayCurrent() { WordSpeaker.Instance.Speak(Current); }

    void ApplySide()
    {
        arabicLabel.gameObject.SetActive(showBack);
        sentenceLabel.gameObject.SetActive(showBack);
        hintLabel.gameObject.SetActive(!showBack);
    }

    // Makes the word bold and blue inside the sentence.
    static string Highlight(string sentence, string word)
    {
        if (string.IsNullOrEmpty(sentence)) return "";
        return Regex.Replace(sentence, "\\b" + Regex.Escape(word) + "\\b",
            m => "<b><color=#1E88E5>" + m.Value + "</color></b>", RegexOptions.IgnoreCase);
    }

    void Move(int step)
    {
        int target = index + step;
        if (target < 0 || target >= GameSession.RoundWords.Count || flipping) return;
        ShowCard(target);
    }

    // A swipe that starts and ends on the card is also a "click": don't flip then.
    void CardTapped()
    {
        Vector2 d = (Vector2)Input.mousePosition - pressPos;
        if (d.magnitude < Screen.width * 0.04f) Flip();
    }

    void Flip()
    {
        if (!flipping) StartCoroutine(FlipAnimation());
    }

    IEnumerator FlipAnimation()
    {
        flipping = true;
        const float half = 0.12f;
        for (float t = 0; t < half; t += Time.unscaledDeltaTime)
        {
            card.localScale = new Vector3(1 - t / half, 1, 1);
            yield return null;
        }
        showBack = !showBack;
        ApplySide();
        for (float t = 0; t < half; t += Time.unscaledDeltaTime)
        {
            card.localScale = new Vector3(t / half, 1, 1);
            yield return null;
        }
        card.localScale = Vector3.one;
        flipping = false;
    }

    void StartQuiz()
    {
        ProgressManager.Save();
        SceneManager.LoadScene(SceneNames.MiniQuiz);
    }

    void Update()
    {
        // Swipe left / right to change card (mouse in the Editor, finger on the phone).
        if (Input.GetMouseButtonDown(0)) { pressPos = Input.mousePosition; pressed = true; }
        if (Input.GetMouseButtonUp(0) && pressed)
        {
            pressed = false;
            Vector2 d = (Vector2)Input.mousePosition - pressPos;
            float minSwipe = Screen.width * 0.08f;
            if (Mathf.Abs(d.x) > minSwipe && Mathf.Abs(d.x) > Mathf.Abs(d.y) * 1.5f) Move(d.x < 0 ? +1 : -1);
        }
        if (Input.GetKeyDown(KeyCode.RightArrow)) Move(+1);
        if (Input.GetKeyDown(KeyCode.LeftArrow)) Move(-1);
        if (Input.GetKeyDown(KeyCode.Space)) Flip();
        if (Input.GetKeyDown(KeyCode.Escape)) Application.Quit(); // Android back button
    }
}
