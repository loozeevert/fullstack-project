from datetime import datetime
import io
import os
import re
from typing import List, Optional
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from pydantic import BaseModel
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


# --- Распознавание чеков (OCR) ---

# схема ответа эндпоинта распознавания чека: что именно бэкенд возвращает фронтенду
class ReceiptParseResponse(BaseModel):
    amount: Optional[float] = None       # распознанная сумма в рублях
    date: Optional[str] = None         # распознанная дата в формате YYYY-MM-DD для удобного парсинга на фронте
    category: str = "OTHER"              # категория расхода: FOOD, HOTEL, TRANSPORT или OTHER
    description: Optional[str] = None  # краткое описание / строки чека для комментария
    raw_text: str = ""                   # исходный распознанный текст (для отладки/проверки)
    ocr_engine: str = "fallback"         # какой движок/способ сработал (pytesseract или fallback по имени файла)


# настраивает путь к системному бинарнику Tesseract OCR на Windows, если он не попал в PATH
def _configure_tesseract() -> None:
    try:
        import pytesseract

        # стандартный путь установки Tesseract OCR через winget / установщик для Windows
        default_path = r"C:\Program Files\Tesseract-OCR\tesseract.exe"
        if not pytesseract.pytesseract.tesseract_cmd or not os.path.exists(
            pytesseract.pytesseract.tesseract_cmd
        ):
            if os.path.exists(default_path):
                pytesseract.pytesseract.tesseract_cmd = default_path
    except Exception:
        # если pytesseract не установлен, ничего не ломаем — дальше сработает фолбэк по имени файла
        pass


# извлекает текст напрямую из изображения через Pillow + pytesseract;
# если OCR недоступен или текст пуст, возвращает имя файла для запасного разбора
def _extract_text_from_image(content: bytes, filename: str) -> tuple[str, str]:
    try:
        from PIL import Image
        import pytesseract

        _configure_tesseract()
        # открываем байты загруженного файла как изображение (PNG, JPG и др.)
        image = Image.open(io.BytesIO(content))

        # пробуем распознать текст сначала в связке русский+английский,
        # затем только английский, затем язык по умолчанию (если rus.traineddata не установлен)
        for lang in ("rus+eng", "eng", None):
            try:
                text = (
                    pytesseract.image_to_string(image, lang=lang)
                    if lang
                    else pytesseract.image_to_string(image)
                )
                cleaned = (text or "").strip()
                if cleaned:
                    return cleaned, f"pytesseract ({lang or 'default'})"
            except Exception:
                continue
    except ImportError:
        # библиотеки pillow / pytesseract не установлены в окружении
        pass
    except Exception:
        # ошибка открытия или чтения картинки
        pass

    # запасной вариант: анализируем имя файла, если OCR не смог прочитать текст
    return filename, "filename-heuristic"


# извлекает итоговую сумму чека или складывает позиции, если явного слова "итого" нет
def _parse_amount(text: str) -> Optional[float]:
    # 1. Ищем суммы рядом с ключевыми словами ("итого", "к оплате", "сумма") или обозначением валюты
    total_patterns = [
        r"(?:итого|к оплате|всего|сумма|total|amount)[^\d\n]{0,25}(\d[\d\s]{0,8}(?:[.,]\d{1,2})?)",
        r"(\d[\d\s]{0,8}(?:[.,]\d{1,2})?)\s*(?:₽|руб\.?|рублей|rub)",
    ]
    total_candidates: list[float] = []
    for pattern in total_patterns:
        for raw in re.findall(pattern, text, flags=re.IGNORECASE):
            # убираем пробелы в тысячах и приводим запятую к точке для перевода в float
            val_str = raw.strip().replace(" ", "").replace(",", ".")
            try:
                val = float(val_str)
                if 0.01 <= val <= 10_000_000:
                    total_candidates.append(val)
            except ValueError:
                continue

    # если в тексте есть явный маркер итога ("итого", "к оплате", "всего"), берём наибольшее найденное значение
    if re.search(r"(?:итого|к оплате|всего|total)", text, flags=re.IGNORECASE) and total_candidates:
        return round(max(total_candidates), 2)

    # 2. Если явного слова "итого" нет, но в чеке несколько строк с ценами (например, "отель - 2500 рублей",
    # "завтрак - 300 рублей"), суммируем значения по строкам
    line_item_prices: list[float] = []
    for line in text.splitlines():
        m = re.search(
            r"(?:[-–—:]|\s)\s*(\d+(?:[.,]\d{1,2})?)\s*(?:₽|руб\.?|рублей|rub)?\s*$",
            line.strip(),
            flags=re.IGNORECASE,
        )
        if m:
            try:
                val = float(m.group(1).replace(",", "."))
                if 0.01 <= val <= 1_000_000:
                    line_item_prices.append(val)
            except ValueError:
                continue

    if len(line_item_prices) >= 2:
        return round(sum(line_item_prices), 2)

    if total_candidates:
        return round(max(total_candidates), 2)

    # 3. Запасной поиск по числам в тексте: отсекаем годы (2020-2030), чтобы не принять год за сумму
    fallback_vals: list[float] = []
    for raw in re.findall(r"\b\d+(?:[.,]\d{1,2})?\b", text):
        normalized = raw.replace(",", ".")
        try:
            val = float(normalized)
            if val.is_integer() and 2020 <= int(val) <= 2030:
                continue
            if 1.0 <= val <= 1_000_000:
                fallback_vals.append(val)
        except ValueError:
            continue

    return round(max(fallback_vals), 2) if fallback_vals else None


