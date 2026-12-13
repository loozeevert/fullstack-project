// страница реестра командировок с таблицей заявок, переключением состояний и модалкой создания заявки
import React, { useEffect, useState } from 'react';
import {
  Table,
  Button,
  Tag,
  Space,
  Spin,
  Alert,
  Empty,
  Card,
  Segmented,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
// импорт мок-данных и типов сущности trip
import { mockTrips } from '../entities/trip/mockData';
import type { Trip, TripStatus } from '../entities/trip/types';
// импорт фичи создания заявки из слоя features
import { CreateTripModal } from '../features/create-trip/CreateTripModal';

// допустимые состояния экрана реестра командировок
type TripsViewState = 'normal' | 'loading' | 'empty' | 'error';

// словарь соответствия статуса командировки и цвета тега в ant design
const statusColorMap: Record<TripStatus, string> = {
  DRAFT: 'default',
  PENDING: 'gold',
  APPROVED: 'green',
  REJECTED: 'red',
  COMPLETED: 'blue',
};

export const TripsPage: React.FC = () => {
  // состояние списка командировок
  const [trips, setTrips] = useState<Trip[]>([]);
  // текущий режим отображения страницы
  const [viewState, setViewState] = useState<TripsViewState>('loading');
  // флаг открытия модального окна создания заявки
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);

  // имитация загрузки реестра командировок с переходом в заданное состояние viewState
  const loadTrips = (targetState: TripsViewState = 'normal') => {
    setViewState('loading');
    setTimeout(() => {
      if (targetState === 'error') {
        setViewState('error');
        return;
      }
      if (targetState === 'empty') {
        setTrips([]);
        setViewState('empty');
        return;
      }
      setTrips(mockTrips);
      setViewState('normal');
    }, 400);
  };

  // загружаем начальный список поездок при монтировании страницы
  useEffect(() => {
    loadTrips('normal');
  }, []);

  // добавляет новую заявку в начало таблицы, закрывает модалку и показывает уведомление
  const handleCreateTrip = (newTrip: Trip) => {
    setTrips((prev) => [newTrip, ...prev]);
    if (viewState === 'empty') {
      setViewState('normal');
    }
    setIsModalOpen(false);
    message.success(`Заявка ${newTrip.id} на командировку добавлена!`);
  };

  // описание столбцов таблицы реестра командировок
  const columns: ColumnsType<Trip> = [
    { title: 'ID', dataIndex: 'id', key: 'id' },
    { title: 'Город назначения', dataIndex: 'destination', key: 'destination' },
    { title: 'Цель командировки', dataIndex: 'title', key: 'title' },
    {
      title: 'Даты',
      key: 'dates',
      // объединяем дату начала и дату окончания в одну строку (record — текущая заявка)
      render: (_: unknown, record: Trip) => `${record.startDate} — ${record.endDate}`,
    },
    {
      title: 'Запрошенный аванс',
      dataIndex: 'advanceAmount',
      key: 'advanceAmount',
      // форматируем сумму аванса с разделителями разрядов и знаком рубля
      render: (value: number) => `${value.toLocaleString()} ₽`,
    },
    {
      title: 'Статус',
      dataIndex: 'status',
      key: 'status',
      // выводим статус цветным тегом по словарю statusColorMap
      render: (status: TripStatus) => (
        <Tag color={statusColorMap[status] ?? 'blue'}>{status}</Tag>
      ),
    },
  ];

  return (
    // корневой контейнер страницы с плавным появлением tripsFadeIn
    <div style={{ animation: 'tripsFadeIn 0.35s ease' }}>
      {/* keyframes для плавного сдвига и проявления страницы */}
      <style>{`
        @keyframes tripsFadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* шапка страницы: заголовок, переключатель состояний, кнопка обновления и кнопка создания заявки */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <h2 style={{ margin: 0 }}>Реестр командировок</h2>
        <Space wrap>
          {/* переключатель режимов отображения списка командировок */}
          <Segmented<TripsViewState>
            value={viewState}
            onChange={(value) => {
              if (value === 'loading') {
                setViewState('loading');
              } else {
                loadTrips(value);
              }
            }}
            options={[
              { label: 'Список', value: 'normal' },
              { label: 'Загрузка', value: 'loading' },
              { label: 'Пусто', value: 'empty' },
              { label: 'Ошибка', value: 'error' },
            ]}
          />
          {/* кнопка обновления списка командировок */}
          <Button icon={<ReloadOutlined />} onClick={() => loadTrips('normal')}>
            Обновить
          </Button>
          {/* кнопка открытия модального окна оформления заявки */}
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setIsModalOpen(true)}
          >
            Оформить заявку
          </Button>
        </Space>
      </div>

      {/* состояние загрузки */}
      {viewState === 'loading' && (
        <Card style={{ textAlign: 'center', padding: 32 }}>
          <Spin size="large" />
          <div style={{ marginTop: 12 }}>Загрузка реестра командировок...</div>
        </Card>
      )}

      {/* состояние ошибки */}
      {viewState === 'error' && (
        <Alert
          type="error"
          showIcon
          message="Ошибка при загрузке реестра командировок"
          description="Не удалось получить список заявок. Попробуйте обновить данные."
          action={
            <Button size="small" danger onClick={() => loadTrips('normal')}>
              Повторить
            </Button>
          }
        />
      )}

      {/* пустое состояние: предлагает оформить первую заявку или загрузить демо-данные */}
      {viewState === 'empty' && (
        <Card>
          <Empty description="Список командировок пока пуст">
            <Space>
              <Button type="primary" onClick={() => setIsModalOpen(true)}>
                Оформить первую заявку
              </Button>
              <Button onClick={() => loadTrips('normal')}>Загрузить демо-данные</Button>
            </Space>
          </Empty>
        </Card>
      )}

      {/* штатное состояние: таблица командировок */}
      {viewState === 'normal' && (
        <Table dataSource={trips} columns={columns} rowKey="id" />
      )}

      {/* модальное окно создания новой заявки, подключённое из слоя features */}
      <CreateTripModal
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        onCreate={handleCreateTrip}
      />
    </div>
  );
};