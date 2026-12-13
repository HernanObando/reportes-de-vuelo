/**
 * Datos de Aerocivil → Bases de datos (Fase 8.1, ADR-0013): lectura de las seis tablas para
 * verlas y exportarlas a Excel (un libro, una hoja por tabla). Solo lectura. La seguridad la
 * pone la base (RLS): el director y el admin leen todo. Lanza ErrorDeDatos en español.
 */
import {
  duracion,
  nombreDeArchivoDeBases,
  type TablaDeDatos,
  type ValorDeCelda,
} from '@/domain/exportacion'
import { referenciaDe } from '@/domain/referenciaHoraria'
import { fechaEnBogota } from '@/domain/tiempos'
import { supabase } from '@/lib/supabase'
import { leerTodas } from './lecturas'

type Fila = Record<string, unknown>

/** Lee una tabla completa, ordenada por las columnas dadas (la última desempata). */
function leerTabla(tabla: string, columnas: string, orden: readonly string[]): Promise<Fila[]> {
  return leerTodas<Fila>((primera, ultima) => {
    let consulta = supabase.from(tabla as 'vuelos').select(columnas)
    for (const columna of orden) consulta = consulta.order(columna)
    return consulta.range(primera, ultima) as unknown as PromiseLike<{
      data: Fila[] | null
      error: unknown
    }>
  })
}

/** "HH:MM:SS" de la base → "HH:MM" (formato de 24 h de la app). */
const hora = (v: unknown): ValorDeCelda => (typeof v === 'string' ? v.slice(0, 5) : celda(v))

const celda = (v: unknown): ValorDeCelda =>
  v === undefined || v === null ? null : (v as ValorDeCelda)

const COLUMNAS_VUELOS =
  'fecha, numero_hoja, aeronave_id, piloto_id, copiloto_id, origen, destino, hora_encendido, hora_apagado, hora_despegue, hora_aterrizaje, referencia_horaria, tiempo_total_min, tiempo_vuelo_min, tiempo_visual_min, tiempo_instrumentos_min, tipo_vuelo, tipo_vuelo_otro, operador, combustible_tipo, combustible_tanqueado, combustible_tanqueado_unidad, combustible_total, combustible_total_unidad, combustible_remanente, combustible_remanente_unidad, observaciones, fuente_importacion'

