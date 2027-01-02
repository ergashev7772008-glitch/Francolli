<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/48d66810-c971-4e2d-9fb0-33561946dd9c

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Francolli virtual fitting room

Open `/#try-on` or choose **Kiyinish xonasi** from the menu. Slide the rack, drag with a mouse or use the arrow keys to browse. Select one piece per category. The mannequin faces forward. Changing height or weight updates a local studio preview. A ruler shows the selected height, while body width varies with the chosen measurements. The **AI bilan moslash** button sends that same preview image to the cloud without the ruler or numeric measurements. The result is a visual approximation and does not predict sizing.

The optional guide shows a formal outfit as an example. The rack starts with only the customer’s actual picks. Select one or more pieces, then press **AI bilan moslash**. Only this action submits a new outfit. The mannequin uses a neutral studio portrait, relative body proportions and catalog photos. The page reuses up to eight cloud-generated mannequin portraits by clothing, color and measurements. Browsing costs no AI requests. A failed request leaves the selection intact for retry.

For **Mening suratim**, choose a front-facing, fully clothed photo with shoes visible. Camera capture requires HTTPS or localhost. The camera stream stops on capture, cancellation or exit. The photo stays on the device until the customer presses **AI bilan moslash**. Configured services may process these images under their own terms. The function does not store them and returns non-cacheable responses.

The rack uses a single lazy-loaded WebGL canvas for visible garments. Native scrolling and CSS transforms keep it usable on slower devices or when WebGL is unavailable. Reduced motion settings disable the spring effects. To refresh the bundled display textures after updating studio photos, run `node scripts/prepare-rack.cjs` with `sharp` available and commit the resulting `public/assets/rack` files and `src/rackTextures.json`. The build uses these checked-in assets. AI requests use the original catalog sources. Every selected product has a separate reference image. The provider accepts three references alongside the portrait. For four to six pieces, the server dresses the subject in two passes. Belts are fitted with the trousers and the second pass keeps the waistband intact. This uses two cloud edits per outfit. If a step fails, the customer can retry with their selections intact.

### Cloud rendering on Vercel

Use **Project → Settings → Environment Variables** with the Production scope, then redeploy. Never use a VITE_ prefix for secrets. Keep account-level spending disabled when using free allowances. A small balance by itself does not distinguish a grant from purchased credit.