# ищет дату в форматах YYYY-MM-DD или DD.MM.YYYY / DD/MM/YYYY и приводит к YYYY-MM-DD
def _parse_date(text: str) -> Optional[str]:
    # формат ГГГГ-ММ-ДД
    iso_match = re.search(r"\b(20\d{2})[-./](\d{1,2})[-./](\d{1,2})\b", text)
    if iso_match:
        y, m, d = int(iso_match.group(1)), int(iso_match.group(2)), int(iso_match.group(3))
        try:
            return datetime(y, m, d).strftime("%Y-%m-%d")
        except ValueError:
            pass

    # формат ДД.ММ.ГГГГ или ДД/ММ/ГГГГ
    dmy_match = re.search(r"\b(\d{1,2})[./-](\d{1,2})[./-](20\d{2})\b", text)
    if dmy_match:
        d, m, y = int(dmy_match.group(1)), int(dmy_match.group(2)), int(dmy_match.group(3))
        try:
            return datetime(y, m, d).strftime("%Y-%m-%d")
        except ValueError:
            pass

    return None


# подбирает категорию расхода по ключевым словам из текста чека или имени файла
def _detect_category(text: str) -> str:
    lowered = text.lower()
    if any(k in lowered for k in ("hotel", "гостиниц", "отел", "проживан", "сутки", "номер")):
        return "HOTEL"
    if any(
        k in lowered
        for k in ("авиа", "жд", "билет", "такси", "транспорт", "метро", "ржд", "flight", "train", "uber")
    ):
        return "TRANSPORT"
    if any(
        k in lowered
        for k in ("кафе", "ресторан", "обед", "ужин", "завтрак", "кофе", "питани", "food", "cafe", "столов")
    ):
        return "FOOD"
    return "OTHER"


# POST-эндпоинт для загрузки фотографии чека и извлечения суммы, даты, категории и описания
@router.post("/expenses/parse-receipt", response_model=ReceiptParseResponse)
async def parse_receipt(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    # читаем содержимое загруженного файла
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Файл чека пуст")

    filename = file.filename or "receipt.png"
    # получаем текст через OCR (или имя файла при откате)
    raw_text, engine = _extract_text_from_image(content, filename)
    # объединяем текст с картинки и имя файла, чтобы не потерять подсказки (например, дату или категорию)
    combined_text = f"{raw_text}\n{filename}"

    amount = _parse_amount(combined_text)
    parsed_date = _parse_date(combined_text)
    category = _detect_category(combined_text)

    # формируем короткий комментарий из первых осмысленных строк чека
    meaningful_lines = [
        line.strip()
        for line in raw_text.splitlines()
        if line.strip() and line.strip().lower() != "чек"
    ]
    description = (
        " | ".join(meaningful_lines[:3])[:300]
        if engine.startswith("pytesseract") and meaningful_lines
        else f"Чек: {filename}"[:300]
    )

    return ReceiptParseResponse(
        amount=amount,
        date=parsed_date,
        category=category,
        description=description,
        raw_text=raw_text[:1500],
        ocr_engine=engine,
    )

# --- Маршруты для сохранения, чтения и удаления расходов в БД ---

# возвращает список расходов (менеджер видит все, сотрудник — только по своим поездкам)
@router.get("/expenses/", response_model=List[schemas.ExpenseResponse])
def read_expenses(
    trip_id: Optional[int] = None,
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # если передан trip_id — проверяем существование командировки и права доступа к ней
    if trip_id is not None:
        db_trip = crud.get_trip(db, trip_id=trip_id)
        if db_trip is None:
            raise HTTPException(status_code=404, detail="Поездка не найдена")
        _ensure_trip_owner_or_manager(db_trip, current_user)
        return crud.get_expenses(db, skip=skip, limit=limit, trip_id=trip_id)

    # если trip_id не указан: менеджер получает все расходы, сотрудник — только по своим поездкам
    owner_filter = None if current_user.role == "manager" else current_user.id
    return crud.get_expenses(db, skip=skip, limit=limit, owner_id=owner_filter)


# сохраняет новую позицию расхода в базу данных с привязкой к командировке
@router.post("/expenses/", response_model=schemas.ExpenseResponse, status_code=201)
def create_expense(
    expense: schemas.ExpenseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # убеждаемся, что целевая командировка существует и текущий пользователь имеет к ней доступ
    db_trip = crud.get_trip(db, trip_id=expense.trip_id)
    if db_trip is None:
        raise HTTPException(status_code=404, detail="Указанная командировка не найдена")
    _ensure_trip_owner_or_manager(db_trip, current_user)
    return crud.create_expense(db=db, expense=expense)


# удаляет позицию расхода из базы данных по её идентификатору
@router.delete("/expenses/{expense_id}")
def delete_expense(
    expense_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # ищем расход в базе данных
    db_expense = crud.get_expense(db, expense_id=expense_id)
    if db_expense is None:
        raise HTTPException(status_code=404, detail="Расход не найден")

    # проверяем права пользователя на родительскую командировку перед удалением расхода
    db_trip = crud.get_trip(db, trip_id=db_expense.trip_id)
    if db_trip is not None:
        _ensure_trip_owner_or_manager(db_trip, current_user)

    crud.delete_expense(db=db, expense_id=expense_id)
    return {"message": f"Расход с ID {expense_id} успешно удалён"}