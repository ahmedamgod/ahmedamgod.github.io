// Safety Hero — game logic. Needs art.js loaded first.
'use strict';
const MASCOT = (document.querySelector('#splash .m-all') || {}).outerHTML || '';

// ---------- content ----------
const LEVELS = [
  { id: 'site', type: 'hunt', scene: 'site', title: 'صيّاد المخاطر', sub: 'موقع إنشاءات', c: ['#f59e0b', '#ea580c'], icon: 'hunt' },
  { id: 'ppe', type: 'ppe', title: 'لبّس العامل', sub: 'مهمات الوقاية PPE', c: ['#22c55e', '#0d9488'], icon: 'ppe' },
  { id: 'fire', type: 'fire', title: 'اطفي الحريقة', sub: 'اختار الطفاية الصح', c: ['#f43f5e', '#b91c1c'], icon: 'fire' },
  { id: 'signs', type: 'signs', title: 'علامات السلامة', sub: 'اعرف معنى كل علامة', c: ['#3b82f6', '#4f46e5'], icon: 'signs' },
  { id: 'tf', type: 'tf', title: 'صح ولا غلط؟', sub: 'تحدّي السرعة', c: ['#a855f7', '#7c3aed'], icon: 'tf' },
  { id: 'wh', type: 'hunt', scene: 'wh', title: 'صيّاد المخاطر 2', sub: 'المخزن', c: ['#06b6d4', '#0369a1'], icon: 'hunt2' },
  { id: 'q-solar', type: 'quiz', bank: 'solar', emoji: '☀️', title: 'سلامة الطاقة الشمسية', sub: 'ألواح · DC · إنفرتر', c: ['#facc15', '#d97706'] },
  { id: 'q-elec', type: 'quiz', bank: 'elec', emoji: '⚡', title: 'الكهربا و LOTO', sub: 'العزل والقفل والكارت', c: ['#eab308', '#a16207'] },
  { id: 'q-height', type: 'quiz', bank: 'height', emoji: '🪜', title: 'الشغل على ارتفاع', sub: 'حزام · سقالات · سلالم', c: ['#f97316', '#c2410c'] },
  { id: 'q-lift', type: 'quiz', bank: 'lift', emoji: '🏗️', title: 'الرفع والونش', sub: 'خطة الرفع والسلينج', c: ['#ef4444', '#991b1b'] },
  { id: 'q-exc', type: 'quiz', bank: 'exc', emoji: '⛏️', title: 'الحفر', sub: 'الخنادق والكابلات المدفونة', c: ['#a16207', '#713f12'] },
  { id: 'q-heat', type: 'quiz', bank: 'heat', emoji: '🥵', title: 'الحر والإسعافات', sub: 'إجهاد حراري · CPR', c: ['#ec4899', '#9d174d'] },
  { id: 'q-ptw', type: 'quiz', bank: 'ptw', emoji: '📝', title: 'التصاريح والحوادث', sub: 'PTW · Near Miss · LTI', c: ['#6366f1', '#3730a3'] },
  { id: 'q-chem', type: 'quiz', bank: 'chem', emoji: '🧪', title: 'الكيماويات والوقود', sub: 'SDS · GHS · تسريب', c: ['#14b8a6', '#0f766e'] },
  { id: 'q-env', type: 'quiz', bank: 'env', emoji: '🌍', title: 'البيئة والمخلفات', sub: 'فرز · تراب · زيوت', c: ['#22c55e', '#166534'] },
  { id: 'q-drive', type: 'quiz', bank: 'drive', emoji: '🚙', title: 'السواقة الآمنة', sub: 'شبورة · مسافة · موبايل', c: ['#0ea5e9', '#075985'] },
  { id: 'solar', type: 'solar', title: 'موقع الطاقة الشمسية 3D', sub: 'اركب العربية ولف الموقع', c: ['#f59e0b', '#b45309'], icon: 'solar', free: true },
  { id: 'world', type: 'world', title: 'موقع البناء 3D', sub: 'العب بشخصية مسؤول السلامة جوه موقع البناء', c: ['#16a34a', '#065f46'], icon: 'world', free: true },
];

const PPE_TASKS = [
  { name: 'تركيب شدّة على سقالة ارتفاع 8 متر', icon: '🏗️', req: ['helmet', 'harness', 'boots'], ok: ['vest', 'gloves', 'goggles', 'earmuffs'],
    why: 'الشغل على ارتفاع: خوذة، حزام أمان كامل متربط في نقطة ثابتة أعلى من مستوى الوسط، وسيفتي شوز. الجوانتي والسديري زيادة خير.' },
  { name: 'لحام كهربا في ورشة الحدادة', icon: '🔥', req: ['shield', 'gloves', 'boots'], ok: ['helmet', 'respirator', 'earmuffs', 'goggles'],
    why: 'اللحام محتاج ماسك لحام يحمي عينك من الأشعة، وجوانتي جلد، وسيفتي شوز. السديري الصناعي والبدلة البلاستيك ممكن يسيحوا أو يولّعوا من الشرر!' },
  { name: 'تكسير خرسانة بالهيلتي (جاك همر)', icon: '🔨', req: ['helmet', 'earmuffs', 'goggles', 'gloves', 'boots'], ok: ['vest', 'respirator', 'shield'],
    why: 'التكسير فيه دوشة عالية (واقي سمع)، شظايا (نضارة)، اهتزاز (جوانتي)، وحاجات بتقع (خوذة وسيفتي شوز). الكمامة كويسة عشان التراب.' },
  { name: 'نقل وتفريغ مواد كيماوية', icon: '🧪', req: ['coverall', 'respirator', 'goggles', 'gloves', 'boots'], ok: ['helmet', 'shield'],
    why: 'الكيماويات: بدلة كيماويات، كمامة بفلتر مناسب، نضارة محكمة، جوانتي مقاوم للكيماويات، وبوت. وارجع دايمًا لصحيفة البيانات SDS.' },
  { name: 'قطع حديد بالصاروخ (جرايندر)', icon: '⚙️', req: ['goggles', 'earmuffs', 'gloves', 'boots'], ok: ['shield', 'helmet', 'vest', 'respirator'],
    why: 'الجرايندر بيطيّر شرر وشظايا وصوته عالي: نضارة (ويُفضّل وش واقي فوقها)، واقي سمع، جوانتي، وسيفتي شوز.' },
  { name: 'مرور في الموقع وسط معدات تقيلة', icon: '🚧', req: ['helmet', 'vest', 'boots'], ok: ['goggles', 'gloves', 'earmuffs'],
    why: 'الحد الأدنى في أي موقع: خوذة، سديري عاكس عشان السواقين يشوفوك، وسيفتي شوز.' },
];

const FIRES = [
  { o: 'A', name: 'كراتين وخشب بيولّعوا في المخزن', cls: 'Class A · مواد صلبة', ok: ['water', 'foam', 'powder'],
    why: 'حرائق المواد الصلبة (خشب، ورق، قماش) بتتطفي بالمية أو الفوم لأنهم بيبرّدوها. البودرة كمان تنفع.' },
  { o: 'B', name: 'سولار مسكوب ومولّع على الأرض', cls: 'Class B · سوائل قابلة للاشتعال', ok: ['foam', 'powder', 'co2'],
    why: 'المية بتفرش السائل المولّع وتكبّر الحريقة! الفوم بيعمل طبقة تخنق النار، والبودرة والـ CO₂ بينفعوا كمان.' },
  { o: 'E', name: 'لوحة كهربا بتطلع نار', cls: 'حريق كهربائي', ok: ['co2', 'powder'],
    why: 'ممنوع المية والفوم لأنهم بيوصّلوا الكهربا وممكن تتكهرب. افصل الكهربا لو تقدر، واستخدم CO₂.' },
  { o: 'F', name: 'زيت طاسة مولّع في مطبخ الكامب', cls: 'Class F/K · زيوت الطبخ', ok: ['wetchem'],
    why: 'المية على الزيت المولّع بتعمل انفجار بخار! طفاية Wet Chemical بتعمل طبقة صابونية تبرّد وتعزل. ولو مش موجودة: اقفل النار وغطّي الطاسة ببطانية حريق.' },
  { o: 'C', name: 'غاز بيولّع من أسطوانة', cls: 'Class C · غازات', ok: ['powder'],
    why: 'أهم حاجة تقفل محبس الغاز لو ده آمن. البودرة الجافة هي المناسبة لحرائق الغازات.' },
  { o: 'IT', name: 'جهاز كمبيوتر في غرفة السيرفرات', cls: 'أجهزة إلكترونية حساسة', ok: ['co2'],
    why: 'الـ CO₂ بيطفي من غير ما يسيب أي أثر. البودرة بتطفي بس بتبوّظ الأجهزة، والمية ممنوعة على الكهربا.' },
];

