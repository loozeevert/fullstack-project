// страница авансового отчёта с формой добавления расходов и таблицей чеков
import React, { useEffect, useState } from 'react';
import {
  Card,
  Table,
  Tag,
  Space,
  Button,
  Spin,
  Alert,
  Empty,
  Segmented,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { DeleteOutlined, ReloadOutlined } from '@ant-design/icons';
// импорт типов сущности расхода
import type { ExpenseCategory, ExpenseReceipt } from '../entities/expense/types';
// импорт фичи добавления расхода из слоя features
import { AddExpenseForm } from '../features/add-expense/AddExpenseForm';

// допустимые состояния отображения экрана отчёта
type ReportViewState = 'normal' | 'loading' | 'empty' | 'error';

// словарь читаемых подписей для категорий расходов в таблице
const categoryLabelMap: Record<ExpenseCategory, string> = {
  FOOD: 'Питание и суточные',
  HOTEL: 'Проживание / Гостиница',
  TRANSPORT: 'Билеты / Транспорт',
  OTHER: 'Прочие представительские',
};

// стартовый пример расхода по командировке SZN-1
const initialExpenses: ExpenseReceipt[] = [
  {
    id: 'EXP-101',
    tripId: 'SZN-1',
    extractedAmount: 6800,
    extractedDate: '2025-10-12',
    category: 'HOTEL',
    description: 'Гостиница в Анкаре (2 ночи)',
    isConfirmed: true,
  },
];

export const ExpenseReportPage: React.FC = () => {
  // состояние списка позиций расхода в авансовом отчёте
  const [expenses, setExpenses] = useState<ExpenseReceipt[]>([]);
  // текущий режим отображения страницы
  const [viewState, setViewState] = useState<ReportViewState>('loading');

  // имитация загрузки данных отчёта с переключением в нужное состояние viewState
  const loadReport = (targetState: ReportViewState = 'normal') => {
    setViewState('loading');
    setTimeout(() => {
      if (targetState === 'error') {
        setViewState('error');
        return;
      }
      if (targetState === 'empty') {
        setExpenses([]);
        setViewState('empty');
        return;
      }
      setExpenses(initialExpenses);
      setViewState('normal');
    }, 350);
  };

  // загружаем начальные данные при монтировании страницы
  useEffect(() => {
    loadReport('normal');
  }, []);

  // добавляет новый расход в начало списка и при необходимости выходит из пустого состояния
  const handleAddExpense = (expense: ExpenseReceipt) => {
    setExpenses((prev) => [expense, ...prev]);
    if (viewState === 'empty') {
      setViewState('normal');
    }
  };

  // удаляет позицию по id и переводит экран в 'empty', если чеков больше не осталось
  const handleRemoveExpense = (id: string) => {
    setExpenses((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (next.length === 0) {
        setViewState('empty');
      }
      return next;
    });
  };

  // описание столбцов таблицы позиций авансового отчёта
  const columns: ColumnsType<ExpenseReceipt> = [
    { title: 'ID чека', dataIndex: 'id', key: 'id' },
    {
      title: 'Дата',
      dataIndex: 'extractedDate',
      key: 'extractedDate',
      // выводим прочерк, если дата не указана
      render: (val?: string) => val || '—',
    },
    {
      title: 'Категория',
      dataIndex: 'category',
      key: 'category',
      // отображаем категорию в виде голубого тега по словарю categoryLabelMap
      render: (cat: ExpenseCategory) => <Tag color="cyan">{categoryLabelMap[cat]}</Tag>,
    },
    { title: 'Назначение / Комментарий', dataIndex: 'description', key: 'description' },
    {
      title: 'Сумма',
      dataIndex: 'extractedAmount',
      key: 'extractedAmount',
      // форматируем числовую сумму с разделителями разрядов и знаком рубля
      render: (val?: number) =>
        typeof val === 'number' ? `${val.toLocaleString()} ₽` : '—',
    },
    {
      title: 'Действия',
      key: 'actions',
      // кнопка удаления конкретной строки расхода из списка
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

  // корневой контейнер страницы с плавным появлением reportFadeIn
  return (
    <div style={{ animation: 'reportFadeIn 0.35s ease' }}>
      <style>{`
        @keyframes reportFadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* шапка страницы: название, подсказка, переключатель состояний и кнопка сброса */}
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
            Загрузите фотографию фискального чека. Система автоматически распознает сумму, дату и категорию.
          </p>
        </div>

        <Space wrap>
          {/* переключатель режимов отображения отчёта */}
          <Segmented<ReportViewState>
            value={viewState}
            onChange={(value) => {
              if (value === 'loading') {
                setViewState('loading');
              } else {
                loadReport(value);
              }
            }}
            options={[
              { label: 'Отчет', value: 'normal' },
              { label: 'Загрузка', value: 'loading' },
              { label: 'Пусто', value: 'empty' },
              { label: 'Ошибка', value: 'error' },
            ]}
          />
          <Button icon={<ReloadOutlined />} onClick={() => loadReport('normal')}>
            Сбросить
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
        {/* состояние загрузки */}
        {viewState === 'loading' && (
          <div style={{ textAlign: 'center', padding: 24 }}>
            <Spin size="large" />
            <div style={{ marginTop: 12 }}>Загрузка позиций авансового отчета...</div>
          </div>
        )}

        {/* состояние ошибки */}
        {viewState === 'error' && (
          <Alert
            type="error"
            showIcon
            message="Ошибка при загрузке позиций отчета"
            description="Не удалось получить список расходов. Повторите попытку."
            action={
              <Button size="small" danger onClick={() => loadReport('normal')}>
                Повторить
              </Button>
            }
          />
        )}

        {/* пустое состояние с возможностью восстановить пример */}
        {viewState === 'empty' && (
          <Empty description="В авансовом отчете пока нет добавленных чеков">
            <Button onClick={() => loadReport('normal')}>Восстановить пример</Button>
          </Empty>
        )}

        {/* штатное состояние: таблица расходов */}
        {viewState === 'normal' && (
          <Table
            dataSource={expenses}
            columns={columns}
            rowKey="id"
            pagination={false}
          />
        )}
      </Card>
    </div>
  );
};