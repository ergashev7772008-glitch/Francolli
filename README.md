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

Open `/#try-on` or choose **Kiyinish xonasi** from the menu. Use HTTPS or localhost for camera access. Choose a front-facing, fully clothed photo with the shoes visible. The 3D mannequin can be rotated before capturing the selected angle. Product photos work best against a neutral background. The result is an approximation and does not predict sizing.

Both modes call the same cloud-only endpoint. Selecting a photo or changing clothes does not send a try-on request. **Kiyib ko‘rish** submits the photo. In the 3D room, **AI bilan moslash** sends a full-body render at the chosen angle and the selected catalog images. The default front view uses a pre-rendered Cloudflare portrait of the formal outfit. Rotation returns to live geometry. Up to eight generated mannequin views are reused in page memory by clothing, color, measurements and angle. Configured services may process these images under their own terms. The function does not store them and returns non-cacheable responses. The camera stream stops on capture, cancellation or exit.

### Cloud rendering on Vercel

Use **Project → Settings → Environment Variables** with the Production scope, then redeploy. Never use a VITE_ prefix for secrets. Keep account-level spending disabled when using free allowances. A small balance by itself does not distinguish a grant from purchased credit.

1. To enable Cloudflare Workers AI, set `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` on a [Workers Free account](https://developers.cloudflare.com/workers-ai/platform/pricing/). The token needs Workers AI access for that account. The adapter uses FLUX.2 Klein 4B, Klein 9B and Dev with up to four image inputs. A Workers Paid account can incur usage charges.
2. To enable OpenRouter, set `OPENROUTER_API_KEY`. Only explicitly free image-to-image models are eligible. If none are listed the adapter sends no photo to OpenRouter.
3. Vercel AI Gateway uses the project's existing identity and shared credit check. Project access and model eligibility are required. A model-specific limit advances to another eligible model. Exhausted accounts, unavailable services and missing credentials advance to the next configured cloud service. If all are unavailable the customer can retry without reselecting clothes. Content refusals stop the request. `FRANCOLLI_AI_DISABLED=1` disables server processing.

Run `npm run lint`, `node --import tsx --test fitRouter.test.ts` and `npm run build`. The serverless cloud endpoint is intended for Vercel. The 3D viewer works independently in local development.
