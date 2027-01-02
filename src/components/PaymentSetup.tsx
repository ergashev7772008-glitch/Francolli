import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import type { Lang } from '../i18n/translations';

const messages: Record<string, [string, string]> = {
  setup: ['Firestore bazasiga ulanish ishlayapti. «Botni ulash» tugmasini bosing.', 'Связь с Firestore установлена. Нажмите «Подключить бота».'],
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
  render: ['Render javob bermadi. Bir daqiqadan so‘ng qayta urinib ko‘ring.', 'Render не отвечает. Повторите через минуту.'],
  firebase_email: ['Vercel’da FIREBASE_CLIENT_EMAIL ga Firebase JSON faylidagi client_email qiymatini kiriting. Saqlang va Redeploy tugmasini bosing.', 'Укажите client_email сервисного аккаунта в FIREBASE_CLIENT_EMAIL в Vercel.'],
  firebase_project: ['Vercel’da FIREBASE_PROJECT_ID ni tekshiring.', 'Проверьте FIREBASE_PROJECT_ID в Vercel.'],
  firebase_key: ['Vercel’da FIREBASE_PRIVATE_KEY ni tekshiring. JSON faylidagi private_key qiymatini to‘liq kiriting.', 'Проверьте FIREBASE_PRIVATE_KEY в Vercel. Скопируйте значение private_key из JSON целиком.'],
  firebase_account: ['Google xizmat hisobi kalitini qabul qilmadi. FIREBASE_CLIENT_EMAIL va FIREBASE_PRIVATE_KEY bitta faol kalit faylidan olinganini tekshiring.', 'Google отклонил ключ. Проверьте, что FIREBASE_CLIENT_EMAIL и FIREBASE_PRIVATE_KEY взяты из одного действующего файла.'],
  firebase_key_rejected: ['Google JSON faylidagi kalitni rad etdi. Firebase’da faol kalitni tekshiring. Zarur bo‘lsa yangi JSON yarating.', 'Google отклонил ключ из JSON. Проверьте, активен ли ключ в Firebase. При необходимости создайте новый JSON.'],
  firebase_key_pair: ['Google kalitni qabul qilmadi. Vercel’da Production uchun FIREBASE_PRIVATE_KEY maydoniga xizmat hisobining to‘liq JSON matnini joylang. Saqlang va Redeploy tugmasini bosing.', 'Google отклонил ключ. В Vercel для Production вставьте полный JSON сервисного аккаунта в FIREBASE_PRIVATE_KEY. Сохраните и нажмите Redeploy.'],
  firebase_identity: ['Google xizmat hisobini topa olmadi yoki hisob o‘chirilgan. Firebase’da Service accounts bo‘limini tekshiring.', 'Сервисный аккаунт не найден или отключён. Проверьте Service accounts в Firebase.'],
  firebase_time: ['Server vaqti Google talabiga mos kelmadi. Bir daqiqadan keyin takrorlang.', 'Проверьте время сервера и повторите через минуту.'],
  firebase_transport: ['Google kalitni qabul qildi. Firestore ulanishini serverda tekshirish kerak.', 'Google принял ключ. Требуется проверка соединения с Firestore на сервере.'],
  firebase_api: ['Google Cloud’da Cloud Firestore API ni yoqing.', 'Включите Cloud Firestore API в Google Cloud.'],
  firebase_access: ['Firebase xizmat hisobiga shu bazada Cloud Datastore User rolini bering. FIREBASE_PROJECT_ID ni tekshiring.', 'Проверьте FIREBASE_PROJECT_ID и роль Cloud Datastore User для сервисного аккаунта в этой базе.'],
  firebase_database: ['Firestore bazasi topilmadi. Vercel’dagi FIRESTORE_DATABASE_ID ni Firebase’dagi baza ID bilan solishtiring.', 'База не найдена. Сверьте FIRESTORE_DATABASE_ID в Vercel с ID базы в Firestore.'],
  firebase_quota: ['Firestore limiti tugagan. Firebase’da sarfni tekshiring.', 'Лимит Firestore исчерпан. Проверьте использование в Firebase.'],
  firebase_network: ['Firestore javob bermadi. Birozdan so‘ng qayta urinib ko‘ring.', 'Firestore не отвечает. Попробуйте позже.'],
  firebase_sdk: ['Serverda Firestore moduli yuklanmadi.', 'Сервер не загрузил модуль Firestore.'],
  telegram_token: ['Telegram tokenni qabul qilmadi. Vercel’da INFOPUL_BOT_TOKEN ni tekshiring.', 'Telegram отклонил токен. Проверьте INFOPUL_BOT_TOKEN в Vercel.'],
  telegram_settings: ['Telegram bot ruxsatlarini saqlamadi. BotFather’da biznes va botlararo aloqa sozlamalarini tekshiring.', 'Telegram отклонил настройки. Проверьте в BotFather бизнес-режим и связь с ботами.'],
  telegram_hook: ['Telegram saytga xabar yuborish manzilini qabul qilmadi.', 'Telegram отклонил адрес вебхука сайта.'],
  service: ['Xizmatga ulanib bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.', 'Не удалось подключиться. Повторите позже.'],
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
    setAccess('');
    if (action === 'connect') setLink('');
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
      if (data.error) {
        setLinked(false);
        return setState(data.error);
      }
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
      {!pending && ['firebase_email', 'firebase_key', 'firebase_account', 'firebase_key_rejected', 'firebase_key_pair', 'firebase_identity', 'firebase_project', 'firebase_database', 'token', 'telegram_token'].includes(state) &&
        <a href="https://vercel.com/janobai/francolli/settings/environment-variables" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-orange-800">
          {ru ? 'Настройки Vercel' : 'Vercel sozlamalarini ochish'} <ExternalLink size={16}/>
        </a>}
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
