import {adminRequest} from '../adminRequest';
import { useCallback, useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import type { Lang } from '../i18n/translations';

const messages: Record<string, [string, string]> = {
  setup: ['«InfoPul’ni saytga ulash» tugmasini bosing.', 'Нажмите «Подключить InfoPul к сайту».'],
  verify: ['Admin panel ochiq, ammo to‘lov xizmati sessiyani tekshira olmadi. Holatni qayta tekshiring.', 'Сеанс активен, но платёжный сервис не смог его подтвердить. Проверьте статус ещё раз.'],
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
  pair: ['HUMO xabarlari keladigan Telegram hisobida InfoPul’ni oching va Start tugmasini bosing. 5 daqiqalik havolani hech kimga bermang. So‘ng saytga qayting.', 'Откройте InfoPul в аккаунте с уведомлениями HUMO, нажмите Start и вернитесь на сайт. Личная ссылка действует 5 минут.'],
  linked: ['Bot do‘konga ulangan. «Holatni tekshirish» tugmasini bosing.', 'Бот привязан к магазину. Нажмите «Проверить статус».'],
  hook_missing: ['Saytga xabar yetkazish sozlamalari to‘liq emas. «InfoPul’ni saytga ulash» tugmasini bosing.', 'Доставка сообщений не настроена. Нажмите «Подключить InfoPul к сайту».'],
  delivery_pending: ['Telegram xabarlarni saytga yetkaza olmadi. Bir daqiqadan so‘ng holatni yana tekshiring.', 'Telegram не смог доставить сообщения. Проверьте статус через минуту.'],
  revoked: ['Telegram’da InfoPul ruxsati bekor qilingan. Ruxsatni tiklagach, holatni qayta tekshiring.', 'Доступ InfoPul в Telegram отозван. Восстановите доступ и проверьте статус.'],
  incomplete: ['InfoPul’ni saytga ulash tugmasini bosib, yangi havola oling.', 'Нажмите «Подключить InfoPul к сайту», чтобы получить новую ссылку.'],
  unavailable: ['Karta orqali to‘lov vaqtincha yopiq. InfoPul ulanishini tekshiring.', 'Оплата картой временно недоступна. Проверьте подключение InfoPul.'],
  format: ['HUMO xabari keldi. Kirim formatini tanib bo‘lmadi. Sana, vaqt, summa va kartaning oxirgi 4 raqami borligini tekshiring.', 'Сообщение HUMO получено. Формат зачисления не распознан. Проверьте дату, время, сумму и последние 4 цифры карты.'],
  card: ['To‘lovni yoqish uchun pul tushadigan HUMO kartaning oxirgi 4 raqamini saqlang.', 'Сохраните последние 4 цифры карты HUMO для приёма платежей.'],
  recipient_mismatch: ['Karta rekvizitlari mos emas. Karta oxirini va Vercel’dagi HUMO_RECIPIENT_JSON sozlamasini tekshiring. To‘lov yopiq.', 'Проверьте последние цифры карты и HUMO_RECIPIENT_JSON в Vercel. Приём платежей приостановлен.'],
  card_digits: ['Faqat oxirgi 4 raqamni kiriting.', 'Укажите только последние 4 цифры.'],
  card_env: ['Vercel’da HUMO_LAST4 qiymatini tekshiring. Oxirgi 4 raqamni kiriting va qayta joylang.', 'Проверьте HUMO_LAST4 в Vercel. Укажите последние 4 цифры и выполните развёртывание.'],
  active: ['InfoPul ulangan. Birinchi kirim xabari hali kelmadi. Buyurtma faqat chek va kirim mos kelganda tasdiqlanadi.', 'InfoPul подключён. Ожидаем первое зачисление. Заказ подтвердится только при совпадении чека и зачисления.'],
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

export function PaymentSetup({ token, lang, onSessionExpired }: {
  token: string; lang: Lang; onSessionExpired: () => void;
}) {
  const ru = lang === 'ru';
  const [pending, setPending] = useState(false);
  const [state, setState] = useState('');
  const [link, setLink] = useState('');

  const [card, setCard] = useState<{last4: string; locked: boolean} | null>(null);
  const [draft, setDraft] = useState('');
  const [warning, setWarning] = useState('');
  const [httpCode, setHttpCode] = useState<number>();
  const [saved, setSaved] = useState(false);
  const checkSession = useCallback(async (signal?: AbortSignal) => {
    // A failure in the payment service alone must not log out a valid admin.
    const res = await adminRequest('/api/admin/status', {
      headers: {Authorization: 'Bearer ' + token}, signal,
    });
    if (!res.ok) return setState('render');
    const status = await res.json();
    if (signal?.aborted) return;
    if (status.authenticated === false) onSessionExpired();
    else setState('verify');
  }, [token, onSessionExpired]);

  const run = useCallback(async (action: 'connect' | 'status', initial?: AbortSignal) => {
    setPending(true);
    setWarning('');
    setHttpCode(undefined);
    setSaved(false);
    if (action === 'connect') setLink('');
    try {
      const request = async (savedOnly: boolean) => {
        const response = await adminRequest('/api/payments', {
          method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, savedOnly }), signal: initial,
        });
        const data = await response.json().catch(() => null);
        if (data?.error && Object.prototype.hasOwnProperty.call(messages, data.error)) return { error: data.error };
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
      if (data.error === 'auth') return await checkSession(initial);
      if (data.error) {
        setHttpCode(data.code);
        return setState(data.error);
      }
      if (data.state === 'linked') {
        setLink('');
        setCard({last4: data.last4 || '', locked: !!data.cardLocked});
        setDraft(data.last4 || '');
        setWarning(data.warning || '');
        setSaved(!!initial || !!data.warning);
        if (data.revoked) return setState('revoked');
        if (!data.last4) return setState(data.cardLocked ? 'card_env' : 'card');
        if (data.recipientMismatch) return setState('recipient_mismatch');
        if (data.warning || !data.available) return setState('unavailable');
        if (data.creditFormat === 'unrecognized') return setState('format');
        return setState(data.creditFormat === 'recognized' ? 'ready' : 'active');
      }
      setCard(null);
      const pairing = data.url && /^https:\/\/t\.me\/infopul_bot\?start=pair_[a-f0-9]{48}$/.test(data.url);
      const next = pairing ? 'pair' : data.linked ? 'linked' : data.state;
      setLink(previous => pairing ? data.url : next === 'pair' ? previous : '');
      setState(next && Object.prototype.hasOwnProperty.call(messages, next) ? next : 'response');
    } catch {
      setState('service');
    } finally {
      if (!initial?.aborted) setPending(false);
    }
  }, [token, checkSession]);

  async function saveCard(last4: string) {
    setPending(true);
    setWarning('');
    try {
      const res = await adminRequest('/api/payments', {
        method: 'POST', headers: {Authorization: 'Bearer ' + token, 'Content-Type':'application/json'},
        body: JSON.stringify({action: 'saveCard', last4}),
      });
      const result = await res.json();
      if (result.error === 'auth') return await checkSession();
      if (!res.ok || !result.ok) {
        setWarning(Object.prototype.hasOwnProperty.call(messages, result.error) ? result.error : 'response');
        return;
      }
      setCard({last4, locked: false});
      setDraft(last4);
      await run('status');
    } catch {
      setWarning('offline');
    } finally {
      setPending(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void run('status', controller.signal);
    return () => controller.abort();
  }, [run]);

  useEffect(() => {
    if (!link || pending || state !== 'pair') return;
    let timer = 0;
    const onReturn = () => {
      clearTimeout(timer);
      if (!document.hidden) timer = window.setTimeout(() => void run('status'), 500);
    };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [link, pending, run, state]);

  return (
    <section className="mt-6 max-w-3xl border border-stone-200 bg-white p-5 sm:p-6">
      <h2 className="font-display text-xl text-stone-950">@infopul_bot · HUMO</h2>
      <p className="mt-2 text-sm text-stone-700">
        {ru ? 'InfoPul сравнивает дату, время, сумму и последние 4 цифры карты в чеке и уведомлении HUMO. При совпадении заказ подтвердится автоматически.' : 'InfoPul chekdagi sana, vaqt, summa va kartaning oxirgi 4 raqamini HUMO kirimi bilan solishtiradi. Mos kelsa, buyurtma avtomatik tasdiqlanadi.'}
      </p>
      <div className="mt-4 flex flex-wrap gap-2 text-sm">
        <button type="button" disabled={pending} className="min-h-11 bg-stone-950 px-4 text-white disabled:opacity-50" onClick={() => run('connect')}>
          {ru ? 'Подключить InfoPul к сайту' : 'InfoPul’ni saytga ulash'}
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
        {pending ? (ru ? 'Проверяем…' : 'Tekshirilmoqda…') : (state && (state === 'pair' && !link ? messages.incomplete : messages[state] || messages.service)[ru ? 1 : 0])}
        {!pending && httpCode && <span className="block text-xs">HTTP {httpCode}</span>}
      </p>
      {card && <div className="mt-4 border-t border-stone-200 pt-4 text-sm">
        <p>{ru ? 'Карта для зачисления' : 'Pul tushadigan karta'} · {card.last4 ? 'HUMO •••• ' + card.last4
          : ru ? 'не указана' : 'kiritilmagan'}</p>
        {!card.locked && <div className="mt-3 flex flex-wrap items-center gap-3">
          <label>{ru ? 'Последние 4 цифры' : 'Oxirgi 4 raqam'}
            <input type="text" inputMode="numeric" autoComplete="off" maxLength={4}
              className="ml-2 h-11 w-20 border border-stone-300 text-center font-mono text-base"
              disabled={pending} value={draft} onChange={e => setDraft(e.target.value.replace(/\D/g, ''))}/>
          </label>
          <button type="button" disabled={pending || draft.length !== 4 || draft === card.last4}
            onClick={() => void saveCard(draft)}
            className="min-h-11 bg-stone-950 px-4 text-white disabled:opacity-50">
            {ru ? 'Сохранить карту' : 'Kartani saqlash'}
          </button>
          {card.last4 && <button type="button" disabled={pending} className="min-h-11 underline"
            onClick={() => {if (window.confirm(ru ? 'Отключить новые оплаты картой?' : 'Yangi karta to‘lovlari o‘chirilsinmi?')) void saveCard('');}}>
            {ru ? 'Отключить' : 'O‘chirish'}
          </button>}
        </div>}
      </div>}
      {!pending && ['firebase_email', 'firebase_key', 'firebase_account', 'firebase_key_rejected', 'firebase_key_pair', 'firebase_identity', 'firebase_project', 'firebase_database', 'token', 'telegram_token', 'card_env'].includes(state) &&
        <a href="https://vercel.com/janobai/francolli/settings/environment-variables" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-orange-800">
          {ru ? 'Настройки Vercel' : 'Vercel sozlamalarini ochish'} <ExternalLink size={16}/>
        </a>}
      {link && <a href={link} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 font-semibold text-orange-800">
        {ru ? 'Открыть InfoPul в Telegram' : 'Telegram’da InfoPul’ni ochish'} <ExternalLink size={16}/>
      </a>}
    </section>
  );
}
