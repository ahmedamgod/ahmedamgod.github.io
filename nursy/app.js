/* =====================================================================
   نيرسورا Nursora — لعبة تعليمية لطلاب كلية التمريض
   ---------------------------------------------------------------------
   الملف ده فيه جزئين:
     الجزء (١) بنك الأسئلة  ← أول الملف، سهل التعديل والإضافة.
     الجزء (٢) محرك اللعبة  ← الشاشات، النقاط، المستويات، الشارات، الحفظ، الرسومات.

   ▸ إزاي تضيف سؤال؟
     روح للمادة والمستوى، وضيف سطر جوه questions بواحدة من الصيغ دي:
       اختيار من متعدد:  { t:'mcq',  q:'السؤال', o:['الصح','غلط','غلط','غلط'], a:0, e:'الشرح' }
                         (الإجابة الصحيحة دايمًا أول اختيار a:0، والتطبيق بيخلط الترتيب لوحده)
       صح وخطأ:          { t:'tf',   q:'العبارة', a:true,  e:'الشرح' }
       توصيل:            { t:'match',q:'وصّل ...', p:[['كلمة','معناها'], ['..','..'], ['..','..'], ['..','..']], e:'الشرح' }
       ملء فراغ:         { t:'fill', q:'جملة فيها ____ مكان الكلمة', a:'الكلمة', o:['الكلمة','بديل','بديل','بديل'], e:'الشرح' }

   ▸ إزاي تضيف مستوى؟  ضيف { title:'اسم المستوى', questions:[ ... ] } جوه levels.
   ▸ إزاي تضيف مادة؟   انسخ بلوك QUESTION_BANK.push({...}) وغيّر id (فريد بالإنجليزي) و year و title.
       الأيقونات المتاحة icon: heart, lungs, syringe, stethoscope, scalpel, heartbeat, brain, clipboard, book, cell, pill, kidney
   ▸ إزاي تضيف فرقة دراسية جديدة؟  المواد بتتجمع حسب year، وأسماء الفرق في YEARS تحت.
       فرقة مفيهاش مواد لسه بتظهر "قريبًا".

   ملاحظة: الأسئلة بالإنجليزي زي الامتحان، والشرح بالعربي المصري مع المصطلحات الإنجليزية.
   ===================================================================== */

'use strict';

/* ---------- الفرق الدراسية (ضيف هنا أي فرقة جديدة) ---------- */
const YEARS = [
  { id: 1, title: 'الفرقة الأولى' },
  { id: 2, title: 'الفرقة الثانية' },
  { id: 3, title: 'الفرقة الثالثة' },
  { id: 4, title: 'الفرقة الرابعة' }
];

/* =====================================================================
   الجزء (١): بنك الأسئلة — كل مادة في بلوك لوحدها
   ===================================================================== */
const QUESTION_BANK = [];

/* ---------------------------------------------------------------
   مادة: التمريض الباطني والجراحي — نظري
   المصدر: كتاب General Medical Surgical Nursing — جامعة أسوان
---------------------------------------------------------------- */
QUESTION_BANK.push({
  id: 'ms-theory',
  year: 1,
  title: 'باطني وجراحي — نظري',
  en: 'Medical-Surgical Nursing (Theory)',
  icon: 'lungs',
  color: '#e11d48',
  levels: [
    {
      title: 'الجهاز التنفسي العلوي',
      questions: [
        { t: 'mcq', q: 'The right lung has how many lobes?', o: ['Three', 'Two', 'Four', 'One'], a: 0, e: 'الرئة اليمين 3 فصوص، والشمال فصين بس وفيها الـ cardiac notch علشان مكان القلب.' },
        { t: 'mcq', q: 'Which substance prevents alveolar collapse?', o: ['Surfactant', 'Mucus', 'Histamine', 'Bile'], a: 0, e: 'الـ Surfactant بيفرزه الجهاز التنفسي السفلي وبيمنع انهيار الحويصلات الهوائية.' },
        { t: 'tf', q: 'Gas exchange between alveoli and capillaries occurs by passive diffusion.', a: true, e: 'صح. جدران الحويصلات والشعيرات رقيقة جداً فالغازات بتنتقل بالـ passive diffusion: الـ O2 من الحويصلة للدم والـ CO2 العكس.' },
        { t: 'mcq', q: 'Allergic rhinitis is a hypersensitivity reaction mediated by:', o: ['IgE', 'IgG', 'IgM', 'IgA'], a: 0, e: 'الـ Allergic rhinitis تفاعل حساسية بالـ IgE: الأجسام المضادة بتلزق على الـ mast cells وبتطلع histamine عند التعرض التاني.' },
        { t: 'mcq', q: 'Which feature differentiates non-allergic from allergic rhinitis?', o: ['Nasal and eye itching are less prominent', 'Watery discharge', 'Nasal congestion', 'Sneezing'], a: 0, e: 'في الـ non-allergic مفيش IgE ولا mast cells، فالحكة في الأنف والعين أقل وضوحاً.' },
        { t: 'mcq', q: 'The most common bacterial cause of pharyngitis is:', o: ['Group A Streptococcus', 'Staphylococcus aureus', 'E. coli', 'Pseudomonas'], a: 0, e: 'الـ Pharyngitis غالباً فيروسي، والبكتيري أشهره Group A Streptococcus.' },
        { t: 'mcq', q: 'The test used for suspected streptococcal pharyngitis is:', o: ['Rapid antigen detection test / throat culture', 'Sputum AFB', 'Mantoux test', 'Blood glucose'], a: 0, e: 'التشخيص: Rapid antigen detection test أو throat culture.' },
        { t: 'match', q: 'وصّل الحالة بتعريفها', p: [['Allergic rhinitis', 'IgE response to inhaled allergens'], ['Pharyngitis', 'Inflammation of the pharynx'], ['Tonsillitis', 'Infection of the palatine tonsils'], ['Non-allergic rhinitis', 'Nasal symptoms without IgE response']], e: 'كل حالة بالتعريف بتاعها كما في الكتاب.' },
        { t: 'mcq', q: 'A serious complication of tonsillitis is:', o: ['Peritonsillar abscess', 'Hypoglycemia', 'Cataract', 'Hepatitis'], a: 0, e: 'مضاعفات اللوز: خراج حوالين اللوزة (peritonsillar abscess)، انسداد مجرى الهوا، جفاف، وتكرار العدوى.' },
        { t: 'tf', q: 'Prolonged use of topical nasal decongestants should be avoided.', a: true, e: 'صح. الكتاب بيأكد على تجنب الاستخدام الطويل لبخاخات الاحتقان الموضعية.' },
        { t: 'fill', q: 'Tonsillectomy may be considered in patients with ____ or complicated tonsillitis.', a: 'recurrent', o: ['recurrent', 'mild', 'viral', 'first-time'], e: 'استئصال اللوز بيتعمل في حالات التكرار (recurrent) أو المضاعفات.' },
        { t: 'mcq', q: 'Diaphragmatic breathing is observed by movement of the:', o: ['Abdomen', 'Shoulders', 'Neck', 'Upper chest only'], a: 0, e: 'التنفس البطني (diaphragmatic) بيبان من حركة البطن، والصدري (costal) من حركة الصدر لفوق وبرّه.' }
      ]
    },
    {
      title: 'الجهاز التنفسي السفلي',
      questions: [
        { t: 'mcq', q: 'Chronic bronchitis is defined as productive cough lasting at least:', o: ['3 months/year for 2 consecutive years', '2 weeks', '1 month for 1 year', '6 months once'], a: 0, e: 'الـ Chronic bronchitis: كحة ببلغم 3 شهور في السنة لمدة سنتين متتاليتين.' },
        { t: 'mcq', q: 'About what percentage of bronchitis infections are viral?', o: ['90%', '10%', '50%', '30%'], a: 0, e: '90% من عدوى الشعب الهوائية فيروسية و10% بكتيرية.' },
        { t: 'mcq', q: 'Asthma symptoms typically worsen:', o: ['At night or early morning', 'After meals only', 'At noon', 'During sleep in summer only'], a: 0, e: 'الربو: نوبات صفير وضيق نفس وكحة خصوصاً بالليل أو الصبح بدري.' },
        { t: 'mcq', q: 'A LATE sign of asthma is:', o: ['Cyanosis', 'Cough', 'Wheezing', 'Tachypnea'], a: 0, e: 'العلامات المبكرة: كحة، صفير، ضيق نفس، استخدام عضلات مساعدة. المتأخرة: زرقان (cyanosis) وأعراض احتباس CO2.' },
        { t: 'match', q: 'وصّل نوع الربو بسببه', p: [['Extrinsic asthma', 'Allergens like pollen & dust mites'], ['Intrinsic asthma', 'Infections, cold air, stress'], ['Occupational asthma', 'Workplace chemicals'], ['Exercise-induced', 'During or after physical activity']], e: 'Extrinsic = allergic، Intrinsic = non-allergic، والباقي حسب المحفز.' },
        { t: 'mcq', q: 'Status asthmaticus means:', o: ['Severe prolonged asthma attack', 'Mild seasonal asthma', 'Asthma in children', 'Controlled asthma'], a: 0, e: 'الـ Status asthmaticus نوبة ربو شديدة ومطولة ومش بتستجيب للعلاج العادي.' },
        { t: 'mcq', q: 'COPD mainly includes:', o: ['Chronic bronchitis and emphysema', 'Asthma and pneumonia', 'TB and lung cancer', 'Pharyngitis and rhinitis'], a: 0, e: 'COPD مرض مزمن تقدمي بانسداد مش قابل للرجوع تماماً، وبيشمل الـ chronic bronchitis والـ emphysema.' },
        { t: 'mcq', q: 'The most important risk factor for COPD is:', o: ['Cigarette smoking', 'Obesity', 'High sugar intake', 'Pregnancy'], a: 0, e: 'التدخين أهم عامل خطورة، والتوقف عنه أول هدف في الخطة التمريضية.' },
        { t: 'mcq', q: 'Pursed-lip breathing helps the COPD patient by:', o: ['Slowing expiration and preventing small airway collapse', 'Increasing respiratory rate', 'Drying secretions', 'Stopping cough'], a: 0, e: 'التنفس بالشفايف المزمومة بيبطّأ الزفير ويمنع انهيار الشعب الصغيرة ويتحكم في معدل وعمق التنفس.' },
        { t: 'tf', q: 'High concentrations of oxygen should be avoided in COPD patients.', a: true, e: 'صح. الأكسجين العالي ممكن يشيل آخر محفز للتنفس (hypoxic drive) عند مريض COPD.' },
        { t: 'mcq', q: 'Cor pulmonale is:', o: ['Right-sided heart failure due to lung disease', 'Left-sided heart failure', 'Lung cancer', 'Pleural effusion'], a: 0, e: 'الـ Cor pulmonale فشل الجانب الأيمن من القلب بسبب مرض رئوي مزمن زي COPD.' },
        { t: 'fill', q: 'Directed coughing: slow maximal inspiration, breath-holding, then ____ coughs.', a: 'two or three', o: ['two or three', 'ten', 'one long', 'no'], e: 'الـ directed cough: شهيق بطيء عميق، حبس النفس ثواني، وبعدين 2-3 كحات.' }
      ]
    },
    {
      title: 'الدرن والالتهاب الرئوي',
      questions: [
        { t: 'mcq', q: 'TB is caused by:', o: ['Mycobacterium tuberculosis', 'Streptococcus pneumoniae', 'H. pylori', 'Candida'], a: 0, e: 'الدرن سببه Mycobacterium tuberculosis (نوع بشري وبقري Bovine).' },
        { t: 'mcq', q: 'The PPD (Mantoux) test is injected:', o: ['Intradermally on the flexor forearm', 'IM in the deltoid', 'Subcutaneously in the abdomen', 'IV'], a: 0, e: 'الـ Tuberculin test بيتحقن intradermal في السطح الأمامي (flexor) للساعد.' },
        { t: 'mcq', q: 'The tuberculin reaction is read after:', o: ['48–72 hours', '15 minutes', '1 week', '24 hours only'], a: 0, e: 'التفاعل بيتقرأ بعد 48-72 ساعة، وبنقيس الـ induration (الانتفاخ الصلب) بالمليمتر.' },
        { t: 'mcq', q: 'A positive tuberculin test is induration of not less than:', o: ['5 mm', '1 mm', '20 mm', '50 mm'], a: 0, e: 'حسب الكتاب: انتفاخ صلب لا يقل عن 5 مم = إيجابي، لكنه مش معناه إن الدرن نشط.' },
        { t: 'tf', q: 'A false-positive tuberculin test may occur in people who received BCG vaccine.', a: true, e: 'صح. اللي واخد BCG ممكن يطلع عنده إيجابي كاذب.' },
        { t: 'mcq', q: 'The initial phase of TB treatment (INH, rifampin, pyrazinamide, ethambutol) lasts:', o: ['8 weeks', '2 weeks', '1 year', '3 days'], a: 0, e: 'المرحلة الأولى 4 أدوية يومياً لمدة 8 أسابيع، وبعدها continuation phase بـ INH + rifampin لمدة 4 أو 7 شهور.' },
        { t: 'mcq', q: 'Pyridoxine (Vit B6) is given with INH to prevent:', o: ['Peripheral neuropathy', 'Hepatitis', 'Orange urine', 'Hearing loss'], a: 0, e: 'فيتامين B6 بيمنع الـ peripheral neuropathy اللي بيعملها الـ INH.' },
        { t: 'mcq', q: 'Orange-colored tears and urine are a side effect of:', o: ['Rifampin', 'INH', 'Insulin', 'Aspirin'], a: 0, e: 'الـ Rifampin بيلوّن الدموع والبول برتقالي، وممكن يبقّع العدسات اللاصقة فنستخدم نضارة.' },
        { t: 'mcq', q: 'A hospitalized patient with active TB should be placed in:', o: ['Negative pressure room', 'Positive pressure room', 'Open ward', 'ICU always'], a: 0, e: 'غرفة ضغط سلبي (negative pressure) علشان الرذاذ ميخرجش لما الباب يتفتح.' },
        { t: 'mcq', q: 'Hospital-acquired pneumonia occurs more than ____ after admission.', o: ['48 hours', '6 hours', '2 weeks', '1 month'], a: 0, e: 'الـ HAP = التهاب رئوي يظهر بعد أكتر من 48 ساعة من الدخول.' },
        { t: 'mcq', q: 'The most common cause of community-acquired pneumonia is:', o: ['Streptococcus pneumoniae', 'Pseudomonas', 'MRSA', 'Acinetobacter'], a: 0, e: 'الـ Pneumococcus (S. pneumoniae) أشهر سبب للـ CAP، أما الـ gram-negative فأشهر في الـ HAP.' },
        { t: 'tf', q: 'A productive cough in pneumonia should be suppressed.', a: false, e: 'غلط. منكتمش الكحة المنتجة (productive)، المثبطات تتدي بس لو الكحة جافة ومرهقة.' },
        { t: 'match', q: 'وصّل', p: [['Night sweats & low-grade fever', 'Tuberculosis'], ['Pleuritic chest pain & crackles', 'Pneumonia'], ['Wheezing at night', 'Asthma'], ['Cough 3 months for 2 years', 'Chronic bronchitis']], e: 'كل عرض مميز للمرض بتاعه.' },
        { t: 'fill', q: 'TB patients should take their medications on an ____ stomach.', a: 'empty', o: ['empty', 'full', 'acidic', 'cold'], e: 'أدوية الدرن على معدة فاضية أو قبل الأكل بساعة، ونتجنب الأكل الغني بالهستامين زي التونة والجبنة القديمة.' }
      ]
    },
    {
      title: 'القلب والتهاباته',
      questions: [
        { t: 'mcq', q: 'The natural pacemaker of the heart is the:', o: ['SA node', 'AV node', 'Bundle of His', 'Purkinje fibers'], a: 0, e: 'الترتيب: SA node ← AV node ← Bundle of His ← Bundle branches ← Purkinje fibers.' },
        { t: 'mcq', q: 'The mitral (bicuspid) valve lies between:', o: ['Left atrium and left ventricle', 'Right atrium and right ventricle', 'Right ventricle and pulmonary artery', 'Left ventricle and aorta'], a: 0, e: 'Mitral بين الأذين والبطين الشمال، Tricuspid بين اليمين، Pulmonary بين البطين اليمين والشريان الرئوي، Aortic بين البطين الشمال والأورطي.' },
        { t: 'mcq', q: 'Cardiac output equals:', o: ['Heart rate × Stroke volume', 'BP × HR', 'Stroke volume ÷ HR', 'Preload + Afterload'], a: 0, e: 'CO = HR × SV، والطبيعي 4-8 لتر/دقيقة.' },
        { t: 'tf', q: 'Arteries carry oxygenated blood away from the heart except the pulmonary artery.', a: true, e: 'صح. الشريان الرئوي هو الاستثناء لأنه بيشيل دم غير مؤكسج للرئة.' },
        { t: 'mcq', q: 'Pericarditis chest pain is typically relieved by:', o: ['Sitting up and leaning forward', 'Lying flat', 'Eating', 'Deep breathing'], a: 0, e: 'ألم الـ pericarditis حاد وطاعن وبيخف لما المريض يقعد ويميل لقدام، ومعاه pericardial friction rub.' },
        { t: 'mcq', q: 'A life-threatening complication of pericardial effusion is:', o: ['Cardiac tamponade', 'Pneumonia', 'Anemia', 'Gastritis'], a: 0, e: 'تجمع السائل يضغط على القلب = cardiac tamponade: هبوط ضغط، أصوات قلب مكتومة، انتفاخ أوردة الرقبة.' },
        { t: 'mcq', q: 'Osler nodes and Janeway lesions are signs of:', o: ['Infective endocarditis', 'Myocarditis', 'Hypertension', 'Rheumatic fever'], a: 0, e: 'Osler nodes: عقد مؤلمة في الصوابع. Janeway lesions: بقع غير مؤلمة في الكفوف والقدم. ومعاهم splinter hemorrhages — كلها علامات endocarditis.' },
        { t: 'mcq', q: 'The essential test to identify the organism in endocarditis is:', o: ['Blood cultures', 'Chest X-ray', 'ECG', 'Urine analysis'], a: 0, e: 'الـ Blood cultures أساسية لتحديد الميكروب، والـ Echo (TTE/TEE) بيكشف الـ vegetations.' },
        { t: 'match', q: 'وصّل الطبقة بالمرض', p: [['Pericardium', 'Pericarditis'], ['Myocardium', 'Myocarditis'], ['Endocardium / valves', 'Endocarditis'], ['Heart valves after strep', 'Rheumatic heart disease']], e: 'التهاب الغلاف = pericarditis، العضلة = myocarditis، البطانة والصمامات = endocarditis.' },
        { t: 'mcq', q: 'Rheumatic heart disease most commonly affects the:', o: ['Mitral valve', 'Tricuspid valve', 'Pulmonary valve', 'Coronary artery'], a: 0, e: 'الحمى الروماتيزمية بتضرب الصمام الميترالي أكتر، يليه الأورطي.' },
        { t: 'mcq', q: 'Rheumatic fever follows untreated infection with:', o: ['Group A β-hemolytic streptococcus', 'H. pylori', 'Hepatitis B', 'Mycobacterium'], a: 0, e: 'بتيجي بعد التهاب حلق بالـ Group A β-hemolytic strep مش متعالج كويس، غالباً في سن 5-15 سنة.' },
        { t: 'mcq', q: 'Chorea in rheumatic fever means:', o: ['Involuntary jerky movements', 'Skin rash', 'Joint swelling', 'Heart murmur'], a: 0, e: 'الـ Chorea حركات لا إرادية متقطعة. والـ erythema marginatum طفح جلدي، والـ subcutaneous nodules عقد غير مؤلمة.' },
        { t: 'fill', q: 'Long-term prophylaxis after rheumatic fever: long-acting penicillin ____ units IM for adults every 4 weeks.', a: '1,200,000', o: ['1,200,000', '600,000', '50,000', '10,000,000'], e: 'للكبار 1,200,000 وحدة وللأطفال 600,000 وحدة IM كل 4 أسابيع.' },
        { t: 'tf', q: 'Myocarditis patients should avoid strenuous exercise during recovery.', a: true, e: 'صح. الراحة وتجنب المجهود العنيف أساس علاج الـ myocarditis.' }
      ]
    },
    {
      title: 'الضغط وفشل القلب',
      questions: [
        { t: 'mcq', q: 'Hypertension is a persistent BP of:', o: ['≥ 140/90 mmHg', '≥ 120/80 mmHg', '≥ 100/60 mmHg', '≥ 160/110 only'], a: 0, e: 'التعريف في الكتاب: ضغط ≥ 140/90 في قياسات متكررة.' },
        { t: 'mcq', q: 'Primary (essential) hypertension accounts for:', o: ['90–95% of cases', '5–10%', '50%', '1%'], a: 0, e: 'الـ Primary الأشهر (90-95%) ومالوش سبب واحد محدد، والـ Secondary (5-10%) له سبب.' },
        { t: 'mcq', q: 'Hypertension is called the "silent killer" because:', o: ['Most patients are asymptomatic', 'It kills during sleep', 'It has no treatment', 'It affects only the elderly'], a: 0, e: 'لأن أغلب المرضى مالهمش أعراض خصوصاً في الأول.' },
        { t: 'match', q: 'وصّل المرحلة (AHA) بالقراءة', p: [['Normal', '<120 / <80'], ['Elevated', '120–129 / <80'], ['Stage 1', '130–139 or 80–89'], ['Stage 2', '≥140 or ≥90']], e: 'تصنيف الـ AHA كما في الكتاب، والـ crisis > 180 و/أو > 120.' },
        { t: 'mcq', q: 'White coat hypertension means:', o: ['High BP in clinic, normal outside', 'Normal in clinic, high outside', 'High systolic only', 'BP not responding to drugs'], a: 0, e: 'White coat: عالي في العيادة بس. Masked: العكس (طبيعي في العيادة وعالي برّه).' },
        { t: 'match', q: 'وصّل الدواء بمجموعته', p: [['Enalapril', 'ACE inhibitor'], ['Atenolol', 'Beta blocker'], ['Amlodipine', 'Calcium channel blocker'], ['Losartan', 'ARB']], e: 'Enalapril/Lisinopril = ACEI، Atenolol/Metoprolol = BB، Amlodipine/Verapamil = CCB، Losartan/Valsartan = ARB.' },
        { t: 'mcq', q: 'The DASH diet emphasizes:', o: ['Fruits, vegetables and limited sodium', 'High salt and red meat', 'Sweets and fats', 'Fasting only'], a: 0, e: 'DASH: فواكه وخضار، حبوب كاملة، ألبان قليلة الدسم، وتقليل الملح والدهون المشبعة.' },
        { t: 'mcq', q: 'Left-sided heart failure causes congestion mainly in the:', o: ['Lungs', 'Liver', 'Legs', 'Spleen'], a: 0, e: 'فشل الشمال = احتقان في الرئة: ضيق نفس، orthopnea، PND، كحة بالليل، crackles.' },
        { t: 'mcq', q: 'Which is a sign of RIGHT-sided heart failure?', o: ['Ankle edema and distended jugular veins', 'Paroxysmal nocturnal dyspnea', 'Pink frothy sputum', 'Crackles in lungs'], a: 0, e: 'فشل اليمين = احتقان جهازي: تورم القدمين، زيادة الوزن، تضخم الكبد، انتفاخ أوردة الرقبة، استسقاء.' },
        { t: 'mcq', q: 'Diuretics in heart failure should be given:', o: ['Early in the morning', 'At bedtime', 'At midnight', 'With every meal'], a: 0, e: 'المدر بيتدي الصبح بدري علشان التبول بالليل ميقلقش نوم المريض.' },
        { t: 'mcq', q: 'The best indicator that edema is controlled in HF is:', o: ['Daily weight', 'Pulse rate', 'Temperature', 'Pain score'], a: 0, e: 'الوزن اليومي + I&O أحسن مؤشر لاحتباس السوائل.' },
        { t: 'tf', q: 'Hypokalemia during diuretic therapy may weaken cardiac contractions and increase digoxin toxicity.', a: true, e: 'صح. نقص البوتاسيوم بيضعف انقباض القلب ويزود سمية الديجوكسين، فبنراقبه ونعوضه.' },
        { t: 'fill', q: 'In heart failure, raise the head of bed ____ inches to reduce pulmonary congestion.', a: '8 to 10', o: ['8 to 10', '1 to 2', '20 to 30', '0'], e: 'رفع رأس السرير 8-10 بوصة (20-25 سم) بيقلل الدم الراجع للقلب والرئة.' }
      ]
    },
    {
      title: 'الأوعية الدموية',
      questions: [
        { t: 'mcq', q: 'Intermittent claudication (leg pain on walking relieved by rest) is typical of:', o: ['Peripheral arterial disease', 'DVT', 'Varicose veins', 'Heart failure'], a: 0, e: 'الـ Claudication علامة نقص الدم الشرياني في الأطراف (PAD/PVD).' },
        { t: 'mcq', q: 'Which test compares ankle and arm pressures in PVD?', o: ['Ankle-brachial index (ABI)', 'D-dimer', 'ECG', 'ABG'], a: 0, e: 'الـ ABI بيقارن ضغط الكاحل بالذراع، ومعاه Doppler ultrasound.' },
        { t: 'match', q: 'وصّل عناصر Virchow’s triad بأمثلتها', p: [['Venous stasis', 'Prolonged immobility'], ['Vessel wall injury', 'Surgery or trauma'], ['Hypercoagulability', 'Cancer, pregnancy'], ['PE', 'Clot travels to the lungs']], e: 'ثلاثي Virchow: ركود الدم، إصابة جدار الوعاء، وزيادة قابلية التجلط. والـ PE = الجلطة وصلت للرئة.' },
        { t: 'mcq', q: 'A classic sign of DVT is:', o: ['Unilateral leg swelling with calf pain', 'Bilateral cold feet', 'Absent pulses', 'Leg pain relieved by walking'], a: 0, e: 'الـ DVT: تورم رجل واحدة، ألم في السمانة، سخونة واحمرار.' },
        { t: 'mcq', q: 'The primary imaging test for DVT is:', o: ['Duplex ultrasonography', 'Chest X-ray', 'Endoscopy', 'Spirometry'], a: 0, e: 'الـ Duplex ultrasound هو الفحص الأساسي، والـ D-dimer في حالات مختارة.' },
        { t: 'mcq', q: 'Sudden dyspnea, tachycardia and pleuritic chest pain in a post-op patient suggests:', o: ['Pulmonary embolism', 'Asthma', 'Anemia', 'Gastritis'], a: 0, e: 'دي علامات الـ PE، والتشخيص بالـ CT pulmonary angiography.' },
        { t: 'mcq', q: 'Venous ulcers in chronic venous insufficiency commonly occur around the:', o: ['Medial malleolus', 'Toes tips', 'Knee', 'Heel only'], a: 0, e: 'قرح الـ CVI بتظهر حوالين الكعب الداخلي (medial malleolus)، والأعراض بتتحسن برفع الرجل.' },
        { t: 'tf', q: 'Symptoms of chronic venous insufficiency improve with leg elevation.', a: true, e: 'صح. رفع الرجل وجوارب الضغط والمشي من أهم علاجات الـ CVI.' },
        { t: 'mcq', q: 'Which is a severe complication of PVD?', o: ['Gangrene and amputation', 'Hypertension', 'Asthma', 'Goiter'], a: 0, e: 'مضاعفات PVD: قرح، غرغرينا، بتر في الحالات الشديدة، وزيادة خطر الجلطات.' },
        { t: 'fill', q: 'DVT and PE together are called venous ____.', a: 'thromboembolism', o: ['thromboembolism', 'insufficiency', 'claudication', 'hypertension'], e: 'VTE = Venous ThromboEmbolism ويشمل DVT وPE.' }
      ]
    },
    {
      title: 'الجهاز الهضمي والكبد',
      questions: [
        { t: 'mcq', q: 'The gram-negative bacteria associated with peptic ulcer is:', o: ['H. pylori', 'E. coli', 'Salmonella', 'Shigella'], a: 0, e: 'الـ H. pylori من أهم أسباب القرحة، مع زيادة الـ HCl والتوتر والتدخين والكافيين.' },
        { t: 'mcq', q: 'The diagnostic test of choice for peptic ulcer is:', o: ['Upper GI endoscopy', 'Colonoscopy', 'ECG', 'Spirometry'], a: 0, e: 'المنظار العلوي (endoscopy) بيحدد القرح والالتهابات.' },
        { t: 'match', q: 'وصّل مضاعفات القرحة', p: [['GI hemorrhage', 'Bleeding'], ['Perforation', 'Hole through the wall'], ['Pyloric obstruction', 'Gastric outlet obstruction'], ['Dumping syndrome', 'Post-operative complication']], e: 'مضاعفات القرحة: نزيف، ثقب، انسداد مخرج المعدة. وبعد العملية: dumping syndrome وانخفاض السكر بعد الأكل.' },
        { t: 'mcq', q: 'Ulcerative colitis affects:', o: ['Mucosa of colon and rectum without skip areas', 'All layers with skip lesions', 'Small intestine only', 'Stomach'], a: 0, e: 'الـ UC بيصيب الغشاء المخاطي للقولون والمستقيم بشكل متصل من غير skip areas ومع pseudopolyps.' },
        { t: 'tf', q: 'Patients with ulcerative colitis should avoid cold foods and smoking.', a: true, e: 'صح. الأكل البارد والتدخين بيزودوا حركة الأمعاء.' },
        { t: 'mcq', q: 'Appendicitis pain usually begins around the umbilicus and then localizes to the:', o: ['Right lower quadrant', 'Left lower quadrant', 'Epigastrium', 'Right upper quadrant'], a: 0, e: 'ألم الزايدة بيبدأ حوالين السرة وبعدين يستقر في الربع الأيمن السفلي (RLQ).' },
        { t: 'mcq', q: 'Before appendectomy, the patient should be:', o: ['NPO', 'Given laxatives', 'Given a heating pad on abdomen', 'Encouraged to eat'], a: 0, e: 'المريض NPO لو في عملية متوقعة. والملينات والكمادات السخنة ممنوعة لأنها ممكن تسبب انفجار الزايدة.' },
        { t: 'mcq', q: 'Murphy’s sign is associated with:', o: ['Cholecystitis', 'Appendicitis', 'Hepatitis', 'Peptic ulcer'], a: 0, e: 'علامة Murphy مع التهاب المرارة: ألم RUQ ممكن يمتد للكتف اليمين.' },
        { t: 'match', q: 'وصّل نوع الالتهاب الكبدي بطريقة العدوى', p: [['Hepatitis A', 'Fecal–oral'], ['Hepatitis B', 'Blood & sexual contact'], ['Hepatitis C', 'Blood products'], ['Hepatitis E', 'Same as A (fecal–oral)']], e: 'A وE بالفم (أكل ومية ملوثة)، B وC وD بالدم وسوائل الجسم.' },
        { t: 'mcq', q: 'The incubation period of hepatitis B is:', o: ['2–5 months', '2–5 weeks', '1–2 days', '1 year'], a: 0, e: 'B فترة حضانته 2-5 شهور، أما A وD وE حوالي 2-5 أسابيع.' },
        { t: 'mcq', q: 'Esophageal varices in cirrhosis result from:', o: ['Portal hypertension', 'Hypoglycemia', 'Hypothyroidism', 'Anemia'], a: 0, e: 'تليف الكبد بيعطل الدم الداخل → portal hypertension → دوالي المريء الهشة اللي بتنزف بسهولة.' },
        { t: 'mcq', q: 'Confusion in liver cirrhosis is due to accumulation of:', o: ['Ammonia', 'Glucose', 'Sodium', 'Calcium'], a: 0, e: 'تراكم الأمونيا بيأثر على الجهاز العصبي ويعمل confusion وتغير في الوعي.' },
        { t: 'fill', q: 'Accumulation of fluid in the peritoneal cavity is called ____.', a: 'ascites', o: ['ascites', 'edema', 'effusion', 'varices'], e: 'الـ Ascites = الاستسقاء، من مضاعفات تليف الكبد.' }
      ]
    },
    {
      title: 'الغدد الصماء والسكر',
      questions: [
        { t: 'mcq', q: 'The most common cause of hyperthyroidism is:', o: ['Graves’ disease', 'Hashimoto’s', 'Iodine deficiency', 'Pituitary failure'], a: 0, e: 'مرض Graves أشهر سبب لفرط نشاط الغدة.' },
        { t: 'mcq', q: 'Which is a sign of hyperthyroidism?', o: ['Heat intolerance and tachycardia', 'Cold intolerance and bradycardia', 'Weight gain and lethargy', 'Constipation and dry skin'], a: 0, e: 'فرط النشاط: عدم تحمل الحر، سرعة القلب، عصبية، رعشة، جحوظ العين، إسهال، عرق.' },
        { t: 'mcq', q: 'In primary hypothyroidism lab results show:', o: ['Low free T4 and high TSH', 'High T4 and low TSH', 'Normal T4 and low TSH', 'High T3 and high T4'], a: 0, e: 'الغدة نفسها تعبانة → T4 قليل والغدة النخامية تزود TSH.' },
        { t: 'mcq', q: 'The end stage of untreated hypothyroidism is:', o: ['Myxedema coma', 'Thyroid storm', 'DKA', 'Addisonian crisis'], a: 0, e: 'الـ Myxedema coma طوارئ طبية في نهاية قصور الغدة غير المعالج.' },
        { t: 'match', q: 'وصّل نوع الـ thyroidectomy', p: [['Hemithyroidectomy', 'One lobe + isthmus'], ['Subtotal', 'More than half each side + isthmus'], ['Lumpectomy', 'Nodule with small cuff'], ['Partial', 'Nodule with larger cuff']], e: 'الأنواع حسب كمية النسيج المستأصل.' },
        { t: 'mcq', q: 'The classic triad of diabetes mellitus is:', o: ['Polyuria, polydipsia, polyphagia', 'Fever, rash, cough', 'Edema, ascites, jaundice', 'Headache, vomiting, seizures'], a: 0, e: 'التبول الكتير + العطش + الجوع الزايد، مع نزول الوزن وزغللة.' },
        { t: 'mcq', q: 'HbA1c reflects blood glucose control over the preceding:', o: ['2–3 months', '2–3 days', '1 week', '1 year'], a: 0, e: 'الـ HbA1c بيعكس متوسط السكر لآخر 2-3 شهور، و6% تحكم جيد و>8% محتاج تدخل.' },
        { t: 'mcq', q: 'Hypoglycemia is blood glucose below:', o: ['70 mg/dL', '120 mg/dL', '200 mg/dL', '40 mg/dL only'], a: 0, e: 'أقل من 70 مجم/دل، وعلاجه 10-20 جم جلوكوز بالفم وإعادة القياس بعد 10-15 دقيقة.' },
        { t: 'mcq', q: 'DKA is diagnosed with severe hyperglycemia, ketones, and venous pH less than:', o: ['7.3', '7.45', '7.0 only', '8.0'], a: 0, e: 'DKA: pH < 7.3 (خفيف)، < 7.2 (متوسط)، < 7.1 (شديد).' },
        { t: 'mcq', q: 'HHS differs from DKA in that HHS:', o: ['Has glucose ≥600 with minimal ketones', 'Has severe ketoacidosis', 'Occurs only in type 1', 'Has low glucose'], a: 0, e: 'HHS: سكر ≥600، osmolality عالية، جفاف شديد، من غير ketoacidosis مهمة، وأكتر في type 2 وكبار السن.' },
        { t: 'match', q: 'وصّل نوع الأنسولين ببداية مفعوله', p: [['Rapid-acting (lispro)', '~15 minutes'], ['Regular (short)', '~30 minutes'], ['Intermediate', '2–4 hours'], ['Insulin first step in DKA', 'IV fluids come first']], e: 'Rapid يبدأ بعد 15 دقيقة، Regular بعد 30 دقيقة، Intermediate بعد 2-4 ساعات. وفي DKA/HHS أول خطوة السوائل الوريدية.' },
        { t: 'mcq', q: 'Hyperpigmentation of skin and hypotension suggest:', o: ['Addison’s disease', 'Cushing syndrome', 'Hyperthyroidism', 'Diabetes insipidus'], a: 0, e: 'Addison = نقص هرمونات الكظرية: تعب، هبوط ضغط، نزول وزن، اسمرار الجلد.' },
        { t: 'mcq', q: 'Moon face and buffalo hump are features of:', o: ['Cushing syndrome', 'Addison’s disease', 'Hypothyroidism', 'Goiter'], a: 0, e: 'Cushing = زيادة الكورتيزول: وش مدوّر، حدبة الجاموس، سمنة مركزية، خطوط بنفسجية.' },
        { t: 'tf', q: 'Abrupt withdrawal of long-term corticosteroids can cause adrenal insufficiency.', a: true, e: 'صح. الإيقاف المفاجئ للكورتيزون بعد استخدام طويل ممكن يسبب قصور الغدة الكظرية.' }
      ]
    },
    {
      title: 'أمراض الدم والأورام',
      questions: [
        { t: 'mcq', q: 'Thrombocytopenia is a platelet count below:', o: ['150,000/µL', '400,000/µL', '50,000/µL only', '1,000,000/µL'], a: 0, e: 'أقل من 150,000/ميكرولتر، وخطر النزيف يزيد كل ما العدد يقل.' },
        { t: 'mcq', q: 'Pinpoint non-blanching red spots on the skin are called:', o: ['Petechiae', 'Purpura', 'Striae', 'Cyanosis'], a: 0, e: 'الـ Petechiae نقط صغيرة، والـ Purpura بقع أكبر — من علامات نقص الصفائح.' },
        { t: 'mcq', q: 'The most common leukemia in young children is:', o: ['ALL', 'CLL', 'CML', 'AML'], a: 0, e: 'الـ ALL (acute lymphoblastic) أشهر نوع عند الأطفال، والـ CLL عند فوق 55 سنة.' },
        { t: 'mcq', q: 'Megaloblastic anemia is caused by deficiency of:', o: ['Vitamin B12 or folate', 'Iron', 'Vitamin C', 'Calcium'], a: 0, e: 'نقص B12 أو الفولات = megaloblastic anemia، ونقص الحديد = iron deficiency anemia.' },
        { t: 'tf', q: 'In leukemia, the bone marrow makes abnormal white blood cells that do not die when they should.', a: true, e: 'صح. خلايا اللوكيميا بتزاحم الخلايا الطبيعية (كرات حمرا وبيضا وصفائح).' },
        { t: 'match', q: 'وصّل الخاصية بنوع الورم', p: [['Well-differentiated cells', 'Benign'], ['Undifferentiated cells', 'Malignant'], ['Grows by expansion', 'Benign'], ['Metastasis', 'Malignant']], e: 'الحميد: خلايا متمايزة وبينمو بالتمدد ومش بيغزو. الخبيث: خلايا غير متمايزة وبيغزو وينتشر.' },
        { t: 'mcq', q: 'A common side effect of chemotherapy is:', o: ['Hair loss and low WBC', 'Weight gain and hypertension', 'Increased hair growth', 'Hyperglycemia only'], a: 0, e: 'الكيماوي: تساقط شعر، قيء، نقص كرات بيضا، أنيميا، وتأثير على الكلى والكبد والقلب.' },
        { t: 'mcq', q: 'Stage I breast cancer is no larger than ____ and has not spread to lymph nodes.', o: ['2 cm', '5 cm', '10 cm', '0.5 cm'], a: 0, e: 'Stage I: الورم ≤ 2 سم ومش منتشر للغدد. Stage 0 = in situ.' },
        { t: 'mcq', q: 'Lymphedema of the arm after breast cancer is due to:', o: ['Axillary lymph node removal or radiation', 'Chemotherapy hair loss', 'Hypertension', 'Anemia'], a: 0, e: 'استئصال غدد الإبط أو الإشعاع بيعطل التصريف الليمفاوي فيحصل lymphedema في الدراع.' },
        { t: 'mcq', q: 'Which is a risk factor for colorectal cancer?', o: ['Ulcerative colitis', 'Young age', 'High fiber diet', 'Regular exercise'], a: 0, e: 'عوامل الخطورة: السن فوق 50، تاريخ polyps، الأمراض الالتهابية زي UC وCrohn.' },
        { t: 'fill', q: 'A screening test for colorectal cancer that detects hidden blood is the fecal ____ blood test.', a: 'occult', o: ['occult', 'fresh', 'venous', 'arterial'], e: 'FOBT = Fecal Occult Blood Test، والـ colonoscopy لفحص القولون من جوه.' },
        { t: 'mcq', q: 'Innate immunity is:', o: ['Present at birth and nonspecific', 'Developed after vaccination', 'Antibody-specific only', 'Acquired from mother after birth'], a: 0, e: 'المناعة الفطرية موجودة من الولادة وغير متخصصة (جلد، أغشية، phagocytes). المكتسبة بتيجي بعد التعرض للـ antigen.' }
      ]
    }
  ]
});

