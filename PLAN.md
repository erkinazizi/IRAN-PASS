# IRAN-PASS — پلن کامل ساخت سایت نقشه‌ی ویزای پاسپورت ایران

> این فایل مرجع اصلی پروژه برای Claude Code است. هر فاز را جدا از Claude Code بخواه (پرامپت هر فاز در بخش ۱۲ آمده) و بعد از هر فاز خروجی را تست کن.

---

## ۱. خلاصه‌ی محصول

یک وب‌سایت مدرن و **دوزبانه (فارسی RTL + انگلیسی LTR)** که نقشه‌ی جهان را نشان می‌دهد و وضعیت ورود با **پاسپورت ایران** به هر کشور را با رنگ مشخص می‌کند. داده‌ها **ماهانه** به‌روز می‌شوند و تغییرات هر ماه در یک صفحه‌ی «تغییرات این ماه» منتشر می‌شود.

| وضعیت | رنگ | کد داخلی |
|---|---|---|
| بدون ویزا | سبز `#22C55E` | `VISA_FREE` |
| ویزا در فرودگاه (Visa on Arrival) | سبز روشن `#86EFAC` (یا راه‌راه سبز) | `VISA_ON_ARRIVAL` |
| ویزای آنلاین / eTA | آبی `#3B82F6` | `E_VISA`, `ETA` |
| نیاز به ویزا | قرمز `#EF4444` | `VISA_REQUIRED` |
| ورود ممنوع | خاکستری تیره `#374151` | `NO_ADMISSION` |
| بدون داده | خاکستری `#9CA3AF` | `UNKNOWN` |

> **تصمیم باز:** «ویزا در فرودگاه» در درخواست اولیه نبود. پیشنهاد: سبز روشن (چون عملاً بدون اقدام قبلی می‌شود رفت). رنگ‌ها باید در یک فایل config قابل تغییر باشند (`packages/shared/src/visa-colors.ts`).

**زبان‌ها:** فارسی (پیش‌فرض) و انگلیسی از روز اول؛ جزئیات در بخش ۷.۵.

**مدل درآمد:** شرکت‌های اخذ ویزا، برای کشورهایی که نیاز به ویزا (و ویزای آنلاین) دارند، جایگاه تبلیغاتی می‌خرند: نام، لوگو و لینکشان در پنل آن کشور نمایش داده می‌شود (با برچسب واضح «حامی / تبلیغ»).

---

## ۲. استک فنی

| لایه | انتخاب | دلیل |
|---|---|---|
| ساختار | Monorepo با **pnpm workspaces** | فرانت، بک‌اند و تایپ‌های مشترک در یک ریپو |
| فرانت‌اند | **React 19 + TypeScript + Vite** + **React Router v7 (framework mode با prerender)** | صفحات کشورها برای SEO از قبل رندر می‌شوند |
| استایل | **Tailwind CSS v4** + فونت **Vazirmatn** (فارسی) و **Inter** (انگلیسی) | RTL/LTR، سریع، مدرن |
| چندزبانه | **i18next + react-i18next** با فایل‌های `fa.json` و `en.json` | ترجمه‌ی UI، جمع‌بندی (plural)، فرمت عدد |
| بک‌اند | **Node.js 22 + Fastify + TypeScript** | سریع، اعتبارسنجی schema داخلی |
| اعتبارسنجی | **Zod** (مشترک بین فرانت و بک) | |
| دیتابیس | **PostgreSQL** + **Drizzle ORM** (یا Prisma) | |
| کش | Redis (اختیاری در MVP) | |
| احراز هویت | Better Auth یا Lucia-style session ساده (ادمین + شرکت‌ها) | |
| تاریخ | `date-fns-jalali` در فارسی (شمسی)، `date-fns` در انگلیسی (میلادی) | |
| نقشه‌ی سه‌بعدی | **three.js** از طریق `react-globe.gl` (یا `@react-three/fiber`) | کره‌ی چرخان در هیرو |
| نقشه‌ی دوبعدی | **d3-geo** + SVG + `world-atlas` (TopoJSON از Natural Earth) | سبک، برای موبایل و حالت لیستی |
| کدهای کشور | `i18n-iso-countries` (نام فارسی و انگلیسی + تبدیل ISO numeric ↔ alpha-2) | |
| تست | Vitest + Playwright | |

> جایگزین قابل قبول: اگر بخواهی ساده‌تر باشد، **Next.js** هم React است و هم Node؛ ولی این پلن با جداسازی فرانت/بک نوشته شده چون خودت React + Node خواستی.

---

## ۳. کتابخانه‌های انیمیشن — کدام را استفاده کنیم و کدام را نه

لیستی که دادی ترکیبی از کتابخانه‌ی وب، موتور بازی و نرم‌افزار سه‌بعدی است. همه به درد این سایت نمی‌خورند و نصب همه‌شان باندل را سنگین می‌کند:

