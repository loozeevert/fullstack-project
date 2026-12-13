// главная страница дашборда со сводкой по поездкам, поиском и прогрессом бюджетов из PostgreSQL
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Card,
  Row,
  Col,
  Statistic,
  Table,
  Tag,
  Progress,
  Spin,
  Alert,
  Empty,
  Space,
  Button,
  Input,
} from 'antd';
import {
  CheckOutlined,
  ClockCircleOutlined,
  WalletOutlined,
  ReloadOutlined,
  SearchOutlined,
  LoginOutlined,
} from '@ant-design/icons';
import type { Trip, TripStatus } from '../entities/trip/types';
import type { DepartmentBudget } from '../entities/department/types';
import {
  fetchDepartments,
  fetchTrips,
  type DepartmentItem,
} from '../shared/api/trips';
import { ApiError } from '../shared/api/client';
import { useAuth } from '../shared/auth/AuthContext';
import { AuthModal } from '../features/auth/AuthModal';

// допустимые состояния экрана дашборда при работе с реальным API
type ViewState = 'loading' | 'normal' | 'empty' | 'error';

// словарь соответствия статуса заявки и цвета тега в ant design
const statusColorMap: Record<TripStatus, string> = {
  DRAFT: 'default',
  PENDING: 'gold',
  APPROVED: 'green',
  REJECTED: 'red',
  COMPLETED: 'blue',
};

// преобразует запись подразделения из API в модель DepartmentBudget с расчётом remaining
function mapDepartmentToBudget(item: DepartmentItem): DepartmentBudget {
  const allocated = Number(item.allocated) || 0;
  const spent = Number(item.spent) || 0;
  return {
    id: item.id,
    department: item.department,
    allocated,
    spent,
    remaining: Math.max(0, allocated - spent),
  };
}