/* ---------------------------------------------------------------
   مادة: التمريض الباطني والجراحي — عملي (Clinical procedures)
   المصدر: كتاب General Medical Surgical (Clinical) — قسم تمريض البالغين
---------------------------------------------------------------- */
QUESTION_BANK.push({
  id: 'ms-practical',
  year: 1,
  title: 'باطني وجراحي — عملي',
  en: 'Medical-Surgical Nursing (Clinical)',
  icon: 'syringe',
  color: '#0ea5e9',
  levels: [
    {
      title: 'المحاليل الوريدية IV',
      questions: [
        { t: 'mcq', q: 'IV infusion is defined as administering fluids, drugs and nutrients directly into the:', o: ['Blood stream through a vein', 'Muscle tissue', 'Subcutaneous tissue', 'Stomach'], a: 0, e: 'الـ IV infusion هو إعطاء المحاليل والأدوية والمغذيات مباشرة في الدم (blood stream) عن طريق إبرة أو أنبوبة في الوريد.' },
        { t: 'mcq', q: 'The formula to calculate drops per minute is:', o: ['(mL/hr × drop factor) ÷ 60', 'Total volume ÷ drop factor', '(Total volume × 60) ÷ hours', 'mL/hr ÷ drop factor'], a: 0, e: 'Drops/min = (mL في الساعة × الـ drop factor) ÷ 60 دقيقة. أما mL/hr = الكمية الكلية ÷ عدد الساعات.' },
        { t: 'mcq', q: 'A patient needs 1200 mL over 8 hours. How many mL per hour?', o: ['150 mL/hr', '100 mL/hr', '200 mL/hr', '120 mL/hr'], a: 0, e: 'mL/hr = Total solution ÷ No. of hours = 1200 ÷ 8 = 150 mL/hr.' },
        { t: 'mcq', q: '120 mL/hr with a drop factor of 20 gtt/mL equals:', o: ['40 drops/min', '20 drops/min', '60 drops/min', '30 drops/min'], a: 0, e: '(120 × 20) ÷ 60 = 2400 ÷ 60 = 40 نقطة في الدقيقة.' },
        { t: 'tf', q: 'Before hanging an IV solution, the nurse checks that the solution is clear and the expiration date has not elapsed.', a: true, e: 'صح. لازم تتأكد إن المحلول هو المكتوب من الدكتور، شفاف (clear)، تاريخ صلاحيته سليم، ومفيش تسريب (leaks).' },
        { t: 'tf', q: 'The drip chamber should be filled completely to the top.', a: false, e: 'غلط. بنضغط الـ drip chamber علشان يتملي لحد النص (halfway) بس، علشان نقدر نعدّ النقط ونمنع دخول هوا للخط.' },
        { t: 'mcq', q: 'Why does the nurse open the roller clamp and flush the tubing with solution before connecting?', o: ['To remove air from tubing', 'To warm the solution', 'To check the drug dose', 'To increase flow rate'], a: 0, e: 'الـ flushing بيطرد الهوا من الـ tubing علشان نمنع الـ air embolism.' },
        { t: 'mcq', q: 'Which is NOT an indication for IV therapy?', o: ['Healthy patient eating normally', 'Fluid and electrolyte balance', 'Replacement in hemorrhage', 'Restoration therapy in burns'], a: 0, e: 'دواعي الـ IV: توازن السوائل والأملاح، تصحيح التغذية، التعويض (نزيف/قيء/إسهال)، والـ restoration (حروق، NG tube، جروح البطن).' },
        { t: 'fill', q: 'Before hanging the IV, the nurse checks the patient\'s identification ____ to ensure the right patient.', a: 'arm band', o: ['arm band', 'chart color', 'bed number', 'room key'], e: 'بنراجع الـ identification arm band علشان نضمن إن المحلول رايح للمريض الصح.' },
        { t: 'match', q: 'وصّل كل جزء من الـ IV set بوظيفته', p: [['Spike', 'Inserted into the bag port'], ['Drip chamber', 'Counting drops'], ['Roller clamp', 'Regulates flow rate'], ['Label', 'Date, time, initials']], e: 'الـ spike بيدخل في فتحة الكيس، الـ drip chamber لعدّ النقط، الـ roller clamp لضبط سرعة التنقيط، والـ label عليه التاريخ والوقت والتوقيع.' },
        { t: 'mcq', q: 'When inserting the spike into the bag, the clamp on the tubing should be:', o: ['Closed', 'Fully open', 'Half open', 'Removed'], a: 0, e: 'لازم الـ clamp يكون مقفول قبل الـ spiking علشان نمنع النزول السريع للمحلول ودخول فقاقيع هوا.' }
      ]
    },
    {
      title: 'نقل الدم Blood Transfusion',
      questions: [
        { t: 'mcq', q: 'Which IV solution is used with a blood transfusion?', o: ['0.9% Normal saline', '5% Dextrose', 'Ringer lactate', 'Distilled water'], a: 0, e: 'بنستخدم 0.9% NaCl (Normal saline) بس مع الدم. الدكستروز بيسبب تكسير (hemolysis) لكرات الدم الحمراء.' },
        { t: 'mcq', q: 'Blood must be given within ____ hours after receiving it from the lab.', o: ['4 hours', '8 hours', '12 hours', '24 hours'], a: 0, e: 'حسب الكتاب: الدم لازم يتدي خلال 4 ساعات من استلامه من المعمل، ومدة النقل نفسها 1-3 ساعات.' },
        { t: 'mcq', q: 'The nurse should start the transfusion within how long of obtaining blood from the blood bank?', o: ['30 minutes', '2 hours', '4 hours', '10 minutes'], a: 0, e: 'نبدأ خلال 30 دقيقة من استلام الكيس من بنك الدم لمنع نمو البكتيريا وتكسير كرات الدم الحمراء.' },
        { t: 'mcq', q: 'Most transfusion reactions occur during:', o: ['The first 15–30 minutes', 'The last hour', 'After 24 hours only', 'After the transfusion ends'], a: 0, e: 'أغلب التفاعلات بتحصل في أول 15-30 دقيقة، علشان كده الممرضة تفضل مع المريض وتقيس العلامات الحيوية كل 5 دقايق في أول ربع ساعة.' },
        { t: 'mcq', q: 'The FIRST action when a transfusion reaction is suspected is:', o: ['Stop the transfusion', 'Call the blood bank', 'Give antihistamine', 'Slow the rate'], a: 0, e: 'أول خطوة: وقف نقل الدم فوراً، وخلّي الوريد مفتوح بـ Normal saline من tubing جديد بسرعة بطيئة، وبعدين قيّم المريض وبلّغ الطبيب وبنك الدم.' },
        { t: 'tf', q: 'Double check of blood with another nurse is important before the transfusion.', a: true, e: 'صح. التحقق المزدوج مع ممرضة تانية (الاسم، الفصيلة، Rh، الـ cross-match، رقم الوحدة، الصلاحية) بيقلل خطأ إعطاء الدم لمريض غلط.' },
        { t: 'tf', q: 'The client is asked to empty the bladder before starting the transfusion.', a: true, e: 'صح. لأن لو حصل تفاعل هنحتاج عينة بول بعد بدء النقل، فلازم المثانة تكون فاضية من الأول.' },
        { t: 'mcq', q: 'Packed RBCs usually run over:', o: ['1.5 – 2 hours', '15 minutes', '6 hours', '12 hours'], a: 0, e: 'الـ Packed RBCs بتاخد حوالي 1.5-2 ساعة، والدم الكامل (whole blood) 2-3 ساعات، بمعدل 2-5 ml/min.' },
        { t: 'match', q: 'وصّل نوع التفاعل بتصنيفه', p: [['Acute hemolytic reaction', 'Acute reaction'], ['TACO', 'Circulatory overload'], ['TRALI', 'Acute lung injury'], ['Reaction days–weeks later', 'Delayed reaction']], e: 'التفاعلات الحادة: allergic، anaphylactic، febrile، septic، acute hemolytic، TACO (circulatory overload)، TRALI (lung injury). والمتأخرة بتظهر بعد أيام لأسابيع.' },
        { t: 'mcq', q: 'Which is a common sign of transfusion reaction?', o: ['Urticaria and chills', 'Bradypnea only', 'Increased appetite', 'Hypertension with polyuria'], a: 0, e: 'العلامات: حكة/أرتيكاريا، احمرار الجلد، قيء، إسهال، حرارة ورعشة، ضيق نفس، هبوط ضغط.' },
        { t: 'fill', q: 'After a reaction, the blood container and tubing are sent to the ____ for repeat typing and culture.', a: 'blood bank', o: ['blood bank', 'pharmacy', 'operating room', 'laundry'], e: 'بنبعت الكيس والـ tubing لبنك الدم علشان يعيدوا الفصيلة ويعملوا مزرعة.' },
        { t: 'mcq', q: 'Why is the blood bag gently inverted before spiking?', o: ['Equal distribution of cells prevents clumping', 'To warm the blood', 'To remove air', 'To check the label'], a: 0, e: 'قلب الكيس مرة أو اتنين بيوزع الخلايا بالتساوي ويمنع تكتلها اللي ممكن يسبب تجلط.' }
      ]
    },
    {
      title: 'الأكسجين والعلاج التنفسي',
      questions: [
        { t: 'mcq', q: 'Which oxygen device allows the patient to eat, drink and talk easily?', o: ['Nasal cannula', 'Non-rebreathing mask', 'Simple face mask', 'Tracheostomy mask'], a: 0, e: 'الـ Nasal cannula مريحة، والمريض يقدر ياكل ويشرب ويتكلم، ومفيش خطر rebreathing للـ CO2.' },
        { t: 'mcq', q: 'Which mask gives an accurate oxygen concentration and is safe in hypercapnic respiratory failure?', o: ['Venturi mask', 'Simple face mask', 'Nasal cannula', 'Reservoir mask'], a: 0, e: 'الـ Venturi mask بتدي تركيز أكسجين دقيق، وآمنة لمرضى الـ hypercapnic failure (زي COPD)، ومناسبة لو التنفس أكتر من 30/دقيقة.' },
        { t: 'mcq', q: 'A simple face mask can cause CO2 build-up when used at a flow rate of:', o: ['Less than 5 L/min', 'More than 10 L/min', 'Exactly 8 L/min', '15 L/min'], a: 0, e: 'الـ simple face mask ممكن تسبب تراكم CO2 لو الـ flow أقل من 5 لتر/دقيقة.' },
        { t: 'mcq', q: 'Nasal cannula rates above ____ are not efficacious and dry the nasal mucosa.', o: ['6 L/min', '2 L/min', '10 L/min', '15 L/min'], a: 0, e: 'فوق 6 لتر/دقيقة الـ nasal cannula مش بتفيد أكتر وبتنشف الغشاء المخاطي للأنف.' },
        { t: 'tf', q: 'Oxygen is a flammable gas.', a: false, e: 'غلط. الأكسجين مش قابل للاشتعال بنفسه، لكنه بيساعد على الاشتعال (supports combustion)، علشان كده ممنوع التدخين والـ aerosol sprays والفازلين.' },
        { t: 'tf', q: 'Petroleum jelly (Vaseline) should not be used while the patient is on oxygen.', a: true, e: 'صح. منتجات البترول ممنوعة مع الأكسجين لأنها بتزود خطر الحريق.' },
        { t: 'mcq', q: 'The humidifier of oxygen is filled with:', o: ['Sterile/distilled water', 'Normal saline', 'Tap water', 'Alcohol'], a: 0, e: 'بنملا الـ humidifier بمية معقمة/مقطرة علشان يمنع جفاف مجرى الهوا ويخفف الإفرازات.' },
        { t: 'mcq', q: 'Before applying a reservoir (non-rebreathing) mask, the nurse should:', o: ['Inflate the reservoir bag fully by covering the valve', 'Fill it with water', 'Set flow to 1 L/min', 'Remove the valve'], a: 0, e: 'نغطي الـ one-way valve بصوابعنا لحد ما كيس الـ reservoir يتنفخ تماماً، وبعدين نركب الماسك.' },
        { t: 'match', q: 'وصّل نوع الـ Chest physiotherapy بتعريفه', p: [['Postural drainage', 'Positioning to drain secretions by gravity'], ['Percussion', 'Rhythmic clapping with cupped hands'], ['Vibration', 'Fine shaking pressure during exhalation'], ['Incentive spirometer', 'Visual feedback for deep breathing']], e: 'الـ postural drainage بالأوضاع، الـ percussion بخبط إيد مقوّسة، الـ vibration هز خفيف وقت الزفير، والـ incentive spirometer لتشجيع التنفس العميق.' },
        { t: 'mcq', q: 'Which is a CONTRAINDICATION for postural drainage?', o: ['Increased intracranial pressure', 'COPD', 'Bronchiectasis', 'Lung abscess'], a: 0, e: 'موانع الـ postural drainage: نزيف شديد، ضغط عالي، زيادة الضغط داخل الجمجمة، إصابات الرأس، كسور الضلوع. أما COPD وlung abscess دي دواعي.' },
        { t: 'mcq', q: 'The client stays in each postural drainage position for:', o: ['10–15 minutes', '1–2 minutes', '1 hour', '30 seconds'], a: 0, e: 'المريض يفضل في كل وضع 10-15 دقيقة، والـ percussion لكل segment من 1-2 دقيقة.' },
        { t: 'mcq', q: 'When using an incentive spirometer, the patient should sustain inspiration for at least:', o: ['3 seconds', '30 seconds', '1 second', '10 minutes'], a: 0, e: 'نحافظ على الشهيق 3 ثواني على الأقل علشان الحويصلات الهوائية تفتح وتفضل مفتوحة، ونكرر 10-20 مرة كل 1-2 ساعة.' },
        { t: 'fill', q: 'The main purpose of incentive spirometry is to prevent or reduce ____.', a: 'atelectasis', o: ['atelectasis', 'hypertension', 'diarrhea', 'anemia'], e: 'الهدف الأساسي منع الـ atelectasis (انخماص الرئة) خصوصاً بعد العمليات.' },
        { t: 'mcq', q: 'The best position for using an incentive spirometer is:', o: ['Semi- or high-Fowler’s', 'Prone', 'Trendelenburg', 'Left lateral'], a: 0, e: 'الـ Semi-Fowler أو High-Fowler بيدي أحسن تمدد للرئة.' }
      ]
    },
    {
      title: 'الغيارات والدرنقة والغرز',
      questions: [
        { t: 'mcq', q: 'When cleaning a wound, the nurse cleans from:', o: ['Least contaminated to most contaminated area', 'Most contaminated to least', 'Outside to inside always', 'Any direction'], a: 0, e: 'القاعدة: من الأنضف للأوسخ (least → most contaminated)، وكل swab يُستخدم مرة واحدة.' },
        { t: 'mcq', q: 'Dressings are NOT changed for at least ____ after the room has been swept.', o: ['15 minutes', '2 minutes', '2 hours', '1 day'], a: 0, e: 'لازم نستنى 15 دقيقة على الأقل بعد كنس أو تنظيف الأوضة علشان التراب والميكروبات تنزل.' },
        { t: 'mcq', q: 'Tape is removed from the skin:', o: ['Parallel to skin, toward the dressing, in direction of hair growth', 'Perpendicular quickly against hair growth', 'With sterile scissors', 'After wetting with alcohol only'], a: 0, e: 'نشيل اللزق موازي للجلد وفي اتجاه الغيار وفي اتجاه نمو الشعر علشان نقلل الألم وإصابة الجلد.' },
        { t: 'mcq', q: 'Hydrocolloid dressings are frequently used over:', o: ['Pressure ulcers', 'Fresh incisions only', 'IV sites', 'Burned eyes'], a: 0, e: 'الـ Hydrocolloid تُستخدم غالباً على قرح الفراش (pressure ulcers)، والـ transparent على القرح والحروق.' },
        { t: 'tf', q: 'An analgesic may be given before a painful dressing.', a: true, e: 'صح. بنقيّم الألم ونديله مسكن قبل الغيار المؤلم بـ 30-45 دقيقة.' },
        { t: 'mcq', q: 'For wound irrigation with a wide opening, the syringe tip is held about ____ above the wound.', o: ['2.5 cm (1 inch)', '10 cm', 'Touching the wound', '30 cm'], a: 0, e: 'نمسك السرنجة (35 ml) على بُعد 2.5 سم فوق الطرف العلوي للجرح ونغسل لحد ما المحلول ينزل نضيف.' },
        { t: 'mcq', q: 'The irrigation solution should be warmed to:', o: ['Approximately body temperature', 'Boiling point', 'Room temperature only', 'Ice cold'], a: 0, e: 'بنسخّن المحلول لدرجة حرارة الجسم تقريباً للراحة وتقليل انقباض الأوعية.' },
        { t: 'match', q: 'وصّل نوع الـ Drain بمثاله', p: [['Open drain', 'Penrose drain'], ['Closed drain', 'Jackson-Pratt'], ['Active drain', 'Hemovac / sump drain'], ['Passive drain', 'Foley catheter']], e: 'Open = Penrose (شرائح مطاط). Closed = أنابيب لكيس زي Jackson-Pratt. Active = بشفط زي Hemovac. Passive = بدون شفط زي Foley.' },
        { t: 'mcq', q: 'When cleaning around a drain site, the nurse cleans:', o: ['Away from the drain exit site', 'Toward the drain', 'Only the tube', 'With the same applicator all around'], a: 0, e: 'التنظيف يكون بعيد عن مكان خروج الدرنقة، وما نلفّش الـ applicator أكتر من نص اللفة حوالين الفتحة.' },
        { t: 'mcq', q: 'Which is a complication of surgical drains?', o: ['Incision dehiscence', 'Hypertension', 'Hypoglycemia', 'Cataract'], a: 0, e: 'مضاعفات الدرنقة: انسداد/تصريف غير فعّال، فتح الجرح (dehiscence)، عدوى، وألم.' },
        { t: 'match', q: 'وصّل مكان الغرز بميعاد فكّها', p: [['Face', '3–4 days'], ['Scalp', '5 days'], ['Trunk', '7 days'], ['Foot', '10–14 days']], e: 'الوجه 3-4 أيام، فروة الرأس 5، الجذع 7، الأطراف 7-10، القدم 10-14 يوم.' },
        { t: 'mcq', q: 'In a continuous suture:', o: ['Only the first and last stitches are tied', 'Each stitch is tied separately', 'A stitch is placed around an opening', 'A secondary suture line is made'], a: 0, e: 'الـ Continuous: غرز ورا بعض ويتربط أول وآخر غرزة بس. الـ Intermittent كل غرزة لوحدها. الـ Purse-string حوالين فتحة. الـ Retention خط ثانوي.' },
        { t: 'mcq', q: 'When removing an intermittent suture, the nurse cuts:', o: ['Between the knot and the skin, close to the skin', 'Above the knot', 'In the middle of the wound', 'Both ends at the same time far from skin'], a: 0, e: 'نقص قريب من الجلد بين العقدة والجلد علشان أقل جزء ملوث من الخيط يعدي جوه الجرح.' },
        { t: 'fill', q: 'Leaving a piece of suture in the wound may form a wound ____.', a: 'sinus', o: ['sinus', 'stoma', 'fistula drain', 'scab'], e: 'لازم نتأكد إن مفيش أي حتة خيط فضلت جوه، لأنها ممكن تعمل wound sinus.' },
        { t: 'tf', q: 'Sutures are generally removed 7–10 days after surgery.', a: true, e: 'صح، بشكل عام 7-10 أيام، وحسب مكان الجرح والتئامه وحالة المريض.' }
      ]
    },
    {
      title: 'أنبوب المعدة والتغذية',
      questions: [
        { t: 'mcq', q: 'NG tube length is measured from:', o: ['Tip of nose → earlobe → xiphoid process', 'Mouth → umbilicus', 'Earlobe → umbilicus', 'Nose → sternal notch'], a: 0, e: 'القياس NEX: من طرف الأنف (Nose) للـ Earlobe للـ Xiphoid process، ونعلّم الأنبوبة.' },
        { t: 'mcq', q: 'The position for inserting an NG tube is:', o: ['High Fowler’s 45–60°', 'Supine flat', 'Prone', 'Trendelenburg'], a: 0, e: 'High Fowler (45-60 درجة) بيسهّل الإدخال والبلع.' },
        { t: 'mcq', q: 'Asking the patient to drop the head forward during insertion:', o: ['Closes the trachea and opens the esophagus', 'Opens the trachea', 'Reduces gag reflex completely', 'Helps measure the tube'], a: 0, e: 'ثني الرأس لقدام بيقفل القصبة الهوائية ويفتح المريء فالأنبوبة تعدي بسهولة.' },
        { t: 'mcq', q: 'The definitive method to confirm NG placement before feeding is:', o: ['X-ray', 'Smelling the aspirate', 'Asking the patient', 'Measuring the tube again'], a: 0, e: 'الـ pH paper (محتوى حامضي) كفحص مبدئي، لكن الـ X-ray هو التأكيد قبل استخدام الأنبوبة للتغذية.' },
        { t: 'tf', q: 'Aggressive coughing and gagging during NG insertion may mean the tube entered the airway.', a: true, e: 'صح. لو الكحة شديدة أو في ضيق نفس، اسحب الأنبوبة لأنها غالباً دخلت الـ airway.' },
        { t: 'mcq', q: 'Before removing an NG tube, the nurse injects ____ of air into the tube.', o: ['10–20 mL', '100 mL', '1 mL', '50–60 mL'], a: 0, e: 'بنحقن 10-20 مل هوا علشان ننضف الأنبوبة ونمنع شفط أي أكل باقي، وبنطلب من المريض ياخد نفس عميق ويحبسه.' },
        { t: 'mcq', q: 'During gavage feeding, the head of bed should be elevated at least:', o: ['30 degrees', '10 degrees', '90 degrees only', 'Flat'], a: 0, e: 'رأس السرير 30 درجة على الأقل لتقليل خطر الـ aspiration، والمريض يفضل قاعد 30 دقيقة بعد الأكل.' },
        { t: 'mcq', q: 'A gastric residual of more than ____ of the previous hour’s intake must be reported.', o: ['50%', '10%', '5%', '100%'], a: 0, e: 'لو الـ residual أكتر من 50% من كمية الساعة اللي فاتت، ده مهم ولازم يتبلغ للطبيب.' },
        { t: 'mcq', q: 'The most common complication of enteral (tube) feeding is:', o: ['Diarrhea', 'Constipation', 'Hypertension', 'Bleeding'], a: 0, e: 'الإسهال هو أشهر مضاعفة (GI). وفي مضاعفات ميكانيكية زي aspiration pneumonia وانسداد الأنبوبة، ومضاعفات أيضية زي الجفاف.' },
        { t: 'tf', q: 'Tube feeding is contraindicated in patients with absent bowel sounds.', a: true, e: 'صح. غياب أصوات الأمعاء مانع للتغذية بالأنبوبة.' },
        { t: 'fill', q: 'During syringe feeding, the syringe is held about ____ inches above the stomach.', a: '12', o: ['12', '2', '36', '50'], e: 'بنرفع السرنجة حوالي 12 بوصة فوق المعدة والأكل ينزل بالجاذبية؛ نرفعها تزود السرعة ونوطيها تقلل.' },
        { t: 'mcq', q: 'After the feeding, ____ of water is introduced into the tube.', o: ['30–60 mL', '500 mL', '5 mL', 'No water'], a: 0, e: 'بنحط 30-60 مل مية بعد الأكل علشان نغسل الأنبوبة ونحافظ على فتحتها (patency).' },
        { t: 'match', q: 'وصّل استخدام الـ NG tube بالغرض', p: [['Comatose patient', 'Nutrition'], ['After GI surgery', 'Decompression'], ['Poison ingestion', 'Irrigation (lavage)'], ['Peptic ulcer diagnosis', 'Gastric specimen']], e: 'الـ NG tube: تغذية، تفريغ المعدة بعد العمليات، غسيل المعدة في التسمم، أخذ عينات، ومتابعة النزيف.' }
      ]
    },
    {
      title: 'الفغرة والبزل والبورت',
      questions: [
        { t: 'mcq', q: 'An ileostomy drains stool from the:', o: ['Small bowel', 'Large bowel', 'Urinary bladder', 'Stomach'], a: 0, e: 'Ileostomy من الأمعاء الدقيقة، Colostomy من الأمعاء الغليظة، Urostomy للبول.' },
        { t: 'mcq', q: 'A healthy stoma should be:', o: ['Pink to red, moist, raised above skin', 'Pale and dry', 'Black and flat', 'Purple and retracted'], a: 0, e: 'الـ stoma السليمة لونها وردي لأحمر، رطبة، وبارزة عن مستوى الجلد.' },
        { t: 'mcq', q: 'The ostomy pouch should be emptied when it is:', o: ['1/4 to 1/2 full', 'Completely full', 'Every 1 week only', 'Only when leaking'], a: 0, e: 'نفضّي الكيس لما يتملي ربع لنص، علشان ميتقلش ويفك اللزق.' },
        { t: 'mcq', q: 'The pouching system is usually changed every:', o: ['4–7 days', 'Every hour', 'Every 4 hours', 'Monthly'], a: 0, e: 'نظام الكيس بيتغير كل 4-7 أيام حسب المريض ونوع الكيس.' },
        { t: 'tf', q: 'The stoma is cleaned with warm water and soap scrubbing.', a: false, e: 'غلط. بننضف الـ stoma بمية دافية بس من غير صابون، والتنظيف العنيف ممكن يسبب نزيف.' },
        { t: 'mcq', q: 'After applying the flange, the nurse holds the palm over it for about 1–2 minutes because:', o: ['The flange is heat activated', 'To check pulse', 'To stop bleeding', 'To warm the patient'], a: 0, e: 'الـ flange بيلزق بالحرارة، فإيدك بتدفيه علشان يلزق كويس على الجلد.' },
        { t: 'mcq', q: 'Paracentesis is the insertion of a needle into the:', o: ['Peritoneal cavity', 'Pleural cavity', 'Spinal canal', 'Bladder'], a: 0, e: 'الـ Paracentesis = بزل البطن، إدخال إبرة للتجويف البريتوني لسحب سائل الاستسقاء (ascites).' },
        { t: 'mcq', q: 'Which is a contraindication of paracentesis?', o: ['Distended urinary bladder', 'Ascites', 'Suspected peritonitis', 'Diagnosis of cancer'], a: 0, e: 'موانع البزل: الحمل، امتلاء المثانة، انتفاخ الأمعاء، التهاب جدار البطن، والالتصاقات.' },
        { t: 'mcq', q: 'After paracentesis, the nurse monitors for:', o: ['Hypovolemia and hypotension', 'Hyperglycemia', 'Hearing loss', 'Hair loss'], a: 0, e: 'سحب كمية كبيرة من السائل ممكن يعمل hypovolemia وهبوط ضغط وصدمة، غير النزيف وثقب الأمعاء أو المثانة.' },
        { t: 'fill', q: 'After paracentesis, changes in abdominal ____ are evaluated.', a: 'girth', o: ['girth', 'color', 'hair', 'temperature'], e: 'بنقيس محيط البطن (abdominal girth) قبل وبعد علشان نقيم النتيجة.' },
        { t: 'mcq', q: 'An implanted port not in use needs heparin flushing every:', o: ['4–6 weeks', 'Every day', 'Every hour', 'Every year'], a: 0, e: 'ميزة البورت إنه محتاج صيانة قليلة؛ لو مش مستخدم بيتغسل بالهيبارين كل 4-6 أسابيع.' },
        { t: 'mcq', q: 'The port is accessed with a:', o: ['Non-coring gripper needle at 90°', 'Regular needle at 15°', 'Butterfly at 45°', 'Scalpel'], a: 0, e: 'بنستخدم non-coring gripper needle بزاوية 90 درجة في نص الـ septum علشان ميقطعش السيليكون.' },
        { t: 'mcq', q: 'Skin over the port is cleansed with:', o: ['Chlorhexidine for 60 seconds, then air dry', 'Water only', 'Alcohol for 2 seconds', 'Povidone and wipe immediately'], a: 0, e: 'Chlorhexidine بحركة دعك لمدة 60 ثانية، وبعدين يجف في الهوا تماماً (لحد 2 دقيقة).' },
        { t: 'tf', q: 'After infusion, the port is flushed with 20 mL normal saline using a pulsing (turbulent) technique.', a: true, e: 'صح. 20 مل NS بطريقة pulsing علشان يفضل مفتوح، وبعدين 3-5 مل هيبارين 100 وحدة/مل.' }
      ]
    }
  ]
});

