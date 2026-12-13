// Импорт React и инструментов маршрутизации из React Router
import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
// Импорт провайдера темы и алгоритма тёмной темы Ant Design
import { ConfigProvider, theme } from 'antd';
// Импорт провайдера контекста авторизации приложения
import { AuthProvider } from '../shared/auth/AuthContext';
// Импорт общего макета страницы из слоя shared и четырёх страниц из слоя pages
import { AppLayout } from '../shared/ui/Layout';
import { DashboardPage } from '../pages/DashboardPage';
import { TripsPage } from '../pages/TripsPage';
import { ExpenseReportPage } from '../pages/ExpenseReportPage';
import { BudgetApprovalPage } from '../pages/BudgetApprovalPage';

// Главный компонент приложения
export const App: React.FC = () => {
  return (
    // Настройка единой тёмной темы и дизайн-токенов для всех компонентов Ant Design
    <ConfigProvider
      theme={{
        // Включает базовый тёмный алгоритм оформления Ant Design
        algorithm: theme.darkAlgorithm,
        token: {
          colorBgLayout: '#020c1c',     // Общий фон приложения
          colorBgContainer: '#0b192c',  // Фон карточек, таблиц и модалок
          colorTextBase: '#f1f5f9',     // Цвет текста
          colorPrimary: '#38bdf8',      // Акцентный цвет
        },
      }}
    >
      {/* Оборачиваем дерево приложения в AuthProvider, чтобы сессия и роль были доступны везде */}
      <AuthProvider>
        {/* Подключает маршрутизацию на базе HTML5 History API (чистые URL без #) */}
        <BrowserRouter>
          {/* Таблица маршрутов приложения */}
          <Routes>
            {/* Родительский маршрут задаёт общий Layout (сайдбар/шапку) для вложенных страниц */}
            <Route path="/" element={<AppLayout />}>
              {/* При заходе на "/" автоматически перенаправляет на "/dashboard" */}
              <Route index element={<Navigate to="/dashboard" replace />} />
              {/* Основные разделы приложения */}
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="trips" element={<TripsPage />} />
              <Route path="reports/new" element={<ExpenseReportPage />} />
              <Route path="approvals" element={<BudgetApprovalPage />} />
              {/* Fallback-маршрут: любые неизвестные пути ведут на "/dashboard" */}
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ConfigProvider>
  );
};

// Экспортируем App по умолчанию для совместимости с src/main.tsx
export default App;