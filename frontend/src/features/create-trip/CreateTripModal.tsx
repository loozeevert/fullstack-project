// модальное окно создания новой заявки на командировку с формой и валидацией полей
import React from 'react';
import { Modal, Form, Input, DatePicker, InputNumber } from 'antd';
import type { Dayjs } from 'dayjs';
import type { Trip } from '../../entities/trip/types';

// тип значений полей формы создания заявки (период хранится как кортеж из двух дат Dayjs)
export interface CreateTripFormValues {
  destination: string;
  title: string;
  dates: [Dayjs, Dayjs];
  advanceAmount: number;
  employeeName?: string;
}

// входные пропсы компонента CreateTripModal
interface CreateTripModalProps {
  // управляет видимостью модального окна
  open: boolean;
  // закрывает модальное окно и сбрасывает поля формы
  onCancel: () => void;
  // передаёт сформированную заявку Trip в родительский компонент
  onCreate: (newTrip: Trip) => void;
}

export const CreateTripModal: React.FC<CreateTripModalProps> = ({
  open,
  onCancel,
  onCreate,
}) => {
  // экземпляр формы ant design для программного сабмита из кнопки модального окна и сброса полей
  const [form] = Form.useForm<CreateTripFormValues>();

  // обработчик успешной валидации и отправки формы: собирает объект Trip и очищает форму
  const handleFinish = (values: CreateTripFormValues) => {
    // распаковываем дату начала и дату окончания командировки
    const [start, end] = values.dates;
    // генерируем случайный идентификатор поездки в формате SZN-<трёхзначное число>
    const generatedId = `SZN-${Math.floor(100 + Math.random() * 900)}`;

    // формируем доменную сущность поездки с начальным статусом PENDING
    const newTrip: Trip = {
      id: generatedId,
      title: values.title.trim(),
      destination: values.destination.trim(),
      startDate: start.format('YYYY-MM-DD'),
      endDate: end.format('YYYY-MM-DD'),
      advanceAmount: values.advanceAmount,
      status: 'PENDING',
      employeeName: values.employeeName?.trim() || 'Елисей Т. Б.',
    };

    // передаём новую заявку наверх и сбрасываем значения полей формы
    onCreate(newTrip);
    form.resetFields();
  };

  // отмена создания: сбрасывает несохранённый ввод и вызывает внешний обработчик закрытия
  const handleCancel = () => {
    form.resetFields();
    onCancel();
  };

  return (
    // модальное окно ant design; onOk запускает валидацию и отправку формы через form.submit()
    <Modal
      title="Новая заявка на командировку"
      open={open}
      onCancel={handleCancel}
      onOk={() => form.submit()}
      okText="Отправить на согласование"
      cancelText="Отмена"
      destroyOnClose
    >
      {/* форма со стартовым авансом 10000 руб. и вертикальным расположением подписей */}
      <Form<CreateTripFormValues>
        form={form}
        layout="vertical"
        onFinish={handleFinish}
        initialValues={{ advanceAmount: 10000 }}
      >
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
              min: 1,
              message: 'Сумма аванса должна быть больше 0 ₽',
            },
          ]}
        >
          <InputNumber style={{ width: '100%' }} min={0} step={1000} />
        </Form.Item>

        {/* необязательное поле сотрудника; при пустом значении подставится дефолтное имя */}
        <Form.Item name="employeeName" label="Сотрудник">
          <Input placeholder="Елисей Т. Б." />
        </Form.Item>
      </Form>
    </Modal>
  );
};