/* ---------------------------------------------------------------
   مادة: الأمراض الباطنية (Internal Medicine for Nursing)
   المصدر: كتاب Internal medicine for nursing 2024-2025 — جامعة أسوان
---------------------------------------------------------------- */
QUESTION_BANK.push({
  id: 'medical',
  year: 1,
  title: 'الأمراض الباطنية',
  en: 'Internal Medicine',
  icon: 'stethoscope',
  color: '#8b5cf6',
  levels: [
    {
      title: 'المصطلحات والفحص',
      questions: [
        { t: 'match', q: 'وصّل المصطلح بمعناه', p: [['Etiology', 'Cause of disease'], ['Prognosis', 'Forecast of the course and outcome'], ['Prophylaxis', 'Prevention of disease'], ['Syndrome', 'Group of signs & symptoms occurring together']], e: 'مصطلحات أساسية في أول الكتاب: Etiology السبب، Prognosis توقع مسار المرض، Prophylaxis الوقاية، Syndrome مجموعة أعراض وعلامات بتحصل مع بعض.' },
        { t: 'mcq', q: 'What the patient complains of is called a:', o: ['Symptom', 'Sign', 'Syndrome', 'Complication'], a: 0, e: 'الـ Symptom = اللي المريض بيشتكي منه (شخصي). الـ Sign = اللي الفاحص بيلاحظه.' },
        { t: 'mcq', q: 'A physical observation made by the examiner is a:', o: ['Sign', 'Symptom', 'Prognosis', 'Morbidity'], a: 0, e: 'الـ Sign علامة موضوعية يلاحظها الفاحص أثناء الكشف.' },
        { t: 'mcq', q: 'The correct sequence of physical examination of the abdomen is:', o: ['Inspection, auscultation, percussion, palpation', 'Palpation, percussion, inspection, auscultation', 'Percussion, palpation, inspection, auscultation', 'Auscultation, inspection, palpation, percussion'], a: 0, e: 'في البطن بنسمع قبل الجس والطرق علشان منغيرش حركة الأمعاء. في باقي الجسم: Inspection ← Palpation ← Percussion ← Auscultation.' },
        { t: 'mcq', q: 'Pathophysiology refers to:', o: ['Altered body functioning due to disease', 'Cause of disease', 'Study of drugs', 'Prevention'], a: 0, e: 'الـ Pathophysiology بتشرح إزاي المرض بيغير وظائف الجسم وإزاي الأعراض بتظهر.' },
        { t: 'tf', q: 'Morbidity refers to a diseased state, disability or poor health.', a: true, e: 'صح. الـ Morbidity حالة المرض أو العجز، أما الـ Mortality فهي الوفيات.' },
        { t: 'fill', q: 'A lesion or symptom resulting from the original disease is called a ____.', a: 'complication', o: ['complication', 'diagnosis', 'syndrome', 'prophylaxis'], e: 'الـ Complication مضاعفة ناتجة عن المرض الأصلي.' },
        { t: 'mcq', q: 'Which test detects hidden blood in stool?', o: ['Stool for occult blood', 'Barium swallow', 'Liver biopsy', 'Cholecystography'], a: 0, e: 'تحليل الدم الخفي في البراز (occult blood) بيكشف النزيف المخفي في الجهاز الهضمي.' }
      ]
    },
    {
      title: 'الفم والمريء والمعدة',
      questions: [
        { t: 'mcq', q: 'Stomatitis is inflammation of:', o: ['The mucosa of the mouth', 'The stomach', 'The parotid gland', 'The esophagus'], a: 0, e: 'Stomatitis = التهاب الغشاء المخاطي للفم.' },
        { t: 'mcq', q: 'Herpetic stomatitis is treated with:', o: ['Acyclovir', 'Penicillin', 'Nystatin', 'Metronidazole'], a: 0, e: 'السبب فيروسي (Herpes) فالعلاج antiviral = acyclovir، مع سوائل باردة غير حمضية.' },
        { t: 'mcq', q: 'Oral candidiasis (thrush) is treated with:', o: ['Nystatin or clotrimazole', 'Acyclovir', 'Aspirin', 'Insulin'], a: 0, e: 'الفطريات: nystatin أو clotrimazole أو fluconazole.' },
        { t: 'mcq', q: 'Progressive dysphagia with regurgitation of undigested food suggests:', o: ['Achalasia', 'Gastritis', 'Hiccup', 'Parotitis'], a: 0, e: 'الـ Achalasia: فشل ارتخاء العضلة العاصرة السفلى للمريء، والعلاج pneumatic dilation وأدوية زي nifedipine.' },
        { t: 'mcq', q: 'The main symptom of GERD is:', o: ['Heartburn after meals', 'Rice-water diarrhea', 'Hematuria', 'Jaundice'], a: 0, e: 'الـ GERD: حرقان خلف عظمة القص بعد الأكل مع ارتجاع.' },
        { t: 'mcq', q: 'For GERD, the head of bed should be raised:', o: ['6–8 inches', '1 inch', '20 inches', 'Not raised'], a: 0, e: 'رفع رأس السرير 6-8 بوصة، وتجنب النوم بعد الأكل، وتجنب الكافيين والشيكولاتة والحمضيات والتدخين.' },
        { t: 'mcq', q: 'The most common cause of chronic gastritis is:', o: ['Helicobacter pylori', 'Hot drinks', 'Vitamin C', 'Exercise'], a: 0, e: 'H. pylori أشهر سبب للالتهاب المزمن، وعلاجه triple therapy: amoxicillin + flagyl + omeprazole.' },
        { t: 'mcq', q: 'Peptic ulcer is defined as erosion of GI mucosa due to the action of:', o: ['HCl and pepsin', 'Bile and insulin', 'Amylase', 'Saliva'], a: 0, e: 'القرحة = تآكل الغشاء المخاطي بفعل حمض الهيدروكلوريك والبيبسين.' },
        { t: 'mcq', q: 'The most common complication of peptic ulcer is:', o: ['Haemorrhage', 'Perforation', 'Cancer', 'Obstruction'], a: 0, e: 'النزيف أشهر مضاعفة، ويظهر كقيء دموي (haematemesis) وبراز أسود (melena).' },
        { t: 'tf', q: 'Duodenal ulcers are 2–3 times more common than gastric ulcers.', a: true, e: 'صح حسب الكتاب، وقرحة الاثنى عشر أكتر في فصيلة O.' },
        { t: 'mcq', q: 'Zollinger-Ellison syndrome causes ulcers because of:', o: ['Excessive HCl production', 'Low acid', 'Vitamin deficiency', 'Viral infection'], a: 0, e: 'المتلازمة دي فيها إفراز زيادة جداً لحمض المعدة بيآكل الغشاء.' },
        { t: 'fill', q: 'Black tarry stool due to upper GI bleeding is called ____.', a: 'melena', o: ['melena', 'steatorrhoea', 'haematuria', 'hematemesis'], e: 'Melena براز أسود قطراني، أما Haematemesis فهو القيء الدموي.' }
      ]
    },
    {
      title: 'الأمعاء والعدوى المعوية',
      questions: [
        { t: 'mcq', q: 'Steatorrhoea is excretion in faeces of more than ____ of fat daily.', o: ['7 g', '1 g', '50 g', '100 g'], a: 0, e: 'الـ Steatorrhoea (دهون في البراز > 7 جم يومياً) علامة سوء الامتصاص؛ البراز باهت وكبير ورائحته كريهة.' },
        { t: 'mcq', q: 'Celiac disease (a cause of malabsorption) is treated with:', o: ['Gluten-free diet', 'High-fat diet', 'Antibiotics', 'Surgery only'], a: 0, e: 'علاج السبب: نظام خالي من الجلوتين في الـ celiac.' },
        { t: 'mcq', q: 'The classic "cobblestone" appearance of the bowel is seen in:', o: ['Crohn’s disease', 'Cholera', 'Gastritis', 'Typhoid'], a: 0, e: 'Crohn: قرح عميقة طولية مع مناطق سليمة بينها (skip lesions) فتدي شكل الحجر المرصوص، وبيصيب أي جزء من الفم للشرج.' },
        { t: 'match', q: 'وصّل المرض بالميكروب', p: [['Bacillary dysentery', 'Shigella'], ['Amoebic dysentery', 'Entamoeba histolytica'], ['Cholera', 'Vibrio cholerae'], ['Typhoid fever', 'Salmonella typhi']], e: 'Shigella → دوسنتاريا بكتيرية، Amoeba → أميبية، Vibrio → كوليرا، Salmonella typhi → تيفود.' },
        { t: 'mcq', q: 'Rice-water stools are characteristic of:', o: ['Cholera', 'Typhoid', 'Amoebiasis', 'Crohn’s'], a: 0, e: 'الكوليرا: إسهال غزير زي مية الرز، قيء، تقلصات عضلية، وجفاف شديد.' },
        { t: 'mcq', q: 'The incubation period of cholera is:', o: ['Few hours to 5 days', '10–14 days', '2–6 weeks', '1–6 months'], a: 0, e: 'الكوليرا حضانتها من ساعات لـ 5 أيام، والتيفود 10-14 يوم عادة.' },
        { t: 'mcq', q: 'The first priority in managing cholera is:', o: ['Correct fluid and electrolyte imbalance', 'Give antipyretics', 'Surgery', 'Bed rest only'], a: 0, e: 'أول هدف تعويض السوائل والأملاح (ORS أو IV)، وبعدين القضاء على الميكروب ومنع الانتشار.' },
        { t: 'mcq', q: 'In typhoid fever, temperature rises in a:', o: ['Step-ladder fashion', 'Sudden spike then normal', 'Constant low grade', 'Hypothermia pattern'], a: 0, e: 'حرارة التيفود بتطلع بشكل سلّمي (step ladder) لحد حوالي 40° آخر الأسبوع الأول.' },
        { t: 'mcq', q: 'Intestinal perforation in typhoid occurs when sloughs over ____ separate.', o: ['Peyer’s patches', 'Gastric glands', 'Liver cells', 'Tonsils'], a: 0, e: 'في آخر الأسبوع التاني/أول التالت القشور فوق Peyer’s patches بتنفصل فيحصل نزيف أو ثقب.' },
        { t: 'tf', q: 'In typhoid, stool and urine are the sole sources of infection and must be disinfected.', a: true, e: 'صح. البراز والبول بيتجمعوا في أوعية مقفولة ويتطهروا، والـ carriers ممنوع يتعاملوا مع أكل الناس.' },
        { t: 'mcq', q: 'Rectal prolapse as a complication of dysentery is due to:', o: ['Tenesmus', 'Fever', 'Dehydration', 'Vomiting'], a: 0, e: 'الزحير (tenesmus) والحزق المستمر ممكن يسبب سقوط المستقيم.' },
        { t: 'match', q: 'وصّل الدودة بعلاجها', p: [['Tapeworm', 'Praziquantel'], ['Ascaris', 'Mebendazole'], ['Hookworm', 'Albendazole (+ iron if anaemic)'], ['Pinworm', 'Single dose repeated later']], e: 'الشريطية: praziquantel. الإسكارس: mebendazole. الإنكلستوما: albendazole مع حديد للأنيميا. الدبوسية: جرعة وتتكرر.' }
      ]
    },
    {
      title: 'الكبد والمرارة',
      questions: [
        { t: 'mcq', q: 'Jaundice is due to excess of ____ in the blood.', o: ['Bilirubin', 'Glucose', 'Urea', 'Calcium'], a: 0, e: 'الصفرة = زيادة البيليروبين، وممكن تكون hepatocellular أو obstructive أو hemolytic.' },
        { t: 'mcq', q: 'Hepatitis A is transmitted by:', o: ['Fecal–oral route', 'Blood transfusion', 'Sexual contact mainly', 'Mosquito bite'], a: 0, e: 'A بالفم (أكل ومية ملوثة)، والتشخيص بـ IgM antibody to HAV، ومالوش علاج نوعي.' },
        { t: 'mcq', q: 'Hepatitis B virus is a:', o: ['DNA virus', 'RNA virus', 'Bacterium', 'Fungus'], a: 0, e: 'HBV فيروس DNA (hepadnavirus)، أما HCV فهو RNA virus.' },
        { t: 'tf', q: 'Half of people infected with hepatitis B have no symptoms.', a: true, e: 'صح. نص المصابين بدون أعراض، والأعراض بتشبه الأنفلونزا وبتظهر خلال 30-180 يوم.' },
        { t: 'mcq', q: 'Hepatitis C is mainly transmitted through:', o: ['Blood and blood products', 'Contaminated water', 'Airborne droplets', 'Food'], a: 0, e: 'C بالدم ومنتجاته والإبر الملوثة، و25% بس من الحالات بتظهر عليها أعراض حادة.' },
        { t: 'mcq', q: 'In alcoholic cirrhosis the main treatment is:', o: ['Abstinence from alcohol and a good diet', 'High-protein diet only', 'Antibiotics', 'Blood transfusion'], a: 0, e: 'وقف الكحول نهائياً مع تغذية سليمة.' },
        { t: 'mcq', q: 'Increased pressure in the portal circulation with splenomegaly and collateral veins is:', o: ['Portal hypertension', 'Systemic hypertension', 'Cor pulmonale', 'Ascites only'], a: 0, e: 'الـ Portal hypertension من أهم مضاعفات التليف، وبيعمل دوالي مريء واستسقاء وتضخم طحال.' },
        { t: 'match', q: 'وصّل', p: [['Cholelithiasis', 'Stones in the gallbladder'], ['Choledocholithiasis', 'Stones in the bile ducts'], ['Cholecystitis', 'Inflammation of the gallbladder'], ['Cholangitis', 'Infection of bile ducts']], e: 'Chole = مرارة، lithiasis = حصوات، docho = القناة، itis = التهاب.' },
        { t: 'mcq', q: 'The most sensitive and specific test for gallstones is:', o: ['Abdominal ultrasound', 'Barium enema', 'ECG', 'Chest X-ray'], a: 0, e: 'السونار على البطن أدق فحص للحصوات.' },
        { t: 'mcq', q: 'Gallbladder attacks often follow:', o: ['Fatty meals', 'Exercise', 'Cold drinks', 'Fasting'], a: 0, e: 'نوبات المرارة غالباً بعد الأكل الدسم وممكن بالليل، والألم في RUQ ممكن يمتد تحت لوح الكتف اليمين.' },
        { t: 'tf', q: 'Women are twice as likely as men to develop gallstones.', a: true, e: 'صح. الإستروجين (حمل، هرمونات، حبوب منع الحمل) بيزود الكوليسترول في الصفرا.' },
        { t: 'fill', q: 'Surgical removal of the gallbladder is called ____.', a: 'cholecystectomy', o: ['cholecystectomy', 'appendectomy', 'gastrectomy', 'splenectomy'], e: 'Cholecystectomy = استئصال المرارة.' }
      ]
    },
    {
      title: 'أمراض الجهاز التنفسي',
      questions: [
        { t: 'mcq', q: 'Hoarseness and loss of voice (aphonia) are typical of:', o: ['Laryngitis', 'Hay fever', 'Asthma', 'Bronchiectasis'], a: 0, e: 'التهاب الحنجرة: بحة وفقدان صوت، وعلاجه راحة تامة للصوت ومنع التدخين.' },
        { t: 'mcq', q: 'Hay fever is:', o: ['Atopic allergic inflammation of the nasal mucosa', 'A viral fever', 'Bacterial pneumonia', 'Lung abscess'], a: 0, e: 'Hay fever حساسية أنفية، وأشهر مسبب حبوب اللقاح، وعلاجه مضادات الهستامين.' },
        { t: 'mcq', q: 'Wheezing in asthma is a whistling sound heard mainly during:', o: ['Expiration', 'Inspiration only', 'Swallowing', 'Speaking'], a: 0, e: 'الصفير وقت الزفير، والزفير بيبقى إجباري وطويل بسبب التشنج الشعبي.' },
        { t: 'mcq', q: 'The best drugs for relieving sudden asthma attacks are:', o: ['Beta-adrenergic agonists', 'Antibiotics', 'Antihistamines', 'Diuretics'], a: 0, e: 'موسعات الشعب beta-agonists سريعة المفعول هي الأفضل للنوبات المفاجئة.' },
        { t: 'mcq', q: 'Chronic cough with large amounts of purulent sputum and finger clubbing suggests:', o: ['Bronchiectasis', 'Common cold', 'Laryngitis', 'Hay fever'], a: 0, e: 'الـ Bronchiectasis: كحة مزمنة ببلغم صديدي غزير، نفث دم، تبقرط الأصابع. علاجها postural drainage وسوائل 3000 مل يومياً.' },
        { t: 'match', q: 'وصّل نوع الالتهاب الرئوي', p: [['Lobar pneumonia', 'Involves a whole lobe'], ['Bronchopneumonia', 'Involves the bronchi'], ['Aspiration pneumonia', 'Inhaled food, fluid or vomit'], ['Pneumocystis jirovecii', 'Immunocompromised patients']], e: 'التصنيف حسب المكان (lobar/broncho) أو السبب (aspiration...).' },
        { t: 'mcq', q: 'Foul-smelling sputum with pleuritic pain suggests:', o: ['Lung abscess', 'Asthma', 'Hay fever', 'Laryngitis'], a: 0, e: 'خراج الرئة: بلغم كريه الريحة، وعلاجه مضاد حيوي لمدة طويلة و postural drainage.' },
        { t: 'mcq', q: 'Pus in the pleural cavity (empyema) is drained by:', o: ['Under-water seal drainage', 'NG tube', 'Paracentesis', 'Urinary catheter'], a: 0, e: 'الصديد في الغشاء البلوري بيتصرف بـ under water seal drainage مع مضادات حيوية وريدية.' },
        { t: 'mcq', q: 'Miliary TB occurs when:', o: ['Organisms invade the bloodstream and spread to all organs', 'TB affects only the throat', 'Patient is vaccinated', 'The Ghon complex calcifies'], a: 0, e: 'Miliary TB: البؤرة المتنكرزة تآكل وعاء دموي فالبكتيريا تنتشر في الدم لكل الجسم.' },
        { t: 'mcq', q: 'Pulmonary embolism is occlusion of pulmonary arteries by thrombi usually from:', o: ['Large veins of the lower extremities', 'The brain', 'The liver', 'The kidney'], a: 0, e: 'الجلطة غالباً جاية من أوردة الرجل العميقة، وأول علاج هو الأكسجين لتصحيح نقص الأكسجة.' },
        { t: 'match', q: 'وصّل نوع الـ pneumoconiosis بالمادة', p: [['Anthracosis (black lung)', 'Coal dust'], ['Asbestosis', 'Asbestos'], ['Silicosis', 'Silica'], ['Treatment', 'Stop exposure (irreversible)']], e: 'أمراض الغبار المهنية، والـ silicosis مالهاش علاج والعلاج بوقف التعرض وتخفيف الأعراض.' },
        { t: 'fill', q: 'A patient with bronchiectasis should drink about ____ mL of fluid daily to liquefy secretions.', a: '3000', o: ['3000', '500', '1000', '8000'], e: 'سوائل كتير حوالي 3000 مل يومياً لتسييل الإفرازات.' }
      ]
    },
    {
      title: 'أمراض الدم',
      questions: [
        { t: 'mcq', q: 'Anaemia in adult males is Hb below:', o: ['13.5 g/dL', '11.5 g/dL', '9 g/dL', '16 g/dL'], a: 0, e: 'حسب الكتاب: أقل من 13.5 للرجال و11.5 للستات.' },
        { t: 'mcq', q: 'Spoon-shaped (concave) brittle nails are a sign of:', o: ['Iron deficiency anaemia', 'Hemophilia', 'Leukemia', 'Hepatitis'], a: 0, e: 'نقص الحديد: ضوافر مقعرة هشة، التهاب الفم واللسان. العلاج Ferrous sulphate 200 مجم 3 مرات يومياً.' },
        { t: 'mcq', q: 'Aplastic anaemia can be caused by bone marrow suppression from:', o: ['Chloramphenicol and benzene', 'Vitamin C', 'Iron tablets', 'Exercise'], a: 0, e: 'أدوية ومواد زي chloramphenicol وsulphonamides وDDT والبنزين بتثبط نخاع العظم.' },
        { t: 'mcq', q: 'Haemoglobinuria (Hb in urine) is a sign of:', o: ['Haemolytic anaemia', 'Iron deficiency', 'Vitamin B12 deficiency', 'Aplastic anaemia'], a: 0, e: 'تكسير كرات الدم الحمراء بيطلع هيموجلوبين في البول.' },
        { t: 'mcq', q: 'Haemophilia is treated by replacing:', o: ['Factor VIII or IX', 'Iron', 'Vitamin B12', 'Platelets only'], a: 0, e: 'الهيموفيليا نقص factor VIII (A) أو IX (B) ويتعوض بالحقن الوريدي.' },
        { t: 'mcq', q: 'Prothrombin deficiency is treated with:', o: ['Vitamin K', 'Vitamin C', 'Iron', 'Insulin'], a: 0, e: 'فيتامين K ضروري لتكوين البروثرومبين، وممكن نقل دم في أمراض الكبد.' },
        { t: 'mcq', q: 'Reduction of all cellular components of blood is called:', o: ['Pancytopenia', 'Leukocytosis', 'Polycythemia', 'Thrombocytosis'], a: 0, e: 'Pancytopenia = نقص كل مكونات الدم (حمر وبيض وصفائح) بسبب احتلال النخاع بخلايا اللوكيميا.' },
        { t: 'mcq', q: 'Hodgkin lymphoma is identified by the presence of:', o: ['Reed-Sternberg cells', 'Sickle cells', 'Target cells', 'Blast cells only'], a: 0, e: 'وجود Reed-Sternberg cell = Hodgkin، وغيابها = Non-Hodgkin.' },
        { t: 'tf', q: 'Intrathecal methotrexate is given in ALL because of the risk of meningeal infiltration.', a: true, e: 'صح. الـ ALL ممكن يغزو السحايا فبيتدي methotrexate في السائل النخاعي.' },
        { t: 'mcq', q: 'Painless enlargement of superficial lymph nodes is a sign of:', o: ['Lymphoma', 'Iron deficiency', 'Hemophilia', 'Gastritis'], a: 0, e: 'تضخم الغدد الليمفاوية غير المؤلم من أهم علامات الليمفوما.' },
        { t: 'match', q: 'وصّل خلية الدم بوظيفتها', p: [['Erythrocytes', 'Transport O2 and CO2'], ['Leukocytes', 'Defense against infection'], ['Platelets', 'Blood clotting'], ['Plasma', 'Liquid part carrying nutrients']], e: 'الكرات الحمرا للأكسجين، البيضا للمناعة، الصفائح للتجلط.' },
        { t: 'fill', q: 'Chemotherapy drugs like cyclophosphamide are called ____ agents; they damage DNA.', a: 'alkylating', o: ['alkylating', 'antiviral', 'diuretic', 'analgesic'], e: 'الـ Alkylating agents (cyclophosphamide, chlorambucil, busulfan) بتدمر الـ DNA وتمنع تكاثر الخلية.' }
      ]
    },
    {
      title: 'القلب والأعصاب',
      questions: [
        { t: 'mcq', q: 'Which is a MAJOR criterion (Jones criteria) of rheumatic fever?', o: ['Carditis', 'Fever', 'Raised ESR', 'Prolonged PR interval'], a: 0, e: 'الـ Major: carditis، polyarthritis، chorea، erythema marginatum، subcutaneous nodules. أما الحرارة وارتفاع ESR وطول PR فدي minor، ولازم دليل على عدوى strep سابقة.' },
        { t: 'mcq', q: 'Tetralogy of Fallot is classified as:', o: ['Cyanotic (right-to-left shunt)', 'Acyanotic', 'Acquired heart disease', 'Valve infection'], a: 0, e: 'Tetralogy of Fallot من العيوب الخلقية الزرقاء (تحويلة من اليمين للشمال).' },
        { t: 'mcq', q: 'Cor pulmonale is right ventricular hypertrophy due to:', o: ['Respiratory disorder', 'Kidney stones', 'Liver failure', 'Thyroid disease'], a: 0, e: 'Cor pulmonale = تضخم وتمدد البطين الأيمن بسبب مرض رئوي (COPD، PE...).' },
        { t: 'mcq', q: 'The most common organism in sub-acute infective endocarditis is:', o: ['Streptococcus viridans', 'E. coli', 'Salmonella', 'Candida'], a: 0, e: 'Strep viridans أشهر سبب، والعلاج مضاد حيوي 4-6 أسابيع حسب المزرعة.' },
        { t: 'mcq', q: 'Myocardial infarction is:', o: ['Irreversible necrosis of heart muscle', 'Reversible chest pain', 'Inflammation of pericardium', 'Valve infection'], a: 0, e: 'الـ MI = موت جزء من عضلة القلب نهائياً بسبب انسداد شريان تاجي.' },
        { t: 'mcq', q: 'Angina pectoris is relieved initially with:', o: ['Glyceryl trinitrate 0.5 mg sublingual', 'Antibiotics', 'Insulin', 'Paracetamol IV'], a: 0, e: 'الذبحة: نيتروجلسرين 0.5 مجم تحت اللسان أو بخاخ عند اللزوم.' },
        { t: 'match', q: 'وصّل', p: [['Coarctation of aorta', 'Secondary hypertension'], ['Pheochromocytoma', 'Endocrine cause of HTN'], ['Retinopathy', 'Complication of HTN'], ['Primary hypertension', 'No identified cause']], e: 'أسباب الضغط الثانوي: ضيق الأورطي، أمراض الكلى، الغدد زي pheochromocytoma وCushing.' },
        { t: 'mcq', q: 'The most common type of stroke (about 85%) is:', o: ['Ischemic stroke', 'Hemorrhagic stroke', 'TIA', 'Subarachnoid'], a: 0, e: 'الجلطة الإقفارية (ischemic) حوالي 85% من السكتات، سببها جلطة بتسد شريان المخ.' },
        { t: 'mcq', q: 'Tonic-clonic (grand mal) seizures are characterized by:', o: ['Loss of consciousness, stiffness then jerking', 'Brief staring only', 'Localized twitching with awareness', 'Sleepiness only'], a: 0, e: 'Grand mal: فقدان وعي، تيبس (tonic) وبعدين انقباضات متكررة (clonic).' },
        { t: 'tf', q: 'High fever in children can trigger convulsions (febrile seizures).', a: true, e: 'صح. الحرارة العالية عند الأطفال من أسباب التشنجات.' },
        { t: 'mcq', q: 'In hypertensive patients in hospital, BP during acute treatment is monitored every:', o: ['30 minutes', '12 hours', '24 hours', 'Week'], a: 0, e: 'حسب الكتاب: قياس الضغط كل 30 دقيقة وعمل profile ومتابعة النبض.' },
        { t: 'fill', q: 'A common antiepileptic drug used to control seizures is ____.', a: 'phenytoin', o: ['phenytoin', 'insulin', 'digoxin', 'heparin'], e: 'الـ Phenytoin من أشهر مضادات الصرع (AEDs).' }
      ]
    }
  ]
});

