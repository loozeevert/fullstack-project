// страница авансового отчёта с загрузкой, сохранением и удалением расходов в PostgreSQL
import React, { useCallback, useEffect, useState } from 'react';
import {
  Card,
  Table,
  Tag,
  Space,
  Button,
  Spin,
  Empty,
  Select,
  Alert,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { DeleteOutlined, ReloadOutlined } from '@ant-design/icons';
import type { ExpenseCategory } from '../entities/expense/types';
import {
  AddExpenseForm,
  type CreateExpensePayload,
} from '../features/add-expense/AddExpenseForm';
import { apiRequest } from '../shared/api/client';

// модель командировки, получаемая с GET /api/trips/
interface TripApiItem {
  id: number;
  code: string;
  title: string;
  destination: string;
}

// модель позиции расхода, получаемая с GET/POST /api/expenses/
interface ExpenseApiItem {
  id: number;
  trip_id: number;
  category: string;
  amount: number;
  expense_date: string;
  receipt_url?: string | null;
  description?: string | null;
}

// словарь читаемых подписей для категорий расходов в таблице
const categoryLabelMap: Record<ExpenseCategory, string> = {
  FOOD: 'Питание и суточные',
  HOTEL: 'Проживание / Гостиница',
  TRANSPORT: 'Билеты / Транспорт',
  OTHER: 'Прочие представительские',
};

export const ExpenseReportPage: React.FC = () => {
  // список доступных командировок из базы данных
  const [trips, setTrips] = useState<TripApiItem[]>([]);
  // выбранная командировка, к которой привязываются новые чеки
  const [selectedTripId, setSelectedTripId] = useState<number | undefined>(undefined);
  // список сохранённых в БД позиций расхода по выбранной поездке
  const [expenses, setExpenses] = useState<ExpenseApiItem[]>([]);
  // индикатор загрузки списка командировок
  const [isLoadingTrips, setIsLoadingTrips] = useState<boolean>(true);
  // индикатор загрузки расходов из базы данных
  const [isLoadingExpenses, setIsLoadingExpenses] = useState<boolean>(false);

  // загружаем доступные командировки из БД при открытии страницы
  useEffect(() => {
    let active = true;
    const loadTrips = async () => {
      setIsLoadingTrips(true);
      try {
        const data = await apiRequest<TripApiItem[]>('/trips/');
        if (!active) return;
        setTrips(data);
        // автоматически выбираем первую доступную поездку из списка
        if (data.length > 0) {
          setSelectedTripId((prev) => prev ?? data[0].id);
        }
      } catch (err) {
        if (active) {
          message.error(
            err instanceof Error ? err.message : 'Не удалось загрузить список командировок'
          );
        }
      } finally {
        if (active) setIsLoadingTrips(false);
      }
    };
    void loadTrips();
    return () => {
      active = false;
    };
  }, []);

  // загружает сохранённые расходы из PostgreSQL по идентификатору командировки
  const fetchExpenses = useCallback(async (tripId: number) => {
    setIsLoadingExpenses(true);
    try {
      const data = await apiRequest<ExpenseApiItem[]>(`/expenses/?trip_id=${tripId}`);
      setExpenses(data);
    } catch (err) {
      message.error(
        err instanceof Error ? err.message : 'Не удалось загрузить расходы из БД'
      );
    } finally {
      setIsLoadingExpenses(false);
    }
  }, []);

  // перезагружаем список расходов при смене выбранной командировки
  useEffect(() => {
    if (selectedTripId !== undefined) {
      void fetchExpenses(selectedTripId);
    } else {
      setExpenses([]);
    }
  }, [selectedTripId, fetchExpenses]);

  // отправляет новый расход на POST /api/expenses/ и добавляет сохранённую запись в таблицу
  const handleAddExpense = async (payload: CreateExpensePayload) => {
    try {
      const created = await apiRequest<ExpenseApiItem>('/expenses/', {
        method: 'POST',
        body: payload,
      });
      setExpenses((prev) => [created, ...prev]);
      message.success(`Расход #${created.id} сохранён в базу данных`);
    } catch (err) {
      message.error(
        err instanceof Error ? err.message : 'Ошибка при сохранении расхода в БД'
      );
      throw err;
    }
  };

  // удаляет конкретную позицию расхода из PostgreSQL по id
  const handleRemoveExpense = async (id: number) => {
    try {
      await apiRequest(`/expenses/${id}`, { method: 'DELETE' });
      setExpenses((prev) => prev.filter((item) => item.id !== id));
      message.info(`Позиция #${id} удалена из базы данных`);
    } catch (err) {
      message.error(
        err instanceof Error ? err.message : 'Не удалось удалить позицию расхода'
      );
    }
  };

  // описание столбцов таблицы позиций авансового отчёта из БД
  const columns: ColumnsType<ExpenseApiItem> = [
    {
      title: 'ID в БД',
      dataIndex: 'id',
      key: 'id',
      render: (id: number) => `#${id}`,
    },
    {
      title: 'Дата',
      dataIndex: 'expense_date',
      key: 'expense_date',
      render: (val?: string) => val || '—',
    },
    {
      title: 'Категория',
      dataIndex: 'category',
      key: 'category',
      render: (cat: string) => {
        const label =
          cat in categoryLabelMap
            ? categoryLabelMap[cat as ExpenseCategory]
            : cat;
        return <Tag color="cyan">{label}</Tag>;
      },
    },
    {
      title: 'Назначение / Комментарий',
      dataIndex: 'description',
      key: 'description',
      render: (val?: string | null) => val || '—',
    },
    {
      title: 'Файл чека',
      dataIndex: 'receipt_url',
      key: 'receipt_url',
      render: (val?: string | null) => val || '—',
    },
    {
      title: 'Сумма',
      dataIndex: 'amount',
      key: 'amount',
      render: (val?: number) =>
        typeof val === 'number' ? `${val.toLocaleString()} ₽` : '—',
    },
    {
      title: 'Действия',
      key: 'actions',
      render: (_: unknown, record: ExpenseApiItem) => (
        <Button
          danger
          size="small"
          icon={<DeleteOutlined />}
          onClick={() => void handleRemoveExpense(record.id)}
        >
          Удалить
        </Button>
      ),
    },
  ];

  // итоговая сумма по всем сохранённым расходам выбранной командировки
  const totalAmount = expenses.reduce((sum, item) => sum + (item.amount ?? 0), 0);

  return (
    <div style={{ animation: 'reportFadeIn 0.35s ease' }}>
      <style>{`
        @keyframes reportFadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* шапка страницы: заголовок, выбор командировки из БД и кнопка обновления */}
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
          <Select
            style={{ minWidth: 280 }}
            placeholder="Выберите командировку"
            loading={isLoadingTrips}
            value={selectedTripId}
            onChange={(val) => setSelectedTripId(val)}
            options={trips.map((t) => ({
              value: t.id,
              label: `${t.code} — ${t.title} (${t.destination})`,
            }))}
          />
          <Button
            icon={<ReloadOutlined />}
            disabled={!selectedTripId}
            onClick={() => selectedTripId && void fetchExpenses(selectedTripId)}
          >
            Обновить
          </Button>
        </Space>
      </div>

      {/* предупреждение, если в БД ещё нет ни одной заявки на поездку */}
      {!isLoadingTrips && trips.length === 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginTop: 16 }}
          message="Нет доступных командировок"
          description="Чтобы сохранять чеки в базу данных, сначала создайте хотя бы одну заявку на командировку во вкладке «Заявки на поездки»."
        />
      )}

      {/* фича добавления расхода: передаём id выбранной командировки и обработчик сохранения в БД */}
      <AddExpenseForm tripId={selectedTripId} onAddExpense={handleAddExpense} />

      {/* карточка со списком сохранённых в БД позиций и общей суммой в заголовке */}
      <Card
        title={`Позиции отчета в БД (итого: ${totalAmount.toLocaleString()} ₽)`}
        style={{ marginTop: 24 }}
      >
        {isLoadingExpenses ? (
          <div style={{ textAlign: 'center', padding: 24 }}>
            <Spin size="large" />
            <div style={{ marginTop: 12 }}>Загрузка расходов из базы данных...</div>
          </div>
        ) : expenses.length === 0 ? (
          <Empty description="По выбранной командировке пока нет сохранённых расходов" />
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