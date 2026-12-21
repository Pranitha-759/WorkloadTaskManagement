const getBaseUrl = (): string => {
  const configured = process.env.NEXT_PUBLIC_API_URL;
  // Use same-origin Next.js proxy in local browser sessions to avoid Windows localhost IPv6 lookup & CORS preflight latency
  if (typeof window !== 'undefined' && (!configured || configured.includes('localhost:5000'))) {
    return '/api/v1';
  }
  return configured || 'http://127.0.0.1:5000/api/v1';
};

export class ApiError extends Error {
  status: number;
  data: any;

  constructor(message: string, status: number, data?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

interface CacheItem {
  data: any;
  expiry: number;
}

// In-Memory Dynamic Client Cache (Stale-While-Revalidate + In-Flight Dedup)
const clientCache = new Map<string, CacheItem>();
const inFlightGets = new Map<string, Promise<any>>();

export const clearClientCache = (pattern?: string): void => {
  if (!pattern) {
    clientCache.clear();
    inFlightGets.clear();
    return;
  }
  Array.from(clientCache.keys()).forEach((k) => {
    if (k.includes(pattern)) {
      clientCache.delete(k);
    }
  });
};

export const broadcastWorkspaceSync = (): void => {
  if (typeof window === 'undefined') return;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('worksphere:sync');
      ch.postMessage({ type: 'refresh', ts: Date.now() });
      ch.close();
    }
  } catch {
    // Ignore unsupported BroadcastChannel environments
  }
  try {
    localStorage.setItem('worksphere_last_sync', String(Date.now()));
  } catch {
    // Ignore storage quota errors
  }
};

let activeRefreshPromise: Promise<string | null> | null = null;

async function tryRefreshAccessToken(baseUrl: string): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  if (activeRefreshPromise) return activeRefreshPromise;

  const useLocal = !!localStorage.getItem('worksphere_refresh');
  const refreshToken = useLocal
    ? localStorage.getItem('worksphere_refresh')
    : sessionStorage.getItem('worksphere_refresh');
  if (!refreshToken) return null;

  activeRefreshPromise = (async () => {
    try {
      const resp = await fetch(`${baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!resp.ok) return null;
      const payload = await resp.json().catch(() => null);
      const newToken = payload?.data?.token;
      if (newToken) {
        const storage = useLocal ? localStorage : sessionStorage;
        storage.setItem('worksphere_token', newToken);
        return newToken as string;
      }
      return null;
    } catch {
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

async function request<T>(
  endpoint: string,
  options: RequestInit & { timeoutMs?: number; _retriedAuth?: boolean } = {}
): Promise<T> {
  let token: string | null = null;
  if (typeof window !== 'undefined') {
    token = localStorage.getItem('worksphere_token') || sessionStorage.getItem('worksphere_token');
  }

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
    ...options.headers,
  };

  const baseUrl = getBaseUrl();
  const url = endpoint.startsWith('http')
    ? endpoint
    : `${baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutMs = options.timeoutMs ?? 45000;
  const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers,
      signal: options.signal || controller?.signal,
    });
  } catch (err: any) {
    if (err?.name === 'AbortError' || String(err?.message || '').toLowerCase().includes('aborted')) {
      throw new ApiError(
        'Server took too long to respond (if Render free tier was waking up, please click again).',
        504
      );
    }
    throw err;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  const isAuthEndpoint =
    endpoint.includes('/auth/login') ||
    endpoint.includes('/auth/refresh') ||
    endpoint.includes('/auth/verify') ||
    endpoint.includes('/auth/visitor');

  if (res.status === 401 && typeof window !== 'undefined' && !isAuthEndpoint) {
    if (!options._retriedAuth) {
      const refreshed = await tryRefreshAccessToken(baseUrl);
      if (refreshed) {
        return request<T>(endpoint, { ...options, _retriedAuth: true });
      }
    }
    if (!window.location.pathname.includes('/login')) {
      console.warn('[API] Session expired or invalid.');
      window.dispatchEvent(new Event('worksphere:session-expired'));
    }
  }

  const contentType = res.headers.get('content-type');
  if (contentType && contentType.includes('text/csv')) {
    const textData = await res.text();
    return textData as any;
  }

  const json = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new ApiError(json.message || `Request failed with status ${res.status}`, res.status, json);
  }

  return json;
}

export const api = {
  get: <T>(
    endpoint: string,
    options?: RequestInit & { noCache?: boolean; ttlMs?: number; swr?: boolean }
  ): Promise<T> => {
    const shouldCache = !options?.noCache && (!options?.cache || options.cache !== 'no-store');
    const cacheKey = endpoint;

    const launchNetwork = () => {
      const existing = inFlightGets.get(cacheKey);
      if (existing) return existing as Promise<T>;

      const reqPromise = request<T>(endpoint, { method: 'GET', ...options })
        .then((res) => {
          if (shouldCache) {
            const ttl = options?.ttlMs || 30000; // 30 seconds default SWR window
            clientCache.set(cacheKey, { data: res, expiry: Date.now() + ttl });
          }
          return res;
        })
        .finally(() => {
          inFlightGets.delete(cacheKey);
        });

      inFlightGets.set(cacheKey, reqPromise);
      return reqPromise;
    };

    if (shouldCache) {
      const cached = clientCache.get(cacheKey);
      if (cached) {
        if (Date.now() < cached.expiry) {
          return Promise.resolve(cached.data as T);
        }
        // Serve stale cached payload immediately if caller opts into SWR, while revalidating silently
        if (options?.swr) {
          launchNetwork().catch(() => null);
          return Promise.resolve(cached.data as T);
        }
      }
    }

    return launchNetwork();
  },

  post: async <T>(endpoint: string, body?: any, options?: RequestInit & { timeoutMs?: number }): Promise<T> => {
    clearClientCache();
    const res = await request<T>(endpoint, { method: 'POST', body: JSON.stringify(body), ...options });
    clearClientCache();
    broadcastWorkspaceSync();
    return res;
  },

  patch: async <T>(endpoint: string, body?: any, options?: RequestInit & { timeoutMs?: number }): Promise<T> => {
    clearClientCache();
    const res = await request<T>(endpoint, { method: 'PATCH', body: JSON.stringify(body), ...options });
    clearClientCache();
    broadcastWorkspaceSync();
    return res;
  },

  delete: async <T>(endpoint: string, options?: RequestInit & { timeoutMs?: number }): Promise<T> => {
    clearClientCache();
    const res = await request<T>(endpoint, { method: 'DELETE', ...options });
    clearClientCache();
    broadcastWorkspaceSync();
    return res;
  },
};
