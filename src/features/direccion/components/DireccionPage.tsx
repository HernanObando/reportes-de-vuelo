import { Link, Outlet, useLocation } from 'react-router-dom'
import { EncabezadoPagina } from '@/shared/ui'
import estilos from './direccion.module.css'

const RUTA_TABLERO = '/direccion'
const RUTA_HORAS = '/direccion/horas'
const RUTA_PROGRAMACION = '/direccion/programacion'
const RUTA_COMBUSTIBLE = '/direccion/combustible'
const RUTA_AEROPUERTOS = '/direccion/aeropuertos'
const RUTA_AEROCIVIL = '/direccion/aerocivil'
const RUTA_CERTIFICACIONES = '/direccion/certificaciones'

const SECCIONES = [
  { ruta: RUTA_TABLERO, etiqueta: 'Tablero de operaciones' },
  { ruta: RUTA_HORAS, etiqueta: 'Control de horas' },
  { ruta: RUTA_PROGRAMACION, etiqueta: 'Programación' },
  { ruta: RUTA_COMBUSTIBLE, etiqueta: 'Combustible' },
  { ruta: RUTA_AEROPUERTOS, etiqueta: 'Aeropuertos' },
  { ruta: RUTA_AEROCIVIL, etiqueta: 'Aerocivil' },
  { ruta: RUTA_CERTIFICACIONES, etiqueta: 'Certificaciones' },
] as const

/**
 * Dirección (director y admin). Contenedor de sus secciones: tablero de operaciones de la
 * tripulación (Fase 3.1; incluye la ficha y el alta de tripulantes), aeropuertos (Fase 3.2),
 * control de horas (Fase 5.1, módulo horas), combustible del mes (Fase 5.2, módulo vuelos),
 * programación de tripulaciones (Fase 6, módulo programacion), reportes para la Aerocivil
 * (Fase 7.1, módulo aerocivil) y certificaciones de horas (Fase 7.3, módulo aerocivil).
 */
export function DireccionPage() {
  const { pathname } = useLocation()
  // El tablero es la sección por defecto: también cubre las fichas de tripulantes.
  const actual =
    SECCIONES.find((s) => s.ruta !== RUTA_TABLERO && pathname.startsWith(s.ruta))?.ruta ??
    RUTA_TABLERO
  return (
    <section>
      <EncabezadoPagina
        titulo="Dirección"
        subtitulo="Tripulantes, certificados y vencimientos; control de horas; programación de tripulaciones; combustible del mes; lista de aeropuertos; reportes para la Aerocivil; certificaciones de horas."
      />
      <nav aria-label="Secciones de Dirección" className={estilos.secciones}>
        {SECCIONES.map((s) => (
          <Link
            key={s.ruta}
            to={s.ruta}
            className={estilos.seccion}
            aria-current={actual === s.ruta ? 'page' : undefined}
          >
            {s.etiqueta}
          </Link>
        ))}
      </nav>
      <Outlet />
    </section>
  )
}
