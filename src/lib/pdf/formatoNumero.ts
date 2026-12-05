/**
 * Texto que muestra Excel para el valor de una celda según su formato de número (Fase 7.2,
 * ADR-0011). Cubre los formatos que usan las plantillas de la compañía: General, horas
 * (`h:mm`, `h:mm:ss`, `[h]:mm`), fechas (`dd/mm/yyyy`, `d`, `mmm-yy`, fecha larga del sistema
 * `[$-F800]`), números con decimales, miles y porcentaje. Nombres de días y meses en español,
 * como los muestra Excel en español. Prototipo: `XP.fmt`.
 */

/**
 * Formatos integrados de Excel (ECMA-376, parte 1, 18.8.30 numFmt). El 14 y el 22 dependen de
 * la configuración regional del equipo: se usan como en Colombia (día/mes/año, como el
 * prototipo).
 */
export const FORMATOS_INTEGRADOS: Readonly<Record<number, string>> = {
  0: 'General',
  1: '0',
  2: '0.00',
  3: '#,##0',
  4: '#,##0.00',
  9: '0%',
  10: '0.00%',
  14: 'dd/mm/yyyy',
  15: 'd-mmm-yy',
  16: 'd-mmm',
  17: 'mmm-yy',
  18: 'h:mm AM/PM',
  19: 'h:mm:ss AM/PM',
  20: 'h:mm',
  21: 'h:mm:ss',
  22: 'dd/mm/yyyy h:mm',
  45: 'mm:ss',
  46: '[h]:mm:ss',
  47: 'mm:ss.0',
  49: '@',
}

const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const
/** Abreviaturas de los días como las da Excel en español (igual que la hoja de mes, 7.1). */
const DIAS_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'] as const

const SEGUNDOS_POR_DIA = 86_400
/** Serial 0 de Excel (sistema 1900) = 30/12/1899 (vale para los seriales desde 1900-03-01). */
const ORIGEN_EXCEL = Date.UTC(1899, 11, 30)

const dos = (n: number): string => String(n).padStart(2, '0')

/** Fecha larga del sistema (`[$-F800]`) en español de Colombia: "sábado, 5 de diciembre de 2026". */
const FECHA_LARGA = new Intl.DateTimeFormat('es-CO', { dateStyle: 'full', timeZone: 'UTC' })

/** Divide el código en secciones por ";" (fuera de comillas). */
function secciones(codigo: string): string[] {
  const partes: string[] = []
  let actual = ''
  let comillas = false
  for (let i = 0; i < codigo.length; i++) {
    const c = codigo[i]
    if (c === '\\' && i + 1 < codigo.length) {
      actual += c + codigo[++i]
      continue
    }
    if (c === '"') comillas = !comillas
    if (c === ';' && !comillas) {
      partes.push(actual)
      actual = ''
    } else {
      actual += c
    }
  }
  partes.push(actual)
  return partes
}

/** Quita colores, condiciones y etiquetas de idioma ("[Red]", "[$-F800]"), salvo [h], [m], [s]. */
function sinCorchetes(seccion: string): { codigo: string; fechaLarga: boolean } {
  let fechaLarga = false
  const codigo = seccion.replace(/\[([^\]]*)\]/g, (todo, dentro: string) => {
    if (/^(h+|m+|s+)$/i.test(dentro)) return todo
    if (/^\$-F800$/i.test(dentro)) fechaLarga = true
    return ''
  })
  return { codigo, fechaLarga }
}

/** ¿El código es de fecha u hora? (tiene d, m, y, h o s fuera de comillas; "mmmm" es el mes). */
function esDeFechaUHora(codigo: string): boolean {
  const limpio = codigo.replace(/"[^"]*"|\\./g, '')
  return /[dmyhs]/i.test(limpio)
}

type Pieza = { tipo: 'literal'; texto: string } | { tipo: 'token'; texto: string }

