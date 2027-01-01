import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import type { Lang } from '../i18n/translations';

const messages: Record<string, [string, string]> = {
  setup: ['Avval botni saytga ulang.', 'Сначала подключите бота к сайту.'],
  auth: ['Render’da ADMIN_PASSCODE ni sozlang va qayta kiring.', 'Задайте ADMIN_PASSCODE в Render и войдите снова.'],
  token: ['Vercel’da INFOPUL_BOT_TOKEN ni saqlang va qayta joylang.', 'Добавьте INFOPUL_BOT_TOKEN в Vercel и выполните повторное развёртывание.'],
  wrong_bot: ['Token @infopul_bot ga tegishli emas.', 'Токен другого бота. Нужен @infopul_bot.'],
  existing_hook: ['Bot boshqa saytga ulangan. Ulanish o‘zgartirilmadi.', 'Бот подключён к другому сайту. Подключение сохранено.'],
  pair: ['Telegram’da Start tugmasini bosing. Havola faqat siz uchun, 5 daqiqa amal qiladi. So‘ng holatni tekshiring.', 'Нажмите Start в Telegram. Личная ссылка действует 5 минут. Затем проверьте статус.'],
  linked: ['Sayt va @infopul_bot ulandi. HUMO bilan aloqani sinashingiz mumkin.', 'Сайт подключён к @infopul_bot. Можно проверить связь с HUMO.'],
  waiting: ['Sinov yuborildi. Ikki daqiqa ichida holatni tekshiring.', 'Запрос отправлен. Проверьте статус в течение двух минут.'],
  wait: ['Avval ulanish holatini tekshiring. Sinovlar oralig‘i 2 daqiqa.', 'Проверьте статус. Между запросами должно пройти 2 минуты.'],
  unanswered: ['HUMO javobi kelmadi. HUMO bilan bog‘lanib, botlararo aloqani aniqlashtiring.', 'Нет ответа от HUMO. Уточните у HUMO поддержку связи между ботами.'],
  received: ['HUMO botidan javob keldi. Karta kirimlarini aniqlash imkoniyati hali tasdiqlanmagan.', 'Бот HUMO ответил. Доступ к уведомлениям о зачислениях пока не подтверждён.'],
  telegram: ['Telegram so‘rovni qabul qilmadi. Token va ikkala botning aloqa ruxsatini tekshiring.', 'Telegram отклонил запрос. Проверьте токен и разрешения обоих ботов.'],
  service: ['Ulanib bo‘lmadi. Vercel’dagi Firebase sozlamalari va Render xizmatini tekshiring.', 'Проверьте настройки Firebase в Vercel и доступность Render.'],
};

export function PaymentSetup({ token, lang }: {token: string; lang: Lang}) {
  const ru = lang === 'ru';
  const [pending, setPending] = useState(false);
  const [state, setState] = useState('');
  const [link, setLink] = useState('');
  const [access, setAccess] = useState('');
  const [linked, setLinked] = useState(false);

  async function run(action: 'connect' | 'status' | 'probe') {
    setPending(true);
    try {
      const response = await fetch('/api/payments', {
        method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }), signal: AbortSignal.timeout(30000),
      });
      const data = await response.json();
      if (action === 'status' && !data.error && data.state !== 'setup' && data.state !== 'pair') {
        setAccess(data.creditFormat === 'unrecognized' && data.seen
          ? (ru ? 'Формат поступления не распознан. Проверьте RRN, сумму, карту и номер заказа.'
            : 'Kirim shakli tanilmadi. RRN, summa, karta oxiri va buyurtma kodini tekshiring.')
          : data.available
          ? (ru ? 'Сообщение HUMO получено. Приём чеков включён.' : 'HUMO xabari olindi. Chek qabul qilish yoqildi.')
          : data.seen ? (ru ? 'Настройте HUMO_LAST4 в Vercel.' : 'Vercel’da HUMO_LAST4 ni sozlang.')
          : data.business ? (ru ? 'Аккаунт подключён. Ожидается новое сообщение HUMO.' : 'Hisob ulandi. HUMO’dan yangi xabar kutilmoqda.')
          : (ru ? 'Подключите @infopul_bot в Telegram только к чату HUMO.' : 'Telegram sozlamalarida @infopul_bot ga faqat HUMO chatini ulang.'));
      } else setAccess('');
      if (data.error) return setState(data.error);
      if (!response.ok) throw new Error();
      const pairing = data.url && /^https:\/\/t\.me\/infopul_bot\?start=pair_[a-f0-9]{48}$/.test(data.url);
      const next = pairing ? 'pair' : data.linked ? 'linked' : data.state;
      setLink(pairing ? data.url : next === 'pair' ? link : '');
      setLinked(['linked', 'waiting', 'unanswered', 'received', 'telegram'].includes(next));
      setState(next);
    } catch {
      setState('service');
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mt-6 max-w-3xl border border-stone-200 bg-white p-5 sm:p-6">
      <h2 className="font-display text-xl text-stone-950">@infopul_bot · HUMO</h2>
      <p className="mt-2 text-sm text-stone-700">
        {ru ? 'Для чеков нужен доступ только к чату @HUMOcardbot.' : 'Chekni tekshirish uchun faqat @HUMOcardbot chatiga ruxsat bering.'}
      </p>
      <div className="mt-4 flex flex-wrap gap-2 text-sm">
        <button type="button" disabled={pending} className="min-h-11 bg-stone-950 px-4 text-white disabled:opacity-50" onClick={() => run('connect')}>
          {ru ? 'Подключить бота' : 'Botni ulash'}
        </button>
        <button type="button" disabled={pending} className="min-h-11 border border-stone-300 px-4 disabled:opacity-50" onClick={() => run('status')}>
          {ru ? 'Проверить статус' : 'Holatni tekshirish'}
        </button>
      </div>
      <p role="status" className="mt-3 text-sm leading-6 text-stone-800">
        {pending ? (ru ? 'Проверяем…' : 'Tekshirilmoqda…') : access || (state && (messages[state] || messages.service)[ru ? 1 : 0])}
      </p>
      {link && <a href={link} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 font-semibold text-orange-800">
        {ru ? 'Открыть Telegram' : 'Telegramni ochish'} <ExternalLink size={16}/>
      </a>}
      {linked && <div className="mt-4 border-t border-stone-200 pt-4">
        <p className="mb-3 text-sm text-stone-600">{ru ? 'Бот отправит команду /start боту @HUMOcardbot.' : 'Bot @HUMOcardbot ga bir marta /start buyrug‘ini yuboradi.'}</p>
        <button type="button" disabled={pending} className="min-h-11 border border-stone-400 px-4 text-sm disabled:opacity-50" onClick={() => run('probe')}>
          {ru ? 'Проверить связь с HUMO' : 'HUMO bilan aloqani sinash'}
        </button>
      </div>}
    </section>
  );
}
