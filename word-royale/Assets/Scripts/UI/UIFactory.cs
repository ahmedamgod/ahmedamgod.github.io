using System;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

// Builds UI from code, so you don't have to create and drag dozens of objects by hand.
// Every screen script calls these helpers in its Start().
public static class UIFactory
{
    // Colors used by all screens (change them here to restyle the whole game).
    public static readonly Color Background = new Color32(0x1B, 0x26, 0x3B, 0xFF);
    public static readonly Color Card = new Color32(0xFF, 0xFF, 0xFF, 0xFF);
    public static readonly Color Dark = new Color32(0x21, 0x21, 0x21, 0xFF);
    public static readonly Color Light = new Color32(0xF5, 0xF5, 0xF5, 0xFF);
    public static readonly Color Accent = new Color32(0xFF, 0xB3, 0x00, 0xFF);
    public static readonly Color Blue = new Color32(0x1E, 0x88, 0xE5, 0xFF);
    public static readonly Color Green = new Color32(0x43, 0xA0, 0x47, 0xFF);
    public static readonly Color Red = new Color32(0xE5, 0x39, 0x35, 0xFF);
    public static readonly Color Gray = new Color32(0x9E, 0x9E, 0x9E, 0xFF);

    static Font regular, bold;
    static Sprite rounded;

    public static Font RegularFont
    {
        get
        {
            if (regular == null) regular = Resources.Load<Font>("Fonts/Amiri-Regular");
            if (regular == null) regular = Resources.GetBuiltinResource<Font>("Arial.ttf");
            return regular;
        }
    }

    public static Font BoldFont
    {
        get
        {
            if (bold == null) bold = Resources.Load<Font>("Fonts/Amiri-Bold");
            return bold != null ? bold : RegularFont;
        }
    }

    // A white rounded-rectangle picture made in code (used by panels and buttons).
    public static Sprite Rounded
    {
        get
        {
            if (rounded != null) return rounded;
            const int size = 48, r = 18;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            tex.wrapMode = TextureWrapMode.Clamp;
            for (int y = 0; y < size; y++)
                for (int x = 0; x < size; x++)
                {
                    float dx = Mathf.Max(0, Mathf.Max(r - x - 0.5f, x + 0.5f - (size - r)));
                    float dy = Mathf.Max(0, Mathf.Max(r - y - 0.5f, y + 0.5f - (size - r)));
                    float a = Mathf.Clamp01(r - Mathf.Sqrt(dx * dx + dy * dy) + 0.5f);
                    tex.SetPixel(x, y, new Color(1, 1, 1, a));
                }
            tex.Apply();
            rounded = Sprite.Create(tex, new Rect(0, 0, size, size), new Vector2(0.5f, 0.5f), 100,
                                    0, SpriteMeshType.FullRect, new Vector4(r, r, r, r));
            return rounded;
        }
    }

    // Canvas that scales to any phone screen (designed for 1280 x 720 landscape).
    public static Canvas CreateCanvas(string name)
    {
        EnsureCamera();
        EnsureEventSystem();
        GameObject go = new GameObject(name, typeof(RectTransform));
        Canvas canvas = go.AddComponent<Canvas>();
        canvas.renderMode = RenderMode.ScreenSpaceOverlay;
        CanvasScaler scaler = go.AddComponent<CanvasScaler>();
        scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
        scaler.referenceResolution = new Vector2(1280, 720);
        scaler.matchWidthOrHeight = 0.5f;
        go.AddComponent<GraphicRaycaster>();
        return canvas;
    }

    static void EnsureCamera()
    {
        if (Camera.main != null) return;
        GameObject cam = new GameObject("Main Camera");
        cam.tag = "MainCamera";
        Camera c = cam.AddComponent<Camera>();
        c.clearFlags = CameraClearFlags.SolidColor;
        c.backgroundColor = Background;
        cam.AddComponent<AudioListener>();
    }

    static void EnsureEventSystem()
    {
        if (UnityEngine.Object.FindObjectOfType<EventSystem>() != null) return;
        new GameObject("EventSystem", typeof(EventSystem), typeof(StandaloneInputModule));
    }