| ابزار | استفاده؟ | کجا |
|---|---|---|
| **motiondivision/motion** (Motion for React) | ✅ اصلی | همه‌ی انیمیشن‌های UI: ورود صفحه، پنل کشور، hover، layout animation، scroll-reveal |
| **mrdoob/three.js** | ✅ اصلی | کره‌ی زمین سه‌بعدی (از طریق react-globe.gl یا R3F) |
| **juliangarnier/anime** (anime.js v4) | ✅ جزئی | شمارنده‌های آماری، کشیدن خطوط SVG نقشه‌ی دوبعدی (stroke draw) |
| **airbnb/lottie-web** | ✅ جزئی | آیکون‌های متحرک (هواپیما، پاسپورت، تیک) — فقط با lazy-load |
| **drawcall/Proton** | ⚪ اختیاری | ذرات ستاره‌ای پس‌زمینه‌ی هیرو (فقط دسکتاپ) |
| **remotion-dev/skills** (Remotion) | ✅ مارکتینگ | ساخت خودکار ویدیوی ماهانه‌ی «تغییرات ویزا» برای اینستاگرام/تلگرام. این یکی واقعاً «اسکیل» Claude Code است |
| **mattdesl/gifenc** | ⚪ اختیاری | خروجی GIF قابل اشتراک از نقشه در مرورگر |
| **blender/blender** | ⚪ ابزار طراحی | فقط اگر مدل سه‌بعدی پاسپورت/هواپیما (`.glb`) بخواهی؛ در کد سایت نیست |
| motion-canvas | ❌ | با Remotion هم‌پوشانی دارد؛ یکی کافی است |
| franciscop/ola, jeremyckahn/shifty, CreateJS/TweenJS | ❌ | کارشان را Motion و anime.js انجام می‌دهند |
| jonobr1/two.js, konvajs/konva | ❌ | نقشه با d3 + SVG راحت‌تر است |
| BabylonJS | ❌ | جایگزین three.js است؛ هر دو لازم نیست |
| lume/lume | ❌ | لازم نیست |
| ManimCommunity/manim | ❌ | برای ویدیوی آموزشی ریاضی است |
| godotengine/godot | ❌ | موتور بازی است |

**نصب اسکیل‌ها برای Claude Code:**
- اسکیل Remotion را طبق README ریپوی `remotion-dev/skills` نصب کن (داخل `.claude/skills/` پروژه).
- برای بقیه‌ی کتابخانه‌ها، Claude Code مستندات را خودش می‌خواند؛ فقط در پرامپت اسمشان را بیاور.
- اسکیل `frontend-design` (اگر در Claude Code داری) برای جهت‌دهی ظاهر مفید است.

**قوانین موشن (مهم):**
- جهت انیمیشن‌های افقی (اسلاید پنل، ورود کارت‌ها) با زبان عوض شود: در فارسی از چپ، در انگلیسی از راست.
- `prefers-reduced-motion` را رعایت کن: کره ثابت شود و انیمیشن‌ها خاموش.
- three.js و Lottie فقط با `React.lazy` / dynamic import لود شوند.
- روی موبایل ضعیف (یا `navigator.hardwareConcurrency <= 4`) به‌طور پیش‌فرض نقشه‌ی دوبعدی نمایش داده شود.
- هدف: LCP زیر ۲.۵ ثانیه، باندل اولیه زیر ۲۰۰KB (gzip) بدون three.js.

---

## ۴. منبع داده و آپدیت ماهانه

### ۴.۱ واقعیت مهم: منابع با هم اختلاف دارند
در بررسی دسامبر ۲۰۲۶، سایت‌های مختلف اعداد بسیار متفاوتی برای پاسپورت ایران می‌دهند (مثلاً یکی ۱۷ کشور بدون ویزا و ۰ ویزای آنلاین، دیگری ۱۳ بدون ویزا و ۴۴ ویزای آنلاین). پس:

> **هیچ‌وقت داده را خودکار منتشر نکن.** پایپ‌لاین فقط «پیش‌نویس تغییرات» می‌سازد؛ ادمین (خودت) بررسی و تأیید می‌کند.

### ۴.۲ منابع
1. **منبع خودکار اصلی:** ریپوی `imorte/passport-index-data` (لایسنس MIT، CSV)، فایل `passport-index-tidy-iso2.csv` با ستون‌های `Passport, Destination, Requirement`. ردیف‌هایی که Passport = `IR` است را فیلتر کن.
   - مقادیر Requirement: عدد (= تعداد روز بدون ویزا)، `visa free`، `visa on arrival`، `e-visa`، `eta`، `visa required`، `no admission`، و `-1` برای خود کشور.
   - منبع قبلی (`ilyankou/passport-index-dataset`) آرشیو شده و آخرین به‌روزرسانی آن ۱۲ ژانویه‌ی ۲۰۲۵ است.
   - ⚠️ **این منبع هم ظاهراً ماهانه به‌روز نمی‌شود:** در بررسی دسامبر ۲۰۲۶، این فایل CSV فقط یک commit داشت (۱۸ فوریه‌ی ۲۰۲۶). پس «بدون تغییر» بودن import به معنی تغییر نکردن قوانین نیست. پیش از فاز ۵ باید یک منبع به‌روز یا روند بررسی دستی مشخص شود.
