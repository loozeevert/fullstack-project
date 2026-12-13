#файл для загрузки конфигурации из .env файла
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    #переменная со значением по умолчанию
    PROJECT_NAME: str = "TravelBroke API"
    #переменная строго обязательна, Если pydentic не найдет её в .env файле, то сервер не запустится
    DATABASE_URL: str

    #секретный ключ для подписи JWT-токенов (берётся из .env, по умолчанию — запасное значение для разработки)
    SECRET_KEY: str = "dev-secret-key-change-me"
    #алгоритм подписи JWT
    ALGORITHM: str = "HS256"
    #время жизни access token в минутах
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    #время жизни refresh token в днях
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

#доходя до этой строки, он читает .env файл и загружает переменные в объект settings
settings = Settings()