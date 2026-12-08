import {
  Award,
  DatabaseBackup,
  Eraser,
  Files,
  Fuel,
  LayoutDashboard,
  Landmark,
  MapPin,
  CalendarRange,
  Timer,
} from 'lucide-react'
import { Suspense } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { useSesion } from '@/features/sesion'
import { Cargando, EncabezadoPagina } from '@/shared/ui'
import estilos from './direccion.module.css'

const RUTA_TABLERO = '/direccion'
const RUTA_HORAS = '/direccion/horas'
const RUTA_PROGRAMACION = '/direccion/programacion'
const RUTA_COMBUSTIBLE = '/direccion/combustible'
const RUTA_AEROPUERTOS = '/direccion/aeropuertos'
const RUTA_AEROCIVIL = '/direccion/aerocivil'
const RUTA_CERTIFICACIONES = '/direccion/certificaciones'
const RUTA_DOCUMENTOS = '/direccion/documentos'
const RUTA_RESPALDOS = '/direccion/respaldos'
const RUTA_LIMPIEZA = '/direccion/limpieza'

const SECCIONES = [
  { ruta: RUTA_TABLERO, etiqueta: 'Tablero de operaciones', icono: LayoutDashboard },
  { ruta: RUTA_HORAS, etiqueta: 'Control de horas', icono: Timer },
  { ruta: RUTA_PROGRAMACION, etiqueta: 'Programación', icono: CalendarRange },
  { ruta: RUTA_COMBUSTIBLE, etiqueta: 'Combustible', icono: Fuel },
  { ruta: RUTA_AEROPUERTOS, etiqueta: 'Aeropuertos', icono: MapPin },
  { ruta: RUTA_AEROCIVIL, etiqueta: 'Aerocivil', icono: Landmark },
  { ruta: RUTA_CERTIFICACIONES, etiqueta: 'Certificaciones', icono: Award },
  { ruta: RUTA_DOCUMENTOS, etiqueta: 'Documentos', icono: Files },
] as const

/** Secciones solo del admin (Fase 8.1): el director no las ve ni las abre. */
const SECCIONES_DEL_ADMIN = [
  { ruta: RUTA_RESPALDOS, etiqueta: 'Respaldos', icono: DatabaseBackup },
  { ruta: RUTA_LIMPIEZA, etiqueta: 'Limpieza', icono: Eraser },
] as const

/**
 * Dirección (director y admin). Contenedor de sus secciones: tablero de operaciones de la
 * tripulación (Fase 3.1; incluye la ficha y el alta de tripulantes), aeropuertos (Fase 3.2),
 * control de horas (Fase 5.1, módulo horas), combustible del mes (Fase 5.2, módulo vuelos),
 * programación de tripulaciones (Fase 6, módulo programacion), reportes para la Aerocivil
 * (Fase 7.1, módulo aerocivil), certificaciones de horas (Fase 7.3, módulo aerocivil), estadísticas
 * y bases de datos de Aerocivil (Fase 8.1, módulo reportes) y, solo para el admin, respaldos y
 * limpieza de archivos (Fase 8.1, módulo reportes). Documentos subidos (Fase 9.2b, módulo reportes).
 */
export function DireccionPage() {
  const { pathname } = useLocation()
  const { perfil } = useSesion()
  const secciones = perfil?.rol === 'admin' ? [...SECCIONES, ...SECCIONES_DEL_ADMIN] : SECCIONES
  // El tablero es la sección por defecto: también cubre las fichas de tripulantes.
  const actual =
    secciones.find((s) => s.ruta !== RUTA_TABLERO && pathname.startsWith(s.ruta))?.ruta ??
    RUTA_TABLERO
  return (
    <section>
      <EncabezadoPagina
        titulo="Dirección"
        subtitulo="Tripulantes, certificados y vencimientos; control de horas; programación de tripulaciones; combustible del mes; lista de aeropuertos; reportes, estadísticas y bases de datos para la Aerocivil; certificaciones de horas; documentos subidos."
      />
      <nav aria-label="Secciones de Dirección" className={estilos.secciones}>
        {secciones.map((s) => (
          <Link
            key={s.ruta}
            to={s.ruta}
            className={estilos.seccion}
            aria-current={actual === s.ruta ? 'page' : undefined}
          >
            <s.icono className={estilos.icono} size={16} aria-hidden="true" />
            {s.etiqueta}
          </Link>
        ))}
      </nav>
      <Suspense fallback={<Cargando />}>
        <Outlet />
      </Suspense>
    </section>
  )
}
