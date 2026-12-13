// точка входа приложения
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// подключаем глобальные стили приложения из слоя app
import './app/styles/index.css'
// импортируем корневой компонент приложения из слоя app
import App from './app/App.tsx'

// находим корневой dom-элемент #root в index.html и монтируем в него react-дерево
createRoot(document.getElementById('root')!).render(
  // StrictMode включает дополнительные проверки react в режиме разработки (не влияет на продакшен-сборку)
  <StrictMode>
    <App />
  </StrictMode>,
)