2. **منبع دوم برای مقایسه:** یک منبع دیگر (مثلاً داده‌ی Henley یا هر API معتبر دیگر) — فقط برای علامت‌گذاری اختلاف‌ها.
3. **تأیید دستی:** برای هر کشوری که بین دو منبع اختلاف دارد یا نسبت به ماه قبل تغییر کرده، لینک سایت رسمی سفارت/وزارت خارجه‌ی آن کشور در فیلد `sourceUrl` ثبت شود.

### ۴.۳ جریان آپدیت ماهانه
```
روز ۱ هر ماه شمسی (cron)
  → fetch منبع ۱ و ۲
  → normalize به enum داخلی
  → diff با snapshot منتشرشده‌ی قبلی
  → ساخت Snapshot با status = DRAFT (period داخلی به شمسی، مثل 1405-09)
  → اعلان به ادمین (ایمیل/تلگرام)
ادمین در /admin/snapshots/:id
  → دیدن لیست تغییرات (قبل ← بعد) + اختلاف منابع
  → ویرایش دستی / افزودن sourceUrl / یادداشت فارسی و انگلیسی
  → اگر یادداشت یکی از زبان‌ها خالی است، هشدار بده (انتشار مجاز است ولی هشدار نمایش داده شود)
  → «انتشار»
پس از انتشار
  → status = PUBLISHED، تاریخ «آخرین به‌روزرسانی» روی سایت عوض می‌شود
  → صفحه‌ی /fa/changes/1405-09 و /en/changes/2026-12 ساخته می‌شود
  → rebuild صفحات prerender (webhook دیپلوی)
  → (اختیاری) رندر ویدیوی Remotion + پست تلگرام
```
- cron: GitHub Actions با `schedule` یا `node-cron` روی سرور. پیشنهاد: GitHub Actions که endpoint محافظت‌شده‌ی `POST /api/internal/sync` را با یک توکن صدا می‌زند.
- اگر یک کشور ۶۰+ روز است تأیید دستی نشده، در پنل ادمین هشدار بده.

---

## ۵. مدل داده (Drizzle / Postgres)

```ts
// enums
VisaStatus = VISA_FREE | VISA_ON_ARRIVAL | E_VISA | ETA | VISA_REQUIRED | NO_ADMISSION | UNKNOWN
SnapshotStatus = DRAFT | PUBLISHED | ARCHIVED
AgencyStatus = PENDING | VERIFIED | SUSPENDED | REJECTED
SponsorshipStatus = PENDING_PAYMENT | ACTIVE | EXPIRED | CANCELLED
SlotTier = A | B | C

countries
  iso2 (PK) | iso3 | isoNumeric | nameFa | nameEn | slug (مثلاً "georgia")
  tier: SlotTier         // قیمت تبلیغ بر اساس تقاضا
  maxSponsorSlots int default 3

snapshots
  id | periodJalali ("1405-09") | periodGregorian ("2026-12") | status | createdAt | publishedAt | publishedBy
  summaryFa text? | summaryEn text?

visa_entries                 // وضعیت هر کشور در هر snapshot
  id | snapshotId FK | countryIso2 FK
  status: VisaStatus | maxStayDays int? | notesFa text? | notesEn text? | sourceUrl text?
  sourceA raw text | sourceB raw text | hasConflict bool
  verifiedAt timestamp? | verifiedBy?
  UNIQUE(snapshotId, countryIso2)

agencies
  id | nameFa | nameEn | slug | logoUrl | websiteUrl | phone | telegram | instagram
  city | licenseNumber | licenseDocUrl (خصوصی) | descriptionFa | descriptionEn?
  languages text[]  // زبان‌هایی که شرکت پشتیبانی می‌کند
  status: AgencyStatus | verifiedAt | ownerUserId FK

sponsorships
  id | agencyId FK | countryIso2 FK | position int (1 = بالاترین)
  isFeatured bool | startsAt | endsAt | status
  priceAmount bigint | currency ("IRR" | "USDT" ...) | paymentId FK?

payments
  id | agencyId | amount | currency | gateway ("zarinpal" | "manual" | ...)
  gatewayRef | status (PENDING | PAID | FAILED | REFUNDED) | paidAt | rawCallback jsonb

sponsor_events               // برای گزارش به شرکت‌ها
  id | sponsorshipId | type (IMPRESSION | CLICK) | createdAt | countryIso2
  // IP خام ذخیره نشود؛ فقط hash روزانه برای حذف تکرار

users
  id | email | passwordHash | role (ADMIN | AGENCY) | locale ("fa" | "en") | createdAt
```

---

## ۶. API (Fastify)

### عمومی
> همه‌ی endpointهای عمومی پارامتر `?lang=fa|en` می‌گیرند (پیش‌فرض fa) و فیلدهای متنی را به همان زبان برمی‌گردانند (`name`, `notes`). اگر ترجمه‌ی انگلیسی خالی بود، فیلد `notes` خالی برگردد — متن فارسی را جایگزین نکن.

