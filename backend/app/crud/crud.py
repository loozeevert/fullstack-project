from sqlalchemy.orm import Session
from app.models import models
from app.schemas import schemas


# функции для работы с подразделениями
# возвращает одно подразделение по его id или none, если запись не найдена
def get_department(db: Session, department_id: int):
    return db.query(models.DepartmentBudget).filter(models.DepartmentBudget.id == department_id).first()


# возвращает список подразделений с учётом пагинации (skip и limit)
def get_departments(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.DepartmentBudget).offset(skip).limit(limit).all()


# создаёт новую запись подразделения с бюджетом и сохраняет её в бд
def create_department(db: Session, department: schemas.DepartmentCreate):
    # распаковываем поля pydantic-схемы в orm-модель departmentbudget
    db_department = models.DepartmentBudget(**department.model_dump())
    db.add(db_department)
    db.commit()
    db.refresh(db_department)
    return db_department


# функции для работы с поездками
# возвращает список поездок с пагинацией; если задан owner_id, фильтрует только поездки этого пользователя
def get_trips(db: Session, skip: int = 0, limit: int = 100, owner_id: int | None = None):
    query = db.query(models.Trip)
    # для обычных сотрудников передаём owner_id, чтобы ограничить выборку их собственными поездками
    if owner_id is not None:
        query = query.filter(models.Trip.owner_id == owner_id)
    return query.offset(skip).limit(limit).all()


# создаёт новую поездку в бд и привязывает её к владельцу owner_id, если он передан
def create_trip(db: Session, trip: schemas.TripCreate, owner_id: int | None = None):
    # формируем словарь данных из схемы и при необходимости подставляем владельца поездки
    trip_data = trip.model_dump()
    if owner_id is not None:
        trip_data["owner_id"] = owner_id
    db_trip = models.Trip(**trip_data)
    db.add(db_trip)
    db.commit()
    db.refresh(db_trip)
    return db_trip


# возвращает одну поездку по id или none, если поездка не найдена
def get_trip(db: Session, trip_id: int):
    return db.query(models.Trip).filter(models.Trip.id == trip_id).first()


# логика для обновления и удаления поездок
# обновляет поля существующей поездки по её id на новые значения из trip_data
def update_trip(db: Session, trip_id: int, trip_data: schemas.TripCreate):
    db_trip = get_trip(db, trip_id)
    if db_trip:
        # обновляем все переданные поля на новые значения и сохраняем изменения в бд
        for key, value in trip_data.model_dump().items():
            setattr(db_trip, key, value)
        db.commit()
        db.refresh(db_trip)
    return db_trip


# удаляет поездку по id из бд и возвращает удалённый объект (или none, если не найдена)
def delete_trip(db: Session, trip_id: int):
    db_trip = get_trip(db, trip_id)
    if db_trip:
        db.delete(db_trip)
        db.commit()
    return db_trip