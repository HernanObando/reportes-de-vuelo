/**
 * Libro de Excel con una hoja por tabla (Fase 8.1, ADR-0013: «Bases de datos» → Exportar a
 * Excel). Se escribe a mano con JSZip (decisión de Darío: sin dependencias nuevas): textos como
 * cadenas en línea, encabezado en negrita y fijo al desplazarse, y anchos de columna según el
 * contenido. Los números salen como números y los booleanos como Sí/No ya vienen del dominio.
 */
import JSZip from 'jszip'
import {
  esDuracion,
  nombreDeHojaExcel,
  type TablaDeDatos,
  type ValorDeCelda,
} from '@/domain/exportacion'
import { MINUTOS_POR_DIA } from '@/domain/tiempos'

const ESPACIO_PRINCIPAL = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const ESPACIO_RELACIONES = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const ESPACIO_PAQUETE = 'http://schemas.openxmlformats.org/package/2006/relationships'
const ANCHO_MINIMO = 8
const ANCHO_MAXIMO = 60

/** Caracteres de control que XML 1.0 no admite. */
// eslint-disable-next-line no-control-regex
const CONTROL_INVALIDO = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g

const escapar = (texto: string): string =>
  texto
    .replace(CONTROL_INVALIDO, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

/** Índice de columna (0 = A) → letras de Excel ("A", "Z", "AA"…). */
export function letraDeColumna(indice: number): string {
  let letras = ''
  for (let n = indice + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    letras = String.fromCharCode(65 + ((n - 1) % 26)) + letras
  }
  return letras
}

function celda(valor: ValorDeCelda, referencia: string, estilo: number): string {
  const s = estilo ? ` s="${estilo}"` : ''
  if (valor === null) return ''
  // Tiempo: fracción de día con formato [h]:mm (estilo 2), para que las sumas pasen de 24 h.
  if (esDuracion(valor)) {
    return `<c r="${referencia}" s="2"><v>${valor.duracionMin / MINUTOS_POR_DIA}</v></c>`
  }
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    return `<c r="${referencia}"${s}><v>${valor}</v></c>`
  }
  const texto = typeof valor === 'boolean' ? (valor ? 'Sí' : 'No') : String(valor)
  return `<c r="${referencia}"${s} t="inlineStr"><is><t xml:space="preserve">${escapar(texto)}</t></is></c>`
}

function largoDeTexto(valor: ValorDeCelda): number {
  if (valor === null) return 0
  return esDuracion(valor) ? 8 : String(valor).length
}

function xmlDeHoja(tabla: TablaDeDatos): string {
  const anchos = tabla.columnas.map((titulo, i) =>
    Math.min(
      ANCHO_MAXIMO,
      Math.max(
        ANCHO_MINIMO,
        titulo.length + 2,
        ...tabla.filas.map((f) => largoDeTexto(f[i] ?? null) + 2),
      ),
    ),
  )
  const columnas = anchos
    .map((a, i) => `<col min="${i + 1}" max="${i + 1}" width="${a}" customWidth="1"/>`)
    .join('')
  const filaDeEncabezado = `<row r="1">${tabla.columnas
    .map((t, i) => celda(t, `${letraDeColumna(i)}1`, 1))
    .join('')}</row>`
  const filas = tabla.filas
    .map(
      (fila, r) =>
        `<row r="${r + 2}">${tabla.columnas
          .map((_, i) => celda(fila[i] ?? null, `${letraDeColumna(i)}${r + 2}`, 0))
          .join('')}</row>`,
    )
    .join('')
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    `<worksheet xmlns="${ESPACIO_PRINCIPAL}">` +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    `<cols>${columnas}</cols><sheetData>${filaDeEncabezado}${filas}</sheetData></worksheet>`
  )
}

const ESTILOS =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  `<styleSheet xmlns="${ESPACIO_PRINCIPAL}">` +
  '<numFmts count="1"><numFmt numFmtId="164" formatCode="[h]:mm"/></numFmts>' +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>' +
  '</styleSheet>'

/** Nombres de hoja únicos (Excel no admite dos iguales, sin distinguir mayúsculas). */
function nombresUnicos(tablas: readonly TablaDeDatos[]): string[] {
  const usados = new Set<string>()
  return tablas.map((t) => {
    const base = nombreDeHojaExcel(t.nombre)
    let nombre = base
    for (let n = 2; usados.has(nombre.toLowerCase()); n++) {
      const sufijo = ` (${n})`
      nombre = base.slice(0, 31 - sufijo.length) + sufijo
    }
    usados.add(nombre.toLowerCase())
    return nombre
  })
}

/** Genera el .xlsx con una hoja por tabla (al menos una). */
export async function generarLibroDeTablas(tablas: readonly TablaDeDatos[]): Promise<Uint8Array> {
  if (tablas.length === 0) throw new RangeError('Se necesita al menos una tabla para el libro.')
  const nombres = nombresUnicos(tablas)
  const zip = new JSZip()
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      tablas
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
        )
        .join('') +
      '</Types>',
  )
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      `<Relationships xmlns="${ESPACIO_PAQUETE}"><Relationship Id="rId1" Type="${ESPACIO_RELACIONES}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  )
  zip.file(
    'xl/workbook.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      `<workbook xmlns="${ESPACIO_PRINCIPAL}" xmlns:r="${ESPACIO_RELACIONES}"><sheets>` +
      nombres
        .map((n, i) => `<sheet name="${escapar(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join('') +
      '</sheets></workbook>',
  )
  zip.file(
    'xl/_rels/workbook.xml.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      `<Relationships xmlns="${ESPACIO_PAQUETE}">` +
      tablas
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="${ESPACIO_RELACIONES}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
        )
        .join('') +
      `<Relationship Id="rId${tablas.length + 1}" Type="${ESPACIO_RELACIONES}/styles" Target="styles.xml"/>` +
      '</Relationships>',
  )
  zip.file('xl/styles.xml', ESTILOS)
  tablas.forEach((t, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, xmlDeHoja(t)))
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}
