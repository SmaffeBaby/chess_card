import { createRecoveryClient, supabase } from '@/lib/supabase';

function client() {
  if (!supabase) throw new Error('Регистрация временно недоступна. Попробуйте позже.');
  return supabase;
}
export async function register(email: string, password: string, nickname: string) {
  const { error } = await client().auth.signUp({ email: email.trim().toLowerCase(), password, options: { data: { display_name: nickname.trim() } } });
  if (error) throw error;
}
export async function confirmRegistration(email: string, token: string) {
  const { data, error } = await client().auth.verifyOtp({ email: email.trim().toLowerCase(), token, type: 'email' });
  if (error) throw error;
  if (!data.session) throw new Error('Не удалось завершить регистрацию. Попробуйте войти.');
}
export async function resendRegistrationCode(email: string) {
  const { error } = await client().auth.resend({ type: 'signup', email: email.trim().toLowerCase() });
  if (error) throw error;
}
export async function signIn(email: string, password: string) {
  const { error } = await client().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error) throw error;
}
export function authErrorMessage(error: unknown): string {
  const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
  switch (code) {
    case 'otp_expired': case 'otp_disabled': return 'Код неверный или срок его действия истёк. Проверьте код или запросите новый.';
    case 'over_email_send_rate_limit': case 'over_request_rate_limit': return 'Слишком много попыток. Подождите немного и попробуйте снова.';
    case 'invalid_credentials': return 'Неверный e-mail или пароль.';
    case 'email_not_confirmed': return 'Почта ещё не подтверждена. Завершите регистрацию кодом из письма.';
    case 'same_password': return 'Выберите пароль, отличный от предыдущего.';
    case 'session_not_found': case 'session_expired': return 'Время восстановления истекло. Запросите новый код.';
    case 'weak_password': return 'Используйте пароль длиной не менее 8 символов.';
    case 'email_address_invalid': case 'validation_failed': return 'Проверьте e-mail и введённые данные.';
    case 'user_already_exists': case 'email_exists': return 'Аккаунт с таким e-mail уже существует. Попробуйте войти.';
    case 'email_address_not_authorized': case 'unexpected_failure': return 'Не удалось отправить письмо. Попробуйте позже.';
  }
  if (error instanceof Error && !('code' in error) && !error.message.includes('fetch')) return error.message;
  return 'Не удалось выполнить запрос. Проверьте соединение и попробуйте снова.';
}

export async function sendRecoveryCode(email: string) {
  const { error } = await client().auth.resetPasswordForEmail(email.trim().toLowerCase());
  if (error) throw error;
}

export async function verifyRecoveryCode(email: string, token: string) {
  const recovery = createRecoveryClient().auth;
  const { data, error } = await recovery.verifyOtp({ email: email.trim().toLowerCase(), token, type: 'recovery' });
  if (error) throw error;
  if (!data.session) throw new Error('Запросите новый код восстановления.');
  return recovery;
}
