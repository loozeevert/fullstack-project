from pydantic import BaseModel, ConfigDict
from datetime import date
from typing import Optional


# схема входных данных для регистрации нового пользователя
class UserCreate(BaseModel):
    email: str
    full_name: str
    password: str
    role: str = "employee"


# схема входных данных для аутентификации пользователя по email и паролю
class UserLogin(BaseModel):
    email: str
    password: str


# схема ответа с публичными данными пользователя без пароля и его хеша
class UserResponse(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    is_active: bool

    # разрешаем pydantic брать значения полей напрямую из атрибутов orm-объекта
    model_config = ConfigDict(from_attributes=True)


# схема ответа при выдаче и обновлении пары access и refresh токенов
class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserResponse


# схема запроса с refresh токеном для обновления access токена или выхода из сессии
class RefreshTokenRequest(BaseModel):
    refresh_token: str


# базовая схема данных подразделения и его бюджета
class DepartmentBase(BaseModel):
    department: str
    allocated: float
    spent: float = 0.0


# схема создания нового подразделения
class DepartmentCreate(DepartmentBase):
    pass


# схема ответа с данными подразделения и его id
class DepartmentResponse(DepartmentBase):
    id: int

    model_config = ConfigDict(from_attributes=True)


# базовая схема данных командировки
class TripBase(BaseModel):
    code: str
    title: str
    destination: str
    start_date: date
    end_date: date
    advance_amount: float = 0.0
    status: str = "PENDING"
    employee_name: str
    # необязательный идентификатор подразделения
    department_id: Optional[int] = None


# схема создания новой командировки
class TripCreate(TripBase):
    pass


# схема ответа с данными командировки, id и привязкой к владельцу
class TripResponse(TripBase):
    id: int
    # необязательный идентификатор пользователя-владельца поездки
    owner_id: Optional[int] = None

    # разрешаем pydantic считывать данные напрямую из атрибутов orm-моделей sqlalchemy
    model_config = ConfigDict(from_attributes=True)


# базовая схема данных расхода по командировке
class ExpenseBase(BaseModel):
    trip_id: int
    category: str
    amount: float
    expense_date: date
    # необязательная ссылка на чек или файл
    receipt_url: Optional[str] = None
    # необязательное описание расхода
    description: Optional[str] = None


# схема создания нового расхода
class ExpenseCreate(ExpenseBase):
    pass


# схема ответа с данными расхода и его id
class ExpenseResponse(ExpenseBase):
    id: int

    model_config = ConfigDict(from_attributes=True)