const TF = [
  ['لو حد اتكهرب، أول حاجة تشدّه بإيدك بعيد عن الكهربا.', false, 'غلط! هتتكهرب معاه. افصل الكهربا الأول، أو ابعده بحاجة عازلة ناشفة زي عصاية خشب.'],
  ['طفاية CO₂ مناسبة لحرائق الكهربا.', true, 'صح. الـ CO₂ مش بيوصّل كهربا ومش بيسيب أثر.'],
  ['ينفع تطفي زيت الطبخ المولّع بالمية.', false, 'غلط! المية بتتحول بخار فجأة وترش الزيت المولّع في كل حتة.'],
  ['حزام الأمان لازم يتربط في نقطة ثابتة أعلى من مستوى وسطك.', true, 'صح. كده مسافة الوقعة بتبقى أقل والصدمة أخف.'],
  ['اللون الأخضر في علامات السلامة معناه «إلزامي».', false, 'غلط. الأزرق = إلزامي، والأخضر = أمان وطوارئ (مخارج، إسعافات، نقطة تجمع).'],
  ['وانت طالع على السلم لازم يكون فيه 3 نقط تلامس.', true, 'صح. إيدين ورجل، أو رجلين وإيد، طول الوقت.'],
  ['لو العدّة فيها عيب بسيط، كمّل بيها لحد آخر الوردية.', false, 'غلط. أي عدّة فيها عيب تتشال من الشغل ويتعلّق عليها كارت «ممنوع الاستخدام» وتتبلّغ.'],
  ['قبل صيانة أي ماكينة لازم تعزل مصادر الطاقة وتقفل وتعلّق كارت (LOTO).', true, 'صح. Lock Out – Tag Out بيمنع إن حد يشغّل الماكينة وانت جواها.'],
  ['الخوذة اللي اتخبطت خبطة جامدة تفضل تستخدمها طالما شكلها سليم.', false, 'غلط. الخبطة الجامدة بتضعف الخوذة من جوه حتى لو مش باين. لازم تتغير.'],
  ['الحادثة الوشيكة (Near Miss) لازم تتبلّغ حتى لو محدش اتعوّر.', true, 'صح. الـ Near Miss إنذار مجاني، تبليغه بيمنع الحادثة الحقيقية.'],
  ['الطريقة الصح لرفع حاجة تقيلة إنك تحني ضهرك ورجلك مفرودة.', false, 'غلط. اثني ركبك وخلّي ضهرك مفرود، وارفع بعضلات رجلك.'],
  ['نقطة التجمع هي المكان اللي بتروحله وقت الإخلاء عشان يتعمل العدّ.', true, 'صح. ماترجعش جوه غير لما المسؤول يسمح.'],
  ['ينفع تنزل خزان أو بيارة (Confined Space) من غير تصريح لو هتقعد دقيقة.', false, 'غلط. الأماكن المحصورة ممكن يكون فيها غازات بتموّت في ثواني: تصريح + قياس غازات + مراقب برّه.'],
  ['خطوات استخدام الطفاية PASS: اسحب المسمار، وجّه للقاعدة، اضغط، حرّك يمين وشمال.', true, 'صح. وجّه على قاعدة النار مش على اللهب.'],
  ['السلم المتساند يتحط بنسبة 1 لـ 4 (متر لبرّه لكل 4 متر ارتفاع).', true, 'صح. دي الزاوية الآمنة تقريبًا 75 درجة.'],
  ['الشبشب مقبول في الموقع لو الجو حر.', false, 'غلط. السيفتي شوز إلزامي في الموقع: بيحمي من المسامير والحاجات اللي بتقع.'],
];

