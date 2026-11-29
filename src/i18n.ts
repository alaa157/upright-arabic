/**
 * Arabic-only string table. UI text is looked up by key; `{name}` placeholders are interpolated.
 */
const ar = {
  brand: 'منتصب',
  tagline: 'هل تجلس باستقامة؟',
  note: 'يُرسل المتصفح إطارات الكاميرا إلى خادم YOLO المحلي الذي تشغّله لتحليل وضعية الجلوس.',
  title: 'منتصب — هل تجلس باستقامة؟',
  metaDescription:
    'تذكير بوضعية الجلوس بكشف YOLO عبر خادم محلي. تُرسل إطارات الكاميرا بصيغة JPEG إلى الخادم الذي تشغّله بنفسك لتحليل وضعيتك.',
  themeToggle: 'تبديل المظهر اللوني',
  language: 'اللغة',
  stageAria: 'عرض الكاميرا',
  stageHint: 'انقر على «تشغيل الكاميرا» للبدء',
  statusIdle: 'لم يبدأ',
  fpsWaiting: 'بانتظار الكاميرا',
  fpsBackground: 'في الخلفية',
  checksAria: 'الفحوصات',
  controlsAria: 'أدوات التحكم',
  eventsAria: 'سجل الأحداث',
  btnStart: 'تشغيل الكاميرا',
  btnCalibrate: 'المعايرة · اجلس باستقامة لمدة 3 ثوانٍ',
  btnPip: 'نافذة عائمة',
  sensitivity: 'الحساسية',
  sensitivityLow: 'منخفضة',
  sensitivityNormal: 'متوسطة',
  sensitivityHigh: 'عالية',
  sound: 'تنبيهات صوتية',
  soundOn: 'مفعّلة',
  soundOff: 'معطّلة',
  rawMetrics: 'البيانات الخام',
  thMetric: 'المقياس',
  thCurrent: 'الحالي',
  thBaseline: 'الأساس',
  thDeviation: 'الانحراف',
  events: 'الأحداث',
  noEvents: 'لا توجد أحداث بعد',
  issueTooClose: 'قريب جدًا من الشاشة',
  issueHeadDown: 'الرأس منخفض',
  issueHeadTilt: 'إمالة الرأس',
  issueHeadForward: 'الرأس مائل للأمام',
  issueSlouch: 'انحناء الظهر',
  issueSideLean: 'ميل الجسم جانبًا',
  issueShrug: 'الكتفان مرتفعان',
  issueBlink: 'تذكير بالرمش',
  issueSitting: 'جلوس طويل',
  sittingMessage: 'جلست طويلًا، حان وقت الوقوف',
  blinkMessage: 'ارمش عينيك',
  eyeCare: 'تذكير بالرمش',
  issueLookAway: 'تذكير بالنظر بعيدًا',
  lookAwayMessage: 'انظر إلى مسافة 6 أمتار لمدة 20 ثانية',
  lookAwayBreak: 'انظر إلى مسافة 6 أمتار · متبقٍ {seconds} ثانية',
  lookAwayBreakStartedLog: 'بدأت استراحة النظر بعيدًا؛ أُوقفت الفحوصات الأخرى لمدة 20 ثانية',
  lookAwayBreakEndedLog: 'انتهت استراحة النظر بعيدًا؛ استؤنفت الفحوصات',
  sittingReminder: 'تذكير بالجلوس',
  lookAwayReminder: 'تذكير بالنظر بعيدًا',
  metricScreenTime: 'زمن النظر إلى الشاشة منذ الاستراحة',
  btnPause: 'إيقاف مؤقت',
  btnResume: 'استئناف',
  paused: 'موقوف مؤقتًا',
  pausedLog: 'أُوقف مؤقتًا، وأُغلقت الكاميرا',
  resumedLog: 'استُؤنف',
  metricShoulderY: 'ارتفاع الكتف (بكسل)',
  metricBlink: 'درجة إغلاق العين',
  gaugeMuted: 'مطفأ',
  checkMutedLog: 'أُطفئ فحص: {name}',
  checkUnmutedLog: 'أُفعّل فحص: {name}',
  metricIpd: 'المسافة بين العينين (بكسل)',
  metricPitch: 'إمالة الرأس للأعلى أو الأسفل (°)',
  metricRoll: 'إمالة الرأس جانبيًا (°)',
  metricHeadForward: 'نسبة الوجه إلى الكتف',
  metricTorso: 'نسبة الأنف إلى الكتف',
  metricNoseY: 'ارتفاع الأنف (بكسل)',
  metricShoulderTilt: 'إمالة خط الكتفين (°)',
  metricLateral: 'الانزياح الجانبي',
  metricSeated: 'مدة الجلوس',
  openingCamera: 'جارٍ فتح الكاميرا…',
  loadingModel: 'جارٍ الاتصال بخادم YOLO ({delegate})…',
  modelLoaded: 'تم الاتصال بخادم YOLO ({delegate})',
  runningPrevious: 'يعمل مع المعايرة السابقة',
  runningCalibrate: 'يعمل، يرجى المعايرة للبدء',
  startFailed: 'تعذر البدء: {error}',
  calibrating: 'جارٍ المعايرة، حافظ على وضعية مستقيمة… {pct}%',
  calibrationStarted: 'بدأت المعايرة',
  calibrationDone: 'اكتملت المعايرة',
  calibrationFailed: 'فشلت المعايرة: لم يُعثر على وجه ثابت، واجه الكاميرا وأعد المحاولة',
  calibrationFailedLog: 'فشلت المعايرة',
  calibrationLog: 'اكتملت المعايرة: المسافة بين الحدقتين {ipd} بكسل، الإمالة {pitch}°، الدوران {roll}°، {shoulders}',
  calibrationShoulders: 'نسبة الأنف إلى الكتف {torso}، إمالة خط الكتفين {tilt}°',
  calibrationNoShoulders: 'الكتفان خارج مجال الرؤية (يستخدم انحناء الظهر ارتفاع الأنف؛ والميل جانبًا وللأمام غير متاحين)',
  noFace: 'لم يُكتشف وجه',
  adjust: 'يرجى التعديل: {message}',
  postureGood: 'الوضعية جيدة',
  alarmLog: '⚠ تنبيه: {message}',
  recoveredLog: '✓ استعادت الوضعية',
  shouldersHidden: 'الكتفان خارج مجال الرؤية: يستخدم انحناء الظهر ارتفاع الأنف؛ وأُوقف فحصا الميل جانبًا والرأس للأمام',
  pipFailed: 'فشلت النافذة العائمة: {error}',
  sensitivityLog: 'الحساسية: {level}',
  wentBackground: 'التبويب في الخلفية، يستمر الكشف بمعدل أقل',
  cameForeground: 'التبويب في المقدمة',
  notificationTitle: 'تذكير بوضعية الجلوس',
  faqTitle: 'الأسئلة الشائعة',
  faqLookAwayQ: 'لماذا النظر بعيدًا كل 20 دقيقة؟',
  faqLookAwayA:
    'التركيز على شاشة على بُعد ذراع يُبقي العضلة الدقيقة داخل كل عين مشدودة طوال الوقت. وعشرون ثانية على شيء على بُعد ستة أمتار هي استراحة قصيرة لهذه العضلة. يسميها أطباء العين قاعدة 20-20-20، ونحن نكتفي بتذكيرك بها.',
  faqSittingQ: 'لماذا لا نجلس لساعات؟',
  faqSittingA:
    'الكرسي ليس العدو، بل الساعة الثانية. مع الجلوس الطويل تتوقف عضلات الساق الكبيرة عن العمل، ويتباطأ الأيض، ويبقى أسفل الظهر يحمل الوردية وحده. دقيقتان على القدم كل 45 دقيقة أفضل من أي كرسي مهما بلغ ثمنه.',
  faqBlinkQ: 'لماذا نرمش أكثر؟',
  faqBlinkA:
    'ترمش نحو 15 مرة في الدقيقة في الحياة العادية، وأقل من 5 مرات عندما تحدق في الشاشة. وكل رمشة تُجدّد طبقة الدموع على سطح العين. لكن كاشف COCO-17 المستخدم هنا لا يتضمن نقاط الجفون، لذلك فحص الرمش معطّل في هذه النسخة.',
  faqTooCloseQ: 'لماذا لا نبقى قريبًا من الشاشة؟',
  faqTooCloseA:
    'كلما اقتربت الشاشة زاد جهد العين في التركيز وأسرع تعبها. وغالبًا تنضم الرقبة إلى ذلك بانحناء للأمام، فيتضاعف الحمل على العمود الفقري. بُعد ذراع، أي بين 50 و70 سنتيمترًا، هو المسافة المريحة.',
  faqPrivacyQ: 'هل تُرسل صورة الكاميرا إلى أي مكان؟',
  faqPrivacyA:
    'نعم. يحوّل المتصفح الفيديو إلى إطارات JPEG ويرسلها إلى خادم YOLO الذي تشغّله. افتراضيًا يستمع الخادم على جهازك المحلي، ولا يحفظ الصور نفسها؛ يسجل نقاط الجسم ونتائج الكشف في ملف CSV. إذا فتحت نفقًا عامًا إلى الخادم، فستصل الإطارات إلى الجهاز البعيد الذي يستضيفه.',
  faqCalibrateQ: 'لماذا المعايرة أولًا؟',
  faqCalibrateA:
    'كل كاميرا وارتفاع كرسي وجسم مختلف، لذلك لا يوجد رقم عالمي لـ«الجلوس المستقيم». المعايرة تسجّل شكل جلوسك المستقيم، ويُقاس عليها كل فحص لاحق. لذا اجلس فعلًا باستقامة خلال الثواني الثلاث، فهي تتذكر جيدًا.',
} as const;

export type Key = keyof typeof ar;

export function t(key: Key, vars?: Record<string, string | number>): string {
  const template = ar[key];
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = vars[name];
    return value === undefined ? match : String(value);
  });
}

/**
 * Fills every element carrying `data-i18n` (text), `data-i18n-aria` (aria-label) or
 * `data-i18n-empty` (the `data-empty` attribute used by CSS) from the Arabic table.
 */
export function applyStaticStrings(root: ParentNode = document): void {
  document.documentElement.lang = 'ar';
  document.documentElement.dir = 'rtl';
  document.title = t('title');
  document.querySelector<HTMLMetaElement>('meta[name=\"description\"]')?.setAttribute('content', t('metaDescription'));
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n]')) {
    el.textContent = t(el.dataset.i18n as Key);
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n-aria]')) {
    el.setAttribute('aria-label', t(el.dataset.i18nAria as Key));
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n-empty]')) {
    el.dataset.empty = t(el.dataset.i18nEmpty as Key);
  }
}