function piezasDeFecha(codigo: string): Pieza[] {
  const piezas: Pieza[] = []
  const patron =
    /"([^"]*)"|\\(.)|_.|\*.|(\[h+\]|\[m+\]|\[s+\]|yyyy|yy|mmmmm|mmmm|mmm|mm|m|dddd|ddd|dd|d|hh|h|ss|s|AM\/PM|A\/P|\.0+)|(.)/gi
  for (const m of codigo.matchAll(patron)) {
    if (m[1] !== undefined) piezas.push({ tipo: 'literal', texto: m[1] })
    else if (m[2] !== undefined) piezas.push({ tipo: 'literal', texto: m[2] })
    else if (m[3] !== undefined) piezas.push({ tipo: 'token', texto: m[3] })
    else if (m[4] !== undefined) piezas.push({ tipo: 'literal', texto: m[4] })
    else if (m[0].startsWith('_')) piezas.push({ tipo: 'literal', texto: ' ' })
  }
  return piezas
}

function formatearFechaUHora(valor: number, codigo: string): string {
  const piezas = piezasDeFecha(codigo)
  const tokens = piezas.flatMap((p, i) => (p.tipo === 'token' ? [{ p, i }] : []))
  // "m" o "mm" son minutos si van después de una hora o antes de segundos.
  const esMinuto = new Set<number>()
  tokens.forEach(({ p, i }, k) => {
    const t = p.texto.toLowerCase()
    if (t !== 'm' && t !== 'mm') return
    const antes = tokens[k - 1]?.p.texto.toLowerCase() ?? ''
    const despues = tokens[k + 1]?.p.texto.toLowerCase() ?? ''
    if (/^(h+|\[h+\])$/.test(antes) || /^(s+|\[s+\])$/.test(despues)) esMinuto.add(i)
  })
  const conAmPm = tokens.some(({ p }) => /^(am\/pm|a\/p)$/i.test(p.texto))
  const decimales = tokens.find(({ p }) => p.texto.startsWith('.'))?.p.texto.length ?? 1
  const factor = 10 ** (decimales - 1)
  // Excel redondea al segundo (o a la fracción de segundo que muestre el formato).
  const totalFraccion = Math.round(valor * SEGUNDOS_POR_DIA * factor)
  const totalSegundos = Math.floor(totalFraccion / factor)
  const dia = Math.floor(totalSegundos / SEGUNDOS_POR_DIA)
  const segundosDelDia = totalSegundos - dia * SEGUNDOS_POR_DIA
  const fecha = new Date(ORIGEN_EXCEL + dia * SEGUNDOS_POR_DIA * 1000)
  const hora24 = Math.floor(segundosDelDia / 3600)
  const minuto = Math.floor((segundosDelDia % 3600) / 60)
  const segundo = segundosDelDia % 60
  const hora = conAmPm ? hora24 % 12 || 12 : hora24

  return piezas
    .map((p, i) => {
      if (p.tipo === 'literal') return p.texto
      const t = p.texto.toLowerCase()
      if (/^\[h+\]$/.test(t))
        return String(Math.floor(totalSegundos / 3600)).padStart(t.length - 2, '0')
      if (/^\[m+\]$/.test(t))
        return String(Math.floor(totalSegundos / 60)).padStart(t.length - 2, '0')
      if (/^\[s+\]$/.test(t)) return String(totalSegundos).padStart(t.length - 2, '0')
      if (esMinuto.has(i)) return t === 'mm' ? dos(minuto) : String(minuto)
      switch (t) {
        case 'yyyy':
          return String(fecha.getUTCFullYear())
        case 'yy':
          return dos(fecha.getUTCFullYear() % 100)
        case 'mmmmm':
          return MESES[fecha.getUTCMonth()].charAt(0)
        case 'mmmm':
          return MESES[fecha.getUTCMonth()]
        case 'mmm':
          return MESES[fecha.getUTCMonth()].slice(0, 3)
        case 'mm':
          return dos(fecha.getUTCMonth() + 1)
        case 'm':
          return String(fecha.getUTCMonth() + 1)
        case 'dddd':
          return DIAS[fecha.getUTCDay()]
        case 'ddd':
          return DIAS_CORTOS[fecha.getUTCDay()]
        case 'dd':
          return dos(fecha.getUTCDate())
        case 'd':
          return String(fecha.getUTCDate())
        case 'hh':
          return dos(hora)
        case 'h':
          return String(hora)
        case 'ss':
          return dos(segundo)
        case 's':
          return String(segundo)
        case 'am/pm':
          return hora24 < 12 ? 'a. m.' : 'p. m.'
        case 'a/p':
          return hora24 < 12 ? 'a' : 'p'
        default:
          // Fracción de segundo (".0", ".00").
          return ',' + String(totalFraccion % factor).padStart(decimales - 1, '0')
      }
    })
    .join('')
}