// ---------- quiz banks (mode: quiz) — [question, right answer, [wrong answers], explanation] ----------
const QUIZ = {
  solar: [
    ['ألواح الطاقة الشمسية بتطلع كهربا إمتى؟', 'طول ما فيه نور شمس، حتى لو الإنفرتر مفصول', ['بس لما الإنفرتر يشتغل', 'بالليل بس'], 'اللوح بيطلع جهد DC أول ما النور يقع عليه، ومفيش مفتاح يطفّي الشمس! عشان كده الـ DC خطر حتى والمحطة مفصولة.'],
    ['قبل ما تفك كونكتور MC4 بين لوحين، لازم…', 'تفصل الحمل وتفتح مفتاح الـ DC وتقيس إن مفيش تيار', ['تشدّه بسرعة', 'تفكه وانت لابس جوانتي قطن'], 'فك الكونكتور وفيه تيار بيعمل قوس كهربي (Arc) يحرق. افصل الحمل الأول، وافتح الـ DC isolator، وقيس.'],
    ['نقطة العزل (LOTO) للكابينة اللي شغال فيها بتكون فين؟', 'على المفتاح أو البريكر اللي بيغذيها، والـ DC في الـ Combiner box', ['على باب الكابينة نفسها', 'مش لازم قفل لو معاك زميل'], 'القفل بيتحط على مصدر الطاقة. وكل واحد شغال بيحط قفله وكارته باسمه، وبعدين Test before touch.'],
    ['تنضيف الألواح بالمية يكون إمتى أحسن؟', 'الصبح بدري أو آخر النهار والألواح باردة', ['الضهر والألواح سخنة', 'وقت الشبورة'], 'المية الباردة على لوح سخن ممكن تشرخ الزجاج، والضهر فيه إجهاد حراري للعامل.'],
    ['شيل لوح الطاقة الشمسية الصح يكون…', 'بشخصين وجوانتي، ويتوقف لو الهوا عالي', ['بشخص واحد فوق راسه', 'بالسحب على الأرض'], 'اللوح مساحته كبيرة وبيمسك الهوا زي الشراع، وحرفه ممكن يجرح.'],
    ['الـ Wind sock (كُم الهوا) في الموقع فايدته إيه؟', 'يبين اتجاه وقوة الهوا عشان قرارات الرفع وتركيب الألواح والإخلاء', ['زينة', 'يعرّف السواقين الطريق'], 'ولو حصل تسريب غاز أو دخان، بتجري عكس اتجاه الهوا لنقطة التجمع.'],
    ['محطة الإنفرتر (Transformer/Inverter station) أخطر حاجة فيها…', 'الجهد العالي والقوس الكهربي (Arc flash)', ['الدوشة بس', 'لونها الرمادي'], 'الشغل فيها بتصريح كهربا، LOTO، مهمات Arc flash (بدلة، واقي وش، جوانتي عازل)، وكهربائي مؤهل.'],
    ['الكرتون والبلاستيك بتاع تغليف الألواح…', 'يتلم أول بأول ويتحط في منطقة المخلفات', ['يتساب جنب الألواح لحد آخر الشهر', 'يتحرق في الموقع'], 'خطر حريق، والهوا بيطيّره في وش السواقين. والحرق في الموقع ممنوع (تلوث).'],
    ['الشغل على ألواح فوق سطح مبنى من غير سور محتاج…', 'حزام أمان متوصل بنقطة تثبيت أو خط حياة (Lifeline)', ['جزمة كاوتش بس', 'ولا حاجة لو الارتفاع 3 متر'], 'أي شغل فوق 1.8 متر من غير حماية جماعية (سور) محتاج حماية من السقوط.'],
    ['الـ Combiner box بيجمّع…', 'كابلات الـ DC من الـ Strings قبل ما تروح للإنفرتر', ['مية التنضيف', 'المخلفات'], 'وجواه مفاتيح فصل وفيوزات DC، وهو نقطة عزل مهمة قبل أي شغل على الـ Strings.'],
  ],
  elec: [
    ['حد اتكهرب ولسه ماسك السلك. أول حاجة تعملها؟', 'تفصل الكهربا أو تبعده بحاجة عازلة ناشفة', ['تشدّه بإيدك', 'تدلق عليه مية'], 'لو لمسته هتتكهرب معاه. افصل المصدر، وبعدين إسعافات واطلب الإسعاف.'],
    ['ترتيب خطوات LOTO الصح؟', 'بلّغ ← افصل ← اقفل وعلّق كارت ← اتأكد إن مفيش طاقة', ['اقفل ← اشتغل ← بلّغ', 'علّق كارت بس واشتغل'], 'وآخر خطوة (Try/Test) أهم واحدة: جرّب تشغّل أو قيس الجهد قبل ما تلمس.'],
    ['الكارت (Tag) لوحده من غير قفل…', 'مش كفاية: الكارت تحذير بس، القفل هو اللي بيمنع التشغيل', ['كفاية جدًا', 'أحسن من القفل'], 'Lock out + Tag out مع بعض. وكل واحد بقفله ومفتاحه معاه.'],
    ['كابل كهربا متقشّر على الأرض في الموقع…', 'يتشال من الخدمة ويتغيّر أو يتصلّح من كهربائي', ['تلفّه بشريط لزق وتكمّل', 'تسيبه لو مفيش مية'], 'الكابلات تتفحص قبل الاستخدام، وتترفع عن الأرض بعيد عن المية والعربيات.'],
    ['الـ ELCB/RCD (قاطع التسريب الأرضي) فايدته؟', 'يفصل الكهربا بسرعة لو فيه تسريب للأرض فيحمي من الصعق', ['يقلل الفاتورة', 'يزود الجهد'], 'أي لوحة مؤقتة في الموقع لازم فيها RCD 30mA وأرضي (Earthing).'],
    ['المولد الكهربي في الموقع لازم…', 'يكون متأرّض وعليه طفاية وصينية تنقيط', ['يتحط جوه كونتينر مقفول', 'يتموّن وهو شغال'], 'الأرضي بيمنع الصعق، والصينية بتمنع التلوث، والتموين والمولد مطفي.'],
    ['طفاية حريق الكهربا المناسبة؟', 'CO₂ أو بودرة', ['مية', 'رغوة'], 'المية والرغوة بيوصّلوا الكهربا. والأفضل تفصل الكهربا الأول لو تقدر.'],
    ['مين يشتغل في لوحة كهربا؟', 'كهربائي مؤهل ومعاه تصريح شغل كهرباء', ['أي حد معاه مفك', 'السواق لو فاضي'], 'الكفاءة (Competency) وتصريح العمل أساس أي شغل خطر.'],
  ],
  height: [
    ['الشغل على ارتفاع بيبدأ من كام متر في أغلب الأنظمة؟', '1.8 متر', ['5 متر', '10 متر'], 'من 1.8 متر (أو 2 متر حسب النظام) لازم حماية من السقوط.'],
    ['حزام الأمان الكامل (Full body harness) يتشبك فين؟', 'في نقطة تثبيت قوية أعلى من مستوى الكتف أو الوسط', ['في الماسورة اللي تحت رجله', 'في السقالة المتحركة من غير قفل'], 'كل ما نقطة التثبيت أعلى، كل ما مسافة الوقعة أقل.'],
    ['السقالة جاهزة للاستخدام لما…', 'يكون عليها كارت أخضر (Scaffold tag) من الشخص المختص', ['يكون شكلها كويس', 'العمال يقولوا إنها تمام'], 'الكارت الأخضر = مفحوصة وآمنة، الأحمر = ممنوع الطلوع.'],
    ['السلم الخشب أو الألومنيوم المتساند يتحط بزاوية…', '1 لـ 4 (حوالي 75 درجة) ويطلع متر فوق مكان النزول', ['عمودي خالص', '45 درجة'], 'وحد يمسكه أو يتربط، و3 نقط تلامس وانت طالع.'],
    ['حزام الأمان بعد ما شال وقعة…', 'يتشال من الخدمة ومايتستخدمش تاني', ['يتغسل ويرجع', 'يكمل عادي'], 'الـ Shock absorber اتفرد خلاص وقوته راحت.'],
    ['حاجات بتقع من فوق (Dropped objects) نمنعها إزاي؟', 'نربط العدد (Tool lanyard)، وحواف الحماية (Toe board)، ومنطقة ممنوع الوقوف تحت', ['نلبس جزمة', 'نشتغل بسرعة'], 'وأي حاجة وقعت من غير إصابة = Near Miss يتبلّغ.'],
    ['حد وقع ومتعلّق بالحزام. لازم ننزله خلال…', 'دقايق قليلة (خطة إنقاذ جاهزة قبل الشغل)', ['ساعة', 'آخر الوردية'], 'التعليق في الحزام بيعمل Suspension trauma ممكن يموّت. خطة الإنقاذ جزء من التصريح.'],
    ['فتحة في الأرضية (Floor opening) لازم…', 'تتغطّى بغطا متثبت ومكتوب عليه أو يتعمل حواليها سور', ['تتساب مفتوحة عشان التهوية', 'يتحط عليها كرتونة'], 'الكرتونة فخ: الناس بتدوس عليها وتقع.'],
  ],
  lift: [
    ['قبل أي رفعة بالونش لازم يكون فيه…', 'خطة رفع (Lifting plan) وتصريح، وونش ومعدات مفحوصة', ['سواق شاطر بس', 'حبل طويل'], 'والرفعة الحرجة (Critical lift) خطتها تفصيلية ومعتمدة.'],
    ['مين اللي يدي الإشارات للونش؟', 'شخص واحد مؤهل (Signal man / Rigger) متفق عليه', ['أي حد واقف', 'كل العمال مع بعض'], 'إشارة واحدة واضحة. أي حد يقدر يدي إشارة «وقف» بس.'],
    ['الوقوف تحت حمل متعلق…', 'ممنوع نهائي', ['مسموح لو بسرعة', 'مسموح بالخوذة'], 'لو الحمل وقع مفيش خوذة تحمي. ومحدش يمشي تحت الحمل ولا جوه منطقة الأقماع.'],
    ['حبال التوجيه (Tag lines) فايدتها؟', 'تتحكم في لف الحمل من بعيد من غير ما تقرّب منه', ['تشيل الحمل بدل الونش', 'زينة'], 'وماتلفّش حبل التوجيه على إيدك أبدًا.'],
    ['السلينج (Sling) القماش لو فيه قطع أو مفيش عليه كارت…', 'يتشال من الخدمة', ['يتربط عُقدة', 'يتستخدم لحمل خفيف'], 'كل معدات الرفع (سلينج، شاكل، خطاف) ليها شهادة فحص وكود لون للفترة.'],
    ['الونش الموبايل لازم رجوله (Outriggers)…', 'تكون مفرودة كلها وتحتها قواعد (Pads) على أرض ثابتة', ['نص مفرودة', 'على الأسفلت من غير قواعد'], 'الأرض الرخوة أو الحفر جنب الرجل بتقلب الونش.'],
    ['أقصى سرعة هوا يوقف عندها الرفع غالبًا؟', 'حوالي 38 كم/س (10–11 م/ث) أو حسب جدول الونش', ['مفيش حد', '100 كم/س'], 'وأول بالأول ارجع لجدول الشركة المصنّعة والـ Anemometer اللي على الونش.'],
    ['الـ SWL المكتوب على الشاكل معناه؟', 'أقصى حمل آمن يشيله (Safe Working Load)', ['وزن الشاكل نفسه', 'رقم المصنع'], 'ماتعدّيش الـ SWL أبدًا، وخد في اعتبارك زاوية السلينج.'],
  ],
  exc: [
    ['قبل الحفر في موقع فيه كابلات، لازم…', 'رسومات الخدمات وكشف بالجهاز (Cable detector) وتصريح حفر', ['تحفر بسرعة بالحفار', 'تسأل السواق'], 'وقرب الكابلات يكون الحفر يدوي (Hand digging).'],
    ['الحفرة الأعمق من 1.2 متر محتاجة…', 'تدعيم أو ميول (Shoring/Sloping) وسلم كل 7.5 متر', ['ولا حاجة', 'شريط بس'], 'انهيار الجوانب بيدفن العامل في ثواني، والتربة الرملية أخطر.'],
    ['ناتج الحفر (التربة الطالعة) يتحط فين؟', 'بعيد عن حرف الحفرة متر على الأقل', ['على الحرف على طول', 'جوه الحفرة'], 'الوزن على الحرف بيوقّع الجوانب، والتراب ممكن يقع على اللي جوه.'],
    ['الحفرة المفتوحة جنب طريق لازم…', 'حواجز وشريط وإضاءة تحذيرية بالليل', ['تتغطى بكرتون', 'مفيش داعي'], 'العربيات والناس ممكن يقعوا فيها خصوصًا بالليل.'],
    ['ممنوع المعدة تقف…', 'قريب من حرف الحفرة', ['بعيد عن الحفرة', 'في الباركينج'], 'وزن المعدة والاهتزاز بيهدّوا الجوانب.'],
    ['عامل جوه حفرة والحفار بيشتغل جنبه…', 'ممنوع: الحفار يوقف أو العامل يطلع برّه نطاق الدوران', ['عادي لو السواق شاطر', 'يلبس خوذة وخلاص'], 'نطاق دوران الحفار (Swing radius) منطقة ممنوع الدخول.'],
  ],
  heat: [
    ['عامل عرقان ودايخ ومصدّع في الحر. ده غالبًا…', 'إجهاد حراري (Heat exhaustion)', ['جوع', 'برد'], 'انقله للضل، مية وأملاح، برّده، وراقبه. لو الوعي اتأثر = ضربة شمس وده طوارئ.'],
    ['علامة ضربة الشمس الخطيرة؟', 'حرارة عالية جدًا ولخبطة أو فقدان وعي', ['عرق خفيف', 'عطش بس'], 'ضربة الشمس ممكن تموّت: إسعاف فورًا وتبريد سريع.'],
    ['شرب المية في الحر يكون…', 'كوباية كل 15–20 دقيقة حتى لو مش عطشان', ['لما تعطش بس', 'مرة في الوردية'], 'العطش علامة متأخرة. ولون البول الغامق معناه جفاف.'],
    ['أحسن طريقة لتنظيم الشغل التقيل في الصيف؟', 'الشغل بدري الصبح وراحة في الضل وقت الضهر', ['الشغل الضهر عشان نخلص', 'من غير راحة'], 'وفي ناس بلاد كتير فيه منع للشغل تحت الشمس وقت الضهر في الصيف.'],
    ['عامل اتجرح جرح صغير في إيده. تعمل إيه؟', 'تغسله وتضغط عليه وتغطيه، وتسجله First Aid Case', ['تسيبه', 'تحط عليه تراب'], 'الإصابة اللي اتعالجت بإسعافات أولية بس اسمها First Aid Case، وبتتسجل.'],
    ['حد مغمى عليه بس بيتنفس. تحطه إزاي؟', 'وضع الإفاقة (Recovery position) على جنبه', ['على ضهره ورجله مرفوعة دايمًا', 'تقعده'], 'على الجنب عشان مايشرقش لو رجّع، ولحد ما الإسعاف توصل.'],
    ['حد مش بيتنفس ومفيش نبض…', 'تطلب الإسعاف وتبدأ إنعاش قلبي (CPR) 30 ضغطة و2 نفس', ['تديله مية', 'تستنى يفوق'], 'كل دقيقة من غير CPR بتقلل فرصة النجاة.'],
  ],
  ptw: [
    ['شفت خطر في الموقع ومحدش بيتحرك، أو عندك شكوى سلامة. تبلّغ فين؟', 'خط السلامة والشكاوى بتاع الموقع أو مسؤول السلامة، وممكن من غير اسم', ['متبلّغش عشان متتعاقبش', 'تكتبها على الفيسبوك'], 'كل موقع لازم يبقى فيه رقم للإبلاغ عن المخاطر والشكاوى (مكتوب على اللوحات)، ومحدش يتعاقب على البلاغ. ولو الخطر وشيك من حقك توقف الشغل (Stop Work Authority).'],
    ['منظومة الشكاوى الحكومية في مصر رقمها كام؟', '16528', ['19588', '123'], 'منظومة الشكاوى الحكومية 16528 · حماية المستهلك 19588 · شكاوى الاتصالات 155 · الإسعاف 123 · المطافي 180 · الشرطة 122 · طوارئ الكهربا 121.'],
    ['عامل اتعوّر ومقدرش يرجع شغله تاني يوم. الحالة دي اسمها؟', 'Lost Time Injury (LTI)', ['Near Miss', 'First Aid Case'], 'الـ LTI = إصابة خلّت العامل يغيب يوم شغل أو أكتر.'],
    ['حاجة وقعت ومحدش اتعوّر ومفيش خساير…', 'Near Miss', ['Accident', 'LTI'], 'الـ Near Miss لازم يتبلّغ ويتحقق فيه.'],
    ['عامل ماشي من غير خوذة. التسجيل ده اسمه؟', 'Observation – تصرف غير آمن (Unsafe Act)', ['Accident', 'ظرف غير آمن'], 'التصرف = حاجة الشخص عملها، الظرف = حاجة في المكان.'],
    ['هرم الحوادث (Heinrich/Bird) بيقول إيه؟', 'ورا كل حادثة كبيرة حوادث صغيرة كتير ومئات الـ Near miss والتصرفات الغلط', ['الحوادث حظ', 'الحوادث الكبيرة بس هي المهمة'], 'لو قللنا التصرفات الغلط والـ Near miss، الحوادث الكبيرة بتقل.'],
    ['هدف تحقيق الحادثة؟', 'نوصل للسبب الجذري (Root cause) عشان متتكررش', ['نلاقي حد نعاقبه', 'نقفل الملف بسرعة'], 'أدوات زي 5 Whys و Fishbone بتساعد.'],
    ['تصريح العمل (PTW) بيتعمل لإيه؟', 'للشغل الخطر: كهربا، ارتفاع، حفر، أماكن محصورة، شغل ساخن، رفع', ['لكل حاجة حتى شرب الشاي', 'للمكاتب بس'], 'والتصريح صالح للوردية ويتقفل في آخرها.'],
    ['تصريح الشغل الساخن (Hot work) محتاج…', 'إبعاد المواد القابلة للاشتعال، طفاية، ومراقب حريق (Fire watch)', ['نضارة بس', 'ولا حاجة في الصحرا'], 'والمراقب يفضل بعد الشغل نص ساعة على الأقل.'],
    ['مين ليه الحق يوقف شغل خطر (Stop Work Authority)؟', 'أي حد في الموقع', ['المدير بس', 'مسؤول السلامة بس'], 'وماحدش يتعاقب لإنه وقف شغل عشان السلامة.'],
    ['الـ TBT (Tool Box Talk) بيكون إمتى؟', 'قبل بداية الشغل كل يوم، عن مخاطر شغل النهارده', ['مرة في الشهر', 'بعد الحادثة بس'], 'قصير (10–15 دقيقة) والعمال يمضوا حضور.'],
  ],
  chem: [
    ['الـ SDS (صحيفة بيانات السلامة) فيها إيه؟', 'مخاطر المادة والمهمات والإسعافات والتخزين والتعامل مع التسريب', ['سعر المادة', 'اسم المورّد بس'], 'لازم تكون موجودة في مكان التخزين وبلغة العمال يفهموها.'],
    ['السولار والبنزين يتخزنوا…', 'في مكان مهوّى بعيد عن الحرارة، وفيه حوض احتواء (Bund) وطفاية', ['جنب المولد السخن', 'في كونتينر العمال'], 'حوض الاحتواء بيشيل 110% من أكبر خزان.'],
    ['تسريب سولار على الأرض. أول حاجة؟', 'توقف المصدر وتحاصر التسريب بالـ Spill kit وتبعد أي مصدر نار', ['تغطيه برمل وتمشي', 'تسيبه ينشف'], 'والتربة الملوثة تتشال كمخلفات خطرة وتتبلّغ.'],
    ['علامة الجمجمة في لوحات GHS معناها؟', 'مادة سامة جدًا', ['مادة بتولّع', 'مادة مضغوطة'], 'اللهب = قابلة للاشتعال، الأنبوبة المتآكلة = مادة كاوية، الأسطوانة = غاز مضغوط.'],
    ['أسطوانات الغاز في الموقع لازم…', 'تتخزن واقفة ومتربطة بسلسلة وعليها الغطا', ['تتساب نايمة', 'تتحط في الشمس'], 'الأكسجين بعيد عن الأستيلين على الأقل 6 متر أو حاجز.'],
    ['مادة كيماوية جت في عين عامل…', 'يغسلها بمية نضيفة 15 دقيقة على الأقل ويروح للمسعف', ['يدعكها', 'يحط قطرة وخلاص'], 'محطة غسيل العين (Eye wash) لازم تكون قريبة من أماكن الكيماويات.'],
  ],
  env: [
    ['المخلفات في الموقع تتفصل لإيه؟', 'عادية، معاد تدويرها (كرتون/حديد/بلاستيك)، وخطرة (زيوت/كيماويات)', ['كلها في كيس واحد', 'تتدفن في الرمل'], 'كل نوع في الصندوق أو المنطقة بتاعته.'],
    ['حرق المخلفات في الموقع…', 'ممنوع', ['مسموح بالليل', 'مسموح للكرتون'], 'بيلوّث الهوا وخطر حريق، والمخلفات تروح لمقاول معتمد.'],
    ['رش المية على المدقات فايدته؟', 'يقلل التراب (Dust control) ويحسّن الرؤية', ['يبرّد الجو', 'يغسل العربيات'], 'التراب بيأذي الصدر ويقلل الرؤية ويسبب حوادث.'],
    ['الزيت المستعمل من المعدات…', 'يتجمع في براميل مقفولة على صينية ويتسلّم لجهة معتمدة', ['يتكب في الرمل', 'يتحرق'], 'لتر زيت واحد بيلوّث كمية مية ضخمة.'],
    ['الحيوانات والزواحف في الصحرا (عقارب وتعابين)…', 'ماتقربلهاش، وبلّغ، والبس جزمة وجوانتي وانت بتشيل حاجات من الأرض', ['امسكها', 'اقتلها بإيدك'], 'هزّ الجزمة والجوانتي قبل ما تلبسهم في الصحرا.'],
  ],
  drive: [
    ['السرعة في الشبورة تكون…', 'أقل بكتير: غالبًا 40 كم/س أو أقل حسب الرؤية، والنور والفلاشر شغالين', ['زي العادي', 'أسرع عشان تخلص'], 'ولو الرؤية أقل من 50 متر: اقف في مكان آمن برّه الطريق وشغّل الفلاشر.'],
    ['مسافة الأمان بينك وبين اللي قدامك؟', '3 ثواني على الأقل، وتزيد في الشبورة والرمل', ['متر واحد', 'مش مهمة'], 'اختار علامة على الطريق وعدّ 3 ثواني من وقت ما العربية اللي قدامك تعدّيها.'],
    ['استخدام الموبايل وانت سايق…', 'ممنوع، حتى في الموقع', ['مسموح بالسماعة دايمًا', 'مسموح لو السرعة 20'], 'لو لازم تتكلم: اقف في مكان آمن الأول.'],
    ['الـ Journey Management Plan إيه؟', 'خطة الرحلة: الطريق والوقت والراحة والتواصل والمتابعة', ['خريطة جوجل', 'فاتورة البنزين'], 'خصوصًا في الرحلات الطويلة والصحرا وبالليل.'],
    ['بتعمل إيه قبل ما ترجع بالعربية في الموقع؟', 'تلف حوالين العربية أو تستعين بحد يوجّهك، وإنذار الرجوع شغال', ['ترجع بسرعة', 'تزمّر وترجع'], 'أغلب حوادث الدهس في المواقع بتحصل والعربية راجعة.'],
    ['حزام الأمان في الموقع…', 'إلزامي لكل اللي في العربية حتى في السرعات القليلة', ['للسواق بس', 'على الأسفلت بس'], 'والركوب في صندوق البيك أب ممنوع.'],
    ['حاسس بنوم وانت سايق…', 'تقف في مكان آمن وترتاح 15–20 دقيقة', ['تفتح الشباك وتكمّل', 'تسرّع عشان توصل'], 'النعاس بيعمل زي السكر: رد الفعل بيبطأ جدًا.'],
  ],
};

