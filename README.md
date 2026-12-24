# StorePilot

StorePilot | In-browser retail analytics and CSV sales dashboard

ديمو عربي وإنجليزي لتحليل ملفات مبيعات مجهولة محليًا. كل بيانات البداية افتراضية. الأسعار قبل الضريبة والشحن. دون حساب، مع حفظ اختياري للتقارير المجمعة.

## أين يفيد خفض التكلفة

بطاقة الصفحة الأولى ترتب المنتجات حسب الربح المكتسب من خفض متوسط تكلفة القطعة بنسبة من 1 إلى 30%. الافتراض مكتوب في البطاقة: الوحدات والسعر والخصم ثابتة في الفترة المختارة، ولا يوجد توقع للطلب. التكلفة المقترحة تُقرّب إلى أقرب هللة، والربح يُحسب منها، فيطابق المحاكي الذي يفتحه السطر. المنتج الذي تنقصه تكلفة لا يدخل الترتيب ويظهر عدده.

المقارنة بالفترة السابقة: ارتفاع التكلفة لا يظهر أبدًا كخبر جيد. تغير الهامش بالنقاط المئوية لا بالنسبة.

## الملفات المستوردة

- الملفات القديمة ذات 17 عمودًا بعناوينها الأصلية تُقرأ بالمسار السابق نفسه دون تغيير.
- غيرها يكفيه التاريخ والمنتج والكمية وسعر الوحدة، بعناوين عربية أو إنجليزية. العنوان غير المعروف يُربط يدويًا قبل الاستيراد. عمود «الإجمالي» لا يُقرأ كسعر وحدة.
- التكلفة اختيارية. غيابها يُبقي الربح والهامش غير معروفين ولا يُحسبان بتكلفة صفر.
- القيم الافتراضية: متجر واحد، الرياض، SAR قابلة للتغيير، مهلة 7 أيام، أمان صفر. تظهر الافتراضات قبل التأكيد. الصفحة التي ينقصها عمود تقول ذلك بدل أن تحسب بأصفار.
- لم يُختبر ملف تصدير حقيقي من سلة أو زد، لذلك لا ندّعي دعمهما.

بعد البناء شغّل `node qa/cost-focus.mjs`. يتحقق من البطاقة والمحاكي والاستيراد البسيط والربط اليدوي ولوحة الحفظ بالعربية والإنجليزية عند 1440 و390.

## Quick start

Node.js 24 and npm

```sh
npm ci
npm test
npm run build
npm run dev
```

Open the local URL printed by the development server. The production build is in `dist/`.

Browser analytics work locally. Use sample data only. The optional workspace toolbar requires the API and its database for cloud operations.

[Asset credits and licensing](ASSETS.md)

## التقارير الاختيارية

حدّد المتجر والفترة، ثم افتح الحفظ السحابي واختر «حفظ الآن» ثم «نعم، احفظ» داخل اللوحة نفسها. بعدها اختر ملخص المبيعات أو المخزون أو التقريرين. اختيارك الجديد يستبدل السابق. عند الاستعادة افتح «تقارير مستعادة» أسفل أدوات الفترة. هذه لقطة مستقلة ولا تستبدل ملفك أو حركات المخزون. إعادة ضبط التجربة من لوحة الحفظ تحذف النسخة السحابية ولقطة التقارير المستعادة من الجهاز فقط.

## StorePilot projection

- The report picker appears after the toolbar confirmation. Cancel dismisses it without a PUT. Only selected sections, the source class, a fixed currency code and the number of days cross the boundary. Selection uses the current store and date range or highlighted day, independent of search and product filters.
- Uploaded CSV files, including manually uploaded copies of the demo, stay in IndexedDB. The import projection sends store-level numeric totals only. No names, keys, order references, file names, dates, raw rows, simulated values or device storage are sent. Sales totals include paid distinct orders, retained units, returns, net sales and nullable cost. Stock totals include product count, base units, count short and units suggested. Narrow selections can still reveal business totals.
- For the built-in demo, the browser groups paid orders into seven-day buckets starting at the selection boundary. Positional product aggregates link the weekly buckets to stock inputs. The server validates counts, sums sales and costs, computes gross profit, margin, average order value and unit return rate, and derives replenishment per demo product from net demand over lead time plus safety stock less source stock, rounded up with a zero floor. For local imports this last calculation runs on the device. Stock excludes receipts, adjustments, pending supply and simulations. Amounts use minor currency units. Unknown costs keep profit and margin unavailable.
- server/domain.ts replaces the projection on each explicit save. Demo plus both reports populates all seven tables. Unselected sections and private product/order detail tables for imports remain empty. State contains only computed report summaries and safe context. Limits are 512 KiB for input and state separately and 2,500 projected rows combined. Restore validates the snapshot before storing it at storepilot:restored-report:v1. Deleting only the cloud copy leaves a restored local snapshot intact.
- Run npm test, npm run build and node --experimental-strip-types --test qa/domain-cloud.test.mjs with Node 24. The fixture is synthetic and has no database or browser dependencies.