/** Número en formato General: hasta 10 cifras significativas, sin ceros de más. */
function general(valor: number): string {
  if (Number.isInteger(valor) && Math.abs(valor) < 1e11) return String(valor)
  const texto = Number(valor.toPrecision(10)).toString()
  return texto.replace('.', ',')
}

function formatearNumero(valor: number, codigo: string): string {
  const literalesFuera = codigo.replace(/"([^"]*)"|\\(.)/g, (_, a: string | undefined, b) => a ?? b)
  const porcentaje = /%/.test(literalesFuera)
  const v = porcentaje ? valor * 100 : valor
  // Desde el primer marcador de cifra (en "(0)" no se queda con el vacío antes del "(").
  const m = /(?=[#0?]|\.[#0?])([#0?,]*)(\.([0#?]*))?/.exec(
    codigo.replace(/"[^"]*"|\\./g, (s) => ' '.repeat(s.length)),
  )
  const patronEntero = m?.[1] ?? ''
  const decimales = (m?.[3] ?? '').length
  const miles = patronEntero.includes(',') && /[0#?],[0#?]/.test(patronEntero)
  const minimoEntero = (patronEntero.match(/0/g) ?? []).length
  const absoluto = Math.abs(v)
  const [parteEntera, fraccion = ''] = absoluto.toFixed(decimales).split('.')
  let entero = parteEntera
  if (entero.length < minimoEntero) entero = entero.padStart(minimoEntero, '0')
  if (minimoEntero === 0 && entero === '0' && decimales > 0) entero = ''
  if (miles) entero = entero.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const numero = fraccion ? `${entero},${fraccion}` : entero
  // Lo que va antes y después del número (literales y "%").
  const inicio = m?.index ?? 0
  const fin = inicio + (m?.[0].length ?? 0)
  const literal = (s: string) =>
    s.replace(/"([^"]*)"|\\(.)|_.|\*./g, (t, a: string | undefined, b: string | undefined) =>
      a !== undefined ? a : b !== undefined ? b : t.startsWith('_') ? ' ' : '',
    )
  // Sección sin cifras (p. ej. "cero"): solo el texto.
  if (!m) return literal(codigo)
  return `${v < 0 ? '-' : ''}${literal(codigo.slice(0, inicio))}${numero}${literal(codigo.slice(fin))}`
}

/**
 * Texto de una celda: texto tal cual, VERDADERO/FALSO, o el número con su formato. Las
 * comas decimales y los puntos de miles son los de Colombia.
 */
export function formatearValor(valor: number | string | boolean | null, codigo: string): string {
  if (valor === null) return ''
  if (typeof valor === 'boolean') return valor ? 'VERDADERO' : 'FALSO'
  if (typeof valor === 'string') return valor
  const lista = secciones(codigo)
  let seccion = lista[0]
  let numero = valor
  if (valor < 0 && lista.length >= 2 && lista[1] !== '') {
    seccion = lista[1]
    numero = -valor
  } else if (valor === 0 && lista.length >= 3) {
    seccion = lista[2]
  }
  const { codigo: limpio, fechaLarga } = sinCorchetes(seccion)
  if (fechaLarga) {
    const dia = Math.floor(numero)
    return FECHA_LARGA.format(new Date(ORIGEN_EXCEL + dia * SEGUNDOS_POR_DIA * 1000))
  }
  if (limpio.trim() === '' || /^general$/i.test(limpio.trim())) return general(numero)
  if (esDeFechaUHora(limpio)) return formatearFechaUHora(numero, limpio)
  return formatearNumero(numero, limpio)
}

/** Código de formato de un id (integrado o definido en el libro). */
export function codigoDeFormato(id: number, propios: ReadonlyMap<number, string>): string {
  return propios.get(id) ?? FORMATOS_INTEGRADOS[id] ?? 'General'
}