| متد | مسیر | توضیح |
|---|---|---|
| GET | `/api/visa/current` | وضعیت همه‌ی کشورها از آخرین snapshot منتشرشده (کش ۱ ساعت، ETag) |
| GET | `/api/visa/:iso2` | جزئیات یک کشور + اسپانسرهای فعال |
| GET | `/api/stats` | تعداد هر دسته + تاریخ آخرین آپدیت |
| GET | `/api/changes` | لیست ماه‌ها |
| GET | `/api/changes/:period` | تغییرات یک ماه (period شمسی یا میلادی، هر دو پذیرفته شود) |
| GET | `/go/:sponsorshipId` | ثبت کلیک و redirect 302 به سایت شرکت (با UTM) |
| POST | `/api/events/impression` | ثبت batch نمایش‌ها |

### شرکت‌ها (نیازمند لاگین AGENCY)
| متد | مسیر |
|---|---|
| POST | `/api/agency/register` |
| GET/PUT | `/api/agency/me` |
| POST | `/api/agency/documents` (آپلود مجوز — حداکثر ۵MB، فقط PDF/JPG/PNG) |
| GET | `/api/agency/slots/available?country=CA` |
| POST | `/api/agency/sponsorships` (ساخت سفارش → لینک پرداخت) |
| GET | `/api/agency/stats` (نمایش/کلیک به تفکیک کشور و روز) |
| POST | `/api/payments/callback/:gateway` |

### ادمین (نیازمند ADMIN)
`/api/admin/snapshots`، `/api/admin/snapshots/:id/publish`، `/api/admin/entries/:id` (ویرایش)، `/api/admin/agencies/:id/verify`، `/api/admin/sponsorships`، `/api/admin/payments/:id/mark-paid` (برای پرداخت دستی)، `/api/internal/sync` (با توکن cron).

---

## ۷. صفحات و تجربه‌ی کاربری

### ۷.۱ صفحه‌ی اصلی `/`
1. **هیرو:** کره‌ی سه‌بعدی تیره که آرام می‌چرخد، کشورها با رنگ وضعیت، ایران با یک حلقه‌ی پالس‌دار. تیتر: «با پاسپورت ایرانی کجا می‌شود رفت؟» + زیرتیتر «آخرین به‌روزرسانی: ۱۰ آذر ۱۴۰۵».
2. **سوییچ زبان** فارسی/English در هدر (با حفظ همان صفحه و کشور انتخاب‌شده).
3. **کارت‌های آماری** با شمارنده‌ی متحرک (anime.js): بدون ویزا / ویزا در فرودگاه / ویزای آنلاین / نیاز به ویزا.
4. **فیلترها (chips):** همه / بدون ویزا / آنلاین / نیاز به ویزا — با کلیک، کشورهای دیگر کم‌رنگ می‌شوند (Motion).
5. **جستجو:** باکس جستجوی کشور که در هر دو زبان با نام فارسی **و** انگلیسی کار کند با پیشنهاد خودکار؛ انتخاب = چرخش کره به سمت آن کشور.
6. **سوییچ نما:** کره‌ی سه‌بعدی ↔ نقشه‌ی دوبعدی ↔ لیست جدولی.
7. **راهنمای رنگ (legend)** ثابت در گوشه.
8. **کلیک روی کشور:** پنل کشویی (bottom sheet در موبایل، side panel در دسکتاپ) با: پرچم، نام، وضعیت، حداکثر اقامت، یادداشت، لینک منبع رسمی، تاریخ تأیید، و برای کشورهای قرمز/آبی بخش **«شرکت‌های اخذ ویزای [کشور]»** با برچسب «حامی».
9. **بخش «تغییرات این ماه»:** کارت‌های کوچک (مثلاً «🟢 ← 🔴 کشور X»).
10. **CTA برای شرکت‌ها:** «شرکت اخذ ویزا هستید؟ اینجا دیده شوید».
11. **فوتر:** سلب مسئولیت (در هر دو زبان): «اطلاعات این سایت راهنماست؛ پیش از سفر از سفارت یا وزارت خارجه‌ی کشور مقصد استعلام کنید.»

### ۷.۲ صفحه‌ی هر کشور `/fa/country/:slug` و `/en/country/:slug` (prerender)
برای SEO مهم‌ترین صفحه است. عنوان فارسی مثل «سفر به گرجستان با پاسپورت ایرانی — شرایط ویزا ۱۴۰۵» و انگلیسی مثل «Georgia Visa for Iranian Passport Holders (2026)». محتوا: وضعیت، مدت اقامت، مدارک معمول، لینک رسمی، تاریخچه‌ی تغییر وضعیت، اسپانسرها، کشورهای مشابه. Schema.org: `BreadcrumbList` + `FAQPage` در زبان همان صفحه. hreflang دوطرفه (`fa`، `en`، `x-default` → فارسی) و canonical جدا برای هر زبان.

