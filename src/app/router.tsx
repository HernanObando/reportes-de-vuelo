import { createBrowserRouter, Navigate } from 'react-router-dom'
import { Layout } from './Layout'
import { VueloPage } from '@/features/vuelos'
import { HorasPage } from '@/features/horas'
import { MantenimientoPage } from '@/features/mantenimiento'
import { HistorialPage } from '@/features/reportes'
import { DireccionPage } from '@/features/direccion'
import { ConfiguracionPage } from '@/features/configuracion'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <Navigate to="/vuelo" replace /> },
      { path: 'vuelo', element: <VueloPage /> },
      { path: 'horas', element: <HorasPage /> },
      { path: 'mantenimiento', element: <MantenimientoPage /> },
      { path: 'historial', element: <HistorialPage /> },
      { path: 'direccion', element: <DireccionPage /> },
      { path: 'configuracion', element: <ConfiguracionPage /> },
    ],
  },
])
