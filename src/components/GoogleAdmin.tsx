import { adminRequest } from '../adminRequest';
import { useEffect, useRef, useState } from 'react';
import type { Lang } from '../i18n/translations';
import { CheckCircle2 } from 'lucide-react';

type Identity = {
  initialize(options: {
    client_id: string;
    nonce: string;
    auto_select: boolean;
    ux_mode: 'popup';
    itp_support: boolean;
    use_fedcm_for_button: boolean;
    callback: (result: { credential: string }) => void;
  }): void;
  prompt(notify: (moment: {isNotDisplayed(): boolean; isSkippedMoment(): boolean}) => void): void;
  cancel(): void;
  renderButton(element: HTMLElement, options: Record<string, unknown>): void;
};
type Login = { token: string; expiresInMs: number };
type Props = {
  clientId: string;
  lang: Lang;
  adminToken?: string;
  remember?: boolean;
  onSuccess: (result: Login) => void;
};
let loading: Promise<Identity> | undefined;
function googleIdentity() {
  const get = () =>
    (window as unknown as { google?: { accounts?: { id?: Identity } } }).google?.accounts?.id;
  const ready = get();
  if (ready) return Promise.resolve(ready);
  if (!loading) {
    loading = new Promise<Identity>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      const timer = setTimeout(() => reject(new Error()), 15000);
      script.onerror = () => {
        clearTimeout(timer);
        reject(new Error());
      };
      script.onload = () => {
        clearTimeout(timer);
        const sdk = get();
        if (sdk) resolve(sdk);
        else reject(new Error());
      };
      document.head.appendChild(script);
    }).catch((err) => {
      loading = undefined;
      throw err;
    });
  }
  return loading;
}

export async function googleConfig(signal: AbortSignal): Promise<string> {
  const r = await adminRequest('/api/admin-google', { signal }, 15000);
  if (!r.ok) throw new Error();
  const data = await r.json();
  if (typeof data.clientId !== 'string') throw new Error();
  return data.clientId;
}

const messages: Record<string, [string, string]> = {
  invalid: [
    'Google kirishni tasdiqlamadi. Hisobni qayta tanlang.',
    'Google не подтвердил вход. Выберите аккаунт ещё раз.',
  ],
  different: ['Bu Google hisobi admin panelga ulanmagan.', 'Этот аккаунт Google не связан с магазином.'],
  expired: ['Kirish vaqti tugadi. Qayta urinib ko‘ring.', 'Время входа истекло. Повторите попытку.'],
  reauth: [
    'Ulash uchun «Chiqish»ni bosing, admin kodi bilan kiring va 30 daqiqa ichida hisobni ulang.',
    'Нажмите «Выйти», войдите по коду и привяжите аккаунт в течение 30 минут.',
  ],
  offline: [
    'Google orqali kirish hozir ishlamayapti. Qayta urinib ko‘ring.',
    'Вход через Google временно недоступен. Повторите попытку.',
  ],
};

