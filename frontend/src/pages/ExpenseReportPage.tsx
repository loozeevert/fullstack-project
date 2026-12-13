// страница авансового отчёта с формой добавления расходов и таблицей чеков
import React, { useEffect, useState } from 'react';
import {
  Card,
  Table,
  Tag,
  Space,
  Button,
  Spin,
  Empty,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { DeleteOutlined, ClearOutlined } from '@ant-design/icons';
import type { ExpenseCategory, ExpenseReceipt } from '../entities/expense/types';
import { AddExpenseForm } from '../features/add-expense/AddExpenseForm';

// словарь читаемых подписей для категорий расходов в таблице
const categoryLabelMap: Record<ExpenseCategory, string> = {
  FOOD: 'Питание и суточные',
  HOTEL: 'Проживание / Гостиница',
  TRANSPORT: 'Билеты / Транспорт',
  OTHER: 'Прочие представительские',
};

export const ExpenseReportPage: React.FC = () => {
  // состояние списка позиций расхода в авансовом отчёте
  const [expenses, setExpenses] = useState<ExpenseReceipt[]>([]);
  // флаг первичной инициализации экрана
  const [isInitializing, setIsInitializing] = useState<boolean>(true);

  useEffect(() => {
    setIsInitializing(false);
  }, []);

  // добавляет новый расход в начало списка
  const handleAddExpense = (expense: ExpenseReceipt) => {
    setExpenses((prev) => [expense, ...prev]);
    message.success(`Позиция расхода ${expense.id} добавлена в отчёт`);
  };

  // удаляет конкретную позицию расхода по id
  const handleRemoveExpense = (id: string) => {
    setExpenses((prev) => prev.filter((item) => item.id !== id));
    message.info(`Позиция ${id} удалена из отчёта`);
  };

  // очищает все добавленные позиции отчёта
  const handleClearExpenses = () => {
    setExpenses([]);
    message.info('Список расходов очищен');
  };

  // описание столбцов таблицы позиций авансового отчёта
  const columns: ColumnsType<ExpenseReceipt> = [
    { title: 'ID чека', dataIndex: 'id', key: 'id' },
    {
      title: 'Дата',
      dataIndex: 'extractedDate',
      key: 'extractedDate',
      render: (val?: string) => val || '—',
    },
    {
      title: 'Категория',
      dataIndex: 'category',
      key: 'category',
      render: (cat: ExpenseCategory) => <Tag color="cyan">{categoryLabelMap[cat]}</Tag>,
    },
    { title: 'Назначение / Комментарий', dataIndex: 'description', key: 'description' },
    {
      title: 'Сумма',
      dataIndex: 'extractedAmount',
      key: 'extractedAmount',
      render: (val?: number) =>
        typeof val === 'number' ? `${val.toLocaleString()} ₽` : '—',
    },
    {
      title: 'Действия',
      key: 'actions',
      render: (_: unknown, record: ExpenseReceipt) => (
        <Button
          danger
          size="small"
          icon={<DeleteOutlined />}
          onClick={() => handleRemoveExpense(record.id)}
        >
          Удалить
        </Button>
      ),
    },
  ];

  // итоговая сумма по всем расходам в отчёте
  const totalAmount = expenses.reduce(
    (sum, item) => sum + (item.extractedAmount ?? 0),
    0
  );

  return (
    <div style={{ animation: 'reportFadeIn 0.35s ease' }}>
      <style>{`
        @keyframes reportFadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* шапка страницы: название, подсказка и кнопка очистки списка позиций */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <h2 style={{ margin: 0 }}>Авансовый отчет: Внесение расходов</h2>
          <p style={{ color: '#94a3b8', margin: '4px 0 0' }}>
            Загрузите фотографию фискального чека или внесите данные расхода вручную.
          </p>
        </div>

        <Space wrap>
          <Button
            icon={<ClearOutlined />}
            disabled={expenses.length === 0}
            onClick={handleClearExpenses}
          >
            Очистить список
          </Button>
        </Space>
      </div>

      {/* фича добавления расхода: передаём обработчик handleAddExpense */}
      <AddExpenseForm onAddExpense={handleAddExpense} />

      {/* карточка со списком добавленных позиций и общей суммой в заголовке */}
      <Card
        title={`Позиции отчета (итого: ${totalAmount.toLocaleString()} ₽)`}
        style={{ marginTop: 24 }}
      >
        {isInitializing ? (
          <div style={{ textAlign: 'center', padding: 24 }}>
            <Spin size="large" />
            <div style={{ marginTop: 12 }}>Подготовка формы авансового отчёта...</div>
          </div>
        ) : expenses.length === 0 ? (
          <Empty description="В авансовом отчете пока нет добавленных позиций" />
        ) : (
          <Table
            dataSource={expenses}
            columns={columns}
            rowKey="id"
            pagination={false}
            scroll={{ x: 'max-content' }}
          />
        )}
      </Card>
    </div>
  );
};