const TIPS = [
  'وجّه الطفاية دايمًا على قاعدة النار مش على اللهب.',
  'قبل أي شغل اسأل نفسك: إيه اللي ممكن يغلط؟ وإزاي أمنعه؟',
  'الـ Near Miss إنذار مجاني… بلّغ عنه.',
  'اعرف مكان أقرب طفاية وأقرب مخرج طوارئ وانت داخل أي مكان.',
  'ماتشيلش لوحدك أي حاجة أتقل من طاقتك، اطلب مساعدة.',
  'الأرضية النضيفة والمترتبة بتمنع نص حوادث الوقوع.',
  'أي حد في الموقع من حقه يوقف الشغل لو شاف خطر (Stop Work Authority).',
  'الـ PPE هي آخر خط دفاع، مش أول واحد: الأول نشيل الخطر أو نتحكم فيه.',
];

const RANKS = [[0, 'متدرّب جديد'], [3, 'ملاحظ سلامة'], [7, 'مشرف سلامة'], [11, 'أخصائي سلامة'], [15, 'خبير HSE'], [20, 'بطل السلامة']];

// ---------- state / helpers ----------
const KEY = 'safetyhero_v1';
const IN_APP = /SafetyHeroApp/.test(navigator.userAgent);
const APK_URL = 'https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/safety-latest/SafetyHero.apk';
let S = { stars: {}, best: {}, sound: true };
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const totalStars = () => LEVELS.reduce((a, l) => a + (S.stars[l.id] || 0), 0);

