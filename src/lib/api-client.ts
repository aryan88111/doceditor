import { client } from '../api/generated/client.gen';

const TOKEN_KEY = 'ajaia_access_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function configureApiClient(): void {
  client.setConfig({
    baseUrl: import.meta.env.VITE_API_URL || '',
    auth: () => getStoredToken() || '',
  });
}

export function extractApiError(error: unknown, fallback = 'Something went wrong'): string {
  if (!error || typeof error !== 'object') return fallback;
  const errObj = error as Record<string, unknown>;
  if (Array.isArray(errObj.message)) {
    return errObj.message.join(', ');
  }
  if (typeof errObj.message === 'string' && errObj.message.trim()) {
    return errObj.message;
  }
  return fallback;
}
