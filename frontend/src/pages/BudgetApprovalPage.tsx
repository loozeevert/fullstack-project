// страница контроля бюджетов и согласования заявок с интеграцией FastAPI и PostgreSQL
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Card,
  Spin,
  Alert,
  Empty,
  Space,
  Button,
  Modal,
  Form,
  Input,
  InputNumber,
  message,
} from 'antd';
import { ReloadOutlined, PlusOutlined, LoginOutlined } from '@ant-design/icons';
import type { Trip } from '../entities/trip/types';
import type { DepartmentBudget } from '../entities/department/types';
import {
  fetchDepartments,
  fetchTrips,
  updateTripApi,
  type DepartmentItem,
} from '../shared/api/trips';
import { apiRequest, ApiError } from '../shared/api/client';
import { useAuth } from '../shared/auth/AuthContext';
import { AuthModal } from '../features/auth/AuthModal';
import { BudgetApprovalPanel } from '../features/approve-budget/BudgetApprovalPanel';

// допустимые состояния экрана страницы при работе с реальным API
type ApprovalViewState = 'loading' | 'normal' | 'empty' | 'error';

interface CreateDepartmentFormValues {
  department: string;
  allocated: number;
  spent?: number;
}

// преобразует запись подразделения из API в модель DepartmentBudget с вычисленным remaining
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

