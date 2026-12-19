/**
 * Páginas con carga diferida (Fase 9.2): cada módulo se descarga la primera vez que se abre una de
 * sus páginas. Se importan por el `index.ts` del módulo. La sesión no está aquí porque la usa el
 * arranque de la app. Mientras llega una página se muestra el <Suspense> más cercano.
 */
import { lazy, type ComponentType } from 'react'

/** `lazy` para un componente con nombre (sin export por defecto). */
function diferida<M, P>(cargar: () => Promise<M>, elegir: (modulo: M) => ComponentType<P>) {
  return lazy(async () => ({ default: elegir(await cargar()) }))
}

const vuelos = () => import('@/features/vuelos')
export const VueloPage = diferida(vuelos, (m) => m.VueloPage)
export const HistorialPage = diferida(vuelos, (m) => m.HistorialPage)
export const MisVuelosPage = diferida(vuelos, (m) => m.MisVuelosPage)
export const DetalleVueloPage = diferida(vuelos, (m) => m.DetalleVueloPage)
export const EditarVueloPage = diferida(vuelos, (m) => m.EditarVueloPage)
export const CombustiblePage = diferida(vuelos, (m) => m.CombustiblePage)

const horas = () => import('@/features/horas')
export const HorasPage = diferida(horas, (m) => m.HorasPage)
export const ControlHorasPage = diferida(horas, (m) => m.ControlHorasPage)
export const AlertasDeHoras = diferida(horas, (m) => m.AlertasDeHoras)
export const ResumenDelMes = diferida(horas, (m) => m.ResumenDelMes)

const programacion = () => import('@/features/programacion')
export const ProgramacionPage = diferida(programacion, (m) => m.ProgramacionPage)
export const MiProgramacionPage = diferida(programacion, (m) => m.MiProgramacionPage)

const mantenimiento = () => import('@/features/mantenimiento')
export const MantenimientoPage = diferida(mantenimiento, (m) => m.MantenimientoPage)
export const ServiciosAeronavePage = diferida(mantenimiento, (m) => m.ServiciosAeronavePage)

const direccion = () => import('@/features/direccion')
export const DireccionPage = diferida(direccion, (m) => m.DireccionPage)
export const AeropuertosPage = diferida(direccion, (m) => m.AeropuertosPage)

const aerocivil = () => import('@/features/aerocivil')
export const ReportesAerocivilPage = diferida(aerocivil, (m) => m.ReportesAerocivilPage)
export const CertificacionesPage = diferida(aerocivil, (m) => m.CertificacionesPage)
export const SolicitudesCertificadoPage = diferida(aerocivil, (m) => m.SolicitudesCertificadoPage)
export const DocumentosFirmadosPage = diferida(aerocivil, (m) => m.DocumentosFirmadosPage)

const configuracion = () => import('@/features/configuracion')
export const ConfiguracionPage = diferida(configuracion, (m) => m.ConfiguracionPage)

const reportes = () => import('@/features/reportes')
export const AerocivilLayout = diferida(reportes, (m) => m.AerocivilLayout)
export const BasesDeDatosPage = diferida(reportes, (m) => m.BasesDeDatosPage)
export const DocumentosPage = diferida(reportes, (m) => m.DocumentosPage)
export const EstadisticasPage = diferida(reportes, (m) => m.EstadisticasPage)
export const ImportarExcelPage = diferida(reportes, (m) => m.ImportarExcelPage)
export const LimpiezaPage = diferida(reportes, (m) => m.LimpiezaPage)
export const RespaldosPage = diferida(reportes, (m) => m.RespaldosPage)

const tripulacion = () => import('@/features/tripulacion')
export const TableroOperacionesPage = diferida(tripulacion, (m) => m.TableroOperacionesPage)
export const NuevoTripulantePage = diferida(tripulacion, (m) => m.NuevoTripulantePage)
export const FichaTripulantePage = diferida(tripulacion, (m) => m.FichaTripulantePage)
export const MiFichaPage = diferida(tripulacion, (m) => m.MiFichaPage)
