/**
 * Cartas de la Dirección de Operaciones (Fase 7.3, ADR-0012): certificación de horas de un
 * tripulante y estadística mensual de operaciones. Cálculos y textos; el PDF lo arma
 * `src/lib/pdf/carta.ts` con la estructura de la carta de Word de la compañía
 * (`docs/plantillas/Cartas - cominucados.docx`). Prototipo: `dlCertPDF`, `dlEstPDF` y `statsMes`.
 *
 * Decisiones de Darío (prompt de la Fase 7.3, sobre el prototipo):
 * - La certificación usa el TIEMPO TOTAL (encendido a apagado), la base de horas de la
 *   compañía (ADR-0002): una tabla como piloto, como copiloto y total, y debajo las mismas
 *   horas por aeronave (cambio de Darío tras la revisión de la 7.3), sin cantidad de vuelos.
 * - La estadística por tripulante muestra vuelos, tiempo total y tiempo de vuelo.
 */
import type { VueloParaHoras } from './horas'
import { NOMBRES_DE_MES } from './reportesAerocivil'
import { formatearDuracion } from './tiempos'

const PATRON_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/
const PATRON_MES = /^(\d{4})-(\d{2})$/

/** "AAAA-MM-DD" → "5 de diciembre de 2026" (prototipo: `fLargo`). */
export function fechaLarga(fecha: string): string {
  const m = PATRON_FECHA.exec(fecha)
  if (!m) throw new Error(`Fecha inválida: "${fecha}".`)
  const mes = NOMBRES_DE_MES[Number(m[2]) - 1]
  if (!mes) throw new Error(`Fecha inválida: "${fecha}".`)
  return `${Number(m[3])} de ${mes.toLowerCase()} de ${m[1]}`
}

/** Mes "AAAA-MM" → ["Diciembre", 2026]. */
function partesDelMes(anioMes: string): [string, number] {
  const m = PATRON_MES.exec(anioMes)
  const mes = m && NOMBRES_DE_MES[Number(m[2]) - 1]
  if (!m || !mes) throw new Error(`Mes inválido: "${anioMes}".`)
  return [mes, Number(m[1])]
}

// --- Partes comunes de la carta -----------------------------------------------------------

/** Saludo y cierre de la carta (prototipo `cartaPDF` y carta de Word). */
export const SALUDO = 'Respetados señores:'
export const SALUDO_CORDIAL = 'Reciba un cordial saludo.'
export const TEXTO_DE_ATENCION =
  'Quedamos atentos a cualquier inquietud o requerimiento adicional y agradecemos sinceramente su amable atención.'
export const DESPEDIDA = 'Cordialmente,'
export const CARGO_DE_LA_FIRMA = 'DIRECTOR DE OPERACIONES'

/** Destinatario por defecto de la certificación (editable). */
export const DESTINATARIO_DE_CERTIFICACION = 'A quien corresponda'

/** Destinatario de la estadística si Configuración no tiene uno (prototipo: `ciaView`). */
export const DESTINATARIO_DE_ESTADISTICA = 'Unidad Administrativa Especial de Aeronáutica Civil'

/** Línea de lugar y fecha, a la derecha: "Bogotá D.C., 5 de diciembre de 2026". */
export function lineaDeFecha(ciudad: string, hoy: string): string {
  const lugar = ciudad.trim()
  return lugar ? `${lugar}, ${fechaLarga(hoy)}` : fechaLarga(hoy)
}

