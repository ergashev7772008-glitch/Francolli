import { Compass, Copy } from 'lucide-react';
import { useState } from 'react';
import { safariAdmin } from '../adminBrowser';
import type { Lang } from '../i18n/translations';

export function AdminSafari({ lang, onContinue }: { lang: Lang; onContinue: () => void }) {
  const ru = lang === 'ru';
  const [copy, setCopy] = useState<'ready' | 'done' | 'manual'>('ready');
  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(safariAdmin);
      setCopy('done');
    } catch {
      setCopy('manual');
    }
  }
  return (
    <div className="space-y-3 text-sm leading-5 text-stone-700">
      <a href={'x-safari-' + safariAdmin}
        className="flex min-h-12 items-center justify-center gap-2 bg-[#141413] px-3 font-medium text-white">
        <Compass size={19} aria-hidden="true" />
        {ru ? 'Открыть в Safari' : 'Safari’da ochish'}
      </a>
      <p>{ru
        ? 'Если кнопка не сработала, нажмите значок компаса внизу справа или скопируйте ссылку в Safari.'
        : 'Tugma ishlamasa, pastdagi o‘ng burchakda kompas belgisini bosing yoki havolani Safari’ga ko‘chiring.'}</p>
      <button type="button" onClick={copyAddress}
        className="flex min-h-11 w-full items-center justify-center gap-2 border border-stone-300 px-2">
        <Copy size={16} aria-hidden="true" />
        <span aria-live="polite">{copy === 'done'
          ? (ru ? 'Скопировано. Вставьте в Safari' : 'Nusxalandi. Safari’ga qo‘ying')
          : (ru ? 'Скопировать ссылку' : 'Havolani nusxalash')}</span>
      </button>
      {copy === 'manual' && <input readOnly value={safariAdmin} onFocus={e => e.currentTarget.select()}
        aria-label={ru ? 'Ссылка для Safari' : 'Safari uchun havola'}
        className="min-h-11 w-full border border-stone-300 px-2 text-base" />}
      <button type="button" onClick={onContinue}
        className="min-h-11 w-full font-medium text-stone-950 underline underline-offset-4">
        {ru ? 'Я уже в Safari. Войти через Google' : 'Safari’daman, Google orqali kirish'}
      </button>
    </div>
  );
}