### ۷.۳ سایر صفحات
- `/:lang/changes` و `/:lang/changes/:period` — آرشیو تغییرات ماهانه
- `/:lang/for-agencies` — صفحه‌ی فروش: مزایا، آمار بازدید، جدول قیمت، فرم ثبت‌نام
- `/:lang/agency/*` — داشبورد شرکت (دوزبانه): پروفایل، خرید جایگاه، گزارش نمایش/کلیک، فاکتورها
- `/admin/*` — فقط فارسی کافی است؛ بررسی snapshot، تأیید شرکت‌ها، مدیریت جایگاه‌ها و پرداخت‌ها
- `/:lang/about`, `/:lang/terms`, `/:lang/privacy`, `/:lang/ads-policy`

### ۷.۴ طراحی
- تم پیش‌فرض تیره (فضایی) + تم روشن؛ RTL در فارسی و LTR در انگلیسی. فقط از Tailwind logical properties استفاده شود (`ms-`/`me-`/`ps-`/`pe-`/`start-`/`end-`) — نه `ml-`/`mr-`/`left-`/`right-`.
- اعداد فارسی در فارسی (`fa-IR`) و لاتین در انگلیسی (`en-US`) — از یک تابع `formatNumber(locale)` در `lib/` استفاده شود.
- رنگ‌ها: علاوه بر رنگ، آیکون/الگو هم داشته باشند (برای کوررنگی). کنتراست WCAG AA.
- دسترس‌پذیری: نقشه با کیبورد قابل پیمایش نیست، پس **نمای لیستی** باید هم‌ارز کامل نقشه باشد.

### ۷.۵ دوزبانه بودن (فارسی + انگلیسی)
- **مسیرها:** همه‌ی صفحات عمومی زیر پیشوند زبان: `/fa/...` و `/en/...`. slug کشورها در هر دو زبان انگلیسی است (`/fa/country/georgia`) تا لینک‌ها ساده بمانند.
- **ریشه‌ی `/`:** بر اساس کوکی انتخاب قبلی، سپس `Accept-Language`، به `/fa` یا `/en` ریدایرکت شود (پیش‌فرض `/fa`). چون صفحات prerender هستند، این ریدایرکت در لایه‌ی سرور/CDN یا یک صفحه‌ی کوچک ریشه انجام شود.
- **روی `<html>`:** `lang` و `dir` با زبان عوض شوند (`fa` → `rtl`، `en` → `ltr`).
- **فونت:** Vazirmatn برای فارسی، Inter برای انگلیسی (هر دو self-host، فقط فونت زبان فعال preload شود).
- **تاریخ:** فارسی شمسی («۱۰ آذر ۱۴۰۵»)، انگلیسی میلادی («Dec 1, 2026»).
- **ترجمه‌ی UI:** فایل‌های `apps/web/app/locales/fa.json` و `en.json` با کلیدهای یکسان. یک تست/اسکریپت در CI کلیدهای جاافتاده بین دو فایل را گزارش کند و build را fail کند.
- **محتوای دیتابیس:** فیلدهای `*Fa` و `*En` (نام کشور، یادداشت ویزا، خلاصه‌ی تغییرات ماه، توضیحات شرکت). اگر ترجمه‌ی انگلیسی خالی بود، آن بخش در نسخه‌ی انگلیسی نمایش داده نشود (متن فارسی در صفحه‌ی انگلیسی نیاید).
- **اسپانسرها در نسخه‌ی انگلیسی:** شرکت با `descriptionEn` خالی هم نمایش داده شود (نام انگلیسی + لوگو + لینک)، ولی قیمت جایگاه در هر دو زبان یکی است (یک جایگاه = هر دو زبان).
- **مخاطب نسخه‌ی انگلیسی:** ایرانیان خارج از کشور، نسل دوم مهاجرها و جستجوهای انگلیسی گوگل («Iranian passport visa free countries») — یک کانال SEO کاملاً جدا.
- **سوییچ زبان:** کاربر را به همان صفحه در زبان دیگر می‌برد (`/fa/country/georgia` ↔ `/en/country/georgia`) و انتخاب در کوکی ذخیره شود.

---

## ۸. پلن درآمدزایی (جایگاه حامی)

### ۸.۱ محصول
- فقط برای کشورهای **قرمز** (نیاز به ویزا) و **آبی** (ویزای آنلاین). کشورهای سبز جایگاه ندارند.
- هر کشور حداکثر **۳ جایگاه** (قابل تنظیم): ۱ جایگاه **ویژه** (بالای پنل، لوگوی بزرگ) + ۲ جایگاه عادی.
- مدت: ۱، ۳، ۶ و ۱۲ ماه (تخفیف برای مدت بیشتر).
- **سطح‌بندی قیمت کشورها:**
  - Tier A (پرتقاضا): کشورهای شینگن، کانادا، انگلیس، آمریکا، استرالیا، ژاپن
  - Tier B: ترکیه‌ی اقامتی، امارات، چین، کره، روسیه و…
  - Tier C: بقیه
