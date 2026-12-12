import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { X } from 'lucide-react';
import { authErrorMessage, sendRecoveryCode, verifyRecoveryCode } from '@/api/auth';
import { Button } from '@/components/ui/button';

const field = 'w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base focus-visible:outline-2 focus-visible:outline-primary';
type RecoveryAuth = Awaited<ReturnType<typeof verifyRecoveryCode>>;
type Step = 'email' | 'code' | 'password' | 'done';

export function PasswordRecoveryDialog({ initialEmail, onBack, onClose }: {
  initialEmail: string;
  onBack: (email: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const primaryInput = useRef<HTMLInputElement>(null);
  const recovery = useRef<RecoveryAuth | null>(null);
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retryAt, setRetryAt] = useState(0);
  const [now, setNow] = useState(Date.now);
  const wait = Math.max(0, Math.ceil((retryAt - now) / 1000));

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => {
      element?.close();
      void recovery.current?.signOut({ scope: 'local' });
    };
  }, []);
  useEffect(() => { primaryInput.current?.focus(); }, [step]);
  useEffect(() => {
    if (step !== 'code' || !wait) return;
    const timer = window.setTimeout(() => setNow(Date.now()), 1000);
    return () => window.clearTimeout(timer);
  }, [step, wait, now]);

  async function sendCode() {
    await sendRecoveryCode(email);
    const sentAt = Date.now();
    setNow(sentAt);
    setRetryAt(sentAt + 60_000);
    setCode('');
    setStep('code');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (step === 'password' && password !== confirmation) {
      setError('Пароли не совпадают.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (step === 'email') await sendCode();
      if (step === 'code') {
        recovery.current = await verifyRecoveryCode(email, code);
        setCode('');
        setStep('password');
      }
      if (step === 'password' && recovery.current) {
        const { error } = await recovery.current.updateUser({ password });
        if (error) throw error;
        setPassword('');
        setConfirmation('');
        setStep('done');
        const verified = recovery.current;
        recovery.current = null;
        void verified.signOut({ scope: 'local' });
      }
    } catch (error) { setError(authErrorMessage(error)); }
    finally { setBusy(false); }
  }

  async function resend() {
    if (busy || wait) return;
    setBusy(true);
    setError('');
    try { await sendCode(); }
    catch (error) { setError(authErrorMessage(error)); }
    finally { setBusy(false); }
  }

  function startOver() {
    void recovery.current?.signOut({ scope: 'local' });
    recovery.current = null;
    setCode('');
    setPassword('');
    setConfirmation('');
    setError('');
    setStep('email');
  }

  const title = { email: 'Сброс пароля', code: 'Введите код', password: 'Новый пароль', done: 'Пароль обновлён' }[step];
  const submitLabel = { email: 'Получить код', code: 'Подтвердить код', password: 'Сохранить новый пароль', done: '' }[step];

  return <dialog ref={dialog} onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    aria-labelledby="password-recovery-title" className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/40">
    <div className="mb-5 flex items-start justify-between gap-3">
      <h2 id="password-recovery-title" className="text-2xl font-semibold">{title}</h2>
      <Button variant="outline" size="sm" aria-label="Закрыть" disabled={busy} onClick={onClose}><X size={18} /></Button>
    </div>
    {step === 'done' ? <>
      <p role="status" className="mb-5 text-sm">Теперь можно войти с новым паролем.</p>
      <Button className="w-full" onClick={() => onBack(email)}>Перейти ко входу</Button>
    </> : <>
      {step === 'code' && <p className="mb-4 break-words text-sm opacity-75">Если на {email.trim()} есть аккаунт, туда придёт шестизначный код. Он действует 10 минут.</p>}
      <form className="space-y-4" onSubmit={submit}>
        <fieldset disabled={busy} className="space-y-4">
          {step === 'email' && <label className="block space-y-1.5 text-sm">
            <span>E-mail аккаунта</span>
            <input ref={primaryInput} type="email" autoComplete="email" required maxLength={254} className={field}
              value={email} onChange={event => setEmail(event.target.value)} />
          </label>}
          {step === 'code' && <label className="block space-y-1.5 text-sm">
            <span>Код из письма</span>
            <input ref={primaryInput} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required
              className={`${field} text-center text-2xl tracking-[0.3em]`} value={code}
              onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} />
          </label>}
          {step === 'password' && <>
            <label className="block space-y-1.5 text-sm">
              <span>Новый пароль</span>
              <input ref={primaryInput} type="password" autoComplete="new-password" required minLength={8} maxLength={72}
                className={field} value={password} onChange={event => setPassword(event.target.value)} />
              <span className="block text-xs opacity-65">Не менее 8 символов.</span>
            </label>
            <label className="block space-y-1.5 text-sm">
              <span>Повторите новый пароль</span>
              <input type="password" autoComplete="new-password" required minLength={8} maxLength={72}
                className={field} value={confirmation} onChange={event => setConfirmation(event.target.value)} />
            </label>
          </>}
        </fieldset>
        {error && <p role="alert" className="text-sm text-[#a32626]">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy || (step === 'code' && code.length !== 6)}>
          {busy ? 'Подождите…' : submitLabel}
        </Button>
      </form>
      <div className="mt-4 flex flex-wrap justify-center gap-3 text-sm text-primary">
        {step === 'code' && <>
          <Button size="sm" variant="outline" disabled={busy || wait > 0} onClick={() => void resend()}>
            {wait ? `Отправить повторно через ${wait} с` : 'Отправить код повторно'}
          </Button>
          <button type="button" className="underline" disabled={busy} onClick={startOver}>Изменить e-mail</button>
        </>}
        {step === 'password' && <button type="button" className="underline" disabled={busy} onClick={startOver}>Запросить новый код</button>}
        <button type="button" className="underline" disabled={busy} onClick={() => onBack(email)}>Вернуться ко входу</button>
      </div>
    </>}
  </dialog>;
}
