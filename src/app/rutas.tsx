import { Navigate, type RouteObject } from 'react-router-dom'
import { Layout } from './Layout'
import { RequiereAdmin, RequiereDirector, RequiereRol, RequiereSesion } from './RutasProtegidas'
import { ErrorDeRuta } from './ErroresDeApp'
import { LoginPage } from '@/features/sesion'
import {
  AerocivilLayout,
  AeropuertosPage,
  AlertasDeHoras,
  ResumenDelMes,
  BasesDeDatosPage,
  CertificacionesPage,
  DocumentosPage,
  DocumentosFirmadosPage,
  CombustiblePage,
  ConfiguracionPage,
  ControlHorasPage,
  DetalleVueloPage,
  DireccionPage,
  EditarVueloPage,
  EstadisticasPage,
  FichaTripulantePage,
  HistorialPage,
  HorasPage,
  ImportarExcelPage,
  LimpiezaPage,
  MantenimientoPage,
  MiFichaPage,
  MiProgramacionPage,
  MisVuelosPage,
  NuevoTripulantePage,
  ProgramacionPage,
  ReportesAerocivilPage,
  RespaldosPage,
  ServiciosAeronavePage,
  SolicitudesCertificadoPage,
  TableroOperacionesPage,
  VueloPage,
} from './paginas'

export const rutas: RouteObject[] = [
  { path: '/login', element: <LoginPage />, errorElement: <ErrorDeRuta /> },
  {
    element: <RequiereSesion />,
    errorElement: <ErrorDeRuta />,
    children: [
      {
        path: '/',
        element: <Layout />,
        children: [
          {
            // Sin ruta propia: un error en una página se muestra sin quitar el menú.
            errorElement: <ErrorDeRuta />,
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
                  {
                    index: true,
                    element: (
                      <>
                        <ResumenDelMes />
                        <AlertasDeHoras />
                        <TableroOperacionesPage />
                      </>
                    ),
                  },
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
                    path: 'solicitudes',
                    element: (
                      <RequiereDirector>
                        <SolicitudesCertificadoPage />
                      </RequiereDirector>
                    ),
                  },
                  {
                    path: 'firmados',
                    element: (
                      <RequiereDirector>
                        <DocumentosFirmadosPage />
                      </RequiereDirector>
                    ),
                  },
                  { path: 'documentos', element: <DocumentosPage /> },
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
    ],
  },
]
