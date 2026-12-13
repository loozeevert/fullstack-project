from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import get_current_user, require_roles
from app.crud import crud
from app.db.session import get_db
from app.models.models import Trip, User
from app.schemas import schemas

router = APIRouter()


# проверяет, что текущий пользователь является владельцем поездки либо имеет роль manager
def _ensure_trip_owner_or_manager(db_trip: Trip, current_user: User) -> None:
    # менеджеру разрешён доступ к поездкам любых сотрудников
    if current_user.role == "manager":
        return
    # обычному сотруднику разрешаем работать только с поездками, где он указан владельцем
    if db_trip.owner_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Недостаточно прав для работы с этой поездкой",
        )


# маршруты для подразделений
# создаёт новое подразделение и его бюджет (доступно только пользователям с ролью manager)
@router.post("/departments/", response_model=schemas.DepartmentResponse, status_code=201)
def create_department(
    department: schemas.DepartmentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("manager")),
):
    # делегируем создание подразделения в crud-слой после проверки прав менеджера
    return crud.create_department(db=db, department=department)


# возвращает список подразделений с пагинацией для любого авторизованного пользователя
@router.get("/departments/", response_model=List[schemas.DepartmentResponse])
def read_departments(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # получаем список подразделений с учётом смещения и лимита записей
    return crud.get_departments(db, skip=skip, limit=limit)


# возвращает информацию о конкретном подразделении по его id
@router.get("/departments/{department_id}", response_model=schemas.DepartmentResponse)
def read_department(
    department_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # ищем подразделение в бд и возвращаем 404, если запись не найдена
    db_department = crud.get_department(db, department_id=department_id)
    if db_department is None:
        raise HTTPException(status_code=404, detail="Подразделение не найдено")
    return db_department


# маршруты для поездок
# создаёт новую командировку и привязывает её к текущему авторизованному пользователю
@router.post("/trips/", response_model=schemas.TripResponse, status_code=201)
def create_trip(
    trip: schemas.TripCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # если crud.create_trip принимает owner_id, передаём id текущего пользователя; иначе проставляем на объекте
    try:
        return crud.create_trip(db=db, trip=trip, owner_id=current_user.id)
    except TypeError:
        db_trip = crud.create_trip(db=db, trip=trip)
        db_trip.owner_id = current_user.id
        db.add(db_trip)
        db.commit()
        db.refresh(db_trip)
        return db_trip


# возвращает список поездок: менеджер видит все, сотрудник — только свои по owner_id
@router.get("/trips/", response_model=List[schemas.TripResponse])
def read_trips(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # для роли manager отдаём полный список поездок из crud-слоя
    if current_user.role == "manager":
        return crud.get_trips(db, skip=skip, limit=limit)

    # для обычного сотрудника фильтруем поездки по владельцу, чтобы скрыть чужие командировки
    try:
        return crud.get_trips(db, skip=skip, limit=limit, owner_id=current_user.id)
    except TypeError:
        return (
            db.query(Trip)
            .filter(Trip.owner_id == current_user.id)
            .offset(skip)
            .limit(limit)
            .all()
        )


# возвращает конкретную поездку по id, если пользователь её владелец или менеджер
@router.get("/trips/{trip_id}", response_model=schemas.TripResponse)
def read_trip(
    trip_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # сначала проверяем существование поездки, затем проверяем права доступа к ней
    db_trip = crud.get_trip(db, trip_id=trip_id)
    if db_trip is None:
        raise HTTPException(status_code=404, detail="Поездка не найдена")
    _ensure_trip_owner_or_manager(db_trip, current_user)
    return db_trip


# маршруты для обновления и удаления поездок
# обновляет данные поездки (доступно только владельцу поездки или менеджеру)
@router.put("/trips/{trip_id}", response_model=schemas.TripResponse)
def update_trip(
    trip_id: int,
    trip: schemas.TripCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # проверяем, что поездка существует и текущий пользователь имеет право её менять
    db_trip = crud.get_trip(db, trip_id=trip_id)
    if db_trip is None:
        raise HTTPException(status_code=404, detail="Поездка не найдена")
    _ensure_trip_owner_or_manager(db_trip, current_user)
    return crud.update_trip(db=db, trip_id=trip_id, trip_data=trip)


# удаляет поездку по id (доступно только владельцу поездки или менеджеру)
@router.delete("/trips/{trip_id}")
def delete_trip(
    trip_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # проверяем существование поездки и права на удаление перед вызовом crud.delete_trip
    db_trip = crud.get_trip(db, trip_id=trip_id)
    if db_trip is None:
        raise HTTPException(status_code=404, detail="Поездка не найдена")
    _ensure_trip_owner_or_manager(db_trip, current_user)
    crud.delete_trip(db=db, trip_id=trip_id)
    return {"message": f"Поездка с ID {trip_id} успешно удалена"}