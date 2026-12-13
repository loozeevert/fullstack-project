// компонент формы добавления позиции расхода с загрузкой чека и имитацией ocr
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
import type { ExpenseCategory, ExpenseReceipt } from '../../entities/expense/types';

// тип значений полей формы расхода (внутри формы дата хранится как объект Dayjs)
export interface ExpenseFormValues {
  amount: number;
  date: Dayjs;
  category: ExpenseCategory;
  description?: string;
}

// входные пропсы компонента AddExpenseForm
interface AddExpenseFormProps {
  // идентификатор поездки по умолчанию, если не передан явно
  tripId?: string;
  // колбэк для передачи готового расхода родительской странице отчёта
  onAddExpense: (expense: ExpenseReceipt) => void;
}

export const AddExpenseForm: React.FC<AddExpenseFormProps> = ({
  tripId = 'SZN-1',
  onAddExpense,
}) => {
  // экземпляр формы ant design для программного заполнения и сброса полей
  const [form] = Form.useForm<ExpenseFormValues>();
  // состояние загрузки во время имитации распознавания чека
  const [scanning, setScanning] = useState<boolean>(false);
  // флаг успешного ocr-распознавания для показа информационного баннера
  const [ocrSuccess, setOcrSuccess] = useState<boolean>(false);
  // список загруженных файлов чека (максимум 1 файл)
  const [fileList, setFileList] = useState<UploadFile[]>([]);

  // имитация работы ocr: включает спиннер на 1.2 сек и подставляет тестовые данные в форму
  const handleOcrSimulation = () => {
    setScanning(true);
    setTimeout(() => {
      setScanning(false);
      setOcrSuccess(true);
      form.setFieldsValue({
        amount: 2450.0,
        date: dayjs('2026-11-02'),
        category: 'FOOD',
        description: 'Обед в командировке (ООО Ресторан-Сервис, ИНН 7701234567)',
      });
      message.success('Данные успешно извлечены из фото чека!');
    }, 1200);
  };

  // обработчик отправки валидной формы: формирует объект ExpenseReceipt и очищает форму
  const handleFinish = (values: ExpenseFormValues) => {
    const uploadedFile = fileList[0];
    // получаем ссылку на картинку или создаём временный object url из загруженного файла
    const previewUrl =
      uploadedFile?.url ||
      (uploadedFile?.originFileObj
        ? URL.createObjectURL(uploadedFile.originFileObj)
        : undefined);

    // собираем доменную сущность расхода в нужном формате дат и полей
    const newExpense: ExpenseReceipt = {
      id: `EXP-${Math.floor(100 + Math.random() * 900)}`,
      tripId,
      imageUrl: previewUrl,
      extractedAmount: values.amount,
      extractedDate: values.date.format('YYYY-MM-DD'),
      category: values.category,
      description: values.description?.trim() || 'Расход по командировке',
      isConfirmed: true,
    };

    // передаём новый расход наверх и сбрасываем локальные состояния формы
    onAddExpense(newExpense);
    form.resetFields();
    setOcrSuccess(false);
    setFileList([]);
    message.success('Позиция расхода добавлена в авансовый отчет');
  };

  return (
    // двухколоночная адаптивная сетка: слева загрузка чека, справа форма с валидацией
    <Row gutter={[24, 24]} style={{ marginTop: 24 }}>
      {/* левая колонка: drag-and-drop загрузка файла и кнопка запуска ocr */}
      <Col xs={24} md={10}>
        <Card
          title="Фотография чека"
          bordered={false}
          style={{ background: '#0f172a', border: '1px solid #1e293b' }}
        >
          {/* beforeUpload={() => false} отключает автоотправку файла на сервер, оставляя его в fileList */}
          <Upload.Dragger
            beforeUpload={() => false}
            maxCount={1}
            listType="picture"
            fileList={fileList}
            onChange={({ fileList: nextList }) => setFileList(nextList)}
            style={{ background: '#0b192c', borderColor: '#334155' }}
          >
            <p className="ant-upload-drag-icon">
              <UploadOutlined style={{ fontSize: 36, color: '#38bdf8' }} />
            </p>
            <p className="ant-upload-text" style={{ color: '#f1f5f9' }}>
              Нажмите или перетащите фото чека сюда
            </p>
            <p className="ant-upload-hint" style={{ color: '#94a3b8' }}>
              Поддерживаются форматы JPG, PNG, PDF
            </p>
          </Upload.Dragger>

          {/* кнопка запуска имитации распознавания */}
          <Button
            type="primary"
            icon={<ScanOutlined />}
            onClick={handleOcrSimulation}
            loading={scanning}
            style={{ marginTop: 16, width: '100%' }}
          >
            Распознать чек (OCR)
          </Button>
        </Card>
      </Col>

      {/* правая колонка: карточка с полями расхода и правилами валидации ant design */}
      <Col xs={24} md={14}>
        <Card title="Параметры расхода (валидация)" bordered={false}>
          {/* уведомление появляется после автозаполнения полей через ocr */}
          {ocrSuccess && (
            <Alert
              message="Данные распознаны автоматически"
              description="Проверьте правильность извлеченной суммы и даты перед подтверждением."
              type="info"
              showIcon
              icon={<CheckCircleOutlined />}
              style={{ marginBottom: 16 }}
            />
          )}

          {/* форма с дефолтной категорией FOOD и обработчиком успешной валидации */}
          <Form<ExpenseFormValues>
            form={form}
            layout="vertical"
            onFinish={handleFinish}
            initialValues={{ category: 'FOOD' }}
          >
            {/* поле суммы: обязательное, положительное число с точностью до копеек */}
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

            {/* поле даты чека с отображением в формате ДД.ММ.ГГГГ */}
            <Form.Item
              name="date"
              label="Дата чека"
              rules={[{ required: true, message: 'Выберите дату' }]}
            >
              <DatePicker style={{ width: '100%' }} format="DD.MM.YYYY" />
            </Form.Item>

            {/* выбор категории расхода из доменного типа ExpenseCategory */}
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

            {/* необязательный комментарий с ограничением длины до 300 символов */}
            <Form.Item
              name="description"
              label="Назначение платежа / Комментарий"
              rules={[
                { max: 300, message: 'Комментарий не должен превышать 300 символов' },
              ]}
            >
              <Input.TextArea rows={3} />
            </Form.Item>

            {/* кнопка отправки формы для добавления позиции в авансовый отчёт */}
            <Button type="primary" htmlType="submit">
              Сохранить в отчет
            </Button>
          </Form>
        </Card>
      </Col>
    </Row>
  );
};