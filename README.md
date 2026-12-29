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

Open `/#try-on` or choose **Kiyinish xonasi** from the menu. Photo and mannequin try-on work without API keys. For camera access, use HTTPS or localhost. A browser that cannot open a live camera can use the native camera file picker. Use a front-facing, fully clothed photo, arms relaxed and shoes visible. The first use downloads the model and WebAssembly from the storefront. Inference runs in a worker. The client uses 33 landmarks to fit the selected product photos. This is a visual approximation and does not predict sizing. Flat, front-facing product shots against white or transparent backgrounds work best. The local mannequin preview uses the front view. Drag the 3D model for other angles.

Device mode keeps photos in memory in the tab. The camera stream stops on capture, cancel or exit. Only a customer who enables cloud processing and starts a try-on sends the photo and selected garments to the server. The function does not persist image data and returns private, non-cacheable responses. Configured providers may process the images under their own terms.

### Optional cloud rendering on Vercel

Use **Project → Settings → Environment Variables** with the Production scope, then redeploy. Never use a VITE_ prefix for secrets. Keep account-level spending disabled when using free allowances. A small balance by itself does not distinguish a grant from purchased credit.

1. To enable Cloudflare Workers AI, set `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` on a [Workers Free account](https://developers.cloudflare.com/workers-ai/platform/pricing/). The token needs Workers AI access for that account. The adapter uses FLUX.2 Klein 4B, Klein 9B and Dev with up to four image inputs. A Workers Paid account can incur usage charges.
2. To enable OpenRouter, set `OPENROUTER_API_KEY`. Only explicitly free image-to-image models are eligible. If none are listed the adapter sends no photo to OpenRouter.
3. Vercel AI Gateway uses the project's existing identity and shared credit check. Project access and model eligibility are required. A model-specific limit advances to another eligible model. Exhausted accounts, unavailable services and missing credentials advance to the next configured service, then the on-device engine. Content refusals stop the request. `FRANCOLLI_AI_DISABLED=1` disables server processing.

Run `npm run lint`, `node --import tsx --test fitRouter.test.ts` and `npm run build`. The serverless cloud endpoint is intended for Vercel. The Express development server supports local fitting.

The bundled [MediaPipe Pose Landmarker Lite](https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite) uses the [Google float16 v1 bundle](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task) under Apache-2.0. See `public/models/NOTICE.txt` and `LICENSE.txt`.