/** Las seis tablas de «Bases de datos», con nombres legibles en lugar de ids. */
export async function consultarBases(): Promise<TablaDeDatos[]> {
  const [vuelos, tripulantes, aeronaves, programacion, importadas, aeropuertos] = await Promise.all(
    [
      leerTabla('vuelos', COLUMNAS_VUELOS, ['fecha', 'id']),
      leerTabla(
        'tripulantes',
        'id, nombre, cargo, documento_identidad, fecha_vinculacion, activo',
        ['nombre', 'id'],
      ),
      leerTabla(
        'aeronaves',
        'id, matricula, modelo, intervalo_servicio_min, horas_iniciales_min, servicio_base_min, activa',
        ['matricula'],
      ),
      leerTabla('programacion_dias', 'tripulante_id, fecha, estado_programado, estado_cumplido', [
        'fecha',
        'id',
      ]),
      leerTabla('horas_importadas', 'tripulante_id, fecha, minutos, fuente', ['fecha', 'id']),
      leerTabla('aeropuertos', 'codigo_oaci, descripcion, activo', ['codigo_oaci']),
    ],
  )
  const nombres = new Map(tripulantes.map((t) => [String(t.id), String(t.nombre)]))
  const matriculas = new Map(aeronaves.map((a) => [String(a.id), String(a.matricula)]))
  const nombreDe = (id: unknown) =>
    id === null || id === undefined ? null : (nombres.get(String(id)) ?? String(id))
  const matriculaDe = (id: unknown) => matriculas.get(String(id)) ?? String(id)

  return [
    {
      nombre: 'Vuelos',
      columnas: [
        'Fecha',
        'Hoja N°',
        'Matrícula',
        'Piloto',
        'Copiloto',
        'Origen',
        'Destino',
        'Encendido',
        'Apagado',
        'Despegue',
        'Aterrizaje',
        // Referencia horaria de las cuatro horas (COL o UTC, ADR-0020).
        'Referencia',
        'Tiempo total',
        'Tiempo de vuelo',
        'Visual',
        'Instrumentos',
        'Tipo de vuelo',
        'Otro tipo',
        'Operador',
        'Combustible',
        'Tanqueado',
        'Unidad tanqueado',
        'Total en aeronave',
        'Unidad total',
        'Remanente',
        'Unidad remanente',
        'Observaciones',
        'Fuente de importación',
      ],
      filas: vuelos.map((v) => [
        celda(v.fecha),
        celda(v.numero_hoja),
        matriculaDe(v.aeronave_id),
        nombreDe(v.piloto_id),
        nombreDe(v.copiloto_id),
        celda(v.origen),
        celda(v.destino),
        hora(v.hora_encendido),
        hora(v.hora_apagado),
        hora(v.hora_despegue),
        hora(v.hora_aterrizaje),
        referenciaDe(v.referencia_horaria as string | null),
        duracion(v.tiempo_total_min as number),
        duracion(v.tiempo_vuelo_min as number),
        duracion(v.tiempo_visual_min as number | null),
        duracion(v.tiempo_instrumentos_min as number | null),
        celda(v.tipo_vuelo),
        celda(v.tipo_vuelo_otro),
        celda(v.operador),
        celda(v.combustible_tipo),
        celda(v.combustible_tanqueado),
        celda(v.combustible_tanqueado_unidad),
        celda(v.combustible_total),
        celda(v.combustible_total_unidad),
        celda(v.combustible_remanente),
        celda(v.combustible_remanente_unidad),
        celda(v.observaciones),
        celda(v.fuente_importacion),
      ]),
    },
    {
      nombre: 'Tripulantes',
      columnas: ['Nombre', 'Cargo', 'Documento de identidad', 'Fecha de vinculación', 'Activo'],
      filas: tripulantes.map((t) => [
        celda(t.nombre),
        celda(t.cargo),
        celda(t.documento_identidad),
        celda(t.fecha_vinculacion),
        celda(t.activo),
      ]),
    },
    {
      nombre: 'Aeronaves',
      columnas: [
        'Matrícula',
        'Modelo',
        'Intervalo de servicio',
        'Horas iniciales',
        'Servicio base',
        'Activa',
      ],
      filas: aeronaves.map((a) => [
        celda(a.matricula),
        celda(a.modelo),
        duracion(a.intervalo_servicio_min as number),
        duracion(a.horas_iniciales_min as number),
        duracion(a.servicio_base_min as number),
        celda(a.activa),
      ]),
    },
    {
      nombre: 'Programación',
      columnas: ['Fecha', 'Tripulante', 'Estado programado', 'Estado cumplido'],
      filas: programacion.map((p) => [
        celda(p.fecha),
        nombreDe(p.tripulante_id),
        celda(p.estado_programado),
        celda(p.estado_cumplido),
      ]),
    },
    {
      nombre: 'Horas importadas',
      columnas: ['Fecha', 'Tripulante', 'Tiempo', 'Fuente'],
      filas: importadas.map((h) => [
        celda(h.fecha),
        nombreDe(h.tripulante_id),
        duracion(h.minutos as number),
        celda(h.fuente),
      ]),
    },
    {
      nombre: 'Aeropuertos',
      columnas: ['Código OACI', 'Descripción', 'Activo'],
      filas: aeropuertos.map((a) => [celda(a.codigo_oaci), celda(a.descripcion), celda(a.activo)]),
    },
  ]
}

/** Libro de Excel con una hoja por tabla. Carga src/lib/excel bajo demanda. */
export async function generarLibroDeBases(
  tablas: readonly TablaDeDatos[],
  ahora: Date,
): Promise<{ nombre: string; datos: Uint8Array }> {
  const { generarLibroDeTablas } = await import('@/lib/excel')
  return {
    nombre: nombreDeArchivoDeBases(fechaEnBogota(ahora)),
    datos: await generarLibroDeTablas(tablas),
  }
}
