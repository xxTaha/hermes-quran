import { validLang } from '../core/preferences.js'

// Offline fallback: name:ayahs:k(makki)|d(madani), mushaf order. Copied from GET /v4/surahs on 9 Dec 2026.
const FALLBACK_SURAHS =
  'الفاتحة:7:k|البقرة:286:d|آل عمران:200:d|النساء:176:d|المائدة:120:d|الأنعام:165:k|الأعراف:206:k|الأنفال:75:d|التوبة:129:d|يونس:109:k|هود:123:k|يوسف:111:k|الرعد:43:d|إبراهيم:52:k|الحجر:99:k|النحل:128:k|الإسراء:111:k|الكهف:110:k|مريم:98:k|طه:135:k|الأنبياء:112:k|الحج:78:d|المؤمنون:118:k|النور:64:d|الفرقان:77:k|الشعراء:227:k|النمل:93:k|القصص:88:k|العنكبوت:69:k|الروم:60:k|لقمان:34:k|السجدة:30:k|الأحزاب:73:d|سبأ:54:k|فاطر:45:k|يس:83:k|الصافات:182:k|ص:88:k|الزمر:75:k|غافر:85:k|فصلت:54:k|الشورى:53:k|الزخرف:89:k|الدّخان:59:k|الجاثية:37:k|الأحقاف:35:k|محمد:38:d|الفتح:29:d|الحجرات:18:d|ق:45:k|الذاريات:60:k|الطور:49:k|النجم:62:k|القمر:55:k|الرحمن:78:d|الواقعة:96:k|الحديد:29:d|المجادلة:22:d|الحشر:24:d|الممتحنة:13:d|الصف:14:d|الجمعة:11:d|المنافقون:11:d|التغابن:18:d|الطلاق:12:d|التحريم:12:d|الملك:30:k|القلم:52:k|الحاقة:52:k|المعارج:44:k|نوح:28:k|الجن:28:k|المزمل:20:k|المدثر:56:k|القيامة:40:k|الإنسان:31:d|المرسلات:50:k|النبأ:40:k|النازعات:46:k|عبس:42:k|التكوير:29:k|الإنفطار:19:k|المطففين:36:k|الإنشقاق:25:k|البروج:22:k|الطارق:17:k|الأعلى:19:k|الغاشية:26:k|الفجر:30:k|البلد:20:k|الشمس:15:k|الليل:21:k|الضحى:11:k|الشرح:8:k|التين:8:k|العلق:19:k|القدر:5:k|البينة:8:d|الزلزلة:8:d|العاديات:11:k|القارعة:11:k|التكاثر:8:k|العصر:3:k|الهمزة:9:k|الفيل:5:k|قريش:4:k|الماعون:7:k|الكوثر:3:k|الكافرون:6:k|النصر:3:d|المسد:5:k|الإخلاص:4:k|الفلق:5:k|الناس:6:k'