let AC;
const dayHi = () => { const h = new Date().getHours(); return h < 12 ? 'صباح الخير ☀️' : h < 18 ? 'نهارك سعيد 🌤️' : 'مساء الخير 🌙'; };
const HOME_TIPS = ['الخوذة مكانها على راسك، مش في إيدك 😄', 'اشرب مية كتير في الحر 💧', 'متقفش أبدًا في مسار المعدة 🚜', 'أي حاجة مش آمنة؟ وقّف الشغل وبلّغ ✋', 'اعرف أقرب طفاية حريق ليك فين 🧯', 'السلم لازم يتربط ويتمسك 🪜', 'الحزام قبل ما تدوّر العربية 🚗', 'قبل الحفر: اتأكد من الكابلات والمواسير تحت الأرض ⚡', 'نقطة التجمع: اعرف مكانها من أول يوم 🟢', 'ارفع الحاجة بركبك مش بضهرك 🏋️'];
function tone(f, d = .12, type = 'sine', v = .12, delay = 0) {
  if (!S.sound) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + delay;
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
    o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + .03);
  } catch (e) {}
}
const sfx = {
  ok: () => { tone(660, .1, 'triangle'); tone(990, .18, 'triangle', .12, .08); },
  bad: () => { tone(220, .22, 'sawtooth', .07); tone(160, .25, 'sawtooth', .07, .1); },
  click: () => tone(520, .05, 'square', .04),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, .22, 'triangle', .13, i * .12)),
  tick: () => tone(900, .04, 'square', .03),
  whoosh: () => { for (let i = 0; i < 8; i++) tone(300 + Math.random() * 900, .08, 'sawtooth', .02, i * .04); },
};
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

let timers = [];
const every = (fn, ms) => { const t = setInterval(fn, ms); timers.push(t); return t; };
const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
const clearTimers = () => { timers.forEach(t => { clearInterval(t); clearTimeout(t); }); timers = []; };

function show(id) {
  $$('.screen').forEach(s => s.classList.toggle('on', s.id === id));
  window.scrollTo(0, 0);
}

function sheet({ ok, title, text, btn = 'كمّل' }, cb) {
  const s = $('#sheet');
  s.className = 'sheet on ' + (ok === true ? 'ok' : ok === false ? 'bad' : 'info');
  s.innerHTML = `<div class="sheet-in"><div class="sh-ic">${ok === true ? '✔' : ok === false ? '✖' : 'i'}</div>
    <h4>${title}</h4><div class="sh-tx">${text}</div><button class="btn">${btn}</button></div>`;
  $('button', s).onclick = () => { s.className = 'sheet'; sfx.click(); cb && cb(); };
}
const closeSheet = () => { $('#sheet').className = 'sheet'; };

function confetti() {
  const c = $('#fx'), x = c.getContext('2d');
  c.width = innerWidth; c.height = innerHeight;
  const cols = ['#ffc21a', '#22c55e', '#3b82f6', '#ef4444', '#a855f7', '#fff'];
  const P = Array.from({ length: 150 }, () => ({ x: Math.random() * c.width, y: -20 - Math.random() * c.height * .6, vx: (Math.random() - .5) * 3, vy: 2 + Math.random() * 3.5, r: 5 + Math.random() * 6, a: Math.random() * 6, va: (Math.random() - .5) * .3, c: cols[Math.random() * cols.length | 0] }));
  let f = 0;
  (function loop() {
    x.clearRect(0, 0, c.width, c.height);
    P.forEach(p => { p.x += p.vx; p.y += p.vy; p.a += p.va; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); x.restore(); });
    if (++f < 240) requestAnimationFrame(loop); else x.clearRect(0, 0, c.width, c.height);
  })();
}

// ---------- home ----------
function rankOf(t) { let r = RANKS[0], n = null; RANKS.forEach((k, i) => { if (t >= k[0]) { r = k; n = RANKS[i + 1] || null; } }); return [r, n]; }
const unlocked = i => LEVELS[i].free || i === 0 || (S.stars[LEVELS[i - 1].id] || 0) > 0;

function home() {
  clearTimers(); closeSheet();
  if (WORLD) { const w = WORLD; WORLD = null; w.stop(); }
  const t = totalStars(), max = LEVELS.length * 3, [r, n] = rankOf(t);
  const greet = t === 0 ? 'أهلًا يا بطل! 👷 يلا نبدأ أول مهمة ونتعلم السلامة بالمرح.' : t >= max ? 'إنت بطل السلامة رسمي! 🏆 العب تاني وحسّن سرعتك.' : 'شغل عالي! كمّل المراحل واجمع النجوم ⭐';
  $('#home').innerHTML = `
  <header class="top"><div class="brand"><svg viewBox="0 0 100 100" class="logo mascot">${MASCOT}</svg><div><b>بطل السلامة</b><small>Safety Hero · HSE</small></div></div>
    <button class="ibtn" id="snd" aria-label="sound">${S.sound ? '🔊' : '🔇'}</button></header>
  <section class="hero"><div class="mascot">${mascot()}</div><div class="bubble"><span class="hi">${dayHi()}</span>${greet}<span class="tip">💡 ${HOME_TIPS[Math.random() * HOME_TIPS.length | 0]}</span></div></section>
  <section class="card rank"><div class="row"><span class="mut">رتبتك</span><b class="rk">${r[1]}</b></div>
    <div class="bar"><i style="width:${(t / max) * 100}%"></i></div>
    <div class="row mut sm"><span>⭐ ${t} من ${max}</span><span>${n ? `فاضل ${n[0] - t} ⭐ لـ «${n[1]}»` : 'وصلت للقمة!'}</span></div></section>
  <div id="upd"></div>
  ${[['solar', 'سوق البيك أب من الكامب للموقع، التزم بالسرعة، اعمل التصريح والـ TBT، وافحص المعدات واصطاد المخالفات', 'solar'], ['world', 'ادخل من البوابة، امشي وسط العمال والعربيات، واكتشف المخاطر بنفسك', '']].map(([id, more, cls]) => { const i = LEVELS.findIndex(l => l.id === id), l = LEVELS[i], st = S.stars[id] || 0;
    return `<button class="feat ${cls}" data-i="${i}"><span class="feat-new">${id === 'solar' ? 'جديد 🔥' : '3D'}</span><svg viewBox="0 0 100 100" class="feat-ic">${LICON[l.icon]}</svg>
      <span class="feat-tx"><b>${l.title}</b><small>${more}</small>
      <span class="stars">${[1, 2, 3].map(k => `<i class="${k <= st ? 'on' : ''}">★</i>`).join('')}</span></span><span class="feat-play">▶</span></button>`; }).join('')}
  <h3 class="sec">المراحل</h3>
  <section class="levels">${LEVELS.map((l, i) => { if (l.free) return '';
    const st = S.stars[l.id] || 0, op = unlocked(i);
    return `<button class="lv ${op ? '' : 'locked'}" data-i="${i}" style="--a:${l.c[0]};--b:${l.c[1]}">
      <span class="num">${i + 1}</span><svg viewBox="0 0 100 100" class="lv-ic">${op ? LICON[l.icon] : LICON.lock}</svg>
      <b>${l.title}</b><small>${l.sub}</small>
      <span class="stars">${[1, 2, 3].map(k => `<i class="${k <= st ? 'on' : ''}">★</i>`).join('')}</span></button>`;
  }).join('')}</section>
  <section class="card tip"><b>💡 معلومة سلامة</b><p>${HOME_TIPS[Math.random() * HOME_TIPS.length | 0]}</p></section>
  ${IN_APP ? '' : `<a class="dl" href="${APK_URL}"><span class="dl-ic">📲</span><span><b>نزّل التطبيق على الموبايل</b><small>Android APK · بيشتغل من غير نت</small></span></a>`}
  <footer>لعبة تعليمية للسلامة والصحة المهنية · <a href="#" id="ver">الإصدار ${VER ? VER.versionName : ''} · ما الجديد؟</a></footer>`;
  $('#ver').onclick = e => { e.preventDefault(); sfx.click(); whatsNew(true); };
  renderUpdate();
  $('#snd').onclick = () => { S.sound = !S.sound; save(); home(); sfx.click(); };
  $$('.lv, .feat').forEach(b => b.onclick = () => {
    const i = +b.dataset.i;
    if (!unlocked(i)) { sfx.bad(); buzz(60); b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 500); toast('خلّص المرحلة اللي قبلها الأول 🔒'); return; }
    sfx.click(); startLevel(i);
  });
  show('home');
}

function toast(m) {
  const t = $('#toast'); t.textContent = m; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 1800);
}

// ---------- play shell ----------
let cur = 0;
function startLevel(i) {
  clearTimers(); closeSheet(); cur = i;
  const l = LEVELS[i];
  $('#play').style.setProperty('--a', l.c[0]); $('#play').style.setProperty('--b', l.c[1]);
  $('#play .ptitle').innerHTML = `<b>${l.title}</b><small>${l.sub}</small>`;
  $('#play .hud').innerHTML = '';
  show('play');
  const area = $('#play .area');
  area.innerHTML = '';
  MODES[l.type](l, { area, hud: h => $('#play .hud').innerHTML = h, end: (sc, learn) => finish(i, sc, learn) });
}

