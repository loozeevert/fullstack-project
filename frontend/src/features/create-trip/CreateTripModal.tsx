// модальное окно создания и редактирования заявки на командировку с отправкой данных в FastAPI
import React, { useEffect, useState } from 'react';
import { Modal, Form, Input, DatePicker, InputNumber, Select, Alert } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import type { Trip, TripStatus } from '../../entities/trip/types';
import {
  createTripApi,
  fetchDepartments,
  updateTripApi,
  type DepartmentItem,
} from '../../shared/api/trips';
import { useAuth } from '../../shared/auth/AuthContext';
import { ApiError } from '../../shared/api/client';

// тип значений полей формы создания и редактирования заявки
export interface CreateTripFormValues {
  code?: string;
  destination: string;
  title: string;
  dates: [Dayjs, Dayjs];
  advanceAmount: number;
  employeeName?: string;
  departmentId?: number | null;
  status?: TripStatus;
}

// входные пропсы компонента CreateTripModal
interface CreateTripModalProps {
  // управляет видимостью модального окна
  open: boolean;
  // если передана заявка — модалка открывается в режиме редактирования (PUT /api/trips/{id})
  editingTrip?: Trip | null;
  // закрывает модальное окно и сбрасывает поля формы
  onCancel: () => void;
  // вызывается после успешного создания или обновления поездки в БД
  onSaved: (savedTrip: Trip, mode: 'create' | 'edit') => void;
}

// генерирует читаемый код командировки при создании новой заявки, если пользователь не задал свой
function generateTripCode(): string {
  const randomDigits = Math.floor(100 + Math.random() * 900);
  const suffix = Math.floor(10 + Math.random() * 90);
  return `TRP-${randomDigits}-${suffix}`;
}