export const BudgetApprovalPage: React.FC = () => {
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  // состояние списка командировочных заявок из PostgreSQL
  const [trips, setTrips] = useState<Trip[]>([]);
  // состояние бюджетных лимитов по отделам из PostgreSQL
  const [budgets, setBudgets] = useState<DepartmentBudget[]>([]);
  // текущее состояние отображения страницы
  const [viewState, setViewState] = useState<ApprovalViewState>('loading');
  // текст ошибки при загрузке данных
  const [loadErrorMessage, setLoadErrorMessage] = useState<string>(
    'Не удалось загрузить заявки или бюджеты отделов с сервера.'
  );
  // id поездки, для которой сейчас отправляется решение (approve/reject)
  const [processingTripId, setProcessingTripId] = useState<number | null>(null);
  // модальное окно создания нового подразделения
  const [deptModalOpen, setDeptModalOpen] = useState<boolean>(false);
  // флаг отправки формы создания подразделения
  const [creatingDept, setCreatingDept] = useState<boolean>(false);
  // ошибка внутри модального окна создания подразделения (например, 403 для employee или 400 при дубликате)
  const [deptErrorMessage, setDeptErrorMessage] = useState<string | null>(null);
  // модалка входа, если пользователь не авторизован
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);

  const [deptForm] = Form.useForm<CreateDepartmentFormValues>();

  // загружает реальные заявки и подразделения из FastAPI / PostgreSQL
  const loadApprovalData = useCallback(async () => {
    setViewState('loading');
    setLoadErrorMessage('Не удалось загрузить заявки или бюджеты отделов с сервера.');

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
        setLoadErrorMessage(err.message);
      } else if (err instanceof Error && err.message) {
        setLoadErrorMessage(err.message);
      }
      setViewState('error');
    }
  }, []);

  // загружаем данные после завершения проверки сессии пользователя
  useEffect(() => {
    if (!authLoading) {
      void loadApprovalData();
    }
  }, [authLoading, isAuthenticated, loadApprovalData]);

  // мемоизированная фильтрация заявок, ожидающих решения (статус 'PENDING')
  const pendingTrips = useMemo(
    () => trips.filter((trip) => trip.status === 'PENDING'),
    [trips]
  );

  // обработчик решения по заявке ('approve' или 'reject') с сохранением в PostgreSQL через PUT /api/trips/{id}
  const handleDecision = async (trip: Trip, action: 'approve' | 'reject') => {
    setProcessingTripId(trip.id);
    const nextStatus = action === 'approve' ? 'APPROVED' : 'REJECTED';

    try {
      await updateTripApi(trip.id, {
        code: trip.code,
        title: trip.title,
        destination: trip.destination,
        startDate: trip.startDate,
        endDate: trip.endDate,
        advanceAmount: trip.advanceAmount,
        status: nextStatus,
        employeeName: trip.employeeName,
        departmentId: trip.departmentId ?? null,
      });

      message.success(
        `Заявка ${trip.code} (#${trip.id}) ${action === 'approve' ? 'согласована' : 'отклонена'}`
      );
      await loadApprovalData();
    } catch (err) {
      const text =
        err instanceof ApiError
          ? err.message
          : 'Не удалось обновить статус заявки на сервере';
      message.error(text);
    } finally {
      setProcessingTripId(null);
    }
  };

  // создаёт новое подразделение через POST /api/departments/ (требует роль manager)
  const handleCreateDepartment = async (values: CreateDepartmentFormValues) => {
    setCreatingDept(true);
    setDeptErrorMessage(null);

    try {
      await apiRequest<DepartmentItem>('/departments/', {
        method: 'POST',
        body: {
          department: values.department.trim(),
          allocated: Number(values.allocated),
          spent: Number(values.spent ?? 0),
        },
      });

      message.success(`Подразделение «${values.department.trim()}» добавлено`);
      deptForm.resetFields();
      setDeptModalOpen(false);
      await loadApprovalData();
    } catch (err) {
      const text =
        err instanceof ApiError
          ? err.message
          : 'Не удалось создать подразделение';
      setDeptErrorMessage(text);
    } finally {
      setCreatingDept(false);
    }
  };

  return (
    <div style={{ animation: 'approvalFadeIn 0.35s ease' }}>
      <style>{`
        @keyframes approvalFadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* шапка страницы: заголовок, добавление отдела, обновление и вход при необходимости */}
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
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setDeptErrorMessage(null);
              setDeptModalOpen(true);
            }}
          >
            Добавить отдел
          </Button>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => void loadApprovalData()}
          >
            Обновить
          </Button>
        </Space>
      </div>

      {/* состояние загрузки */}
      {viewState === 'loading' && (
        <Card style={{ textAlign: 'center', padding: 32 }}>
          <Spin size="large" />
          <div style={{ marginTop: 12 }}>
            Загрузка заявок на согласование и лимитов бюджетов из БД...
          </div>
        </Card>
      )}

      {/* состояние ошибки с реальным текстом ошибки от сервера */}
      {viewState === 'error' && (
        <Alert
          type="error"
          showIcon
          message="Ошибка при загрузке данных согласования"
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
              <Button
                size="small"
                danger
                onClick={() => void loadApprovalData()}
              >
                Повторить
              </Button>
            </Space>
          }
        />
      )}

      {/* пустое состояние */}
      {viewState === 'empty' && (
        <Card>
          <Empty description="В базе пока нет заявок и подразделений">
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setDeptErrorMessage(null);
                setDeptModalOpen(true);
              }}
            >
              Создать подразделение
            </Button>
          </Empty>
        </Card>
      )}

      {/* штатное состояние: панель согласования заявок и лимитов отделов */}
      {viewState === 'normal' && (
        <BudgetApprovalPanel
          pendingTrips={pendingTrips}
          budgets={budgets}
          processingTripId={processingTripId}
          onDecision={(trip, action) => void handleDecision(trip, action)}
        />
      )}

      {/* модальное окно создания нового подразделения (POST /api/departments/) */}
      <Modal
        title="Новое подразделение и бюджет"
        open={deptModalOpen}
        onCancel={() => {
          setDeptErrorMessage(null);
          deptForm.resetFields();
          setDeptModalOpen(false);
        }}
        onOk={() => deptForm.submit()}
        okText="Создать"
        cancelText="Отмена"
        confirmLoading={creatingDept}
        destroyOnClose
      >
        {/* выводим ошибку 403 при попытке создать отдел под ролью employee или 400 при дубликате */}
        {deptErrorMessage && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 16 }}
            message={deptErrorMessage}
          />
        )}

        <Form<CreateDepartmentFormValues>
          form={deptForm}
          layout="vertical"
          onFinish={handleCreateDepartment}
          disabled={creatingDept}
          initialValues={{ allocated: 100000, spent: 0 }}
        >
          <Form.Item
            name="department"
            label="Название подразделения"
            rules={[
              { required: true, message: 'Введите название подразделения' },
              { min: 2, message: 'Минимум 2 символа' },
            ]}
          >
            <Input placeholder="Например, Департамент разработки" />
          </Form.Item>

          <Form.Item
            name="allocated"
            label="Выделенный бюджет (руб.)"
            rules={[
              { required: true, message: 'Укажите выделенный бюджет' },
              { type: 'number', min: 0, message: 'Бюджет не может быть отрицательным' },
            ]}
          >
            <InputNumber style={{ width: '100%' }} min={0} step={10000} />
          </Form.Item>

          <Form.Item
            name="spent"
            label="Уже потрачено (руб.)"
            rules={[
              { type: 'number', min: 0, message: 'Сумма не может быть отрицательной' },
            ]}
          >
            <InputNumber style={{ width: '100%' }} min={0} step={5000} />
          </Form.Item>
        </Form>
      </Modal>

      {/* модалка входа при неавторизованном доступе */}
      <AuthModal
        open={authModalOpen}
        onCancel={() => setAuthModalOpen(false)}
        onSuccess={() => void loadApprovalData()}
      />
    </div>
  );
};