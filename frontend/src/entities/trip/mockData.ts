// демонстрационные данные поездок, приведённые к актуальному типу Trip
import type { Trip } from './types';

export const mockTrips: Trip[] = [
  {
    id: 1,
    code: 'SZN-1',
    title: 'Переговоры с партнёрами',
    destination: 'Анкара',
    startDate: '2025-10-10',
    endDate: '2025-10-14',
    advanceAmount: 25000,
    status: 'PENDING',
    employeeName: 'Иванов И. И.',
  },
  {
    id: 2,
    code: 'SZN-2',
    title: 'Монтаж оборудования',
    destination: 'Екатеринбург',
    startDate: '2025-11-01',
    endDate: '2025-11-05',
    advanceAmount: 18000,
    status: 'APPROVED',
    employeeName: 'Петров П. П.',
  },
  {
    id: 3,
    code: 'SZN-3',
    title: 'Отраслевая конференция',
    destination: 'Санкт-Петербург',
    startDate: '2025-11-12',
    endDate: '2025-11-15',
    advanceAmount: 15000,
    status: 'COMPLETED',
    employeeName: 'Сидорова А. С.',
  },
  {
    id: 4,
    code: 'SZN-4',
    title: 'Аудит филиала',
    destination: 'Казань',
    startDate: '2025-12-02',
    endDate: '2025-12-04',
    advanceAmount: 12000,
    status: 'REJECTED',
    employeeName: 'Смирнов Д. К.',
  },
];