import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Eye, EyeOff, X } from 'lucide-react';
import { PasswordRecoveryDialog } from '@/components/auth/PasswordRecoveryDialog';
import { Button } from '@/components/ui/button';
import { authErrorMessage, confirmRegistration, register, resendRegistrationCode, signIn } from '@/api/auth';

export type AuthMode = 'register' | 'login';
const field = 'w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50';

export function AuthDialog({ initialMode, onClose }: { initialMode: AuthMode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const [recovering, setRecovering] = useState(false);
  const [mode, setMode] = useState(initialMode);
  const [step, setStep] = useState<'details' | 'code'>('details');
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [retryAt, setRetryAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const wait = Math.max(0, Math.ceil((retryAt - now) / 1000));

  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close(); }, [recovering]);
  useEffect(() => { if (step === 'code') codeInput.current?.focus(); }, [step]);
  useEffect(() => {
    if (!retryAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [retryAt]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      if (step === 'code') { await confirmRegistration(email, code); onClose(); }
      else if (mode === 'login') { await signIn(email, password); setPassword(''); onClose(); }
      else {
        await register(email, password, nickname);
        setPassword(''); setStep('code'); setNow(Date.now()); setRetryAt(Date.now() + 60000);
      }
    } catch (error) { setError(authErrorMessage(error)); }
    finally { setBusy(false); }
  }
  async function resend() {
    if (busy || wait) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      await resendRegistrationCode(email);
      setCode(''); setNow(Date.now()); setRetryAt(Date.now() + 60000); setNotice('Новый код отправлен. Проверьте почту и папку «Спам».');
    } catch (error) { setError(authErrorMessage(error)); }
    finally { setBusy(false); }
  }
  function switchMode() {
    setMode(mode === 'register' ? 'login' : 'register'); setStep('details');
    setPassword(''); setCode(''); setError(null); setNotice(null);
  }

  if (recovering) {
    return <PasswordRecoveryDialog initialEmail={email} onClose={onClose}
      onBack={email => { setEmail(email); setRecovering(false); }} />;
  }

  return <dialog ref={dialog} onCancel={event => { event.preventDefault(); onClose(); }} aria-labelledby="auth-title" className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/40">
    <div className="mb-5 flex items-start justify-between gap-3">
      <div>
        <h2 id="auth-title" className="text-2xl font-semibold">{step === 'code' ? 'Подтвердите почту' : mode === 'register' ? 'Регистрация' : 'Вход'}</h2>
        <p className="mt-2 text-sm leading-relaxed opacity-65">{step === 'code' ? `Введите шестизначный код из письма на ${email.trim()}. Код действует 10 минут.` : mode === 'register' ? 'Создайте аккаунт Chess-Card.' : 'Рады видеть вас за доской.'}</p>
      </div>
      <Button variant="outline" size="sm" aria-label="Закрыть окно авторизации" onClick={onClose}><X size={18} /></Button>
    </div>
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={busy} className="space-y-4">
        {step === 'details' ? <>
          {mode === 'register' && <label className="block space-y-1.5 text-sm"><span>Имя / никнейм <span className="opacity-50">(необязательно)</span></span><input className={field} value={nickname} onChange={event => setNickname(event.target.value)} maxLength={40} autoComplete="nickname" autoFocus /></label>}
          <label className="block space-y-1.5 text-sm"><span>E-mail</span><input className={field} value={email} onChange={event => setEmail(event.target.value)} type="email" required maxLength={254} autoComplete="email" autoFocus={mode === 'login'} /></label>
          <label className="block space-y-1.5 text-sm"><span>Пароль</span><span className="relative block"><input className={`${field} pr-12`} value={password} onChange={event => setPassword(event.target.value)} type={showPassword ? 'text' : 'password'} required minLength={mode === 'register' ? 8 : undefined} maxLength={72} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} /><button type="button" aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'} onClick={() => setShowPassword(value => !value)} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-lg opacity-65 focus-visible:outline-2">{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></span>{mode === 'register' && <span className="block text-xs opacity-55">Не менее 8 символов.</span>}</label>
        </> : <label className="block space-y-1.5 text-sm"><span>Код подтверждения</span><input ref={codeInput} className={`${field} text-center text-2xl tracking-[0.3em]`} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required placeholder="000000" /></label>}
      </fieldset>
      {mode === 'login' && <div className="text-right text-sm">
        <button type="button" className="text-primary underline" disabled={busy}
          onClick={() => { setPassword(''); setShowPassword(false); setError(null); setRecovering(true); }}>Забыли пароль?</button>
      </div>}
      {error && <p role="alert" className="text-sm text-[#a32626]">{error}</p>}
      {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
      <Button type="submit" className="w-full" disabled={busy || (step === 'code' && code.length !== 6)}>{busy ? 'Подождите…' : step === 'code' ? 'Подтвердить и зарегистрироваться' : mode === 'register' ? 'Получить код' : 'Войти'}</Button>
    </form>
    {step === 'code' && <div className="mt-4 space-y-3 text-center text-sm">
      <p className="opacity-65">Письмо не пришло? Проверьте папку «Спам».</p>
      <Button variant="outline" size="sm" className="w-full" disabled={busy || wait > 0} onClick={resend}>{wait ? `Отправить повторно через ${wait} с` : 'Отправить код повторно'}</Button>
      <button type="button" disabled={busy} className="text-primary underline" onClick={() => { setStep('details'); setCode(''); setError(null); setNotice(null); }}>Изменить e-mail</button>
    </div>}
    <div className="mt-5 border-t border-border pt-4 text-center text-sm"><button type="button" disabled={busy} className="text-primary underline" onClick={switchMode}>{mode === 'register' ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Зарегистрироваться'}</button></div>
  </dialog>;
}
