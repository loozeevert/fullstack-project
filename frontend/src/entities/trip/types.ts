// допустимые статусы командировки на фронтенде и в бэкенде
export type TripStatus = 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'COMPLETED';

// доменная модель поездки на фронтенде (согласована с TripResponse из FastAPI)
export interface Trip {
  // первичный ключ записи в таблице trips в PostgreSQL
  id: number;
  // уникальный код заявки (например, TR-101 или сгенерированный код)
  code: string;
  // цель / название командировки
  title: string;
  // город или локация назначения
  destination: string;
  // дата начала в формате YYYY-MM-DD
  startDate: string;
  // дата окончания в формате YYYY-MM-DD
  endDate: string;
  // запрошенный аванс в рублях
  advanceAmount: number;
  // текущий статус заявки
  status: TripStatus;
  // имя сотрудника, направляемого в командировку
  employeeName: string;
  // необязательный идентификатор подразделения (связь с таблицей departments)
  departmentId?: number | null;
  // идентификатор пользователя-владельца записи на бэкенде
  ownerId?: number | null;
}

// формат ответа поездки с бэкенда FastAPI (схема TripResponse в snake_case)
export interface TripApiResponse {
  id: number;
  code: string;
  title: string;
  destination: string;
  start_date: string;
  end_date: string;
  advance_amount: number;
  status: string;
  employee_name: string;
  department_id?: number | null;
  owner_id?: number | null;
}

// формат тела запроса при создании и обновлении поездки (схема TripCreate в snake_case)
export interface TripApiPayload {
  code: string;
  title: string;
  destination: string;
  start_date: string;
  end_date: string;
  advance_amount: number;
  status: TripStatus;
  employee_name: string;
  department_id?: number | null;
}