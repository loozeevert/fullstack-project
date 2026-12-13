// контекст авторизации: хранит текущего пользователя, статус сессии и методы входа/регистрации/выхода
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  getCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
  type AuthUser,
  type LoginPayload,
  type RegisterPayload,
} from '../api/auth';
import { tokenStorage } from '../api/client';

// структура значений, доступных любому компоненту через useAuth()
interface AuthContextValue {
  // текущий авторизованный пользователь или null, если вход не выполнен
  user: AuthUser | null;
  // true во время первичной проверки токена при загрузке приложения
  isLoading: boolean;
  // признак того, что пользователь авторизован
  isAuthenticated: boolean;
  // вспомогательные флаги ролей для удобных проверок в интерфейсе
  isManager: boolean;
  isEmployee: boolean;
  // вход по email и паролю
  login: (payload: LoginPayload) => Promise<AuthUser>;
  // регистрация нового пользователя с автоматическим входом
  register: (payload: RegisterPayload) => Promise<AuthUser>;
  // выход из системы с отзывом refresh-токена на сервере
  logout: () => Promise<void>;
  // принудительное обновление данных профиля пользователя с /api/auth/me
  refreshUser: () => Promise<AuthUser | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // состояние профиля текущего пользователя
  const [user, setUser] = useState<AuthUser | null>(null);
  // флаг проверки активной сессии при старте приложения
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // запрашивает профиль текущего пользователя, если в localStorage есть access-токен
  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    const accessToken = tokenStorage.getAccessToken();
    // если токена нет — сессия не активна, на бэкенд лишний запрос не шлём
    if (!accessToken) {
      setUser(null);
      return null;
    }

    try {
      const currentUser = await getCurrentUser();
      setUser(currentUser);
      return currentUser;
    } catch {
      // если access и refresh токены невалидны или протухли — сбрасываем сессию
      tokenStorage.clearTokens();
      setUser(null);
      return null;
    }
  }, []);

  // при монтировании приложения проверяем, не сохранён ли валидный токен с прошлой сессии
  useEffect(() => {
    let isMounted = true;

    const initAuth = async () => {
      setIsLoading(true);
      const loadedUser = await refreshUser();
      if (isMounted) {
        setUser(loadedUser);
        setIsLoading(false);
      }
    };

    void initAuth();

    return () => {
      isMounted = false;
    };
  }, [refreshUser]);

  // обработчик входа: вызывает /api/auth/login и сохраняет пользователя в состоянии
  const login = useCallback(async (payload: LoginPayload): Promise<AuthUser> => {
    const loggedInUser = await loginUser(payload);
    setUser(loggedInUser);
    return loggedInUser;
  }, []);

  // обработчик регистрации: создаёт аккаунт через /api/auth/register и сразу логинит пользователя
  const register = useCallback(async (payload: RegisterPayload): Promise<AuthUser> => {
    const registeredUser = await registerUser(payload);
    setUser(registeredUser);
    return registeredUser;
  }, []);

  // обработчик выхода: отзывает refresh-токен через /api/auth/logout и очищает user в состоянии
  const logout = useCallback(async (): Promise<void> => {
    await logoutUser();
    setUser(null);
  }, []);

  // мемоизируем значение контекста, чтобы избежать лишних ререндеров дочерних компонентов
  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user),
      isManager: user?.role === 'manager',
      isEmployee: user?.role === 'employee',
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, isLoading, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// кастомный хук для удобного доступа к контексту авторизации из любого компонента
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth должен использоваться внутри AuthProvider');
  }
  return ctx;
}