/* ---------------------------------------------------------------
   مادة: الجراحة العامة (General Surgery - 212)
   المصدر: مذكرة الجراحة العامة — جامعة أسوان
---------------------------------------------------------------- */
QUESTION_BANK.push({
  id: 'surgery',
  year: 1,
  title: 'الجراحة العامة',
  en: 'General Surgery',
  icon: 'scalpel',
  color: '#f59e0b',
  levels: [
    {
      title: 'الإصابات والجروح',
      questions: [
        { t: 'mcq', q: 'The aim of the primary survey (ATLS) is to:', o: ['Identify & treat immediately life-threatening conditions', 'Take a full history', 'Do head-to-toe examination', 'Plan definitive surgery'], a: 0, e: 'الـ Primary survey (ABCDE) لاكتشاف وعلاج أي حاجة بتهدد الحياة فوراً. الـ Secondary survey فيه الفحص من الراس للقدم والـ AMPLE history.' },
        { t: 'match', q: 'وصّل حروف AMPLE history', p: [['A', 'Allergy'], ['M', 'Medications'], ['P', 'Past medical history'], ['L & E', 'Last meal & Event of injury']], e: 'AMPLE = Allergy, Medication, Past history, Last meal, Event.' },
        { t: 'mcq', q: 'Tension pneumothorax is treated immediately by:', o: ['Needle decompression', 'Occlusive dressing', 'Thoracotomy', 'Oxygen only'], a: 0, e: 'Tension → needle decompression. Open pneumothorax → occlusive dressing + chest tube. Massive → thoracotomy + chest tube.' },
        { t: 'mcq', q: 'The quick neurological assessment in the primary survey uses:', o: ['AVPU', 'APGAR', 'BMI', 'TNM'], a: 0, e: 'الـ D (Disability) بنقيمها بسرعة بـ AVPU: Alert, Voice, Pain, Unresponsive.' },
        { t: 'match', q: 'وصّل مرحلة الاستجابة الأيضية للإصابة', p: [['Ebb phase', '< 24 hours, decreased BMR'], ['Catabolic (flow)', '3–10 days, increased BMR'], ['Anabolic', '10–60 days, positive nitrogen balance'], ['Hormones of ebb', 'Catecholamines & cortisol']], e: 'Ebb أول 24 ساعة (نقص الأيض)، بعدها catabolic (زيادة الأيض)، وبعدين anabolic لإعادة بناء الأنسجة.' },
        { t: 'match', q: 'وصّل نوع التئام الجرح بصفته', p: [['Primary intention', 'Clean wound, minimal scar'], ['Secondary intention', 'Infected wound, massive scar'], ['Tertiary intention', 'Left open 3–4 days then closed'], ['Keloid', 'Abnormal maturation']], e: 'Primary: جرح نضيف بيلتئم بسرعة. Secondary: ملوث بيلتئم بالـ granulation وندبة كبيرة. Tertiary: يتساب مفتوح 3-4 أيام وبعدين يتقفل.' },
        { t: 'mcq', q: 'The proliferation phase of wound healing occurs during:', o: ['Days 5–21', 'Days 0–5', 'After 21 days', 'First hour only'], a: 0, e: 'Hemostasis (0-5 يوم)، Proliferation بتكوين granulation tissue (5-21)، Maturation بترسيب الكولاجين (بعد 21 يوم).' },
        { t: 'mcq', q: 'Which is a GENERAL factor that delays wound healing?', o: ['Diabetes mellitus', 'Foreign body', 'Excessive mobility', 'Wound gap'], a: 0, e: 'العوامل العامة: كبر السن، سوء التغذية، التدخين، الكورتيزون، السكر، الإشعاع. أما الجسم الغريب والحركة والفجوة فعوامل موضعية.' },
        { t: 'mcq', q: 'A chronic ulcer is a wound that fails to heal for more than:', o: ['3 months', '3 days', '1 week', '10 years'], a: 0, e: 'من مضاعفات الجروح (ABCDEFGHI): القرحة المزمنة > 3 شهور.' },
        { t: 'mcq', q: 'Late deaths (weeks) after trauma are mainly due to:', o: ['Sepsis and multi-organ failure', 'Hemorrhage only', 'Airway obstruction', 'Fractures'], a: 0, e: 'الوفيات الفورية: نزيف وإصابات حيوية. المبكرة (ساعات): نزيف وكسور كبيرة. المتأخرة (أسابيع): تسمم دم وفشل أعضاء.' }
      ]
    },
    {
      title: 'النزيف والصدمة',
      questions: [
        { t: 'mcq', q: 'Stored blood is kept at:', o: ['2–6 °C', '20–25 °C', '-20 °C', '37 °C'], a: 0, e: 'الدم بيتحفظ في CPD (100 مل مانع تجلط + 400 مل دم) على 2-6 درجة.' },
        { t: 'match', q: 'وصّل عدم التوافق بنوع التفاعل', p: [['Incompatible RBCs', 'Haemolytic reaction'], ['Incompatible WBCs', 'Pyrogenic reaction'], ['Incompatible plasma', 'Allergic reaction'], ['Incompatible platelets', 'Purpura reaction']], e: 'حسب المذكرة: RBCs → hemolytic، WBCs → حرارة، Plasma → حساسية، Platelets → purpura.' },
        { t: 'mcq', q: 'Class III hemorrhage corresponds to blood loss of about:', o: ['30–40%', '15%', '>40%', '5%'], a: 0, e: 'Class I حتى 15%، II حتى 30%، III حوالي 40% (نبض 120-140 وضغط واطي)، IV أكتر من 40%.' },
        { t: 'mcq', q: 'In class III and IV hemorrhage, volume is restored with:', o: ['Ringer lactate + blood transfusion', 'No replacement', 'Oral fluids', 'Dextrose only'], a: 0, e: 'Class I: مفيش تعويض. II: Ringer. III وIV: Ringer + نقل دم مع أكسجين 100%.' },
        { t: 'mcq', q: 'Primary hemostasis is caused by:', o: ['Vasoconstriction and platelet aggregation', 'Blood coagulation', 'Diathermy', 'Ligation'], a: 0, e: 'الأولي: انقباض الوعاء + تجمع الصفائح. الثانوي: تجلط الدم.' },
        { t: 'mcq', q: 'Passage of fresh blood per rectum is called:', o: ['Hematochezia', 'Melena', 'Hematemesis', 'Hemoptysis'], a: 0, e: 'Hematochezia دم أحمر من الشرج (نزيف سفلي). Melena براز أسود (نزيف علوي).' },
        { t: 'mcq', q: 'Shock with bradycardia suggests:', o: ['Neurogenic shock', 'Hypovolemic shock', 'Anaphylactic shock', 'Septic shock'], a: 0, e: 'الـ Neurogenic: زيادة تأثير العصب الحائر ونقص السمبثاوي (إصابة الحبل الشوكي العالية) فيبقى صدمة + بطء نبض.' },
        { t: 'mcq', q: 'Shock with congested neck veins suggests:', o: ['Cardiogenic shock', 'Hypovolemic shock', 'Neurogenic shock', 'Septic shock'], a: 0, e: 'الـ Cardiogenic (زي tamponade) فيه احتقان أوردة الرقبة.' },
        { t: 'mcq', q: 'The treatment of anaphylactic shock includes:', o: ['IM adrenaline 0.5 mL', 'Anticoagulant', 'Steroid only orally', 'Needle drainage'], a: 0, e: 'الـ Anaphylactic: أدرينالين 0.5 مل IM، أنبوبة حنجرية لو في وذمة حنجرة، رفع الرجلين، ومقبضات أوعية.' },
        { t: 'match', q: 'وصّل سبب الصدمة نقص الحجم', p: [['Blood loss', 'Hemorrhage'], ['Plasma loss', 'Burns'], ['Fluid loss', 'Dehydration'], ['Gram -ve organisms', 'Septic shock']], e: 'Hypovolemic: فقد دم أو بلازما أو سوائل. Septic: ميكروبات gram سالبة مع ضعف المناعة.' },
        { t: 'tf', q: 'The most common fatal infectious complication of blood transfusion (per the notes) is AIDS.', a: true, e: 'صح حسب المذكرة، علشان كده فحص المتبرع وتعقيم الأدوات مهمين.' }
      ]
    },
    {
      title: 'السوائل والعدوى الجراحية',
      questions: [
        { t: 'mcq', q: 'Normal serum potassium is:', o: ['3.5–5 mEq/L', '135–145 mEq/L', '1–2 mEq/L', '8–10 mEq/L'], a: 0, e: 'البوتاسيوم 3.5-5، والصوديوم 135-145 mmol/L.' },
        { t: 'mcq', q: 'Hypokalemia with K below 2.5 is treated with:', o: ['IV potassium', 'Oral potassium only', 'Dialysis', 'Insulin'], a: 0, e: 'لو K > 2.5 بالفم، لو < 2.5 وريدي. وفرط البوتاسيوم > 7 محتاج غسيل.' },
        { t: 'match', q: 'وصّل اضطراب الحمض والقاعدة بعلاجه', p: [['Respiratory acidosis', 'Mechanical ventilation'], ['Respiratory alkalosis', 'Breathing into a paper bag'], ['Metabolic acidosis', 'NaHCO3'], ['Metabolic alkalosis', 'Ammonium chloride']], e: 'Hypoventilation → respiratory acidosis، Hyperventilation → alkalosis (التنفس في كيس ورق).' },
        { t: 'mcq', q: 'Hyperosmolar TPN (protein, carbohydrate) is given through:', o: ['A central vein (subclavian / IJV)', 'Peripheral hand vein', 'NG tube', 'IM route'], a: 0, e: 'المحاليل عالية الأسمولية من خط مركزي، والدهون (iso-osmolar) ممكن من طرفي.' },
        { t: 'mcq', q: 'BMI is calculated as:', o: ['Weight (kg) ÷ Height (m)²', 'Height ÷ weight', 'Weight × height', 'Weight (lb) ÷ age'], a: 0, e: 'BMI = الوزن بالكيلو ÷ مربع الطول بالمتر. أكتر من 30 = سمنة، وجراحة السمنة لو > 40 أو 35 مع أمراض.' },
        { t: 'mcq', q: 'The commonest organism in skin abscess is:', o: ['Staphylococcus', 'E. coli', 'Clostridium', 'Candida'], a: 0, e: 'خراج الجلد: Staph. خراج البطن: E. coli. الـ Cellulitis: Strep.' },
        { t: 'mcq', q: 'Cellulitis is a:', o: ['Diffuse non-suppurative inflammation', 'Localized collection of pus', 'Infection of hair follicle', 'Fungal nail infection'], a: 0, e: 'Cellulitis التهاب منتشر غير صديدي (Strep)، أما الخراج فتجمع صديد محدد.' },
        { t: 'mcq', q: 'The commonest hand infection (30%) is:', o: ['Acute paronychia', 'Pulp space infection', 'Tenosynovitis', 'Mid-palmar abscess'], a: 0, e: 'الداحس الحاد (paronychia) أشهر التهاب في اليد، وبعده الـ pulp space infection (felon) وده طوارئ جراحية.' },
        { t: 'match', q: 'وصّل تصنيف الجروح الجراحية', p: [['Class I', 'Clean, elective non-traumatic'], ['Class II', 'Clean-contaminated'], ['Class III', 'Traumatic wound < 4 hours'], ['Class IV', 'Dirty, traumatic > 4 hours']], e: 'تصنيف الجروح حسب درجة التلوث، والـ SSI بتظهر خلال 30 يوم من العملية.' },
        { t: 'mcq', q: 'A carbuncle commonly occurs at the:', o: ['Nape of the neck', 'Palm', 'Sole', 'Scalp only'], a: 0, e: 'الجمرة (carbuncle) غرغرينا عدوى، أشهر مكان خلف الرقبة (nape).' },
        { t: 'tf', q: 'Erysipelas has a sharply demarcated edge and its most common site is the face.', a: true, e: 'صح. زي الـ cellulitis بس حوافه واضحة ومعدية، وأشهر مكان الوش.' },
        { t: 'mcq', q: 'Nephrotoxicity is a side effect of which immunosuppressant?', o: ['Cyclosporine', 'Azathioprine', 'Corticosteroid', 'Aspirin'], a: 0, e: 'Cyclosporine → الكلى، Azathioprine → الكبد، Corticosteroid → السكر والضغط.' }
      ]
    },
    {
      title: 'الغدة الدرقية والغدد',
      questions: [
        { t: 'mcq', q: 'Complete bilateral injury of the recurrent laryngeal nerves causes:', o: ['Aphonia', 'Choking', 'Horner syndrome', 'Loss of high-pitched voice'], a: 0, e: 'الإصابة الكاملة بتأثر على الصوت: جانب واحد = بحة، الجانبين = فقدان صوت. الجزئية بتأثر على التنفس (stridor).' },
        { t: 'mcq', q: 'Injury of the external branch of superior laryngeal nerve causes:', o: ['Loss of high-pitched voice', 'Aphonia', 'Stridor', 'Horner syndrome'], a: 0, e: 'External → فقدان الصوت الحاد (high pitch). Internal → شرقة (choking).' },
        { t: 'mcq', q: 'A thyroglossal cyst moves with:', o: ['Swallowing and protrusion of the tongue', 'Breathing only', 'Head rotation', 'Coughing only'], a: 0, e: 'كيس في نص الرقبة بيتحرك مع البلع وطلوع اللسان، وعلاجه عملية Sistrunk.' },
        { t: 'mcq', q: 'The commonest disease of the thyroid gland is:', o: ['Simple nodular goitre', 'Thyroid cancer', 'Graves’ disease', 'Riedel’s thyroiditis'], a: 0, e: 'الـ Simple nodular goitre أشهر مرض، وأغلب العقد خاملة.' },
        { t: 'match', q: 'Graves’ أم Plummer’s؟', p: [['Young age, abrupt onset', 'Graves’ disease'], ['Elderly, gradual onset', 'Plummer’s disease'], ['Exophthalmos present', 'Graves’ disease'], ['Main treatment is surgical', 'Plummer’s disease']], e: 'Graves: شباب، مفاجئ، جحوظ، علاج دوائي أساساً. Plummer (toxic nodular): كبار سن، تدريجي، مفيش جحوظ، أعراض قلب أكتر، علاج جراحي.' },
        { t: 'mcq', q: 'Lid lag on looking down without moving the head is:', o: ['Von Graefe’s sign', 'Joffroy’s sign', 'Dalrymple’s sign', 'Stellwag’s sign'], a: 0, e: 'Von Graefe: lid lag. Joffroy: مفيش تكشيرة جبهة. Dalrymple: الصلبة باينة فوق القرنية. Stellwag: قلة الرمش.' },
        { t: 'match', q: 'وصّل سرطان الغدة بطريقة انتشاره', p: [['Papillary carcinoma', 'Lymphatic spread'], ['Follicular carcinoma', 'Blood spread'], ['Anaplastic carcinoma', 'Direct spread'], ['Medullary carcinoma', 'From C cells (calcitonin)']], e: 'Papillary الأشهر (60%) وأحسن prognosis، Follicular بالدم، Anaplastic مباشر وأسوأ prognosis، Medullary من خلايا C.' },
        { t: 'mcq', q: 'Hypoparathyroidism after thyroidectomy causes:', o: ['Hypocalcemia (Chvostek’s & Trousseau’s signs)', 'Hypercalcemia', 'Hyperglycemia', 'Hypernatremia'], a: 0, e: 'استئصال الغدد الجاردرقية بالغلط → نقص كالسيوم: Chvostek (نقر العصب الوجهي) وTrousseau (تشنج اليد بالكُف).' },
        { t: 'mcq', q: 'Thyroid storm is treated with:', o: ['Antithyroid drugs, iodine, beta blockers, cooling, IV fluids', 'Thyroxine', 'Insulin', 'Antibiotics only'], a: 0, e: 'العاصفة الدرقية حالة مميتة: أدوية مضادة للدرقية + يود + beta blocker + تبريد وسوائل وغالباً ICU.' },
        { t: 'mcq', q: 'Pheochromocytoma is a tumor secreting:', o: ['Catecholamines', 'Cortisol', 'Insulin', 'Thyroxine'], a: 0, e: 'ورم الـ chromaffin في نخاع الكظرية بيفرز catecholamines → ضغط عالي أو سكر في سن صغير، وعلاجه adrenalectomy.' },
        { t: 'tf', q: 'In Hashimoto’s thyroiditis antibodies destroy the gland, while in Graves’ they stimulate secretion.', a: true, e: 'صح، وده الفرق الأساسي بين الاتنين.' },
        { t: 'fill', q: 'MEN I is characterized by the 3 Ps: pituitary, parathyroid and ____ tumors.', a: 'pancreatic', o: ['pancreatic', 'pulmonary', 'prostatic', 'parotid'], e: 'MEN I = Pituitary + Parathyroid + Pancreatic.' }
      ]
    },
    {
      title: 'الثدي والمريء والمعدة',
      questions: [
        { t: 'mcq', q: 'The most common mastitis is:', o: ['Acute lactational mastitis', 'Mastitis neonatorum', 'TB mastitis', 'Duct ectasia'], a: 0, e: 'الالتهاب أثناء الرضاعة (Staph) هو الأشهر، وقبل الخراج: تفريغ اللبن بالشفاط + مضاد حيوي.' },
        { t: 'mcq', q: 'The most common breast mass in young females is:', o: ['Fibroadenoma', 'Carcinoma', 'Duct papilloma', 'Sarcoma'], a: 0, e: 'الـ Fibroadenoma (ورم حميد متحرك) أشهر كتلة في البنات الصغيرين.' },
        { t: 'mcq', q: 'The most common cause of bleeding per nipple is:', o: ['Duct papilloma', 'Fibroadenoma', 'Mastitis', 'ANDI'], a: 0, e: 'الـ Duct papilloma ورم حميد وأشهر سبب لنزيف الحلمة، وعلاجه microdochectomy.' },
        { t: 'mcq', q: 'The most important prognostic factor in breast cancer is:', o: ['Lymph node status', 'Patient’s age', 'Breast size', 'Blood group'], a: 0, e: 'حالة الغدد الليمفاوية أهم عامل prognostic.' },
        { t: 'mcq', q: 'Peau d’orange appearance of the breast is due to:', o: ['Lymphatic obstruction', 'Cooper’s ligament infiltration', 'Infection', 'Hormonal changes'], a: 0, e: 'جلد قشر البرتقال من انسداد الليمفاويات. أما الـ dimpling والـ tethering فمن إصابة أربطة Cooper.' },
        { t: 'mcq', q: 'Barium swallow in achalasia shows:', o: ['Parrot (bird’s) beak appearance', 'Rat-tail appearance', 'Corkscrew esophagus', 'Normal'], a: 0, e: 'Achalasia: منقار الطائر، وعسر بلع للسوائل أكتر. سرطان المريء: rat-tail وعسر بلع للأكل الصلب أكتر.' },
        { t: 'mcq', q: 'The gold standard investigation for achalasia is:', o: ['Manometry', 'Chest X-ray', 'CT', 'Blood test'], a: 0, e: 'الـ Manometry هو الـ gold standard، وأنجح علاج esophagomyotomy (Heller).' },
        { t: 'mcq', q: 'The main line of treatment of GERD is:', o: ['Lifestyle modification', 'Total gastrectomy', 'Radiotherapy', 'Antibiotics'], a: 0, e: 'تغيير نمط الحياة: إنقاص الوزن، وجبات صغيرة، عدم النوم بعد الأكل، مخدة زيادة.' },
        { t: 'mcq', q: 'In corrosive ingestion the nurse should:', o: ['Give milk and avoid gastric lavage', 'Do gastric lavage immediately', 'Induce vomiting', 'Give alkali'], a: 0, e: 'ممنوع غسيل المعدة أو الترجيع؛ المريض يشرب لبن.' },
        { t: 'match', q: 'قرحة المعدة أم الاثنى عشر؟', p: [['Pain increased by food', 'Gastric ulcer'], ['Pain increased by fasting', 'Duodenal ulcer'], ['Hematemesis more common', 'Gastric ulcer'], ['Melena more common', 'Duodenal ulcer']], e: 'قرحة المعدة: الأكل يزود الألم، قيء دموي، الوزن يقل، ممكن تتحول لخبيثة. الاثنى عشر: الجوع يزود الألم، melena، الوزن يزيد.' },
        { t: 'mcq', q: 'H. pylori triple therapy is given for:', o: ['2 weeks', '2 days', '6 months', '1 year'], a: 0, e: 'PPI أو Bismuth + clarithromycin + metronidazole لمدة أسبوعين.' }
      ]
    },
    {
      title: 'الأمعاء والزائدة والفتق',
      questions: [
        { t: 'mcq', q: 'The commonest cause of acute abdomen in young adults is:', o: ['Acute appendicitis', 'Peptic ulcer', 'Cholecystitis', 'Pancreatitis'], a: 0, e: 'الزائدة الحادة أشهر سبب للبطن الحاد في الشباب.' },
        { t: 'match', q: 'وصّل علامة الزائدة بوصفها', p: [['Rovsing’s sign', 'Crossed tenderness'], ['Psoas sign', 'Pain on extension of right thigh'], ['Obturator sign', 'Pain on internal rotation of flexed thigh'], ['Blumberg sign', 'Rebound tenderness']], e: 'علامات مهمة في امتحانات الجراحة.' },
        { t: 'mcq', q: 'The commonest position of the appendix is:', o: ['Retrocecal', 'Pelvic', 'Pre-ileal', 'Subcecal'], a: 0, e: 'الوضع خلف الأعور (retrocecal) هو الأشهر.' },
        { t: 'mcq', q: 'The Ochsner-Sherren regimen (conservative) includes:', o: ['Bed rest, Ryle tube, IV fluids, IV antibiotics, monitoring', 'Immediate oral feeding', 'Laxatives', 'Enema'], a: 0, e: 'Ochsner-Sherren: راحة، Ryle، سوائل وريدية، مضادات حيوية، ومتابعة العلامات الحيوية والقيء والألم.' },
        { t: 'mcq', q: 'The commonest site of primary intussusception is:', o: ['Ileocecal junction', 'Sigmoid colon', 'Duodenum', 'Rectum'], a: 0, e: 'الـ ileocecal 75%، والسونار بيبين Target sign.' },
        { t: 'mcq', q: 'The commonest cause of large bowel obstruction is:', o: ['Colon cancer', 'Hernia', 'Volvulus', 'Adhesions'], a: 0, e: 'سرطان القولون 60%، وبعده diverticulosis.' },
        { t: 'mcq', q: 'The most common site of anal fissure is:', o: ['Posterior midline', 'Anterior midline', 'Lateral', 'Inside rectum'], a: 0, e: 'الشرخ الشرجي أشهر مكان الخط الأوسط الخلفي، والعلاج ألياف، حمام ماية دافية، وفي الآخر lateral sphincterotomy.' },
        { t: 'mcq', q: 'Third-degree hemorrhoids:', o: ['Prolapse during defecation and are reduced manually', 'Never prolapse', 'Reduce spontaneously', 'Are permanently prolapsed'], a: 0, e: 'الدرجة التانية بترجع لوحدها، التالتة بترجع باليد، الرابعة نازلة على طول.' },
        { t: 'mcq', q: 'The commonest cause of intestinal obstruction in adults is:', o: ['Adhesions', 'Intussusception', 'Volvulus', 'Tumors of small bowel'], a: 0, e: 'في الكبار: الالتصاقات ثم الفتق المختنق. في الأطفال: الفتق المختنق ثم الالتصاقات.' },
        { t: 'mcq', q: 'Direct inguinal hernia passes through:', o: ['Hesselbach’s triangle medial to inferior epigastric artery', 'Deep ring lateral to inferior epigastric artery', 'Femoral ring', 'Umbilicus'], a: 0, e: 'المباشر من مثلث Hesselbach جوه الشريان الشرسوفي السفلي، وغير المباشر من الحلقة العميقة برّه الشريان.' },
        { t: 'tf', q: 'Femoral hernia is treated surgically only because it is highly liable to strangulation.', a: true, e: 'صح. فتحته ضيقة وحوافه حادة فبيختنق بسهولة، وعلاجه جراحي فقط.' },
        { t: 'match', q: 'وصّل', p: [['Hernia', 'Protrusion of viscus through a defect'], ['Incisional hernia', 'Through an abdominal scar'], ['Paraumbilical hernia', 'Just above/below the umbilicus'], ['Epigastric hernia', 'Through linea alba above umbilicus']], e: 'أنواع الفتق حسب مكان الضعف.' }
      ]
    },
    {
      title: 'الكبد والمرارة والطحال والبنكرياس',
      questions: [
        { t: 'mcq', q: 'The first investigation for biliary disease is:', o: ['Ultrasound', 'MRI', 'ERCP', 'Liver biopsy'], a: 0, e: 'السونار هو أول فحص في أمراض المرارة.' },
        { t: 'mcq', q: 'Murphy’s sign is:', o: ['Cessation of inspiration during palpation of RUQ', 'Bluish umbilicus', 'Pain in left shoulder', 'Hyperesthesia in right hypochondrium'], a: 0, e: 'Murphy: المريض يوقف الشهيق لما نضغط تحت الضلوع اليمين. Boas: فرط إحساس في الـ right hypochondrium.' },
        { t: 'mcq', q: 'The most common organ injured in blunt abdominal trauma is the:', o: ['Spleen', 'Liver', 'Kidney', 'Pancreas'], a: 0, e: 'الطحال لأنه غني بالدم وكبسولته رفيعة.' },
        { t: 'match', q: 'وصّل العلامة بمعناها', p: [['Cullen sign', 'Bluish discoloration around umbilicus'], ['Grey Turner sign', 'Bluish discoloration of the flanks'], ['Kehr’s sign', 'Pain referred to left shoulder'], ['Troisier sign', 'Enlarged left supraclavicular node']], e: 'Cullen وGrey Turner في النزيف خلف البريتون والبنكرياس، Kehr في إصابة الطحال، Troisier في أورام تحت الحجاب.' },
        { t: 'mcq', q: 'Acute pancreatitis is treated mainly by:', o: ['Conservative management', 'Immediate surgery', 'Antibiotics alone', 'Radiotherapy'], a: 0, e: 'العلاج تحفظي أساساً، والجراحة في حالات محدودة.' },
        { t: 'mcq', q: 'The most common pancreatic endocrine tumor is:', o: ['Insulinoma', 'Gastrinoma', 'VIPoma', 'Glucagonoma'], a: 0, e: 'الـ Insulinoma؛ ثلاثي Whipple: نقص سكر، سكر < 45 وقت النوبة، ويتحسن بالجلوكوز.' },
        { t: 'mcq', q: 'The most common site of pancreatic carcinoma is the:', o: ['Head', 'Tail', 'Body', 'Uncinate process only'], a: 0, e: 'رأس البنكرياس 60%، وعلاجه عملية Whipple لو قابل للاستئصال.' },
        { t: 'mcq', q: 'Amoebic liver abscess is treated medically with:', o: ['Metronidazole', 'Insulin', 'Aspirin', 'Heparin'], a: 0, e: 'Metronidazole 750 مجم 3 مرات يومياً لمدة 10 أيام.' },
        { t: 'tf', q: 'A pancreatic pseudocyst is most commonly caused by acute pancreatitis.', a: true, e: 'صح، وغالباً بيختفي لوحده، ولو استمر أكتر من 6 أسابيع بيتصرف جراحياً.' }
      ]
    },
    {
      title: 'جراحة الأطفال والصدر',
      questions: [
        { t: 'mcq', q: 'Hirschsprung’s disease is:', o: ['Functional obstruction due to an aganglionic spastic segment', 'Pyloric stenosis', 'Esophageal atresia', 'Intussusception'], a: 0, e: 'انسداد وظيفي بسبب جزء متقلص بدون خلايا عصبية فاللي قبله يتمدد، وأشهر نوع القصير 75%.' },
        { t: 'mcq', q: 'Pouring of saliva at birth is pathognomonic of:', o: ['Esophageal atresia', 'Cleft lip', 'Pyloric stenosis', 'Hernia'], a: 0, e: 'ريالة كتير من أول الولادة = esophageal atresia، والطفل يتحط prone مع شفط اللعاب.' },
        { t: 'mcq', q: 'Congenital hypertrophic pyloric stenosis is treated by:', o: ['Pyloromyotomy', 'Gastrectomy', 'Colostomy', 'Antibiotics'], a: 0, e: 'العلاج الجراحي pyloromyotomy (Ramstedt).' },
        { t: 'mcq', q: 'The commonest cause of neonatal intestinal obstruction is:', o: ['Small intestinal atresia', 'Adhesions', 'Colon cancer', 'Volvulus of sigmoid'], a: 0, e: 'حسب المذكرة: أشهر سبب لانسداد الأمعاء في حديثي الولادة هو atresia في الأمعاء الدقيقة.' },
        { t: 'mcq', q: 'The most common congenital diaphragmatic hernia is:', o: ['Bochdalek (posterolateral)', 'Morgagni', 'Hiatal', 'Umbilical'], a: 0, e: 'Bochdalek الخلفي الجانبي هو الأشهر وغالباً على الشمال.' },
        { t: 'mcq', q: 'Beck’s triad (shock, engorged neck veins, distant heart sounds) indicates:', o: ['Cardiac tamponade', 'Tension pneumothorax', 'Hemothorax', 'Flail chest'], a: 0, e: 'ثلاثي Beck = tamponade (تجمع سوائل حوالين القلب).' },
        { t: 'mcq', q: 'Tension pneumothorax shows:', o: ['Tracheal shift and tympanic resonance', 'Dullness on percussion', 'Increased air entry', 'Bradycardia'], a: 0, e: 'ضيق نفس، زرقان، الرغامى تتزحزح، صوت طبلي، وقلة دخول الهوا.' },
        { t: 'mcq', q: 'The most common and fastest-growing tumor in infancy is:', o: ['Hemangioma', 'Lipoma', 'Neuroblastoma', 'Fibroma'], a: 0, e: 'الـ Hemangioma، وغالباً بيختفي لوحده حوالي سن 5 سنين.' }
      ]
    }
  ]
});

/* ---------------------------------------------------------------
   مادة: تمريض الحالات الحرجة والطوارئ (نظري + عملي)
   المصدر: Critical Care Nursing 2026-2027 + Critical Care Nursing Procedures
---------------------------------------------------------------- */
QUESTION_BANK.push({
  id: 'critical',
  year: 1,
  title: 'الحالات الحرجة والطوارئ',
  en: 'Critical Care & Emergency Nursing',
  icon: 'heartbeat',
  color: '#ef4444',
  levels: [
    {
      title: 'الطوارئ والفرز Triage',
      questions: [
        { t: 'mcq', q: 'The "golden hour" means:', o: ['Mortality rises if care is not given within 60 minutes after trauma', 'The first hour of the nursing shift', 'The time to give antibiotics', 'One hour of rest after surgery'], a: 0, e: 'الساعة الذهبية: معدل الوفيات بيزيد لو الرعاية الفعالة متقدمتش خلال 60 دقيقة من الإصابة.' },
        { t: 'mcq', q: 'The FIRST golden rule of emergency care is:', o: ['Establish the safety of the scene', 'Start IV line', 'Call the family', 'Take a history'], a: 0, e: 'القواعد الذهبية: تأمين المكان، إبعاد المصاب عن الخطر، ثم ABC.' },
        { t: 'mcq', q: 'Triage is:', o: ['Prioritizing patients according to severity', 'Discharging patients', 'Giving medications', 'Cleaning the ER'], a: 0, e: 'الـ Triage تحديد أولوية العلاج حسب شدة الحالة وفرصة النجاة.' },
        { t: 'match', q: 'وصّل لون كارت الفرز بمعناه', p: [['Red', 'Immediate — cannot survive without treatment'], ['Yellow', 'Observation — stable for now'], ['Green', 'Walking wounded — can wait'], ['Black', 'Expectant / deceased']], e: 'الأحمر فوري، الأصفر ملاحظة، الأخضر ينتظر، الأبيض إصابات بسيطة مش محتاجة دكتور، الأسود متوفى أو مش هيعيش.' },
        { t: 'mcq', q: 'The principle of disaster triage is:', o: ['Do the greatest good for the greatest number', 'Treat the most severe first always', 'First come, first served', 'Treat VIPs first'], a: 0, e: 'في الكوارث: أكبر فايدة لأكبر عدد، واستخدام الموارد بكفاءة، وعلاج اللي عندهم فرصة نجاة.' },
        { t: 'mcq', q: 'In the ABCDE approach, "A" includes:', o: ['Airway with cervical spine stabilization', 'Assessment of allergies', 'Antibiotics', 'Abdomen exam'], a: 0, e: 'A = Airway مع تثبيت الفقرات العنقية، B تنفس، C دورة دموية، D إعاقة/وعي، E كشف الجسم والتحكم في الحرارة.' },
        { t: 'tf', q: 'White tags are given to minor injuries that do not require a doctor’s care.', a: true, e: 'صح حسب الكتاب: White = dismiss.' },
        { t: 'fill', q: 'Black tags are called ____ (deceased or non-survivable injuries).', a: 'expectant', o: ['expectant', 'immediate', 'delayed', 'minor'], e: 'الأسود = Expectant.' }
      ]
    },
    {
      title: 'فشل التنفس و ARDS',
      questions: [
        { t: 'mcq', q: 'Acute respiratory failure is PaO2 below ____ and/or PaCO2 above ____.', o: ['60 mmHg / 50 mmHg', '90 / 30', '100 / 45', '40 / 70'], a: 0, e: 'فشل التنفس: PaO2 < 60 و/أو PaCO2 > 50 مم زئبق.' },
        { t: 'match', q: 'وصّل نوع فشل التنفس', p: [['Type I', 'Hypoxemic'], ['Type II', 'Hypercapnic'], ['Type I & II', 'Combined'], ['ARDS', 'Bilateral infiltrates, acute onset']], e: 'Type I نقص أكسجين، Type II زيادة CO2.' },
        { t: 'mcq', q: 'ARDS onset is within ____ of the clinical insult.', o: ['One week', 'One month', 'One year', 'One hour only'], a: 0, e: 'معايير برلين: بداية خلال أسبوع، ارتشاح ثنائي في الأشعة مش مفسر بحاجة تانية.' },
        { t: 'mcq', q: 'Mild ARDS has a PaO2/FiO2 ratio of:', o: ['201–300', '101–200', '≤100', '>400'], a: 0, e: 'Mild 201-300، Moderate 101-200، Severe ≤ 100.' },
        { t: 'mcq', q: 'Which is a DIRECT lung injury causing ARDS?', o: ['Aspiration of vomit', 'Sepsis', 'Pancreatitis', 'Blood transfusion'], a: 0, e: 'المباشر: كدمة صدر، استنشاق قيء أو دخان أو مية مالحة. غير المباشر: sepsis، بنكرياس، نقل دم.' },
        { t: 'mcq', q: 'Barotrauma from high PEEP may cause:', o: ['Pneumothorax', 'Hypoglycemia', 'Diarrhea', 'Anemia'], a: 0, e: 'الـ Barotrauma = تمزق الحويصلات ودخول هوا للبلورا (pneumothorax) أو المنصف.' },
        { t: 'tf', q: 'Pursed-lip breathing and accessory muscle use are signs of respiratory distress.', a: true, e: 'صح، مع تغير الوعي، العرق، وضيق النفس أثناء الكلام.' }
      ]
    },
    {
      title: 'رسم القلب ECG واضطراباته',
      questions: [
        { t: 'mcq', q: 'Each small box on ECG paper equals:', o: ['0.04 second', '0.20 second', '1 second', '0.5 second'], a: 0, e: 'المربع الصغير 0.04 ث، الكبير 0.20 ث. ورأسياً الصغير 0.1 mV.' },
        { t: 'mcq', q: 'The normal PR interval is:', o: ['0.12–0.20 sec', '0.04–0.06 sec', '0.40–0.60 sec', '1 sec'], a: 0, e: 'PR طبيعي 0.12-0.20 ث (3-5 مربعات صغيرة).' },
        { t: 'mcq', q: 'The P wave represents:', o: ['Atrial depolarization', 'Ventricular depolarization', 'Ventricular repolarization', 'Purkinje recovery'], a: 0, e: 'P = depolarization الأذينين، QRS = البطينين، T = repolarization البطينين، U = Purkinje.' },
        { t: 'mcq', q: 'In a regular rhythm, heart rate = 1500 ÷ number of:', o: ['Small boxes between two R waves', 'Large boxes', 'P waves', 'Seconds'], a: 0, e: 'مثال: 25 مربع صغير → 1500 ÷ 25 = 60 نبضة. وفي الإيقاع غير المنتظم: عدد الـ R في 6 ثواني × 10.' },
        { t: 'mcq', q: 'Ventricular rhythms show QRS complexes that are:', o: ['Wide (≥ 0.12 sec) and bizarre', 'Narrow and normal', 'Absent always', 'Preceded by normal P waves'], a: 0, e: 'الإيقاعات البطينية: QRS عريض ≥ 0.12 وشكله غريب.' },
        { t: 'match', q: 'وصّل عنصر الـ ECG بالقيمة الطبيعية', p: [['PR interval', '0.12–0.20 s'], ['QRS duration', '0.06–0.10 s'], ['P wave', '0.06–0.10 s'], ['Large box', '0.20 s']], e: 'قيم مهمة جداً لقراءة الرسم.' },
        { t: 'mcq', q: 'Leads V1, V2 and V3 view the heart’s:', o: ['Anterior (posterior-anterior) area', 'Lateral wall', 'Inferior wall', 'Right atrium only'], a: 0, e: 'V1-V3 أمامي، V4-V6 جانبي (lateral).' },
        { t: 'mcq', q: 'Symptomatic sinus bradycardia is treated with:', o: ['Atropine', 'Digoxin', 'Beta blockers', 'Adenosine'], a: 0, e: 'الأتروبين أول علاج، ولو مفيش استجابة: transcutaneous pacing.' },
        { t: 'tf', q: 'A 12-lead ECG uses 10 electrodes.', a: true, e: 'صح: 10 أقطاب بتدي 12 منظور للقلب.' },
        { t: 'fill', q: 'The ____ segment is normally isoelectric with the baseline.', a: 'ST', o: ['ST', 'PR', 'QT', 'RR'], e: 'الـ ST segment طبيعياً على الخط الأساسي، وارتفاعه بيدل على STEMI.' }
      ]
    },
    {
      title: 'الشرايين التاجية والضغط',
      questions: [
        { t: 'match', q: 'وصّل نوع الذبحة بصفاتها', p: [['Stable angina', 'Predictable, relieved by rest & nitroglycerin'], ['Unstable angina', 'Unpredictable, at rest'], ['Silent ischemia', 'ECG evidence without symptoms'], ['Nocturnal angina', 'Awakens patient at night']], e: 'الـ Stable الأشهر وبتستمر 3-15 دقيقة وتخف بالراحة والنيتروجلسرين.' },
        { t: 'mcq', q: 'MI chest pain is characteristically:', o: ['Unrelieved by rest or nitroglycerin', 'Relieved by rest in 3 minutes', 'Relieved by eating', 'Only on exertion'], a: 0, e: 'ألم الجلطة مش بيخف بالراحة ولا النيتروجلسرين، وبيخف بالمورفين، وممكن يمتد للفك والدراع والضهر.' },
        { t: 'mcq', q: 'The most common cause of MI (~90%) is:', o: ['Coronary atherosclerosis', 'Anemia', 'Infection', 'Trauma'], a: 0, e: 'تصلب الشرايين التاجية وتمزق الـ plaque وتكوين جلطة.' },
        { t: 'mcq', q: 'NSTEMI means:', o: ['Raised cardiac biomarkers without definite ST elevation', 'ST elevation in 2 leads', 'Stable angina', 'Normal heart'], a: 0, e: 'STEMI: تغيرات ST في lead متجاورين. NSTEMI: إنزيمات عالية من غير ST elevation واضح.' },
        { t: 'mcq', q: 'Which is a CONTRAINDICATION to thrombolytics?', o: ['History of hemorrhagic stroke', 'Chest pain', 'Age 50', 'Diabetes'], a: 0, e: 'الموانع: نزيف نشط، اضطراب تجلط، سكتة نزفية سابقة، جراحة أو إصابة حديثة، ضغط غير منضبط.' },
        { t: 'mcq', q: 'In hypertensive emergency, MAP is reduced by no more than ____ in the first hour.', o: ['20–25%', '50%', '75%', '5%'], a: 0, e: 'تخفيض الضغط تدريجياً: لا يزيد عن 20-25% في أول ساعة لتجنب نقص تروية الأعضاء.' },
        { t: 'mcq', q: 'Hypertensive urgency differs from emergency in that urgency:', o: ['Has no acute target-organ damage', 'Requires ICU', 'Always needs IV drugs', 'Causes encephalopathy'], a: 0, e: 'الـ Urgency: ضغط عالي بدون تلف أعضاء ويتعالج بالفم تدريجياً على 24-48 ساعة. الـ Emergency: تلف أعضاء ويحتاج ICU وأدوية وريدية.' },
        { t: 'mcq', q: 'A common arrhythmia after cardiac surgery is:', o: ['Atrial fibrillation', 'Sinus rhythm', 'Asystole always', 'First-degree block only'], a: 0, e: 'الـ AF من أشهر المضاعفات بعد جراحات القلب، مع النزيف.' },
        { t: 'tf', q: 'Heparin is reversed after cardiopulmonary bypass by protamine sulfate.', a: true, e: 'صح. الـ protamine بيعادل الهيبارين.' }
      ]
    },
    {
      title: 'السوائل والحمض والقاعدة والصدمة',
      questions: [
        { t: 'mcq', q: 'Approximately what percentage of adult body weight is fluid?', o: ['60%', '30%', '90%', '45% in infants'], a: 0, e: 'الكبار 60%، كبار السن 45-55%، الرضع 70-80%.' },
        { t: 'match', q: 'وصّل الأملاح بقيمها الطبيعية', p: [['Sodium', '135–145 mEq/L'], ['Potassium', '3.5–5 mEq/L'], ['Calcium', '8.5–10.5 mg/dL'], ['Magnesium (low if)', '< 1.5 mEq/L']], e: 'قيم مهمة جداً في الامتحان.' },
        { t: 'match', q: 'وصّل مكونات الـ ABG بقيمها الطبيعية', p: [['pH', '7.35–7.45'], ['PaCO2', '35–45 mmHg'], ['HCO3', '22–26 mEq/L'], ['PaO2', '75–100 mmHg']], e: 'وكمان SaO2 95-100% والـ base excess من -4 لـ +2 حسب الكتاب العملي.' },
        { t: 'mcq', q: 'Kussmaul breathing (deep rapid respirations) is a sign of:', o: ['Metabolic acidosis', 'Metabolic alkalosis', 'Respiratory alkalosis', 'Normal state'], a: 0, e: 'الجسم بيحاول يطرد CO2 علشان يعوض الحموضة الأيضية (زي DKA والفشل الكلوي).' },
        { t: 'mcq', q: 'Vomiting and nasogastric suction can cause:', o: ['Metabolic alkalosis', 'Metabolic acidosis', 'Respiratory acidosis', 'Hyperkalemia'], a: 0, e: 'فقد حمض المعدة → metabolic alkalosis.' },
        { t: 'mcq', q: 'Anxiety and hyperventilation cause:', o: ['Respiratory alkalosis', 'Respiratory acidosis', 'Metabolic acidosis', 'No change'], a: 0, e: 'التنفس السريع بيطرد CO2 → respiratory alkalosis، ممكن يعمل tetany وChvostek/Trousseau إيجابي.' },
        { t: 'mcq', q: 'The most common type of shock is:', o: ['Distributive shock', 'Obstructive shock', 'Cardiogenic shock', 'Hypovolemic always'], a: 0, e: 'Distributive (زي septic) الأشهر، بعده hypovolemic ثم cardiogenic، والـ obstructive الأقل.' },
        { t: 'mcq', q: 'In septic shock, the first vasopressor is:', o: ['Norepinephrine (Levophed)', 'Atropine', 'Insulin', 'Furosemide'], a: 0, e: 'سوائل 30 مل/كجم، ولو الضغط فضل واطي: norepinephrine أول اختيار.' },
        { t: 'match', q: 'وصّل الصدمة الانسدادية بعلاجها', p: [['Tension pneumothorax', 'Needle decompression / chest tube'], ['Cardiac tamponade', 'Pericardiocentesis'], ['Pulmonary embolism', 'Heparin / thrombolytics'], ['Cardiogenic shock', 'Inotropes (dobutamine)']], e: 'علاج الـ obstructive = إزالة سبب الانسداد.' },
        { t: 'tf', q: 'Compensated (pre-shock) stage shows tachycardia and peripheral vasoconstriction.', a: true, e: 'صح، الجسم بيعوض نقص التروية بسرعة القلب وانقباض الأوعية.' }
      ]
    },
    {
      title: 'أزمات السكر والنزيف والمخ',
      questions: [
        { t: 'mcq', q: 'The most common precipitating cause of DKA is:', o: ['Infection', 'Overeating', 'Exercise', 'Sleep'], a: 0, e: 'العدوى أشهر سبب، مع إهمال جرعات الأنسولين.' },
        { t: 'mcq', q: 'In DKA, serum glucose is above ____ with bicarbonate < 18.', o: ['300 mg/dL', '120 mg/dL', '70 mg/dL', '1000 mg/dL'], a: 0, e: 'حسب كتاب الحالات الحرجة: سكر > 300، bicarbonate < 18، كيتونات في الدم والبول.' },
        { t: 'mcq', q: 'HHS usually has blood glucose of:', o: ['600–1200 mg/dL', '200–300 mg/dL', '<70 mg/dL', '100 mg/dL'], a: 0, e: 'HHS: سكر عالي جداً 600-1200، جفاف شديد، كيتونات قليلة أو معدومة، وبداية تدريجية.' },
        { t: 'mcq', q: 'The most common cause of hypoglycemic coma is:', o: ['Excess insulin administration', 'Infection', 'Overeating', 'Dehydration'], a: 0, e: 'زيادة جرعة الأنسولين أشهر سبب.' },
        { t: 'mcq', q: 'Severe hypoglycemia is blood glucose below:', o: ['54 mg/dL', '100 mg/dL', '150 mg/dL', '80 mg/dL'], a: 0, e: '< 70 = hypoglycemia، < 54 = شديد ومرتبط بتغير الوعي.' },
        { t: 'mcq', q: 'Upper GI bleeding occurs proximal to the:', o: ['Ligament of Treitz', 'Ileocecal valve', 'Anus', 'Pylorus only'], a: 0, e: 'النزيف العلوي قبل رباط Treitz ويمثل حوالي 80%، وأشهر سبب القرحة (40-50%).' },
        { t: 'mcq', q: 'Coffee-ground vomitus indicates:', o: ['Partially digested blood by gastric acid', 'Fresh active bleeding', 'Lower GI bleeding', 'Bile reflux'], a: 0, e: 'لون البن = دم اتهضم جزئياً بحمض المعدة. القيء الأحمر الفاتح = نزيف نشط.' },
        { t: 'mcq', q: 'Ischemic stroke accounts for about:', o: ['85%', '15%', '50%', '5%'], a: 0, e: 'Ischemic حوالي 85%، والباقي نزفي.' },
        { t: 'mcq', q: 'The thrombolytic used in acute ischemic stroke is:', o: ['Alteplase (rt-PA)', 'Heparin', 'Insulin', 'Atropine'], a: 0, e: 'Alteplase وريدي، أو mechanical thrombectomy، والأسبرين 325 مجم خلال 24-48 ساعة لو مش واخد tPA.' },
        { t: 'match', q: 'وصّل درجة إصابة الرأس بالـ GCS', p: [['Mild TBI', 'GCS 13–15'], ['Moderate TBI', 'GCS 9–12'], ['Severe TBI', 'GCS 3–8'], ['Pre-hospital rule', 'Assume cervical spine injury']], e: 'تصنيف إصابات الرأس حسب Glasgow Coma Scale.' },
        { t: 'tf', q: 'Stroke (WHO) is focal or global cerebral dysfunction lasting more than 24 hours or leading to death.', a: true, e: 'صح، وده تعريف الـ WHO في الكتاب.' }
      ]
    },
    {
      title: 'مجرى الهواء والشفط (عملي)',
      questions: [
        { t: 'mcq', q: 'The airway maneuver preferred in suspected cervical spine injury is:', o: ['Jaw-thrust maneuver', 'Head tilt–chin lift', 'Neck hyperextension', 'Recovery position first'], a: 0, e: 'الـ Jaw-thrust بيرفع الفك من غير ما نميل الراس، أما head tilt-chin lift ممنوع مع إصابة الرقبة.' },
        { t: 'mcq', q: 'An oropharyngeal airway is contraindicated in:', o: ['Conscious patient with gag reflex', 'Unconscious patient', 'BVM ventilation', 'Deeply obtunded patient'], a: 0, e: 'الـ OPA للمريض الفاقد الوعي بدون gag reflex؛ لو واعي هيعمل ترجيع.' },
        { t: 'mcq', q: 'A nasopharyngeal airway is contraindicated in:', o: ['Severe head/facial trauma (basal skull fracture)', 'Semiconscious patient', 'Gagging patient', 'Clenched teeth'], a: 0, e: 'ممنوع مع إصابات الوجه والجمجمة الشديدة لخطر دخوله للمخ.' },
        { t: 'mcq', q: 'Each suction pass should not exceed:', o: ['10 seconds', '30 seconds', '1 minute', '2 minutes'], a: 0, e: 'لا يزيد عن 10 ثواني لتقليل نقص الأكسجين، مع preoxygenation 30 ثانية قبله.' },
        { t: 'mcq', q: 'Wall suction pressure for adults (per the book) is:', o: ['100–150 mmHg (15–20 kPa)', '300–400 mmHg', '20–30 mmHg', '500 mmHg'], a: 0, e: '15-20 kPa = 100-150 مم زئبق لتقليل إصابة الغشاء المخاطي.' },
        { t: 'mcq', q: 'Suction is applied:', o: ['While withdrawing and rotating the catheter', 'While inserting', 'Continuously for 1 minute', 'Before preoxygenation'], a: 0, e: 'الشفط وقت السحب مع لف القسطرة، مش وقت الإدخال.' },
        { t: 'match', q: 'وصّل مضاعفة الشفط بسببها', p: [['Hypoxemia', 'Removal of oxygen with secretions'], ['Mucosal trauma', 'High pressure or rough technique'], ['Arrhythmias', 'Vagal stimulation / hypoxia'], ['Increased ICP', 'Coughing & straining']], e: 'مضاعفات الشفط الأساسية.' },
        { t: 'tf', q: 'Basal skull fracture is a contraindication to nasotracheal suctioning.', a: true, e: 'صح، مع اضطرابات النزيف والتشنج الشعبي وعدم الاستقرار الشديد.' }
      ]
    },
    {
      title: 'الأنابيب والتهوية والإنعاش (عملي)',
      questions: [
        { t: 'mcq', q: 'Chest tube purpose is to:', o: ['Restore negative pressure in the pleural cavity', 'Feed the patient', 'Measure CVP', 'Drain urine'], a: 0, e: 'إخراج هوا/دم/سوائل، والحفاظ على تمدد الرئة، واستعادة الضغط السلبي.' },
        { t: 'mcq', q: 'Fluctuation (tidaling) of water level in the water-seal chamber indicates:', o: ['Patent tube with normal respiration', 'Air leak', 'Tube is clamped', 'Infection'], a: 0, e: 'التذبذب مع التنفس طبيعي ومعناه الأنبوبة شغالة. الفقاقيع المستمرة بعد فترة = air leak.' },
        { t: 'tf', q: 'The nurse should routinely milk, strip or clamp the chest tube.', a: false, e: 'غلط. الكتاب بيقول: Don’t milk, strip, or clamp the tube لأنه بيولّد ضغط سلبي عالي جداً.' },
        { t: 'match', q: 'وصّل مصطلح التهوية الصناعية', p: [['Barotrauma', 'Alveolar rupture with air leak'], ['Volutrauma', 'Over-distension of alveoli'], ['Negative pressure ventilator', 'Iron lung'], ['Indication', 'Apnea / respiratory arrest']], e: 'مضاعفات ومفاهيم أساسية في الـ mechanical ventilation.' },
        { t: 'mcq', q: 'Before radial ABG sampling the nurse performs:', o: ['Modified Allen’s test', 'Mantoux test', 'Romberg test', 'Glasgow scale'], a: 0, e: 'اختبار Allen للتأكد من الدورة الجانبية من الشريان الزندي (لون الإيد يرجع خلال 5-15 ثانية).' },
        { t: 'mcq', q: 'Normal CVP measured at the mid-axillary 4th intercostal space is:', o: ['5–10 cm H2O (2–6 mmHg)', '20–30 cm H2O', '0 cm H2O', '50 mmHg'], a: 0, e: 'الـ CVP الطبيعي 5-10 سم ماء (2-6 مم زئبق) من مستوى الـ phlebostatic axis.' },
        { t: 'mcq', q: 'Current AHA sequence for CPR is:', o: ['C-A-B', 'A-B-C', 'B-A-C', 'D-A-B'], a: 0, e: 'C-A-B: الضغطات أولاً ثم مجرى الهوا ثم التنفس.' },
        { t: 'mcq', q: 'High-quality CPR compression depth is at least:', o: ['5 cm (2 inches)', '1 cm', '10 cm', '3 inches'], a: 0, e: 'عمق 5 سم على الأقل، معدل 100/دقيقة على الأقل (100-120)، رجوع كامل للصدر، وأقل توقف.' },
        { t: 'mcq', q: 'Compression to ventilation ratio in adult CPR is:', o: ['30:2', '15:1', '5:1', '50:5'], a: 0, e: '30 ضغطة : 2 نفس.' },
        { t: 'mcq', q: 'The crash cart purpose is to:', o: ['Provide immediate access to emergency drugs and equipment', 'Store patient files', 'Transport food', 'Keep linen'], a: 0, e: 'عربة الطوارئ لتخزين ونقل الأدوية والأجهزة الحيوية لمكان الـ code blue بسرعة.' },
        { t: 'mcq', q: 'The first-line drug in cardiac arrest given IV is:', o: ['Epinephrine (Adrenaline)', 'Insulin', 'Paracetamol', 'Furosemide'], a: 0, e: 'الأدرينالين أهم دواء في الـ arrest، وبيستخدم كمان في الـ anaphylaxis والربو.' },
        { t: 'mcq', q: 'TPN is indicated when:', o: ['The GI tract is non-functional', 'The patient eats normally', 'Mild nausea only', 'Before every surgery'], a: 0, e: 'الـ TPN لما الجهاز الهضمي مش شغال: انسداد، paralytic ileus، ناسور، إلخ.' }
      ]
    }
  ]
});

