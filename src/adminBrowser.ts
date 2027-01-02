// SFSafariViewController can send the same UA as Safari but cannot always
// return a Google popup to its opener. Offer a browser handoff on both.
export function offerSafari(ua: string, touchPoints: number, search: string) {
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1);
  if (!ios || /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua)) return false;
  const embedded = !/Safari\//i.test(ua) || /FBAN|FBAV|Instagram|Telegram|GSA\/|ChatGPT/i.test(ua);
  return embedded || new URLSearchParams(search).get('login') !== 'safari';
}

// Never carry an existing query string, credentials or a return URL across apps.
export const safariAdmin = 'https://francolli.vercel.app/?login=safari#admin';
