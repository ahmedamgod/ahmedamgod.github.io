package io.github.ahmedamgod.dawarli;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Egyptian-Arabic text helpers and the word lists that turn what Ahmed says into things the on-device AI knows. */
final class Ar {

    private Ar() { }

    /** Lower-case, no tashkeel, one form of alef/ya/ta-marbuta, Western digits, punctuation → spaces. */
    static String norm(String s) {
        if (s == null) return "";
        StringBuilder b = new StringBuilder(s.length());
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c >= 'ً' && c <= 'ْ' || c == 'ـ' || c == 'ٰ') continue;
            if (c == 'أ' || c == 'إ' || c == 'آ' || c == 'ٱ') c = 'ا';
            else if (c == 'ة') c = 'ه';
            else if (c == 'ى' || c == 'ئ') c = 'ي';
            else if (c == 'ؤ') c = 'و';
            else if (c == 'گ') c = 'ج';
            else if (c == 'چ') c = 'ج';
            else if (c >= '٠' && c <= '٩') c = (char) ('0' + (c - '٠'));
            else if (c >= '۰' && c <= '۹') c = (char) ('0' + (c - '۰'));
            else if (c == '٫' || c == '،' || c == '؟' || c == '؛') c = ' ';
            else c = Character.toLowerCase(c);
            if (Character.isLetterOrDigit(c) || c == ':' || c == '.' ) b.append(c);
            else b.append(' ');
        }
        // "7.30" / "7:30" stay together; other dots become spaces
        String r = b.toString().replaceAll("(?<![0-9])[.:]|[.:](?![0-9])", " ");
        return r.replaceAll("\\s+", " ").trim();
    }

    static List<String> tokens(String normalized) {
        ArrayList<String> out = new ArrayList<>();
        for (String t : normalized.split(" ")) if (!t.isEmpty()) out.add(t);
        return out;
    }

    /** The word and the word without common Arabic prefixes (و، ال، بال، لل، ب، ل، ف). */
    static List<String> forms(String t) {
        ArrayList<String> f = new ArrayList<>();
        f.add(t);
        String[] pre = {"وال", "بال", "فال", "كال", "لل", "ال", "و", "ب", "ل", "ف"};
        for (String p : pre) {
            if (t.startsWith(p) && t.length() - p.length() >= 2) {
                String r = t.substring(p.length());
                if (!f.contains(r)) f.add(r);
                if (r.startsWith("ال") && r.length() > 3 && !f.contains(r.substring(2))) f.add(r.substring(2));
            }
        }
        return f;
    }

    // ───────────────────────── concepts: Arabic words → English labels of the on-device model ─────────────────────────

    static final class Concept {
        final String ar;           // first Arabic word, shown in «فهمت»
        final String[] labels;     // lower-case English labels
        boolean document;          // also matches photos with a lot of text in them
        boolean night;             // also matches photos taken at night
        boolean selfie;            // also needs a face
        Concept(String ar, String[] labels) { this.ar = ar; this.labels = labels; }
    }

    /** normalized word (also 2-word phrases) → concept */
    static final HashMap<String, Concept> CONCEPTS = new HashMap<>();
    /** English label → concept, so English words work too */
    static final HashMap<String, Concept> BY_LABEL = new HashMap<>();

    private static Concept c(String arWords, String labels) {
        String[] ls = labels.toLowerCase().split("\\|");
        String[] ws = arWords.split(" *\\| *");
        Concept k = new Concept(ws[0], ls);
        for (String w : ws) {
            String n = norm(w);
            if (!n.isEmpty()) CONCEPTS.put(n, k);
        }
        for (String l : ls) { Concept o = BY_LABEL.get(l); if (o == null || o.labels.length > ls.length) BY_LABEL.put(l, k); }
        return k;
    }

    static {
        c("بحر|بحور|البحر|شط|شطوط|شاطئ|شاطي|بلاج|ساحل|مصيف|موج|امواج|بيتش", "Beach|Sea|Ocean|Coast|Wave|Surfing|Sand|Swimwear|Shore|Bay");
        c("مايه|ميه|مياه|ماء", "Water|Sea|Lake|River|Pool|Swimming|Waterfall|Fountain");
        c("بسين|حمام سباحه|سباحه|عوم|بيسين", "Pool|Swimming|Swimming pool|Water");
        c("نيل|النيل|نهر|كورنيش|ترعه", "River|Lake|Canal|Water|Bridge|Waterfront");
        c("بحيره", "Lake|Water|River");
        c("شلال", "Waterfall|Water|River");
        c("جبل|جبال|تل", "Mountain|Hill|Cliff|Rock|Hiking|Canyon");
        c("صحرا|صحراء|رمل|رمله|كثبان|سفاري", "Desert|Sand|Dune|Camel");
        c("سما|سماء|السما", "Sky|Cloud");
        c("سحاب|سحابه|غيوم|غيم", "Cloud|Sky");
        c("غروب|شروق|المغرب", "Sunset|Sunrise|Dusk|Afterglow|Sky");
        c("شمس", "Sun|Sunset|Sunlight|Sunrise");
        c("قمر", "Moon|Night");
        Concept night = c("ليل|بالليل|باليل|الليل|سهره بالليل", "Night|Darkness|Moon|Midnight");
        night.night = true;
        c("تلج|ثلج", "Snow|Ice|Winter");
        c("مطر|شتا مطر", "Rain|Umbrella|Storm");
        c("شجر|شجره|اشجار|غابه", "Tree|Forest|Jungle|Palm tree|Woodland");
        c("زرع|نبات|نباتات|جنينه|حديقه|زرعه|غيط|خضره|ارض زراعيه|مزرعه", "Plant|Garden|Grass|Lawn|Field|Farm|Leaf|Tree|Park|Houseplant");
        c("بارك|منتزه|حديقه عامه", "Park|Garden|Playground|Grass");
        c("ورد|ورده|وردة|ورود|زهور|زهره|بوكيه", "Flower|Rose|Petal|Bouquet|Plant|Floristry");
        c("حيوان|حيوانات|اليف", "Animal|Pet|Dog|Cat|Bird|Horse|Mammal|Fish|Insect|Cattle|Zoo");
        c("كلب|كلاب|جرو", "Dog|Puppy|Pet");
        c("قطه|قطط|بسه|بسس|قط|قطة", "Cat|Kitten|Pet");
        c("طير|طيور|عصفور|عصافير|حمامه|ببغاء|بغبغان", "Bird|Pigeon|Parrot|Feather");
        c("حصان|خيل|احصنه|خيول", "Horse|Pony");
        c("جمل|ناقه|جمال", "Camel");
        c("بقره|بقر|جاموسه|خروف|خرفان|غنم|ماعز|معزه|عجل", "Cattle|Cow|Sheep|Goat|Livestock|Farm");
        c("سمك|سمكه|اسماك|حوض سمك", "Fish|Seafood|Aquarium");
        c("حشره|حشرات|فراشه|نحل|نحله", "Insect|Butterfly|Bee");
        c("اكل|اكله|اكلات|وجبه|غدا|غداء|عشا|عشاء|فطار|طبق|اطباق|مطعم", "Food|Dish|Cuisine|Meal|Lunch|Dinner|Breakfast|Fast food|Pizza|Cake|Bread|Meat|Rice|Vegetable|Fruit|Dessert|Restaurant|Sandwich|Salad|Soup|Pasta|Burger|Hamburger");
        c("بيتزا", "Pizza");
        c("برجر|برغر|همبرجر|بيرجر", "Hamburger|Cheeseburger|Burger|Fast food|Sandwich");
        c("سندوتش|ساندوتش|سندويتش", "Sandwich|Fast food|Hamburger|Bread");
        c("تورته|كيك|كيكه|جاتوه", "Cake|Birthday cake|Dessert|Baked goods");
        c("حلويات|حلاوه|بسبوسه|كنافه|شوكولاته|شيكولاته", "Dessert|Sweets|Confectionery|Baked goods|Pastry|Chocolate|Candy|Cake|Cookie");
        c("عيش|خبز", "Bread|Baked goods");
        c("فاكهه|فواكه|موز|تفاح|برتقال|عنب|بطيخ|مانجه|فراوله", "Fruit|Banana|Apple|Orange|Grape|Watermelon|Mango|Strawberry|Produce");
        c("خضار|خضروات|سلطه", "Vegetable|Salad|Produce");
        c("لحمه|لحم|فراخ|دجاج|كباب|كفته|مشويات|شوي|فرخه", "Meat|Chicken|Barbecue|Grilling|Kebab|Steak");
        c("قهوه|نسكافيه|كوفي|كافيه|كافيه شوب", "Coffee|Cup|Drink|Espresso|Cafe|Latte|Coffee cup");
        c("شاي", "Tea|Cup|Drink");
        c("عصير|مشروب|حاجه ساقعه|بيبسي|كولا|كانز", "Drink|Juice|Soft drink|Cola|Bottle|Beverage|Cocktail");
        c("ايس كريم|ايسكريم|جيلاتي", "Ice cream|Dessert");
        c("بيبي|طفل|اطفال|عيل|عيال|ولاد|بنوته|رضيع|مولود|نونو", "Baby|Child|Toddler|Infant|Kid|Boy|Girl");
        c("ضحك|بضحك|ضحكه|مبتسم|ابتسامه|بيضحك", "Smile|Laugh|Fun|Happy");
        c("دقن|لحيه|شنب", "Beard|Moustache|Facial hair");
        c("نضاره|نظاره|نضارة", "Glasses|Sunglasses|Eyewear");
        c("نضاره شمس|نضارة شمس", "Sunglasses|Eyewear");
        c("طاقيه|كاب|برنيطه|كاسكيته", "Hat|Cap|Sun hat|Headgear");
        c("خوذه|هيلمت|خوذة|كاسك", "Helmet|Hard hat|Personal protective equipment|Construction|Headgear");
        c("جاكت|جاكيت|بالطو|جاكته", "Jacket|Coat|Outerwear|Leather");
        c("بدله|بدلة|كرافته|كرافتة|بدل", "Suit|Tie|Formal wear|Tuxedo|Blazer");
        c("فستان|فساتين", "Dress|Gown|Wedding dress");
        c("جزمه|كوتشي|حذاء|شوز", "Shoe|Sneakers|Footwear|Boot");
        c("جينز|بنطلون", "Jeans|Trousers|Denim");
        c("شورت", "Shorts");
        c("تيشيرت|تيشرت|تي شيرت", "T-shirt|Shirt");
        c("قميص", "Shirt|Dress shirt");
        c("شنطه|شنطة|حقيبه", "Bag|Handbag|Backpack|Luggage|Suitcase");
        c("فرح|افراح|زفاف|عروسه|عريس|كتب كتاب|خطوبه|شبكه|فرحي|فرحه", "Wedding|Bride|Marriage|Ceremony|Event|Gown|Veil|Wedding dress|Groom");
        c("حفله|حفلات|سهره|بارتي|احتفال", "Party|Event|Celebration|Concert|Disco|Fun|Balloon|Night club");
        c("عيد ميلاد|بيرثداي|عيد ميلادي|شمع", "Birthday|Birthday cake|Cake|Balloon|Party|Candle");
        c("تخرج|حفله تخرج", "Graduation|Academic dress");
        c("فانوس|فوانيس رمضان", "Lantern");
        c("كوره|ماتش|ملعب|استاد|كره|كوره قدم|فوتبول", "Soccer|Football|Stadium|Sports|Ball|Team|Player|Sport venue");
        c("جيم|تمرين|حديد|رياضه|تمارين", "Gym|Exercise|Fitness|Sports|Weightlifting|Muscle");
        c("عجله|عجلة|دراجه|بسكلته|عجلات", "Bicycle|Cycling|Bike");
        c("موتوسيكل|موتوسكل|موتسيكل|مكنه|اسكوتر", "Motorcycle|Scooter|Vehicle");
        c("عربيه|عربية|عربيات|سياره|سيارات|تاكسي|اوبر", "Car|Vehicle|Sports car|Wheel|Automobile|Taxi|Tire");
        c("اتوبيس|باص|ميكروباص|ميكروباس", "Bus|Van|Vehicle");
        c("تريلا|لوري|نقل|عربيه نقل|شاحنه", "Truck|Vehicle|Trailer");
        c("قطر|مترو|ترام|سكه حديد|محطه", "Train|Rail|Subway|Metro|Railway|Station");
        c("طياره|طيارة|مطار|طيران", "Airplane|Aircraft|Airport|Aviation|Airliner");
        c("مركب|مراكب|فلوكه|سفينه|يخت", "Boat|Ship|Watercraft|Yacht|Sailboat");
        c("عماره|عمارة|مبني|مباني|برج|ابراج|بيت|بيوت|فيلا", "Building|Skyscraper|Tower|House|Architecture|City|Apartment|Facade");
        c("مدينه|شارع|شوارع|زحمه|وسط البلد", "City|Street|Road|Building|Downtown|Crowd|Traffic");
        c("طريق|طرق|اوتوستراد|صحراوي", "Road|Highway|Street|Asphalt");
        c("كوبري|كباري|جسر", "Bridge");
        c("جامع|مسجد|مساجد|جوامع", "Mosque|Place of worship|Dome|Minaret");
        c("كنيسه|كنايس", "Church|Place of worship");
        c("هرم|اهرامات|الاهرامات|اثار|فرعوني|متحف|تمثال|معبد|ابو الهول", "Monument|Statue|Ruins|Museum|Pyramid|Sculpture|Historic site|Temple|Landmark|Archaeological site");
        c("اوضه|غرفه|اوضة", "Room|Bedroom|Living room|Interior design");
        c("سرير|اوضه نوم|نوم", "Bed|Bedroom|Pillow");
        c("مطبخ", "Kitchen|Cooking|Stove|Countertop");
        c("حمام|تواليت|بانيو", "Bathroom|Toilet|Sink|Bathtub|Tile");
        c("كنبه|انتريه|صالون|ركنه|ريسبشن", "Couch|Living room|Sofa|Furniture");
        c("ترابيزه|طرابيزه|سفره|طاوله", "Table|Desk|Furniture");
        c("مكتب|اوفيس|شركه", "Office|Desk|Computer|Building|Meeting|Office building");
        c("موقع|سايت|انشاءات|بناء|خرسانه|سقاله|سقالات|معدات|ونش|لودر|حفار|كونستركشن|مصنع|ورشه", "Construction|Building|Crane|Scaffolding|Excavator|Heavy equipment|Helmet|Hard hat|Factory|Industry|Machine|Tractor|Concrete|Workshop|Engineering|Construction worker");
        c("نار|حريقه|حريق|لهب", "Fire|Flame|Bonfire|Smoke");
        c("دخان", "Smoke|Fire");
        c("كمبيوتر|لابتوب|لاب|كمبيوتري", "Computer|Laptop|Monitor|Screen|Keyboard|Display device|Desk|Personal computer");
        c("موبايل|تليفون|فون|ايفون|سامسونج", "Mobile phone|Phone|Smartphone|Gadget|Telephone");
        c("تلفزيون|تليفزيون|تي في|شاشه", "Television|Screen|Display device|Monitor");
        c("مزيكا|عود|جيتار|بيانو|طبله|اورج|كمنجه", "Musical instrument|Guitar|Piano|Drum|Music|Concert|Violin|Keyboard");
        c("فلوس|عمله|دولار|جنيه|كاش", "Money|Currency|Banknote|Cash");
        Concept doc = c("ورقه|ورق|مستند|فاتوره|ايصال|شهاده|بطاقه|رخصه|باسبور|جواز السفر|جواز سفر|بطاقتي|كارنيه|عقد|وصل|كارت|فيزا", "Paper|Document|Receipt|Text|Font|Paper product|Poster|Handwriting|Menu|Book|Identity document|Card|Business card|Publication");
        doc.document = true;
        c("كتاب|كتب|كشكول|روايه", "Book|Publication|Paper|Text");
        c("علم|اعلام", "Flag");
        c("كريسماس|شجره كريسماس|راس السنه", "Christmas|Christmas tree|Christmas decoration");
        c("لعبه|لعب|العاب|عروسه لعبه|دبدوب", "Toy|Doll|Game|Stuffed toy|Teddy bear");
        Concept selfie = c("سيلفي|صوره ليا|سلفي", "Selfie|Smile|Face");
        selfie.selfie = true;
        c("مرايه|مراية", "Mirror");
        c("نور|اضاءه|لمبه|انوار|فوانيس", "Light|Lighting|Lamp|Lantern|Light fixture");
        c("بلالين|بالونات|بلونه", "Balloon");
        c("فريق|تيم", "Team|Sports");
        c("رسم|لوحه|رسمه|جرافيتي", "Painting|Drawing|Art|Illustration|Graffiti|Sketch|Paint");
        c("كارتون|انمي", "Cartoon|Animation|Anime|Comics|Illustration");
        c("ساعه يد|ساعه ايد|ساعة يد", "Watch|Wrist|Clock");
        c("خاتم|سلسله|دهب|اكسسوار|حلق", "Jewellery|Jewelry|Ring|Necklace|Gold|Earrings|Fashion accessory");
        c("مكياج|ميكب|روج", "Makeup|Lipstick|Cosmetics|Eyelash|Lip");
        c("شعر|تسريحه|حلاقه", "Hair|Hairstyle|Barber");
    }

    // ───────────────────────── colors ─────────────────────────

    static final LinkedHashMap<String, String> COLORS = new LinkedHashMap<>();
    static final HashMap<String, String> COLOR_AR = new HashMap<>();
    private static void col(String key, String ar, String words) {
        COLOR_AR.put(key, ar);
        for (String w : words.split("\\|")) COLORS.put(norm(w), key);
    }
    static {
        col("red", "أحمر", "احمر|حمرا|حمراء|احمر|red|نبيتي");
        col("blue", "أزرق", "ازرق|زرقا|زرقاء|لبني|كحلي|سماوي|blue|navy");
        col("green", "أخضر", "اخضر|خضرا|خضراء|زيتي|green");
        col("yellow", "أصفر", "اصفر|صفرا|صفراء|yellow|دهبي");
        col("orange", "برتقالي", "برتقالي|اورانج|orange");
        col("purple", "بنفسجي", "بنفسجي|موف|purple|ليلكي");
        col("pink", "بمبي", "بمبي|روز|وردي|pink|فوشيا");
        col("black", "أسود", "اسود|سودا|سوداء|black");
        col("white", "أبيض", "ابيض|بيضا|بيضاء|white");
        col("gray", "رمادي", "رمادي|رصاصي|سيلفر|فضي|gray|grey");
        col("brown", "بني", "بني|بنيه|كافيه|بيج|brown|beige");
    }

    // ───────────────────────── dates ─────────────────────────

    static final HashMap<String, Integer> MONTHS = new HashMap<>();
    static {
        String[][] m = {
                {"يناير", "january", "jan", "كانون التاني"}, {"فبراير", "february", "feb"}, {"مارس", "march"},
                {"ابريل", "april", "abril", "ابريل"}, {"مايو", "may"}, {"يونيو", "يونيه", "june"},
                {"يوليو", "يوليه", "july"}, {"اغسطس", "august"}, {"سبتمبر", "september"},
                {"اكتوبر", "october"}, {"نوفمبر", "november"}, {"ديسمبر", "december"}};
        for (int i = 0; i < m.length; i++) for (String w : m[i]) MONTHS.put(norm(w), i);
    }

    static final HashMap<String, Integer> NUMBERS = new HashMap<>();
    static {
        String[] n = {"", "واحد|واحده|يوم", "اتنين|اثنين|تنين", "تلات|تلاته|ثلاث|ثلاثه", "اربع|اربعه", "خمس|خمسه",
                "ست|سته|سته", "سبع|سبعه", "تمن|تمانيه|ثمانيه|تماني", "تسع|تسعه", "عشر|عشره", "حداشر|احدعشر", "اتناشر|اثنا عشر"};
        for (int i = 1; i < n.length; i++) for (String w : n[i].split("\\|")) NUMBERS.put(norm(w), i);
        NUMBERS.remove("يوم");
    }

    /** Words that only frame the request, not what is in the photo. */
    static final HashSet<String> STOP = new HashSet<>();
    static {
        String s = "عايز عاوز عايزه عاوزه محتاج هات هاتلي هاتي جيب جيبلي جبلي جيبي طلع طلعلي طلعي وريني ورينى ورني اعرض اعرضلي دور دورلي دوري ابحث "
                + "لاقيلي لاقي لقيلي الاقي صوره صور الصوره الصور صورة صورتي صوري فيديو فيديوهات الفيديو الفيديوهات فيها فيه فيهم اللي الي كان كانت كنت كنا "
                + "انا احنا هو هي انت انتي ده دي دا دول دى في من على علي مع عند و او ولا يا لو سمحت ممكن بليز please show me find photo photos picture pictures "
                + "pic pics image images video videos of with the a an and in on my me i was كده كدا بتاع بتاعت بتاعه بتاعتي بتاعي حاجه حاجات اي ايه كل لابس لابسه "
                + "لابسين بلبس متصور متصوره اتصورت اتصورنا ل ب ف لما وانا واحنا زي شبه تقريبا اوي خالص قوي جدا شويه برضه بقي بقى";
        for (String w : s.split(" ")) STOP.add(norm(w));
    }

    static boolean any(String normalizedText, String words) {
        String t = " " + normalizedText + " ";
        for (String w : words.split("\\|")) {
            String n = norm(w);
            if (n.isEmpty()) continue;
            if (t.contains(" " + n + " ")) return true;
            for (String p : new String[]{"و", "ب", "ال", "وال", "بال", "ل", "لل"}) if (t.contains(" " + p + n + " ")) return true;
        }
        return false;
    }

    // ───────────────────────── apps ─────────────────────────

    /** Arabic name → English word found in the app label or package. */
    static final LinkedHashMap<String, String> APP_ALIASES = new LinkedHashMap<>();
    static {
        String[][] a = {
                {"واتس|واتساب|واتس اب|الواتس|وتس", "whatsapp"}, {"واتس بيزنس|واتساب بيزنس", "whatsapp business"},
                {"فيس|فيسبوك|فيس بوك|الفيس", "facebook"}, {"ماسنجر|مسنجر", "messenger"},
                {"انستا|انستجرام|انستغرام|انستقرام", "instagram"}, {"يوتيوب|اليوتيوب", "youtube"},
                {"تليجرام|تلجرام|تيليجرام|تلغرام", "telegram"}, {"تيك توك|تيكتوك|التيك توك", "tiktok"},
                {"كروم|جوجل كروم|المتصفح", "chrome"}, {"جيميل|جي ميل|الايميل|البريد", "gmail"},
                {"خرايط|خرائط|ماب|مابس|جوجل ماب|الخريطه", "maps"}, {"كاميرا|الكاميرا", "camera"},
                {"استوديو|الاستوديو|جاليري|الجاليري|المعرض|معرض الصور", "gallery"},
                {"اله حاسبه|اله حاسبة|الاله الحاسبه|حاسبه|كالكوليتر|الحاسبه", "calculator"},
                {"الساعه|ساعه|المنبه", "clock"}, {"النتيجه|التقويم|كالندر|نتيجه", "calendar"},
                {"الاعدادات|اعدادات|الضبط|سيتنج|سيتنجز", "settings"}, {"بلاي ستور|البلاي|المتجر|جوجل بلاي", "play store"},
                {"التليفون|الاتصال|الهاتف|اتصالات التليفون", "phone"}, {"جهات الاتصال|الارقام|الاسماء|الكونتاكت", "contacts"},
                {"الرسايل|رسايل|رسائل|مسدجات|المسدجات|الرسائل", "messages"}, {"الملاحظات|ملاحظات|نوتس", "notes"},
                {"مدير الملفات|الملفات|فايلز", "file"}, {"سناب|سناب شات|سنابشات", "snapchat"},
                {"تويتر|اكس", "twitter"}, {"نتفليكس|نتفلكس", "netflix"}, {"سبوتيفاي", "spotify"}, {"انغامي|انغام", "anghami"},
                {"اوبر", "uber"}, {"كريم", "careem"}, {"طلبات", "talabat"}, {"انستاباي|انستا باي|انستا پاي", "instapay"},
                {"فودافون كاش|فوادفون كاش", "vodafone cash"}, {"انا فودافون|فودافون", "vodafone"}, {"وي|ماي وي", "my we"},
                {"اورنج", "orange"}, {"اتصالات", "etisalat"}, {"تروكولر|تروكلر", "truecaller"}, {"زوم", "zoom"},
                {"تيمز", "teams"}, {"اوتلوك", "outlook"}, {"ورد", "word"}, {"اكسل", "excel"}, {"باوربوينت|بوربوينت", "powerpoint"},
                {"جوجل|جوجل سيرش", "google"}, {"جيميناي|جمناي|جيمناي", "gemini"}, {"شات جي بي تي|شات جي بي تى|تشات جي بي تي", "chatgpt"},
                {"كلود", "claude"}, {"تواصل", "tawasol"}, {"لعبنا", "le3bna"}, {"امان", "aman"},
                {"البوصله", "compass"}, {"الكشاف", "flashlight"}, {"الراديو|راديو", "radio"}, {"المسجل|مسجل الصوت|الريكوردر", "recorder"},
                {"الطقس|الجو|الطقس", "weather"}, {"درايف|جوجل درايف", "drive"}, {"الصور جوجل|جوجل فوتوز|صور جوجل", "photos"},
                {"ثيمات|الثيمات", "themes"}, {"الامان|سيكيوريتي", "security"}, {"مي ريموت|الريموت", "remote"}, {"المصحف|قران|القران", "quran"},
                {"شاهد", "shahid"}, {"واتش ات|watch it", "watch it"}, {"فوري", "fawry"}, {"ماي فودافون", "my vodafone"},
                {"البنك الاهلي|الاهلي", "nbe"}, {"بنك مصر", "banque misr"}, {"سي اي بي|cib", "cib"}, {"لينكد ان|لينكدان", "linkedin"},
                {"ريديت", "reddit"}, {"ديسكورد", "discord"}, {"ببجي", "pubg"}, {"فري فاير", "free fire"}, {"كاندي كراش", "candy"},
                {"اليكسبريس|علي اكسبريس", "aliexpress"}, {"امازون", "amazon"}, {"نون", "noon"}, {"جوميا", "jumia"}, {"تيمو", "temu"},
                {"شي ان|شين", "shein"}, {"اولكس", "olx"}, {"دوبيزل", "dubizzle"},
        };
        for (String[] p : a) for (String w : p[0].split("\\|")) APP_ALIASES.put(norm(w), p[1]);
    }

    static List<Map.Entry<String, String>> appAliasesIn(String normalizedText) {
        ArrayList<Map.Entry<String, String>> out = new ArrayList<>();
        String t = " " + normalizedText + " ";
        for (Map.Entry<String, String> e : APP_ALIASES.entrySet()) {
            String k = e.getKey();
            if (t.contains(" " + k + " ") || t.contains(" ال" + k + " ") || t.contains(" و" + k + " ")) out.add(e);
        }
        return out;
    }
}
