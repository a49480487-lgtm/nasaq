# Textile Color Intelligence

نظام لصناعة النسيج: اقتراح تركيبة صبغات للون المطلوب، وتوقع وزن وسُمك القماش المحبوك، وتصنيف أطياف رامان للأقمشة المصبوغة.

```
frontend/ (Next.js)  --/api/*-->  api/ (FastAPI + SQLite)  -->  src/textile_color/ (الموديلات)
```

## التشغيل السريع (على جهازك، من غير Docker)

المطلوب: Python 3.10+ وNode.js 20.9+.

```bash
# 1) الباك (مرة واحدة للتجهيز)
python -m venv venv && source venv/bin/activate        # ويندوز: venv\Scripts\activate
make setup            # أو: pip install -e ".[dev,api]" && python scripts/train_all.py   (حوالي دقيقة)
pytest -q             # لازم كل الاختبارات تنجح

# 2) تيرمينال 1: الباك
uvicorn api.main:app --reload --port 8000

# 3) تيرمينال 2: الفرونت
cd frontend
cp .env.local.example .env.local
npm install
npm run dev           # http://localhost:3000
```

افتح `http://localhost:3000` ← **Create an account** ← سجّل ← هتلاقي كل الصفحات.

لتشغيله المرات الجاية: تيرمينالين بس (`uvicorn ...` و`npm run dev`)، من غير تدريب تاني.

### Docker (لسه ما اتجرّبش)
```bash
cp .env.example .env      # غيّر JWT_SECRET لقيمة عشوائية طويلة
docker compose up --build   # http://localhost:3000
```

## الصفحات
| الصفحة | بتعمل إيه |
|---|---|
| Color Recommendation | اختيار اللون (لوحة + ألوان جاهزة + ألوانك) ← 3 تركيبات (أدق / متوازنة / أرخص) + Pareto + مؤشر "Dye gamut" |
| Dyes & Prices | الصبغات والأسعار (محفوظة في حسابك) |
| History | سجل التوصيات المحفوظة (محفوظ في حسابك) |
| Fabric Properties | الوزن GSM والسُّمك من طول الغرزة وعدد الخيط وأقطار الماكينة والقماش |
| Raman Analysis | تصنيف طيف رامان: لون الصبغة وأسبوع التعرض |
| Model Information | مقاييس موديل الألوان وحدوده |
| Dashboard | بطاقات من سجلك + رسوم **تجريبية** (معلّمة) |

## إيه الحقيقي وإيه المصطنع (مهم)
| الجزء | الحالة |
|---|---|
| أطياف الصبغات Yellow/Red/Blue (Levafix CA على قطن) | **معايَرة على قياسات حقيقية** (PolyU): 15 صبغة مفردة، واختبار على 3 خلطات حقيقية (متوسط ΔE00 ≈ 2.2) |
| تأثير الملح والقلوي والحرارة والزمن على اللون | **مصطنع** (وكل مقاييس Model Information) |
| وزن القماش GSM | **داتا حقيقية** (24,590 تسجيل سنجر جيرسي قطن) |
| **سُمك القماش** | **مصطنع** (معادلة كثافة، مفيش قياس سُمك في الداتا). اتعمل علامة في الواجهة |
| تصنيف رامان | **داتا حقيقية** (1200 طيف). الدقة: لون الصبغة ≈ 80%، أسبوع التعرض ≈ 65% |
| الأقمشة | قطن سنجر جيرسي بس. باقي الأقمشة محتاجة داتا (انظر `docs/` ورقة الطلب) |

## الأمان
- كلمات المرور بـ scrypt، والتوكن JWT في **httpOnly cookie** (الجافاسكريبت ما بيشوفوش).
- بيانات كل مستخدم معزولة (الصبغات والسجل).
- أول تشغيل بيولّد مفتاح JWT في `data/.jwt_secret`. في أي نشر حقيقي حدّد `JWT_SECRET` بنفسك.

## الهيكل
| المسار | المحتوى |
|---|---|
| `src/textile_color/core` | لون (Lab, ΔE2000) + Kubelka-Munk بأطياف معايَرة |
| `src/textile_color/models` | موديل اللون Hybrid (فيزياء + XGBoost) |
| `src/textile_color/optimization` | البحث والتكلفة وPareto |
| `src/textile_color/fabric` | موديلات GSM والسُّمك (قيود اتجاه فيزيائية) |
| `src/textile_color/raman` | مصنّفات رامان |
| `api/` | FastAPI: Auth وحالة المستخدم وكل الـ endpoints |
| `frontend/` | الواجهة |
| `scripts/` | التدريب، وتحضير الداتا، ومعايرة PolyU |
| `data/` | الداتا (قماش، رامان، PolyU الحقيقية، داتا اللون المصطنعة) |
| `docs/architecture.md` | شكل الـ API |

## لو حصلت مشكلة
| الظاهر | الحل |
|---|---|
| "Backend unavailable" / نقطة حمراء | شغّل `uvicorn` في تيرمينال |
| "...not trained" | `python scripts/train_all.py` |
| `ModuleNotFoundError: textile_color` | فعّل الـ venv و`pip install -e ".[dev,api]"` |
| الصفحة بترجعك لـ /login | الجلسة انتهت (7 أيام) أو الباك اتغيّر مفتاحه، سجّل دخول تاني |
| `npm run build` بيفشل على الخطوط | محتاج نت (Google Fonts) وقت الـ build |

## حدود معروفة
- الصبغات التلاتة بس مدى ألوانها محدود: 3 من 8 ألوان عملاء بس ممكنة (الكحلي والبورجندي خارج المدى).
- عدم اليقين في موديل اللون مش مُعاير (تغطية ±2σ ≈ 58%).
- الواجهة اتفحصت أنواعها وصفحاتها وAPI، لكن **ماجُرّبتش في متصفح بالماوس**.
