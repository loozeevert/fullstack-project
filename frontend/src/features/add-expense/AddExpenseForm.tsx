// компонент формы добавления позиции расхода с загрузкой чека, OCR и сохранением в БД
import React, { useState } from 'react';
import {
  Card,
  Upload,
  Button,
  Form,
  Input,
  DatePicker,
  Select,
  InputNumber,
  message,
  Row,
  Col,
  Alert,
} from 'antd';
import type { UploadFile } from 'antd/es/upload/interface';
import {
  UploadOutlined,
  ScanOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import type { ExpenseCategory } from '../../entities/expense/types';
import { tokenStorage } from '../../shared/api/client';

// базовый адрес API бэкенда (совпадает с настройкой по умолчанию в shared/api/client.ts)
const API_BASE_URL =
  import.meta.env.VITE_API_URL?.replace(/\/+$/, '') || 'http://127.0.0.1:8000/api';

// тип значений полей формы расхода (внутри формы дата хранится как объект Dayjs)
export interface ExpenseFormValues {
  amount: number;
  date: Dayjs;
  category: ExpenseCategory;
  description?: string;
}

// структура данных для отправки на POST /api/expenses/ при сохранении расхода в PostgreSQL
export interface CreateExpensePayload {
  trip_id: number;
  category: ExpenseCategory;
  amount: number;
  expense_date: string;
  receipt_url?: string | null;
  description?: string | null;
}

// структура ответа от эндпоинта /api/expenses/parse-receipt
interface ReceiptParseApiResponse {
  amount?: number | null;
  date?: string | null;
  category?: string | null;
  description?: string | null;
  ocr_engine?: string;
}

// входные пропсы компонента AddExpenseForm
interface AddExpenseFormProps {
  tripId?: number;
  onAddExpense: (payload: CreateExpensePayload) => Promise<void> | void;
}

// допустимые значения категорий расхода
const VALID_CATEGORIES: ExpenseCategory[] = ['FOOD', 'HOTEL', 'TRANSPORT', 'OTHER'];

export const AddExpenseForm: React.FC<AddExpenseFormProps> = ({
  tripId,
  onAddExpense,
}) => {
  // экземпляр формы ant design для программного заполнения и сброса полей
  const [form] = Form.useForm<ExpenseFormValues>();
  // состояние загрузки во время запроса распознавания чека к бэкенду
  const [scanning, setScanning] = useState<boolean>(false);
  // состояние отправки формы при записи расхода в базу данных
  const [submitting, setSubmitting] = useState<boolean>(false);
  // флаг успешного распознавания для показа информационного баннера
  const [ocrSuccess, setOcrSuccess] = useState<boolean>(false);
  // список загруженных файлов чека (храним максимум 1 файл)
  const [fileList, setFileList] = useState<UploadFile[]>([]);

  // отправляет файл чека на бэкенд и автозаполняет поля формы распознанными данными
  const handleParseReceiptFile = async (targetFile?: UploadFile) => {
    const fileToParse = targetFile ?? fileList[0];
    const rawFile = fileToParse?.originFileObj;

    // если файл ещё не выбран — предупреждаем пользователя
    if (!rawFile) {
      message.warning('Сначала выберите или перетащите фотографию чека');
      return;
    }

    setScanning(true);
    setOcrSuccess(false);

    try {
      // формируем multipart/form-data с файлом чека
      const formData = new FormData();
      formData.append('file', rawFile, fileToParse.name || 'receipt.png');

      // подставляем Bearer-токен из tokenStorage для прохождения авторизации на бэкенде
      const token = tokenStorage.getAccessToken();
      const response = await fetch(`${API_BASE_URL}/expenses/parse-receipt`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: formData,
      });

      const data = (await response.json().catch(() => ({}))) as ReceiptParseApiResponse & {
        detail?: string;
      };

      if (!response.ok) {
        throw new Error(data.detail || 'Не удалось распознать чек');
      }

      // проверяем категорию на соответствие доменному типу ExpenseCategory
      const nextCategory: ExpenseCategory =
        data.category && VALID_CATEGORIES.includes(data.category as ExpenseCategory)
          ? (data.category as ExpenseCategory)
          : 'OTHER';

      // преобразуем строку даты (YYYY-MM-DD) в объект Dayjs для DatePicker
      const parsedDayjs =
        data.date && dayjs(data.date).isValid() ? dayjs(data.date) : undefined;

      // обновляем только те поля, которые удалось извлечь (чтобы не затереть ввод пользователя)
      form.setFieldsValue({
        ...(typeof data.amount === 'number' ? { amount: data.amount } : {}),
        ...(parsedDayjs ? { date: parsedDayjs } : {}),
        category: nextCategory,
        ...(data.description ? { description: data.description } : {}),
      });

      setOcrSuccess(true);
      message.success(
        `Данные извлечены (${data.ocr_engine || 'OCR'}). Проверьте поля перед сохранением.`
      );
    } catch (err) {
      const text =
        err instanceof Error ? err.message : 'Ошибка при распознавании чека';
      message.error(text);
    } finally {
      setScanning(false);
    }
  };

  // обработчик отправки валидной формы: передаёт данные наверх для сохранения в PostgreSQL
  const handleFinish = async (values: ExpenseFormValues) => {
    if (!tripId) {
      message.warning('Сначала выберите командировку вверху страницы');
      return;
    }

    const uploadedFile = fileList[0];
    setSubmitting(true);

    try {
      await onAddExpense({
        trip_id: tripId,
        category: values.category,
        amount: values.amount,
        expense_date: values.date.format('YYYY-MM-DD'),
        receipt_url: uploadedFile?.name || null,
        description: values.description?.trim() || 'Расход по командировке',
      });

      // очищаем форму и прикреплённый файл только после успешного сохранения в БД
      form.resetFields();
      setOcrSuccess(false);
      setFileList([]);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Row gutter={[24, 24]} style={{ marginTop: 24 }}>
      {/* левая колонка: drag-and-drop загрузка чека и кнопка запуска распознавания */}
      <Col xs={24} md={10}>
        <Card
          title="Фотография чека"
          bordered={false}
          style={{ background: '#0f172a', border: '1px solid #1e293b' }}
        >
          {/* beforeUpload={() => false} отключает автоматическую загрузку по умолчанию */}
          <Upload.Dragger
            beforeUpload={() => false}
            maxCount={1}
            listType="picture"
            fileList={fileList}
            onChange={({ fileList: nextList }) => {
              const trimmed = nextList.slice(-1);
              setFileList(trimmed);
              const latest = trimmed[0];
              // при выборе нового файла сразу запускаем распознавание на бэкенде
              if (latest?.originFileObj) {
                void handleParseReceiptFile(latest);
              } else {
                setOcrSuccess(false);
              }
            }}
            style={{ background: '#0b192c', borderColor: '#334155' }}
          >
            <p className="ant-upload-drag-icon">
              <UploadOutlined style={{ fontSize: 36, color: '#38bdf8' }} />
            </p>
            <p className="ant-upload-text" style={{ color: '#f1f5f9' }}>
              Нажмите или перетащите фото чека сюда
            </p>
            <p className="ant-upload-hint" style={{ color: '#94a3b8' }}>
              Поддерживаются форматы JPG, PNG — поля заполнятся автоматически
            </p>
          </Upload.Dragger>

          {/* кнопка ручного запуска распознавания для текущего файла */}
          <Button
            type="primary"
            icon={<ScanOutlined />}
            onClick={() => void handleParseReceiptFile()}
            loading={scanning}
            style={{ marginTop: 16, width: '100%' }}
          >
            Распознать чек (OCR)
          </Button>
        </Card>
      </Col>

      {/* правая колонка: форма параметров расхода с валидацией */}
      <Col xs={24} md={14}>
        <Card title="Параметры расхода (валидация)" bordered={false}>
          {ocrSuccess && (
            <Alert
              message="Данные распознаны автоматически"
              description="Проверьте правильность извлеченной суммы, даты и категории перед сохранением."
              type="info"
              showIcon
              icon={<CheckCircleOutlined />}
              style={{ marginBottom: 16 }}
            />
          )}

          <Form<ExpenseFormValues>
            form={form}
            layout="vertical"
            onFinish={handleFinish}
            initialValues={{ category: 'FOOD' }}
          >
            {/* сумма расхода */}
            <Form.Item
              name="amount"
              label="Сумма расхода (руб.)"
              rules={[
                { required: true, message: 'Введите сумму' },
                {
                  type: 'number',
                  min: 0.01,
                  message: 'Сумма должна быть больше 0 ₽',
                },
              ]}
            >
              <InputNumber style={{ width: '100%' }} precision={2} min={0} />
            </Form.Item>

            {/* дата чека */}
            <Form.Item
              name="date"
              label="Дата чека"
              rules={[{ required: true, message: 'Выберите дату' }]}
            >
              <DatePicker style={{ width: '100%' }} format="DD.MM.YYYY" />
            </Form.Item>

            {/* категория расхода */}
            <Form.Item
              name="category"
              label="Категория"
              rules={[{ required: true, message: 'Выберите категорию' }]}
            >
              <Select>
                <Select.Option value="FOOD">Питание и суточные</Select.Option>
                <Select.Option value="HOTEL">Проживание / Гостиница</Select.Option>
                <Select.Option value="TRANSPORT">Билеты / Транспорт</Select.Option>
                <Select.Option value="OTHER">Прочие представительские</Select.Option>
              </Select>
            </Form.Item>

            {/* комментарий / назначение платежа */}
            <Form.Item
              name="description"
              label="Назначение платежа / Комментарий"
              rules={[
                { max: 300, message: 'Комментарий не должен превышать 300 символов' },
              ]}
            >
              <Input.TextArea rows={3} />
            </Form.Item>

            <Button type="primary" htmlType="submit" loading={submitting} disabled={!tripId}>
              Сохранить в отчет
            </Button>
          </Form>
        </Card>
      </Col>
    </Row>
  );
};