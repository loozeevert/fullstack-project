// главная страница дашборда со сводкой по поездкам, поиском и прогрессом бюджетов
// (в fsd находится в src/pages/DashboardPage.tsx)
import React, { useEffect, useMemo, useState } from 'react';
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
  Segmented,
} from 'antd';
import {
  CheckOutlined,
  ClockCircleOutlined,
  WalletOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
// импорт мок-данных поездок и бюджетов подразделений
import { mockTrips } from '../entities/trip/mockData';
import { mockBudgets } from '../entities/department/mockData';
// импорт типов доменных сущностей
import type { Trip, TripStatus } from '../entities/trip/types';
import type { DepartmentBudget } from '../entities/department/types';

// допустимые состояния экрана дашборда для переключения режимов отображения
type ViewState = 'normal' | 'loading' | 'empty' | 'error';

// словарь соответствия статуса заявки и цвета тега в ant design
const statusColorMap: Record<TripStatus, string> = {
  DRAFT: 'default',
  PENDING: 'gold',
  APPROVED: 'green',
  REJECTED: 'red',
  COMPLETED: 'blue',
};

export const DashboardPage: React.FC = () => {
  // состояние текущего режима экрана (по умолчанию 'loading' до загрузки данных)
  const [viewState, setViewState] = useState<ViewState>('loading');
  // поисковый запрос для фильтрации таблицы поездок
  const [searchQuery, setSearchQuery] = useState<string>('');
  // список командировок
  const [trips, setTrips] = useState<Trip[]>([]);
  // список бюджетов по отделам
  const [budgets, setBudgets] = useState<DepartmentBudget[]>([]);

  // имитация загрузки данных дашборда и перевода экрана в выбранное состояние
  const loadDashboardData = (targetState: ViewState = 'normal') => {
    setViewState('loading');
    setTimeout(() => {
      if (targetState === 'error') {
        setViewState('error');
        return;
      }
      if (targetState === 'empty') {
        setTrips([]);
        setBudgets([]);
        setViewState('empty');
        return;
      }
      setTrips(mockTrips);
      setBudgets(mockBudgets);
      setViewState('normal');
    }, 500);
  };

  // загружаем начальные данные при монтировании компонента
  useEffect(() => {
    loadDashboardData('normal');
  }, []);

  // фильтруем поездки по строке поиска (цель, город, сотрудник или код заявки)
  const filteredTrips = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return trips;
    return trips.filter(
      (trip) =>
        trip.title.toLowerCase().includes(query) ||
        trip.destination.toLowerCase().includes(query) ||
        trip.employeeName.toLowerCase().includes(query) ||
        trip.id.toLowerCase().includes(query)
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
    { title: 'Код', dataIndex: 'id', key: 'id' },
    { title: 'Цель / Направление', dataIndex: 'title', key: 'title' },
    { title: 'Сотрудник', dataIndex: 'employeeName', key: 'employeeName' },
    {
      title: 'Аванс',
      dataIndex: 'advanceAmount',
      key: 'advanceAmount',
      // форматируем сумму аванса с разделителями разрядов и знаком рубля
      render: (val: number) => `${val.toLocaleString()} ₽`,
    },
    {
      title: 'Статус',
      dataIndex: 'status',
      key: 'status',
      // отображаем статус цветным тегом по словарю statusColorMap
      render: (status: TripStatus) => (
        <Tag color={statusColorMap[status] ?? 'blue'}>{status}</Tag>
      ),
    },
  ];

  return (
    // корневой контейнер с плавной анимацией появления dashboardFadeIn
    <div style={{ animation: 'dashboardFadeIn 0.35s ease' }}>
      {/* keyframes для плавного появления страницы */}
      <style>{`
        @keyframes dashboardFadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* верхняя панель: заголовок страницы, переключатель состояний и кнопка обновления */}
      <Row gutter={[16, 16]} align="middle" justify="space-between">
        <Col>
          <h2 style={{ margin: 0 }}>Сводка по путешествиям и бюджету</h2>
        </Col>
        <Col>
          <Space wrap>
            {/* переключатель состояний normal / loading / empty / error */}
            <Segmented<ViewState>
              value={viewState}
              onChange={(value) => {
                if (value === 'loading') {
                  setViewState('loading');
                } else {
                  loadDashboardData(value);
                }
              }}
              options={[
                { label: 'Данные', value: 'normal' },
                { label: 'Загрузка', value: 'loading' },
                { label: 'Пусто', value: 'empty' },
                { label: 'Ошибка', value: 'error' },
              ]}
            />
            {/* кнопка повторной загрузки нормальных данных */}
            <Button
              icon={<ReloadOutlined />}
              onClick={() => loadDashboardData('normal')}
            >
              Обновить
            </Button>
          </Space>
        </Col>
      </Row>

      {/* экран загрузки */}
      {viewState === 'loading' && (
        <Card style={{ marginTop: 16, textAlign: 'center', padding: 32 }}>
          <Spin size="large" />
          <div style={{ marginTop: 12 }}>Загрузка показателей и поездок...</div>
        </Card>
      )}

      {/* экран ошибки загрузки */}
      {viewState === 'error' && (
        <Alert
          style={{ marginTop: 16 }}
          type="error"
          showIcon
          message="Не удалось загрузить данные дашборда"
          description="Проверьте подключение или повторите попытку загрузки демонстрационных данных."
          action={
            <Button size="small" danger onClick={() => loadDashboardData('normal')}>
              Повторить
            </Button>
          }
        />
      )}

      {/* экран пустого состояния */}
      {viewState === 'empty' && (
        <Card style={{ marginTop: 16 }}>
          <Empty
            description="Нет данных по поездкам и бюджетам для отображения"
          >
            <Button type="primary" onClick={() => loadDashboardData('normal')}>
              Загрузить демо-данные
            </Button>
          </Empty>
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
                  // поле поиска по коду, цели, городу или имени сотрудника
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
                {/* если после фильтрации ничего не найдено, показываем Empty */}
                {filteredTrips.length === 0 ? (
                  <Empty description="Поездки по текущему запросу не найдены" />
                ) : (
                  <Table
                    dataSource={filteredTrips}
                    columns={columns}
                    rowKey="id"
                    pagination={false}
                  />
                )}
              </Card>
            </Col>
            <Col xs={24} lg={8}>
              <Card title="Использование бюджетов">
                {/* для каждого отдела считаем процент освоения и выводим прогресс-бар */}
                {budgets.map((b) => {
                  const percent =
                    b.allocated > 0 ? Math.round((b.spent / b.allocated) * 100) : 0;
                  return (
                    <div key={b.department} style={{ marginBottom: 16 }}>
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
                })}
              </Card>
            </Col>
          </Row>
        </>
      )}
    </div>
  );
};