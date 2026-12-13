from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String
from datetime import datetime
from sqlalchemy.orm import relationship
from app.db.session import Base


# модель пользователя системы для аутентификации и разграничения доступа
class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    full_name = Column(String, nullable=False)
    hashed_password = Column(String, nullable=False)
    role = Column(String, nullable=False, default="employee")
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    # связь один-ко-многим с поездками, принадлежащими пользователю
    trips = relationship("Trip", back_populates="owner")
    # связь один-ко-многим с refresh-токенами пользователя (при удалении пользователя удаляются его токены)
    refresh_tokens = relationship("RefreshToken", back_populates="user", cascade="all, delete-orphan")


# модель refresh-токенов для обновления access token и отзыва сессий
class RefreshToken(Base):
    __tablename__ = "refresh_tokens"

    id = Column(Integer, primary_key=True, index=True)
    # внешний ключ на владельца токена
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String, unique=True, index=True, nullable=False)
    expires_at = Column(DateTime, nullable=False)
    revoked = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    # обратная связь многие-к-одному с пользователем
    user = relationship("User", back_populates="refresh_tokens")


# модель бюджета подразделения
class DepartmentBudget(Base):
    __tablename__ = "departments"

    id = Column(Integer, primary_key=True, index=True)
    department = Column(String, unique=True, index=True, nullable=False)
    allocated = Column(Float, nullable=False, default=0.0)
    spent = Column(Float, nullable=False, default=0.0)

    # связь один-ко-многим с поездками подразделения
    trips = relationship("Trip", back_populates="department_rel", cascade="all, delete-orphan")


# модель командировки
class Trip(Base):
    __tablename__ = "trips"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String, unique=True, index=True, nullable=False) # например, TRP-201 или SZN-3
    title = Column(String, nullable=False)
    destination = Column(String, nullable=False)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    advance_amount = Column(Float, nullable=False, default=0.0)
    status = Column(String, nullable=False, default="PENDING") # PENDING, APPROVED, COMPLETED, REJECTED
    employee_name = Column(String, nullable=False)

    # внешний ключ на подразделение (при удалении подразделения поле обнуляется)
    department_id = Column(Integer, ForeignKey("departments.id", ondelete="SET NULL"), nullable=True)
    # внешний ключ на пользователя-владельца поездки (при удалении пользователя поле обнуляется)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    # связь многие-к-одному с подразделением
    department_rel = relationship("DepartmentBudget", back_populates="trips")
    # связь многие-к-одному с пользователем-владельцем поездки
    owner = relationship("User", back_populates="trips")
    # связь один-ко-многим с расходами поездки
    expenses = relationship("Expense", back_populates="trip", cascade="all, delete-orphan")


# модель расхода по командировке
class Expense(Base):
    __tablename__ = "expenses"

    id = Column(Integer, primary_key=True, index=True)
    # внешний ключ на поездку (при удалении поездки удаляются и её расходы)
    trip_id = Column(Integer, ForeignKey("trips.id", ondelete="CASCADE"), nullable=False)
    category = Column(String, nullable=False) # Билеты, Отель, Суточные и т.д.
    amount = Column(Float, nullable=False)
    expense_date = Column(Date, nullable=False)
    # необязательная ссылка на чек или имя файла
    receipt_url = Column(String, nullable=True) # ссылка на фото чека или имя файла
    # необязательное описание расхода
    description = Column(String, nullable=True)

    # связь многие-к-одному с поездкой
    trip = relationship("Trip", back_populates="expenses")