export const AR = {
  title: 'القرآن', pageTitle: 'القرآن الكريم', name: 'Quran · القرآن', region: 'مشغّل القرآن', source: 'المصدر: MP3Quran.net',
  meccan: 'مكية', medinan: 'مدنية', ayahFew: 'آيات', ayahMany: 'آية', surahPrefix: 'سورة',
  reciterChoose: 'اختيار القارئ', riwaya: 'حفص عن عاصم · مرتّل',
  searchPlaceholder: 'ابحث باسم السورة أو رقمها…', searchLabel: 'البحث في السور', listLabel: 'قائمة السور',
  empty: 'لا توجد سورة مطابقة', emptyHint: 'جرّب اسمًا آخر أو رقمًا من 1 إلى 114', clear: 'مسح البحث',
  play: 'تشغيل', pause: 'إيقاف مؤقت', prev: 'السورة السابقة', next: 'السورة التالية',
  seek: 'موضع التلاوة', volume: 'مستوى الصوت', mute: 'كتم الصوت', unmute: 'إلغاء الكتم',
  repeat: 'التكرار', repeatOff: 'بدون تكرار', repeatOne: 'تكرار السورة', repeatNext: 'متابعة السورة التالية',
  sleep: 'مؤقّت النوم', sleepOff: 'إيقاف المؤقّت', minutes: 'دقيقة', sleepEnd: 'نهاية السورة الحالية',
  sleepEndShort: 'نهاية السورة', sleepFired: 'أوقف مؤقّت النوم التشغيل',
  idle: 'جاهز للتشغيل', loading: 'جارٍ التحميل…', playing: 'جارٍ التشغيل', paused: 'متوقف مؤقتًا',
  buffering: 'جارٍ التخزين المؤقت…', error: 'تعذّر تشغيل التلاوة. تحقّق من اتصالك بالإنترنت.', ended: 'انتهت السورة',
  retry: 'إعادة المحاولة', open: 'فتح المشغّل',
  chip: 'Quran', nav: 'Quran', // both app-bar labels in English; in-page UI stays Arabic
  // «بحسب الشعور»
  tabsLabel: 'طريقة الاختيار', tabSurahs: 'السور', tabFeelings: 'بحسب الشعور',
  feelAsk: 'كيف تشعر الآن؟', feelSub: 'اختر ما يقارب حالك، ونقترح عليك ما تستمع إليه.',
  feelFoot: 'اقتراحات للاستماع والتدبّر، وليست فتوى ولا علاجًا. · اختيارك لا يُحفظ ولا يُرسل إلى أي مكان.',
  feelSources: 'المراجع: islamqa.info · islamweb.net · sunnah.com · surahquran.com',
  tanzil: 'نص الآيات: Tanzil.net', back: '→ المشاعر', feelEmpty: 'لا توجد اقتراحات لهذا الشعور بعد',
  whole: 'السورة كاملة', ayahsWord: 'الآيات', ayahWordOne: 'الآية', fromStart: 'يبدأ التشغيل من أول السورة',
  feelList: 'الاقتراحات', basis: 'الأساس',
  rangeEnded: 'انتهى المقطع',
  langLabel: 'لغة الواجهة', langAr: 'ع', langEn: 'EN', langArFull: 'العربية', langEnFull: 'English',
  of: 'من', number: 'رقم', results: 'نتيجة', card: 'بطاقة', upNext: 'التالي',
  themeLabel: 'المظهر', themeAuto: 'تلقائي (يتبع Hermes)', themeLight: 'فاتح', themeDark: 'داكن',
  tabMushaf: 'المصحف', bkCover: 'القرآن الكريم', bkRegion: 'المصحف، سورة {name}', bkOpen: 'افتح المصحف', bkClose: 'أغلق المصحف',
  bkNext: 'الصفحة التالية', bkPrev: 'الصفحة السابقة', bkPage: 'صفحة {n} من {m}', bkPages: 'الصفحتان {a} و{b} من {m}',
  bkFollow: 'العودة إلى موضع التلاوة', bkNoTimings: 'لا يتوفر تتبّع الآيات لهذا القارئ',
  bkPlayFrom: 'استمع من الآية {n}', bkUnverified: 'تعذّر التحقق من النص، تُعرض أرقام الآيات فقط',
  bkNotice: 'نص القرآن: مشروع تنزيل — tanzil.net', bkLoading: 'جارٍ تجهيز المصحف…',
  bkAyahsCount: 'آياتها {n}',
  speed: 'سرعة التشغيل', fontSmaller: 'تصغير خط المصحف', fontLarger: 'تكبير خط المصحف',
  // Orbit dial, Sakina mode, and Memorization practice
  sakina: 'السكينة', sakinaExit: 'الخروج من السكينة',
  memorize: 'مدار الحفظ', memorizeLabel: 'مدار الحفظ',
  shuffled: 'اختيار عشوائي', preview: 'معاينة', selectSurah: 'اختيار السورة', cancel: 'إلغاء',
  endLoop: 'إنهاء التكرار', startLoop: 'بدء التكرار',
  firstVerse: 'من الآية', lastVerse: 'إلى الآية',
  pinFirst: 'بداية الحفظ', pinLast: 'نهاية الحفظ',
  repetitions: 'التكرار', repeatCount: 'عدد التكرارات', continuous: 'مستمر',
  loadingTimings: 'جارٍ تحميل توقيت الآيات…', timingsUnavailable: 'توقيت الآيات غير متاح لهذه التلاوة.',
  verseBadge: 'آية {n}', surahNoBadge: '{n}',
  dialHelp: 'لفّ للتصفّح  ·  لفّ بسرعة لاختيار عشوائي',
  dialLabel: 'تصفّح السور بالأسهم، R للعشوائي، إدخال للتأكيد، وهروب للإلغاء',
  playingPrefix: 'قيد التلاوة · '
}

