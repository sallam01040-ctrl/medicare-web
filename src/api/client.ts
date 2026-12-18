import { fetchFirebasePhotoDataUrl, firebaseApiRequest } from '../firebase/firebaseApiBridge';
import { AuthResponse, ProblemDetail } from '../types/api';
import { ApiError } from './errors';

export { ApiError };

const ACCESS_TOKEN_KEY = 'medicare.accessToken';
const REFRESH_TOKEN_KEY = 'medicare.refreshToken';

export function shouldUseFirebaseBridge(): boolean {
  const mode = import.meta.env.VITE_API_MODE;
  if (mode === 'spring') return false;
  if (mode === 'firebase') return true;
  if (import.meta.env.MODE === 'test') {
    return false;
  }
  return true;
}

export const tokenStorage = {
  getAccessToken(): string | null {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  },
  getRefreshToken(): string | null {
    return localStorage.getItem(REFRESH_TOKEN_KEY);
  },
  setTokens(access: string, refresh: string) {
    localStorage.setItem(ACCESS_TOKEN_KEY, access);
    localStorage.setItem(REFRESH_TOKEN_KEY, refresh);
  },
  clear() {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  },
};

let refreshPromise: Promise<string | null> | null = null;
let onSessionExpiredCallback: (() => void) | null = null;

export function registerSessionExpiredHandler(cb: () => void) {
  onSessionExpiredCallback = cb;
}

function getLangHeader(): string {
  return localStorage.getItem('medicare.lang') === 'ar' ? 'ar' : 'en';
}

async function performSingleFlightRefresh(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise;
  }
  const rt = tokenStorage.getRefreshToken();
  if (!rt) {
    return null;
  }
  refreshPromise = (async () => {
    try {
      const res = await fetch('/api/v1/auth/refresh', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept-Language': getLangHeader(),
        },
        body: JSON.stringify({ refreshToken: rt }),
      });
      if (!res.ok) {
        tokenStorage.clear();
        onSessionExpiredCallback?.();
        return null;
      }
      const data = (await res.json()) as AuthResponse;
      tokenStorage.setTokens(data.accessToken, data.refreshToken);
      return data.accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

async function parseErrorResponse(res: Response): Promise<ApiError> {
  try {
    const json = (await res.json()) as ProblemDetail;
    return new ApiError({
      status: json.status ?? res.status,
      detail: json.detail || res.statusText || 'Request failed',
      code: json.code,
      errors: json.errors,
    });
  } catch {
    return new ApiError({
      status: res.status,
      detail: res.statusText || 'Request failed',
      code: 'INTERNAL_ERROR',
      errors: [],
    });
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    auth?: boolean;
    isFormData?: boolean;
  } = {},
): Promise<T> {
  if (shouldUseFirebaseBridge()) {
    return firebaseApiRequest<T>(path, options);
  }

  const { method = 'GET', body, auth = true, isFormData = false } = options;
  const isAuthPath = path.startsWith('/api/v1/auth/');

  const makeFetch = async (tokenOverride?: string | null) => {
    const headers: Record<string, string> = {
      'Accept-Language': getLangHeader(),
    };
    if (!isFormData && body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const token = tokenOverride !== undefined ? tokenOverride : tokenStorage.getAccessToken();
    if (auth && token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    return fetch(path, {
      method,
      headers,
      body:
        body === undefined
          ? undefined
          : isFormData
            ? (body as FormData)
            : JSON.stringify(body),
    });
  };

  let res = await makeFetch();

  if (res.status === 401 && auth && !isAuthPath && tokenStorage.getRefreshToken()) {
    const newAccess = await performSingleFlightRefresh();
    if (newAccess) {
      res = await makeFetch(newAccess);
    }
  }

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  if (!text) {
    return undefined as T;
  }
  return JSON.parse(text) as T;
}

export async function fetchAuthorizedBlobUrl(path: string): Promise<string | null> {
  if (shouldUseFirebaseBridge()) {
    return fetchFirebasePhotoDataUrl(path);
  }

  const token = tokenStorage.getAccessToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await fetch(path, { headers });
  if (!res.ok) return null;
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
