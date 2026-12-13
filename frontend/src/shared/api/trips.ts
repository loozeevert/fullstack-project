// клиентские функции работы с поездками (/api/trips/) и подразделениями (/api/departments/)
import { apiRequest } from './client';
import type {
  Trip,
  TripApiPayload,
  TripApiResponse,
  TripStatus,
} from '../../entities/trip/types';

// модель подразделения, возвращаемая бэкендом по /api/departments/
export interface DepartmentItem {
  id: number;
  department: string;
  allocated: number;
  spent: number;
}

// допустимые статусы для безопасного приведения строки из API к типу TripStatus
const VALID_STATUSES: TripStatus[] = [
  'DRAFT',
  'PENDING',
  'APPROVED',
  'REJECTED',
  'COMPLETED',
];

// преобразует строковый статус с бэкенда в типизированный TripStatus с безопасным fallback
function normalizeTripStatus(rawStatus: string): TripStatus {
  const upper = rawStatus.toUpperCase() as TripStatus;
  return VALID_STATUSES.includes(upper) ? upper : 'PENDING';
}

// преобразует объект поездки из формата FastAPI (snake_case) в доменную модель фронтенда
export function mapTripFromApi(item: TripApiResponse): Trip {
  return {
    id: item.id,
    code: item.code,
    title: item.title,
    destination: item.destination,
    startDate: item.start_date,
    endDate: item.end_date,
    advanceAmount: Number(item.advance_amount) || 0,
    status: normalizeTripStatus(item.status),
    employeeName: item.employee_name,
    departmentId: item.department_id ?? null,
    ownerId: item.owner_id ?? null,
  };
}

// преобразует данные поездки с фронтенда в формат тела запроса FastAPI (TripCreate)
export function mapTripToApi(
  trip: Omit<Trip, 'id' | 'ownerId'>
): TripApiPayload {
  return {
    code: trip.code.trim(),
    title: trip.title.trim(),
    destination: trip.destination.trim(),
    start_date: trip.startDate,
    end_date: trip.endDate,
    advance_amount: Number(trip.advanceAmount),
    status: trip.status,
    employee_name: trip.employeeName.trim(),
    department_id: trip.departmentId ?? null,
  };
}

// получает список поездок с бэкенда (менеджер получает все, сотрудник — только свои по owner_id)
export async function fetchTrips(skip = 0, limit = 100): Promise<Trip[]> {
  const data = await apiRequest<TripApiResponse[]>(
    `/trips/?skip=${skip}&limit=${limit}`,
    { method: 'GET' }
  );
  return data.map(mapTripFromApi);
}

// создаёт новую поездку в PostgreSQL через POST /api/trips/ и возвращает созданную запись
export async function createTripApi(
  payload: Omit<Trip, 'id' | 'ownerId'>
): Promise<Trip> {
  const created = await apiRequest<TripApiResponse>('/trips/', {
    method: 'POST',
    body: mapTripToApi(payload),
  });
  return mapTripFromApi(created);
}

// обновляет существующую поездку в PostgreSQL через PUT /api/trips/{trip_id}
export async function updateTripApi(
  tripId: number,
  payload: Omit<Trip, 'id' | 'ownerId'>
): Promise<Trip> {
  const updated = await apiRequest<TripApiResponse>(`/trips/${tripId}`, {
    method: 'PUT',
    body: mapTripToApi(payload),
  });
  return mapTripFromApi(updated);
}

// удаляет поездку из PostgreSQL через DELETE /api/trips/{trip_id}
export async function deleteTripApi(tripId: number): Promise<void> {
  await apiRequest<{ message?: string }>(`/trips/${tripId}`, {
    method: 'DELETE',
  });
}

// получает список подразделений из PostgreSQL через GET /api/departments/
export async function fetchDepartments(skip = 0, limit = 100): Promise<DepartmentItem[]> {
  return apiRequest<DepartmentItem[]>(
    `/departments/?skip=${skip}&limit=${limit}`,
    { method: 'GET' }
  );
}