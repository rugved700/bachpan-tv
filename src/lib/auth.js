import { createAuthClient } from '@neon/auth';
import { BetterAuthReactAdapter } from '@neon/auth/react/adapters';

const authUrl = (import.meta.env.VITE_NEON_AUTH_URL || '').trim();

export const authClient = authUrl
  ? createAuthClient(authUrl, {
      adapter: BetterAuthReactAdapter(),
    })
  : null;

export function isAuthConfigured() {
  return Boolean(authClient);
}

export async function getAuthBearerToken() {
  if (!authClient) return null;
  try {
    const { data, error } = await authClient.token();
    if (error || !data?.token) return null;
    return data.token;
  } catch {
    return null;
  }
}
