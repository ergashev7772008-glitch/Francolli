import { useCallback, useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import type { Lang } from '../i18n/translations';

const messages: Record<string, [string, string]> = {
  setup: ['Firestore bazasiga ulanish ishlayapti. «Botni ulash» tugmasini bosing.', 'Связь с Firestore установлена. Нажмите «Подключить бота».'],
  auth: ['Admin sessiyasini tasdiqlab bo‘lmadi. Sahifani yangilab, Google orqali qayta kiring.', 'Не удалось подтвердить сеанс администратора. Обновите страницу и войдите через Google.'],
  hook_check: ['Telegram xabarlarni saytga yetkazishini tekshirib bo‘lmadi.', 'Не удалось проверить доставку сообщений из Telegram.'],
  owner_read: ['Firestore’dan bot ulanishini o‘qib bo‘lmadi. Holatni qayta tekshiring.', 'Не удалось прочитать настройки бота из Firestore. Проверьте статус ещё раз.'],
  timeout: ['Sayt o‘z vaqtida javob bermadi. Holatni qayta tekshiring.', 'Сайт не ответил вовремя. Проверьте статус ещё раз.'],
  offline: ['Sayt bilan aloqa uzildi. Internetni tekshiring va qayta urining.', 'Связь с сайтом прервалась. Проверьте интернет и повторите.'],
  response: ['Saytdan kutilmagan javob keldi. Sahifani yangilang.', 'Сайт вернул неожиданный ответ. Обновите страницу.'],
  action: ['Sahifa eskirgan. Uni yangilang.', 'Обновите страницу, чтобы получить новую версию.'],
  production: ['Admin panelni francolli.vercel.app saytida oching.', 'Откройте админку на francolli.vercel.app.'],
  token: ['Vercel’da INFOPUL_BOT_TOKEN ni saqlang va qayta joylang.', 'Добавьте INFOPUL_BOT_TOKEN в Vercel и выполните повторное развёртывание.'],
  wrong_bot: ['Token @infopul_bot ga tegishli emas.', 'Токен другого бота. Нужен @infopul_bot.'],
  existing_hook: ['Bot boshqa saytga ulangan. Ulanish o‘zgartirilmadi.', 'Бот подключён к другому сайту. Подключение сохранено.'],
  pair: ['Telegram’da Start tugmasini bosing. Havola faqat siz uchun, 5 daqiqa amal qiladi. So‘ng holatni tekshiring.', 'Нажмите Start в Telegram. Личная ссылка действует 5 минут. Затем проверьте статус.'],
  linked: ['Bot do‘konga ulangan. «Holatni tekshirish» tugmasini bosing.', 'Бот привязан к магазину. Нажмите «Проверить статус».'],
  hook_missing: ['Saytga xabar yetkazish sozlamalari to‘liq emas. «Botni ulash» tugmasini bosing.', 'Доставка сообщений не настроена. Нажмите «Подключить бота».'],
  delivery_pending: ['Telegram xabarlarni saytga yetkaza olmadi. Bir daqiqadan so‘ng holatni yana tekshiring.', 'Telegram не смог доставить сообщения. Проверьте статус через минуту.'],
  automation: ['Bot do‘konga ulangan. Telegram → Настройки → Изм. → Автоматизация чатов bo‘limida @infopul_bot uchun faqat @HUMOcardbot chatini tanlab, saqlang. Ikkala botni ham bitta Telegram hisobida oching.', 'Бот привязан к магазину. В настройках Telegram выберите Изм. → Автоматизация чатов. Дайте @infopul_bot доступ только к @HUMOcardbot и сохраните. Используйте один аккаунт для обоих ботов.'],
  waiting: ['Telegram hisobi ulangan. HUMO’dan yangi matnli javob kutilmoqda. HUMO menyusidan ma’lumot beruvchi tugmani bosing. Javob kelgach, holatni yana tekshiring. Pul o‘tkazish shart emas.', 'Аккаунт Telegram подключён. Нажмите информационную кнопку в меню HUMO. После нового текстового ответа проверьте статус ещё раз. Перевод не нужен.'],
  seen: ['HUMO xabari keldi. Kirim formati hali tekshirilmadi. Avtomatik tasdiqlash uchun kirimda summa, karta oxiri, RRN va FRC- buyurtma kodi bo‘lishi kerak.', 'Сообщение HUMO получено. Формат зачисления ещё не проверен. Для подтверждения нужны сумма, последние цифры карты, RRN и код заказа FRC-.'],
  format: ['HUMO xabari keldi. Kirim formatini tanib bo‘lmadi. Summa, karta oxiri, RRN va FRC- buyurtma kodi borligini tekshiring.', 'Сообщение HUMO получено. Формат зачисления не распознан. Проверьте сумму, последние цифры карты, RRN и код заказа FRC-.'],
  card: ['Kirim formati tanildi. Vercel’da HUMO_LAST4 ni sozlang va qayta joylang.', 'Формат зачисления распознан. Укажите HUMO_LAST4 в Vercel и повторите развёртывание.'],
  ready: ['HUMO kirim formati tanildi. Chek qabul qilish yoqildi.', 'Формат зачисления HUMO распознан. Приём чеков включён.'],
  telegram: ['Telegram so‘rovni rad etdi. Birozdan so‘ng qayta urinib ko‘ring.', 'Telegram отклонил запрос. Повторите позже.'],
  telegram_network: ['Telegram javob bermadi. Holatni qayta tekshiring.', 'Telegram не отвечает. Проверьте статус ещё раз.'],
  telegram_busy: ['Telegram vaqtincha band. Bir daqiqadan keyin qayta urinib ko‘ring.', 'Telegram временно недоступен. Повторите через минуту.'],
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

  const [warning, setWarning] = useState('');
  const [httpCode, setHttpCode] = useState<number>();
  const [saved, setSaved] = useState(false);
  const run = useCallback(async (action: 'connect' | 'status', initial?: AbortSignal) => {
    setPending(true);
    setWarning('');
    setHttpCode(undefined);
    setSaved(false);
    if (action === 'connect') setLink('');
    try {
      const request = async (savedOnly: boolean) => {
        const response = await fetch('/api/payments', {
          method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, savedOnly }), signal: AbortSignal.timeout(35000), cache: 'no-store',
        });
        const data = await response.json().catch(() => null);
        if (data?.error && Object.hasOwn(messages, data.error)) return { error: data.error };
        if (!response.ok || !data || data.error) {
          const error = [401,403].includes(response.status) ? 'auth' :
            response.status === 504 ? 'timeout' : 'response';
          return { error, code: response.status };
        }
        return data;
      };
      const fetchResult = async (savedOnly: boolean) => request(savedOnly).catch(error =>
        ({error: error?.name === 'TimeoutError' ? 'timeout' : 'offline'}));
      let data = await fetchResult(!!initial);
      if (initial?.aborted) return;
      if (action === 'status' && ['service','render','timeout','offline','response','firebase_network','owner_read'].includes(data.error)) {
        // One read-only retry. Never repeat a pairing request.
        const retry = await fetchResult(true);
        if (initial?.aborted) return;
        if (!retry.error) data = {...retry, warning: 'hook_check'};
        else data = retry;
      }
      if (data.error) {
        setHttpCode(data.code);
        return setState(data.error);
      }
      if (action === 'status' && data.state === 'linked') {
        setLink('');
        setWarning(data.warning || '');
        setSaved(!!initial || !!data.warning);
        if (!data.business) return setState('automation');
        if (!data.seen) return setState('waiting');
        if (data.creditFormat === 'unrecognized') return setState('format');
        if (data.creditFormat !== 'recognized') return setState('seen');
        return setState(data.available ? 'ready' : 'card');
      }
      const pairing = data.url && /^https:\/\/t\.me\/infopul_bot\?start=pair_[a-f0-9]{48}$/.test(data.url);
      const next = pairing ? 'pair' : data.linked ? 'linked' : data.state;
      setLink(previous => pairing ? data.url : next === 'pair' ? previous : '');
      setState(next && Object.hasOwn(messages, next) ? next : 'response');
    } catch {
      setState('service');
    } finally {
      if (!initial?.aborted) setPending(false);
    }
  }, [token]);

  useEffect(() => {
    const controller = new AbortController();
    void run('status', controller.signal);
    return () => controller.abort();
  }, [run]);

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
      {!pending && warning && <p role="alert" className="mt-3 text-sm text-orange-800">
        {(messages[warning] || messages.hook_check)[ru ? 1 : 0]}
      </p>}
      <p role="status" className="mt-3 text-sm leading-6 text-stone-800">
        {!pending && saved && <span className="block font-semibold">{ru ? 'Последние данные сайта' : 'Saytdagi oxirgi ma’lumot'}</span>}
        {pending ? (ru ? 'Проверяем…' : 'Tekshirilmoqda…') : (state && (messages[state] || messages.service)[ru ? 1 : 0])}
        {!pending && httpCode && <span className="block text-xs">HTTP {httpCode}</span>}
      </p>
      {!pending && ['firebase_email', 'firebase_key', 'firebase_account', 'firebase_key_rejected', 'firebase_key_pair', 'firebase_identity', 'firebase_project', 'firebase_database', 'token', 'telegram_token'].includes(state) &&
        <a href="https://vercel.com/janobai/francolli/settings/environment-variables" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-orange-800">
          {ru ? 'Настройки Vercel' : 'Vercel sozlamalarini ochish'} <ExternalLink size={16}/>
        </a>}
      {link && <a href={link} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 font-semibold text-orange-800">
        {ru ? 'Открыть Telegram' : 'Telegramni ochish'} <ExternalLink size={16}/>
      </a>}
      {!pending && !warning && state === 'waiting' &&
        <a href="https://t.me/HUMOcardbot" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-orange-800">
          {ru ? 'Открыть HUMO' : 'HUMO chatini ochish'} <ExternalLink size={16}/>
        </a>}
    </section>
  );
}
