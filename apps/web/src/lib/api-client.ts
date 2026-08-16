let inMemoryAccessToken: string | null = null;

export function setAccessToken(token: string | null) {
  inMemoryAccessToken = token;
}

export function getAccessToken() {
  return inMemoryAccessToken;
}

export interface ApiFetchOptions extends RequestInit {
  skipAuth?: boolean;
}

export async function apiFetch<T = any>(
  endpoint: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const { skipAuth = false, headers = {}, ...rest } = options;

  const reqHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(headers as Record<string, string>),
  };

  if (!skipAuth && inMemoryAccessToken) {
    reqHeaders['Authorization'] = `Bearer ${inMemoryAccessToken}`;
  }

  let res = await fetch(endpoint.startsWith('/api') ? endpoint : `/api${endpoint}`, {
    ...rest,
    headers: reqHeaders,
    credentials: 'include', // include httpOnly refresh token cookie
  });

  // Handle automatic silent refresh on 401
  if (res.status === 401 && !skipAuth && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/refresh')) {
    try {
      const refreshRes = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });

      if (refreshRes.ok) {
        const refreshData = await refreshRes.json();
        setAccessToken(refreshData.accessToken);
        reqHeaders['Authorization'] = `Bearer ${refreshData.accessToken}`;

        // Retry original request
        res = await fetch(endpoint.startsWith('/api') ? endpoint : `/api${endpoint}`, {
          ...rest,
          headers: reqHeaders,
          credentials: 'include',
        });
      }
    } catch {
      // Refresh failed — user will be handled by AuthContext
    }
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const errorObj = data.error || {};
    let msg = errorObj.message || 'An error occurred';
    if (Array.isArray(errorObj.fields) && errorObj.fields.length > 0) {
      const fieldMsgs = errorObj.fields.map((f: any) => `${f.path}: ${f.message}`).join('; ');
      msg = `${msg} (${fieldMsgs})`;
    }
    const err = new Error(msg) as any;
    err.code = errorObj.code || 'UNKNOWN_ERROR';
    err.status = res.status;
    err.fields = errorObj.fields;
    err.mfaToken = errorObj.mfaToken;
    err.mfaSetupRequired = errorObj.mfaSetupRequired;
    throw err;
  }

  return data as T;
}
