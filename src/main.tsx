import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Tipografía Inter servida desde el propio sitio, sin Google Fonts (decisión de Darío,
// ajustes de la Fase 3.1). Fuente variable: un archivo por alfabeto cubre los pesos 100–900.
import '@fontsource-variable/inter'
import './index.css'
import { App } from '@/app/App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