/* ---------------------------------------------------------------
   مادة: أسس السلوك في الصحة والمرض
   المصدر: Principles of Behavior in Health and Illness
---------------------------------------------------------------- */
QUESTION_BANK.push({
  id: 'behavior',
  year: 1,
  title: 'أسس السلوك في الصحة والمرض',
  en: 'Principles of Behavior in Health & Illness',
  icon: 'brain',
  color: '#14b8a6',
  levels: [
    {
      title: 'سلوك المرض ودور المريض',
      questions: [
        { t: 'mcq', q: 'Illness behavior is:', o: ['Any activity by a person who feels ill to define their health state and find a remedy', 'Behavior of healthy people to prevent disease', 'The doctor’s behavior', 'Hospital policy'], a: 0, e: 'سلوك المرض: أي نشاط يعمله اللي حاسس إنه عيان علشان يحدد حالته ويلاقي علاج.' },
        { t: 'mcq', q: 'Health behaviors of healthy people that reduce susceptibility to disease relate to:', o: ['Primary prevention', 'Secondary prevention', 'Tertiary prevention', 'Rehabilitation only'], a: 0, e: 'الأولية = سلوك الأصحاء للوقاية. الثانوية = مرتبطة بسلوك المرض والسيطرة عليه. الثالثية = مرتبطة بالـ sick role وتقليل أثر المرض.' },
        { t: 'match', q: 'رتّب: وصّل كل مرحلة من مراحل سلوك المرض بوصفها', p: [['Stage 1', 'Symptom experience'], ['Stage 2', 'Assumption of the sick role'], ['Stage 3', 'Medical care contact'], ['Stage 4', 'Dependent client role']], e: 'المرحلة الخامسة: Recovery and rehabilitation.' },
        { t: 'mcq', q: 'In which stage does the client accept care, sympathy and protection from life’s demands?', o: ['Dependent client role', 'Symptom experience', 'Medical care contact', 'Recovery'], a: 0, e: 'في مرحلة Dependent client role المريض بيعتمد على الفريق الصحي.' },
        { t: 'mcq', q: 'The sociologist who described the "sick role" is:', o: ['Talcott Parsons', 'Erikson', 'Freud', 'Maslow'], a: 0, e: 'Parsons عرّف الـ sick role بأربع خصائص (حقّين وواجبين).' },
        { t: 'match', q: 'وصّل: حقوق وواجبات الـ Sick role عند Parsons', p: [['Right 1', 'Exempt from normal social roles'], ['Right 2', 'Not responsible for their condition'], ['Obligation 1', 'Should try to get well'], ['Obligation 2', 'Seek competent help and cooperate']], e: 'حقّين: الإعفاء من الأدوار وعدم المسؤولية عن المرض. واجبين: يحاول يخف ويدوّر على مساعدة متخصصة ويتعاون.' },
        { t: 'tf', q: 'Parsons’ sick role model fits chronic illness better than acute illness.', a: false, e: 'غلط. النموذج مناسب للأمراض الحادة (حصبة، زايدة)، ومش مناسب للمزمنة لأن الشفاء مش متوقع فيها.' },
        { t: 'mcq', q: 'The two most common defense mechanisms used by ill people are:', o: ['Denial and regression', 'Sublimation and humor', 'Projection and undoing', 'Identification and compensation'], a: 0, e: 'الإنكار: يرفض يعترف بالمرض. النكوص: يرجع لسلوك طفولي ويطلب اهتمام أكتر.' },
        { t: 'tf', q: 'Denial may be helpful initially but destructive if it stops the patient seeking treatment.', a: true, e: 'صح: الإنكار بيحمي في الأول من الخوف الشديد، لكنه ضار على المدى الطويل.' },
        { t: 'match', q: 'وصّل نوع الـ sick role', p: [['Conditional', 'Temporary, expected recovery'], ['Unconditionally legitimate', 'Incurable illness'], ['Illegitimate', 'Stigmatized condition'], ['Factors affecting behavior', 'Personality, social experience, position']], e: 'الكتاب ذكر 3 أنواع للـ sick role.' }
      ]
    },
    {
      title: 'الاضطرابات الجسدية Somatoform',
      questions: [
        { t: 'mcq', q: 'Somatoform disorders are:', o: ['Mental illnesses causing bodily symptoms with no physical cause', 'Faked symptoms', 'Infections of the soma', 'Drug side effects'], a: 0, e: 'أمراض نفسية بتعمل أعراض جسدية حقيقية (المريض مش بيمثل) بدون سبب عضوي.' },
        { t: 'mcq', q: 'Briquet’s syndrome is another name for:', o: ['Somatization disorder', 'Hypochondriasis', 'Pain disorder', 'Conversion disorder'], a: 0, e: 'Somatization disorder (أو hysteria) بيبدأ قبل سن 30 وبيشمل أعضاء كتير.' },
        { t: 'match', q: 'وصّل النوع بوصفه', p: [['Hypochondriasis', 'Believes headache = brain tumor'], ['Body dysmorphic disorder', 'Obsessed with a physical flaw'], ['Conversion disorder', 'Unexplained paralysis or blindness'], ['Pseudocyesis', 'False belief of pregnancy']], e: 'الـ Pseudocyesis من نوع Somatoform disorder not otherwise specified.' },
        { t: 'mcq', q: 'Undifferentiated somatoform disorder requires unexplained complaints for at least:', o: ['6 months', '1 week', '1 month', '5 years'], a: 0, e: 'شكوى جسدية واحدة أو أكتر غير مفسرة لمدة 6 شهور على الأقل.' },
        { t: 'mcq', q: 'The best established treatment for somatization disorder is:', o: ['Cognitive behavioral therapy (CBT)', 'Surgery', 'Antibiotics', 'Many different doctors'], a: 0, e: 'CBT، مع علاقة قوية بطبيب واحد متمرس لتقليل الفحوصات غير اللازمة.' },
        { t: 'tf', q: 'In somatoform disorders, treatment focuses on improving daily functioning rather than managing symptoms.', a: true, e: 'صح حسب الكتاب، مع تقليل الضغوط ودعم الأسرة.' },
        { t: 'fill', q: 'In ____ disorder, pain typically starts after psychological stress or trauma.', a: 'pain', o: ['pain', 'conversion', 'dysmorphic', 'somatization'], e: 'Pain disorder: ألم بعد ضغط نفسي، والعوامل النفسية بتأثر على شدته.' }
      ]
    },
    {
      title: 'العلاقة العلاجية بين الممرض والمريض',
      questions: [
        { t: 'mcq', q: 'A therapeutic nurse-patient relationship is:', o: ['A planned, goal-directed communication process', 'A friendship', 'A social relationship for enjoyment', 'An intimate relationship'], a: 0, e: 'علاقة مخططة وهادفة لتقديم الرعاية للمريض وأسرته.' },
        { t: 'match', q: 'وصّل مرحلة العلاقة بما يحدث فيها', p: [['Pre-orientation', 'Gather data from chart and staff'], ['Orientation', 'Introduction, contract, trust develops'], ['Working', 'Patient takes responsibility for change'], ['Termination', 'Closure and spacing contacts']], e: 'المراحل الأربع للعلاقة العلاجية بالترتيب.' },
        { t: 'mcq', q: 'The contract between nurse and patient is established in the:', o: ['Orientation phase', 'Working phase', 'Termination phase', 'Pre-orientation phase'], a: 0, e: 'في الـ Orientation بيتفقوا على الأدوار والسرية والإنهاء.' },
        { t: 'mcq', q: 'Termination actually begins in the:', o: ['Orientation phase', 'Working phase', 'Last day only', 'Pre-orientation'], a: 0, e: 'الإنهاء بيبدأ من مرحلة الـ orientation لما الممرض يحدد مواعيد اللقاءات.' },
        { t: 'mcq', q: 'High anxiety, lack of trust and high dependency characterize the:', o: ['Orientation phase', 'Working phase', 'Termination phase', 'Social relationship'], a: 0, e: 'في الأول هم غرباء: قلق عالي، ثقة قليلة، اعتماد عالي.' },
        { t: 'mcq', q: '"I see you are sad — how can I help?" is an example of:', o: ['Empathy', 'Sympathy', 'Confrontation', 'Self-disclosure'], a: 0, e: 'التعاطف (Empathy) = فهم مشاعر المريض. أما "I feel so sorry for you" = Sympathy (شفقة).' },
        { t: 'match', q: 'وصّل عامل العلاقة بمعناه', p: [['Genuineness', 'Sincere, honest and authentic'], ['Respect', 'Worthwhile simply for being human'], ['Confrontation', 'Pointing out inconsistent behavior'], ['Trust', 'Confidence in the relationship']], e: 'عوامل نجاح العلاقة العلاجية.' },
        { t: 'tf', q: 'In a therapeutic relationship the focus remains on the patient’s issues, not the nurse’s.', a: true, e: 'صح: العلاقة علاجية مش اجتماعية، وهادفة ومركزة على المريض.' }
      ]
    },
    {
      title: 'الشخصية وحقوق المريض',
      questions: [
        { t: 'mcq', q: 'Personality is:', o: ['The combination of mental, physical and moral qualities that set one apart', 'Physical appearance only', 'Intelligence only', 'Social class'], a: 0, e: 'الشخصية مجموعة الصفات العقلية والجسدية والأخلاقية اللي بتميز الفرد.' },
        { t: 'mcq', q: 'Which factor determines the main lines of personality through genes?', o: ['Hereditary factors', 'Social factors', 'Psychological factors', 'Financial factors'], a: 0, e: 'العوامل: وراثية، اجتماعية، جسدية، نفسية.' },
        { t: 'match', q: 'وصّل اختبار الشخصية بفكرته', p: [['Draw-a-person test', 'Draw human figure of each sex'], ['MMPI', '550 questions, nine areas'], ['Sentence completion', '"When I get angry, I ..."'], ['Thematic Apperception Test', 'Tell a story about ambiguous pictures']], e: 'اختبارات إسقاطية (projective) لتقييم الشخصية.' },
        { t: 'mcq', q: 'Which is a characteristic of a healthy person?', o: ['Clear sense of identity', 'Unrealistic self-ideal', 'Negative body image', 'Poor role performance'], a: 0, e: 'الشخص السليم: أداء أدوار مرضي، مفهوم ذات إيجابي، صورة جسم دقيقة، مثال واقعي، وهوية واضحة.' },
        { t: 'mcq', q: 'Patient rights are:', o: ['A bill of particulars to protect patients by setting standards for hospital and staff', 'Hospital profit rules', 'Doctor privileges', 'Insurance policies'], a: 0, e: 'وثيقة لحماية المريض عن طريق معايير لمسؤولية المستشفى والفريق.' },
        { t: 'tf', q: 'The patient has the right to refuse treatment to the extent permitted by law.', a: true, e: 'صح، ويتعرف بالعواقب الطبية لرفضه.' },
        { t: 'tf', q: 'Patient records may be shared freely with anyone who asks.', a: false, e: 'غلط. سجلات المريض سرية (Confidential).' },
        { t: 'mcq', q: 'Which is a PATIENT RESPONSIBILITY?', o: ['Provide as much information as possible about health history', 'Choose the nurse’s salary', 'Write own prescriptions', 'Ignore the plan of care'], a: 0, e: 'مسؤوليات المريض: يدي معلومات، يسأل لو مش فاهم، يتبع الخطة، يحترم الآخرين، ويبلّغ بأي تغيير.' },
        { t: 'fill', q: 'A ____ is a power or privilege to which one has a just claim.', a: 'right', o: ['right', 'duty', 'role', 'law'], e: 'تعريف الحق في الكتاب.' }
      ]
    },
    {
      title: 'الضغوط والتكيّف',
      questions: [
        { t: 'mcq', q: 'Homeostasis is:', o: ['A dynamic process to maintain internal conditions within a range', 'A type of stress', 'A defense mechanism', 'A disease'], a: 0, e: 'الاتزان الداخلي: الحفاظ على حاجات زي pH وحرارة الجسم في مدى معين.' },
        { t: 'mcq', q: 'Eustress is:', o: ['Positive stress related to desirable events', 'Harmful stress', 'Chronic stress', 'No stress'], a: 0, e: 'الضغط الإيجابي: جواز، مولود، ترقية. الـ Distress هو الضغط السلبي.' },
        { t: 'match', q: 'وصّل نوع الـ stressor بمثاله', p: [['Physical', 'Noise, bright light, heat'], ['Physiological', 'Pain, hunger, infection'], ['Psychological', 'Divorce, loss of job'], ['Social relationships', 'Rudeness, bossiness']], e: 'أنواع مصادر الضغط حسب الكتاب.' },
        { t: 'match', q: 'وصّل مرحلة الضغط بصفتها', p: [['Alarm', 'Fight-or-flight, low resistance'], ['Resistance', 'High resistance (adaptation)'], ['Exhaustion', 'Resources depleted, disease'], ['Alarm hormones', 'Cortisol and adrenaline']], e: 'المراحل الثلاث للضغط (General adaptation).' },
        { t: 'mcq', q: 'During stress, ADH from the posterior pituitary causes:', o: ['Decreased urine output', 'Increased urine output', 'Low heart rate', 'Hypoglycemia'], a: 0, e: '↑ADH → ↑امتصاص المية → ↓البول. والكورتيزول بيزود السكر.' },
        { t: 'match', q: 'وصّل الحيلة الدفاعية بتعريفها', p: [['Denial', 'Refusing to acknowledge an event'], ['Displacement', 'Shifting action to a safer target'], ['Regression', 'Returning to a child state'], ['Conversion', 'Stress converted to physical symptoms']], e: 'كمان Repression = كبت الأفكار المزعجة لا شعورياً، وAvoidance = تجنب.' },
        { t: 'mcq', q: 'Setting priorities and seeking advice is:', o: ['Problem-focused coping', 'Emotion-focused coping', 'Negative coping', 'Denial'], a: 0, e: 'Problem-focused: بيحل المشكلة نفسها. Emotion-focused: بيتعامل مع المشاعر (يتكلم مع صاحبه، حمام دافي، جري).' },
        { t: 'tf', q: 'Substance abuse and denial are examples of positive coping.', a: false, e: 'غلط، دول negative coping. الإيجابي: رياضة ودعم اجتماعي.' },
        { t: 'fill', q: 'The ABC of stress management: Awareness, Belief and ____.', a: 'Commitment', o: ['Commitment', 'Control', 'Coping', 'Care'], e: 'A وعي، B إيمان بنفسك، C التزام.' }
      ]
    },
    {
      title: 'الوعي بالذات ومفهوم الذات',
      questions: [
        { t: 'mcq', q: 'Self-awareness is:', o: ['Understanding one’s own values, feelings and limitations and how they affect others', 'Knowing others’ secrets', 'Body image only', 'Self-esteem only'], a: 0, e: 'فهم قيمك ومشاعرك ونقاط قوتك وضعفك وتأثيرها على اللي حواليك.' },
        { t: 'match', q: 'وصّل ربع نافذة جوهاري', p: [['Open (Q1)', 'Known to self and others'], ['Blind (Q2)', 'Known to others, not to self'], ['Hidden (Q3)', 'Known to self only'], ['Unknown (Q4)', 'Unknown to self and others']], e: 'الهدف تكبير الـ Open quadrant وتصغير الباقيين.' },
        { t: 'mcq', q: 'Body image is:', o: ['The subjective view a person has of their physical appearance', 'Actual body weight', 'A role', 'Identity'], a: 0, e: 'صورة الجسم = نظرة الشخص لشكله، وبتتأثر بالبتر، استئصال الثدي، الـ colostomy، الحروق.' },
        { t: 'mcq', q: 'Self-esteem refers to:', o: ['The extent to which we like, accept or approve of ourselves', 'How we should behave', 'Roles in society', 'Body shape'], a: 0, e: 'تقدير الذات = قد إيه بنحب ونقبل نفسنا. أما Ideal self = إزاي المفروض أتصرف.' },
        { t: 'match', q: 'وصّل مكوّن مفهوم الذات', p: [['Self-esteem', 'How much we approve of ourselves'], ['Ideal self', 'How one should behave'], ['Role performance', 'Behaviors in social groups'], ['Identity', 'Sense of individuality over time']], e: 'مكونات الـ self-concept: صورة الجسم، تقدير الذات، الذات المثالية، الدور، الهوية.' },
        { t: 'match', q: 'وصّل نوع الدور بمثاله', p: [['Ascribed role', 'Age and sex (no choice)'], ['Assumed role', 'Occupation (by choice)'], ['High self-esteem', 'Confidence and self-acceptance'], ['Negative self-concept', 'Feeling worthless, withdrawal']], e: 'الدور المكتسب بالاختيار = Assumed، والمفروض = Ascribed.' },
        { t: 'tf', q: 'Comparing ourselves with more successful people tends to create a negative self-image.', a: true, e: 'صح حسب الكتاب.' }
      ]
    }
  ]
});

/* ---------------------------------------------------------------
   مادة: التقييم الصحي Health Assessment
   المصدر: Health Assessment (Nursing process, interview, physical exam)
---------------------------------------------------------------- */
QUESTION_BANK.push({
  id: 'assessment',
  year: 1,
  title: 'التقييم الصحي',
  en: 'Health Assessment',
  icon: 'clipboard',
  color: '#22c55e',
  levels: [
    {
      title: 'عملية التمريض وأنواع التقييم',
      questions: [
        { t: 'mcq', q: 'Assessment is the ____ phase of the nursing process.', o: ['First', 'Second', 'Third', 'Last'], a: 0, e: 'Assessment → Diagnosis → Planning → Implementation → Evaluation.' },
        { t: 'match', q: 'وصّل نوع التقييم بمثاله', p: [['Initial comprehensive', 'Nursing admission assessment'], ['Problem-focused', 'Hourly I&O in ICU'], ['Emergency', 'ABC during resuscitation'], ['Time-lapsed', 'Compare with baseline months later']], e: 'أنواع التقييم وتوقيتها وهدفها.' },
        { t: 'mcq', q: 'Pain, dizziness and nausea reported by the patient are:', o: ['Subjective data (symptoms)', 'Objective data (signs)', 'Lab data', 'Validated data only'], a: 0, e: 'Subjective = من كلام المريض. Objective = بالملاحظة والقياس والفحص والتحاليل.' },
        { t: 'tf', q: 'Blood pressure measured by the nurse is objective data.', a: true, e: 'صح، أي حاجة بتتقاس أو بتتشاف = objective (sign).' },
        { t: 'match', q: 'رتّب خطوات مرحلة التقييم', p: [['Step 1', 'Subjective data collection'], ['Step 2', 'Objective data collection'], ['Step 3', 'Validation of data'], ['Step 4', 'Documentation of data']], e: 'الأربع خطوات الأساسية في الـ assessment.' },
        { t: 'mcq', q: 'Validation of data means:', o: ['Confirming that collected data are reliable and accurate', 'Writing data in the chart', 'Making a diagnosis', 'Discharging the patient'], a: 0, e: 'التحقق إن البيانات صحيحة ودقيقة قبل ما نبني عليها.' },
        { t: 'mcq', q: 'To increase accuracy of data, the nurse should:', o: ['Not jump to conclusions', 'Accept the first impression', 'Ask only closed questions', 'Skip contradictory data'], a: 0, e: 'ما تستعجلش في الاستنتاج، واسأل أكتر، وراجع أي تناقض.' }
      ]
    },
    {
      title: 'المقابلة والتاريخ المرضي',
      questions: [
        { t: 'match', q: 'وصّل مرحلة المقابلة بما يحدث فيها', p: [['Introductory phase', 'Establish rapport, state purpose'], ['Working phase', 'Collect data from general to specific'], ['Termination phase', 'Summarize the data collected'], ['Throughout', 'Observe nonverbal behaviors']], e: 'مراحل الـ interview الثلاث.' },
        { t: 'mcq', q: 'To elicit information, the nurse should use whenever possible:', o: ['Open-ended questions', 'Leading questions', 'Only yes/no questions', 'Medical jargon'], a: 0, e: 'الأسئلة المفتوحة الأول، وبعدين أسئلة محددة لتفاصيل.' },
        { t: 'tf', q: 'If the patient shows fatigue, the nurse should end the interview; it need not be completed in one session.', a: true, e: 'صح حسب الكتاب.' },
        { t: 'mcq', q: 'The chief complaint is:', o: ['The reason for seeking care, usually in the client’s own words', 'The doctor’s diagnosis', 'Family history', 'Lab result'], a: 0, e: 'الشكوى الرئيسية بكلام المريض نفسه، وبتتوصف بـ PQRST وCOLDSPA.' },
        { t: 'match', q: 'COLDSPA: وصّل الحرف بمعناه', p: [['C', 'Character'], ['O', 'Onset'], ['L', 'Location'], ['D', 'Duration']], e: 'وكمان S = Severity، P = Pattern، A = Associated factors.' },
        { t: 'match', q: 'PQRST: وصّل الحرف بمعناه', p: [['P', 'Provoke / Palliative'], ['Q', 'Quality / Quantity'], ['R', 'Region / Radiation'], ['S', 'Severity (scale 1–10)']], e: 'و T = Timing.' },
        { t: 'mcq', q: 'Age, sex, marital status, occupation and religion are part of:', o: ['Biographic data', 'Chief complaint', 'Family history', 'Review of systems'], a: 0, e: 'ترتيب التاريخ: البيانات الشخصية، الشكوى، التاريخ الحالي، السابق، الحالة الحالية، العائلي، النفسي الاجتماعي.' },
        { t: 'mcq', q: 'Medications, allergies, smoking, immunization and sleep pattern belong to:', o: ['Current health status', 'Past health history', 'Family history', 'Biographic data'], a: 0, e: 'دي في الـ Current health status حسب الكتاب.' }
      ]
    },
    {
      title: 'مهارات الفحص الأربع',
      questions: [
        { t: 'mcq', q: 'The usual sequence of physical examination is:', o: ['Inspection, palpation, percussion, auscultation', 'Auscultation, palpation, inspection, percussion', 'Palpation, inspection, auscultation, percussion', 'Percussion first'], a: 0, e: 'الترتيب العام: نظر، جس، طرق، سماع.' },
        { t: 'mcq', q: 'When examining the ABDOMEN, the order changes to:', o: ['Inspection, auscultation, percussion, palpation', 'Palpation before auscultation', 'Percussion first', 'Auscultation last'], a: 0, e: 'في البطن بنسمع قبل الطرق والجس علشان الجس ميغيرش أصوات الأمعاء.' },
        { t: 'match', q: 'وصّل جزء اليد بما يحس به', p: [['Finger pads', 'Pulse, texture, masses'], ['Ulnar/palmar surface', 'Vibration, thrill, fremitus'], ['Dorsal surface', 'Temperature'], ['Two hands', 'Bimanual palpation']], e: 'استخدام أجزاء اليد في الجس.' },
        { t: 'mcq', q: 'Deep palpation depresses the surface:', o: ['2.5–5 cm', '1–2 cm', '0.5 cm', '10 cm'], a: 0, e: 'Moderate 1-2 سم، Deep 2.5-5 سم لتحديد أعضاء البطن والكتل.' },
        { t: 'tf', q: 'Tender areas should be palpated first.', a: false, e: 'غلط. الأماكن المؤلمة تتجس في الآخر، وبإيد دافية.' },
        { t: 'match', q: 'وصّل صوت الطرق بمكانه', p: [['Resonance', 'Normal lung'], ['Hyperresonance', 'Emphysema'], ['Tympany', 'Gastric bubble'], ['Dullness', 'Liver, full bladder']], e: 'والـ Flatness فوق العضلات والعظم.' },
        { t: 'mcq', q: 'Percussion in which the plexor strikes the examiner’s other finger is:', o: ['Indirect percussion', 'Direct percussion', 'Blunt percussion', 'Bimanual'], a: 0, e: 'Direct: إيد واحدة تخبط الجسم مباشرة. Blunt: بقبضة أو حرف اليد.' },
        { t: 'mcq', q: 'Auscultation is:', o: ['Listening to sounds produced inside the body', 'Visual examination', 'Touching the body', 'Striking the body'], a: 0, e: 'السماع بالسماعة لأصوات القلب والرئة والأوعية والأمعاء.' },
        { t: 'fill', q: '____ is the visual examination of the client.', a: 'Inspection', o: ['Inspection', 'Palpation', 'Percussion', 'Auscultation'], e: 'تكون منظمة، في إضاءة كويسة (طبيعية)، مع مقارنة الجانبين.' }
      ]
    },
    {
      title: 'الجلد والرأس والعين والأذن',
      questions: [
        { t: 'match', q: 'وصّل لون الجلد بدلالته', p: [['Central cyanosis', 'Cardiopulmonary problem'], ['Jaundice', 'Yellow sclera — liver'], ['Pallor', 'Anemia, decreased blood supply'], ['Erythema', 'Inflammation or allergy']], e: 'تغيرات لون الجلد في الفحص.' },
        { t: 'mcq', q: 'Normal nail base angle is about:', o: ['160°', '180°', '90°', '45°'], a: 0, e: 'الطبيعي 160°. Clubbing بدري = 180° مع إحساس إسفنجي، ومتأخر أكتر من 180° (hypoxia).' },
        { t: 'mcq', q: 'Spoon-shaped nails (koilonychia) are seen in:', o: ['Iron deficiency anemia', 'Hypoxia', 'Normal people', 'Fever'], a: 0, e: 'Koilonychia في أنيميا نقص الحديد وRaynaud.' },
        { t: 'match', q: 'وصّل الآفة الجلدية', p: [['Vitiligo', 'Patchy depigmentation'], ['Petechiae', 'Small red/purple bleeding spots'], ['Ecchymosis', 'Bruise'], ['Albinism', 'Total loss of pigment']], e: 'مصطلحات الجلد المهمة.' },
        { t: 'mcq', q: 'Visual acuity of 20/40 means:', o: ['Myopia — impaired far vision', 'Perfect vision', 'Presbyopia', 'Blindness'], a: 0, e: 'الطبيعي 20/20 على بعد 20 قدم من Snellen chart، وكل ما الرقم التاني يكبر النظر يضعف.' },
        { t: 'mcq', q: 'Presbyopia means:', o: ['Impaired near vision', 'Impaired far vision', 'Drooping eyelid', 'Unequal pupils'], a: 0, e: 'Presbyopia = ضعف النظر القريب (طول نظر الشيخوخة). Ptosis = تدلي الجفن، Anisocoria = حدقات مختلفة.' },
        { t: 'mcq', q: 'In the Rinne test, normally:', o: ['Air conduction > bone conduction', 'Bone conduction > air conduction', 'Both absent', 'Sound lateralizes'], a: 0, e: 'الطبيعي AC > BC. في الصمم التوصيلي BC ≥ AC.' },
        { t: 'mcq', q: 'In the Weber test with conductive hearing loss, sound lateralizes to:', o: ['The poor (affected) ear', 'The good ear', 'Neither ear', 'Both equally'], a: 0, e: 'التوصيلي → للأذن التعبانة. الحسي العصبي → للأذن السليمة.' },
        { t: 'tf', q: 'The Romberg test assesses equilibrium; the client should keep position for 20 seconds with minimal swaying.', a: true, e: 'صح. لو فقد التوازن = اضطراب دهليزي (vestibular).' }
      ]
    },
    {
      title: 'الصدر والقلب والأوعية',
      questions: [
        { t: 'mcq', q: 'Pursed-lip breathing is seen in:', o: ['Asthma or emphysema', 'Normal breathing', 'Pneumonia only', 'Anemia'], a: 0, e: 'بيبطّأ الزفير ويخلي الحويصلات مفتوحة وقت أطول.' },
        { t: 'mcq', q: 'Nasal flaring indicates:', o: ['Hypoxia with labored respiration', 'Normal effort', 'Fever', 'Sleep'], a: 0, e: 'رفرفة الأنف علامة صعوبة تنفس ونقص أكسجين.' },
        { t: 'mcq', q: 'Consolidation (e.g. pneumonia) causes tactile fremitus to:', o: ['Increase', 'Decrease', 'Stay normal', 'Disappear always'], a: 0, e: 'الـ consolidation بيزود الـ fremitus، والهوا المحبوس (emphysema) بيقلله.' },
        { t: 'mcq', q: 'The apical impulse (PMI) is palpated at:', o: ['5th ICS, midclavicular line', '2nd ICS right sternal border', '3rd ICS left', 'Xiphoid'], a: 0, e: 'في منطقة الـ mitral، المسافة الخامسة على خط منتصف الترقوة. لو اتزحزح = تضخم البطين الأيسر.' },
        { t: 'match', q: 'وصّل درجة النبض', p: [['0', 'Absent'], ['1+', 'Weak'], ['2+', 'Normal'], ['4+', 'Bounding']], e: 'و 3+ = increased.' },
        { t: 'mcq', q: 'A pulse deficit is:', o: ['Difference between apical and radial pulse rates', 'Weak pulse', 'Absent pulse', 'Irregular rhythm only'], a: 0, e: 'الطبيعي النبض القمي والكعبري متساويين؛ الفرق = pulse deficit.' },
        { t: 'match', q: 'وصّل: قرحة وريدية ولا شريانية؟', p: [['Venous ulcer', 'Near medial malleolus, pulses present'], ['Arterial ulcer', 'Toe tips, pulses diminished'], ['Capillary refill >3 s', 'Arterial insufficiency'], ['Pitting edema', 'Venous insufficiency']], e: 'الشرياني: بارد، نبض ضعيف، capillary refill بطيء. الوريدي: دافي، نبض موجود.' },
        { t: 'mcq', q: 'Lymphedema is characteristically:', o: ['Non-pitting', 'Pitting 1+', 'Always painful', 'Due to arterial disease'], a: 0, e: 'Lymphedema non-pitting، أما الـ chronic venous insufficiency = pitting.' },
        { t: 'fill', q: 'Normal capillary refill is less than ____ seconds.', a: '2', o: ['2', '10', '30', '60'], e: 'حسب جدول PATCHES في الكتاب أقل من 2 ثانية (وفي جدول القرح < 3 ثواني).' },
        { t: 'tf', q: 'Pallor of the legs on elevation indicates arterial insufficiency.', a: true, e: 'صح (Position change test).' }
      ]
    },
    {
      title: 'البطن والعضلات والجهاز العصبي',
      questions: [
        { t: 'mcq', q: 'Normal bowel sounds are heard at a rate of:', o: ['5–30 per minute', '1 per minute', '60–100 per minute', 'Absent normally'], a: 0, e: 'Clicks and gurgles من 5 لـ 30 في الدقيقة.' },
        { t: 'match', q: 'وصّل صوت الأمعاء بدلالته', p: [['Hyperactive', 'Diarrhea, early obstruction'], ['Hypoactive', 'After surgery, late obstruction'], ['Absent', 'Peritonitis, paralytic ileus'], ['Bruit', 'Turbulent arterial flow (aneurysm)']], e: 'الـ bruit بيتسمع بالـ bell وطبيعياً مش موجود.' },
        { t: 'mcq', q: 'Rebound tenderness is a sign of:', o: ['Peritoneal irritation such as appendicitis', 'Gallbladder only', 'Normal abdomen', 'Constipation'], a: 0, e: 'ألم حاد لما نشيل الضغط فجأة = تهيج البريتون (الزايدة).' },
        { t: 'mcq', q: 'Positive Murphy’s sign suggests:', o: ['Cholecystitis', 'Appendicitis', 'Ascites', 'Hernia'], a: 0, e: 'ألم شديد يوقف الشهيق عند جس المرارة.' },
        { t: 'mcq', q: 'The shifting dullness test detects:', o: ['Ascites (fluid)', 'Gas', 'Liver size', 'Hernia'], a: 0, e: 'السائل بيتحرك للجزء السفلي ويدي dullness مع تغيير الوضع.' },
        { t: 'match', q: 'وصّل مستوى الوعي', p: [['Lethargy', 'Opens eyes, answers, falls asleep'], ['Obtunded', 'Opens eyes to loud voice, slow'], ['Stupor', 'Awakens to vigorous shake or pain'], ['Coma', 'Unresponsive to all stimuli']], e: 'درجات نقص الوعي حسب الكتاب.' },
        { t: 'match', q: 'الـ 7 P’s للتقييم السريع للأطراف', p: [['Pallor', 'Pale skin'], ['Paresthesia', 'Numbness / tingling'], ['Polar', 'Cold extremity'], ['Pulselessness', 'Absent pulse']], e: 'وكمان Pain، Paralysis، Puffiness.' },
        { t: 'mcq', q: 'Inability to identify a scent indicates dysfunction of cranial nerve:', o: ['I (olfactory)', 'II (optic)', 'VII (facial)', 'X (vagus)'], a: 0, e: 'العصب الأول للشم.' },
        { t: 'tf', q: 'Kyphosis (rounding of the thoracic curve) is common in older women.', a: true, e: 'صح. والـ Scoliosis = انحراف جانبي في العمود الفقري.' }
      ]
    }
  ]
});

