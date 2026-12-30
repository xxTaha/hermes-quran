<p align="center">
  <img src="docs/images/quran.svg" width="100%" alt="القرآن الكريم في Hermes Desktop">
</p>

<p align="center" dir="rtl"><strong>استمع إلى القرآن وأنت تتابع عملك داخل Hermes.</strong></p>

<p align="center">
  <a href="https://xxtaha.github.io/hermes-quran/install.html?lang=ar"><img alt="التثبيت عبر Hermes" src="docs/images/install-ar.svg"></a>
  <a href="https://github.com/xxTaha/hermes-quran/releases/latest/download/plugin.js"><img alt="تنزيل ملف الإضافة" src="docs/images/download-ar.svg"></a>
  <a href="https://github.com/xxTaha/hermes-quran/actions/workflows/checks.yml"><img alt="Plugin checks" src="https://github.com/xxTaha/hermes-quran/actions/workflows/checks.yml/badge.svg?branch=main"></a>
  <a href="CHANGELOG.md"><img alt="v1.0.2" src="docs/images/version.svg"></a>
  <a href="LICENSE"><img alt="MIT" src="docs/images/mit.svg"></a>
</p>

<p align="center"><a href="README.md">English</a> &nbsp; · &nbsp; <a href="#التثبيت">التثبيت</a> &nbsp; · &nbsp; <a href="#مدار-الحفظ">مدار الحفظ</a> &nbsp; · &nbsp; <a href="docs/guide.md">دليل الاستخدام</a> &nbsp; · &nbsp; <a href="SOURCES.md">المصادر</a></p>

<p align="center"><img src="docs/images/mini-player-ar.gif" width="848" alt="فتح المشغّل المصغّر من الشريط السفلي وتشغيل التلاوة أثناء المحادثة"></p>

<p align="center" dir="rtl">اضغط على <strong>Quran</strong> في الشريط السفلي، ثم اضغط زر التشغيل. يمكنك إخفاء المشغّل المصغّر وستستمر التلاوة.</p>

<div dir="rtl">

## لماذا طوّرت هذه الإضافة؟

بصراحة، كنت أنوي تشغيل تلاوة من يوتيوب كلما جلست للعمل، لكنني كثيرًا ما كنت أنشغل وأنسى.

قبل فترة، رأيت إضافة الراديو في Hermes Agent. وقتها سألت نفسي: بما أنني أستخدم هذا التطبيق لساعات متواصلة، فلماذا لا أطوّر إضافة تتيح لي الاستماع إلى القرآن بضغطة زر، من دون أي تعقيد؟

كان رمضان على الأبواب حين طوّرت هذه الإضافة. أتمنى أن تنفع هذه الإضافة الناس، وأن يكتب الله لنا جميعًا الأجر، إن شاء الله.

## التثبيت

ملف واحد يضم نص المصحف كاملًا. تحتاج التلاوة إلى الإنترنت.

