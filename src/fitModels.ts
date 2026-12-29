// Eligible for the included Vercel allowance when the team is on the free tier.
// These are metered models. Never retry on a different provider automatically.
export const allowance = [
  ["bfl/flux-2-pro", "FLUX.2 Pro"],
  ["bfl/flux-2-max", "FLUX.2 Max"],
  ["bfl/flux-2-flex", "FLUX.2 Flex"],
  ["bfl/flux-2-klein-4b", "FLUX.2 Klein 4B"],
  ["bfl/flux-2-klein-9b", "FLUX.2 Klein 9B"],
  ["bytedance/seedream-4.0", "Seedream 4.0"],
  ["bytedance/seedream-4.5", "Seedream 4.5"],
  ["bytedance/seedream-5.0-lite", "Seedream 5.0 Lite"],
  ["bytedance/seedream-5.0-pro", "Seedream 5.0 Pro"],
  ["klingai/kling-image-4.0", "Kling Image 4.0"],
  ["microsoft/mai-image-2.7", "MAI Image 2.7"],
  ["microsoft/mai-image-2.7-flash", "MAI Image 2.7 Flash"],
  ["microsoft/mai-image-2.6-flash", "MAI Image 2.6 Flash"],
];
export const premium = [
  ["google/gemini-3.1-flash-image", "Nano Banana 2"],
  ["google/gemini-3-pro-image", "Nano Banana Pro"],
  ["google/gemini-3.1-flash-lite-image", "Nano Banana 2 Lite"],
  ["google/gemini-2.5-flash-image", "Nano Banana"],
  ["openai/gpt-image-2", "OpenAI GPT Image 2"],
  ["openai/gpt-image-2.5-flare", "OpenAI GPT Image 2.5 Flare"],
  ["openai/gpt-image-2.5-sunburst", "OpenAI GPT Image 2.5 Sunburst"],
];
export const models = [...allowance, ...premium];
