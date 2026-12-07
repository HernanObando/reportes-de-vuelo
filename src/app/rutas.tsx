import { Navigate, type RouteObject } from 'react-router-dom'
import { Layout } from './Layout'
import { RequiereAdmin, RequiereRol, RequiereSesion } from './RutasProtegidas'
import { LoginPage } from '@/features/sesion'
import {
  CombustiblePage,
  DetalleVueloPage,
  EditarVueloPage,
  HistorialPage,
  MisVuelosPage,
  VueloPage,
} from '@/features/vuelos'
import { ControlHorasPage, HorasPage } from '@/features/horas'
import { MiProgramacionPage, ProgramacionPage } from '@/features/programacion'
import { MantenimientoPage, ServiciosAeronavePage } from '@/features/mantenimiento'
import { AeropuertosPage, DireccionPage } from '@/features/direccion'
import { CertificacionesPage, ReportesAerocivilPage } from '@/features/aerocivil'
import { ConfiguracionPage } from '@/features/configuracion'
import {
  AerocivilLayout,
  BasesDeDatosPage,
  EstadisticasPage,
  ImportarExcelPage,
  LimpiezaPage,
  RespaldosPage,
} from '@/features/reportes'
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
            path: 'mantenimiento/:aeronaveId',
            element: (
              <RequiereRol ruta="/mantenimiento">
                <ServiciosAeronavePage />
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
            path: 'mi-programacion',
            element: (
              <RequiereRol ruta="/mi-programacion">
                <MiProgramacionPage />
              </RequiereRol>
            ),
          },
          {
            path: 'mis-datos',
            element: (
              <RequiereRol ruta="/mis-datos">
                <MiFichaPage />
              </RequiereRol>
            ),
          },
          // Nombre anterior de «Mis Datos»: quien lo tenga guardado llega a la pantalla nueva.
          { path: 'mi-ficha', element: <Navigate to="/mis-datos" replace /> },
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
              { path: 'programacion', element: <ProgramacionPage /> },
              { path: 'combustible', element: <CombustiblePage /> },
              { path: 'aeropuertos', element: <AeropuertosPage /> },
              {
                path: 'aerocivil',
                element: <AerocivilLayout />,
                children: [
                  { index: true, element: <Navigate to="reportes" replace /> },
                  { path: 'reportes', element: <ReportesAerocivilPage /> },
                  { path: 'estadisticas', element: <EstadisticasPage /> },
                  { path: 'bases-de-datos', element: <BasesDeDatosPage /> },
                  {
                    path: 'importar',
                    element: (
                      <RequiereAdmin>
                        <ImportarExcelPage />
                      </RequiereAdmin>
                    ),
                  },
                ],
              },
              { path: 'certificaciones', element: <CertificacionesPage /> },
              {
                path: 'respaldos',
                element: (
                  <RequiereAdmin>
                    <RespaldosPage />
                  </RequiereAdmin>
                ),
              },
              {
                path: 'limpieza',
                element: (
                  <RequiereAdmin>
                    <LimpiezaPage />
                  </RequiereAdmin>
                ),
              },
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