**[التثبيت عبر Hermes](https://xxtaha.github.io/hermes-quran/install.html?lang=ar)** يفتح طلب تثبيت من مستودع GitHub. راجع المصدر واختر إضافة سطح المكتب ثم أكّد التثبيت. إذا لم يفتح التطبيق، اختر **Capabilities → Plugins → Install from Git** وأدخل `xxTaha/hermes-quran`.

**التثبيت اليدوي** بديل عن التثبيت عبر Hermes. استخدم طريقة واحدة فقط.

1. نزّل [ملف الإضافة من أحدث إصدار](https://github.com/xxTaha/hermes-quran/releases/latest/download/plugin.js)، أو نزّل المستودع من **Code → Download ZIP** وفك الضغط.
2. أغلق التطبيق. أنشئ مجلد `quran` داخل `~/.hermes/desktop-plugins/` وضع فيه ملف `plugin.js`. إذا اخترت مجلدًا آخر لبيانات Hermes فاستخدمه بدلًا من `~/.hermes`.
3. افتح التطبيق واختر **Quran** من القائمة الجانبية. لتغيير اللغة اضغط **ع** أو **EN** أعلى الصفحة.

<details>
<summary>التثبيت من الطرفية على macOS وLinux</summary>

للتثبيت الأول على macOS أو Linux، يمكنك تنفيذ الخطوة الثانية من داخل المجلد بعد فك الضغط. تتوقف الأوامر إذا كان مجلد الإضافة موجودًا.

```sh
mkdir -p "$HOME/.hermes/desktop-plugins" &&
mkdir "$HOME/.hermes/desktop-plugins/quran" &&
cp desktop/plugin.js "$HOME/.hermes/desktop-plugins/quran/plugin.js"
```

</details>

لا تحتاج إلى حساب إضافي أو مفتاح API أو أدوات بناء. [التحديث والإزالة وحل المشكلات](docs/guide.md#installation-help).

<details>
<summary>التوافق مع الإصدارات القديمة</summary>

تحتاج إلى إصدار من Hermes Desktop يدعم [ملفات الإضافات الكبيرة](https://github.com/NousResearch/hermes-agent/blob/main/apps/desktop/src/contrib/runtime-loader.ts). حجم الملف نحو 2.0 ميغابايت لأنه يضم السور الـ114. إذا كان إصدارك يحدّ حجم الملف بـ512 كيلوبايت، حدّث التطبيق أولًا.

</details>

## الاستماع

**أثناء الكتابة في Hermes**، اضغط <kbd>⌘ Shift P</kbd> للتشغيل أو الإيقاف المؤقت، و<kbd>⌘ Shift O</kbd> لإظهار المشغّل المصغّر أو إخفائه. على Windows وLinux استخدم <kbd>Ctrl</kbd> بدلًا من <kbd>⌘</kbd>. تتطلّب هذه الاختصارات نسخة الإضافة من Git ودعم اختصارات الإضافات في Hermes Desktop.

اختر من بين ستة قرّاء، واضبط سرعة التلاوة من 0.75× إلى 2×. يمكنك ضبط مؤقّت للنوم أو فتح **السكينة** بملء الشاشة. عند العودة، اضغط زر التشغيل لتكمل من حيث توقّفت.

![واجهة الاستماع بالعربية في الوضع الداكن مع اختيار سورة البقرة](docs/images/player.jpg)

<p align="center"><sub>واجهة الاستماع بالعربية في الوضع الداكن. توقيت التلاوة تجريبي.</sub></p>

**بحسب الشعور** يضم 64 اقتراحًا موزّعة على عشرة موضوعات. يوضح [فهرس الاقتراحات](docs/feelings-sources.md) مرجع كل اختيار. هذه اختيارات للاستماع والتدبر، ولا تعني تخصيص سورة لحالة بعينها شرعًا أو وصف علاج لها.

## قراءة المصحف دون اتصال

يمكنك قراءة سور القرآن كلها (114 سورة) دون اتصال، وتكبير الخط والعودة إلى آخر موضع قرأته. تتحقّق الإضافة من سلامة النص قبل عرضه.

![المصحف مفتوح على سورة الفاتحة في الوضع الفاتح مع الواجهة الإنجليزية](docs/images/mushaf.jpg)

## مدار الحفظ

يمكنك تكرار آية واحدة أو مجموعة من الآيات. لتجربة ذلك مع **سورة الإخلاص**، اتبع هذه الخطوات.

1. ابحث عن **112**، واختر **سورة الإخلاص** وشغّل التلاوة.
2. افتح **المصحف** ثم اختر **مدار الحفظ**.
3. حدّد الآيات من **1 إلى 4**، واختر التكرار **3 مرات** ثم اضغط **بدء التكرار**.

يعتمد تظليل الآيات والانتقال إليها وتكرارها على توفّر توقيتات التلاوة المختارة.

## الخصوصية والمصادر

تُحفظ الإعدادات ومواضع القراءة والاستماع محليًا داخل Hermes. يبقى اختيار الشعور في الذاكرة المؤقتة ويُمسح عند تغيير التبويب أو إغلاق الإضافة. لا تضم الإضافة إعلانات أو أدوات تحليلات. تفتح روابط المصادر في المتصفح عند الضغط عليها. لا تطلب الإضافة بيانات دخول ولا تشغّل أوامر طرفية أو خدمات خلفية.

تحتاج التلاوة إلى الإنترنت. يستقبل [موقع المكتبة الصوتية للقرآن الكريم](https://www.mp3quran.net/) وخوادم البث طلبات الفهرس والتسجيلات والتوقيتات. قد تكشف هذه الطلبات عنوان IP الخاص بك واسم القارئ والسورة أو نطاق الآيات المطلوبة. لا يتضمّن المستودع تسجيلات صوتية.

نص المصحف من [مشروع تنزيل](https://tanzil.net/) بإصدار Simple 1.1، منقول دون تعديل وفق [شروط المشروع](https://tanzil.net/docs/text_license). تخضع الشيفرة الأصلية [لرخصة MIT](LICENSE). راجع [المصادر والحقوق](SOURCES.md) و[إشعارات الأطراف الأخرى](THIRD_PARTY_NOTICES.md).

## الملاحظات والمساهمة

يمكنك [الإبلاغ عن مشكلة](https://github.com/xxTaha/hermes-quran/issues/new/choose) بالعربية أو الإنجليزية. عند الإبلاغ عن خطأ في النص أو التوقيت، اذكر السورة ورقم الآية واسم القارئ. [دليل المساهمة](CONTRIBUTING.md) · [سجل الإصدارات](CHANGELOG.md)

هذه إضافة مستقلة لتطبيق Hermes Desktop.

</div>