/* ---------------------------------------------------------------
   مادة: اللغة الإنجليزية للتمريض والمصطلحات الطبية
   المصدر: English for Nursing Students (+ مستوى مصطلحات طبية أساسية)
---------------------------------------------------------------- */
QUESTION_BANK.push({
  id: 'english',
  year: 1,
  title: 'الإنجليزي والمصطلحات الطبية',
  en: 'English for Nursing',
  icon: 'book',
  color: '#6366f1',
  levels: [
    {
      title: 'أقسام الكلام Parts of Speech',
      questions: [
        { t: 'mcq', q: 'How many parts of speech are there in English?', o: ['Eight', 'Five', 'Ten', 'Six'], a: 0, e: 'Noun, pronoun, adjective, verb, adverb, preposition, conjunction, interjection.' },
        { t: 'mcq', q: '"He ran fast so he wouldn’t be late." Here "fast" is:', o: ['An adverb', 'A verb', 'A noun', 'An adjective'], a: 0, e: 'بتوصف إزاي جري → adverb. في "They will fast" فعل، وفي "Their fast lasted" اسم.' },
        { t: 'match', q: 'وصّل الكلمة بنوعها', p: [['happiness', 'Noun (quality)'], ['quickly', 'Adverb'], ['beautiful', 'Adjective'], ['under', 'Preposition']], e: 'الاسم ممكن يكون شخص، مكان، شيء، مادة، أو صفة معنوية زي happiness.' },
        { t: 'mcq', q: 'Words that name people, places and things are:', o: ['Nouns', 'Verbs', 'Adverbs', 'Conjunctions'], a: 0, e: 'Nouns = أسماء.' },
        { t: 'mcq', q: 'A word that expresses action or state of being is a:', o: ['Verb', 'Noun', 'Pronoun', 'Preposition'], a: 0, e: 'ومفيش جملة من غير فعل.' },
        { t: 'tf', q: 'A sentence is not a sentence without at least one verb.', a: true, e: 'صح حسب الكتاب.' },
        { t: 'fill', q: '"Ouch!" and "Wow!" are examples of ____.', a: 'interjections', o: ['interjections', 'conjunctions', 'prepositions', 'pronouns'], e: 'Interjection = كلمة تعبر عن انفعال.' }
      ]
    },
    {
      title: 'الضمائر والأفعال',
      questions: [
        { t: 'match', q: 'وصّل الضمير بنوعه', p: [['myself (I did it myself)', 'Reflexive / emphatic'], ['mine', 'Possessive'], ['who, which, that', 'Relative'], ['him', 'Object pronoun']], e: 'أنواع الضمائر في الكتاب.' },
        { t: 'mcq', q: 'Choose the correct pronoun: "The children frightened ____ with ghost stories."', o: ['themselves', 'them', 'theirselves', 'their'], a: 0, e: 'لما الفاعل والمفعول نفس الشخص نستخدم reflexive: themselves.' },
        { t: 'mcq', q: 'Which is a LINKING (state of being) verb?', o: ['seem', 'run', 'catch', 'jump'], a: 0, e: 'Linking verbs: am, is, are, was, were, be, become, seem...' },
        { t: 'mcq', q: '"The chili tastes good." Here "tastes" is:', o: ['A linking verb', 'An action verb', 'A noun', 'An adverb'], a: 0, e: 'الأكل مبيدوقش، فهي بتعبر عن حالة = linking. أما "Martha tasted the chili" = action.' },
        { t: 'mcq', q: '"Sheila had answered all their questions." The tense is:', o: ['Past perfect', 'Present perfect', 'Simple past', 'Future perfect'], a: 0, e: 'had + past participle = past perfect.' },
        { t: 'mcq', q: '"The truck was hit by the train." This sentence is in the:', o: ['Passive voice', 'Active voice', 'Future tense', 'Imperative'], a: 0, e: 'المبني للمجهول بيركز على اللي وقع عليه الفعل وبيقلل دور الفاعل.' },
        { t: 'mcq', q: 'At the moment we ____ our clothes.', o: ['are washing', 'wash', 'are wash', 'washing'], a: 0, e: 'At the moment → present continuous.' },
        { t: 'mcq', q: 'That’s right. I ____ with you.', o: ['agree', 'am agree', 'am agreeing', 'agreeing'], a: 0, e: 'agree فعل حالة (stative) مبيجيش في continuous.' },
        { t: 'mcq', q: 'I’m ____ a teacher when I finish my studies.', o: ['going to be', 'being', 'going to', 'be'], a: 0, e: 'خطة مستقبلية: going to + verb.' }
      ]
    },
    {
      title: 'الصفات والمقارنة وأدوات الربط',
      questions: [
        { t: 'mcq', q: 'Comparing two things with "comfortable":', o: ['more comfortable', 'comfortabler', 'most comfortable', 'comfortablest'], a: 0, e: 'الكلمات الطويلة بنستخدم معاها more بدل er.' },
        { t: 'mcq', q: 'Barbara drives ____ than Pat.', o: ['more carefully', 'carefullier', 'most carefully', 'carefuller'], a: 0, e: 'الـ adverbs المنتهية بـ ly مش بناخد er، بنستخدم more.' },
        { t: 'match', q: 'وصّل الصفة بدرجات مقارنتها', p: [['good', 'better – best'], ['bad', 'worse – worst'], ['nice', 'nicer – nicest'], ['beautiful', 'more – most beautiful']], e: 'good وbad مقارنتهم شاذة (irregular).' },
        { t: 'mcq', q: 'Words like "dead" and "correct" that cannot be compared are called:', o: ['Absolute adjectives', 'Irregular adjectives', 'Linking verbs', 'Articles'], a: 0, e: 'مينفعش نقول more dead أو more correct.' },
        { t: 'mcq', q: 'The mnemonic FANBOYS refers to:', o: ['Co-ordinate conjunctions', 'Prepositions', 'Pronouns', 'Articles'], a: 0, e: 'For, And, Nor, But, Or, Yet, So.' },
        { t: 'mcq', q: '"Not only ... but also" is an example of:', o: ['Correlative conjunctions', 'Co-ordinate conjunctions', 'Prepositions', 'Interjections'], a: 0, e: 'Correlative = أدوات ربط بتيجي أزواج زي either/or و neither/nor.' },
        { t: 'fill', q: 'It rained, ____ they cancelled the outing.', a: 'so', o: ['so', 'but', 'nor', 'yet'], e: 'so = نتيجة.' },
        { t: 'tf', q: 'The words a, an and the are called articles.', a: true, e: 'صح: a, an = indefinite، و the = definite.' }
      ]
    },
    {
      title: 'دور الممرض وتاريخ التمريض',
      questions: [
        { t: 'mcq', q: 'The founder of modern nursing is:', o: ['Florence Nightingale', 'Clara Barton', 'Dorothea Dix', 'Mary Seacole'], a: 0, e: 'Nightingale أسست أول مدرسة تمريض علمانية سنة 1860، ويوم التمريض العالمي في عيد ميلادها.' },
        { t: 'mcq', q: 'Nightingale’s work in the Crimean War reduced mortality from 42% to:', o: ['2%', '20%', '30%', '10%'], a: 0, e: 'بتحسين النظافة والتعقيم.' },
        { t: 'match', q: 'وصّل الممرضة بإنجازها', p: [['Clara Barton', 'Founder of the American Red Cross'], ['Dorothea Dix', 'Superintendent of Army Nurses, advocate for mentally ill'], ['Mary Seacole', 'Founded The British Hotel in Crimea'], ['Florence Nightingale', 'First nursing school 1860']], e: 'Clara Barton لقبها "angel of the battlefield".' },
        { t: 'mcq', q: 'Speaking for the patient’s best interests is called:', o: ['Patient advocacy', 'Planning of care', 'Diagnosis', 'Discharge'], a: 0, e: 'من أدوار الممرض: رعاية المريض، الدفاع عنه، التخطيط للرعاية، والتثقيف والدعم.' },
        { t: 'mcq', q: 'An antiseptic is a substance that:', o: ['Destroys bacteria or keeps them from increasing', 'Feeds bacteria', 'Causes infection', 'Freezes food'], a: 0, e: 'زي الكحول واليود والفورمالين.' },
        { t: 'mcq', q: 'The greatest of nature’s antiseptics are white blood cells called:', o: ['Phagocytes', 'Platelets', 'Red cells', 'Plasma'], a: 0, e: 'الـ phagocytes بتلتهم (devour) البكتيريا.' },
        { t: 'mcq', q: 'In the passage, "devour" probably means:', o: ['Consume', 'Enter', 'Infect', 'Rush'], a: 0, e: 'devour = يلتهم/يستهلك.' },
        { t: 'mcq', q: '"Thawed out" is the opposite of:', o: ['Frozen', 'Cold', 'Moist', 'Warm'], a: 0, e: 'thaw = يسيح بعد التجميد.' },
        { t: 'tf', q: 'Bacteria need moisture and a fairly warm atmosphere to grow.', a: true, e: 'علشان كده التجميد بيمنع نموها.' }
      ]
    },
    {
      title: 'عبارات التواصل في المستشفى',
      questions: [
        { t: 'mcq', q: 'The most polite way to ask for permission:', o: ['Would you mind if I checked your blood pressure?', 'Give me your arm.', 'Blood pressure now!', 'You must let me.'], a: 0, e: 'Would you mind if... / May I... صيغ مهذبة لطلب الإذن.' },
        { t: 'mcq', q: 'Asking for clarification:', o: ['Sorry, could you repeat that, please?', 'I disagree.', 'Goodbye.', 'Thanks a lot.'], a: 0, e: 'لما متفهمش كلام المريض اطلب منه يعيد بأدب.' },
        { t: 'match', q: 'وصّل العبارة بوظيفتها', p: [['How do you do?', 'Greeting / introduction'], ['Why don’t you rest a little?', 'Giving suggestions'], ['In my opinion...', 'Expressing opinion'], ['Sorry to interrupt, but...', 'Interrupting']], e: 'Formulas of socializing من الكتاب.' },
        { t: 'mcq', q: 'A suitable reply to "Thank you very much, nurse":', o: ['You’re welcome.', 'Yes, I am.', 'See you.', 'Excuse me.'], a: 0, e: 'You’re welcome / Not at all / My pleasure.' },
        { t: 'mcq', q: 'Answering a hospital phone call professionally:', o: ['Good morning, Ward 5, Nurse Sara speaking. How can I help you?', 'What?', 'Who are you?', 'Call later.'], a: 0, e: 'التحية + المكان + اسمك + عرض المساعدة.' },
        { t: 'fill', q: 'My brother is really ____. He can’t sit quietly for two minutes!', a: 'lively', o: ['lively', 'modest', 'arrogant', 'generous'], e: 'lively = نشيط/مفعم بالحيوية.' }
      ]
    },
    {
      title: 'المصطلحات الطبية الأساسية',
      questions: [
        { t: 'match', q: 'وصّل اللاحقة بمعناها', p: [['-itis', 'Inflammation'], ['-ectomy', 'Surgical removal'], ['-ostomy', 'Creating an opening'], ['-algia', 'Pain']], e: 'مثال: appendicitis، appendectomy، colostomy، neuralgia.' },
        { t: 'match', q: 'وصّل البادئة بمعناها', p: [['tachy-', 'Fast'], ['brady-', 'Slow'], ['hyper-', 'Above / excessive'], ['hypo-', 'Below / deficient']], e: 'tachycardia، bradycardia، hypertension، hypoglycemia.' },
        { t: 'match', q: 'وصّل الجذر بالعضو', p: [['cardi/o', 'Heart'], ['hepat/o', 'Liver'], ['nephr/o', 'Kidney'], ['gastr/o', 'Stomach']], e: 'وكمان pulmon/o رئة، neur/o عصب، oste/o عظم، derm/o جلد.' },
        { t: 'mcq', q: '"Hepatomegaly" means:', o: ['Enlarged liver', 'Liver inflammation', 'Liver removal', 'Liver pain'], a: 0, e: '-megaly = تضخم.' },
        { t: 'mcq', q: '"Dyspnea" means:', o: ['Difficult breathing', 'No breathing', 'Fast breathing', 'Normal breathing'], a: 0, e: 'dys- صعوبة + -pnea تنفس. Apnea = توقف التنفس.' },
        { t: 'mcq', q: '"Hematuria" means:', o: ['Blood in urine', 'Vomiting blood', 'Low blood', 'Blood clot'], a: 0, e: 'hemat- دم + -uria بول. أما hematemesis = قيء دم.' },
        { t: 'mcq', q: 'The suffix "-scopy" means:', o: ['Visual examination with an instrument', 'Removal', 'Repair', 'Inflammation'], a: 0, e: 'endoscopy، bronchoscopy. أما -plasty = إصلاح جراحي.' },
        { t: 'fill', q: 'Inflammation of the joints is called ____.', a: 'arthritis', o: ['arthritis', 'osteitis', 'dermatitis', 'neuritis'], e: 'arthr/o = مفصل + -itis التهاب.' },
        { t: 'mcq', q: '"Leukopenia" means:', o: ['Decreased white blood cells', 'Increased white cells', 'Red cells destruction', 'Blood cancer'], a: 0, e: 'leuk/o أبيض + -penia نقص.' },
        { t: 'tf', q: '"Gastrectomy" means making an opening into the stomach.', a: false, e: 'غلط: gastrectomy = استئصال المعدة. فتحة = gastrostomy، وشق = gastrotomy.' }
      ]
    }
  ]
});


/* =====================================================================
   الجزء (٢): محرك اللعبة
   ---------------------------------------------------------------------
   ٢-١ الإعدادات   ٢-٢ أدوات مساعدة   ٢-٣ الحفظ (localStorage)   ٢-٤ الأصوات
   ٢-٥ الرسومات الطبية المتحركة SVG   ٢-٦ أيقونات الواجهة   ٢-٧ المؤثرات الاحتفالية
   ٢-٨ التقدّم والرتب   ٢-٩ الشارات   ٢-١٠ التنقل بين الشاشات   ٢-١١ الشاشات
   ٢-١٢ محرك الأسئلة (التكرار المتباعد)   ٢-١٣ التشغيل
   ===================================================================== */

/* ---------- ٢-١ الإعدادات العامة ---------- */
const APP = {
  name: 'نيرسورا',
  version: '1.0.0',
  storeKey: 'nursy_v1',
  passPercent: 70,          // نسبة النجاح المطلوبة لفتح المستوى اللي بعده
  quickCount: 10,           // عدد أسئلة التحدي السريع
  reviewMax: 15             // أقصى عدد أسئلة في جولة المراجعة
};

/* نقاط الخبرة XP */
const XP = { first: 10, comboStep: 2, comboMax: 5, retry: 4, review: 6, passBonus: 30, starBonus: 10 };

/* صناديق التكرار المتباعد (Leitner): بعد كام يوم السؤال يرجع للمراجعة */
const REVIEW_DAYS = [0, 0, 1, 3, 7];   // box 1 = النهارده، box 2 = بكرة، box 3 = بعد ٣ أيام، box 4 = بعد أسبوع ثم يخرج

/* الرتب حسب مجموع النقاط */
const RANKS = [
  [0, 'طالب جديد'], [150, 'طالب مجتهد'], [400, 'ممرض متدرب'], [800, 'ممرض شاطر'], [1400, 'ممرض ماهر'],
  [2200, 'ممرض متميز'], [3200, 'ممرض خبير'], [4500, 'رئيس تمريض'], [6000, 'نجم الكلية'],
  [8000, 'بروفيسور التمريض'], [10500, 'أسطورة التمريض']
];

const TYPE_NAME = { mcq: 'اختيار من متعدد', tf: 'صح ولا غلط', match: 'توصيل', fill: 'املأ الفراغ' }; // بتتترجم بـ L()
const PRAISE = ['ممتاز!', 'برافو عليك!', 'إجابة صح!', 'أحسنت!', 'عاش يا بطل!', 'كده تمام!', 'شغل عالي!', 'مذاكرة نضيفة!'];
const CHEER = ['ولا يهمك، ركّز في الشرح', 'قربت! اقرا الشرح كويس', 'غلطة النهارده = معلومة ثابتة بكرة'];

/* ---------- ٢-٢ أدوات مساعدة ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rand = a => a[Math.floor(Math.random() * a.length)];
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function dayStr(t) { const d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
const today = () => dayStr(Date.now());
const DAY = 864e5;
function shade(hex, p) { // تفتيح/تغميق لون (p سالب = أغمق)
  const n = parseInt(hex.slice(1), 16), f = x => Math.max(0, Math.min(255, Math.round(p < 0 ? x * (1 + p) : x + (255 - x) * p)));
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(f).map(x => x.toString(16).padStart(2, '0')).join('');
}
const subjById = id => QUESTION_BANK.find(s => s.id === id);
function qByRef(ref) { const [sid, li, qi] = ref.split('|'); const s = subjById(sid); const q = s && s.levels[+li] && s.levels[+li].questions[+qi]; return q ? { q, ref, sid } : null; }

/* ---------- ٢-٣ الحفظ في localStorage ---------- */
const DEF_STATE = {
  v: 1, xp: 0, correct: 0, answered: 0, bestCombo: 0, streak: 0, lastDay: '', days: 0,
  badges: {},          // الشارات اللي اتكسبت { id: تاريخ }
  subj: {},            // تقدّم كل مادة { id: { played, done, lv: { رقم المستوى: { best, stars, passed } } } }
  review: {},          // بنك المراجعة { 'مادة|مستوى|سؤال': { box, due } }
  reviewOk: 0, quickPerfect: 0, year: 1,
  watched: {},         // فيديوهات الشرح اللي اتشافت { 'مادة-مستوى': تاريخ }
  settings: { sound: true, dark: null, calm: false, lang: 'ar', qlang: 'en' }
};
let st = load();
function load() {
  const base = JSON.parse(JSON.stringify(DEF_STATE));
  try {
    const s = JSON.parse(localStorage.getItem(APP.storeKey) || 'null');
    if (s && s.v) return Object.assign(base, s, { settings: Object.assign(base.settings, s.settings || {}) });
  } catch (e) { /* ملف تالف: نبدأ من جديد */ }
  return base;
}
function save() { try { localStorage.setItem(APP.storeKey, JSON.stringify(st)); } catch (e) {} }
/* ---------- ٢-٣ب اللغات (حزم بتتحمّل عند الطلب) ----------
   لغتين منفصلين في الإعدادات:
   - st.settings.lang  = لغة التطبيق (الشاشات + شرح الإجابات + الفيديوهات): 'ar' (الأساسي) أو 'en'.
   - st.settings.qlang = لغة الأسئلة نفسها: 'en' (زي الامتحان، الأساسي) أو 'ar'.
   الحزم في فولدر lang/ ومش جوه التطبيق علشان يفضل خفيف: بتتحمّل أول مرة تختار اللغة، وبعدها بتتحفظ
   على الجهاز وتشتغل من غير نت. الترجمة معمولة بالمعنى (مش حرفية) والمصطلحات الطبية فضلت إنجليزي.
   - lang/en.json   : { v, ui:{نص عربي: English}, levels:{مادة:[عناوين]}, e:{مادة:[[شرح]]}, mq:{مادة:[[سؤال توصيل]]} }
   - lang/q-ar.json : { v, q:{مادة:[[ {h, q, o|p} | null ]]} } — h = بصمة نص السؤال الإنجليزي (لو السؤال اتغيّر الترجمة بتتجاهل) */
const PACK_VER = { en: 1, ar: 1 };
const PACK_FILE = { en: 'lang/en.json', ar: 'lang/q-ar.json' };
const PACK = { en: null, ar: null };
function packLoadLocal(k) { try { const j = JSON.parse(localStorage.getItem('nursora_pack_' + k) || 'null'); if (j && j.v >= PACK_VER[k]) PACK[k] = j; } catch (e) {} return PACK[k]; }
async function packFetch(k, force) {
  if (PACK[k] && !force) return PACK[k];
  const r = await fetch(PACK_FILE[k] + '?v=' + PACK_VER[k], { cache: 'no-cache' });
  if (!r.ok) throw new Error('http ' + r.status);
  const j = await r.json(); PACK[k] = j;
  try { localStorage.setItem('nursora_pack_' + k, JSON.stringify(j)); } catch (e) {}
  return j;
}
const isEn = () => st.settings.lang === 'en' && !!PACK.en;
/** ترجمة نص من الواجهة: L('المستوى {n}', {n: 2}) */
function L(ar, vars) {
  let t = (isEn() && PACK.en.ui && PACK.en.ui[ar]) || ar;
  if (vars) for (const k in vars) t = t.split('{' + k + '}').join(vars[k]);
  return t;
}
function qHash(t) { let x = 2166136261; for (const c of t) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); } return (x >>> 0).toString(36); }
const subjTitle = s => isEn() ? (s.en || s.title) : s.title;
const lvTitle = (s, li) => (isEn() && PACK.en.levels[s.id] && PACK.en.levels[s.id][li]) || s.levels[li].title;
const yearTitle = Y => isEn() ? ['', 'First year', 'Second year', 'Third year', 'Fourth year'][Y.id] || Y.title : Y.title;
/** السؤال باللغة المختارة (من غير ما نغيّر البنك الأصلي) */
function locQ(q, ref) {
  const [sid, li, qi] = ref.split('|'), out = Object.assign({}, q);
  if (st.settings.qlang === 'ar' && PACK.ar) {
    const a = ((PACK.ar.q[sid] || [])[li] || [])[qi];
    if (a && a.h === qHash(q.q)) {
      out.q = a.q;
      if (a.o) { out.o = a.o; if (q.t === 'fill') out.a = a.o[q.o.indexOf(q.a)]; }
      if (a.p) out.p = a.p;
    }
  } else if (q.t === 'match' && PACK.en) { const m = ((PACK.en.mq[sid] || [])[li] || [])[qi]; if (m) out.q = m; }
  if (isEn()) { const e = ((PACK.en.e[sid] || [])[li] || [])[qi]; if (e) out.e = e; }
  return out;
}
function applyLang() {
  const en = isEn(); document.documentElement.lang = en ? 'en' : 'ar'; document.documentElement.dir = en ? 'ltr' : 'rtl';
  document.title = en ? 'Nursora — nursing study game' : 'نيرسورا — ذاكر تمريض وانت بتلعب';
  const nav = { home: 'الرئيسية', badges: 'إنجازاتي', settings: 'الإعدادات' };
  $$('.nav [data-go]').forEach(b => { const sp = b.querySelector('span'); if (sp && nav[b.dataset.go]) sp.textContent = L(nav[b.dataset.go]); });
}
/** تغيير اللغة: لو الحزمة مش موجودة نحمّلها الأول */
async function setLang(kind, val) {
  const need = kind === 'lang' ? (val === 'en' ? 'en' : null) : (val === 'ar' ? 'ar' : null);
  if (need && !PACK[need] && !packLoadLocal(need)) {
    toast(L('بيحمّل حزمة اللغة…'));
    try { await packFetch(need); } catch (e) { SND.bad(); toast(L('محتاج نت مرة واحدة علشان تحمّل حزمة اللغة')); return; }
  }
  st.settings[kind] = val; save(); applyLang(); render(); SND.tap();
  toast(kind === 'lang' ? (val === 'en' ? 'English ✓' : 'العربي ✓') : L(val === 'ar' ? 'الأسئلة بقت بالعربي ✓' : 'الأسئلة بقت بالإنجليزي ✓'));
}

function subjRec(id) { return st.subj[id] || (st.subj[id] = { played: false, done: false, lv: {} }); }

/* ---------- ٢-٤ الأصوات (WebAudio، من غير ملفات) ---------- */
const SND = {
  ctx: null,
  tone(f, d, type = 'sine', vol = .14, when = 0) {
    if (!st.settings.sound) return;
    try {
      this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
      const t = this.ctx.currentTime + when, o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .015); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + d + .02);
    } catch (e) {}
  },
  ok() { this.tone(660, .12, 'triangle'); this.tone(990, .2, 'triangle', .14, .09); },
  bad() { this.tone(240, .2, 'square', .05); this.tone(170, .28, 'square', .05, .11); },
  tap() { this.tone(560, .05, 'sine', .06); },
  match() { this.tone(740, .08, 'triangle', .1); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, .24, 'triangle', .13, i * .11)); },
  fail() { [392, 330, 262].forEach((f, i) => this.tone(f, .25, 'sine', .1, i * .16)); },
  badge() { [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, .2, 'sine', .12, i * .09)); }
};

/* ---------- ٢-٥ الرسومات الطبية المتحركة (SVG) ----------
   كل رسمة دالة بترجع SVG فيه حركة CSS (الحركات في styles.css تحت "حركات الرسومات").
   ART.x(attrs) — attrs اختياري يتحط جوه وسم <svg> (زي class أو width). */
