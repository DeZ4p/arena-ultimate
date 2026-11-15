# 🚀 راهنمای کامل گذاشتن Arena Ultimate روی گیت‌هاب

این راهنما برای کسی نوشته شده که **هیچ‌وقت با گیت کار نکرده**. سه روش داریم؛ **روش ۱ را انتخاب کن** (نه نصب چیزی لازم دارد، نه خط فرمان).

---

## ۰) قبل از هر چیز: یک حساب گیت‌هاب بساز

1. برو به **https://github.com/signup**
2. ایمیل → رمز → نام کاربری (این نام در آدرس مخزن تو می‌آید، مثلاً `ali-dev`)
3. ایمیلت را تأیید کن
4. **نام کاربری‌ات را یادداشت کن** — به آن نیاز داریم

---

## ۱) ساخت مخزن (Repository)

1. بالا-راست، روی **+** → **New repository**
2. پر کن:
   | فیلد | مقدار |
   |---|---|
   | **Repository name** | `arena-ultimate` |
   | **Description** | `One draggable toolbar for arena.ai — 20 tools, zero freezes` |
   | **Public / Private** | **Public** (رایگان و برای همه قابل نصب) |
   | **Add a README file** | ❌ **تیک نزن** |
   | **Add .gitignore** | ❌ **None** |
   | **Choose a license** | ❌ **None** |
3. **Create repository**

> ⚠️ مهم: README و .gitignore و LICENSE را تیک نزن، چون ما از قبل همه‌شان را داریم. اگر تیک بزنی، بعداً باید فایل‌ها را ادغام کنی.

---

## ۲) روش ۱ — آپلود با مرورگر (ساده‌ترین، پیشنهادی)

### ۲.۱ فایل زیپ را بگیر
از این پنجره، فایل **`arena-ultimate-repo.zip`** را دانلود کن (کنار همین فایل در پنل فایل‌ها است).

### ۲.۲ زیپ را باز کن
روی زیپ راست‌کلیک → **Extract All** → یک پوشه به نام `arena-ultimate` می‌گیری که داخلش این‌هاست:

```
.github   CHANGELOG.md  README.md    build.sh   package.json   src
.gitignore CHANGELOG.md  README.fa.md CONTRIBUTING.md LICENSE
demo      docs        release       scripts    test   SECURITY.md
```

### ۲.۳ آپلود
1. در صفحهٔ مخزن خالی، روی لینک **“uploading an existing file”** کلیک کن
   (یا آدرس `https://github.com/YOUR-USERNAME/arena-ultimate/upload/main`)
2. **همهٔ فایل‌ها و پوشه‌ها را با هم انتخاب کن** (Ctrl+A داخل پوشه) و داخل کادر آپلود **بکش و رها کن**
   - پوشه‌ها هم با درگ کردن آپلود می‌شوند — گیت‌هاب ساختار را حفظ می‌کند
   - اگر مرورگر اذیت کرد، دو دسته آپلود کن: اول فایل‌های ریشه، بعد پوشه‌ها
3. پایین صفحه، در **Commit changes** بنویس:
   `feat: Arena Ultimate v1.4.2`
4. **Commit changes** را بزن

> ✅ همین. مخزن تو حالا کامل است.

**بررسی موفقیت:** در صفحهٔ اصلی مخزن باید README با بنر و بج‌ها دیده شود و تب **Actions** یک CI سبز نشان بدهد (۱–۲ دقیقه بعد از اولین commit).

---

## ۳) روش ۲ — GitHub Desktop (اگر می‌خواهی بعداً راحت آپدیت کنی)

1. **https://desktop.github.com** → دانلود و نصب
2. File → **Clone repository** → تب **GitHub.com** → مخزنی که ساختی (`YOUR-USER/arena-ultimate`) → Clone
3. پوشهٔ مخزن روی کامپیوترت باز می‌شود. محتویات زیپ را **داخل** آن کپی کن (روی فایل‌های موجود جایگزین کن)
4. در GitHub Desktop: خلاصه بنویس `feat: v1.4.2` → **Commit to main** → **Push origin**