function finish(i, score, learn = []) {
  clearTimers(); closeSheet();
  const l = LEVELS[i], st = score >= .9 ? 3 : score >= .7 ? 2 : score >= .5 ? 1 : 0, pct = Math.round(score * 100);
  const prev = S.stars[l.id] || 0, newBest = st > prev;
  if (newBest) S.stars[l.id] = st;
  S.best[l.id] = Math.max(S.best[l.id] || 0, pct); save();
  const msg = ['حاول تاني، إنت قدّها! 💪', 'كويس! تقدر تعمل أحسن 👍', 'ممتاز! شغل محترفين 👏', 'أسطوري! بطل سلامة حقيقي 🏆'][st];
  const nextOk = i < LEVELS.length - 1 && unlocked(i + 1);
  $('#result').innerHTML = `
    <div class="card res" style="--a:${l.c[0]};--b:${l.c[1]}">
      <div class="res-stars">${[1, 2, 3].map(k => `<span class="st ${k <= st ? 'on' : ''}" style="animation-delay:${.15 + k * .25}s">★</span>`).join('')}</div>
      <h2>${msg}</h2><div class="score">${pct}<small>%</small></div><p class="mut">${l.title} · ${l.sub}${newBest && st ? ' · <b class="gold">رقم قياسي جديد!</b>' : ''}</p>
    </div>
    ${learn.length ? `<div class="card learn"><h4>📘 راجع اللي اتعلمته</h4><ul>${learn.map(x => `<li class="${x.ok ? 'ok' : 'no'}"><b>${x.ok ? '✔' : '✖'} ${x.t}</b><span>${x.tip}</span></li>`).join('')}</ul></div>` : ''}
    <div class="actions">
      <button class="btn ghost" id="r-home">🏠 الرئيسية</button>
      <button class="btn ghost" id="r-again">↻ تاني</button>
      ${nextOk ? `<button class="btn" id="r-next">التالي ←</button>` : ''}
    </div>`;
  show('result');
  if (st) { sfx.win(); if (st >= 2) confetti(); } else sfx.bad();
  $('#r-home').onclick = () => { sfx.click(); home(); };
  $('#r-again').onclick = () => { sfx.click(); startLevel(i); };
  if (nextOk) $('#r-next').onclick = () => { sfx.click(); startLevel(i + 1); };
}

// ---------- mode: hazard hunt ----------
function hunt(l, api) {
  const sc = SCENES[l.scene], H = sc.hazards, n = H.length;
  const found = new Set(); let hearts = 5, time = 120, paused = false, hints = 2, over = false;
  const hud = () => api.hud(`<span class="pill">❤️ ${hearts}</span><span class="pill ${time <= 15 ? 'warn' : ''}">⏱ ${time}</span><span class="pill">🔍 ${found.size}/${n}</span>`);
  api.area.innerHTML = `
    <p class="instr">دوّر على <b>${n} مخاطر</b> في الصورة ودوس عليها. خلّي بالك: الضغطة الغلط بتاخد منك قلب ❤️</p>
    <div class="scene"><svg viewBox="0 0 400 600" id="sv">${sc.draw()}
      <g id="marks"></g>
      <g id="hits">${H.map(h => `<circle class="hit" data-id="${h.id}" cx="${h.x}" cy="${h.y}" r="${h.r}" fill="rgba(0,0,0,0)"/>`).join('')}</g></svg></div>
    <div class="row gap"><button class="btn ghost sm" id="hint">💡 تلميح (${hints})</button><span class="mut sm">التلميح بياخد 10 ثواني</span></div>`;
  hud();
  const sv = $('#sv'), marks = $('#marks');
  const pt = e => { const p = sv.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(sv.getScreenCTM().inverse()); };
  const end = () => {
    if (over) return; over = true;
    const score = (found.size / n) * .85 + (hearts / 5) * .15 * (found.size / n);
    later(() => api.end(score, H.map(h => ({ ok: found.has(h.id), t: h.t, tip: h.tip }))), 400);
  };
  sv.addEventListener('click', e => {
    if (paused || over) return;
    const hit = e.target.closest('.hit');
    if (hit && !found.has(hit.dataset.id)) {
      const h = H.find(x => x.id === hit.dataset.id); found.add(h.id);
      marks.insertAdjacentHTML('beforeend', `<g class="mark"><circle cx="${h.x}" cy="${h.y}" r="${h.r}" fill="rgba(34,197,94,.18)" stroke="#22c55e" stroke-width="4"/>
        <circle cx="${h.x + h.r * .7}" cy="${h.y - h.r * .7}" r="11" fill="#22c55e"/><path d="M${h.x + h.r * .7 - 5} ${h.y - h.r * .7} l4 4 l7 -8" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/></g>`);
      sfx.ok(); buzz(20); hud(); paused = true;
      sheet({ ok: true, title: h.t, text: h.tip, btn: found.size === n ? 'النتيجة 🎉' : 'كمّل التدوير' }, () => { paused = false; if (found.size === n) end(); });
    } else if (!hit) {
      const p = pt(e); hearts--; sfx.bad(); buzz([40, 30, 40]); hud();
      marks.insertAdjacentHTML('beforeend', `<g class="miss"><circle cx="${p.x}" cy="${p.y}" r="16" fill="rgba(239,68,68,.25)" stroke="#ef4444" stroke-width="3"/><path d="M${p.x - 6} ${p.y - 6} l12 12 M${p.x + 6} ${p.y - 6} l-12 12" stroke="#ef4444" stroke-width="3" stroke-linecap="round"/></g>`);
      const m = marks.lastElementChild; setTimeout(() => m.remove(), 900);
      $('.scene').classList.add('shake'); setTimeout(() => $('.scene') && $('.scene').classList.remove('shake'), 400);
      if (hearts <= 0) { paused = true; sheet({ ok: false, title: 'خلصت القلوب!', text: 'ركّز في الصورة أكتر المرة الجاية. هنراجع المخاطر اللي فاتتك في النتيجة.', btn: 'النتيجة' }, end); }
    }
  });
  $('#hint').onclick = () => {
    if (!hints || paused || over) return;
    const h = H.find(x => !found.has(x.id)); if (!h) return;
    hints--; time = Math.max(1, time - 10); hud(); sfx.click();
    $('#hint').textContent = `💡 تلميح (${hints})`;
    marks.insertAdjacentHTML('beforeend', `<circle class="hintc" cx="${h.x}" cy="${h.y}" r="${h.r + 6}" fill="none" stroke="#fde047" stroke-width="5" stroke-dasharray="10 8"/>`);
    const m = marks.lastElementChild; setTimeout(() => m.remove(), 2600);
  };
  every(() => {
    if (paused || over) return;
    time--; hud(); if (time <= 10 && time > 0) sfx.tick();
    if (time <= 0) { paused = true; sheet({ ok: false, title: 'الوقت خلص! ⏰', text: `لقيت ${found.size} من ${n}. شوف اللي فاتك في النتيجة.`, btn: 'النتيجة' }, end); }
  }, 1000);
}

// ---------- mode: PPE ----------
function ppe(l, api) {
  const tasks = shuffle(PPE_TASKS); let r = 0, pts = 0; const learn = [];
  const nm = ids => ids.map(id => PPE_ITEMS.find(x => x.id === id).name).join('، ');
  function round() {
    const t = tasks[r], sel = new Set();
    api.hud(`<span class="pill">مهمة ${r + 1}/${tasks.length}</span><span class="pill">⭐ ${pts % 1 ? pts.toFixed(1) : pts}</span>`);
    api.area.innerHTML = `
      <div class="card task"><div class="task-ic">${t.icon}</div><div><small class="mut">لبّس العامل للمهمة دي</small><b>${t.name}</b></div></div>
      <div class="ppe-wrap"><svg viewBox="0 0 200 300" class="dude">${BODY}${PPE_ORDER.map(id => `<g class="ov" data-ov="${id}">${OV[id]}</g>`).join('')}</svg></div>
      <div class="items">${PPE_ITEMS.map(it => `<button class="item" data-id="${it.id}"><svg viewBox="${it.box}">${OV[it.id]}</svg><span>${it.name}</span></button>`).join('')}</div>
      <button class="btn big" id="chk">جاهز للشغل ✔</button>`;
    $$('.item').forEach(b => b.onclick = () => {
      const id = b.dataset.id; sel.has(id) ? sel.delete(id) : sel.add(id);
      b.classList.toggle('on', sel.has(id)); $(`.ov[data-ov="${id}"]`).classList.toggle('show', sel.has(id)); sfx.click();
    });
    $('#chk').onclick = () => {
      if (!sel.size) { toast('اختار المهمات الأول 👆'); return; }
      const miss = t.req.filter(x => !sel.has(x)), wrong = [...sel].filter(x => !t.req.includes(x) && !t.ok.includes(x));
      const good = !miss.length && !wrong.length, half = !good && miss.length <= 1 && !wrong.length;
      pts += good ? 1 : half ? .5 : 0;
      learn.push({ ok: good, t: t.name, tip: t.why });
      good ? sfx.ok() : sfx.bad();
      if (good) $('.dude').classList.add('ready');
      const txt = (miss.length ? `<span class="tag no">ناقص: ${nm(miss)}</span>` : '') + (wrong.length ? `<span class="tag warn">مش مناسب هنا: ${nm(wrong)}</span>` : '') + `<br>${t.why}`;
      sheet({ ok: good ? true : half ? undefined : false, title: good ? 'العامل جاهز وفي أمان! 👷✔' : half ? 'قربت جدًا!' : 'العامل مش محمي كفاية', text: txt, btn: r < tasks.length - 1 ? 'المهمة الجاية' : 'النتيجة' },
        () => { r++; r < tasks.length ? round() : api.end(pts / tasks.length, learn); });
    };
  }
  round();
}

