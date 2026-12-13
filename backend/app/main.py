from fastapi import FastAPI
# подключаем middleware для настройки CORS, чтобы фронтенд мог отправлять запросы на бэкенд
from fastapi.middleware.cors import CORSMiddleware
from app.db.session import engine, Base
from app.models import models
from app.api.endpoints import router
# подключаем роутер аутентификации с маршрутами /auth/...
from app.api.auth import router as auth_router

# Автоматическое создание всех таблиц в PostgreSQL при запуске
Base.metadata.create_all(bind=engine)

app = FastAPI(title="TravelBroke API", description="API для портала командировок")

# список разрешённых адресов фронтенда (Vite запускается на 5173 порту)
origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

# регистрируем CORS middleware в приложении FastAPI
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,       # разрешаем запросы только с указанных источников из списка origins
    allow_credentials=True,    # разрешаем передачу авторизационных данных / заголовков (например, Authorization)
    allow_methods=["*"],         # разрешаем все HTTP-методы (GET, POST, PUT, DELETE, OPTIONS и т.д.)
    allow_headers=["*"],         # разрешаем все HTTP-заголовки
)

# подключаем маршруты авторизации (/api/auth/register, /login, /refresh, /logout, /me)
app.include_router(auth_router, prefix="/api")
# подключаем все маршруты из router с общим префиксом /api (например, /api/trips)
app.include_router(router, prefix="/api")

# корневой маршрут для быстрой проверки (healthcheck), что сервер запущен и отвечает
@app.get("/")
def read_root():
    return {"message": "Сервер TravelBroke успешно запущен, таблицы созданы!"}