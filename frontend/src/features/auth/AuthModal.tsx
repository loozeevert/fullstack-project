// модальное окно входа в систему и регистрации нового пользователя с отображением ошибок api
import React, { useState } from 'react';
import { Modal, Tabs, Form, Input, Select, Alert, message } from 'antd';
import { LockOutlined, MailOutlined, UserOutlined } from '@ant-design/icons';
import { useAuth } from '../../shared/auth/AuthContext';
import type { UserRole } from '../../shared/api/auth';
import { ApiError } from '../../shared/api/client';

interface AuthModalProps {
  // управляет видимостью модального окна
  open: boolean;
  // колбэк закрытия окна
  onCancel: () => void;
  // вызывается после успешного входа или регистрации
  onSuccess?: () => void;
}

interface LoginFormValues {
  email: string;
  password: string;
}

interface RegisterFormValues {
  full_name: string;
  email: string;
  password: string;
  role: UserRole;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onCancel, onSuccess }) => {
  const { login, register } = useAuth();

  // активная вкладка модального окна: 'login' (вход) или 'register' (регистрация)
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
  // состояние отправки формы для блокировки кнопок и показа индикатора загрузки
  const [submitting, setSubmitting] = useState<boolean>(false);
  // текст ошибки от бэкенда или валидации для наглядного вывода в Alert
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [loginForm] = Form.useForm<LoginFormValues>();
  const [registerForm] = Form.useForm<RegisterFormValues>();

  // очищает текст ошибки и закрывает окно
  const handleClose = () => {
    setErrorMessage(null);
    loginForm.resetFields();
    registerForm.resetFields();
    onCancel();
  };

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

  // отправка формы входа
  const handleLoginFinish = async (values: LoginFormValues) => {
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const loggedUser = await login(values);
      message.success(`Добро пожаловать, ${loggedUser.full_name}!`);
      loginForm.resetFields();
      onSuccess?.();
      onCancel();
    } catch (err) {
      setErrorMessage(extractErrorText(err, 'Не удалось выполнить вход'));
    } finally {
      setSubmitting(false);
    }
  };

  // отправка формы регистрации
  const handleRegisterFinish = async (values: RegisterFormValues) => {
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const createdUser = await register(values);
      message.success(`Аккаунт создан. Вы вошли как ${createdUser.full_name}`);
      registerForm.resetFields();
      onSuccess?.();
      onCancel();
    } catch (err) {
      setErrorMessage(extractErrorText(err, 'Не удалось зарегистрировать пользователя'));
    } finally {
      setSubmitting(false);
    }
  };

  // запускает сабмит активной вкладки при нажатии на кнопку ОК в модальном окне
  const handleModalOk = () => {
    setErrorMessage(null);
    if (activeTab === 'login') {
      loginForm.submit();
    } else {
      registerForm.submit();
    }
  };

  return (
    <Modal
      title="Авторизация в системе"
      open={open}
      onCancel={handleClose}
      onOk={handleModalOk}
      okText={activeTab === 'login' ? 'Войти' : 'Зарегистрироваться'}
      cancelText="Отмена"
      confirmLoading={submitting}
      destroyOnClose
    >
      {/* выводим ошибку от сервера (например, неверный пароль 401 или дубликат email 400) */}
      {errorMessage && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          message={errorMessage}
        />
      )}

      <Tabs
        activeKey={activeTab}
        onChange={(key) => {
          setErrorMessage(null);
          setActiveTab(key as 'login' | 'register');
        }}
        items={[
          {
            key: 'login',
            label: 'Вход',
            children: (
              <Form<LoginFormValues>
                form={loginForm}
                layout="vertical"
                onFinish={handleLoginFinish}
                disabled={submitting}
              >
                <Form.Item
                  name="email"
                  label="Email"
                  rules={[
                    { required: true, message: 'Введите email' },
                    { type: 'email', message: 'Введите корректный email' },
                  ]}
                >
                  <Input prefix={<MailOutlined />} placeholder="employee@example.com" />
                </Form.Item>

                <Form.Item
                  name="password"
                  label="Пароль"
                  rules={[{ required: true, message: 'Введите пароль' }]}
                >
                  <Input.Password prefix={<LockOutlined />} placeholder="Введите пароль" />
                </Form.Item>
              </Form>
            ),
          },
          {
            key: 'register',
            label: 'Регистрация',
            children: (
              <Form<RegisterFormValues>
                form={registerForm}
                layout="vertical"
                onFinish={handleRegisterFinish}
                initialValues={{ role: 'employee' }}
                disabled={submitting}
              >
                <Form.Item
                  name="full_name"
                  label="ФИО"
                  rules={[
                    { required: true, message: 'Укажите ФИО' },
                    { min: 2, message: 'ФИО должно содержать минимум 2 символа' },
                  ]}
                >
                  <Input prefix={<UserOutlined />} placeholder="Иванов Иван Иванович" />
                </Form.Item>

                <Form.Item
                  name="email"
                  label="Email"
                  rules={[
                    { required: true, message: 'Введите email' },
                    { type: 'email', message: 'Введите корректный email' },
                  ]}
                >
                  <Input prefix={<MailOutlined />} placeholder="user@example.com" />
                </Form.Item>

                <Form.Item
                  name="password"
                  label="Пароль"
                  rules={[
                    { required: true, message: 'Придумайте пароль' },
                    { min: 4, message: 'Пароль должен быть не короче 4 символов' },
                  ]}
                >
                  <Input.Password prefix={<LockOutlined />} placeholder="Минимум 4 символа" />
                </Form.Item>

                <Form.Item name="role" label="Роль в системе" rules={[{ required: true }]}>
                  <Select
                    options={[
                      { value: 'employee', label: 'Сотрудник (employee)' },
                      { value: 'manager', label: 'Руководитель / Менеджер (manager)' },
                    ]}
                  />
                </Form.Item>
              </Form>
            ),
          },
        ]}
      />
    </Modal>
  );
};