---

## ۴) روش ۳ — خط فرمان (Git)

اگر Git نصب داری (https://git-scm.com/downloads):

```bash
cd مسیر/پوشهٔ/arena-ultimate
git init
git branch -M main
git add -A
git commit -m "feat: Arena Ultimate v1.4.2"
git remote add origin https://github.com/YOUR-USERNAME/arena-ultimate.git
git push -u origin main
```

بار اول، گیت‌هاب یک **Personal Access Token** می‌خواهد:
GitHub → Settings → Developer settings → Personal access tokens → **Tokens (classic)** → Generate new token → scope: **repo** → توکن را به‌جای رمز بزن.

---

## ۵) 🔗 آدرس آپدیت خودکار (قدم حیاتی — بدون این، تامپرمونکی آپدیت نمی‌شود)

فایل‌ها یک جای خالی دارند: `__OWNER__`. باید با نام کاربری تو عوض شود.

### راه الف — به من بگو (ساده‌ترین)
در چت بنویس: **«نام کاربری گیت‌هابی من X است»** → من همهٔ فایل‌ها را با نام تو بازتولید می‌کنم و زیپ تازه را می‌دهم.

### راه ب — خودت با Node (اگر روی کامپیوترت Node داری)
```bash
node scripts/set-remote.js --owner=YOUR-USERNAME --repo=arena-ultimate
npm run build
git add -A && git commit -m "chore: point update urls at my repo" && git push
```

### راه ج — با ویرایشگر گیت‌هاب (بدون نصب چیزی)
این ۴ فایل را باز کن و `__OWNER__` را با نام کاربری‌ات جایگزین کن (آیکون ✏️ ویرایش → Commit):

| فایل | چه چیزی دارد |
|---|---|
| `src/01-header.js` | `@namespace`, `@homepageURL`, `@supportURL`, `@updateURL`, `@downloadURL` |
| `README.md` | لینک نصب raw و بج‌ها |
| `README.fa.md` | همان |
| `package.json` | `repository`, `bugs`, `homepage` |

سپس **حتماً** فایل نهایی را دوباره بساز (Actions خودش این کار را نمی‌کند):
```bash
npm run build && git add release && git commit -m "build: regenerate" && git push
```
> اگر Node نداری: همان `release/Arena-Ultimate.user.js` قدیمی کار می‌کند، فقط `@updateURL` داخلش باید درست باشد. ساده‌تر: از من بخواه بازتولید کند.

---

## ۶) 📦 ساخت Release (لینک نصب پایدار)

1. مخزن → **Releases** → **Draft a new release**
2. **Choose a tag** → تایپ کن `v1.4.2` → **Create new tag**
3. عنوان: `Arena Ultimate v1.4.2`
4. توضیحات: از `CHANGELOG.md` کپی کن
5. **Attach binaries**: فایل `release/Arena-Ultimate.user.js` را بکش و رها کن
6. **Publish release**

حالا لینک نصب پایدار این می‌شود (همیشه آخرین نسخه):

```
https://github.com/YOUR-USERNAME/arena-ultimate/releases/latest/download/Arena-Ultimate.user.js
```

و لینک همیشه-به‌روز از شاخهٔ main:

```
https://raw.githubusercontent.com/YOUR-USERNAME/arena-ultimate/main/release/Arena-Ultimate.user.js
```

هر کدام را در مرورگر باز کنی، تامپرمونکی صفحهٔ نصب نشان می‌دهد. **این را در دیسکورد/تلگرام/توییتر به اشتراک بگذار.**

---

## ۷) 🌐 دموی زنده با GitHub Pages (اختیاری، ۳۰ ثانیه)

1. مخزن → **Settings** → سایدبار **Pages**
2. Source: **Deploy from a branch** → Branch: **main** → Folder: **/ (root)** → **Save**
3. یک دقیقه صبر کن. آدرس دمو:

```
https://YOUR-USERNAME.github.io/arena-ultimate/demo/Arena-Ultimate-Demo.html
```

---

## ۸) 🔄 از این به بعد چطور آپدیت کنم؟

هر بار نسخهٔ تازه‌ای گرفت:

1. فایل‌های تغییرکرده را در گیت‌هاب آپلود کن (Add file → Upload files) یا با Desktop push کن
   - حداقل: `src/*` + `release/Arena-Ultimate.user.js`
2. **شمارهٔ نسخه را بالا ببر** — در `src/01-header.js` هر دو `@version` و `const VERSION`
   > بدون تغییر نسخه، تامپرمونکی آپدیت را نمی‌بیند!
3. یک **Release** تازه با همان فایل بساز

از من بخواهی، هر بار باندل کامل + زیپ آماده را تحویل می‌دهم.

---

## ۹) 🧯 عیب‌یابی

| مشکل | راه‌حل |
|---|---|
| **Actions قرمز شد** | روی اجرا کلیک کن → لاگ کدام مرحله را نشان می‌دهد. رایج‌ترین: نیاز به `npm install` (که در CI هست) یا تست fail (لاگ دقیق می‌گوید کدام assertion) |
| **README خالی/بدون بنر** | فایل `docs/banner.svg` آپلود نشده. آن را جدا آپلود کن |
| **پوشهٔ `src` آپلود نشد** | GitHub Web هر بار محدودیت تعداد فایل دارد؛ پوشه را جدا آپلود کن |
| **`push` رد می‌شود (403)** | توکن/رمز اشتباه است. Remote را چک کن: `git remote -v` |
| **تامپرمونکی آپدیت نمی‌کند** | `@updateURL` را در نسخهٔ نصب‌شده چک کن (Tampermonkey → Script → Edit). باید آدرس مخزن **تو** باشد |
| **صفحهٔ نصب باز نمی‌شود** | مخزن باید **Public** باشد |
| **node_modules آپلود شد** | پاکش کن؛ `.gitignore` جلوی دفعهٔ بعد را می‌گیرد |

---

## ۱۰) ✅ چک‌لیست نهایی

- [ ] حساب گیت‌هاب ساخته شد
- [ ] مخزن `arena-ultimate` ساخته شد (**بدون** README/license اولیه)
- [ ] همهٔ فایل‌ها آپلود شدند (۴۳ فایل)
- [ ] `__OWNER__` با نام کاربری عوض شد
- [ ] `release/Arena-Ultimate.user.js` دوباره ساخته شد (build)
- [ ] Actions سبز است ✅
- [ ] Release با تگ `v1.4.2` و فایل ضمیمه ساخته شد
- [ ] لینک نصب را در یک مرورگر دیگر تست کردی

---

## ۱۱) 🎁 چیزهایی که از قبل آماده شده

| فایل | کار |
|---|---|
| `README.md` | صفحهٔ اصلی انگلیسی (استاندارد گیت‌هاب) |
| `README.fa.md` | نسخهٔ فارسی با لینک سوییچ در بالای هر دو |
| `LICENSE` | MIT — آزاد برای استفاده و تغییر |
| `CHANGELOG.md` | تاریخ کامل نسخه‌ها از ۱.۰.۰ تا ۱.۴.۲ |
| `CONTRIBUTING.md` | پنج قانون سخت پروژه (برای مشارکت‌کننده‌ها) |
| `SECURITY.md` | سند حریم خصوصی: صفر درخواست شبکه، صفر تلمتری |
| `docs/ARCHITECTURE.md` | نقشهٔ کامل معماری برای دِوِلوپرها |
| `docs/banner.svg` | بنر برداری تم گیت‌هاب |
| `.github/workflows/ci.yml` | تست خودکار روی Node 18/20/22 در هر push |
| `.github/ISSUE_TEMPLATE/` | فرم گزارش باگ با درخواست `health()` |
| `package.json` | اسکریپت‌های `npm run build` / `npm test` |
| `test/run-all.js` | اجرای هر ۹ سوئیت با یک جدول خلاصه |

---

<div align="center"><sub>هر جا گیر کردی، همان پیام خطا را بفرست — قدم‌به‌قدم با هم حلش می‌کنیم.</sub></div>
