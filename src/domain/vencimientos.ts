/**
 * Vencimientos de certificados y cursos de la tripulación: suma de meses, fecha de
 * vencimiento por tipo, estado de alerta y listas de alertas. Reglas del prototipo (addM,
 * RV, medVenc, cwSt, cwItems y el tablero de operaciones de docs/legacy/reportes_vuelo.html)
 * y ADR-0004. La fecha de "hoy" siempre entra como parámetro ("YYYY-MM-DD", hora de Colombia).
 */

const PATRON_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/

/**
 * Suma meses a una fecha "YYYY-MM-DD" ajustando al último día del mes si hace falta
 * (31 de enero + 1 mes = 28 o 29 de febrero). Prototipo `addM` (l. 157).
 */
export function sumarMeses(fecha: string, meses: number): string {
  const p = PATRON_FECHA.exec(fecha)
  if (!p) throw new RangeError(`Fecha inválida: "${fecha}" (se espera "YYYY-MM-DD").`)
  if (!Number.isInteger(meses)) throw new RangeError('Los meses deben ser un número entero.')
  const [anio, mes, dia] = [Number(p[1]), Number(p[2]), Number(p[3])]
  const primero = new Date(Date.UTC(anio, mes - 1 + meses, 1))
  const ultimoDia = new Date(
    Date.UTC(primero.getUTCFullYear(), primero.getUTCMonth() + 1, 0),
  ).getUTCDate()
  primero.setUTCDate(Math.min(dia, ultimoDia))
  return primero.toISOString().slice(0, 10)
}

/** Tipos de la tabla tripulante_certificados. */
export type TipoCertificado =
  | 'medico'
  | 'chequeo_vuelo'
  | 'curso_tierra'
  | 'simulador'
  | 'crm'
  | 'ditching'
  | 'evacuacion'
  | 'mercancias_peligrosas'
  | 'otro_curso'

/** Vigencias fijas en meses (las elegidas por el usuario se guardan en la fila). */
export const VIGENCIA_FIJA_MESES = {
  simulador: 6,
  crm: 24,
  ditching: 24,
  evacuacion: 24,
  mercancias_peligrosas: 24,
} as const

export interface CertificadoTripulante {
  tipo: TipoCertificado
  /** Expedición o realización. */
  fecha: string | null
  /** Médico y chequeo: 6 o 12. Otros cursos: meses definidos por el usuario. */
  vigenciaMeses: number | null
  equipo?: string | null
  posicion?: string | null
  nombreCurso?: string | null
}

/**
 * Fecha de vencimiento o null si no vence o faltan datos. Prototipo `medVenc` (l. 163),
 * `RV` (l. 161) y `cwItems` (l. 193):
 * - Médico y chequeo: fecha + vigencia elegida.
 * - Simulador: fecha + 6. CRM, Ditching, Evacuación, Mercancías peligrosas: fecha + 24.
 * - Otro curso: fecha + meses del usuario (si son > 0). Curso de tierra: no vence.
 */
export function fechaDeVencimiento(c: CertificadoTripulante): string | null {
  if (!c.fecha) return null
  switch (c.tipo) {
    case 'medico':
    case 'chequeo_vuelo':
    case 'otro_curso':
      return c.vigenciaMeses && c.vigenciaMeses > 0 ? sumarMeses(c.fecha, c.vigenciaMeses) : null
    case 'curso_tierra':
      return null
    default:
      return sumarMeses(c.fecha, VIGENCIA_FIJA_MESES[c.tipo])
  }
}

export type EstadoVencimiento = 'verde' | 'ambar' | 'rojo'
export type MotivoVencimiento = 'vencido' | 'vence_1_mes' | 'vence_2_meses'

export interface EvaluacionVencimiento {
  estado: EstadoVencimiento
  motivo: MotivoVencimiento | null
}

/**
 * Estado de un vencimiento a la fecha `hoy`. Prototipo `cwSt` (l. 164):
 * - Rojo si ya venció (vence < hoy).
 * - Rojo si vence en 1 mes o menos (vence ≤ hoy + 1 mes), salvo en "otros cursos".
 * - Ámbar si vence en 2 meses o menos (vence ≤ hoy + 2 meses).
 */
export function estadoDeVencimiento(
  vence: string,
  hoy: string,
  tipo: TipoCertificado,
): EvaluacionVencimiento {
  if (vence < hoy) return { estado: 'rojo', motivo: 'vencido' }
  if (tipo !== 'otro_curso' && vence <= sumarMeses(hoy, 1)) {
    return { estado: 'rojo', motivo: 'vence_1_mes' }
  }
  if (vence <= sumarMeses(hoy, 2)) return { estado: 'ambar', motivo: 'vence_2_meses' }
  return { estado: 'verde', motivo: null }
}

/** Nombre del ítem, como en `cwItems` (l. 191–193). */
export function etiquetaDeCertificado(c: CertificadoTripulante): string {
  switch (c.tipo) {
    case 'medico':
      return 'Certificado médico'
    case 'chequeo_vuelo':
      return `Chequeo de vuelo ${[c.equipo, c.posicion].filter(Boolean).join(' ')}`
    case 'simulador':
      return `Simulador ${c.equipo || ''}`
    case 'crm':
      return 'Curso CRM'
    case 'ditching':
      return 'Curso Ditching'
    case 'evacuacion':
      return 'Curso Evacuación'
    case 'mercancias_peligrosas':
      return 'Curso Mercancías peligrosas'
    case 'otro_curso':
      return `Curso ${c.nombreCurso || 'otro'}`
    case 'curso_tierra':
      return ['Curso de tierra', c.equipo].filter(Boolean).join(' ')
  }
}

