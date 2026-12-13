// страница реестра командировок: загрузка из PostgreSQL, создание, редактирование и удаление заявок
import React, { useCallback, useEffect, useState } from 'react';
import {
  Table,
  Button,
  Tag,
  Space,
  Spin,
  Alert,
  Empty,
  Card,
  Popconfirm,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  PlusOutlined,
  ReloadOutlined,
  EditOutlined,
  DeleteOutlined,
  LoginOutlined,
} from '@ant-design/icons';
import type { Trip, TripStatus } from '../entities/trip/types';
import { deleteTripApi, fetchTrips } from '../shared/api/trips';
import { ApiError } from '../shared/api/client';
import { useAuth } from '../shared/auth/AuthContext';
import { AuthModal } from '../features/auth/AuthModal';
import { CreateTripModal } from '../features/create-trip/CreateTripModal';

// допустимые состояния экрана реестра командировок
type TripsViewState = 'loading' | 'normal' | 'empty' | 'error';

// словарь соответствия статуса командировки и цвета тега в ant design
const statusColorMap: Record<TripStatus, string> = {
  DRAFT: 'default',
  PENDING: 'gold',
  APPROVED: 'green',
  REJECTED: 'red',
  COMPLETED: 'blue',
};

export const TripsPage: React.FC = () => {
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  // состояние списка командировок из PostgreSQL
  const [trips, setTrips] = useState<Trip[]>([]);
  // текущий режим отображения страницы
  const [viewState, setViewState] = useState<TripsViewState>('loading');
  // текст ошибки при загрузке реестра
  const [loadErrorMessage, setLoadErrorMessage] = useState<string>(
    'Не удалось получить список заявок с сервера.'
  );
  // флаг видимости модального окна создания/редактирования заявки
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  // редактируемая заявка (null означает режим создания новой заявки)
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  // id поездки, которая сейчас удаляется (для спиннера на кнопке удаления)
  const [deletingTripId, setDeletingTripId] = useState<number | null>(null);
  // модалка входа, если пользователь открыл страницу неавторизованным
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);

  // загружает реальный реестр командировок с бэкенда FastAPI
  const loadTrips = useCallback(async () => {
    setViewState('loading');
    setLoadErrorMessage('Не удалось получить список заявок с сервера.');

    try {
      const data = await fetchTrips();
      setTrips(data);
      setViewState(data.length === 0 ? 'empty' : 'normal');
    } catch (err) {
      if (err instanceof ApiError) {
        setLoadErrorMessage(err.message);
      } else if (err instanceof Error && err.message) {
        setLoadErrorMessage(err.message);
      }
      setViewState('error');
    }
  }, []);

  // после завершения первичной проверки сессии загружаем поездки с сервера
  useEffect(() => {
    if (!authLoading) {
      void loadTrips();
    }
  }, [authLoading, isAuthenticated, loadTrips]);

  // открывает модалку в режиме создания новой заявки
  const handleOpenCreate = () => {
    setEditingTrip(null);
    setIsModalOpen(true);
  };

  // открывает модалку в режиме редактирования выбранной заявки
  const handleOpenEdit = (trip: Trip) => {
    setEditingTrip(trip);
    setIsModalOpen(true);
  };

  // закрывает модалку создания/редактирования
  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingTrip(null);
  };

  // обновляет локальный список и синхронизирует данные с сервером после POST или PUT
  const handleSavedTrip = async (savedTrip: Trip, mode: 'create' | 'edit') => {
    setIsModalOpen(false);
    setEditingTrip(null);

    if (mode === 'create') {
      setTrips((prev) => [savedTrip, ...prev]);
      message.success(`Заявка ${savedTrip.code} (#${savedTrip.id}) создана в БД`);
    } else {
      setTrips((prev) =>
        prev.map((item) => (item.id === savedTrip.id ? savedTrip : item))
      );
      message.success(`Заявка ${savedTrip.code} (#${savedTrip.id}) обновлена`);
    }

    setViewState('normal');
    // дополнительно перезапрашиваем актуальный список из БД
    await loadTrips();
  };

  // удаляет поездку через DELETE /api/trips/{id} и обрабатывает ошибки (например, 403)
  const handleDeleteTrip = async (trip: Trip) => {
    setDeletingTripId(trip.id);
    try {
      await deleteTripApi(trip.id);
      const nextTrips = trips.filter((item) => item.id !== trip.id);
      setTrips(nextTrips);
      setViewState(nextTrips.length === 0 ? 'empty' : 'normal');
      message.success(`Заявка ${trip.code} (#${trip.id}) удалена`);
    } catch (err) {
      const text =
        err instanceof ApiError
          ? err.message
          : 'Не удалось удалить заявку на командировку';
      message.error(text);
    } finally {
      setDeletingTripId(null);
    }
  };

  // описание столбцов таблицы реестра командировок
  const columns: ColumnsType<Trip> = [
    { title: 'ID', dataIndex: 'id', key: 'id', width: 70 },
    { title: 'Код', dataIndex: 'code', key: 'code', width: 130 },
    { title: 'Сотрудник', dataIndex: 'employeeName', key: 'employeeName' },
    { title: 'Город назначения', dataIndex: 'destination', key: 'destination' },
    { title: 'Цель командировки', dataIndex: 'title', key: 'title' },
    {
      title: 'Даты',
      key: 'dates',
      render: (_: unknown, record: Trip) => `${record.startDate} — ${record.endDate}`,
    },
    {
      title: 'Запрошенный аванс',
      dataIndex: 'advanceAmount',
      key: 'advanceAmount',
      render: (value: number) => `${value.toLocaleString()} ₽`,
    },
    {
      title: 'Статус',
      dataIndex: 'status',
      key: 'status',
      render: (status: TripStatus) => (
        <Tag color={statusColorMap[status] ?? 'blue'}>{status}</Tag>
      ),
    },
    {
      title: 'Действия',
      key: 'actions',
      width: 170,
      render: (_: unknown, record: Trip) => (
        <Space size="small">
          <Button
            size="small"
            icon={<EditOutlined />}
            onClick={() => handleOpenEdit(record)}
          >
            Изменить
          </Button>
          <Popconfirm
            title="Удалить заявку?"
            description={`Вы действительно хотите удалить заявку ${record.code}?`}
            okText="Удалить"
            cancelText="Отмена"
            okButtonProps={{ danger: true }}
            onConfirm={() => void handleDeleteTrip(record)}
          >
            <Button
              size="small"
              danger
              icon={<DeleteOutlined />}
              loading={deletingTripId === record.id}
            >
              Удалить
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div style={{ animation: 'tripsFadeIn 0.35s ease' }}>
      <style>{`
        @keyframes tripsFadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* шапка страницы: заголовок, кнопка обновления и кнопка создания заявки */}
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
          <Button icon={<ReloadOutlined />} onClick={() => void loadTrips()}>
            Обновить
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={handleOpenCreate}
          >
            Оформить заявку
          </Button>
        </Space>
      </div>

      {/* состояние загрузки */}
      {viewState === 'loading' && (
        <Card style={{ textAlign: 'center', padding: 32 }}>
          <Spin size="large" />
          <div style={{ marginTop: 12 }}>Загрузка реестра командировок из БД...</div>
        </Card>
      )}

      {/* состояние ошибки с выводом реального сообщения от сервера и кнопкой повтора */}
      {viewState === 'error' && (
        <Alert
          type="error"
          showIcon
          message="Ошибка при загрузке реестра командировок"
          description={loadErrorMessage}
          action={
            <Space>
              {!isAuthenticated && (
                <Button
                  size="small"
                  type="primary"
                  icon={<LoginOutlined />}
                  onClick={() => setAuthModalOpen(true)}
                >
                  Войти
                </Button>
              )}
              <Button size="small" danger onClick={() => void loadTrips()}>
                Повторить
              </Button>
            </Space>
          }
        />
      )}

      {/* пустое состояние */}
      {viewState === 'empty' && (
        <Card>
          <Empty description="Список командировок в базе пока пуст">
            <Button type="primary" onClick={handleOpenCreate}>
              Оформить первую заявку
            </Button>
          </Empty>
        </Card>
      )}

      {/* штатное состояние: таблица командировок из PostgreSQL */}
      {viewState === 'normal' && (
        <Table
          dataSource={trips}
          columns={columns}
          rowKey="id"
          scroll={{ x: 'max-content' }}
        />
      )}

      {/* модальное окно создания / редактирования заявки */}
      <CreateTripModal
        open={isModalOpen}
        editingTrip={editingTrip}
        onCancel={handleCloseModal}
        onSaved={handleSavedTrip}
      />

      {/* модальное окно входа, если требуется авторизация */}
      <AuthModal
        open={authModalOpen}
        onCancel={() => setAuthModalOpen(false)}
        onSuccess={() => void loadTrips()}
      />
    </div>
  );
};