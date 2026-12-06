/**
 * Exportación de las bases de datos a Excel (Fase 8.1, ADR-0013): qué tablas se muestran y
 * cómo se llama cada hoja. Prototipo: `xv.db` (Bases de datos). Reglas puras.
 */

export type TablaExportable =
  'vuelos' | 'tripulantes' | 'aeronaves' | 'programacion' | 'horas_importadas' | 'aeropuertos'

/** Tablas de «Bases de datos», en el orden de las pestañas. */
export const TABLAS_EXPORTABLES: readonly { tabla: TablaExportable; etiqueta: string }[] = [
  { tabla: 'vuelos', etiqueta: 'Vuelos' },
  { tabla: 'tripulantes', etiqueta: 'Tripulantes' },
  { tabla: 'aeronaves', etiqueta: 'Aeronaves' },
  { tabla: 'programacion', etiqueta: 'Programación' },
  { tabla: 'horas_importadas', etiqueta: 'Horas importadas' },
  { tabla: 'aeropuertos', etiqueta: 'Aeropuertos' },
]

export type ValorDeCelda = string | number | boolean | null

/** Una tabla lista para mostrar o exportar. */
export interface TablaDeDatos {
  nombre: string
  columnas: readonly string[]
  filas: readonly (readonly ValorDeCelda[])[]
}

/** Excel no admite en el nombre de una hoja \ / ? * [ ] : ni más de 31 caracteres. */
const CARACTERES_PROHIBIDOS = /[\\/?*[\]:]/g

export function nombreDeHojaExcel(nombre: string): string {
  const limpio = nombre.replace(CARACTERES_PROHIBIDOS, ' ').trim().slice(0, 31)
  return limpio === '' ? 'Hoja' : limpio
}

/** Nombre de descarga del libro: "bases-de-datos-AAAA-MM-DD.xlsx". */
export const nombreDeArchivoDeBases = (fecha: string): string => `bases-de-datos-${fecha}.xlsx`

/** Texto de una celda para la pantalla ("" si está vacía, Sí/No para los booleanos). */
export function textoDeCelda(valor: ValorDeCelda): string {
  if (valor === null) return ''
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No'
  return String(valor)
}