export const CreateTripModal: React.FC<CreateTripModalProps> = ({
  open,
  editingTrip = null,
  onCancel,
  onSaved,
}) => {
  const { user } = useAuth();
  const [form] = Form.useForm<CreateTripFormValues>();

  // список подразделений из PostgreSQL для выпадающего списка
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  // флаг загрузки подразделений
  const [loadingDepartments, setLoadingDepartments] = useState<boolean>(false);
  // флаг отправки формы на сервер (блокирует кнопки и крутит индикатор на кнопке ОК)
  const [submitting, setSubmitting] = useState<boolean>(false);
  // текст ошибки от бэкенда (например, 422 валидация или 403 нехватка прав)
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isEditMode = Boolean(editingTrip);

  // загружаем список отделов при открытии модального окна, чтобы привязать поездку к подразделению
  useEffect(() => {
    if (!open) {
      return;
    }

    setErrorMessage(null);
    let active = true;

    const loadDeps = async () => {
      setLoadingDepartments(true);
      try {
        const list = await fetchDepartments();
        if (active) {
          setDepartments(list);
        }
      } catch {
        // если список отделов получить не удалось, форму всё равно оставляем доступной
        if (active) {
          setDepartments([]);
        }
      } finally {
        if (active) {
          setLoadingDepartments(false);
        }
      }
    };

    void loadDeps();

    return () => {
      active = false;
    };
  }, [open]);

  // заполняем поля формы при открытии на редактирование или сбрасываем при создании новой заявки
  useEffect(() => {
    if (!open) {
      return;
    }

    if (editingTrip) {
      form.setFieldsValue({
        code: editingTrip.code,
        destination: editingTrip.destination,
        title: editingTrip.title,
        dates: [dayjs(editingTrip.startDate), dayjs(editingTrip.endDate)],
        advanceAmount: editingTrip.advanceAmount,
        employeeName: editingTrip.employeeName,
        departmentId: editingTrip.departmentId ?? null,
        status: editingTrip.status,
      });
    } else {
      form.resetFields();
      form.setFieldsValue({
        advanceAmount: 10000,
        employeeName: user?.full_name || '',
        departmentId: null,
        status: 'PENDING',
      });
    }
  }, [open, editingTrip, form, user]);

  // извлекает понятное сообщение об ошибке из исключения
  const extractErrorText = (err: unknown, fallback: string): string => {
    if (err instanceof ApiError) {
      return err.message;
    }
    if (err instanceof Error && err.message) {
      return err.message;
    }
    return fallback;
  };

  // обработчик успешной валидации формы: отправляет POST или PUT на бэкенд FastAPI
  const handleFinish = async (values: CreateTripFormValues) => {
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const [start, end] = values.dates;
      const resolvedEmployeeName =
        values.employeeName?.trim() || user?.full_name || 'Сотрудник';
      const resolvedCode =
        values.code?.trim() || editingTrip?.code || generateTripCode();
      const resolvedStatus: TripStatus =
        values.status || editingTrip?.status || 'PENDING';

      const payload = {
        code: resolvedCode,
        title: values.title.trim(),
        destination: values.destination.trim(),
        startDate: start.format('YYYY-MM-DD'),
        endDate: end.format('YYYY-MM-DD'),
        advanceAmount: Number(values.advanceAmount),
        status: resolvedStatus,
        employeeName: resolvedEmployeeName,
        departmentId: values.departmentId ?? null,
      };

      const savedTrip = editingTrip
        ? await updateTripApi(editingTrip.id, payload)
        : await createTripApi(payload);

      form.resetFields();
      onSaved(savedTrip, editingTrip ? 'edit' : 'create');
    } catch (err) {
      setErrorMessage(
        extractErrorText(
          err,
          editingTrip
            ? 'Не удалось обновить заявку на командировку'
            : 'Не удалось создать заявку на командировку'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  // отмена создания/редактирования: сбрасывает несохранённый ввод и закрывает окно
  const handleCancel = () => {
    setErrorMessage(null);
    form.resetFields();
    onCancel();
  };

  return (
    <Modal
      title={isEditMode ? `Редактирование заявки #${editingTrip?.id}` : 'Новая заявка на командировку'}
      open={open}
      onCancel={handleCancel}
      onOk={() => form.submit()}
      okText={isEditMode ? 'Сохранить изменения' : 'Отправить на согласование'}
      cancelText="Отмена"
      confirmLoading={submitting}
      destroyOnClose
    >
      {/* выводим ошибки валидации (422), отказа в доступе (403) или авторизации (401) */}
      {errorMessage && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          message={errorMessage}
        />
      )}

      <Form<CreateTripFormValues>
        form={form}
        layout="vertical"
        onFinish={handleFinish}
        disabled={submitting}
        initialValues={{ advanceAmount: 10000, departmentId: null, status: 'PENDING' }}
      >
        {/* код заявки (если оставить пустым при создании, сгенерируется автоматически) */}
        <Form.Item
          name="code"
          label="Код заявки"
          rules={[{ max: 50, message: 'Код заявки не должен превышать 50 символов' }]}
        >
          <Input placeholder="Например, TRP-101 (генерируется автоматически)" />
        </Form.Item>

        {/* город / локация: обязательное поле от 2 символов */}
        <Form.Item
          name="destination"
          label="Город / Локация"
          rules={[
            { required: true, message: 'Укажите город' },
            { min: 2, message: 'Название города должно быть не короче 2 символов' },
          ]}
        >
          <Input placeholder="Например, Екатеринбург" />
        </Form.Item>

        {/* цель поездки: обязательное поле от 3 символов */}
        <Form.Item
          name="title"
          label="Цель поездки"
          rules={[
            { required: true, message: 'Укажите цель поездки' },
            { min: 3, message: 'Опишите цель поездки подробнее' },
          ]}
        >
          <Input placeholder="Монтаж оборудования" />
        </Form.Item>

        {/* диапазон дат командировки в формате ДД.ММ.ГГГГ */}
        <Form.Item
          name="dates"
          label="Период командировки"
          rules={[{ required: true, message: 'Выберите даты начала и окончания' }]}
        >
          <DatePicker.RangePicker style={{ width: '100%' }} format="DD.MM.YYYY" />
        </Form.Item>

        {/* сумма аванса */}
        <Form.Item
          name="advanceAmount"
          label="Сумма аванса (руб.)"
          rules={[
            { required: true, message: 'Укажите сумму аванса' },
            {
              type: 'number',
              min: 0,
              message: 'Сумма аванса не может быть отрицательной',
            },
          ]}
        >
          <InputNumber style={{ width: '100%' }} min={0} step={1000} />
        </Form.Item>

        {/* подразделение из таблицы departments в PostgreSQL */}
        <Form.Item name="departmentId" label="Подразделение">
          <Select
            allowClear
            loading={loadingDepartments}
            placeholder="Выберите подразделение (необязательно)"
            options={departments.map((dep) => ({
              value: dep.id,
              label: `${dep.department} (лимит: ${dep.allocated.toLocaleString()} ₽)`,
            }))}
          />
        </Form.Item>

        {/* ФИО сотрудника */}
        <Form.Item
          name="employeeName"
          label="Сотрудник"
          rules={[{ required: true, message: 'Укажите ФИО сотрудника' }]}
        >
          <Input placeholder="ФИО сотрудника" />
        </Form.Item>
      </Form>
    </Modal>
  );
};