import { Navigate, type RouteObject } from 'react-router-dom'
import { Layout } from './Layout'
import { RequiereRol, RequiereSesion } from './RutasProtegidas'
import { LoginPage } from '@/features/sesion'
import {
  DetalleVueloPage,
  EditarVueloPage,
  HistorialPage,
  MisVuelosPage,
  VueloPage,
} from '@/features/vuelos'
import { ControlHorasPage, HorasPage } from '@/features/horas'
import { MantenimientoPage } from '@/features/mantenimiento'
import { AeropuertosPage, DireccionPage } from '@/features/direccion'
import { ConfiguracionPage } from '@/features/configuracion'
import {
  FichaTripulantePage,
  MiFichaPage,
  NuevoTripulantePage,
  TableroOperacionesPage,
} from '@/features/tripulacion'

export const rutas: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequiereSesion />,
    children: [
      {
        path: '/',
        element: <Layout />,
        children: [
          { index: true, element: <Navigate to="/vuelo" replace /> },
          {
            path: 'vuelo',
            element: (
              <RequiereRol ruta="/vuelo">
                <VueloPage />
              </RequiereRol>
            ),
          },
          {
            path: 'horas',
            element: (
              <RequiereRol ruta="/horas">
                <HorasPage />
              </RequiereRol>
            ),
          },
          {
            path: 'mantenimiento',
            element: (
              <RequiereRol ruta="/mantenimiento">
                <MantenimientoPage />
              </RequiereRol>
            ),
          },
          {
            path: 'historial',
            element: (
              <RequiereRol ruta="/historial">
                <HistorialPage />
              </RequiereRol>
            ),
          },
          {
            path: 'historial/:id',
            element: (
              <RequiereRol ruta="/historial">
                <DetalleVueloPage rutaLista="/historial" puedeGestionar />
              </RequiereRol>
            ),
          },
          {
            path: 'historial/:id/editar',
            element: (
              <RequiereRol ruta="/historial">
                <EditarVueloPage />
              </RequiereRol>
            ),
          },
          {
            path: 'mis-vuelos',
            element: (
              <RequiereRol ruta="/mis-vuelos">
                <MisVuelosPage />
              </RequiereRol>
            ),
          },
          {
            path: 'mis-vuelos/:id',
            element: (
              <RequiereRol ruta="/mis-vuelos">
                <DetalleVueloPage rutaLista="/mis-vuelos" puedeGestionar={false} />
              </RequiereRol>
            ),
          },
          {
            path: 'mi-ficha',
            element: (
              <RequiereRol ruta="/mi-ficha">
                <MiFichaPage />
              </RequiereRol>
            ),
          },
          {
            path: 'direccion',
            element: (
              <RequiereRol ruta="/direccion">
                <DireccionPage />
              </RequiereRol>
            ),
            children: [
              { index: true, element: <TableroOperacionesPage /> },
              { path: 'tripulantes/nuevo', element: <NuevoTripulantePage /> },
              { path: 'tripulantes/:id', element: <FichaTripulantePage /> },
              { path: 'horas', element: <ControlHorasPage /> },
              { path: 'aeropuertos', element: <AeropuertosPage /> },
            ],
          },
          {
            path: 'configuracion',
            element: (
              <RequiereRol ruta="/configuracion">
                <ConfiguracionPage />
              </RequiereRol>
            ),
          },
        ],
      },
    ],
  },
]