// ---------- mode: fire ----------
function fire(l, api) {
  const rounds = shuffle(FIRES); let r = 0, pts = 0, busy = false; const learn = [];
  function round() {
    const f = rounds[r], ob = FIRE_OBJ[f.o]; busy = false;
    api.hud(`<span class="pill">🔥 ${r + 1}/${rounds.length}</span><span class="pill">✔ ${pts}</span>`);
    api.area.innerHTML = `
      <div class="fire-scene"><svg viewBox="0 0 300 200" id="fs">
        <rect width="300" height="200" fill="#1e1b2e"/><rect y="172" width="300" height="28" fill="#2c2840"/>
        <circle cx="${ob.f[0]}" cy="${ob.f[1] - 40}" r="90" fill="#f97316" opacity=".16" class="glow"/>
        ${ob.d}${flames(...ob.f)}<g id="spray"></g></svg>
        <div class="alarm">🚨 حريقة!</div></div>
      <div class="card q"><b>${f.name}</b><small>${f.cls}</small><p class="mut sm">اختار الطفاية المناسبة:</p></div>
      <div class="exts">${shuffle(EXT).map(e => `<button class="ext" data-id="${e.id}"><svg viewBox="0 0 60 110">${extSvg(e.band)}</svg><b>${e.sub}</b><small>${e.name}</small></button>`).join('')}</div>`;
    $$('.ext').forEach(b => b.onclick = () => {
      if (busy) return; busy = true;
      const e = EXT.find(x => x.id === b.dataset.id), good = f.ok.includes(e.id);
      const best = f.ok.map(id => EXT.find(x => x.id === id).sub).join(' أو ');
      const sp = $('#spray');
      let parts = '';
      for (let k = 0; k < 40; k++) {
        const tx = ob.f[0] + (Math.random() - .5) * 90, ty = ob.f[1] - Math.random() * 70;
        parts += `<circle cx="10" cy="120" r="${2 + Math.random() * 4}" fill="${e.spray}" style="--tx:${tx - 10}px;--ty:${ty - 120}px;animation-delay:${k * 18}ms"/>`;
      }
      sp.innerHTML = parts; sfx.whoosh();
      if (good) {
        pts++; learn.push({ ok: true, t: f.name, tip: f.why });
        later(() => { $('.flames').classList.add('out'); $('.glow').classList.add('out'); const al = $('.alarm'); al.classList.add('off'); al.textContent = '✅ اتطفت!'; sfx.ok();
          api.hud(`<span class="pill">🔥 ${r + 1}/${rounds.length}</span><span class="pill">✔ ${pts}</span>`); }, 700);
        later(() => sheet({ ok: true, title: `برافو! ${e.sub} صح 🧯`, text: f.why, btn: r < rounds.length - 1 ? 'الحريقة الجاية' : 'النتيجة' }, next), 1700);
      } else {
        learn.push({ ok: false, t: f.name, tip: f.why });
        later(() => { $('.flames').classList.add('big'); sfx.bad(); buzz([60, 40, 60]); b.classList.add('wrong'); }, 700);
        later(() => sheet({ ok: false, title: `${e.sub} مش مناسبة هنا!`, text: `${f.why}<br><span class="tag ok">الصح: ${best}</span>`, btn: r < rounds.length - 1 ? 'الحريقة الجاية' : 'النتيجة' }, next), 1600);
      }
    });
  }
  function next() { r++; r < rounds.length ? round() : api.end(pts / rounds.length, learn); }
  round();
}