    // An empty rectangle. Anchors are 0..1 of the parent: (0,0) = bottom-left, (1,1) = top-right.
    public static RectTransform Box(Transform parent, string name, Vector2 anchorMin, Vector2 anchorMax)
    {
        GameObject go = new GameObject(name, typeof(RectTransform));
        go.transform.SetParent(parent, false);
        RectTransform rt = (RectTransform)go.transform;
        rt.anchorMin = anchorMin;
        rt.anchorMax = anchorMax;
        rt.offsetMin = Vector2.zero;
        rt.offsetMax = Vector2.zero;
        return rt;
    }

    public static Image Panel(Transform parent, string name, Vector2 anchorMin, Vector2 anchorMax, Color color, bool roundedCorners = true)
    {
        RectTransform rt = Box(parent, name, anchorMin, anchorMax);
        Image img = rt.gameObject.AddComponent<Image>();
        img.color = color;
        if (roundedCorners)
        {
            img.sprite = Rounded;
            img.type = Image.Type.Sliced;
        }
        return img;
    }

    public static Text Label(Transform parent, string name, string text, int size, Color color,
                             TextAnchor align = TextAnchor.MiddleCenter, bool isBold = false)
    {
        RectTransform rt = Box(parent, name, Vector2.zero, Vector2.one);
        Text t = rt.gameObject.AddComponent<Text>();
        t.font = isBold ? BoldFont : RegularFont;
        t.fontSize = size;
        t.color = color;
        t.alignment = align;
        t.horizontalOverflow = HorizontalWrapMode.Wrap;
        t.verticalOverflow = VerticalWrapMode.Overflow;
        t.resizeTextForBestFit = true;   // shrink long texts so they fit
        t.resizeTextMinSize = 12;
        t.resizeTextMaxSize = size;
        t.raycastTarget = false;
        SetText(t, text);
        return t;
    }

    // Always use this to change text: it fixes Arabic automatically.
    public static void SetText(Text t, string text)
    {
        t.text = ArabicFixer.Fix(text ?? "");
    }

    public static Button MakeButton(Transform parent, string name, string text, int size, Color color, Action onClick)
    {
        Image bg = Panel(parent, name, Vector2.zero, Vector2.one, color);
        Button b = bg.gameObject.AddComponent<Button>();
        ColorBlock cb = b.colors;
        cb.pressedColor = new Color(0.8f, 0.8f, 0.8f, 1);
        cb.disabledColor = new Color(0.6f, 0.6f, 0.6f, 0.5f);
        b.colors = cb;
        Text label = Label(bg.transform, "Text", text, size, Color.white, TextAnchor.MiddleCenter, true);
        RectTransform lr = (RectTransform)label.transform;
        lr.offsetMin = new Vector2(10, 4);
        lr.offsetMax = new Vector2(-10, -4);
        if (onClick != null) b.onClick.AddListener(() => onClick());
        return b;
    }

    public static Text ButtonLabel(Button b) { return b.GetComponentInChildren<Text>(); }

    public static Image Picture(Transform parent, string name, Vector2 anchorMin, Vector2 anchorMax)
    {
        RectTransform rt = Box(parent, name, anchorMin, anchorMax);
        Image img = rt.gameObject.AddComponent<Image>();
        img.preserveAspect = true;
        img.raycastTarget = false;
        return img;
    }

    // Set where an element sits inside its parent, in 0..1 (0,0 = bottom-left, 1,1 = top-right).
    public static RectTransform Anchor(Component c, float xMin, float yMin, float xMax, float yMax)
    {
        RectTransform rt = (RectTransform)c.transform;
        rt.anchorMin = new Vector2(xMin, yMin);
        rt.anchorMax = new Vector2(xMax, yMax);
        rt.offsetMin = Vector2.zero;
        rt.offsetMax = Vector2.zero;
        return rt;
    }

    // Place a rectangle by anchors and then make it a bit smaller (padding in pixels).
    public static RectTransform Pad(RectTransform rt, float left, float bottom, float right, float top)
    {
        rt.offsetMin = new Vector2(left, bottom);
        rt.offsetMax = new Vector2(-right, -top);
        return rt;
    }
}
