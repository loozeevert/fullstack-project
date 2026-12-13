import React, { useEffect, useMemo, useState } from 'react';
import {
  Card,
  Spin,
  Alert,
  Empty,
  Space,
  Button,
  Segmented,
  message,
} from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
// импорт мок-данных из сущностей trip и department
import { mockTrips } from '../entities/trip/mockData';
import { mockBudgets } from '../entities/department/mockData';
// импорт типов доменных сущностей
import type { Trip } from '../entities/trip/types';
import type { DepartmentBudget } from '../entities/department/types';
// импорт фичи согласования бюджетов из слоя features
import { BudgetApprovalPanel } from '../features/approve-budget/BudgetApprovalPanel';

// допустимые состояния экрана страницы для демонстрации разных сценариев ui
type ApprovalViewState = 'normal' | 'loading' | 'empty' | 'error';

export const BudgetApprovalPage: React.FC = () => {
  // состояние списка командировочных заявок
  const [trips, setTrips] = useState<Trip[]>([]);
  // состояние бюджетных лимитов по отделам
  const [budgets, setBudgets] = useState<DepartmentBudget[]>([]);
  // текущее состояние отображения страницы (по умолчанию 'loading' до первичной загрузки)
  const [viewState, setViewState] = useState<ApprovalViewState>('loading');

  // имитация асинхронной загрузки данных с переводом страницы в нужное состояние
  const loadApprovalData = (targetState: ApprovalViewState = 'normal') => {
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
    }, 400);
  };

  // при первом монтировании страницы загружаем исходные данные в режиме 'normal'
  useEffect(() => {
    loadApprovalData('normal');
  }, []);

  // мемоизированная фильтрация заявок, ожидающих решения (статус 'PENDING')
  const pendingTrips = useMemo(
    () => trips.filter((trip) => trip.status === 'PENDING'),
    [trips]
  );

  // обработчик решения по заявке ('approve' или 'reject')
  const handleDecision = (tripId: string, action: 'approve' | 'reject') => {
    // находим выбранную заявку до обновления массива trips, чтобы узнать сумму аванса
    const targetTrip = trips.find((t) => t.id === tripId);

    // обновляем статус заявки на 'APPROVED' или 'REJECTED'
    setTrips((prev) =>
      prev.map((trip) =>
        trip.id === tripId
          ? { ...trip, status: action === 'approve' ? 'APPROVED' : 'REJECTED' }
          : trip
      )
    );

    // при согласовании увеличиваем потраченную сумму и пересчитываем остаток первого отдела
    if (action === 'approve' && targetTrip) {
      setBudgets((prev) =>
        prev.map((budget, index) => {
          if (index !== 0) return budget;
          const nextSpent = budget.spent + targetTrip.advanceAmount;
          const nextRemaining = Math.max(0, budget.allocated - nextSpent);
          return {
            ...budget,
            spent: nextSpent,
            remaining: nextRemaining,
          };
        })
      );
    }

    // показываем всплывающее уведомление о принятом решении
    message.info(
      `Заявка ${tripId} ${action === 'approve' ? 'согласована' : 'отклонена'}`
    );
  };

  return (
    // корневой контейнер страницы с плавным появлением через css-анимацию approvalFadeIn
    <div style={{ animation: 'approvalFadeIn 0.35s ease' }}>
      {/* локальное описание keyframes для плавного сдвига и проявления контента */}
      <style>{`
        @keyframes approvalFadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* шапка страницы: заголовок, переключатель состояний ui и кнопка сброса */}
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
        <h2 style={{ margin: 0 }}>Контроль бюджетов и согласование заявок</h2>
        <Space wrap>
          {/* переключатель состояний: при выборе 'loading' фиксируем спиннер, иначе подгружаем нужное состояние */}
          <Segmented<ApprovalViewState>
            value={viewState}
            onChange={(value) => {
              if (value === 'loading') {
                setViewState('loading');
              } else {
                loadApprovalData(value);
              }
            }}
            options={[
              { label: 'Данные', value: 'normal' },
              { label: 'Загрузка', value: 'loading' },
              { label: 'Пусто', value: 'empty' },
              { label: 'Ошибка', value: 'error' },
            ]}
          />
          {/* кнопка принудительного сброса к исходным данным */}
          <Button
            icon={<ReloadOutlined />}
            onClick={() => loadApprovalData('normal')}
          >
            Сбросить
          </Button>
        </Space>
      </div>

      {/* состояние загрузки: отображает спиннер и поясняющий текст */}
      {viewState === 'loading' && (
        <Card style={{ textAlign: 'center', padding: 32 }}>
          <Spin size="large" />
          <div style={{ marginTop: 12 }}>
            Загрузка заявок на согласование и лимитов бюджетов...
          </div>
        </Card>
      )}

      {/* состояние ошибки: выводит alert с кнопкой повторной загрузки */}
      {viewState === 'error' && (
        <Alert
          type="error"
          showIcon
          message="Ошибка при загрузке данных согласования"
          description="Не удалось загрузить заявки или бюджеты отделов. Повторите попытку."
          action={
            <Button
              size="small"
              danger
              onClick={() => loadApprovalData('normal')}
            >
              Повторить
            </Button>
          }
        />
      )}

      {/* пустое состояние: выводит заглушку Empty и кнопку загрузки демо-данных */}
      {viewState === 'empty' && (
        <Card>
          <Empty description="Нет заявок и бюджетов для отображения">
            <Button type="primary" onClick={() => loadApprovalData('normal')}>
              Загрузить демо-данные
            </Button>
          </Empty>
        </Card>
      )}

      {/* штатное состояние: рендерит панель согласования и бюджетов с переданными данными и колбэком */}
      {viewState === 'normal' && (
        <BudgetApprovalPanel
          pendingTrips={pendingTrips}
          budgets={budgets}
          onDecision={handleDecision}
        />
      )}
    </div>
  );
};