- قیمت‌ها از config/پنل ادمین تنظیم شوند، نه در کد. بعداً می‌شود مدل مزایده یا پرداخت به ازای کلیک اضافه کرد.

### ۸.۲ جریان شرکت
1. ثبت‌نام → تکمیل پروفایل + آپلود مجوز/مدارک
2. **تأیید دستی ادمین** (برای جلوگیری از کلاهبرداری — شهرت سایت به این وابسته است)
3. انتخاب کشور(ها) + جایگاه + مدت → دیدن جایگاه‌های آزاد و قیمت
4. پرداخت → جایگاه فعال می‌شود
5. داشبورد: نمایش، کلیک، CTR به تفکیک کشور؛ یادآوری ۷ روز قبل از اتمام
6. تمدید یا آزاد شدن خودکار جایگاه در پایان مدت (cron روزانه)

### ۸.۳ قوانین نمایش
- برچسب واضح «حامی» در فارسی و «Sponsored» در انگلیسی روی هر اسپانسر.
- لینک‌ها با `rel="sponsored noopener"` و از مسیر `/go/:id`.
- ترتیب: ویژه، سپس بر اساس position.
- شرکت معلق‌شده فوراً از همه‌ی کشورها حذف شود.
- راه گزارش تخلف شرکت برای کاربران.

### ۸.۴ پرداخت — تصمیم مهم
مشتری‌ها شرکت‌های ایرانی هستند و Stripe و PayPal برای ایران کار نمی‌کنند. گزینه‌ها:
1. **درگاه ایرانی** (زرین‌پال، زیبال، …) — نیازمند پذیرنده‌ی ایرانی و معمولاً نماد اعتماد (اینماد).
2. **پرداخت دستی (MVP):** کارت‌به‌کارت یا انتقال، رسید آپلود می‌شود، ادمین «پرداخت شد» می‌زند. **برای شروع پیشنهاد می‌شود.**
3. **کریپتو (USDT):** برای شرکت‌های خارج از ایران.

کد پرداخت را پشت یک interface `PaymentGateway` بنویس تا بعداً درگاه عوض شود.

> ⚠️ من وکیل نیستم: دریافت پول از شرکت‌های ایرانی و میزبانی یک سرویس تجاری برای کاربران ایرانی روی سرویس‌های آمریکایی (Vercel، GitHub، Stripe و…) ممکن است با محدودیت‌های تحریمی و قوانین آن سرویس‌ها برخورد کند. قبل از راه‌اندازی بخش پرداخت، با یک مشاور حقوقی مشورت کن. همچنین Vercel Hobby فقط برای استفاده‌ی غیرتجاری است؛ برای سایتی که درآمد دارد پلن Pro یا میزبان دیگری لازم است.

---

## ۹. میزبانی و دسترس‌پذیری از ایران
- کاربران داخل ایران با فیلترینگ و قطعی اینترنت بین‌الملل روبه‌رو می‌شوند. سایت باید از داخل ایران سریع باز شود.
- پیشنهاد: فرانت استاتیک (prerender) روی یک CDN که از ایران در دسترس است + بک‌اند روی VPS (مثلاً Hetzner در آلمان یا یک سرور در ترکیه). در صورت امکان، یک CDN ایرانی (مثل ابر آروان) جلوی سایت.
- هیچ وابستگی به Google Fonts / CDN خارجی در زمان اجرا نباشد: فونت Vazirmatn و GeoJSON به‌صورت self-host.
- داده‌ی `/api/visa/current` را هم به‌صورت فایل JSON استاتیک در build قرار بده تا اگر API در دسترس نبود، نقشه باز هم کار کند.

---

## ۱۰. ساختار پوشه‌ها

```
IRAN-PASS/
├─ CLAUDE.md                 # قوانین پروژه برای Claude Code
├─ PLAN.md                   # همین فایل
├─ pnpm-workspace.yaml
├─ .env.example
├─ docker-compose.yml        # postgres + redis برای توسعه
├─ apps/
│  ├─ web/                   # React + Vite + React Router v7
│  │  ├─ app/
│  │  │  ├─ routes/          # $lang/ (home, country.$slug, changes, for-agencies, agency.*), admin.*
│  │  │  ├─ locales/         # fa.json, en.json
│  │  │  ├─ i18n/            # i18next setup, useLocale, formatNumber, formatDate
│  │  │  ├─ components/
│  │  │  │  ├─ map/          # Globe3D.tsx, FlatMap.tsx, CountryPanel.tsx, Legend.tsx
│  │  │  │  ├─ motion/       # wrapperهای Motion، شمارنده‌ی anime.js، Lottie lazy
│  │  │  │  └─ ui/
│  │  │  ├─ lib/             # api client, jalali, colors
│  │  │  └─ styles/
│  │  └─ public/geo/         # countries-110m.json (self-hosted)
│  ├─ api/                   # Fastify
│  │  ├─ src/
│  │  │  ├─ routes/          # public, agency, admin, payments, internal
│  │  │  ├─ db/              # drizzle schema + migrations + seed
│  │  │  ├─ services/        # visaSync, diff, sponsorship, payments/
│  │  │  ├─ jobs/            # monthlySync, expireSponsorships
│  │  │  └─ plugins/         # auth, rate-limit, cors
│  │  └─ test/
│  └─ video/                 # Remotion: ویدیوی ماهانه‌ی تغییرات (فاز ۷)
├─ packages/
│  └─ shared/                # zod schemas, VisaStatus enum, visa-colors.ts, types
└─ .github/workflows/
   ├─ ci.yml
   └─ monthly-sync.yml
```