1. To enable Cloudflare Workers AI, set `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` on a [Workers Free account](https://developers.cloudflare.com/workers-ai/platform/pricing/). The token needs Workers AI access for that account. The adapter uses FLUX.2 Klein 4B, Klein 9B and Dev with up to four image inputs. A Workers Paid account can incur usage charges.
2. To enable OpenRouter, set `OPENROUTER_API_KEY`. Only explicitly free image-to-image models are eligible. If none are listed the adapter sends no photo to OpenRouter.
3. Vercel AI Gateway uses the project's existing identity and shared credit check. Project access and model eligibility are required. A model-specific limit advances to another eligible model. Exhausted accounts, unavailable services and missing credentials advance to the next configured cloud service. If all are unavailable the customer can retry without reselecting clothes. Content refusals stop the request. `FRANCOLLI_AI_DISABLED=1` disables server processing.

Run `npm run lint`, `node --import tsx --test departments.test.ts fitRouter.test.ts rack.test.ts` and `npm run build`. The serverless cloud endpoint is intended for Vercel. The 3D rack works independently in local development.

### Admin panelga qayta kirish

Render’da `ADMIN_PASSCODE` o‘rnatilgan bo‘lsa, shaxsiy telefonda `/#admin` sahifasida «Bu qurilmada 30 kun eslab qolish»ni belgilang. Odatda belgi o‘chiq. «Do‘kon oynasiga qaytish» kirishni saqlaydi. «Chiqish» shu brauzerdagi kirish cookie-faylini o‘chiradi. Umumiy qurilmalarda bu imkoniyatni yoqmang.

Brauzer parolni sayt xotirasiga saqlamaydi. Server 30 kunlik `HttpOnly`, `Secure`, `SameSite=Strict` cookie-faylini faqat `/api/admin/session` uchun beradi. U HTTPS orqali ishlaydi. Vaqtinchalik API tokeni sahifa xotirasida ko‘pi bilan 12 soat turadi. Telefon yo‘qolsa, Render’da `ADMIN_PASSCODE` ni yangilang va xizmatni qayta ishga tushiring. Avvalgi qurilmalardagi kirishlar bekor bo‘ladi.

### Google hisobini bir marta bog‘lash

1. [Google Auth Platform](https://console.cloud.google.com/auth/clients) sahifasida Francolli loyihasini tanlang. Agar Google so‘rasa, ilova nomi va aloqa manzilini kiriting. Ilova External va Testing holatida bo‘lsa, egasining hisobini Audience → Test users bo‘limiga qo‘shing.
2. Clients → Create client → Web application. Authorized JavaScript origins bo‘limiga `https://francolli.vercel.app` kiriting. Ilova Google Identity Services tugmasidan foydalanadi. Faqat ommaviy Client ID kerak. Client Secret yoki xizmat hisobi kalitini bu maydonga kiritmang.
3. `https://francolli.vercel.app/#admin` sahifasida admin kodi bilan kiring. Saqlangan qurilma orqali avtomatik kirgan bo‘lsangiz, birinchi ulash uchun «Chiqish»ni bosing va kod bilan kiring. 30 daqiqa ichida «Do‘kon sozlamalari» → «Google orqali kirish» bo‘limiga Client ID ni kiriting va «Hisobni tanlash» orqali do‘kon egasining hisobini tasdiqlang.
4. Keyingi kirishlarda shu Google hisobini tanlang. Admin kodi zaxira kirish usuli bo‘lib qoladi. «Chiqish» qurilma sessiyasini yopadi, hisob bog‘lanishini saqlaydi.

iPhone’da ilova ichidagi brauzer Google oynasidan saytga qaytmasa, [kirish sahifasida](https://francolli.vercel.app/?login=iphone#admin) «Safari’da ochish»ni bosing. Tugma ishlamasa, «Havolani nusxalash» orqali manzilni Safari’ga qo‘ying. Safari allaqachon ochiq bo‘lsa, «Safari’daman, Google orqali kirish»ni tanlang. [Admin kodi bilan kirish](https://francolli.vercel.app/?login=code#admin) Google tugmasini kutmasdan kod maydonini ochadi. Bu havolalar faqat kirish oynasini tanlaydi.

Google tasdiqlagach, panel toza sahifada ochiladi. «30 kun eslab qolish» o‘chirilgan bo‘lsa, server yangi sahifaga o‘tish uchun 90 soniyalik bir martalik HttpOnly cookie beradi. Sessiya ochilganda yoki «Chiqish» bosilganda u bekor qilinadi. URL va brauzerning localStorage xotirasiga kirish tokeni yozilmaydi.

Render bir martalik so‘rovni brauzerga bog‘laydi. Vercel Google imzosini, ilova identifikatorini, amal qilish vaqtini, tasdiqlangan hisobni va so‘rov mosligini tekshiradi. Firestore ichidagi `francolliAdmin/google` hujjatida faqat Client ID, hisobning Google identifikatori va ulanish vaqti saqlanadi. Ushbu hujjatga mijozlar to‘g‘ridan-to‘g‘ri kira olmasligi kerak. Standart production qoidalarini saqlang.

Google hisobiga kirishni yo‘qotsangiz, Firebase Console ichida faqat `francolliAdmin/google` hujjatini o‘chiring va Render’da `ADMIN_PASSCODE` ni yangilab qayta ishga tushiring. So‘ng yangi hisobni ulang. Faqat kodni almashtirish Google hisobini uzmaydi.

### HUMO cheki va @infopul_bot

1. Render → francolli → Environment bo‘limida uzun noyob `ADMIN_PASSCODE` o‘rnating. Saytda birinchi tashrifchi yaratgan parol to‘lov sozlamalarini boshqara olmaydi.
2. Vercel → francolli → Settings → Environment Variables → Production bo‘limida `INFOPUL_BOT_TOKEN` ga BotFather bergan tokenni saqlang. Firebase Admin uchun xizmat hisobining JSON faylidan `project_id` ni `FIREBASE_PROJECT_ID` ga, `client_email` ni `FIREBASE_CLIENT_EMAIL` ga va `private_key` ni `FIREBASE_PRIVATE_KEY` ga kiriting. `FIRESTORE_DATABASE_ID` ga mavjud Firestore bazasining aniq ID sini yozing. Agar `FIREBASE_PRIVATE_KEY` ga xizmat hisobining to‘liq JSON fayli kiritilsa, server email va kalitni shu fayldan oladi. `FIREBASE_PROJECT_ID` berilgan bo‘lsa, server aynan shu loyihaga ulanadi. Firestore qoidalari `francolliPayments`, `francolliTransfers`, `francolliBotSessions`, `francolliUsedEvidence` kolleksiyalarini mijozlarga yopishi shart. Repozitoriydagi firestore.rules buni standart cheklov bilan ta’minlaydi. Sirlarni chatga yoki Git’ga yubormang. Redeploy qiling.
3. Sayt faqat @infopul_bot bilan ishlaydi. Vercel Production joylashuvida `scripts/connect-infopul.ts` bot nomini tekshiradi va InfoPul xabarlarini himoyalangan `/api/payments?telegram=1` manziliga yo‘naltiradi. Preview va mahalliy yig‘ishda bu qadam o‘tkazib yuboriladi. Boshqa saytning webhook manzili, Telegram chatlariga berilgan ruxsatlar va do‘kon egasi o‘zgartirilmaydi.
4. [Admin panel](https://francolli.vercel.app/#admin) → Do‘kon sozlamalari → «InfoPul’ni saytga ulash» tugmasini bosing. Birinchi marta bog‘lashda shaxsiy havolani 5 daqiqa ichida HUMO xabarlari keladigan Telegram hisobida oching va Start bosing. Saytga qayting. Bu qadam Telegram hisobini do‘konga bog‘laydi. Avval berilgan HUMO chatiga ruxsatni qaytadan sozlash talab qilinmaydi.
5. @infopul_bot · HUMO bo‘limida pul tushadigan kartaning oxirgi 4 raqamini saqlang. «O‘chirish» yangi karta to‘lovlarini to‘xtatadi. Vercel’da `HUMO_LAST4` belgilangan bo‘lsa, u ustun turadi. «Holatni tekshirish» Telegram orqali xabar yetkazish sozlamasini tekshiradi. Yangi buyurtma ochishdan oldin sayt InfoPul ulanishini tekshiradi. Agar ruxsat avvalroq berilgan bo‘lsa, InfoPul birinchi yangi HUMO xabaridagi ulanishni Telegram’ning `getBusinessConnection` usuli orqali tekshiradi. Faqat bog‘langan hisobdagi faol ulanish va @HUMOcardbot shaxsiy chatidan kelgan asl kirim xabari qabul qilinadi. Boshqa hisobdan kelgan va yo‘naltirilgan xabarlar rad etiladi.
6. Xaridor savatdan «Karta orqali to‘lov» usulini tanlaydi. «To‘lov qilish» tugmasi InfoPul’ni ochadi. Start bosilganda buyurtma birinchi shaxsiy hisobga bog‘lanadi. Bot summa, qabul qiluvchi va nusxalanadigan karta raqamini ko‘rsatadi. O‘tkazma izohiga kod yozish shart emas. Holatni /status orqali ko‘rish mumkin. Chekni Telegram rasmi qilib yuborish kerak. Havola 24 soat amal qiladi. Bir buyurtmaga 5 ta rasm, bir hisobga soatiga 12 ta tekshiruv. `/api/orders` va Firestore’dagi `orders` faqat naqd buyurtmalar uchun.
7. Tesseract serverda rasmni o‘qiydi. Telegramdagi rasm Telegram saqlash qoidalariga bo‘ysunadi. Sayt surat, karta to‘liq raqami va HUMO xabar matnini saqlamaydi. Firestore’da buyurtma, bog‘langan Telegram ID va takrorlanishni aniqlash uchun sana, daqiqa, summa va karta oxiridan tuzilgan kalit, mavjud bo‘lsa RRN hamda rasm identifikatorining xeshlari saqlanadi. Havola muddati tugashi buyurtma bazadan o‘chirilganini bildirmaydi.

Rekvizitlar serverdagi bot tokeniga bog‘langan libsodium sealed box orqali himoyalangan. Token yoki qabul qiluvchi almashsa, Vercel Production’da server uchun maxfiy `HUMO_RECIPIENT_JSON` qiymatini `{"card":"<16 raqam>","holder":"<ism familiya>"}` shaklida kiriting. Yangi tokenni admin panel orqali qayta ulang. Karta oxiri sozlama bilan mos kelmasa, to‘lov yopiladi. Karta ma’lumotlarini ommaviy fayllarda yoki VITE_ o‘zgaruvchilarida saqlamang.

HUMOCARD kirim xabari namunasi (raqamlar o‘zgartirilgan)

```
🎉 To'ldirish
➕ 75.000,00 UZS
📍 PAYNET P2P HUM2HUM>T
💳 HUMOCARD *0123
🕓 10:20 20.12.2026
💰 125.000,00 UZS
```

«To‘ldirish» xabarida faqat ➕ satridagi summa olinadi. 💰 satridagi balans hisobga olinmaydi.

Chekda ham summa, qabul qiluvchining karta oxiri, sana va vaqt bo‘lishi kerak. O‘zbekiston vaqti bo‘yicha bir xil daqiqa tekshiriladi. Kirim belgisi yoki musbat summa (+) zarur. Kod va RRN talab qilinmaydi. InfoPul ikkala xabar mos kelgach, buyurtmani bir marta tasdiqlaydi. Sayt natijani avtomatik ko‘rsatadi. Faqat chek yoki faqat bank xabari bilan, shuningdek bir nechta buyurtma mos kelsa, tasdiqlash amalga oshmaydi. Admin → Buyurtmalar → Yangilash orqali ko‘ring. Kuryerga avtomatik so‘rov yuborilmaydi. Format mos bo‘lmasa, takroriy to‘lov so‘ramang. Karta to‘lovini qo‘lda tasdiqlash yo‘li yo‘q. Bu bankning rasmiy merchant API tasdig‘i o‘rnini bosmaydi.

[Telegram Secretary Mode](https://core.telegram.org/bots/features#business-bots) · [HUMO](https://humocard.uz/uz/contacts/)

Testlar uchun `node --import tsx --test payments.test.ts` ishga tushiring. Integratsiya testlari mahalliy Firestore emulyatorida `FIRESTORE_EMULATOR_HOST=127.0.0.1:8099` bilan ishlaydi va demo-francolli test loyihasini ishlatadi.
