// доменная модель бюджета подразделения на фронтенде
export interface DepartmentBudget {
  // первичный ключ подразделения в таблице departments в PostgreSQL
  id: number;
  // название отдела или подразделения
  department: string;
  // выделенный бюджет на период
  allocated: number;
  // уже потраченная сумма
  spent: number;
  // оставшийся лимит средств (рассчитывается как allocated - spent, но не ниже 0)
  remaining: number;
}