const normalizar = (s: string | null | undefined) => (s ?? '').trim().toLowerCase()

/** Grupo de un certificado: dentro de cada grupo solo cuenta el más reciente. */
function grupoDe(c: CertificadoTripulante): string {
  switch (c.tipo) {
    case 'chequeo_vuelo':
      return `${c.tipo}|${normalizar(c.equipo)}|${normalizar(c.posicion)}`
    case 'simulador':
    case 'curso_tierra':
      return `${c.tipo}|${normalizar(c.equipo)}`
    case 'otro_curso':
      return `${c.tipo}|${normalizar(c.nombreCurso)}`
    default:
      return c.tipo
  }
}

/**
 * Certificados vigentes: de cada grupo, el de fecha más reciente (decisión de la
 * Fase 2.2). Grupos: médico y cada curso fijo por tipo; chequeos por aeronave + posición;
 * simulador y curso de tierra por equipo; otros cursos por nombre (sin distinguir
 * mayúsculas ni espacios al inicio o al final). Empate de fecha: el de vencimiento más
 * lejano. Las filas sin fecha solo cuentan si su grupo no tiene ninguna con fecha.
 * Conserva el orden de aparición de cada grupo.
 */
export function certificadosVigentes(
  certificados: readonly CertificadoTripulante[],
): CertificadoTripulante[] {
  const elegidos = new Map<string, CertificadoTripulante>()
  for (const c of certificados) {
    const g = grupoDe(c)
    const actual = elegidos.get(g)
    if (!actual || esMasReciente(c, actual)) elegidos.set(g, c)
  }
  return [...elegidos.values()]
}

function esMasReciente(a: CertificadoTripulante, b: CertificadoTripulante): boolean {
  if (!a.fecha) return false
  if (!b.fecha || a.fecha > b.fecha) return true
  if (a.fecha < b.fecha) return false
  return (fechaDeVencimiento(a) ?? '') > (fechaDeVencimiento(b) ?? '')
}

export type CargoTripulante = 'piloto' | 'copiloto' | 'operador' | 'despachador'

/** Orden de cargos del tablero de operaciones (prototipo `CARGOS`). */
export const ORDEN_CARGOS: readonly CargoTripulante[] = [
  'piloto',
  'copiloto',
  'operador',
  'despachador',
]

export interface TripulanteConCertificados {
  id: string
  nombre: string
  cargo: CargoTripulante
  certificados: readonly CertificadoTripulante[]
}

export interface AlertaVencimiento {
  tripulanteId: string
  nombre: string
  cargo: CargoTripulante
  etiqueta: string
  certificado: CertificadoTripulante
  vence: string
  estado: Exclude<EstadoVencimiento, 'verde'>
  motivo: MotivoVencimiento
}

/** Orden de los ítems de un tripulante, como `cwItems`: médico, chequeos, simulador, cursos fijos, otros. */
const ORDEN_TIPOS: readonly TipoCertificado[] = [
  'medico',
  'chequeo_vuelo',
  'simulador',
  'crm',
  'ditching',
  'evacuacion',
  'mercancias_peligrosas',
  'otro_curso',
]

/** Alertas (ámbar o rojo) de un tripulante a la fecha `hoy`, en el orden de `cwItems`. */
export function alertasDeTripulante(
  t: TripulanteConCertificados,
  hoy: string,
): AlertaVencimiento[] {
  const vigentes = certificadosVigentes(t.certificados)
  const alertas: AlertaVencimiento[] = []
  for (const tipo of ORDEN_TIPOS) {
    for (const c of vigentes) {
      if (c.tipo !== tipo) continue
      const vence = fechaDeVencimiento(c)
      if (!vence) continue
      const { estado, motivo } = estadoDeVencimiento(vence, hoy, c.tipo)
      if (estado === 'verde' || motivo === null) continue
      alertas.push({
        tripulanteId: t.id,
        nombre: t.nombre,
        cargo: t.cargo,
        etiqueta: etiquetaDeCertificado(c),
        certificado: c,
        vence,
        estado,
        motivo,
      })
    }
  }
  return alertas
}

/**
 * Alertas de todos los tripulantes, como el tablero de operaciones (l. 194–195):
 * tripulantes por cargo y nombre; luego rojo primero y, dentro de cada color, por fecha de
 * vencimiento (orden estable).
 */
export function alertasDeTodos(
  tripulantes: readonly TripulanteConCertificados[],
  hoy: string,
): AlertaVencimiento[] {
  const ordenados = [...tripulantes].sort(
    (a, b) =>
      ORDEN_CARGOS.indexOf(a.cargo) - ORDEN_CARGOS.indexOf(b.cargo) ||
      a.nombre.localeCompare(b.nombre, 'es'),
  )
  return ordenados
    .flatMap((t) => alertasDeTripulante(t, hoy))
    .sort(
      (a, b) =>
        (a.estado === b.estado ? 0 : a.estado === 'rojo' ? -1 : 1) ||
        a.vence.localeCompare(b.vence),
    )
}
