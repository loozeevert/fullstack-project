// компонент панели согласования командировочных заявок и контроля квартальных лимитов отделов
import React from 'react';
import { Table, Button, Space, Card, Progress, Empty } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CheckOutlined, CloseOutlined } from '@ant-design/icons';
import type { Trip } from '../../entities/trip/types';
import type { DepartmentBudget } from '../../entities/department/types';

// входные пропсы компонента BudgetApprovalPanel
interface BudgetApprovalPanelProps {
  // список поездок со статусом PENDING, ожидающих решения руководителя
  pendingTrips: Trip[];
  // массив бюджетных лимитов по подразделениям из PostgreSQL
  budgets: DepartmentBudget[];
  // id поездки, по которой в данный момент выполняется запрос согласования/отклонения
  processingTripId?: number | null;
  // колбэк обработки заявки: передаёт объект поездки и выбранное действие ('approve' или 'reject')
  onDecision: (trip: Trip, action: 'approve' | 'reject') => void;
}

export const BudgetApprovalPanel: React.FC<BudgetApprovalPanelProps> = ({
  pendingTrips,
  budgets,
  processingTripId = null,
  onDecision,
}) => {
  // конфигурация столбцов таблицы заявок на согласование
  const columns: ColumnsType<Trip> = [
    { title: 'Код', dataIndex: 'code', key: 'code', width: 120 },
    { title: 'Сотрудник', dataIndex: 'employeeName', key: 'employeeName' },
    { title: 'Направление', dataIndex: 'destination', key: 'destination' },
    {
      title: 'Сумма аванса',
      dataIndex: 'advanceAmount',
      key: 'advanceAmount',
      // форматируем число с разделителями разрядов и знаком рубля
      render: (value: number) => `${value.toLocaleString()} ₽`,
    },
    {
      title: 'Действие',
      key: 'action',
      width: 220,
      // рендерим кнопки согласования и отклонения для конкретной строки заявки (record)
      render: (_: unknown, record: Trip) => {
        const isRowBusy = processingTripId === record.id;
        return (
          <Space>
            <Button
              type="primary"
              icon={<CheckOutlined />}
              size="small"
              loading={isRowBusy}
              disabled={processingTripId !== null && !isRowBusy}
              onClick={() => onDecision(record, 'approve')}
            >
              Согласовать
            </Button>
            <Button
              danger
              icon={<CloseOutlined />}
              size="small"
              loading={isRowBusy}
              disabled={processingTripId !== null && !isRowBusy}
              onClick={() => onDecision(record, 'reject')}
            >
              Отклонить
            </Button>
          </Space>
        );
      },
    },
  ];

  return (
    // фрагмент группирует две карточки: очередь согласований и лимиты отделов
    <>
      {/* карточка заявок, ожидающих согласования руководителя */}
      <Card title="Ожидают согласования руководителя">
        {/* если заявок в статусе PENDING нет, выводим пустое состояние */}
        {pendingTrips.length === 0 ? (
          <Empty description="Заявок в статусе PENDING сейчас нет" />
        ) : (
          // иначе отображаем таблицу заявок без пагинации; rowKey задаёт уникальный ключ строки по id заявки
          <Table
            dataSource={pendingTrips}
            columns={columns}
            rowKey="id"
            pagination={false}
            scroll={{ x: 'max-content' }}
          />
        )}
      </Card>

      {/* карточка с прогресс-барами расходования бюджета по отделам */}
      <Card title="Лимиты отделов на текущий квартал" style={{ marginTop: 24 }}>
        {/* заглушка при отсутствии данных о бюджетах */}
        {budgets.length === 0 ? (
          <Empty description="Данные по лимитам отделов в базе пока отсутствуют" />
        ) : (
          // перебираем бюджеты подразделений и рисуем блок с показателями и прогресс-баром
          budgets.map((budget) => {
            // вычисляем процент освоения бюджета (ограничиваем сверху значением 100 и защищаем от деления на 0)
            const percent =
              budget.allocated > 0
                ? Math.min(100, Math.round((budget.spent / budget.allocated) * 100))
                : 0;

            return (
              <div key={budget.id} style={{ marginBottom: 20 }}>
                {/* верхняя строка: название отдела и остаток лимита */}
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong>{budget.department}</strong>
                  <span>Остаток: {budget.remaining.toLocaleString()} ₽</span>
                </div>
                {/* вспомогательная строка с потраченной суммой и общим выделенным лимитом */}
                <div
                  style={{
                    fontSize: 12,
                    color: '#94a3b8',
                    marginBottom: 4,
                  }}
                >
                  Потрачено: {budget.spent.toLocaleString()} ₽ из{' '}
                  {budget.allocated.toLocaleString()} ₽
                </div>
                {/* индикатор прогресса: при освоении выше 90% переводится в красный статус exception */}
                <Progress
                  percent={percent}
                  status={percent > 90 ? 'exception' : 'active'}
                />
              </div>
            );
          })
        )}
      </Card>
    </>
  );
};