/** Líneas del destinatario (una por renglón, sin vacías); si no hay, el texto por defecto. */
export function lineasDeDestinatario(texto: string | null | undefined, porDefecto: string) {
  const lineas = (texto ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  return lineas.length ? lineas : [porDefecto]
}

/** Nombre de archivo sin tildes ni símbolos: "José Pérez" → "JOSE_PEREZ". */
function paraArchivo(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase()
}

// --- Certificación de horas -----------------------------------------------------------------

export type CargoCertificado = 'piloto' | 'copiloto'

/**
 * Prefijo del nombre en el asunto: «CAPT.» para pilotos y copilotos, como «Capt.» en los libros de
 * Excel (decisión de Darío, revisión de la 7.3).
 */
const PREFIJO_DEL_ASUNTO = 'CAPT.'
/** Cargo en el párrafo de la certificación. */
const CARGO_EN_EL_TEXTO: Record<CargoCertificado, string> = {
  piloto: 'Capitán',
  copiloto: 'Copiloto',
}

export interface Periodo {
  desde: string
  hasta: string
}

/** Error del periodo para mostrar al usuario, o null si es válido. */
export function errorDelPeriodo({ desde, hasta }: Periodo): string | null {
  if (!desde || !hasta) return 'Elige la fecha inicial y la final.'
  const valida = (f: string) => {
    const m = PATRON_FECHA.exec(f)
    if (!m) return false
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
    return d.toISOString().slice(0, 10) === f
  }
  if (!valida(desde) || !valida(hasta)) return 'Escribe las fechas como AAAA-MM-DD.'
  if (hasta < desde) return 'La fecha final no puede ser anterior a la inicial.'
  return null
}

export interface HorasCertificadas {
  comoPilotoMin: number
  comoCopilotoMin: number
  totalMin: number
}

/** Tiempo total del tripulante en el periodo (fechas incluidas), como piloto y como copiloto. */
export function horasCertificadas(
  vuelos: readonly VueloParaHoras[],
  tripulanteId: string,
  { desde, hasta }: Periodo,
): HorasCertificadas {
  let comoPilotoMin = 0
  let comoCopilotoMin = 0
  for (const v of vuelos) {
    if (v.fecha < desde || v.fecha > hasta) continue
    if (v.pilotoId === tripulanteId) comoPilotoMin += v.tiempoTotalMin
    else if (v.copilotoId === tripulanteId) comoCopilotoMin += v.tiempoTotalMin
  }
  return { comoPilotoMin, comoCopilotoMin, totalMin: comoPilotoMin + comoCopilotoMin }
}

/** Vuelo de la certificación: además, la aeronave (para el cuadro por aeronave). */
export interface VueloCertificado extends VueloParaHoras {
  aeronaveId: string
}

/** Aeronave como se muestra en la carta: matrícula y modelo. */
export interface AeronaveDeLaCarta {
  matricula: string
  modelo: string | null
}

/** Horas del tripulante en una aeronave durante el periodo. */
export interface HorasDeAeronave extends HorasCertificadas {
  /** "HK900 · B200" (solo la matrícula si no tiene modelo). */
  aeronave: string
  matricula: string
}

/**
 * Horas del tripulante por aeronave en el periodo (fechas incluidas), con el mismo criterio que
 * `horasCertificadas`: la suma de las filas da su total. Solo aeronaves con horas, por matrícula.
 * Una aeronave que no está en `aeronaves` se muestra con su id (no se inventa la matrícula).
 */
export function horasPorAeronave(
  vuelos: readonly VueloCertificado[],
  tripulanteId: string,
  periodo: Periodo,
  aeronaves: ReadonlyMap<string, AeronaveDeLaCarta>,
): HorasDeAeronave[] {
  const porId = new Map<string, VueloCertificado[]>()
  for (const v of vuelos) {
    const deLaAeronave = porId.get(v.aeronaveId) ?? []
    deLaAeronave.push(v)
    porId.set(v.aeronaveId, deLaAeronave)
  }
  const filas: HorasDeAeronave[] = []
  for (const [id, deLaAeronave] of porId) {
    const horas = horasCertificadas(deLaAeronave, tripulanteId, periodo)
    if (horas.totalMin <= 0) continue
    const datos = aeronaves.get(id)
    const matricula = datos?.matricula.trim() || id
    const modelo = datos?.modelo?.trim()
    filas.push({ ...horas, matricula, aeronave: modelo ? `${matricula} · ${modelo}` : matricula })
  }
  return filas.sort((a, b) => a.matricula.localeCompare(b.matricula, 'es', { numeric: true }))
}

/** Suma de las filas por aeronave (la fila «Total» del cuadro). */
export function totalPorAeronave(filas: readonly HorasDeAeronave[]): HorasCertificadas {
  const comoPilotoMin = filas.reduce((suma, f) => suma + f.comoPilotoMin, 0)
  const comoCopilotoMin = filas.reduce((suma, f) => suma + f.comoCopilotoMin, 0)
  return { comoPilotoMin, comoCopilotoMin, totalMin: comoPilotoMin + comoCopilotoMin }
}

export const TEXTO_POR_AERONAVE = 'Las horas registradas se discriminan por aeronave así:'

/** Cuadro «Horas por aeronave»: aeronave, como piloto, como copiloto y total, con fila de total. */
export function tablaPorAeronave(filas: readonly HorasDeAeronave[]): TablaDeCarta {
  const total = totalPorAeronave(filas)
  const fila = (nombre: string, h: HorasCertificadas) => [
    nombre,
    formatearDuracion(h.comoPilotoMin),
    formatearDuracion(h.comoCopilotoMin),
    formatearDuracion(h.totalMin),
  ]
  return {
    encabezados: ['Aeronave', 'Como piloto', 'Como copiloto', 'Total'],
    filas: [...filas.map((f) => fila(f.aeronave, f)), fila('Total', total)],
    anchos: [0.4, 0.2, 0.2, 0.2],
    alineacion: ['izquierda', 'derecha', 'derecha', 'derecha'],
    ultimaEnNegrita: true,
  }
}

export interface Licencia {
  tipo: string | null
  numero: string | null
}

export interface DatosDeCertificacion extends Periodo {
  compania: string
  nombre: string
  cargo: CargoCertificado
  documento: string | null
  licencias: readonly Licencia[]
}

/** "PCA No. 1234, PTL No. 99" (prototipo: las licencias del tablero de tripulación). */
export function textoDeLicencias(licencias: readonly Licencia[]): string {
  return licencias
    .map((l) => {
      const tipo = l.tipo?.trim() ?? ''
      const numero = l.numero?.trim() ?? ''
      return [tipo, numero && `No. ${numero}`].filter(Boolean).join(' ')
    })
    .filter(Boolean)
    .join(', ')
}

export function asuntoDeCertificacion(d: Pick<DatosDeCertificacion, 'nombre' | 'cargo'> & Periodo) {
  return [
    'CERTIFICACIÓN DE HORAS DE VUELO',
    `${PREFIJO_DEL_ASUNTO} ${d.nombre.trim().toUpperCase()}`,
    `PERIODO DEL ${fechaLarga(d.desde).toUpperCase()} AL ${fechaLarga(d.hasta).toUpperCase()}`,
  ].join(' - ')
}

/** Párrafo con el nombre, el documento de identidad y la licencia (si están registrados). */
export function parrafoDeCertificacion(d: DatosDeCertificacion): string {
  const compania = d.compania.trim() || 'la compañía'
  const documento = d.documento?.trim()
  const licencias = textoDeLicencias(d.licencias)
  return (
    `Por medio de la presente, la Dirección de Operaciones de ${compania} certifica que el ` +
    `${CARGO_EN_EL_TEXTO[d.cargo]} ${d.nombre.trim().toUpperCase()}` +
    (documento ? `, identificado(a) con documento de identidad No. ${documento}` : '') +
    (licencias ? `, titular de la licencia ${licencias}` : '') +
    `, registró las siguientes horas de vuelo entre el ${fechaLarga(d.desde)} y el ` +
    `${fechaLarga(d.hasta)}, de acuerdo con los reportes de vuelo de la compañía:`
  )
}

export const textoDeExpedicion = (hoy: string): string =>
  `La presente certificación se expide el ${fechaLarga(hoy)}.`

/** Filas de la tabla de la certificación (horas en H:MM). */
export function tablaDeCertificacion(horas: HorasCertificadas): TablaDeCarta {
  return {
    encabezados: ['Concepto', 'Horas (H:MM)'],
    filas: [
      ['Como piloto', formatearDuracion(horas.comoPilotoMin)],
      ['Como copiloto', formatearDuracion(horas.comoCopilotoMin)],
      ['Total', formatearDuracion(horas.totalMin)],
    ],
    anchos: [0.65, 0.35],
    alineacion: ['izquierda', 'derecha'],
    ultimaEnNegrita: true,
  }
}

export const nombreDeArchivoDeCertificacion = (nombre: string, { desde, hasta }: Periodo) =>
  `CERTIFICACION_HORAS_${paraArchivo(nombre)}_${desde}_${hasta}.pdf`

// --- Estadística del mes --------------------------------------------------------------------

/** Vuelo con lo que necesita la estadística del mes. */
export interface VueloParaEstadistica {
  fecha: string
  aeronaveId: string
  pilotoId: string
  copilotoId: string | null
  tiempoTotalMin: number
  tiempoVueloMin: number
  tiempoVisualMin: number | null
  tiempoInstrumentosMin: number | null
  /** Etiqueta del tipo de vuelo ("Ferry"…); null: sin tipo. */
  tipoVuelo: string | null
}

export interface FilaDeEstadistica {
  nombre: string
  vuelos: number
  tiempoTotalMin: number
  tiempoVueloMin: number
}

/** Estadística de un mes; también es la foto que se guarda con el archivo del mes. */
export interface EstadisticaDelMes {
  anioMes: string
  vuelos: number
  tiempoTotalMin: number
  tiempoVueloMin: number
  tiempoVisualMin: number
  tiempoInstrumentosMin: number
  porAeronave: FilaDeEstadistica[]
  porTipoDeVuelo: FilaDeEstadistica[]
  porTripulante: FilaDeEstadistica[]
}

export const SIN_TIPO_DE_VUELO = 'Sin tipo'

function sumarEn(mapa: Map<string, FilaDeEstadistica>, nombre: string, v: VueloParaEstadistica) {
  const fila = mapa.get(nombre) ?? { nombre, vuelos: 0, tiempoTotalMin: 0, tiempoVueloMin: 0 }
  fila.vuelos++
  fila.tiempoTotalMin += v.tiempoTotalMin
  fila.tiempoVueloMin += v.tiempoVueloMin
  mapa.set(nombre, fila)
}

const ordenadas = (mapa: Map<string, FilaDeEstadistica>) =>
  [...mapa.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }))

