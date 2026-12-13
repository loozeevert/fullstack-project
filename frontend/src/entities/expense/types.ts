// объединение допустимых категорий расходов по командировке
export type ExpenseCategory = 'HOTEL' | 'TRANSPORT' | 'FOOD' | 'OTHER';

// интерфейс чека или расходной позиции
export interface ExpenseReceipt {
  // уникальный идентификатор расхода
  id: string;
  // идентификатор связанной поездки (trip)
  tripId: string;
  // необязательная ссылка или путь к изображению чека
  imageUrl?: string;
  // необязательная сумма, распознанная ocr-логикой с чека
  extractedAmount?: number;
  // необязательная дата расхода, извлечённая с чека
  extractedDate?: string;
  // категория расхода из перечисления ExpenseCategory
  category: ExpenseCategory;
  // текстовое описание расхода
  description: string;
  // флаг подтверждения распознанных или введённых данных
  isConfirmed: boolean;
}