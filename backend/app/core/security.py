from datetime import datetime, timedelta, timezone
import hashlib
import uuid
from typing import Any, Callable
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from passlib.context import CryptContext
from sqlalchemy.orm import Session
from app.core.config import settings
from app.db.session import get_db
from app.models.models import User

# контекст хеширования паролей через bcrypt
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
# схема извлечения bearer-токена из заголовка authorization
bearer_scheme = HTTPBearer(auto_error=False)


# хеширует пароль пользователя перед сохранением в бд
def hash_password(password: str) -> str:
    return pwd_context.hash(password)


# сверяет открытый пароль с хешем из бд
def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


# вычисляет sha256-хеш refresh-токена для безопасного хранения в бд
def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


# создаёт короткоживущий jwt access token для доступа к защищённым эндпоинтам
def create_access_token(user_id: int, role: str) -> str:
    # вычисляем момент истечения токена в utc на основе минут из настроек
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    # формируем полезную нагрузку токена (subject, роль, тип токена и время жизни)
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "role": role,
        "type": "access",
        "exp": expire,
    }
    # подписываем payload секретным ключом по выбранному алгоритму и возвращаем строку токена
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


# создаёт долгоживущий jwt refresh token с уникальным jti и возвращает токен и дату истечения
def create_refresh_token(user_id: int, role: str) -> tuple[str, datetime]:
    expire = datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "role": role,
        "type": "refresh",
        "jti": str(uuid.uuid4()),
        "exp": expire,
    }
    token = jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    # возвращаем naive utc datetime, чтобы совпадал с колонкой expires_at в бд
    return token, expire.replace(tzinfo=None)


# декодирует jwt-токен и проверяет его подпись, срок действия и ожидаемый тип (access или refresh)
def decode_token(token: str, expected_type: str) -> dict[str, Any]:
    # пробуем расшифровать и проверить токен нашим секретным ключом и заданным алгоритмом
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    # если подпись неверна, токен протух или строка повреждена — выбрасываем 401
    except jwt.PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Недействительный или просроченный токен",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # проверяем, что тип токена совпадает с ожидаемым (например, access) и есть id пользователя в sub
    if payload.get("type") != expected_type or not payload.get("sub"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Неверный тип токена",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # возвращаем словарь с данными из токена
    return payload


# зависимость fastapi: извлекает bearer-токен, проверяет пользователя в бд и возвращает его
def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    # проверяем, что заголовок authorization передан и схема именно bearer
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Требуется авторизация",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # декодируем jwt и убеждаемся, что это именно access-токен
    payload = decode_token(credentials.credentials, expected_type="access")
    # ищем пользователя по id из поля sub (приводим к int, так как в jwt он хранится строкой)
    user = db.query(User).filter(User.id == int(payload["sub"])).first()

    # отклоняем запрос, если пользователь удалён из бд или его аккаунт отключён
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Пользователь не найден или деактивирован",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # возвращаем объект пользователя для дальнейшего использования в эндпоинте или проверке ролей
    return user


# фабрика зависимостей для проверки ролей пользователя (rbac)
def require_roles(*allowed_roles: str) -> Callable[[User], User]:
    # внутренняя зависимость, проверяющая роль текущего пользователя
    def role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Недостаточно прав для выполнения операции",
            )
        return current_user

    return role_checker