/**
 * Indicadores del mes y tablas por aeronave, por tipo de vuelo y por tripulante (cada vuelo
 * cuenta para su piloto y para su copiloto). Prototipo: `statsMes`.
 */
export function estadisticaDelMes(
  vuelos: readonly VueloParaEstadistica[],
  anioMes: string,
  nombres: { aeronaves: ReadonlyMap<string, string>; tripulantes: ReadonlyMap<string, string> },
): EstadisticaDelMes {
  partesDelMes(anioMes)
  const delMes = vuelos.filter((v) => v.fecha.startsWith(`${anioMes}-`))
  const porAeronave = new Map<string, FilaDeEstadistica>()
  const porTipo = new Map<string, FilaDeEstadistica>()
  const porTripulante = new Map<string, FilaDeEstadistica>()
  const nombreDe = (mapa: ReadonlyMap<string, string>, id: string) => mapa.get(id) ?? id
  const e: EstadisticaDelMes = {
    anioMes,
    vuelos: delMes.length,
    tiempoTotalMin: 0,
    tiempoVueloMin: 0,
    tiempoVisualMin: 0,
    tiempoInstrumentosMin: 0,
    porAeronave: [],
    porTipoDeVuelo: [],
    porTripulante: [],
  }
  for (const v of delMes) {
    e.tiempoTotalMin += v.tiempoTotalMin
    e.tiempoVueloMin += v.tiempoVueloMin
    e.tiempoVisualMin += v.tiempoVisualMin ?? 0
    e.tiempoInstrumentosMin += v.tiempoInstrumentosMin ?? 0
    sumarEn(porAeronave, nombreDe(nombres.aeronaves, v.aeronaveId), v)
    sumarEn(porTipo, v.tipoVuelo?.trim() || SIN_TIPO_DE_VUELO, v)
    sumarEn(porTripulante, nombreDe(nombres.tripulantes, v.pilotoId), v)
    if (v.copilotoId) sumarEn(porTripulante, nombreDe(nombres.tripulantes, v.copilotoId), v)
  }
  e.porAeronave = ordenadas(porAeronave)
  e.porTipoDeVuelo = ordenadas(porTipo)
  e.porTripulante = ordenadas(porTripulante)
  return e
}

