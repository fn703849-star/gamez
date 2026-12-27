# GameZ — خطوات التشغيل

## 1) قاعدة البيانات (Supabase الجديد)
1. SQL Editor > New query > الصق محتوى `supabase/schema.sql` كاملاً > Run (مرة واحدة).
2. Authentication > URL Configuration: ضع رابط موقعك في Netlify في **Site URL** وفي **Redirect URLs**.
3. البريد: خدمة البريد المدمجة في Supabase ترسل فقط إلى أعضاء فريق المشروع وبعدد قليل جداً في الساعة.
   - للتشغيل الحقيقي: Authentication > SMTP Settings واربط خدمة بريد (Custom SMTP).
   - للتجربة فقط: أوقف **Confirm email** (عندها يمكن التسجيل بأي عنوان @gmail.com دون التحقق من ملكيته).

## 2) متغيرات Netlify (Site configuration > Environment variables)
- `LIVEKIT_URL` (يبدأ بـ wss://)
- `LIVEKIT_API_KEY`
- `LIVEKIT_API_SECRET`

إن كانت أسماؤها عندك مختلفة، أضفها بهذه الأسماء. مفاتيح Supabase موجودة داخل الكود (عامة) ولا تحتاج متغيرات.

## 3) النشر
ارفع المجلد إلى GitHub ثم اربطه بـ Netlify (أو استخدم `netlify deploy --build --prod`).
لا تستخدم السحب والإفلات لمجلد الملفات، لأنه لا يثبّت المكتبات ولا يشغّل دالة الصوت.
my name is walid
i love you
