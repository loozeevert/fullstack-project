// общий каркас интерфейса приложения с боковым меню, шапкой и областью рендера страниц
import React, { useState } from 'react';
import { Layout, Menu, Button, Space, Tag, Spin, message } from 'antd';
import {
  DashboardOutlined,
  SendOutlined,
  FileTextOutlined,
  AccountBookOutlined,
  LoginOutlined,
  LogoutOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useNavigate, useLocation, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { AuthModal } from '../../features/auth/AuthModal';

// извлекаем вложенные компоненты макета из ant design Layout
const { Header, Content, Sider } = Layout;

export const AppLayout: React.FC = () => {
  // хук для программного перехода между маршрутами при клике по пункту меню
  const navigate = useNavigate();
  // хук для получения текущего url-пути (чтобы подсвечивать активный пункт меню)
  const location = useLocation();
  // получаем состояние текущего пользователя и методы управления сессией из контекста авторизации
  const { user, isLoading, isAuthenticated, isManager, logout } = useAuth();

  // состояние видимости модального окна входа/регистрации
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  // флаг выполнения запроса выхода из системы для блокировки кнопки
  const [loggingOut, setLoggingOut] = useState<boolean>(false);

  // список разделов навигации; ключ каждого пункта совпадает с маршрутом в react router
  const menuItems = [
    { key: '/dashboard', icon: <DashboardOutlined />, label: 'Дашборд' },
    { key: '/trips', icon: <SendOutlined />, label: 'Заявки на поездки' },
    { key: '/reports/new', icon: <FileTextOutlined />, label: 'Авансовый отчет и чеки' },
    { key: '/approvals', icon: <AccountBookOutlined />, label: 'Контроль бюджетов' },
  ];

  // обработчик выхода из аккаунта: отзывает refresh-токен на сервере и сбрасывает сессию
  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      message.success('Вы вышли из системы');
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    // внешний контейнер на всю высоту экрана (100vh)
    <Layout style={{ minHeight: '100vh' }}>
      {/* боковая панель навигации; на узких экранах (ниже lg) сворачивается в 0px */}
      <Sider breakpoint="lg" collapsedWidth="0">
        {/* логотип / название приложения вверху сайдбара */}
        <div
          style={{
            height: 32,
            margin: 16,
            color: '#fff',
            fontWeight: 'bold',
            fontSize: 16,
            textAlign: 'center',
          }}
        >
          TravelBroke
        </div>
        {/* вертикальное меню навигации с подсветкой текущего пути и переходом по клику */}
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[location.pathname]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      {/* правая колонка с шапкой и основной рабочей областью */}
      <Layout>
        {/* верхняя шапка портала с названием раздела слева и блоком авторизации справа */}
        <Header
          style={{
            padding: '0 24px',
            fontSize: 18,
            fontWeight: 500,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <span>Портал командировок и расходов</span>

          {/* блок статуса пользователя и кнопок входа/выхода */}
          <Space size="middle">
            {isLoading ? (
              <Spin size="small" />
            ) : isAuthenticated && user ? (
              <>
                <Tag color={isManager ? 'gold' : 'cyan'}>
                  {isManager ? 'Менеджер (manager)' : 'Сотрудник (employee)'}
                </Tag>
                <span style={{ fontSize: 14, fontWeight: 400 }}>
                  <UserOutlined style={{ marginRight: 6 }} />
                  {user.full_name}
                </span>
                <Button
                  size="small"
                  icon={<LogoutOutlined />}
                  loading={loggingOut}
                  onClick={handleLogout}
                >
                  Выйти
                </Button>
              </>
            ) : (
              <>
                <Tag color="default">Гость</Tag>
                <Button
                  type="primary"
                  size="small"
                  icon={<LoginOutlined />}
                  onClick={() => setAuthModalOpen(true)}
                >
                  Войти
                </Button>
              </>
            )}
          </Space>
        </Header>

        {/* основная область контента; <Outlet /> подставляет активную дочернюю страницу из App.tsx */}
        <Content style={{ margin: '24px 16px 0', padding: 24, minHeight: 280 }}>
          <Outlet />
        </Content>
      </Layout>

      {/* модальное окно входа и регистрации пользователя */}
      <AuthModal
        open={authModalOpen}
        onCancel={() => setAuthModalOpen(false)}
      />
    </Layout>
  );
};

export default AppLayout;