// English table: identical keys to AR (tests/v04.test.mjs). Quran text is never translated; only the interface.
export const EN = {
  title: 'Quran', pageTitle: 'Quran', name: 'Quran · القرآن', region: 'Quran player', source: 'Source: MP3Quran.net',
  meccan: 'Meccan', medinan: 'Medinan', ayahFew: 'ayahs', ayahMany: 'ayahs', surahPrefix: 'Surah',
  reciterChoose: 'Choose reciter', riwaya: 'Hafs from Asim · Murattal',
  searchPlaceholder: 'Search by surah name or number…', searchLabel: 'Search surahs', listLabel: 'Surah list',
  empty: 'No matching surah', emptyHint: 'Try another name or a number from 1 to 114', clear: 'Clear search',
  play: 'Play', pause: 'Pause', prev: 'Previous surah', next: 'Next surah',
  seek: 'Recitation position', volume: 'Volume', mute: 'Mute', unmute: 'Unmute',
  repeat: 'Repeat', repeatOff: 'No repeat', repeatOne: 'Repeat surah', repeatNext: 'Continue to next surah',
  sleep: 'Sleep timer', sleepOff: 'Timer off', minutes: 'min', sleepEnd: 'End of current surah',
  sleepEndShort: 'End of surah', sleepFired: 'Sleep timer stopped playback',
  idle: 'Ready to play', loading: 'Loading…', playing: 'Playing', paused: 'Paused',
  buffering: 'Buffering…', error: 'Could not play the recitation. Check your internet connection.', ended: 'Surah ended',
  retry: 'Try again', open: 'Open player',
  chip: 'Quran', nav: 'Quran',
  tabsLabel: 'Browse by', tabSurahs: 'Surahs', tabFeelings: 'By feeling',
  feelAsk: 'How do you feel right now?', feelSub: 'Pick the one closest to you, and we suggest what to listen to.',
  feelFoot: 'Suggestions for listening and reflection, not a fatwa or a treatment. · Your choice is not saved or sent anywhere.',
  feelSources: 'References: islamqa.info · islamweb.net · sunnah.com · surahquran.com',
  tanzil: 'Ayah text: Tanzil.net', back: '← Feelings', feelEmpty: 'No suggestions for this feeling yet',
  whole: 'Whole surah', ayahsWord: 'Ayahs', ayahWordOne: 'Ayah', fromStart: 'Playback starts at the beginning of the surah',
  feelList: 'Suggestions', basis: 'Basis',
  rangeEnded: 'Passage ended',
  langLabel: 'Interface language', langAr: 'ع', langEn: 'EN', langArFull: 'العربية', langEnFull: 'English',
  of: 'of', number: 'number', results: 'results', card: 'card', upNext: 'Up next',
  themeLabel: 'Appearance', themeAuto: 'Auto (follows Hermes)', themeLight: 'Light', themeDark: 'Dark',
  tabMushaf: 'Mushaf', bkCover: 'القرآن الكريم', bkRegion: 'Mushaf, Surah {name}', bkOpen: 'Open the mushaf', bkClose: 'Close the mushaf',
  bkNext: 'Next page', bkPrev: 'Previous page', bkPage: 'Page {n} of {m}', bkPages: 'Pages {a}–{b} of {m}',
  bkFollow: 'Back to the recitation', bkNoTimings: 'Ayah tracking is not available for this reciter',
  bkPlayFrom: 'Play from ayah {n}', bkUnverified: 'The text could not be verified; showing ayah numbers only',
  bkNotice: 'Quran text: Tanzil Project — tanzil.net', bkLoading: 'Preparing the mushaf…',
  bkAyahsCount: 'آياتها {n}',
  speed: 'Playback speed', fontSmaller: 'Decrease Mushaf font size', fontLarger: 'Increase Mushaf font size',
  sakina: 'Sakina', sakinaExit: 'Exit Sakina',
  memorize: 'Memorize', memorizeLabel: 'Memorization',
  shuffled: 'Shuffled', preview: 'Preview', selectSurah: 'Select surah', cancel: 'Cancel',
  endLoop: 'End loop', startLoop: 'Start loop',
  firstVerse: 'First verse', lastVerse: 'Last verse',
  pinFirst: 'First verse', pinLast: 'Last verse',
  repetitions: 'Repetitions', repeatCount: 'Repeat count', continuous: 'Continuous',
  loadingTimings: 'Loading verse times…', timingsUnavailable: 'Verse times unavailable for this recording.',
  verseBadge: 'Verse {n}', surahNoBadge: 'No. {n}',
  dialHelp: 'Drag to browse · Flick to shuffle',
  dialLabel: 'Browse surahs. Use arrows, R for shuffle, Enter to confirm and Escape to cancel.',
  playingPrefix: 'Playing · '
}