export const DashboardPage: React.FC = () => {
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  // состояние текущего режима экрана (по умолчанию 'loading' до первичной загрузки с сервера)
  const [viewState, setViewState] = useState<ViewState>('loading');
  // текст ошибки при загрузке сводных данных дашборда
  const [errorMessage, setErrorMessage] = useState<string>(
    'Не удалось загрузить данные поездок и бюджетов с сервера.'
  );
  // поисковый запрос для фильтрации таблицы поездок
  const [searchQuery, setSearchQuery] = useState<string>('');
  // список командировок из PostgreSQL
  const [trips, setTrips] = useState<Trip[]>([]);
  // список бюджетов по отделам из PostgreSQL
  const [budgets, setBudgets] = useState<DepartmentBudget[]>([]);
  // модальное окно входа, если пользователь не авторизован
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);

  // загружает реальные данные поездок и подразделений из FastAPI / PostgreSQL
  const loadDashboardData = useCallback(async () => {
    setViewState('loading');
    setErrorMessage('Не удалось загрузить данные поездок и бюджетов с сервера.');

    try {
      const [tripsData, departmentsData] = await Promise.all([
        fetchTrips(),
        fetchDepartments(),
      ]);

      const mappedBudgets = departmentsData.map(mapDepartmentToBudget);
      setTrips(tripsData);
      setBudgets(mappedBudgets);

      if (tripsData.length === 0 && mappedBudgets.length === 0) {
        setViewState('empty');
      } else {
        setViewState('normal');
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else if (err instanceof Error && err.message) {
        setErrorMessage(err.message);
      }
      setViewState('error');
    }
  }, []);

  // загружаем данные после завершения первичной проверки токена авторизации
  useEffect(() => {
    if (!authLoading) {
      void loadDashboardData();
    }
  }, [authLoading, isAuthenticated, loadDashboardData]);

  // фильтруем поездки по строке поиска (код заявки, цель, город или сотрудник)
  const filteredTrips = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return trips;
    return trips.filter(
      (trip) =>
        trip.code.toLowerCase().includes(query) ||
        trip.title.toLowerCase().includes(query) ||
        trip.destination.toLowerCase().includes(query) ||
        trip.employeeName.toLowerCase().includes(query) ||
        String(trip.id).includes(query)
    );
  }, [trips, searchQuery]);

  // количество заявок в статусе PENDING или DRAFT
  const activeRequestsCount = useMemo(
    () => trips.filter((t) => t.status === 'PENDING' || t.status === 'DRAFT').length,
    [trips]
  );

  // общая сумма всех авансов по текущему списку поездок
  const totalAdvancesAmount = useMemo(
    () => trips.reduce((acc, t) => acc + t.advanceAmount, 0),
    [trips]
  );

  // количество завершённых поездок (статус COMPLETED)
  const completedTripsCount = useMemo(
    () => trips.filter((t) => t.status === 'COMPLETED').length,
    [trips]
  );

  // описание колонок таблицы поездок
  const columns = [
    { title: 'Код', dataIndex: 'code', key: 'code', width: 130 },
    { title: 'Цель / Направление', dataIndex: 'title', key: 'title' },
    { title: 'Город', dataIndex: 'destination', key: 'destination' },
    { title: 'Сотрудник', dataIndex: 'employeeName', key: 'employeeName' },
    {
      title: 'Аванс',
      dataIndex: 'advanceAmount',
      key: 'advanceAmount',
      render: (val: number) => `${val.toLocaleString()} ₽`,
    },
    {
      title: 'Статус',
      dataIndex: 'status',
      key: 'status',
      render: (status: TripStatus) => (
        <Tag color={statusColorMap[status] ?? 'blue'}>{status}</Tag>
      ),
    },
  ];

  return (
    <div style={{ animation: 'dashboardFadeIn 0.35s ease' }}>
      <style>{`
        @keyframes dashboardFadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* верхняя панель: заголовок страницы и кнопка обновления данных из БД */}
      <Row gutter={[16, 16]} align="middle" justify="space-between">
        <Col>
          <h2 style={{ margin: 0 }}>Сводка по путешествиям и бюджету</h2>
        </Col>
        <Col>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => void loadDashboardData()}
          >
            Обновить
          </Button>
        </Col>
      </Row>

      {/* экран загрузки */}
      {viewState === 'loading' && (
        <Card style={{ marginTop: 16, textAlign: 'center', padding: 32 }}>
          <Spin size="large" />
          <div style={{ marginTop: 12 }}>Загрузка показателей и поездок из БД...</div>
        </Card>
      )}

      {/* экран ошибки загрузки с реальным сообщением от сервера */}
      {viewState === 'error' && (
        <Alert
          style={{ marginTop: 16 }}
          type="error"
          showIcon
          message="Не удалось загрузить данные дашборда"
          description={errorMessage}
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
              <Button
                size="small"
                danger
                onClick={() => void loadDashboardData()}
              >
                Повторить
              </Button>
            </Space>
          }
        />
      )}

      {/* экран пустого состояния */}
      {viewState === 'empty' && (
        <Card style={{ marginTop: 16 }}>
          <Empty description="В базе пока нет данных по поездкам и бюджетам" />
        </Card>
      )}

      {/* основной контент дашборда в состоянии normal */}
      {viewState === 'normal' && (
        <>
          {/* три карточки ключевых метрик сверху */}
          <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
            <Col xs={24} sm={8}>
              <Card>
                <Statistic
                  title="Активные заявки"
                  value={activeRequestsCount}
                  prefix={<ClockCircleOutlined />}
                />
              </Card>
            </Col>
            <Col xs={24} sm={8}>
              <Card>
                <Statistic
                  title="Сумма авансов"
                  value={totalAdvancesAmount}
                  suffix="₽"
                  prefix={<WalletOutlined />}
                />
              </Card>
            </Col>
            <Col xs={24} sm={8}>
              <Card>
                <Statistic
                  title="Завершенные поездки"
                  value={completedTripsCount}
                  prefix={<CheckOutlined />}
                />
              </Card>
            </Col>
          </Row>

          {/* нижний блок: слева таблица поездок с поиском, справа прогресс бюджетов по отделам */}
          <Row gutter={[16, 16]} style={{ marginTop: 24 }}>
            <Col xs={24} lg={16}>
              <Card
                title="Последние поездки"
                extra={
                  <Input
                    allowClear
                    placeholder="Поиск по коду, цели, городу..."
                    prefix={<SearchOutlined />}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{ width: 240 }}
                  />
                }
              >
                {filteredTrips.length === 0 ? (
                  <Empty description="Поездки по текущему запросу не найдены" />
                ) : (
                  <Table
                    dataSource={filteredTrips}
                    columns={columns}
                    rowKey="id"
                    pagination={false}
                    scroll={{ x: 'max-content' }}
                  />
                )}
              </Card>
            </Col>
            <Col xs={24} lg={8}>
              <Card title="Использование бюджетов">
                {budgets.length === 0 ? (
                  <Empty description="Подразделения в базе не найдены" />
                ) : (
                  budgets.map((b) => {
                    const percent =
                      b.allocated > 0
                        ? Math.min(100, Math.round((b.spent / b.allocated) * 100))
                        : 0;
                    return (
                      <div key={b.id} style={{ marginBottom: 16 }}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            marginBottom: 4,
                          }}
                        >
                          <span>{b.department}</span>
                          <span>
                            {b.spent.toLocaleString()} / {b.allocated.toLocaleString()} ₽
                          </span>
                        </div>
                        <Progress
                          percent={percent}
                          status={percent > 90 ? 'exception' : 'active'}
                        />
                      </div>
                    );
                  })
                )}
              </Card>
            </Col>
          </Row>
        </>
      )}

      {/* модалка входа, если пользователь открыл страницу неавторизованным */}
      <AuthModal
        open={authModalOpen}
        onCancel={() => setAuthModalOpen(false)}
        onSuccess={() => void loadDashboardData()}
      />
    </div>
  );
};