export function GoogleButton(props: Props) {
  const { lang, clientId, adminToken } = props;
  const ru = lang === 'ru';
  const current = useRef(props);
  current.current = props;
  const identity = useRef<Identity | null>(null);
  const [promptFailed, setPromptFailed] = useState(false);
  const target = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState('loading');
  useEffect(() => {
    const node = target.current!;
    let active = true;
    let used = false;
    const submit = async (body: object) => {
      const r = await adminRequest('/api/admin/google', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Francolli-Session': '1',
          ...(adminToken ? { Authorization: 'Bearer ' + adminToken } : {}),
        },
        body: JSON.stringify(body),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'offline');
      return data;
    };
    function failure(error: unknown) {
      if (active)
        setState(
          error instanceof Error && Object.prototype.hasOwnProperty.call(messages, error.message) ? error.message : 'offline',
        );
    }
    setState('loading');
    setPromptFailed(false);
    Promise.all([googleIdentity(), submit({ action: 'challenge' })])
      .then(([sdk, { nonce, canReload }]) => {
        if (!active) return;
        if (!nonce) throw new Error();
        sdk.initialize({
          client_id: clientId,
          nonce,
          auto_select: false,
          ux_mode: 'popup',
          itp_support: true,
          use_fedcm_for_button: true,
          callback: async (response) => {
            if (used || !active) return;
            used = true;
            const credential = response?.credential;
            if (!credential) return failure(new Error('invalid'));
            setState('busy');
            try {
              const result = await submit({
                action: adminToken ? 'link' : 'login',
                clientId,
                credential,
                remember: current.current.remember,
                reload: !adminToken && canReload === true,
              });
              if (!active) return;
              if (!adminToken && result.reload === true) {
                // Start a fresh document without the Google overlay. No credentials in the URL.
                setState('returning');
                window.location.replace('/?admin-return=1#admin');
                return;
              }
              if (adminToken ? !result.linked : !result.token) throw new Error();
              if (active) current.current.onSuccess(result);
            } catch (e) {
              failure(e);
            }
          },
        });
        identity.current = sdk;
        sdk.renderButton(node, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          shape: 'rectangular',
          text: adminToken ? 'continue_with' : 'signin_with',
          locale: ru ? 'ru' : 'uz',
          width: Math.max(200, Math.min(350, node.clientWidth || 280)),
        });
        setState('ready');
      })
      .catch(failure);
    return () => {
      active = false;
      // A dismissed account chooser can already have disposed its iframe on iOS.
      try { identity.current?.cancel?.(); } catch { /* no active prompt */ }
      identity.current = null;
      node.textContent = '';
    };
  }, [clientId, adminToken, attempt, ru]);

  return (
    <div className="min-h-11">
      <div
        ref={target}
        className={state === 'ready' ? 'flex justify-center' : 'invisible h-0 overflow-hidden'}
      />
      {state === 'ready' && !adminToken && (
        <div className="mt-2 text-center text-sm text-stone-700">
          <button type="button" className="mt-2 min-h-11 w-full border border-stone-400"
            onClick={() => {
              const sdk = identity.current;
              if (!sdk) return;
              setPromptFailed(false);
              try {
                // Google One Tap uses the ITP flow on Safari. Both entry points
                // share the same single-use challenge and credential verifier.
                sdk.prompt(moment => {
                  if (identity.current === sdk && (moment.isNotDisplayed() || moment.isSkippedMoment()))
                    setPromptFailed(true);
                });
              } catch { setPromptFailed(true); }
            }}>
            {ru ? 'Войти через Google здесь' : 'Shu sahifada Google orqali kirish'}
          </button>
          {promptFailed && <p role="status" className="mt-2">
            {ru ? 'Google недоступен. Повторите попытку или войдите по коду.'
              : 'Google oynasi ochilmadi. Qayta urining yoki admin kodi bilan kiring.'}
          </p>}
          <button type="button" className="min-h-11 underline" onClick={() => setAttempt(n => n + 1)}>
            {ru ? 'Перезагрузить кнопку Google' : 'Google tugmasini qayta yuklash'}
          </button>
        </div>
      )}
      {state === 'returning' && <p role="status" className="py-2 text-center text-sm">
        {ru ? 'Открываем панель…' : 'Admin panel ochilmoqda…'}
      </p>}
      {(state === 'loading' || state === 'busy') && (
        <p role="status" className="py-2 text-center text-sm text-stone-600">
          {ru ? 'Подключаем Google…' : 'Google bilan bog‘lanilmoqda…'}
        </p>
      )}
      {messages[state] && (
        <div role="alert" className="text-sm text-stone-700">
          <p>{messages[state][ru ? 1 : 0]}</p>
          {state !== 'reauth' && (
            <button type="button" className="min-h-11 underline" onClick={() => setAttempt((n) => n + 1)}>
              {ru ? 'Повторить' : 'Qayta urinish'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function GoogleSettings({
  lang,
  token,
  linked,
  onLinked,
  fresh,
}: {
  lang: Lang;
  token: string;
  linked: boolean;
  onLinked: (id: string) => void;
  fresh: boolean;
}) {
  const ru = lang === 'ru';
  const [draft, setDraft] = useState('');
  const [clientId, setClientId] = useState('');
  const [invalid, setInvalid] = useState(false);
  return (
    <section className="mt-6 max-w-3xl border border-stone-200 bg-white p-5 sm:p-6">
      <h2 className="font-display text-xl text-stone-950">
        {ru ? 'Вход через Google' : 'Google orqali kirish'}
      </h2>
      {linked ? (
        <p role="status" className="mt-3 flex gap-2 text-sm text-emerald-800">
          <CheckCircle2 size={18} className="shrink-0" />
          {ru
            ? 'Аккаунт привязан. Для входа с ним код больше не нужен.'
            : 'Hisob ulangan. Shu Google hisobi bilan kirganingizda admin kodi so‘ralmaydi.'}
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm leading-6 text-stone-700">
            {ru
              ? 'Выберите личный аккаунт владельца. После привязки только он сможет входить через Google.'
              : 'Do‘kon egasining shaxsiy hisobini tanlang. Google orqali faqat shu hisob kira oladi.'}
          </p>
          {!fresh ? (
            <p className="mt-3 text-sm leading-6 text-orange-900">{messages.reauth[ru ? 1 : 0]}</p>
          ) : clientId ? (
            <div className="mt-4 max-w-sm">
              <GoogleButton
                adminToken={token}
                clientId={clientId}
                lang={lang}
                onSuccess={() => onLinked(clientId)}
              />
              <button type="button" onClick={() => setClientId('')} className="min-h-11 text-sm underline">
                {ru ? 'Изменить Client ID' : 'Client ID ni o‘zgartirish'}
              </button>
            </div>
          ) : (
            <form
              className="mt-4 text-sm"
              onSubmit={(e) => {
                e.preventDefault();
                if (!/^\d+-[a-z0-9-]+\.apps\.googleusercontent\.com$/.test(draft.trim()))
                  return setInvalid(true);
                setClientId(draft.trim());
              }}
            >
              <details className="mb-4 leading-6 text-stone-700">
                <summary className="cursor-pointer font-medium underline">
                  {ru ? 'Где взять Client ID?' : 'Client ID qayerdan olinadi?'}
                </summary>
                <ol className="mt-2 list-decimal space-y-2 pl-4">
                  <li>
                    <a
                      href="https://console.cloud.google.com/auth/clients"
                      target="_blank"
                      rel="noreferrer"
                      className="text-orange-800 underline"
                    >
                      Google Auth Platform → Clients
                    </a>
                    {ru ? ' — выберите проект Francolli.' : ' bo‘limida Francolli loyihasini tanlang.'}
                  </li>
                  <li>Create client → Web application → Authorized JavaScript origins → Add URI</li>
                  <li>
                    <code className="break-all">https://francolli.vercel.app</code> → Create
                  </li>
                  <li>
                    {ru
                      ? 'Скопируйте только Client ID. Не вводите Client Secret.'
                      : 'Faqat Client ID ni nusxalang. Client Secret ni kiritmang.'}
                  </li>
                </ol>
              </details>
              <label className="block font-medium" htmlFor="google-client">
                Google Client ID
              </label>
              <input
                id="google-client"
                value={draft}
                required
                maxLength={200}
                autoComplete="off"
                spellCheck={false}
                autoCapitalize="none"
                placeholder="…apps.googleusercontent.com"
                className="mt-1.5 h-11 w-full border border-stone-300 px-3 text-base"
                onChange={(e) => {
                  setDraft(e.target.value);
                  setInvalid(false);
                }}
              />
              {invalid && (
                <p role="alert" className="mt-2 text-orange-900">
                  {ru
                    ? 'Проверьте Client ID веб-приложения.'
                    : 'Web application uchun berilgan Client ID ni tekshiring.'}
                </p>
              )}
              <button className="mt-3 min-h-11 bg-stone-950 px-4 text-white">
                {ru ? 'Выбрать аккаунт' : 'Hisobni tanlash'}
              </button>
            </form>
          )}
        </>
      )}
    </section>
  );
}
