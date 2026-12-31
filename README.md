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

### Francolli va HUMO botlari o‘rtasidagi aloqa sinovi

1. Render’da `francolli` xizmatiga uzun noyob `ADMIN_PASSCODE` o‘rnating. Birinchi tashrifda yaratilgan admin kodi botni boshqarish uchun yetarli emas.
2. Vercel → francolli → Settings → Environment Variables → Production bo‘limiga `INFOPUL_BOT_TOKEN` nomi bilan @BotFather bergan @infopul_bot tokenini saqlang. Firebase Admin uchun .env.example dagi to‘rtta sozlama ham kerak. Sirlarni Git yoki chatga yubormang. Qayta joylang.
3. https://francolli.vercel.app/#admin → Do‘kon sozlamalari → Botni ulash. Server getMe bilan botni tekshiradi, avvaldan boshqa webhook bo‘lsa to‘xtaydi. Botlararo aloqani yoqadi va maxfiy sarlavha bilan webhook o‘rnatadi.
4. Shaxsiy havolani 5 daqiqa ichida o‘zingiz oching va Telegram’da Start tugmasini bosing. Havolani ulashmang. Firestore’dagi francolliPayments/owner hujjati faqat server uchun. Firestore rules ushbu yo‘lga mijoz kirishini taqiqlashi shart.
5. Holatni tekshirish → HUMO bilan aloqani sinash. Tugma @HUMOcardbot ga bir dona /start jo‘natadi. Ikki daqiqada ko‘pi bilan bitta so‘rov. Holatni qayta tekshiring.
6. Bu aloqa sinovi. Shaxsiy HUMO bildirishnomalariga ruxsat bermaydi. Javob matni saqlanmaydi. Chek, forward yoki xabar buyurtmani tasdiqlamaydi. Avtomatik yetkazishga o‘tish uchun bankdan aynan buyurtmaga tegishli, summasi, valyutasi, qabul qiluvchisi va takrorlanmas tranzaksiya raqami tekshiriladigan rasmiy to‘lov tasdig‘i kerak.

[Telegram Bot-to-Bot Communication](https://core.telegram.org/bots/features#bot-to-bot-communication) · [HUMO](https://humocard.uz/uz/contacts/)

Testlar uchun `node --import tsx --test payments.test.ts` ishga tushiring. Integratsiya testi faqat mahalliy Firestore emulyatorida `FIRESTORE_EMULATOR_HOST=127.0.0.1:8099` bilan ishlaydi va demo-francolli test loyihasini ishlatadi.