## Guest workspace API

الحفظ السحابي اختياري لكل متصفح. استخدم بيانات تجريبية فقط. الحفظ والاستعادة والحذف تتم من زر السحابة. مسح ملفات تعريف الارتباط يفقدك الوصول للنسخة المحفوظة.

The local UI works offline after loading. A manual save sends a validated snapshot to a Node Vercel Function. No sign-in is required. The server uses Zod, Drizzle and PostgreSQL. A random HttpOnly cookie identifies this browser for 30 days of inactivity. Only its scoped hash is stored in the database. Restore explicitly before editing a copy from another tab. A version conflict preserves the local changes and rejects the write.

1. Use Node 24 and run `npm ci`. In a disposable local PostgreSQL database run `db/schema.sql` once as an administrator. Set the generated application role's password separately using psql's `\password`.
2. Set `DATABASE_URL` in the server process environment with that restricted role. Use a loopback host for local tests. Never expose the URL through a Vite variable.
3. Run `npm test`, `npm run build`, `npm run test:api` and `npm run preview:api`. The standard front-end dev server alone does not serve the API. Integration tests require a disposable local database.
4. Deploy with the normal build command and a sensitive `DATABASE_URL` pointing to Supabase's transaction pooler on port 6543. Schedule `db/expire.sql` hourly as the migration owner. The build generates the server bundle outside the static site.

The endpoint at `/api/workspace` requires the header `X-Workspace: 1`. GET reads the snapshot. PUT and DELETE require same-origin JSON and a matching version. Writes replace the snapshot and its domain rows in one transaction under row-level security. Limits include 512 KiB input, 2,500 projected rows and 40 writes per IP per minute. Only use sample data.


## اختبار قرارات التوريد محليًا

من المخزون افتح «اختبار التوريد» أو اختر الاختبار على سطر الصنف. لا يُنشئ هذا المسار أمر شراء، ولا يؤثّر على المخزون أو التقارير المحفوظة سحابيًا.

- في `/coverage` اختر آخر يوم حساب وفترة 7 أو 14 أو 30 يومًا. أي سطر للمتجر يثبت وجود اليوم، حتى إذا كان الطلب ملغًى. يوم بلا سطر للمتجر مجهول. يوم مرصود بلا مبيعات صافية للصنف يساوي صفرًا. وجود سطر لا يضمن أن المصدر أرسل كل الطلبات.
- في `/impact` راجع الاقتراح أولًا ثم ثبّت الحساب لكشف المبيعات التالية. تعديل الفترة أو القطع يعيد التجربة إلى مرحلة الاقتراح. الرصيد والأمان والمهلة افتراضات ثابتة من الملف. لا تدخل حركات المخزون المحلية أو الوارد أو التكلفة في الاقتراح. نحسب صافي الوحدات حتى القطع شاملًا، ونضرب المتوسط اليومي في المهلة. نضيف الأمان ونطرح الرصيد ثم نقرّب لأعلى بحد أدنى صفر. الكمية المناظرة تستخدم صافي المبيعات المرصودة من اليوم التالي بطول المهلة نفسها. الفرق هو الاقتراح ناقص الكمية المناظرة. لا يمكن استنتاج الطلب المفقود أو تاريخ المرتجع، لذلك يُنسب المرتجع إلى يوم البيع وتُستبعد السطور الملغاة.
- في `/impact/history` يقارن متوسط الفرق المطلق الأصناف المؤهلة المشتركة عند تاريخ قطع واحد فقط. التجربة تخص كل الأصناف المؤهلة عند القطع. تُفصل التجارب في IndexedDB حسب الإصدار وبصمة البيانات والمتجر والعملة. إعادة فتح تجربة تحسبها من المصدر المطابق. النسخ ينتج تجربة مستقلة بنفس الإعدادات. التراجع لآخر تغيير داخل الشاشة، ومسح البيانات المحلية الكامل يمسح السجل أيضًا. حفظ الضيف اليدوي من شاشة القياس أو جودة التغطية يخص مجاميع فترة الحساب الظاهرة للمتجر الحالي فقط. لا يُتاح من سجل التجارب أو عند نقص أيام الحساب. الرابط المباشر للعينة يحفظ اختيار المتجر، أما فتح رابط ملف مستورد دون سياق محلي فيطلب تحديد المتجر.

جرّب عينة الرياض عند 25 نوفمبر 2026. في AUR-101 يعطي حساب 14 يومًا اقتراح 24 وحدة مقابل 19 وحدة مناظرة للمرصود، وفارقًا قدره 5 وحدات. عند تغيير الفترة إلى 7 أيام يصير الاقتراح 25 والفرق 6.

بعد البناء شغّل `node qa/historical.mjs` على منفذ 5720 المتاح. يتحقق من فتح رابط دبي في تبويب جديد، والرجوع للرياض، وتثبيت الحساب ومقارنة التجارب بعد النسخ وعزل تواريخ القطع. يستورد العينة ويراقب طلب الحفظ اليدوي محليًا عبر استجابة اختبار معزولة.
