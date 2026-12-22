# العقد بين الموديل والباك

## المدخلات (X): مصفوفة (n, 8) بالترتيب ده بالظبط
`yellow_pct, red_pct, blue_pct, salt_gL, alkali_gL, temp_C, time_min, liquor_ratio`
(نفس أعمدة `data/train.csv` ونفس الوحدات)

## المخرجات
- `predict(X)` -> (n, 3) = L, a, b
- `predict_with_uncertainty(X)` -> (mean (n,3), std (n,3))

## ممنوع كمدخلات للموديل
`fixation`, `L_km`, `a_km`, `b_km` (دي مش هتبقى معروفة / بتتحسب). `L_km/a_km/b_km` مسموحة
جوه الـ Hybrid فقط كـ Baseline داخلي (تتحسب من core، مش من الداتا وقت الـ inference).

## تسليم الموديل الحقيقي
1. صاحب الموديل يكتب class يرث `ForwardModel` في `models/hybrid.py`.
2. يحفظ الموديل في `models/v1/` مع `metadata.json`.
3. يضيف سطر في `models/registry.py` ( `if name == "hybrid": ...` ).
4. الباك يشغّله بـ `TEXTILE_MODEL=hybrid` من غير أي تعديل تاني.

## تشغيل الباك
`recommend(target_lab, model, available, max_delta_e, optimize_process)` -> قائمة `Recommendation`
(`optimization/search.py`). `to_dict()` جاهز للـ API.

## ملاحظة عن الـ Mock
`PhysicsOnlyModel` بيتجاهل أعمدة العملية (ملح، حرارة...) و uncertainty فيه رقم ثابت (1.5) للتجربة بس.

## واجهة الـ API (FastAPI)
| Endpoint | الوصف |
|---|---|
| `POST /api/predict` | `{recipe, process, target_hex}` -> `{hex, lab, uncertainty, target_lab, deltaE}` |
| `POST /api/recommend` | `{target_hex, process, max_delta_e, prices}` -> `{candidates, front, recommendations, target_lab}` |
| `POST /api/reach` | `{target_hex, process}` -> `{best_delta_e, closest_hex, closest_lab, recipe, target_lab}`: هل اللون المختار داخل مدى الصبغات؟ (بحث سريع ~0.5 ثانية) |
| `GET /api/model/info` | بطاقة الموديل والمقاييس الفعلية من `models/v1/metrics.json` |
| `GET /api/health` | حالة الباك والموديل |

`prices` بالدولار/كجم: `yellow, red, blue, salt, alkali`. `process`: `salt, alkali, temperature, time, liquorRatio`.
الفرونت لا يكلّم FastAPI مباشرة بل عبر Next `/api/*`.


## Auth والحالة والموديلات الجديدة
| Endpoint | الوصف |
|---|---|
| `POST /api/auth/register` / `login` | `{email, password(>=8), name}` -> JWT + user. الفرونت بيخزّن التوكن في **httpOnly cookie** مش في JS |
| `GET /api/auth/me` | المستخدم الحالي |
| `GET/PUT /api/state/{dyes|history}` | حالة المستخدم (JSON) محفوظة في SQLite، معزولة لكل مستخدم |
| `POST /api/fabric/predict` | `{stitch_length_mm10, yarn_count_ne, machine_diameter_in, fabric_diameter_in}` -> GSM (حقيقي) + سُمك (مصطنع) + تحذير نطاق |
| `GET /api/fabric/info` | المقاييس والنطاق |
| `POST /api/raman/classify` | `{intensities: [1651 رقم]}` -> لون الصبغة + أسبوع التعرض |
| `GET /api/raman/sample` / `info` | طيف تجريبي من بيانات الاختبار / المقاييس |

كل endpoints محمية بـ `Authorization: Bearer` ما عدا `/api/health` و`/api/model/info` و`/api/auth/*`.