export function asuntoDeEstadistica(anioMes: string): string {
  const [mes, anio] = partesDelMes(anioMes)
  return `INFORME ESTADÍSTICO MENSUAL DE OPERACIONES DE VUELO - ${mes.toUpperCase()} ${anio}`
}

export function parrafoDeEstadistica(compania: string, anioMes: string): string {
  const [mes, anio] = partesDelMes(anioMes)
  return (
    `Por medio de la presente, la Dirección de Operaciones de ${compania.trim() || 'la compañía'} ` +
    `remite la estadística de operaciones de vuelo correspondiente al mes de ` +
    `${mes.toLowerCase()} de ${anio}, con base en los reportes de vuelo registrados por la compañía:`
  )
}

/** Tabla de una carta: textos ya formateados, anchos en fracción del ancho útil. */
export interface TablaDeCarta {
  encabezados: string[]
  filas: string[][]
  anchos: number[]
  alineacion: ('izquierda' | 'derecha')[]
  ultimaEnNegrita?: boolean
}

/** Bloque del cuerpo de la carta: párrafo justificado o tabla. */
export type BloqueDeCarta = { parrafo: string } | { tabla: TablaDeCarta }

const tablaDeFilas = (titulo: string, filas: readonly FilaDeEstadistica[]): TablaDeCarta => ({
  encabezados: [titulo, 'Vuelos', 'Tiempo total', 'Tiempo de vuelo'],
  filas: filas.map((f) => [
    f.nombre,
    String(f.vuelos),
    formatearDuracion(f.tiempoTotalMin),
    formatearDuracion(f.tiempoVueloMin),
  ]),
  anchos: [0.4, 0.16, 0.22, 0.22],
  alineacion: ['izquierda', 'derecha', 'derecha', 'derecha'],
})

