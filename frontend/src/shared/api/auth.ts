// импортируем наш базовый api-клиент и хранилище jwt-токенов
import { apiRequest, tokenStorage } from './client';

// допустимые роли пользователя в системе rbac
export type UserRole = 'employee' | 'manager';

// публичные данные пользователя, соответствующие схеме UserResponse из fastapi
export interface AuthUser {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
}

// ответ эндпоинтов /auth/login и /auth/register (соответствует TokenResponse)
export interface AuthTokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  user: AuthUser;
}

// данные формы входа по email и паролю
export interface LoginPayload {
  email: string;
  password: string;
}

// данные формы регистрации нового пользователя
export interface RegisterPayload {
  email: string;
  full_name: string;
  password: string;
  role?: UserRole;
}

// выполняет вход в систему: отправляет логин/пароль, сохраняет access и refresh токены и возвращает профиль
export async function loginUser(payload: LoginPayload): Promise<AuthUser> {
  // нормализуем email и передаём skipAuth: true, так как токенов ещё может не быть или они протухли
  const response = await apiRequest<AuthTokenResponse>('/auth/login', {
    method: 'POST',
    skipAuth: true,
    body: {
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
    },
  });

  // сохраняем оба токена в localStorage для последующих запросов и автообновления
  tokenStorage.setTokens(response.access_token, response.refresh_token);
  return response.user;
}

// регистрирует нового пользователя и сразу авторизует его полученной парой токенов
export async function registerUser(payload: RegisterPayload): Promise<AuthUser> {
  const response = await apiRequest<AuthTokenResponse>('/auth/register', {
    method: 'POST',
    skipAuth: true,
    body: {
      email: payload.email.trim().toLowerCase(),
      full_name: payload.full_name.trim(),
      password: payload.password,
      role: payload.role ?? 'employee',
    },
  });

  // сохраняем выданные токены, чтобы пользователь сразу мог работать с защищёнными маршрутами
  tokenStorage.setTokens(response.access_token, response.refresh_token);
  return response.user;
}

// запрашивает профиль текущего авторизованного пользователя по access-токену
export async function getCurrentUser(): Promise<AuthUser> {
  return apiRequest<AuthUser>('/auth/me', {
    method: 'GET',
  });
}

// завершает сессию: отзывает refresh-токен на бэкенде и очищает токены в localStorage
export async function logoutUser(): Promise<void> {
  const refreshToken = tokenStorage.getRefreshToken();

  // если refresh-токен сохранён — просим бэкенд пометить его revoked=True
  if (refreshToken) {
    try {
      await apiRequest<{ message?: string }>('/auth/logout', {
        method: 'POST',
        skipAuth: true,
        body: { refresh_token: refreshToken },
      });
    } catch {
      // даже если токен уже протух или сервер недоступен, локальную сессию всё равно очищаем
    }
  }

  // удаляем access и refresh токены из браузера
  tokenStorage.clearTokens();
}