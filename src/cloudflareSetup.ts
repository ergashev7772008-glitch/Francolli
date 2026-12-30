// Use only fixed messages here. Configuration values must never appear in
// responses, including malformed values copied from a setup screen.
export function cloudflareStatus(account?: string, token?: string) {
  const id = !account
    ? "missing"
    : /^[a-f0-9]{32}$/i.test(account)
      ? "present"
      : "invalid";
  const key = !token ? "missing" : /[\s"']/.test(token) ? "invalid" : "present";
  return {
    id,
    key,
    configured: id === "present" && key === "present",
  } as const;
}

export function cloudflarePage(status: ReturnType<typeof cloudflareStatus>) {
  const row = (name: string, state: typeof status.id, hint: string) =>
    `<div><code>${name}</code><p>${state === "present" ? "Kiritilgan" : state === "missing" ? "Topilmadi" : hint}</p></div>`;
  return `<!doctype html><html lang="uz"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Francolli · Cloudflare</title>
<style>
body{margin:0;background:#faf7f2;color:#28211b;font:16px/1.5 system-ui}
main{max-width:32rem;margin:7vh auto;padding:0 22px}
small{letter-spacing:.18em}h1{font:32px Georgia}
div{padding:16px 0;border-top:1px solid #d5c9bc}
p{margin:5px 0}code{font-size:14px;overflow-wrap:anywhere}
a{display:inline-block;color:#fff;background:#30251f;padding:12px 18px;text-decoration:none;margin-top:1em}
</style>
<main><small>FRANCOLLI</small><h1>Cloudflare sozlamalari</h1>
${row("CLOUDFLARE_ACCOUNT_ID", status.id, "32 belgili Account ID’ni tekshiring.")}
${row("CLOUDFLARE_API_TOKEN", status.key, "Faqat tokenni kiriting. Bearer yoki curl buyrug‘ini qo‘shmang.")}
${
  status.configured
    ? '<p>Ikkala qiymat ham kiritilgan. Ruxsatni tekshirish uchun 3D manekenda bulutli AI’ni yoqing va «AI tasvir»ni bosing. Natijada «Cloudflare» yozuvi chiqishi kerak.</p><a href="/#try-on">Kiyinish xonasini ochish</a>'
    : '<p>Vercel’da Francolli loyihasini oching. Environment Variables bo‘limida nomlar va Production tanlovini tekshiring. Saqlagach, Deployments orqali Redeploy qiling.</p><p>Tokenni chatga yubormang.</p><a href="?check=cloudflare">Qayta tekshirish</a>'
}
</main></html>`;
}
