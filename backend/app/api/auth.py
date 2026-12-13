from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_current_user,
    hash_password,
    hash_token,
    verify_password,
)
from app.db.session import get_db
from app.models.models import RefreshToken, User
from app.schemas.schemas import (
    RefreshTokenRequest,
    TokenResponse,
    UserCreate,
    UserLogin,
    UserResponse,
)

router = APIRouter(prefix="/auth", tags=["Auth"])


# вспомогательная функция: выпускает пару access + refresh токенов и сохраняет хеш refresh в бд
def _issue_token_pair(db: Session, user: User) -> TokenResponse:
    # генерируем короткоживущий access-токен и долгоживущий refresh-токен с датой истечения
    access_token = create_access_token(user_id=user.id, role=user.role)
    refresh_token, expires_at = create_refresh_token(user_id=user.id, role=user.role)

    # сохраняем в бд только sha256-хеш refresh-токена, чтобы при утечке бд нельзя было забрать сессию
    db_token = RefreshToken(
        user_id=user.id,
        token_hash=hash_token(refresh_token),
        expires_at=expires_at,
        revoked=False,
    )
    db.add(db_token)
    db.commit()

    # возвращаем оба токена и актуальные данные пользователя
    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=UserResponse.model_validate(user),
    )


# регистрирует нового пользователя и сразу возвращает пару токенов
@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserCreate, db: Session = Depends(get_db)):
    # нормализуем email и проверяем, нет ли уже такого аккаунта в системе
    normalized_email = payload.email.lower().strip()
    existing_user = db.query(User).filter(User.email == normalized_email).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Пользователь с таким email уже зарегистрирован",
        )

    # ограничиваем роль допустимыми значениями, чтобы нельзя было записать произвольную строку
    normalized_role = payload.role if payload.role in {"employee", "manager"} else "employee"

    # создаём пользователя с захешированным паролем через bcrypt
    user = User(
        email=normalized_email,
        full_name=payload.full_name.strip(),
        hashed_password=hash_password(payload.password),
        role=normalized_role,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    # сразу выдаём пару токенов, чтобы фронтенд мог залогинить пользователя после регистрации
    return _issue_token_pair(db, user)


# аутентифицирует пользователя по email и паролю и выдаёт новую пару токенов
@router.post("/login", response_model=TokenResponse)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    # ищем пользователя по нормализованному email и сверяем пароль с хешем
    normalized_email = payload.email.lower().strip()
    user = db.query(User).filter(User.email == normalized_email).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Неверный email или пароль",
        )

    # проверяем, не отключён ли аккаунт
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Аккаунт деактивирован",
        )

    return _issue_token_pair(db, user)


# обновляет пару токенов по refresh-токену с ротацией (старый refresh отзывается)
@router.post("/refresh", response_model=TokenResponse)
def refresh_tokens(payload: RefreshTokenRequest, db: Session = Depends(get_db)):
    # проверяем подпись, срок действия и то, что передан именно refresh-токен
    token_data = decode_token(payload.refresh_token, expected_type="refresh")
    token_hash = hash_token(payload.refresh_token)

    # проверяем запись токена в бд: он должен существовать, не быть отозванным и не протухнуть
    db_token = db.query(RefreshToken).filter(RefreshToken.token_hash == token_hash).first()
    if (
        db_token is None
        or db_token.revoked
        or db_token.expires_at <= datetime.utcnow()
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh-токен недействителен, отозван или истёк",
        )

    # убеждаемся, что владелец токена всё ещё существует и активен
    user = db.query(User).filter(User.id == int(token_data["sub"])).first()
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Пользователь не найден или деактивирован",
        )

    # помечаем использованный refresh-токен как отозванный и выпускаем свежую пару
    db_token.revoked = True
    db.add(db_token)
    db.commit()

    return _issue_token_pair(db, user)


# отзывает refresh-токен при выходе пользователя из сессии
@router.post("/logout", status_code=status.HTTP_200_OK)
def logout(payload: RefreshTokenRequest, db: Session = Depends(get_db)):
    # ищем токен по хешу и помечаем revoked=True, если он ещё не отозван
    token_hash = hash_token(payload.refresh_token)
    db_token = db.query(RefreshToken).filter(RefreshToken.token_hash == token_hash).first()

    if db_token and not db_token.revoked:
        db_token.revoked = True
        db.add(db_token)
        db.commit()

    return {"message": "Выход выполнен, refresh-токен отозван"}


# возвращает профиль текущего пользователя по валидному access-токену
@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user