let _uid = 0; const uid = () => 'n' + (++_uid);
const ART = {
  /* القلب: بيدق + خط رسم قلب ماشي عليه */
  heart(a = '') {
    const g = uid();
    return `<svg viewBox="0 0 120 120" ${a} aria-hidden="true"><defs><radialGradient id="${g}" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#ffa3b5"/><stop offset=".55" stop-color="#e11d48"/><stop offset="1" stop-color="#881337"/></radialGradient></defs>
<g class="a-beat fb"><path d="M50 30C48 17 54 8 63 8c7 0 12 5 12 12" fill="none" stroke="#be123c" stroke-width="8" stroke-linecap="round"/>
<path d="M40 32c-2-8 1-14 6-16" fill="none" stroke="#3b82f6" stroke-width="6" stroke-linecap="round"/>
<path d="M60 102C22 78 10 54 20 36c9-16 30-16 40 0 10-16 31-16 40 0 10 18-2 42-40 66z" fill="url(#${g})"/>
<path d="M64 42c6 16 2 32-8 46" fill="none" stroke="#881337" stroke-width="2.5" opacity=".55" stroke-linecap="round"/>
<path d="M32 42c-2 8 0 16 4 22" fill="none" stroke="#fff" stroke-width="5" opacity=".35" stroke-linecap="round"/></g>
<path class="a-draw" pathLength="100" d="M6 64h28l5 0 4-12 5 26 5-38 5 30 4-6h52" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  },
  /* الرئتين: بتتنفس + فقاعات أكسجين */
  lungs(a = '') {
    const g = uid();
    return `<svg viewBox="0 0 120 120" ${a} aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fecdd3"/><stop offset="1" stop-color="#fb7185"/></linearGradient></defs>
<g class="a-breathe fb"><path d="M53 36C40 30 22 46 17 72c-4 22 5 35 20 33 12-2 18-12 18-25z" fill="url(#${g})" stroke="#e11d48" stroke-width="2"/>
<path d="M67 36c13-6 31 10 36 36 4 22-5 35-20 33-12-2-18-12-18-25z" fill="url(#${g})" stroke="#e11d48" stroke-width="2"/>
<g fill="none" stroke="#be123c" stroke-width="2.2" stroke-linecap="round" opacity=".75"><path d="M60 44 46 56l-8 14M46 56l-2 22M38 70l-8 10M38 70l2 18"/><path d="m60 44 14 12 8 14M74 56l2 22M82 70l8 10M82 70l-2 18"/></g>
<rect x="55.5" y="8" width="9" height="38" rx="4.5" fill="#f1f5f9" stroke="#94a3b8" stroke-width="2"/><path d="M57 16h6M57 23h6M57 30h6M57 37h6" stroke="#94a3b8" stroke-width="1.6"/></g>
<g fill="#e0f2fe" stroke="#38bdf8" stroke-width="1.5"><circle class="a-bubble fb" cx="28" cy="42" r="4"/><circle class="a-bubble fb" style="animation-delay:1s" cx="93" cy="44" r="3.5"/><circle class="a-bubble fb" style="animation-delay:2s" cx="104" cy="62" r="3"/><circle class="a-bubble fb" style="animation-delay:1.5s" cx="15" cy="60" r="3"/></g></svg>`;
  },
  /* سرنجة: المكبس بيتحرك والسائل بيقل ونقطة بتنزل */
  syringe(a = '') {
    const g = uid();
    return `<svg viewBox="0 0 120 120" ${a} aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7dd3fc"/><stop offset="1" stop-color="#0284c7"/></linearGradient></defs>
<g transform="rotate(-38 60 60)"><g class="a-plunge"><rect x="2" y="50" width="7" height="20" rx="3" fill="#475569"/><rect x="8" y="57" width="30" height="6" fill="#64748b"/><rect x="34" y="52.5" width="6" height="15" rx="1.5" fill="#334155"/></g>
<rect x="30" y="49" width="60" height="22" rx="5" fill="#f0f9ff" fill-opacity=".92" stroke="#0369a1" stroke-width="2.5"/>
<rect class="a-fluid" x="41" y="52.5" width="46" height="15" rx="2" fill="url(#${g})"/>
<path d="M50 49v7M58 49v5M66 49v7M74 49v5M82 49v7" stroke="#0369a1" stroke-width="1.6"/>
<rect x="25" y="45" width="7" height="30" rx="2" fill="#0369a1"/><rect x="90" y="55" width="9" height="10" rx="2" fill="#94a3b8"/>
<path d="M99 60h19" stroke="#e2e8f0" stroke-width="2.5" stroke-linecap="round"/></g>
<circle class="a-drop fb" cx="106" cy="28" r="3.2" fill="#38bdf8"/></svg>`;
  },
  /* سماعة طبيب: قطعة الصدر بتتمرجح وموجات صوت */
  stethoscope(a = '') {
    const g = uid();
    return `<svg viewBox="0 0 120 120" ${a} aria-hidden="true"><defs><radialGradient id="${g}" cx="35%" cy="35%" r="70%"><stop offset="0" stop-color="#f8fafc"/><stop offset=".6" stop-color="#94a3b8"/><stop offset="1" stop-color="#475569"/></radialGradient></defs>
<path d="M34 12c-4 30 6 44 24 46 18-2 28-16 24-46" fill="none" stroke="#334155" stroke-width="5" stroke-linecap="round"/>
<circle cx="34" cy="11" r="5" fill="#0f172a"/><circle cx="82" cy="11" r="5" fill="#0f172a"/>
<g class="a-swing vb" style="transform-origin:58px 58px"><path d="M58 58c0 18-8 28 4 36 8 5 18 2 20-4" fill="none" stroke="#7c3aed" stroke-width="6" stroke-linecap="round"/>
<circle cx="86" cy="96" r="14" fill="url(#${g})" stroke="#334155" stroke-width="2.5"/><circle cx="86" cy="96" r="7" fill="#e2e8f0" stroke="#64748b" stroke-width="2"/></g>
<g fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"><path class="a-wave fb" d="M104 82q9 14 0 28"/><path class="a-wave fb" style="animation-delay:.6s" d="M110 76q12 20 0 40"/></g></svg>`;
  },
  /* مشرط: لمعة على النصل + غُرز جراحية بتترسم */
  scalpel(a = '') {
    const g = uid(), c = uid();
    return `<svg viewBox="0 0 120 120" ${a} aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8fafc"/><stop offset=".5" stop-color="#cbd5e1"/><stop offset="1" stop-color="#64748b"/></linearGradient><clipPath id="${c}"><path d="M68 52h32c12 0 14 8 4 14H68z"/></clipPath></defs>
<g transform="rotate(-32 60 56)"><rect x="6" y="54" width="64" height="10" rx="4" fill="#475569"/><path d="M16 56v6M22 56v6M28 56v6M34 56v6" stroke="#94a3b8" stroke-width="1.6"/>
<path d="M68 52h32c12 0 14 8 4 14H68z" fill="url(#${g})" stroke="#475569" stroke-width="1.5"/>
<g clip-path="url(#${c})"><g class="a-shine"><rect x="72" y="40" width="9" height="40" fill="#fff" opacity=".9" transform="skewX(-20)"/></g></g></g>
<path class="a-draw" pathLength="100" d="m12 104 12-10 12 10 12-10 12 10 12-10 12 10 12-10 12 10" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  },
  /* جهاز مونيتور العناية المركزة: رسم قلب بيجري ونبض */
  heartbeat(a = '') {
    const d = 'M10 56h20l5 0 4-12 5 26 5-40 5 32 4-6h12l4 0 4-12 5 26 5-40 5 32 4-6h13';
    return `<svg viewBox="0 0 120 120" ${a} aria-hidden="true"><rect x="36" y="96" width="48" height="8" rx="3" fill="#334155"/><rect x="54" y="86" width="12" height="12" fill="#475569"/>
<rect x="6" y="14" width="108" height="74" rx="12" fill="#0f172a" stroke="#475569" stroke-width="4"/>
<path d="M10 34h100M10 51h100M10 68h100M30 18v66M54 18v66M78 18v66M102 18v66" stroke="#14532d" stroke-width="1"/>
<path d="${d}" fill="none" stroke="#22c55e" stroke-width="2" opacity=".22"/>
<path class="a-run" pathLength="100" d="${d}" fill="none" stroke="#4ade80" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
<text x="13" y="30" font-size="10.5" font-weight="900" fill="#4ade80" font-family="monospace">HR 78</text><text x="70" y="30" font-size="10" font-weight="900" fill="#38bdf8" font-family="monospace">SpO2 98</text>
<path class="a-blinkdot" d="M100 74c-3-3-8 0-5 4l5 4 5-4c3-4-2-7-5-4z" fill="#ef4444"/></svg>`;
  },
  /* المخ: عائم + خلايا عصبية بتنوّر */
  brain(a = '') {
    const g = uid();
    return `<svg viewBox="0 0 120 120" ${a} aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbcfe8"/><stop offset="1" stop-color="#f472b6"/></linearGradient></defs>
<g class="a-float fb"><path d="M60 22C46 11 25 17 21 34 9 39 8 57 18 65c-4 15 9 28 24 24 6 10 16 10 18 3 2 7 12 7 18-3 15 4 28-9 24-24 10-8 9-26-3-31-4-17-25-23-39-12z" fill="url(#${g})" stroke="#db2777" stroke-width="2.5"/>
<path d="M60 22v70" stroke="#db2777" stroke-width="2.5"/>
<g fill="none" stroke="#be185d" stroke-width="2" stroke-linecap="round" opacity=".7"><path d="M30 40c8-4 14 4 20 0M24 58c8-6 16 4 26-2M30 76c8-6 14 4 22-2M70 40c6 4 12-4 20 0M70 56c10 6 18-4 26 2M68 74c8 6 14-4 22 2"/></g>
<path class="a-draw" pathLength="100" d="M40 48l20 10 20 8M74 34 60 58 44 80" fill="none" stroke="#fde047" stroke-width="1.6"/>
<g fill="#fde047"><circle class="a-twinkle fb" cx="40" cy="48" r="3"/><circle class="a-twinkle fb" style="animation-delay:.6s" cx="80" cy="66" r="3"/><circle class="a-twinkle fb" style="animation-delay:1.2s" cx="74" cy="34" r="2.6"/><circle class="a-twinkle fb" style="animation-delay:.9s" cx="44" cy="80" r="2.6"/><circle class="a-twinkle fb" style="animation-delay:.3s" cx="60" cy="58" r="2.6"/></g></g></svg>`;
  },
  /* لوحة فحص: علامات صح بتترسم والقلم بيكتب */
  clipboard(a = '') {
    return `<svg viewBox="0 0 120 120" ${a} aria-hidden="true"><rect x="20" y="14" width="74" height="96" rx="10" fill="#b45309"/><rect x="27" y="25" width="60" height="78" rx="5" fill="#fffbeb"/>
<rect x="42" y="8" width="30" height="16" rx="5" fill="#64748b"/><circle cx="57" cy="14" r="3" fill="#cbd5e1"/>
<path d="M50 42h28M50 62h28M50 82h22" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/>
<g fill="none" stroke="#94a3b8" stroke-width="2"><rect x="33" y="35" width="12" height="12" rx="3"/><rect x="33" y="55" width="12" height="12" rx="3"/><rect x="33" y="75" width="12" height="12" rx="3"/></g>
<g fill="none" stroke="#16a34a" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path class="a-check" pathLength="100" d="m35 41 4 4 8-10"/><path class="a-check" style="animation-delay:.6s" pathLength="100" d="m35 61 4 4 8-10"/><path class="a-check" style="animation-delay:1.2s" pathLength="100" d="m35 81 4 4 8-10"/></g>
<g class="a-pen"><g transform="rotate(35 98 36)"><rect x="94" y="12" width="8" height="40" rx="2" fill="#2563eb"/><path d="m94 52 4 8 4-8z" fill="#fcd34d"/><rect x="94" y="12" width="8" height="6" fill="#1e3a8a"/></g></g></svg>`;
  },
  /* كتاب: صفحة بتتقلب */
  book(a = '') {
    return `<svg viewBox="0 0 120 120" ${a} aria-hidden="true"><path d="M60 30c-14-8-34-8-48-2v68c14-6 34-6 48 2z" fill="#e0e7ff" stroke="#4338ca" stroke-width="2.5" stroke-linejoin="round"/>
<path d="M60 30c14-8 34-8 48-2v68c-14-6-34-6-48 2z" fill="#eef2ff" stroke="#4338ca" stroke-width="2.5" stroke-linejoin="round"/>
<path d="M22 42c10-3 20-3 28 0M22 54c10-3 20-3 28 0M22 66c10-3 20-3 28 0M22 78c10-3 20-3 28 0M70 42c8-3 18-3 28 0M70 54c8-3 18-3 28 0" stroke="#a5b4fc" stroke-width="2.5" stroke-linecap="round" fill="none"/>
<text x="84" y="80" text-anchor="middle" font-size="15" font-weight="900" fill="#4338ca" font-family="Cairo,sans-serif">ABC</text>
<g class="a-flip vb" style="transform-origin:60px 60px"><path d="M60 30c12-6 28-6 40 0v64c-12-5-28-5-40 4z" fill="#c7d2fe" stroke="#4338ca" stroke-width="2" stroke-linejoin="round"/></g>
<path d="M60 30v68" stroke="#312e81" stroke-width="3"/></svg>`;
  },
  /* خلية: غشاء بيتموّج ونواة وميتوكوندريا بتتحرك */
  cell(a = '') {
    const g = uid();
    return `<svg viewBox="0 0 120 120" ${a} aria-hidden="true"><defs><radialGradient id="${g}" cx="45%" cy="40%" r="65%"><stop offset="0" stop-color="#ecfeff"/><stop offset="1" stop-color="#67e8f9"/></radialGradient></defs>
<g class="a-wobble fb"><ellipse cx="60" cy="60" rx="50" ry="46" fill="url(#${g})" stroke="#0891b2" stroke-width="3"/></g>
<circle cx="58" cy="58" r="17" fill="#a78bfa" stroke="#6d28d9" stroke-width="2.5"/><circle cx="62" cy="54" r="5" fill="#6d28d9"/>
<g class="a-orbit fb"><ellipse cx="88" cy="40" rx="11" ry="6" fill="#fb923c" stroke="#c2410c" stroke-width="2"/><path d="M80 40q4-4 8 0t8 0" fill="none" stroke="#c2410c" stroke-width="1.5"/></g>
<g class="a-orbit fb" style="animation-delay:-3s"><ellipse cx="34" cy="84" rx="10" ry="5.5" fill="#fb923c" stroke="#c2410c" stroke-width="2" transform="rotate(-25 34 84)"/></g>
<path d="M78 66c8 2 14-4 20 0" fill="none" stroke="#16a34a" stroke-width="3" stroke-linecap="round"/>
<g fill="#0e7490"><circle class="a-twinkle fb" cx="30" cy="44" r="2.5"/><circle class="a-twinkle fb" style="animation-delay:.5s" cx="86" cy="80" r="2.5"/><circle class="a-twinkle fb" style="animation-delay:1s" cx="70" cy="92" r="2"/><circle class="a-twinkle fb" style="animation-delay:1.4s" cx="42" cy="24" r="2"/></g></svg>`;
  },
  /* كبسولة دواء */
  pill(a = '') {
    return `<svg viewBox="0 0 120 120" ${a} aria-hidden="true"><g class="a-wiggle fb"><g transform="rotate(-40 60 60)"><rect x="20" y="44" width="80" height="32" rx="16" fill="#fff" stroke="#be123c" stroke-width="2.5"/>
<path d="M60 44H36a16 16 0 0 0 0 32h24z" fill="#f43f5e" stroke="#be123c" stroke-width="2.5"/><path d="M30 52h22" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/></g></g>
<circle class="a-twinkle fb" cx="96" cy="26" r="4" fill="#fde047"/><circle class="a-twinkle fb" style="animation-delay:.8s" cx="22" cy="96" r="3" fill="#fde047"/></svg>`;
  },
  /* الكلى */
  kidney(a = '') {
    const g = uid(), k = 'M44 22c-20 0-30 20-28 40 2 24 16 38 32 36 12-2 12-14 6-22-6-8-4-20 4-24 8-4 8-30-14-30z';
    return `<svg viewBox="0 0 120 120" ${a} aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fda4af"/><stop offset="1" stop-color="#be123c"/></linearGradient></defs>
<g class="a-breathe fb"><path d="${k}" fill="url(#${g})"/><path d="${k}" fill="url(#${g})" transform="matrix(-1 0 0 1 120 0)"/></g>
<path d="M54 64c4 10 2 24 4 36M66 64c-4 10-2 24-4 36" fill="none" stroke="#fbbf24" stroke-width="3" stroke-linecap="round"/><ellipse cx="60" cy="104" rx="10" ry="7" fill="#fcd34d"/></svg>`;
  },
  /* الشخصية "نيرسورا": ممرضة بترمش، ووشها بيتغير حسب الإجابة */
  mascot(mood = 'happy', a = '') {
    const g = uid();
    const mouth = {
      happy: '<path d="M48 79q12 14 24 0z" fill="#be123c" stroke="#7f1d1d" stroke-width="2.5" stroke-linejoin="round"/>',
      sad: '<path d="M49 88q11-10 22 0" fill="none" stroke="#7f1d1d" stroke-width="3" stroke-linecap="round"/><path d="M41 58l10-5M79 58l-10-5" stroke="#5b3a29" stroke-width="2.5" stroke-linecap="round"/><path d="M76 72q3 6 0 9q-3-3 0-9z" fill="#60a5fa"/>',
      wow: '<ellipse cx="60" cy="84" rx="7" ry="8" fill="#7f1d1d"/>'
    }[mood] || '';
    return `<svg viewBox="0 0 120 120" ${a} aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2dd4bf"/><stop offset="1" stop-color="#0f766e"/></linearGradient></defs>
<g class="a-float fb"><path d="M26 60c-2-26 14-38 34-38s36 12 34 38c2 18-4 28-10 32H36c-6-4-12-14-10-32z" fill="#5b3a29"/>
<path d="M22 120c0-20 16-28 38-28s38 8 38 28z" fill="url(#${g})"/><path d="M50 93l10 13 10-13z" fill="#ffe0c2"/>
<path d="M40 96c0 14 12 18 16 12" stroke="#334155" fill="none" stroke-width="2.5"/><circle cx="57" cy="108" r="4" fill="#cbd5e1" stroke="#334155" stroke-width="2"/>
<circle cx="60" cy="64" r="30" fill="#ffe0c2"/>
<path d="M30 58c2-18 16-26 30-26 16 0 28 10 30 26-10-8-20-12-32-12-10 0-20 4-28 12z" fill="#6b4431"/>
<path d="M36 34l4-18c12-6 28-6 40 0l4 18c-14-6-34-6-48 0z" fill="#fff" stroke="#e2e8f0" stroke-width="2"/><path d="M60 29c-4-3-9-6-9-10 0-3 4-5 6-3l3 3 3-3c2-2 6 0 6 3 0 4-5 7-9 10z" fill="#f43f5e"/>
<g class="a-blink fb"><ellipse cx="48" cy="65" rx="4.2" ry="5.2" fill="#1e293b"/><ellipse cx="72" cy="65" rx="4.2" ry="5.2" fill="#1e293b"/><circle cx="49.5" cy="63" r="1.5" fill="#fff"/><circle cx="73.5" cy="63" r="1.5" fill="#fff"/></g>
<circle cx="40" cy="75" r="5" fill="#fda4af" opacity=".7"/><circle cx="80" cy="75" r="5" fill="#fda4af" opacity=".7"/>${mouth}</g></svg>`;
  },
  /* كأس: أشعة بتلف ونجمة ولمعة */
  trophy(a = '') {
    const g = uid(), c = uid();
    let rays = '';
    for (let i = 0; i < 12; i++) rays += `<path d="M60 52 L56 0 L64 0z" transform="rotate(${i * 30} 60 52)"/>`;
    return `<svg viewBox="0 0 120 120" ${a} aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset=".5" stop-color="#f59e0b"/><stop offset="1" stop-color="#b45309"/></linearGradient>
<clipPath id="${c}"><path d="M36 20h48v24c0 16-10 26-24 26S36 60 36 44z"/></clipPath></defs>
<g class="a-spin fb" fill="#fde68a" opacity=".45">${rays}</g>
<path d="M38 26H26c-2 18 6 26 16 28M82 26h12c2 18-6 26-16 28" fill="none" stroke="#f59e0b" stroke-width="5" stroke-linecap="round"/>
<path d="M36 20h48v24c0 16-10 26-24 26S36 60 36 44z" fill="url(#${g})" stroke="#92400e" stroke-width="2"/>
<g clip-path="url(#${c})"><g class="a-shine"><rect x="40" y="10" width="10" height="70" fill="#fff" opacity=".6" transform="skewX(-20)"/></g></g>
<path d="m60 30 4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="#fff8e1"/>
<rect x="54" y="70" width="12" height="14" fill="#d97706"/><rect x="40" y="84" width="40" height="10" rx="3" fill="#92400e"/><rect x="34" y="94" width="52" height="11" rx="3" fill="#78350f"/></svg>`;
  }
};
/* لوجو نيرسورا: حرف n أبيض (قوس/جسر) + نقطة دهبي منوّرة (نور المصباح) — نفس brand/logo.svg */
ART.logo = (a = '') => { const g = uid(), l = uid();
  return `<svg viewBox="0 0 512 512" ${a} aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#12B39C"/><stop offset=".55" stop-color="#0E7C8C"/><stop offset="1" stop-color="#3B3FB8"/></linearGradient>
<radialGradient id="${l}"><stop offset="0" stop-color="#FFD36B"/><stop offset=".45" stop-color="#FFB020" stop-opacity=".55"/><stop offset="1" stop-color="#FFB020" stop-opacity="0"/></radialGradient></defs>
<rect width="512" height="512" rx="116" fill="url(#${g})"/><circle class="a-glow" cx="372" cy="138" r="92" fill="url(#${l})"/>
<path d="M156 388V250a100 100 0 0 1 200 0v138" fill="none" stroke="#fff" stroke-width="64" stroke-linecap="round"/><circle cx="372" cy="138" r="38" fill="#FFB020"/><circle cx="360" cy="126" r="12" fill="#FFF3D1"/></svg>`; };
const ARTKEYS = ['heart', 'lungs', 'syringe', 'stethoscope', 'scalpel', 'heartbeat', 'brain', 'clipboard', 'book', 'cell', 'pill', 'kidney'];
const art = (key, a = '') => (ART[key] || ART.cell)(a);

/* نجمة التقييم */
function star(on, a = '') {
  return `<svg viewBox="0 0 24 24" ${a}><path d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21l1.4-7L2 9.3l7-.8z" fill="${on ? '#f59e0b' : 'var(--line)'}" stroke="${on ? '#d97706' : 'none'}" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
}

/* ميدالية الشارات (glyph = رمز صغير جوه الميدالية) */
const GLYPH = {
  check: '<path d="M5 12l5 5 9-10" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  play: '<path d="M8 5v14l11-7z" fill="#fff"/>',
  star: '<path d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21l1.4-7L2 9.3l7-.8z" fill="#fff"/>',
  flame: '<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-9z" fill="#fff"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z" fill="#fff"/>',
  book: '<path d="M12 6c-3-2-6-2-9-1v13c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v13" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/>',
  crown: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z" fill="#fff"/>',
  compass: '<circle cx="12" cy="12" r="9" fill="none" stroke="#fff" stroke-width="2.2"/><path d="m15.5 8.5-2 5-5 2 2-5z" fill="#fff"/>',
  repeat: '<path d="M17 2l4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  gem: '<path d="M6 3h12l4 6-10 12L2 9z M2 9h20M12 21 8 9l4-6 4 6z" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>',
  cross: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" fill="#fff"/>',
  cap: '<path d="M12 4 1 9l11 5 11-5zM5 11v5c3 3 11 3 14 0v-5" fill="#fff" stroke="#fff" stroke-width="1" stroke-linejoin="round"/>',
  '100': '<text x="12" y="17" text-anchor="middle" font-size="12" font-weight="900" fill="#fff" font-family="Cairo,sans-serif">100</text>'
};
function medal(color, glyph, artKey, a = '') {
  const g = uid();
  const inner = artKey ? art(artKey, 'x="25" y="37" width="50" height="50"') : `<g transform="translate(36 48) scale(1.17)">${GLYPH[glyph] || GLYPH.star}</g>`;
  return `<svg viewBox="0 0 100 100" ${a} aria-hidden="true"><defs><radialGradient id="${g}" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="${shade(color, .55)}"/><stop offset=".45" stop-color="${color}"/><stop offset="1" stop-color="${shade(color, -.45)}"/></radialGradient></defs>
<path d="M28 2l15 36-9 4L18 8z" fill="#3b82f6"/><path d="M72 2 57 38l9 4L82 8z" fill="#ef4444"/>
<circle cx="50" cy="62" r="33" fill="url(#${g})" stroke="#fff" stroke-width="3"/><circle cx="50" cy="62" r="26" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2" stroke-dasharray="3 3"/>${inner}</svg>`;
}

/* ---------- ٢-٦ أيقونات الواجهة الصغيرة ---------- */
const IC = (() => {
  const S = (p, fill) => `<svg class="ico" viewBox="0 0 24 24" fill="${fill ? 'currentColor' : 'none'}" stroke="${fill ? 'none' : 'currentColor'}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  return {
    home: S('<path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"/>'),
    medal: S('<circle cx="12" cy="15" r="6"/><path d="M8.5 10.5 5 3h4l3 6 3-6h4l-3.5 7.5"/>'),
    gear: S('<path d="M4 6h10M18 6h2M4 12h3M11 12h9M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
    back: S('<path d="M5 12h14M13 6l6 6-6 6"/>'),
    close: S('<path d="M6 6l12 12M18 6 6 18"/>'),
    globe: S('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'),
    flame: S('<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-9z"/>', 1),
    bolt: S('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>', 1),
    star: S('<path d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21l1.4-7L2 9.3l7-.8z"/>', 1),
    lock: S('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
    check: S('<path d="M5 12l5 5 9-10"/>'),
    play: S('<path d="M8 5v14l11-7z"/>', 1),
    repeat: S('<path d="M17 2l4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3"/>'),
    sound: S('<path d="M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'),
    moon: S('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
    calm: S('<path d="M3 12c3-4 6-4 9 0s6 4 9 0"/>'),
    download: S('<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>'),
    trash: S('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    target: S('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'),
    book: S('<path d="M12 6c-3-2-6-2-9-1v13c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v13"/>'),
    chart: S('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
    info: S('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
    true: S('<circle cx="12" cy="12" r="10" fill="#dcfce7" stroke="#16a34a"/><path d="M7 12.5l3.5 3.5L17 9" stroke="#16a34a"/>'),
    false: S('<circle cx="12" cy="12" r="10" fill="#ffe4e9" stroke="#e11d48"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7" stroke="#e11d48"/>')
  };
})();

/* ---------- ٢-٧ المؤثرات الاحتفالية (قصاصات ورق ملونة / ألعاب نارية / نقاط طايرة) ---------- */
const FX = {
  cv: null, cx: null, parts: [], running: false,
  colors: ['#f43f5e', '#f59e0b', '#22c55e', '#0ea5e9', '#8b5cf6', '#14b8a6', '#fde047', '#fb7185'],
  init() {
    this.cv = $('#fx'); this.cx = this.cv.getContext('2d');
    const r = () => { const d = Math.min(devicePixelRatio || 1, 2); this.cv.width = innerWidth * d; this.cv.height = innerHeight * d; this.cx.setTransform(d, 0, 0, d, 0, 0); };
    r(); addEventListener('resize', r);
  },
  calm() { return st.settings.calm || matchMedia('(prefers-reduced-motion: reduce)').matches; },
  burst(x, y, n = 36, power = 8, colors = this.colors) {
    if (this.calm()) n = Math.min(n, 10);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = power * (.35 + Math.random());
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * .35, s: 4 + Math.random() * 5, c: rand(colors), r: Math.random() * 6, vr: (Math.random() - .5) * .4, life: 1, decay: .012 + Math.random() * .01, shape: Math.random() < .5 });
    }
    this.start();
  },
  rain(n = 140) {
    if (this.calm()) n = 30;
    for (let i = 0; i < n; i++) this.parts.push({ x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * .7, vx: (Math.random() - .5) * 2, vy: 2 + Math.random() * 3, s: 5 + Math.random() * 5, c: rand(this.colors), r: Math.random() * 6, vr: (Math.random() - .5) * .3, life: 1, decay: .0035, shape: Math.random() < .6, slow: 1 });
    this.start();
  },
  fireworks(k = 6) {
    for (let i = 0; i < k; i++) setTimeout(() => this.burst(innerWidth * (.15 + Math.random() * .7), innerHeight * (.12 + Math.random() * .35), 55, 7, [rand(this.colors), rand(this.colors), '#fff']), i * 380);
  },
  start() { if (!this.running) { this.running = true; requestAnimationFrame(() => this.loop()); } },
  loop() {
    const c = this.cx; c.clearRect(0, 0, innerWidth, innerHeight);
    this.parts = this.parts.filter(p => p.life > 0 && p.y < innerHeight + 40);
    for (const p of this.parts) {
      p.vx *= .99; p.vy += p.slow ? .04 : .22; if (p.slow) p.vy = Math.min(p.vy, 3.5);
      p.x += p.vx + (p.slow ? Math.sin(p.y / 30) * .6 : 0); p.y += p.vy; p.r += p.vr; p.life -= p.decay;
      c.save(); c.globalAlpha = Math.max(0, Math.min(1, p.life * 2)); c.translate(p.x, p.y); c.rotate(p.r); c.fillStyle = p.c;
      if (p.shape) c.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); else { c.beginPath(); c.arc(0, 0, p.s / 2.4, 0, 7); c.fill(); }
      c.restore();
    }
    if (this.parts.length) requestAnimationFrame(() => this.loop()); else { this.running = false; c.clearRect(0, 0, innerWidth, innerHeight); }
  },
  floatText(txt, x, y) {
    const d = document.createElement('div'); d.className = 'floatxp'; d.textContent = txt;
    d.style.left = (x - 30) + 'px'; d.style.top = (y - 20) + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 1200);
  }
};
function toast(msg) { $$('.toast').forEach(t => t.remove()); const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }

/* نوافذ منبثقة بالدور (شارة جديدة، ترقية، تأكيد) */
const MODALS = []; let modalOpen = false;
function modal(html, opts = {}) { MODALS.push({ html, opts }); if (!modalOpen) nextModal(); }
function nextModal() {
  const m = MODALS.shift(); if (!m) { modalOpen = false; return; }
  modalOpen = true;
  const w = document.createElement('div'); w.className = 'modal';
  w.innerHTML = `<div class="box">${m.html}<div class="btns">${m.opts.yes ? `<button class="btn ${m.opts.danger ? 'bad' : ''}" data-m="yes">${m.opts.yes}</button>` : ''}<button class="btn ${m.opts.yes ? 'ghost' : ''}" data-m="no">${m.opts.no || L('تمام')}</button></div></div>`;
  w.addEventListener('click', e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    w.remove(); if (b.dataset.m === 'yes' && m.opts.onYes) m.opts.onYes(); if (m.opts.onClose) m.opts.onClose();
    nextModal();
  });
  document.body.appendChild(w);
  if (m.opts.onShow) m.opts.onShow(w);
}
function confirmBox(title, msg, yes, onYes, danger) { modal(`${ART.mascot('wow', 'class="big"')}<h2>${title}</h2><p>${msg}</p>`, { yes, no: L('لا، رجوع'), onYes, danger }); }

/* ---------- ٢-٨ التقدّم والرتب ---------- */
function rankOf(xp) {
  let i = 0; while (i + 1 < RANKS.length && xp >= RANKS[i + 1][0]) i++;
  const cur = RANKS[i][0], nxt = RANKS[i + 1] ? RANKS[i + 1][0] : null;
  return { lvl: i + 1, title: L(RANKS[i][1]), cur, nxt, pct: nxt ? (xp - cur) / (nxt - cur) : 1 };
}
function lvRec(sid, li) { return (subjRec(sid).lv[li]) || {}; }
function isUnlocked(sid, li) { return li === 0 || !!lvRec(sid, li - 1).passed; }
function subjProgress(s) {
  const passed = s.levels.filter((_, i) => lvRec(s.id, i).passed).length;
  const stars = s.levels.reduce((n, _, i) => n + (lvRec(s.id, i).stars || 0), 0);
  return { passed, total: s.levels.length, pct: Math.round(passed / s.levels.length * 100), stars, qs: s.levels.reduce((n, l) => n + l.questions.length, 0) };
}
function streakNow() { const y = dayStr(Date.now() - DAY); return (st.lastDay === today() || st.lastDay === y) ? st.streak : 0; }
function touchDay() { // سلسلة الأيام المتتالية
  const t = today(); if (st.lastDay === t) return;
  st.streak = st.lastDay === dayStr(Date.now() - DAY) ? st.streak + 1 : 1; st.lastDay = t; st.days++;
}
function dueReviews() { const now = Date.now(); return Object.keys(st.review).filter(r => st.review[r].due <= now && qByRef(r)); }
function addReview(ref) { st.review[ref] = { box: 1, due: Date.now() }; }

/* ---------- ٢-٩ الشارات ---------- */
const anyPassed = s => Object.values(s.subj).some(x => Object.values(x.lv || {}).some(l => l.passed));
const anyStars3 = s => Object.values(s.subj).some(x => Object.values(x.lv || {}).some(l => l.stars >= 3));
const doneCount = s => QUESTION_BANK.filter(b => s.subj[b.id] && s.subj[b.id].done).length;
const perfectSubj = s => QUESTION_BANK.some(b => b.levels.every((_, i) => ((s.subj[b.id] || { lv: {} }).lv[i] || {}).stars >= 3));
const yearDone = (s, y) => { const l = QUESTION_BANK.filter(b => b.year === y); return l.length > 0 && l.every(b => s.subj[b.id] && s.subj[b.id].done); };
const BADGES = [
  { id: 'first', t: 'أول خطوة', d: 'أول إجابة صحيحة', c: '#22c55e', g: 'check', ok: s => s.correct >= 1 },
  { id: 'lvl1', t: 'بداية قوية', d: 'اجتاز أول مستوى', c: '#0ea5e9', g: 'play', ok: anyPassed },
  { id: 'stars3', t: 'ثلاث نجوم', d: '٣ نجوم في مستوى', c: '#f59e0b', g: 'star', ok: anyStars3 },
  { id: 'combo5', t: 'سلسلة نار', d: '٥ إجابات صح ورا بعض', c: '#f97316', g: 'flame', ok: s => s.bestCombo >= 5 },
  { id: 'combo10', t: 'ما بيغلطش', d: '١٠ إجابات صح ورا بعض', c: '#ef4444', g: 'bolt', ok: s => s.bestCombo >= 10 },
  { id: 'c100', t: '١٠٠ إجابة', d: '١٠٠ إجابة صحيحة', c: '#8b5cf6', g: '100', ok: s => s.correct >= 100 },
  { id: 'c500', t: 'موسوعة', d: '٥٠٠ إجابة صحيحة', c: '#6d28d9', g: 'book', ok: s => s.correct >= 500 },
  { id: 'streak3', t: 'مواظب', d: '٣ أيام مذاكرة ورا بعض', c: '#fb923c', g: 'flame', ok: s => s.streak >= 3 },
  { id: 'streak7', t: 'أسبوع كامل', d: '٧ أيام ورا بعض', c: '#dc2626', g: 'crown', ok: s => s.streak >= 7 },
  { id: 'explorer', t: 'مستكشف', d: 'ذاكر ٤ مواد مختلفة', c: '#14b8a6', g: 'compass', ok: s => Object.values(s.subj).filter(x => x.played).length >= 4 },
  { id: 'review', t: 'ذاكرة حديد', d: '٢٠ إجابة صح في المراجعة', c: '#0891b2', g: 'repeat', ok: s => s.reviewOk >= 20 },
  { id: 'quick', t: 'سريع البديهة', d: '١٠ من ١٠ في التحدي السريع', c: '#eab308', g: 'bolt', ok: s => s.quickPerfect >= 1 },
  { id: 'xp1000', t: 'ألف نقطة', d: 'اجمع ١٠٠٠ نقطة', c: '#7c3aed', g: 'gem', ok: s => s.xp >= 1000 },
  { id: 'subject', t: 'خبير مادة', d: 'خلّص كل مستويات مادة', c: '#e11d48', g: 'cross', ok: s => doneCount(s) >= 1 },
  { id: 'perfect', t: 'الكمال', d: 'كل مستويات مادة بـ ٣ نجوم', c: '#f59e0b', g: 'crown', ok: perfectSubj },
  { id: 'grad1', t: 'خريج الفرقة الأولى', d: 'خلّص كل مواد الفرقة الأولى', c: '#0f766e', g: 'cap', ok: s => yearDone(s, 1) }
];
/* + شارة لكل مادة لما تخلّصها (بتتعمل لوحدها من بنك الأسئلة) */
QUESTION_BANK.forEach(b => BADGES.push({ id: 'done-' + b.id, sid: b.id, t: b.title, d: 'خلّصت المادة كلها', c: b.color, art: b.icon, ok: s => !!(s.subj[b.id] && s.subj[b.id].done) }));
const bT = b => b.sid ? subjTitle(subjById(b.sid)) : L(b.t);
function checkBadges() {
  const fresh = [];
  for (const b of BADGES) if (!st.badges[b.id] && b.ok(st)) { st.badges[b.id] = Date.now(); fresh.push(b); }
  return fresh;
}
function showBadge(b) {
  modal(`${medal(b.c, b.g, b.art, 'class="big a-bounce"')}<h2>${L('شارة جديدة!')}</h2><p><b>${esc(bT(b))}</b><br>${esc(L(b.d))}</p>`,
    { no: L('الله! تمام'), onShow: () => { SND.badge(); FX.burst(innerWidth / 2, innerHeight / 2.6, 50, 9); } });
}

/* ---------- ٢-١٠ التنقل بين الشاشات (زر الرجوع في الموبايل بيشتغل) ---------- */
let VIEW = { name: 'home', p: {} };
function go(name, p = {}, replace = false) {
  VIEW = { name, p };
  try { history[replace ? 'replaceState' : 'pushState']({ name, p }, ''); } catch (e) {}
  render();
}
addEventListener('popstate', e => {
  if (VIEW.name === 'quiz' && S && !S.over) { // في نص الجولة: نسأل الأول
    history.pushState(VIEW, '');
    askQuit();
    return;
  }
  VIEW = (e.state && e.state.name) ? e.state : { name: 'home', p: {} };
  if (VIEW.name === 'quiz' || VIEW.name === 'result') VIEW = { name: 'home', p: {} };
  render();
});
function askQuit() { confirmBox(L('تخرج من الجولة؟'), L('لو خرجت دلوقتي النتيجة مش هتتحسب، بس النقاط اللي جمعتها محفوظة.'), L('أيوه، اخرج'), quitQuiz, true); }
function quitQuiz() { closeSheet(); S.over = true; const back = S.mode === 'level' ? { name: 'subject', p: { id: S.sid } } : { name: 'home', p: {} }; go(back.name, back.p, true); }

function render() {
  closeSheet();
  const app = $('#app');
  const v = VIEW.name;
  document.body.classList.toggle('in-quiz', v === 'quiz' || v === 'result');
  app.innerHTML = `<div class="screen">${(VIEWS[v] || VIEWS.home)()}</div>`;
  $$('.nav button').forEach(b => b.classList.toggle('on', b.dataset.go === v || ((v === 'subject' || v === 'lesson') && b.dataset.go === 'home')));
  window.scrollTo(0, 0);
  if (AFTER[v]) AFTER[v]();
}

/* ---------- ٢-١١ الشاشات ---------- */
const VIEWS = {};
const AFTER = {};

/* الرئيسية */
VIEWS.home = () => {
  const r = rankOf(st.xp), due = dueReviews().length, sk = streakNow();
  const y = st.year || 1, subs = QUESTION_BANK.filter(s => s.year === y);
  const hr = new Date().getHours(), hi = L(hr < 12 ? 'صباح الفل' : hr < 18 ? 'نهارك سعيد' : 'مساء الخير');
  return `
  <div class="topbar"><div class="brand">${ART.logo()}<span>${L('نيرسورا')}</span></div><div class="spacer"></div>
    <span class="pill flame" title="${L('أيام متتالية')}">${IC.flame}${sk}</span><span class="pill xp" title="${L('نقاط')}">${IC.bolt}${st.xp}</span></div>
  <section class="hero">
    ${ART.cell('class="bg-art a-drift" style="width:180px;height:180px;left:-40px;bottom:-60px"')}
    ${ART.mascot('happy', 'class="mascot"')}
    <div style="flex:1;position:relative">
      <h1>${L('{hi}! جاهز تذاكر وتلعب؟', { hi })}</h1>
      <span class="rank">${L('المستوى {n}', { n: r.lvl })} · ${r.title}</span>
      <div class="xpbar"><i style="width:${Math.round(r.pct * 100)}%"></i></div>
      <small>${r.nxt ? L('{a} / {b} نقطة للرتبة الجاية', { a: st.xp, b: r.nxt }) : L('وصلت لأعلى رتبة!')}</small>
    </div>
  </section>
  <div class="quick">
    <button class="qbtn" data-act="quick"><span class="qi" style="background:#fff3d6;color:#d97706">${IC.target}</span><span><b>${L('تحدي سريع')}</b><small>${L('{n} أسئلة عشوائية من كل المواد', { n: APP.quickCount })}</small></span></button>
    <button class="qbtn" data-act="review"><span class="qi" style="background:#e0f2fe;color:#0284c7">${IC.repeat}</span><span><b>${L('مراجعة الأخطاء')}</b><small>${L(due ? 'أسئلة مستنياك' : (Object.keys(st.review).length ? 'مفيش حاجة مستحقة النهارده' : 'لسه مفيش أخطاء'))}</small></span>${due ? `<span class="badge-n">${due}</span>` : ''}</button>
  </div>
  <div class="years">${YEARS.map(Y => { const has = QUESTION_BANK.some(s => s.year === Y.id); return `<button class="ytab ${Y.id === y ? 'on' : ''}" data-act="year" data-y="${Y.id}">${yearTitle(Y)}${has ? '' : `<span class="soon">${L('قريبًا')}</span>`}</button>`; }).join('')}</div>
  <h2 class="sec">${IC.book} ${L('المواد')}</h2>
  ${subs.length ? `<div class="grid">${subs.map((s, i) => subjCard(s, i)).join('')}</div>`
    : `<div class="empty-year">${ART.book()}<h3>${L('مواد {y} جاية قريب', { y: esc(yearTitle(YEARS.find(Y => Y.id === y) || { id: 0, title: '' })) })}</h3><p>${L('أول ما تتضاف هتلاقيها هنا بنفس الشكل.')}</p></div>`}
  `;
};
function subjCard(s, i) {
  const p = subjProgress(s), done = subjRec(s.id).done;
  return `<button class="scard" data-act="subject" data-id="${s.id}" style="--c1:${shade(s.color, .15)};--c2:${shade(s.color, -.3)};--cc:${s.color};animation-delay:${i * 70}ms">
    <div class="art-wrap">${done ? `<span class="done-flag">${IC.star} ${L('خلصت')}</span>` : ''}${art(s.icon)}</div>
    <div class="body"><b>${esc(subjTitle(s))}</b><span class="en">${isEn() ? '' : esc(s.en || '')}</span>
    <div class="pbar"><i style="width:${p.pct}%"></i></div><div class="pinfo"><span>${L('{a}/{b} مستوى', { a: p.passed, b: p.total })}</span><span>${p.pct}%</span></div></div></button>`;
}

/* شاشة المادة: خريطة المستويات */
VIEWS.subject = () => {
  const s = subjById(VIEW.p.id); if (!s) return VIEWS.home();
  const p = subjProgress(s), C = 2 * Math.PI * 22;
  let firstOpen = s.levels.findIndex((_, i) => isUnlocked(s.id, i) && !lvRec(s.id, i).passed);
  return `
  <div class="topbar"><button class="iconbtn" data-act="home" aria-label="${L('رجوع')}">${IC.back}</button><div class="spacer"></div>
    <span class="pill" style="color:var(--gold)">${IC.star}${p.stars}/${p.total * 3}</span></div>
  <section class="shead" style="--c1:${shade(s.color, .1)};--c2:${shade(s.color, -.35)}">
    ${art(s.icon, 'class="big"')}
    <div style="flex:1"><h1>${esc(subjTitle(s))}</h1><div class="en">${isEn() ? esc(s.title) : esc(s.en || '')}</div>
      <small>${L('{a} مستويات · {b} سؤال', { a: p.total, b: p.qs })}</small></div>
    <svg class="ring" viewBox="0 0 56 56"><circle cx="28" cy="28" r="22" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="6"/>
      <circle cx="28" cy="28" r="22" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - p.pct / 100)}" transform="rotate(-90 28 28)" style="transition:stroke-dashoffset 1s"/>
      <text x="28" y="33" text-anchor="middle" font-size="13" font-weight="900" fill="#fff" font-family="Cairo">${p.pct}%</text></svg>
  </section>
  <div class="path" style="--c1:${shade(s.color, .1)};--c2:${shade(s.color, -.3)}">
  ${s.levels.map((l, i) => {
    const rec = lvRec(s.id, i), open = isUnlocked(s.id, i), cls = !open ? 'locked' : (i === firstOpen ? 'current' : '');
    const node = !open ? IC.lock : rec.passed ? IC.check : (i + 1);
    return `<div class="lvl ${cls}" style="animation-delay:${i * 60}ms">
      <button class="node" data-act="level" data-id="${s.id}" data-i="${i}" aria-label="${L('المستوى {n}', { n: i + 1 })}">${node}</button>
      <button class="info" data-act="level" data-id="${s.id}" data-i="${i}"><b>${i + 1}. ${esc(lvTitle(s, i))}</b>
        <small>${L('{n} سؤال', { n: l.questions.length })}${rec.best != null ? ' · ' + L('أفضل نتيجة {n}%', { n: rec.best }) : ''}${lessonVideo(s.id, i) ? ` · <span style="color:var(--pri2);font-weight:800">${L('فيه فيديو شرح')}</span>` : ''}</small>
        ${rec.passed ? `<div class="stars">${[1, 2, 3].map(k => star(k <= rec.stars)).join('')}</div>` : (open ? `<div><small style="color:var(--pri2);font-weight:800">${L('الشرح والأسئلة ←')}</small></div>` : '')}</button></div>`;
  }).join('')}
  </div>`;
};

/* ---------- شاشة الشرح (قبل الأسئلة): فيديو الدرس + أهم المعلومات ----------
   الفيديوهات في videos.json جنب التطبيق: { "مادة-رقم المستوى": { url, title, date } }
   (مثال: "ms-theory-1" = أول مستوى في الباطني النظري). تطبيق «فهّمني» بيضيفها لوحده لما تبعت الفيديو للدرس. */
let VIDEOS = {};
try { VIDEOS = JSON.parse(localStorage.getItem('nursora_videos') || '{}') || {}; } catch (e) {}
const lessonKey = (sid, li) => sid + '-' + (li + 1);
/** فيديو الدرس بلغة التطبيق ('…-1' عربي، '…-1.en' إنجليزي)، ولو مش موجود ناخد اللغة التانية */
function lessonVideo(sid, li) {
  const k = lessonKey(sid, li), want = isEn() ? k + '.en' : k, other = isEn() ? k : k + '.en';
  if (VIDEOS[want] && VIDEOS[want].url) return { v: VIDEOS[want], key: want, other: false };
  if (VIDEOS[other] && VIDEOS[other].url) return { v: VIDEOS[other], key: other, other: true };
  return null;
}
async function loadVideos() {
  try {
    const r = await fetch('videos.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return;
    const v = await r.json(); if (!v || typeof v !== 'object') return;
    const changed = JSON.stringify(v) !== JSON.stringify(VIDEOS); VIDEOS = v;
    try { localStorage.setItem('nursora_videos', JSON.stringify(v)); } catch (e) {}
    if (changed && (VIEW.name === 'subject' || VIEW.name === 'lesson')) render();
  } catch (e) { /* مفيش نت: نكمّل باللي متخزّن */ }
}
function openLesson(sid, li) {
  const s = subjById(sid); if (!s || !s.levels[li]) return;
  if (!isUnlocked(sid, li)) { SND.bad(); toast(L('المستوى ده مقفول — عدّي المستوى اللي قبله بـ {n}% الأول', { n: APP.passPercent })); return; }
  go('lesson', { id: sid, i: li });
}
/** سؤال مترجم عربي؟ ناخد اتجاهه يمين لشمال حتى لو التطبيق إنجليزي */
const qDirAttr = q => /[\u0600-\u06FF]{3}/.test(String(q.q).replace(/\([^)]*\)/g, '')) ? ' dir="rtl"' : '';
function factHtml(q) { // كل سؤال بيتحوّل لمعلومة: الإجابة الصح + الشرح
  let top;
  if (q.t === 'mcq') top = `<span class="fq" dir="auto">${esc(q.q)}</span><b class="fa">${esc(q.o[q.a])}</b>`;
  else if (q.t === 'tf') top = `<span class="fq" dir="auto">${esc(q.q)}</span><b class="fa ${q.a ? '' : 'no'}">${q.a ? (isEn() ? 'True' : 'True — صح') : (isEn() ? 'False' : 'False — غلط')}</b>`;
  else if (q.t === 'fill') top = `<span class="fq" dir="auto">${esc(q.q).replace('____', '<b class="fa">' + esc(q.a) + '</b>')}</span>`;
  else top = `<span class="fq" dir="auto">${esc(q.q)}</span><span class="fpairs">${q.p.map(x => `<span><b>${esc(x[0])}</b> → ${esc(x[1])}</span>`).join('')}</span>`;
  return `<details class="fact"><summary${qDirAttr(q)}>${top}</summary><p dir="auto">${esc(q.e)}</p></details>`;
}
VIEWS.lesson = () => {
  const s = subjById(VIEW.p.id), li = +VIEW.p.i, l = s && s.levels[li]; if (!l) return VIEWS.home();
  const LV = lessonVideo(s.id, li), v = LV && LV.v, key = lessonKey(s.id, li);
  const video = v
    ? `<div class="vbox"><video id="lvid" controls playsinline preload="metadata" src="${esc(v.url)}"></video></div>
       <p class="vnote">${esc(v.title || '')}${LV.other ? ' · ' + L(isEn() ? 'الفيديو ده بالعربي (الإنجليزي جاي قريب)' : 'الفيديو ده بالإنجليزي') : ''}${st.watched[key] ? ' · <b>' + L('اتفرجت عليه') + '</b>' : ' · ' + L('اتفرج للآخر وخد +15 نقطة')}</p>`
    : `<div class="vbox empty">${ART.mascot('happy', 'class="vm"')}<div><b>${L('فيديو شرح الدرس ده جاي قريب')}</b><small>${L('لحد ما ينزل، اقرا أهم المعلومات تحت وبعدين ادخل على الأسئلة.')}</small></div></div>`;
  return `
  <div class="topbar"><button class="iconbtn" data-act="subject" data-id="${s.id}" aria-label="${L('رجوع')}">${IC.back}</button>
    <div style="flex:1;min-width:0"><small style="color:var(--mut);font-weight:700">${esc(subjTitle(s))} · ${L('المستوى {n}', { n: li + 1 })}</small><div style="font-weight:900;font-size:17px;line-height:1.3">${esc(lvTitle(s, li))}</div></div></div>
  <h2 class="sec">${IC.play} ${L('فيديو الشرح')}</h2>
  ${video}
  <h2 class="sec">${IC.book} ${L('أهم المعلومات')} (${l.questions.length})</h2>
  <p class="mhint" style="margin:-4px 2px 10px">${L('دي الإجابات الصح للأسئلة اللي جاية. دوس على أي معلومة تشوف شرحها.')}</p>
  <div class="facts">${l.questions.map((q, qi) => factHtml(locQ(q, `${s.id}|${li}|${qi}`))).join('')}</div>
  <div class="startbar"><button class="btn" data-act="play" data-id="${s.id}" data-i="${li}">${IC.play} ${L('ابدأ الأسئلة ({n})', { n: l.questions.length })}</button></div>`;
};
AFTER.lesson = () => {
  const vid = $('#lvid'); if (!vid) return;
  const key = lessonKey(VIEW.p.id, +VIEW.p.i);
  vid.addEventListener('ended', () => {
    if (st.watched[key]) return;
    st.watched[key] = Date.now(); st.xp += 15; save(); SND.win(); FX.rain(60); toast(L('برافو! خلّصت فيديو الشرح: +15 نقطة'));
  });
  vid.addEventListener('error', () => { const n = $('.vnote'); if (n) n.textContent = L('الفيديو محتاج نت علشان يشتغل'); });
};

/* شاشة السؤال */
VIEWS.quiz = () => {
  if (!S || !S.queue.length) return VIEWS.home();
  const it = S.queue[0], q = it.q, s = subjById(it.sid);
  const pct = Math.round(S.done / (S.done + S.queue.length) * 100);
  let body = '';
  S.cur = { answered: false };
  if (q.t === 'mcq') {
    S.cur.order = shuffle(q.o.map((_, i) => i));
    body = `<div class="opts" id="opts">${S.cur.order.map((oi, k) => `<button class="opt" data-act="opt" data-i="${oi}"><span class="k">${'ABCDEF'[k]}</span><span>${esc(q.o[oi])}</span></button>`).join('')}</div>`;
  } else if (q.t === 'tf') {
    body = `<div class="opts tf" id="opts"><button class="opt" data-act="tf" data-v="1">${IC.true}<span>${isEn() ? 'True' : 'صح<br><small class="ltr">True</small>'}</span></button><button class="opt" data-act="tf" data-v="0">${IC.false}<span>${isEn() ? 'False' : 'خطأ<br><small class="ltr">False</small>'}</span></button></div>`;
  } else if (q.t === 'match') {
    S.cur.sel = null; S.cur.mistakes = 0; S.cur.left = 0;
    const L = shuffle(q.p.map((_, i) => i)), R = shuffle(q.p.map((_, i) => i));
    body = `<p class="mhint">${L('اختار كلمة من العمود الأول وبعدين معناها من التاني')}</p><div class="match">
      <div class="col left">${L.map(i => `<button class="mitem" data-act="m" data-side="L" data-i="${i}">${esc(q.p[i][0])}</button>`).join('')}</div>
      <div class="col right">${R.map(i => `<button class="mitem" data-act="m" data-side="R" data-i="${i}">${esc(q.p[i][1])}</button>`).join('')}</div></div>`;
  } else if (q.t === 'fill') {
    body = `<div class="chips" id="chips">${shuffle(q.o.map((_, i) => i)).map(i => `<button class="chip" data-act="chip" data-i="${i}">${esc(q.o[i])}</button>`).join('')}</div>`;
  }
  const qtxt = q.t === 'fill' ? esc(q.q).replace('____', '<span class="blank" id="blank">&nbsp;</span>') : esc(q.q);
  const sub = S.mode !== 'level' && s ? `<span class="tag" style="background:${shade(s.color, .8)};color:${shade(s.color, -.35)}">${esc(subjTitle(s))}</span>` : '';
  return `
  <div class="qtop"><button class="iconbtn" data-act="quit" aria-label="${L('خروج')}">${IC.close}</button>
    <div class="qprog"><i style="width:${pct}%"></i></div>
    <span class="combo" id="combo">${S.combo >= 2 ? IC.flame + S.combo : ''}</span></div>
  <div class="qmeta"><span class="tag">${L(TYPE_NAME[q.t])}</span>${it.retry ? `<span class="tag retry">${L('سؤال غلطت فيه — فرصة تانية')}</span>` : ''}${sub}</div>
  <div class="qcard" id="qcard"${qDirAttr(q)}><p class="qtext" dir="auto">${qtxt}</p>${body}</div>`;
};

/* شاشة النتيجة */
VIEWS.result = () => {
  const R = S && S.result; if (!R) return VIEWS.home();
  const s = S.sid && subjById(S.sid);
  const isLevel = S.mode === 'level', hasNext = isLevel && R.passed && s && S.li + 1 < s.levels.length;
  const title = L(isLevel ? (R.subjectDone ? 'خلّصت المادة كلها!' : R.passed ? 'عدّيت المستوى!' : R.pct >= 50 ? 'قربت جدًا!' : 'محتاج تراجع شوية') : (S.mode === 'quick' ? 'خلّصت التحدي!' : 'خلّصت المراجعة!'));
  const sub = isLevel ? (R.passed ? esc(lvTitle(s, S.li)) : L('محتاج {n}% علشان تعدّي — الأسئلة اللي غلطت فيها اتحفظت في المراجعة', { n: APP.passPercent })) : L('كل غلطة بقت معلومة');
  const bigArt = (!isLevel || R.passed) ? ART.trophy('class="big a-bounce"') : ART.mascot('sad', 'class="big a-bounce"');
  return `<div class="result">
    ${bigArt}
    <h1>${title}</h1><p class="sub">${sub}</p>
    ${isLevel ? `<div class="rstars">${[1, 2, 3].map((k, i) => star(k <= R.stars, `style="animation-delay:${.3 + i * .25}s"`)).join('')}</div>` : ''}
    <div class="rstats">
      <div class="rstat" style="--sc:var(--ok)"><b>${R.pct}%</b><small>${L('صح من أول مرة')}</small></div>
      <div class="rstat" style="--sc:var(--xp)"><b>+${R.xp}</b><small>${L('نقطة')}</small></div>
      <div class="rstat" style="--sc:var(--flame)"><b>${R.firstOk}/${R.total}</b><small>${L('إجابة')}</small></div>
    </div>
    <div class="btns">
      ${hasNext ? `<button class="btn" data-act="level" data-id="${s.id}" data-i="${S.li + 1}">${IC.play} ${L('المستوى اللي بعده')}</button>` : ''}
      ${isLevel ? `<button class="btn ${R.passed ? 'ghost' : ''}" data-act="play" data-id="${s.id}" data-i="${S.li}">${IC.repeat} ${L(R.passed ? 'العب المستوى تاني' : 'حاول تاني')}</button>
        <button class="btn ghost" data-act="level" data-id="${s.id}" data-i="${S.li}">${IC.book} ${L('راجع الشرح')}</button>
        <button class="btn ghost" data-act="subject" data-id="${s.id}">${IC.back} ${L('رجوع للمادة')}</button>`
      : `<button class="btn" data-act="${S.mode}">${IC.repeat} ${L(S.mode === 'quick' ? 'تحدي جديد' : 'كمّل مراجعة')}</button><button class="btn ghost" data-act="home">${IC.home} ${L('الرئيسية')}</button>`}
    </div></div>`;
};
AFTER.result = () => {
  const R = S.result; if (R.shown) return; R.shown = true;
  if (R.subjectDone) { SND.win(); FX.fireworks(8); FX.rain(160); }
  else if (S.mode !== 'level' || R.passed) { SND.win(); FX.rain(R.stars >= 3 ? 170 : 110); }
  else SND.fail();
  if (R.subjectDone) { const s = subjById(S.sid); modal(`${art(s.icon, 'class="big a-bounce"')}<h2>${L('مبروك يا بطل!')}</h2><p>${L('خلّصت كل مستويات {s}', { s: '<b>' + esc(subjTitle(s)) + '</b>' })}</p>`, { no: L('الحمد لله'), onShow: () => FX.fireworks(4) }); }
  if (R.rankUp) modal(`${ART.mascot('wow', 'class="big a-bounce"')}<h2>${L('ترقية!')}</h2><p>${L('بقيت دلوقتي:')} <b>${esc(rankOf(st.xp).title)}</b> (${L('المستوى {n}', { n: rankOf(st.xp).lvl })})</p>`, { no: L('يلا نكمّل'), onShow: () => SND.badge() });
  R.newBadges.forEach(showBadge);
};

/* الشارات والإحصائيات */
VIEWS.badges = () => {
  const acc = st.answered ? Math.round(st.correct / st.answered * 100) : 0, got = BADGES.filter(b => st.badges[b.id]).length;
  const stat = (ic, col, bg, v, l) => `<div class="stat"><span class="si" style="background:${bg};color:${col}">${ic}</span><div><b>${v}</b><small>${l}</small></div></div>`;
  return `<div class="topbar"><div class="brand">${IC.medal}<span>${L('إنجازاتك')}</span></div></div>
  <div class="statgrid">
    ${stat(IC.bolt, '#7c3aed', '#ede9fe', st.xp, L('نقطة'))}${stat(IC.check, '#16a34a', '#dcfce7', st.correct, L('إجابة صحيحة'))}
    ${stat(IC.target, '#0284c7', '#e0f2fe', acc + '%', L('نسبة الصح'))}${stat(IC.flame, '#f97316', '#ffedd5', st.bestCombo, L('أطول سلسلة'))}
    ${stat(IC.flame, '#dc2626', '#fee2e2', streakNow(), L('أيام متتالية'))}${stat(IC.repeat, '#0891b2', '#cffafe', Object.keys(st.review).length, L('سؤال في المراجعة'))}
  </div>
  <h2 class="sec">${IC.medal} ${L('الشارات')} (${got}/${BADGES.length})</h2>
  <div class="badges">${BADGES.map((b, i) => `<div class="bdg ${st.badges[b.id] ? '' : 'off'}" style="animation-delay:${i * 35}ms">${medal(b.c, b.g, b.art)}<b>${esc(bT(b))}</b><small>${esc(L(b.d))}</small></div>`).join('')}</div>`;
};

/* الإعدادات + عن التطبيق + «عن المطوّر» */
VIEWS.settings = () => {
  const sw = on => `<span class="switch ${on ? 'on' : ''}"></span>`;
  const row = (act, ic, col, bg, t, d, right = '') => `<button class="row" data-act="${act}"><span class="ri" style="background:${bg};color:${col}">${ic}</span><span><b>${t}</b><small>${d}</small></span>${right}</button>`;
  return `<div class="topbar"><div class="brand">${IC.gear}<span>${L('الإعدادات')}</span></div></div>
  <h2 class="sec">${IC.globe} ${L('اللغة')}</h2>
  <div class="list">
    <div class="row lrow"><span class="ri" style="background:#e0f2fe;color:#0369a1">${IC.globe}</span><span><b>${L('لغة التطبيق')}</b><small>${L('الشاشات وشرح الإجابات والفيديوهات')}</small></span>
      <span class="seg"><button data-act="lang" data-k="lang" data-v="ar" class="${st.settings.lang !== 'en' ? 'on' : ''}">عربي</button><button data-act="lang" data-k="lang" data-v="en" class="${st.settings.lang === 'en' ? 'on' : ''}">English</button></span></div>
    <div class="row lrow"><span class="ri" style="background:#fef3c7;color:#b45309">${IC.book}</span><span><b>${L('لغة الأسئلة')}</b><small>${L('الإنجليزي زي الامتحان، أو العربي للفهم')}</small></span>
      <span class="seg"><button data-act="lang" data-k="qlang" data-v="en" class="${st.settings.qlang !== 'ar' ? 'on' : ''}">English</button><button data-act="lang" data-k="qlang" data-v="ar" class="${st.settings.qlang === 'ar' ? 'on' : ''}">عربي</button></span></div>
    <p class="mhint" style="margin:6px 4px 0">${L('كل لغة حزمة صغيرة بتتحمّل مرة واحدة أول ما تختارها، وبعدها بتشتغل من غير نت.')}</p>
  </div>
  <div class="list">
    ${row('sound', IC.sound, '#0284c7', '#e0f2fe', L('الأصوات'), L('صوت للإجابة الصح والغلط والاحتفال'), sw(st.settings.sound))}
    ${row('dark', IC.moon, '#6d28d9', '#ede9fe', L('الوضع الليلي'), L('ألوان غامقة مريحة بالليل'), sw(isDark()))}
    ${row('calm', IC.calm, '#0f766e', '#ccfbf1', L('تقليل الحركة'), L('رسومات أهدى ومؤثرات أقل'), sw(st.settings.calm))}
    ${installEvt ? row('install', IC.download, '#16a34a', '#dcfce7', L('ثبّت التطبيق'), L('يتفتح زي أي تطبيق ويشتغل من غير نت')) : ''}
  </div>
  <div class="list">
    <div class="row" style="cursor:default"><span class="ri" style="background:var(--pri-soft);color:var(--pri2)">${IC.info}</span><span><b>${L('عن نيرسورا — نسخة {v}', { v: APP.version })}</b>
    <small>${L('لعبة مذاكرة لطلاب كلية التمريض. الأسئلة متجمعة من كتب الفرقة الأولى ({q} سؤال في {s} مواد)، وكل إجابة معاها شرح. السؤال اللي تغلط فيه بيرجعلك آخر الجولة، وبيتحفظ في «مراجعة الأخطاء» ويرجعلك بعد يوم و٣ أيام وأسبوع لحد ما يثبت.', { q: QUESTION_BANK.reduce((n, s) => n + s.levels.reduce((m, l) => m + l.questions.length, 0), 0), s: QUESTION_BANK.length })}</small></span></div>
    ${row('reset', IC.trash, '#e11d48', '#ffe4e9', L('مسح التقدّم'), L('يرجّع كل حاجة من الأول (النقاط والمستويات والشارات)'))}
  </div>
  <div id="about-slot"></div>`;
};
AFTER.settings = () => {
  const slot = $('#about-slot');
  if (slot && window.AhmedAbout) try { slot.appendChild(AhmedAbout.card(isEn() ? 'Nursora' : 'نيرسورا', { dark: isDark(), version: APP.version })); } catch (e) {}
};

/* ---------- ٢-١٢ محرك الأسئلة (جولة + تكرار السؤال الغلط في آخرها) ---------- */
let S = null; // الجولة الحالية
function startSession(o) {
  o.items = o.items.map(it => Object.assign({}, it, { q: locQ(it.q, it.ref) })); // باللغة المختارة
  S = Object.assign({ queue: o.items.slice(), total: o.items.length, done: 0, firstOk: 0, combo: 0, xp: 0, over: false, rankBefore: rankOf(st.xp).lvl }, o);
  if (o.sid) { subjRec(o.sid).played = true; save(); }
  go('quiz');
}
function startLevel(sid, li) {
  const s = subjById(sid); if (!s || !s.levels[li]) return;
  if (!isUnlocked(sid, li)) { SND.bad(); toast(L('المستوى ده مقفول — عدّي المستوى اللي قبله بـ {n}% الأول', { n: APP.passPercent })); return; }
  const items = s.levels[li].questions.map((q, qi) => ({ q, sid, ref: `${sid}|${li}|${qi}` }));
  startSession({ mode: 'level', sid, li, items: shuffle(items) });
}
function startQuick() {
  const pool = [];
  QUESTION_BANK.forEach(s => s.levels.forEach((l, li) => { if (isUnlocked(s.id, li)) l.questions.forEach((q, qi) => pool.push({ q, sid: s.id, ref: `${s.id}|${li}|${qi}` })); }));
  startSession({ mode: 'quick', items: shuffle(pool).slice(0, APP.quickCount) });
}
function startReview() {
  let refs = dueReviews();
  if (!refs.length) {
    refs = Object.keys(st.review).filter(qByRef);
    if (!refs.length) { toast(L('مفيش أخطاء تراجعها — كمّل مذاكرة وهي هتتجمع هنا لوحدها')); return; }
    toast(L('مفيش أسئلة مستحقة النهارده، هنراجع اللي في البنك كله'));
  }
  startSession({ mode: 'review', items: shuffle(refs).slice(0, APP.reviewMax).map(qByRef) });
}

/* بعد ما الطالب يجاوب */
function answer(ok, el) {
  const it = S.queue[0], first = !it.retry;
  S.cur.answered = true;
  st.answered++; touchDay();
  let gain = 0;
  if (ok) {
    st.correct++; S.combo++; st.bestCombo = Math.max(st.bestCombo, S.combo);
    gain = S.mode === 'review' ? XP.review : first ? XP.first + Math.min(S.combo - 1, XP.comboMax) * XP.comboStep : XP.retry;
    if (first) S.firstOk++;
    if (S.mode === 'review' && first) { const r = st.review[it.ref]; if (r) { r.box++; if (r.box >= REVIEW_DAYS.length) delete st.review[it.ref]; else r.due = Date.now() + REVIEW_DAYS[r.box] * DAY; } st.reviewOk++; }
    S.xp += gain; st.xp += gain;
    SND.ok();
    const b = (el || $('#qcard')).getBoundingClientRect();
    FX.burst(b.left + b.width / 2, b.top + b.height / 2, S.combo >= 5 ? 50 : 28, 7);
    FX.floatText('+' + gain, b.left + b.width / 2, b.top);
    $('#qcard').classList.add('flash-ok');
    const c = $('#combo'); if (c && S.combo >= 2) { c.innerHTML = IC.flame + S.combo; c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }
  } else {
    S.combo = 0; const c = $('#combo'); if (c) c.innerHTML = '';
    SND.bad(); try { navigator.vibrate && navigator.vibrate(120); } catch (e) {}
    S.queue.push(Object.assign({}, it, { retry: true }));   // يرجع آخر الجولة
    addReview(it.ref);                                       // ويتحفظ في بنك المراجعة
  }
  save();
  setTimeout(() => openSheet(ok, it.q, gain), ok ? 450 : 650);
}

/* لوحة الشرح */
function correctHtml(q) {
  if (q.t === 'mcq') return `<div class="fb-ans"><span class="lbl">${L('الإجابة الصحيحة')}</span>${esc(q.o[q.a])}</div>`;
  if (q.t === 'tf') return `<div class="fb-ans"><span class="lbl">${L('الإجابة الصحيحة')}</span>${q.a ? (isEn() ? 'True' : 'True — صح') : (isEn() ? 'False' : 'False — خطأ')}</div>`;
  if (q.t === 'fill') return `<div class="fb-ans"><span class="lbl">${L('الجملة صح')}</span>${esc(q.q).replace('____', '<b style="color:var(--ok)">' + esc(q.a) + '</b>')}</div>`;
  if (q.t === 'match') return `<div class="fb-ans"><span class="lbl">${L('التوصيل الصح')}</span><div class="fb-pairs">${q.p.map(p => `<span><b>${esc(p[0])}</b> → ${esc(p[1])}</span>`).join('')}</div></div>`;
  return '';
}
function openSheet(ok, q, gain) {
  closeSheet();
  const last = S.queue.length === 1 && ok;
  const w = document.createElement('div'); w.className = 'sheet ' + (ok ? '' : 'bad'); w.id = 'sheet';
  w.innerHTML = `<div class="in"><div class="fb-h">${ART.mascot(ok ? 'happy' : 'sad')}<div><b>${L(ok ? rand(PRAISE) : rand(CHEER))}</b>
    <small>${ok ? L('+{n} نقطة', { n: gain }) + (S.combo >= 3 ? ' · ' + L('سلسلة {n} ورا بعض!', { n: S.combo }) : '') : L('السؤال ده هيرجعلك تاني آخر الجولة')}</small></div></div>
    ${ok && q.t !== 'match' ? '' : correctHtml(q)}
    <div class="fb-exp"><div class="lbl">${IC.book} ${L('الشرح')}</div><p dir="auto">${esc(q.e)}</p></div>
    <button class="btn ${ok ? '' : 'bad'}" data-act="next">${L(last ? 'شوف النتيجة' : 'التالي')} ${IC.back.replace('class="ico"', 'class="ico flipx"')}</button></div>`;
  document.body.appendChild(w);
  setTimeout(() => { const b = $('#sheet .btn'); b && b.focus({ preventScroll: true }); }, 50);
}
function closeSheet() { const s = $('#sheet'); if (s) s.remove(); }
function nextQ() {
  closeSheet();
  S.queue.shift(); S.done++;
  if (!S.queue.length) return finish();
  VIEW = { name: 'quiz', p: {} };
  render();
}

/* نهاية الجولة: نجوم، فتح المستوى اللي بعده، شارات */
function finish() {
  S.over = true;
  const pct = Math.round(S.firstOk / S.total * 100);
  const R = { pct, xp: S.xp, firstOk: S.firstOk, total: S.total, stars: 0, passed: false, subjectDone: false, newBadges: [] };
  if (S.mode === 'level') {
    const rec = subjRec(S.sid), old = rec.lv[S.li] || {};
    R.stars = pct >= 90 ? 3 : pct >= 80 ? 2 : pct >= APP.passPercent ? 1 : 0;
    R.passed = pct >= APP.passPercent;
    let bonus = 0;
    if (R.passed && !old.passed) bonus += XP.passBonus;
    if (R.stars > (old.stars || 0)) bonus += (R.stars - (old.stars || 0)) * XP.starBonus;
    rec.lv[S.li] = { best: Math.max(old.best || 0, pct), stars: Math.max(old.stars || 0, R.stars), passed: !!(old.passed || R.passed) };
    const s = subjById(S.sid);
    if (!rec.done && s.levels.every((_, i) => (rec.lv[i] || {}).passed)) { rec.done = true; R.subjectDone = true; }
    R.xp += bonus; st.xp += bonus;
  }
  if (S.mode === 'quick' && S.firstOk === S.total && S.total >= APP.quickCount) st.quickPerfect++;
  R.rankUp = rankOf(st.xp).lvl > S.rankBefore;
  R.newBadges = checkBadges();
  save();
  S.result = R;
  go('result', {}, true);
}

/* أحداث الضغط (كل الأزرار بتستخدم data-act) */
const ACTS = {
  home: () => go('home'),
  subject: d => go('subject', { id: d.id }),
  level: d => openLesson(d.id, +d.i),
  play: d => startLevel(d.id, +d.i),
  quick: startQuick,
  review: startReview,
  year: d => { st.year = +d.y; save(); render(); },
  quit: () => askQuit(),
  next: () => nextQ(),
  opt(d, el) {
    if (S.cur.answered) return;
    const q = S.queue[0].q, i = +d.i, ok = i === q.a;
    $('#opts').classList.add('done');
    $$('#opts .opt').forEach(b => { const j = +b.dataset.i; b.classList.add(j === q.a ? 'ok' : j === i ? 'bad' : 'dim'); });
    answer(ok, el);
  },
  tf(d, el) {
    if (S.cur.answered) return;
    const q = S.queue[0].q, v = d.v === '1', ok = v === q.a;
    $('#opts').classList.add('done');
    $$('#opts .opt').forEach(b => { const bv = b.dataset.v === '1'; b.classList.add(bv === q.a ? 'ok' : bv === v ? 'bad' : 'dim'); });
    answer(ok, el);
  },
  chip(d, el) {
    if (S.cur.answered) return;
    const q = S.queue[0].q, w = q.o[+d.i], ok = w === q.a, bl = $('#blank');
    bl.textContent = w; bl.classList.add(ok ? 'ok' : 'bad');
    $('#chips').classList.add('done');
    $$('#chips .chip').forEach(b => { const x = q.o[+b.dataset.i]; if (x === q.a) b.classList.add('ok'); else if (b === el) b.classList.add('bad'); });
    answer(ok, el);
  },
  m(d, el) { // التوصيل: اختار من أي عمود وبعدين من التاني
    if (S.cur.answered || el.classList.contains('ok')) return;
    const q = S.queue[0].q, cur = S.cur;
    if (!cur.sel || cur.sel.side === d.side) {
      $$('.mitem.sel').forEach(x => x.classList.remove('sel'));
      cur.sel = { side: d.side, i: +d.i, el }; el.classList.add('sel'); SND.tap(); return;
    }
    const L = d.side === 'L' ? { i: +d.i, el } : cur.sel, R = d.side === 'R' ? { i: +d.i, el } : cur.sel;
    cur.sel = null; $$('.mitem.sel').forEach(x => x.classList.remove('sel'));
    if (q.p[L.i][1] === q.p[R.i][1]) {           // نفس المعنى = توصيل صح
      L.el.classList.add('ok'); R.el.classList.add('ok'); SND.match(); cur.left++;
      const b = R.el.getBoundingClientRect(); FX.burst(b.left + b.width / 2, b.top + b.height / 2, 12, 4);
      if (cur.left === q.p.length) answer(cur.mistakes === 0, $('#qcard'));
    } else {
      cur.mistakes++; SND.bad();
      [L.el, R.el].forEach(x => { x.classList.remove('bad'); void x.offsetWidth; x.classList.add('bad'); setTimeout(() => x.classList.remove('bad'), 450); });
    }
  },
  sound() { st.settings.sound = !st.settings.sound; save(); render(); SND.tap(); },
  dark() { st.settings.dark = !isDark(); save(); applyTheme(); render(); },
  calm() { st.settings.calm = !st.settings.calm; save(); applyTheme(); render(); },
  lang(d) { if (st.settings[d.k] !== d.v) setLang(d.k, d.v); },
  install() { if (installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; render(); }); } },
  reset() {
    confirmBox(L('تمسح كل التقدّم؟'), L('النقاط والمستويات والشارات والمراجعة كلها هتتمسح ومش هترجع.'), L('أيوه، امسح'), () => {
      const keep = st.settings; st = JSON.parse(JSON.stringify(DEF_STATE)); st.settings = keep; save(); go('home', {}, true); toast(L('اتمسح كل التقدّم — بداية جديدة!'));
    }, true);
  }
};
document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]'); if (!a) { const n = e.target.closest('.nav [data-go]'); if (n) { SND.tap(); go(n.dataset.go); } return; }
  const f = ACTS[a.dataset.act]; if (f) f(a.dataset, a, e);
});
/* لوحة المفاتيح: ١-٤ للاختيارات، Enter للتالي */
document.addEventListener('keydown', e => {
  if (VIEW.name !== 'quiz' || document.querySelector('.modal')) return;
  if (e.key === 'Enter' && $('#sheet')) { e.preventDefault(); nextQ(); return; }
  const n = parseInt(e.key, 10); if (!n || $('#sheet')) return;
  const b = $$('#opts .opt, #chips .chip')[n - 1]; if (b) b.click();
});

/* ---------- ٢-١٣ التشغيل: الثيم، التثبيت، الـ Service Worker ---------- */
function isDark() { return st.settings.dark == null ? matchMedia('(prefers-color-scheme: dark)').matches : st.settings.dark; }
function applyTheme() {
  document.documentElement.classList.toggle('dark', isDark());
  document.documentElement.classList.toggle('calm', !!st.settings.calm);
  const m = $('meta[name=theme-color]'); if (m) m.content = isDark() ? '#0e1726' : '#0f9d8a';
}
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (VIEW.name === 'settings') render(); });

function boot() {
  applyTheme(); FX.init();
  // حزم اللغة: من الجهاز على طول، ولو مش موجودة (أو قديمة) نحمّلها في الخلفية
  ['en', 'ar'].forEach(k => {
    const need = k === 'en' ? st.settings.lang === 'en' : st.settings.qlang === 'ar';
    if (need && !packLoadLocal(k)) packFetch(k).then(() => { applyLang(); render(); }).catch(() => {});
  });
  applyLang();
  // تأكد إن الأيقونات المكتوبة في بنك الأسئلة موجودة
  QUESTION_BANK.forEach(s => { if (!ART[s.icon]) s.icon = 'cell'; });
  try { history.replaceState({ name: 'home', p: {} }, ''); } catch (e) {}
  render();
  loadVideos(); addEventListener('online', loadVideos);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
boot();