---

## ۱۱. فازبندی

| فاز | خروجی | معیار پذیرش |
|---|---|---|
| **۰. راه‌اندازی** | monorepo، lint، prettier، Tailwind، Vazirmatn + Inter، i18next، مسیرهای `/fa` و `/en`، docker-compose، CI | `pnpm dev` بالا می‌آید؛ `/fa` راست‌چین و `/en` چپ‌چین است و سوییچ زبان کار می‌کند |
| **۱. داده** | schema دیتابیس، seed کشورها با نام فارسی و انگلیسی، اسکریپت import از passport-index-data، اولین snapshot | `GET /api/visa/current` حدود ۱۹۹ کشور برمی‌گرداند؛ هر کشور نقشه iso2 معتبر دارد |
| **۲. نقشه** | نقشه‌ی دوبعدی d3 + کره‌ی سه‌بعدی + legend + پنل کشور + جستجو + فیلتر + نمای لیستی | همه‌ی کشورهای نقشه رنگ دارند (هیچ کشوری بی‌رنگ نماند)؛ موبایل روان |
| **۳. موشن و طراحی** | هیرو، شمارنده‌ها، انتقال صفحات، reduced-motion، تم تیره/روشن | Lighthouse موبایل: Performance ≥ 85، Accessibility ≥ 95 |
| **۴. SEO** | prerender صفحات کشور در هر دو زبان، hreflang، متا، sitemap.xml با alternateها، robots، schema، OG image هر کشور | همه‌ی صفحات کشور در هر دو زبان HTML کامل بدون JS دارند و hreflang دوطرفه درست است |
| **۵. آپدیت ماهانه** | job همگام‌سازی، diff، پنل ادمین snapshot، انتشار، صفحه‌ی تغییرات | یک تغییر ساختگی در CSV در پنل ادمین به‌صورت diff دیده می‌شود و پس از انتشار روی سایت می‌آید |
| **۶. درآمد** | ثبت‌نام شرکت، تأیید ادمین، خرید جایگاه، پرداخت دستی + interface درگاه، نمایش اسپانسر، ردیابی کلیک/نمایش، داشبورد شرکت، انقضای خودکار | چرخه‌ی کامل: ثبت‌نام ← تأیید ← خرید ← پرداخت ← نمایش ← گزارش ← انقضا تست end-to-end دارد |
| **۷. مارکتینگ** | ویدیوی ماهانه با Remotion (نسخه‌ی فارسی و انگلیسی)، پست خودکار به کانال تلگرام، GIF قابل اشتراک | با یک دستور، ویدیوی ۱۵ ثانیه‌ای عمودی از تغییرات ماه ساخته می‌شود |
| **۸. انتشار** | دیپلوی، دامنه، SSL، بکاپ دیتابیس، مانیتورینگ خطا، analytics حریم‌خصوصی‌محور | سایت از داخل ایران تست شده؛ بکاپ روزانه |

---

## ۱۲. پرامپت‌های آماده برای Claude Code

> هر فاز را در یک جلسه‌ی جدا اجرا کن. اول بگو PLAN.md و CLAUDE.md را بخواند.

**فاز ۰**
```
Read PLAN.md and CLAUDE.md. Implement Phase 0 only: set up the pnpm monorepo exactly as in section 10 (apps/web with React 19 + Vite + React Router v7 framework mode + Tailwind v4, apps/api with Fastify + TypeScript, packages/shared). Set up bilingual routing per PLAN.md section 7.5: /fa (rtl, Vazirmatn) and /en (ltr, Inter), i18next with fa.json and en.json, a language switcher that keeps the current page, root redirect by cookie then Accept-Language (default fa), and a CI check that fails on missing translation keys. Self-host both fonts. Add docker-compose with Postgres, .env.example, ESLint, Prettier, Vitest, and a GitHub Actions CI that runs lint, typecheck and tests. Do not build features from later phases. Commit locally when done; do not push.
```

**فاز ۱**
```
Implement Phase 1 from PLAN.md: the Drizzle schema in section 5, migrations, a seed of all countries with Persian and English names (i18n-iso-countries) and English slugs, and an importer service that downloads the tidy ISO-2 CSV from imorte/passport-index-data, filters Passport = IR, normalizes Requirement values to the VisaStatus enum (numbers mean VISA_FREE with maxStayDays), and creates a DRAFT snapshot. Add a script to publish the first snapshot. Implement GET /api/visa/current, /api/visa/:iso2 and /api/stats with a ?lang=fa|en parameter, zod validation and caching headers. Write unit tests for the normalizer and diff logic.
```

