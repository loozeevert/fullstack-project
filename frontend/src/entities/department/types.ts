// интерфейс бюджета подразделения
export interface DepartmentBudget {
  // название отдела или подразделения
  department: string;
  // выделенный бюджет на период
  allocated: number;
  // уже потраченная сумма
  spent: number;
  // оставшийся лимит средств
  remaining: number;
}