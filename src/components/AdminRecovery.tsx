import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import type { Lang } from '../i18n/translations';

interface Props {
  lang: Lang;
  instance: string;
  onCancel: () => void;
  password: string;
}

// The browser only suggests a new password. Only the Render service owner
// can apply it. Continue to use the regular, rate-limited login endpoint.
export function AdminRecovery({ lang, instance, onCancel, password }: Props) {
  const ru = lang === 'ru';
  const [copy, setCopy] = useState<'ready'|'copied'|'failed'>('ready');
  const [server, setServer] = useState<'waiting'|'changed'|'offline'|'missing'>('waiting');

  useEffect(() => {
    if (!instance) return;
    let disposed = false;
    let busy = false;
    async function checkServer() {
      if (document.hidden || busy || disposed) return;
      busy = true;
      try {
        const res = await fetch('/api/admin/status', {cache:'no-store',signal:AbortSignal.timeout(12000)});
        if (!res.ok) throw new Error();
        const status = await res.json();
        if (!disposed) setServer(status.mode !== 'env' ? 'missing' :
          status.instance && status.instance !== instance ? 'changed' : 'waiting');
      } catch {
        if (!disposed) setServer('offline');
      } finally {
        busy = false;
      }
    }
    const timer = window.setInterval(checkServer, 12000);
    document.addEventListener('visibilitychange', checkServer);
    window.addEventListener('focus', checkServer);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', checkServer);
      window.removeEventListener('focus', checkServer);
    };
  }, [instance]);

  return (
    <div className="space-y-3 text-sm leading-5 text-stone-700">
      <p>{ru ? 'Новый пароль создан в этой вкладке. Сохраните его в менеджере паролей. Не закрывайте вкладку.'
        : 'Yangi parol shu oynada yaratildi. Uni parol menejeriga saqlang. Oynani ochiq qoldiring.'}</p>
      <button type="button" className="flex min-h-11 w-full items-center justify-center gap-2 border border-stone-400 font-semibold" onClick={async () => {
        try {
          await navigator.clipboard.writeText(password);
          setCopy('copied');
        } catch { setCopy('failed'); }
      }}>
        {copy === 'copied' ? <Check size={16}/> : <Copy size={16}/>}
        {copy === 'copied' ? (ru ? 'Пароль скопирован' : 'Parol nusxalandi') : (ru ? 'Скопировать пароль' : 'Parolni nusxalash')}
      </button>
      {copy === 'failed' && <p role="alert">{ru ? 'Нажмите на глаз и скопируйте пароль вручную.'
        : 'Ko‘z belgisini bosing va parolni qo‘lda nusxalang.'}</p>}
      <ol className="list-decimal space-y-2 pl-4">
        <li><a href="https://dashboard.render.com/" target="_blank" rel="noreferrer" className="font-medium text-stone-950 underline">
          Render <ExternalLink className="inline" size={12}/></a> → francolli → Environment → Edit</li>
        <li>{ru ? 'Вставьте пароль в Value строки ADMIN_PASSCODE. Нажмите Save and Deploy.'
          : 'ADMIN_PASSCODE qatoridagi Value o‘rniga parolni joylang. Save and Deploy ni bosing.'}</li>
        <li>{ru ? 'Дождитесь Live, вернитесь сюда и нажмите «Войти».'
          : 'Live chiqqach, shu oynaga qayting va «Kirish»ni bosing.'}</li>
      </ol>
      {instance && <p role="status" className="bg-stone-100 p-3 text-xs leading-5">
        {server === 'changed' ? (ru ? 'Сервер перезапущен. Теперь проверьте вход.' : 'Server qayta ishga tushdi. Endi kirishni tekshiring.')
          : server === 'missing' ? (ru ? 'Проверьте ADMIN_PASSCODE в Render.' : 'Render’da ADMIN_PASSCODE ni tekshiring.')
          : server === 'offline' ? (ru ? 'Ждём ответа сервера…' : 'Server javobini kutyapmiz…')
          : (ru ? 'Перезапуск сервера пока не обнаружен.' : 'Server hali qayta ishga tushmadi.')}
      </p>}
      <button type="button" onClick={onCancel} className="min-h-10 underline">{ru ? 'Ввести пароль вручную' : 'Parolni qo‘lda kiritish'}</button>
    </div>
  );
}