// ---------- mode: signs ----------
function signs(l, api) {
  const qs = shuffle(SIGNS).slice(0, 10); let r = 0, pts = 0; const learn = [];
  function round() {
    const s = qs[r];
    const same = shuffle(SIGNS.filter(x => x.id !== s.id && x.cat === s.cat)).slice(0, 2);
    const other = shuffle(SIGNS.filter(x => x.id !== s.id && !same.includes(x))).slice(0, 3 - same.length);
    const opts = shuffle([s, ...same, ...other]);
    api.hud(`<span class="pill">🪧 ${r + 1}/${qs.length}</span><span class="pill">✔ ${pts}</span>`);
    api.area.innerHTML = `
      <p class="instr">العلامة دي معناها إيه؟</p>
      <div class="sign-card"><svg viewBox="0 0 100 100" class="sign">${signSvg(s)}</svg></div>
      <div class="opts">${opts.map(o => `<button class="opt" data-id="${o.id}">${o.name}</button>`).join('')}</div>
      <div id="fb"></div>`;
    $$('.opt').forEach(b => b.onclick = () => {
      if ($('.opts').classList.contains('done')) return;
      $('.opts').classList.add('done');
      const good = b.dataset.id === s.id;
      $$('.opt').forEach(x => { if (x.dataset.id === s.id) x.classList.add('right'); });
      if (good) { pts++; sfx.ok(); buzz(20); } else { b.classList.add('wrong'); sfx.bad(); buzz([40, 30, 40]); }
      learn.push({ ok: good, t: s.name, tip: CAT[s.cat] });
      $('#fb').innerHTML = `<div class="card fb ${good ? 'ok' : 'no'}"><b>${good ? 'إجابة صح! ✔' : 'لأ، دي «' + s.name + '»'}</b><p>🎨 ${CAT[s.cat]}</p>
        <button class="btn" id="nx">${r < qs.length - 1 ? 'اللي بعدها ←' : 'النتيجة'}</button></div>`;
      $('#nx').onclick = () => { sfx.click(); r++; r < qs.length ? round() : api.end(pts / qs.length, learn); };
      $('#fb').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }
  round();
}

// ---------- mode: true / false ----------
function tf(l, api) {
  const qs = shuffle(TF).slice(0, 10); let r = 0, pts = 0, streak = 0; const learn = [];
  const LIM = 12;
  function round() {
    const [q, ans, why] = qs[r]; let left = LIM, done = false;
    const hud = () => api.hud(`<span class="pill">❓ ${r + 1}/${qs.length}</span><span class="pill">✔ ${pts}</span>${streak >= 2 ? `<span class="pill fire">🔥×${streak}</span>` : ''}`);
    hud();
    api.area.innerHTML = `
      <div class="timer"><i id="tb"></i></div>
      <div class="card tfq"><span class="qn">${r + 1}</span><p>${q}</p></div>
      <div class="tfb"><button class="tbtn yes" data-v="1">✔<span>صح</span></button><button class="tbtn no" data-v="0">✖<span>غلط</span></button></div>
      <div id="fb"></div>`;
    const tb = $('#tb');
    requestAnimationFrame(() => { tb.style.transition = `width ${LIM}s linear`; tb.style.width = '0%'; });
    const answer = v => {
      if (done) return; done = true; clearTimers();
      tb.style.transition = 'none'; tb.style.width = getComputedStyle(tb).width;
      const good = v === ans;
      if (good) { pts++; streak++; sfx.ok(); } else { streak = 0; sfx.bad(); buzz([40, 30, 40]); }
      hud();
      $$('.tbtn').forEach(b => { b.disabled = true; if ((b.dataset.v === '1') === ans) b.classList.add('right'); else if (v !== null && (b.dataset.v === '1') === v) b.classList.add('wrong'); });
      learn.push({ ok: good, t: q, tip: why });
      $('#fb').innerHTML = `<div class="card fb ${good ? 'ok' : 'no'}"><b>${v === null ? '⏰ الوقت خلص!' : good ? 'برافو! ✔' : 'للأسف ✖'}</b><p>${why}</p>
        <button class="btn" id="nx">${r < qs.length - 1 ? 'السؤال الجاي ←' : 'النتيجة'}</button></div>`;
      $('#nx').onclick = () => { sfx.click(); r++; r < qs.length ? round() : api.end(pts / qs.length, learn); };
    };
    $$('.tbtn').forEach(b => b.onclick = () => answer(b.dataset.v === '1'));
    every(() => { left--; if (left <= 3 && left > 0) sfx.tick(); if (left <= 0) answer(null); }, 1000);
  }
  round();
}

// ---------- mode: quiz (multiple choice per topic) ----------
function quiz(l, api) {
  const qs = shuffle(QUIZ[l.bank]).slice(0, 8); let r = 0, pts = 0, streak = 0; const learn = [];
  const LIM = 25;
  function round() {
    const [q, right, wrongs, why] = qs[r], opts = shuffle([right, ...wrongs]); let left = LIM, done = false;
    const hud = () => api.hud(`<span class="pill">${l.emoji} ${r + 1}/${qs.length}</span><span class="pill">✔ ${pts}</span>${streak >= 2 ? `<span class="pill fire">🔥×${streak}</span>` : ''}`);
    hud();
    api.area.innerHTML = `<div class="timer"><i id="tb"></i></div>
      <div class="card tfq"><span class="qn">${r + 1}</span><p>${q}</p></div>
      <div class="opts">${opts.map((o, i) => `<button class="opt" data-i="${i}">${o}</button>`).join('')}</div><div id="fb"></div>`;
    const tb = $('#tb'); requestAnimationFrame(() => { tb.style.transition = `width ${LIM}s linear`; tb.style.width = '0%'; });
    const answer = i => {
      if (done) return; done = true; clearTimers(); tb.style.transition = 'none'; tb.style.width = getComputedStyle(tb).width;
      const good = i !== null && opts[i] === right;
      if (good) { pts++; streak++; sfx.ok(); buzz(20); } else { streak = 0; sfx.bad(); buzz([40, 30, 40]); }
      hud();
      $$('.opt').forEach(b => { if (opts[+b.dataset.i] === right) b.classList.add('right'); else if (+b.dataset.i === i) b.classList.add('wrong'); });
      learn.push({ ok: good, t: q, tip: `${right}. ${why}` });
      $('#fb').innerHTML = `<div class="card fb ${good ? 'ok' : 'no'}"><b>${i === null ? '⏰ الوقت خلص!' : good ? 'برافو! ✔' : 'للأسف ✖'}</b><p>${why}</p>
        <button class="btn" id="nx">${r < qs.length - 1 ? 'السؤال الجاي ←' : 'النتيجة'}</button></div>`;
      $('#nx').onclick = () => { sfx.click(); r++; r < qs.length ? round() : api.end(pts / qs.length, learn); };
      $('#fb').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
    $$('.opt').forEach(b => b.onclick = () => answer(+b.dataset.i));
    every(() => { left--; if (left <= 3 && left > 0) sfx.tick(); if (left <= 0) answer(null); }, 1000);
  }
  round();
}

// ---------- mode: 3D world (world.js, loaded on demand) ----------
let WORLD = null;
function world(l, api) {
  api.area.innerHTML = `<div class="loading"><div class="spin"></div><p>جاري تجهيز الموقع…</p></div>`;
  import('./world.js?v=13').then(m => m.startWorld({
    tone, sfx, buzz,
    onEnd: (sc, learn) => { WORLD = null; api.end(sc, learn); },
    onExit: () => { WORLD = null; home(); },
  })).then(w => { if ($('#play').classList.contains('on')) WORLD = w; else w.stop(); })
    .catch(e => sheet({ ok: false, title: 'الجهاز ده مش قادر يشغّل الـ 3D', text: 'جرّب من موبايل أحدث أو حدّث Chrome / Android System WebView.<br><small>' + (e && e.message || e) + '</small>', btn: 'رجوع' }, home));
}

function solar(l, api) {
  api.area.innerHTML = `<div class="loading"><div class="spin"></div><p>جاري تجهيز موقع الطاقة الشمسية…</p></div>`;
  let day = 1; try { day = +localStorage.getItem('sh_solar_day') || 1; } catch (e) {}
  import('./solar.js?v=13').then(m => m.startSolar({
    tone, sfx, buzz, day,
    restart: () => { WORLD = null; solar(l, api); },
    onEnd: (sc, learn) => { WORLD = null; api.end(sc, learn); },
    onExit: () => { WORLD = null; home(); },
  })).then(w => { if ($('#play').classList.contains('on')) WORLD = w; else w.stop(); })
    .catch(e => sheet({ ok: false, title: 'الجهاز ده مش قادر يشغّل الـ 3D', text: 'جرّب من موبايل أحدث أو حدّث Chrome / Android System WebView.<br><small>' + (e && e.message || e) + '</small>', btn: 'رجوع' }, home));
}

const MODES = { hunt, ppe, fire, signs, tf, world, solar, quiz };
// emoji icons for the quiz levels
LEVELS.forEach(l => { if (l.emoji && !l.icon) { l.icon = 'e-' + l.id; LICON[l.icon] = `<circle cx="50" cy="50" r="44" fill="rgba(255,255,255,.22)"/><text x="50" y="52" font-size="50" text-anchor="middle" dominant-baseline="central">${l.emoji}</text>`; } });

// ---------- versions: what's new + in-app updates ----------
let VER = null, REMOTE = null, UPD = { state: 'idle', pct: 0 };
const SITE = 'https://ahmedamgod.github.io/safety-game/';
const appCode = () => { try { return IN_APP && window.Android ? +Android.versionCode() : 0; } catch (e) { return 0; } };
function whatsNew(all) {
  if (!VER) return;
  const list = all ? [{ v: VER.versionName, date: VER.date, notes: VER.notes }, ...(VER.history || [])] : [{ v: VER.versionName, date: VER.date, notes: VER.notes }];
  sheet({ title: all ? '📋 سجل التحديثات' : `🎉 الجديد في الإصدار ${VER.versionName}`,
    text: list.map(x => `<div class="wn"><b>الإصدار ${x.v}${x.date ? ' · ' + x.date : ''}</b><ul>${x.notes.map(n => `<li>${n}</li>`).join('')}</ul></div>`).join(''), btn: 'تمام 👍' });
}
const nativeCode = () => { try { return window.Android && Android.nativeCode ? +Android.nativeCode() : 1; } catch (e) { return 1; } };
// internal update = only the game files are downloaded (no APK install); a new APK is needed only when version.json "native" says so
const hotOK = () => !!(REMOTE && window.Android && Android.hotUpdate && (REMOTE.native || 1) <= nativeCode());
function renderUpdate() {
  const el = $('#upd'); if (!el) return;
  if (!REMOTE || !IN_APP || !(REMOTE.versionCode > appCode())) { el.innerHTML = ''; return; }
  const st = UPD.state, busy = st === 'dl', perm = st === 'perm', fail = st === 'fail', ready = st === 'ready', notyet = st === 'notyet';
  el.innerHTML = `<div class="upd card"><div class="upd-h"><span class="upd-ic">${ready ? '✅' : '⬆️'}</span><div><b>${ready ? 'التحديث نزل!' : 'فيه تحديث جديد! الإصدار ' + REMOTE.versionName}</b><small>${REMOTE.date || ''}</small></div></div>
    <ul>${(REMOTE.notes || []).map(n => `<li>${n}</li>`).join('')}</ul>
    ${ready ? `<div class="bar"><i style="width:100%"></i></div><p class="sm"><b>هيتم إعادة تشغيل التطبيق</b> عشان التحديث ينزل… <span id="upd-cd">3</span></p>`
      : busy ? `<div class="bar"><i style="width:${UPD.pct}%"></i></div><p class="mut sm">${UPD.pct >= 90 && hotOK() ? 'بيجهّز الملفات…' : 'جاري التحميل…'} ${UPD.pct}%</p>`
      : perm ? `<p class="sm">اسمح للتطبيق بتثبيت التحديث: فعّل <b>Allow from this source</b> وارجع هنا.</p><button class="btn big" id="upd-go">ثبّت التحديث</button>`
      : `${fail ? '<p class="sm" style="color:#fca5a5">التحميل فشل، اتأكد من النت وجرّب تاني.</p>' : ''}${notyet ? '<p class="sm" style="color:#fde68a">التحديث لسه بيتجهز ⏳ جرّب كمان دقيقتين.</p>' : ''}<button class="btn big" id="upd-go">حدّث دلوقتي ⬇️</button>`}</div>`;
  const b = $('#upd-go'); if (b) b.onclick = () => {
    sfx.click(); UPD = { state: 'dl', pct: 0 }; renderUpdate();
    try { if (hotOK()) Android.hotUpdate(REMOTE.versionCode); else Android.downloadUpdate(); } catch (e) { location.href = APK_URL; }
  };
  if (ready && !UPD.t) {
    let n = 3; UPD.t = setInterval(() => { n--; const c = $('#upd-cd'); if (c) c.textContent = n;
      if (n <= 0) { clearInterval(UPD.t); $('#splash')?.classList.remove('gone'); setTimeout(() => { try { Android.restart(); } catch (e) { location.reload(); } }, 300); } }, 1000);
  }
}
// called by the Android app while downloading/installing the update
window.onUpdateProgress = p => { if (UPD.state === 'ready') return; UPD = { state: 'dl', pct: p }; renderUpdate(); };
window.onUpdateState = s => { UPD = { state: s, pct: UPD.pct, t: UPD.t }; renderUpdate(); if (s === 'fail') toast('التحميل فشل ❌'); };
function loadVersions() {
  fetch('version.json?t=' + Date.now()).then(r => r.json()).then(v => {
    VER = v;
    const f = $('#ver'); if (f) f.textContent = `الإصدار ${v.versionName} · ما الجديد؟`;
    if (S.seenVer !== v.versionCode) { const first = !S.seenVer && !Object.keys(S.stars).length; S.seenVer = v.versionCode; save(); if (!first) setTimeout(() => whatsNew(false), 1300); }
  }).catch(() => {});
  if (IN_APP) fetch(SITE + 'version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.json()).then(v => { REMOTE = v; renderUpdate(); }).catch(() => {});
}

// Android back button (called by the app): true = handled, false = let the app close.
window.appBack = () => {
  if (WORLD) return WORLD.back();
  if ($('#sheet').classList.contains('on') && !$('#play').classList.contains('on')) { closeSheet(); return true; }
  if ($('#home').classList.contains('on')) return false;
  sfx.click(); home(); return true;
};

// ---------- boot ----------
document.addEventListener('DOMContentLoaded', () => {
  $('#back').onclick = () => { sfx.click(); home(); };
  home();
  loadVersions();
  setTimeout(() => $('#splash').classList.add('gone'), 2000);
  if (!IN_APP && location.protocol.startsWith('http') && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
});
