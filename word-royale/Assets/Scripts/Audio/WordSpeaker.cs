using UnityEngine;

// Says a word out loud.
// 1) If an audio file exists (Resources/<audioPath>), it plays that.
// 2) Otherwise, on Android, it uses the phone's own Text-to-Speech (works on Android 4.4 KitKat).
// In the Unity Editor without audio files there is no sound (that's normal); audio questions
// are then replaced by other question types.
// You don't attach this script to anything: WordSpeaker.Instance creates it by itself.
public class WordSpeaker : MonoBehaviour
{
    static WordSpeaker instance;
    AudioSource source;

    public static WordSpeaker Instance
    {
        get
        {
            if (instance == null)
            {
                GameObject go = new GameObject("WordSpeaker");
                instance = go.AddComponent<WordSpeaker>();
                DontDestroyOnLoad(go);
            }
            return instance;
        }
    }

#if UNITY_ANDROID && !UNITY_EDITOR
    AndroidJavaObject tts;
    AndroidJavaObject emptyParams;
    volatile int initStatus = 1;  // 1 = waiting, 0 = success, -1 = error (Android's own codes)
    bool languageSet;
    bool ttsReady;

    // Android calls onInit when Text-to-Speech is ready.
    class InitListener : AndroidJavaProxy
    {
        readonly WordSpeaker owner;
        public InitListener(WordSpeaker owner) : base("android.speech.tts.TextToSpeech$OnInitListener") { this.owner = owner; }
        public void onInit(int status) { owner.initStatus = status; }
    }

    void StartTts()
    {
        try
        {
            AndroidJavaClass player = new AndroidJavaClass("com.unity3d.player.UnityPlayer");
            AndroidJavaObject activity = player.GetStatic<AndroidJavaObject>("currentActivity");
            tts = new AndroidJavaObject("android.speech.tts.TextToSpeech", activity, new InitListener(this));
            emptyParams = new AndroidJavaObject("java.util.HashMap");
        }
        catch (System.Exception e)
        {
            Debug.LogWarning("Text-to-Speech not available: " + e.Message);
            initStatus = -1;
        }
    }

    void Update()
    {
        if (languageSet || initStatus == 1) return;
        languageSet = true;
        if (initStatus != 0) { Debug.LogWarning("Text-to-Speech failed to start"); return; }
        AndroidJavaObject us = new AndroidJavaObject("java.util.Locale", "en", "US");
        int result = tts.Call<int>("setLanguage", us);
        if (result < 0) // -1 = language data missing, -2 = not supported
        {
            AndroidJavaObject uk = new AndroidJavaObject("java.util.Locale", "en", "GB");
            result = tts.Call<int>("setLanguage", uk);
        }
        ttsReady = result >= 0;
        if (ttsReady) tts.Call<int>("setSpeechRate", 0.8f); // a bit slower for learning
        else Debug.LogWarning("English voice not installed. Settings > Language & input > Text-to-speech output");
    }

    bool TtsAvailable { get { return ttsReady || initStatus == 1; } }

    void SpeakTts(string text)
    {
        if (!ttsReady) return;
        // speak(text, QUEUE_FLUSH = 0, params): the old form that works from Android 4.4 up to 16.
        tts.Call<int>("speak", text, 0, emptyParams);
    }

    void OnDestroy()
    {
        if (tts != null) { tts.Call<int>("stop"); tts.Call("shutdown"); }
    }
#else
    void StartTts() { }
    bool TtsAvailable { get { return false; } }
    void SpeakTts(string text) { Debug.Log("[Speak] " + text + "  (sound plays on the phone)"); }
#endif

    void Awake()
    {
        if (instance != null && instance != this) { Destroy(gameObject); return; }
        instance = this;
        source = gameObject.AddComponent<AudioSource>();
        source.playOnAwake = false;
        StartTts();
    }

    public bool CanSpeak(WordEntry w)
    {
        return WordDatabase.GetAudio(w) != null || TtsAvailable;
    }

    public void Speak(WordEntry w)
    {
        if (w == null) return;
        AudioClip clip = WordDatabase.GetAudio(w);
        if (clip != null)
        {
            source.Stop();
            source.clip = clip;
            source.Play();
        }
        else
        {
            SpeakTts(w.word);
        }
    }

    public void SpeakText(string text) { SpeakTts(text); }
}
