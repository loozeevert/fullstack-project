// базовый url api: берётся из переменной окружения VITE_API_URL или по умолчанию указывает на локальный fastapi
const API_BASE_URL =
  import.meta.env.VITE_API_URL?.replace(/\/+$/, '') || 'http://127.0.0.1:8000/api';

// ключи для хранения пары jwt-токенов в localStorage браузера
const ACCESS_TOKEN_KEY = 'travelbroke_access_token';
const REFRESH_TOKEN_KEY = 'travelbroke_refresh_token';

// кастомный класс ошибки api: хранит http-статус и исходный detail от бэкенда для обработки в ui
export class ApiError extends Error {
  status: number;
  detail: unknown;

  constructor(message: string, status: number, detail?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

// вспомогательный объект для чтения, записи и очистки access- и refresh-токенов в localStorage
export const tokenStorage = {
  // возвращает текущий access-токен для заголовка authorization
  getAccessToken(): string | null {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  },
  // возвращает сохранённый refresh-токен для обновления пары или выхода из сессии
  getRefreshToken(): string | null {
    return localStorage.getItem(REFRESH_TOKEN_KEY);
  },
  // сохраняет новую пару токенов после входа, регистрации или ротации по /auth/refresh
  setTokens(accessToken: string, refreshToken: string): void {
    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  },
  // удаляет оба токена из localStorage при выходе или невалидной/протухшей сессии
  clearTokens(): void {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  },
};

// превращает detail из ответа fastapi (строку, массив ошибок pydantic 422 или объект) в читаемый текст
function formatErrorDetail(data: unknown, fallbackStatus: number): string {
  // если тело ответа пустое или не является объектом — возвращаем общий текст со статусом
  if (!data || typeof data !== 'object') {
    return `Ошибка запроса (HTTP ${fallbackStatus})`;
  }

  const detail = (data as { detail?: unknown }).detail;

  // если fastapi вернул готовое текстовое сообщение в detail (например, 401 или 403) — отдаём его
  if (typeof detail === 'string' && detail.trim()) {
    return detail;
  }

  // при ошибках валидации (422) detail приходит массивом объектов с полями loc и msg
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => {
        if (item && typeof item === 'object' && 'msg' in item) {
          // отбрасываем первый элемент loc (обычно 'body') и собираем путь до поля через точку
          const loc = Array.isArray((item as { loc?: unknown }).loc)
            ? ((item as { loc: unknown[] }).loc).slice(1).join('.')
            : '';
          const msg = String((item as { msg: unknown }).msg);
          return loc ? `${loc}: ${msg}` : msg;
        }
        return null;
      })
      .filter((x): x is string => Boolean(x));

    if (messages.length > 0) {
      return messages.join('; ');
    }
  }

  return `Ошибка запроса (HTTP ${fallbackStatus})`;
}

// запрашивает новую пару access + refresh токенов по текущему refresh-токену без бесконечного цикла
async function refreshAccessToken(): Promise<boolean> {
  const refreshToken = tokenStorage.getRefreshToken();
  // если refresh-токена нет, обновить сессию невозможно
  if (!refreshToken) {
    return false;
  }

  try {
    // отправляем refresh-токен на эндпоинт ротации /api/auth/refresh
    const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });

    // если refresh-токен отозван, протух или недействителен — чистим локальные токены
    if (!response.ok) {
      tokenStorage.clearTokens();
      return false;
    }

    const data = (await response.json()) as {
      access_token?: string;
      refresh_token?: string;
    };

    // проверяем, что сервер действительно вернул оба новых токена
    if (!data.access_token || !data.refresh_token) {
      tokenStorage.clearTokens();
      return false;
    }

    // сохраняем обновлённую пару токенов (старый refresh на бэкенде уже помечен revoked=True)
    tokenStorage.setTokens(data.access_token, data.refresh_token);
    return true;
  } catch {
    // сетевая ошибка при попытке обновить токен
    return false;
  }
}

// опции запроса поверх стандартного fetch RequestInit
export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  // тело запроса, которое при необходимости сериализуется в json
  body?: unknown;
  // позволяет не подставлять bearer-токен (например, для публичных эндпоинтов)
  skipAuth?: boolean;
  // служебный флаг: показывает, что запрос уже повторялся после успешного /auth/refresh
  _retryAfterRefresh?: boolean;
}

// универсальная функция выполнения запросов к fastapi с подстановкой jwt, ретраем по refresh и разбором ошибок
export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const { body, skipAuth = false, _retryAfterRefresh = false, headers, ...rest } = options;

  // собираем заголовки запроса и при наличии тела выставляем content-type: application/json
  const requestHeaders = new Headers(headers);
  if (body !== undefined && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json');
  }

  // если авторизация не отключена явно — прикрепляем bearer access_token из хранилища
  if (!skipAuth) {
    const accessToken = tokenStorage.getAccessToken();
    if (accessToken) {
      requestHeaders.set('Authorization', `Bearer ${accessToken}`);
    }
  }

  // гарантируем ведущий слэш у пути и отправляем запрос на бэкенд
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    ...rest,
    headers: requestHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  // если access-токен протух (401) и это первая попытка — пробуем обновить через /auth/refresh и повторить запрос
  if (response.status === 401 && !skipAuth && !_retryAfterRefresh) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      return apiRequest<T>(path, { ...options, _retryAfterRefresh: true });
    }
  }

  // безопасно парсим тело ответа (json или текст), чтобы вытащить detail даже при ошибке
  let parsedBody: unknown = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      parsedBody = await response.json();
    } catch {
      parsedBody = null;
    }
  } else {
    try {
      parsedBody = await response.text();
    } catch {
      parsedBody = null;
    }
  }

  // если http-статус неуспешный — формируем понятное сообщение и выбрасываем ApiError
  if (!response.ok) {
    const message =
      response.status === 403
        ? formatErrorDetail(parsedBody, 403) || 'Недостаточно прав для выполнения действия'
        : formatErrorDetail(parsedBody, response.status);
    throw new ApiError(message, response.status, parsedBody);
  }

  return parsedBody as T;
}