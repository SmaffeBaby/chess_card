export function openAuth(mode: 'login' | 'register' = 'login') {
  window.dispatchEvent(new CustomEvent('open-auth', { detail: mode }));
}