/** Cuerpo de la carta de estadística: párrafo, indicadores y las tablas que tengan datos. */
export function bloquesDeEstadistica(compania: string, e: EstadisticaDelMes): BloqueDeCarta[] {
  const bloques: BloqueDeCarta[] = [
    { parrafo: parrafoDeEstadistica(compania, e.anioMes) },
    {
      tabla: {
        encabezados: ['Indicador', 'Valor'],
        filas: [
          ['Vuelos realizados', String(e.vuelos)],
          ['Tiempo total (encendido a apagado)', formatearDuracion(e.tiempoTotalMin)],
          ['Tiempo de vuelo (despegue a aterrizaje)', formatearDuracion(e.tiempoVueloMin)],
          ['Tiempo en condiciones visuales', formatearDuracion(e.tiempoVisualMin)],
          ['Tiempo en condiciones instrumentales', formatearDuracion(e.tiempoInstrumentosMin)],
        ],
        anchos: [0.7, 0.3],
        alineacion: ['izquierda', 'derecha'],
      },
    },
  ]
  const tablas: [string, string, FilaDeEstadistica[]][] = [
    ['Operación por aeronave:', 'Aeronave', e.porAeronave],
    ['Operación por tipo de vuelo:', 'Tipo de vuelo', e.porTipoDeVuelo],
    ['Operación por tripulante:', 'Tripulante', e.porTripulante],
  ]
  for (const [parrafo, titulo, filas] of tablas) {
    if (filas.length) bloques.push({ parrafo }, { tabla: tablaDeFilas(titulo, filas) })
  }
  return bloques
}