**فاز ۲**
```
Implement Phase 2 from PLAN.md: FlatMap (d3-geo + self-hosted world-atlas TopoJSON), Globe3D (react-globe.gl, lazy-loaded), Legend, CountryPanel (side panel on desktop, bottom sheet on mobile), search that matches both Persian and English country names in either UI language, status filter chips, and an accessible list view equivalent to the map. Colors come only from packages/shared/src/visa-colors.ts. Map ISO numeric ids to iso2 and log any unmatched features in dev. Default to FlatMap on low-end devices and when prefers-reduced-motion is set.
```

**فاز ۳**
```
Implement Phase 3 from PLAN.md section 3 and 7: use Motion for React for page transitions, panel animations, filter dimming and scroll reveals; anime.js v4 for stat counters and SVG stroke drawing; lazy-loaded Lottie icons. Dark space theme by default plus light theme. Horizontal motion must mirror between rtl and ltr. Use the frontend-design skill for visual direction. Respect prefers-reduced-motion everywhere. Keep the initial JS bundle under 200KB gzip excluding three.js and report the bundle size.
```

**فاز ۴**
```
Implement Phase 4: prerender /fa/country/:slug and /en/country/:slug for every country with localized title/description, bidirectional hreflang (fa, en, x-default=fa), per-language canonical URLs, BreadcrumbList and FAQPage JSON-LD, canonical URLs, sitemap.xml with xhtml:link alternates, robots.txt, and per-country, per-language OG images generated at build time. Verify pages render full content with JavaScript disabled.
```

**فاز ۵**
```
Implement Phase 5 from PLAN.md section 4.3: monthly sync job (POST /api/internal/sync protected by a token, called from .github/workflows/monthly-sync.yml), diff against the last published snapshot, conflict flagging between two sources, admin auth, /admin/snapshots review UI with before→after diff, inline editing of status/maxStayDays/notesFa/notesEn/sourceUrl (warn when notesEn is missing), and a Publish action that triggers a rebuild webhook and creates the /fa/changes/:period (Jalali) and /en/changes/:period (Gregorian) pages with summaryFa/summaryEn. Never auto-publish.
```

**فاز ۶**
```
Implement Phase 6 from PLAN.md section 8: agency registration and profile, document upload, admin verification, slot availability per country (max slots, featured slot, tiers A/B/C with prices from the database), order creation, a PaymentGateway interface with a ManualPaymentGateway implementation (receipt upload + admin mark-paid), sponsor display in CountryPanel and country pages with a "حامی" / "Sponsored" label and rel="sponsored noopener", bilingual agency profile and dashboard, /go/:id click tracking, batched impression tracking with hashed daily dedupe (no raw IPs), agency stats dashboard, and a daily job that expires sponsorships and sends 7-day renewal reminders. Add an end-to-end Playwright test for the full flow.
```

**فاز ۷**
```
Implement Phase 7: in apps/video create a Remotion composition (1080x1920, ~15s) with a lang prop: Persian RTL with Vazirmatn or English LTR with Inter, that animates this month's visa changes from the published snapshot JSON. Use the Remotion skill. Add a script to render it, and an optional Telegram bot post of the changes summary.
```

---

## ۱۳. ریسک‌ها و نکات
| ریسک | راه‌حل |
|---|---|
| داده‌ی اشتباه → گمراه کردن مسافر | تأیید دستی، لینک منبع رسمی، تاریخ تأیید، سلب مسئولیت، دکمه‌ی «گزارش اشتباه» |
| شرکت‌های کلاهبردار | تأیید مدارک، امکان گزارش، تعلیق فوری |
| تحریم‌ها و پرداخت | مشاوره‌ی حقوقی، پرداخت دستی در MVP، عدم وابستگی به Stripe |
| ترجمه‌ی ناقص یا ناهماهنگ دو زبان | چک کلیدها در CI، هشدار خالی بودن notesEn در پنل ادمین |
| کشورهای مورد اختلاف در نقشه (کوزوو، صحرای غربی، تایوان، فلسطین) | در TopoJSON بررسی شود که شناسه دارند؛ نام‌گذاری بی‌طرف |
| سنگینی three.js روی موبایل | lazy-load + نقشه‌ی دوبعدی پیش‌فرض روی دستگاه ضعیف |
| دسترسی کاربران ایرانی | self-host همه‌چیز، JSON استاتیک پشتیبان، CDN در دسترس از ایران |

---

## ۱۴. ایده‌های بعدی (بعد از MVP)
- مقایسه‌ی پاسپورت ایران با پاسپورت دوم (مثلاً ترکیه/گرجستان) برای افراد دوتابعیتی
- اعلان تلگرامی/ایمیلی وقتی وضعیت کشور دلخواه تغییر کرد
- راهنمای مدارک هر کشور (محتوای SEO طولانی)
- رتبه‌بندی و نظر کاربران درباره‌ی شرکت‌های ویزا