// {name}/{n} placeholders; numbers always through String(n) (Western digits).
export const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m))
export const STRINGS = { ar: AR, en: EN }
export const T = (lang) => STRINGS[validLang(lang)]

// English card titles and sub-lines: hand-written state descriptions, not ayah translations.
// The ayah text stays Arabic (Tanzil) in both languages.
export const FEELINGS_EN = {
  '01': { name: 'Distress', sub: 'When your chest feels tight' },
  '02': { name: 'Sadness', sub: 'When grief weighs on you' },
  '03': { name: 'Worry & fear', sub: 'When you fear what comes next' },
  '04': { name: 'Calm', sub: 'To settle the heart' },
  '05': { name: 'Gratitude', sub: 'When you want to give thanks' },
  '06': { name: 'Hope & return', sub: 'After a mistake, to turn back' },
  '07': { name: 'Patience', sub: 'To hold on through hardship' },
  '08': { name: 'Anger', sub: 'To cool down and forgive' },
  '09': { name: 'Confusion', sub: 'When you do not know the way' },
  '10': { name: 'Loneliness', sub: 'When you feel alone' }
}
export const BASIS_LABEL_EN = { ayah: 'Ayah', hadith: 'Hadith', scholar: 'Scholar', site: 'Website' }

// Offline EN names, from GET /v4/surahs?locale=en on 9 Dec 2026 (soft hyphens normalised to «-»).
const FALLBACK_SURAHS_EN =
  "Al-Fatihah|Al-Baqarah|Aal Imran|An-Nisa'|Al-Ma'idah|Al-An'am|Al-A'raf|Al-Anfal|At-Taubah|Yunus|Hood|Yusuf|Ar-Ra'd|Ibrahim|Al-Hijr|An-Nahl|Al-Isra|Al-Kahf|Maryam|Ta-Ha|Al-Anbiya'|Al-Hajj|Al-Mu'minun|An-Nur|Al-Furqan|Ash-Shu'ara'|An-Naml|Al-Qasas|Al-'Ankabut|Ar-Room|Luqman|As-Sajdah|Al-Ahzab|Saba'|Fatir|Ya-Sin|As-Saffat|Sad|Az-Zumar|Ghafir|Fussilat|Ash-Shura|Az-Zukhruf|Ad-Dukhan|Al-Jathiya|Al-Ahqaf|Muhammad|Al-Fath|Al-Hujurat|Qaf|Az-Zariyat|At-Tur|An-Najm|Al-Qamar|Ar-Rahman|Al-Waqi'ah|Al-Hadid|Al-Mujadilah|Al-Hashr|Al-Mumtahinah|As-Saff|Al-Jumu'ah|Al-Munafiqun|At-Taghabun|At-Talaq|At-Tahrim|Al-Mulk|Al-Qalam|Al-Haqqah|Al-Ma'arij|Nooh|Al-Jinn|Al-Muzzammil|Al-Muddaththir|Al-Qiyamah|Al-Insan|Al-Mursalat|An-Naba'|An-Nazi'at|Abasa|At-Takwir|Al-Infitar|Al-Mutaffifin|Al-Inshiqaq|Al-Buruj|At-Tariq|Al-A'la|Al-Ghashiyah|Al-Fajr|Al-Balad|Ash-Shams|Al-Lail|Ad-Duha|Ash-Sharh|At-Tin|Al-'Alaq|Al-Qadr|Al-Baiyinah|Az-Zalzalah|Al-'Adiyat|Al-Qari'ah|At-Takathur|Al-'Asr|Al-Humazah|Al-Fil|Quraish|Al-Ma'un|Al-Kauthar|Al-Kafirun|An-Nasr|Al-Masad|Al-Ikhlas|Al-Falaq|An-Nas"

export { FALLBACK_SURAHS, FALLBACK_SURAHS_EN }