export const nombreDeArchivoDeEstadistica = (anioMes: string): string => {
  partesDelMes(anioMes)
  return `ESTADISTICA_MENSUAL_${anioMes}.pdf`
}

// --- Contenido completo de la carta ---------------------------------------------------------

/** Datos de Configuración que van en la carta. */
export interface CompaniaDeLaCarta {
  nombre: string
  direccion: string
  web: string
  ciudad: string
  directorOperaciones: string
}

/** Todo lo que dice la carta, en orden; `src/lib/pdf/carta.ts` lo dibuja. */
export interface ContenidoDeCarta {
  /** Lugar y fecha, a la derecha. */
  fecha: string
  destinatario: string[]
  ciudad: string
  asunto: string
  saludo: string
  saludoCordial: string
  bloques: BloqueDeCarta[]
  atencion: string
  despedida: string
  firma: { nombre: string; cargo: string; compania: string }
  pie: { izquierda: string; centro: string; derecha: string }
  /**
   * Si el cierre no cabe en la página, primero se acortan los espacios de la firma antes de
   * pasarlo a otra página (certificación, decisión de Darío; la estadística no).
   */
  firmaCompactaSiHaceFalta: boolean
}

function carta(
  c: CompaniaDeLaCarta,
  hoy: string,
  destinatario: string[],
  asunto: string,
  bloques: BloqueDeCarta[],
  firmaCompactaSiHaceFalta = false,
): ContenidoDeCarta {
  return {
    fecha: lineaDeFecha(c.ciudad, hoy),
    destinatario,
    ciudad: c.ciudad.trim(),
    asunto,
    saludo: SALUDO,
    saludoCordial: SALUDO_CORDIAL,
    bloques,
    atencion: TEXTO_DE_ATENCION,
    despedida: DESPEDIDA,
    firma: {
      nombre: c.directorOperaciones.trim().toUpperCase(),
      cargo: CARGO_DE_LA_FIRMA,
      compania: c.nombre.trim(),
    },
    pie: { izquierda: c.nombre.trim(), centro: c.direccion.trim(), derecha: c.web.trim() },
    firmaCompactaSiHaceFalta,
  }
}

/**
 * Carta de certificación. Debajo del cuadro de horas va el cuadro por aeronave con su frase
 * (si el tripulante no tiene horas en el periodo, no hay aeronaves y no va).
 */
export function cartaDeCertificacion(
  c: CompaniaDeLaCarta,
  d: Omit<DatosDeCertificacion, 'compania'>,
  horas: HorasCertificadas,
  porAeronave: readonly HorasDeAeronave[],
  opciones: { hoy: string; destinatario?: string | null },
): ContenidoDeCarta {
  const datos = { ...d, compania: c.nombre }
  const cuadroPorAeronave: BloqueDeCarta[] = porAeronave.length
    ? [{ parrafo: TEXTO_POR_AERONAVE }, { tabla: tablaPorAeronave(porAeronave) }]
    : []
  return carta(
    c,
    opciones.hoy,
    lineasDeDestinatario(opciones.destinatario, DESTINATARIO_DE_CERTIFICACION),
    asuntoDeCertificacion(datos),
    [
      { parrafo: parrafoDeCertificacion(datos) },
      { tabla: tablaDeCertificacion(horas) },
      ...cuadroPorAeronave,
      { parrafo: textoDeExpedicion(opciones.hoy) },
    ],
    true,
  )
}

export function cartaDeEstadistica(
  c: CompaniaDeLaCarta,
  e: EstadisticaDelMes,
  opciones: { hoy: string; destinatario?: string | null },
): ContenidoDeCarta {
  return carta(
    c,
    opciones.hoy,
    lineasDeDestinatario(opciones.destinatario, DESTINATARIO_DE_ESTADISTICA),
    asuntoDeEstadistica(e.anioMes),
    bloquesDeEstadistica(c.nombre, e),
  )
}
