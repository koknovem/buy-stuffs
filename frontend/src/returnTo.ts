const KEY = 'buy_stuffs_return_to';

function isSafeReturnTo(path: string): boolean {
  return (
    path.startsWith('/') &&
    !path.startsWith('//') &&
    path !== '/login' &&
    path !== '/redirect' &&
    path !== '/nickname'
  );
}

export function rememberReturnTo(path: string): void {
  if (!isSafeReturnTo(path)) return;
  sessionStorage.setItem(KEY, path);
}

export function consumeReturnTo(fallback = '/'): string {
  const stored = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  if (stored && isSafeReturnTo(stored)) return stored;
  return fallback;
}
