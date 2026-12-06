/**
 * Festivos de Colombia de cualquier año (Fase 7.3, ADR-0012). Función pura: sin fechas del
 * sistema ni E/S.
 *
 * Fuentes legales (texto oficial verificado):
 * - Ley 51 de 1983, art. 1: los festivos con descanso remunerado. El 6 de enero, 19 de marzo,
 *   29 de junio, 15 de agosto, 12 de octubre, 1 y 11 de noviembre, la Ascensión del Señor,
 *   Corpus Christi y el Sagrado Corazón de Jesús se trasladan al lunes siguiente cuando no
 *   caen en lunes (también si caen en domingo). Los demás (1 de enero, 1 de mayo, 20 de julio,
 *   7 de agosto, 8 y 25 de diciembre, Jueves y Viernes Santo) no se trasladan.
 * - Ley 2578 de 2026, art. 6 (rige desde su promulgación, 1 de junio de 2026): festivo nacional
 *   el Día de Nuestra Señora del Rosario de Chiquinquirá, 9 de julio, con el traslado de la
 *   Ley 51 de 1983. Se cuenta desde 2026 (decisión de Darío).
 *
 * Las fiestas que dependen de la Pascua: Jueves Santo (Pascua − 3), Viernes Santo (Pascua − 2),
 * Ascensión (jueves, Pascua + 39), Corpus Christi (jueves, Pascua + 60) y Sagrado Corazón
 * (viernes, Pascua + 68); las tres últimas pasan al lunes siguiente.
 */

/** Año desde el que rige la Ley 2578 de 2026 (Chiquinquirá). */
export const ANIO_FESTIVO_CHIQUINQUIRA = 2026

export interface Festivo {
  /** Fecha del descanso (ya trasladada), "AAAA-MM-DD". */
  fecha: string
  nombre: string
}

const MS_POR_DIA = 86_400_000

const aTexto = (ms: number): string => new Date(ms).toISOString().slice(0, 10)
const fecha = (anio: number, mes: number, dia: number): number => Date.UTC(anio, mes - 1, dia)

/**
 * Domingo de Pascua (calendario gregoriano), algoritmo de Meeus/Jones/Butcher. Devuelve
 * milisegundos UTC de ese día.
 */
export function domingoDePascua(anio: number): number {
  const a = anio % 19
  const b = Math.floor(anio / 100)
  const c = anio % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31)
  const dia = ((h + l - 7 * m + 114) % 31) + 1
  return fecha(anio, mes, dia)
}

/** Ley 51 de 1983: si el día no es lunes, el descanso pasa al lunes siguiente. */
function alLunes(ms: number): number {
  const semana = new Date(ms).getUTCDay() // 0 = domingo, 1 = lunes
  const faltan = (8 - semana) % 7
  return ms + faltan * MS_POR_DIA
}

/** Festivos de Colombia del año, en orden de fecha. Válido desde 1984 (Ley 51 de 1983). */
export function festivosDeColombia(anio: number): Festivo[] {
  const pascua = domingoDePascua(anio)
  const masDias = (n: number) => pascua + n * MS_POR_DIA
  const lista: [number, string][] = [
    [fecha(anio, 1, 1), 'Año Nuevo'],
    [alLunes(fecha(anio, 1, 6)), 'Día de los Reyes Magos'],
    [alLunes(fecha(anio, 3, 19)), 'Día de San José'],
    [masDias(-3), 'Jueves Santo'],
    [masDias(-2), 'Viernes Santo'],
    [fecha(anio, 5, 1), 'Día del Trabajo'],
    [alLunes(masDias(39)), 'Día de la Ascensión'],
    [alLunes(masDias(60)), 'Corpus Christi'],
    [alLunes(masDias(68)), 'Sagrado Corazón de Jesús'],
    [alLunes(fecha(anio, 6, 29)), 'San Pedro y San Pablo'],
    [fecha(anio, 7, 20), 'Día de la Independencia'],
    [fecha(anio, 8, 7), 'Batalla de Boyacá'],
    [alLunes(fecha(anio, 8, 15)), 'Asunción de la Virgen'],
    [alLunes(fecha(anio, 10, 12)), 'Día de la Raza'],
    [alLunes(fecha(anio, 11, 1)), 'Día de Todos los Santos'],
    [alLunes(fecha(anio, 11, 11)), 'Independencia de Cartagena'],
    [fecha(anio, 12, 8), 'Día de la Inmaculada Concepción'],
    [fecha(anio, 12, 25), 'Navidad'],
  ]
  if (anio >= ANIO_FESTIVO_CHIQUINQUIRA) {
    lista.push([alLunes(fecha(anio, 7, 9)), 'Nuestra Señora del Rosario de Chiquinquirá'])
  }
  return lista
    .map(([ms, nombre]) => ({ fecha: aTexto(ms), nombre }))
    .sort((x, y) => x.fecha.localeCompare(y.fecha))
}

/** Festivos de un mes "AAAA-MM", en orden. */
export function festivosDelMes(anioMes: string): Festivo[] {
  return festivosDeColombia(Number(anioMes.slice(0, 4))).filter((f) => f.fecha.startsWith(anioMes))
}

/** ¿La fecha "AAAA-MM-DD" es domingo o festivo? (los días en rojo de los reportes). */
export function esDomingoOFestivo(dia: string): boolean {
  const ms = Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1, Number(dia.slice(8)))
  if (new Date(ms).getUTCDay() === 0) return true
  return festivosDeColombia(Number(dia.slice(0, 4))).some((f) => f.fecha === dia)
}
