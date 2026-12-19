/**
 * Carta de la Dirección de Operaciones en PDF (Fase 7.3, ADR-0012): certificación de horas y
 * estadística del mes. Copia la estructura, la letra y los tamaños de la carta de Word de la
 * compañía (`docs/plantillas/Cartas - cominucados.docx`); las posiciones se midieron en el PDF
 * que Word exporta de esa carta. El texto lo decide `src/domain/cartas.ts`.
 *
 * Letras (decisión de Darío): Carlito (métricas de Calibri) en el cuerpo, la fecha y el pie, y
 * Liberation Sans (métricas de Arial, SIL OFL 1.1) en «Cordialmente,» y la firma, como en Word.
 * La fecha y el pie de Word usan Avenir (no libre): van en Carlito.
 *
 * Las tablas (que la carta de Word no trae) siguen al prototipo (`cartaPDF`): encabezado con
 * fondo gris azulado, bordes finos y filas de 16 pt. Si el cuerpo no cabe en la página, sigue en
 * otra con el mismo pie; el encabezado de una tabla partida se repite.
 */
import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb, type PDFFont } from 'pdf-lib'
import type { BloqueDeCarta, ContenidoDeCarta, TablaDeCarta } from '@/domain/cartas'
import { encajar, type Tamano } from '@/domain/firmaDirector'
import type { Rgb } from './estilosLibro'
import { metricasDe, RASGOS_APAGADOS } from './escritorPdf'
import type { MetricasDeTexto, Variante } from './planDeHoja'

/** Archivos .ttf: cuerpo (Carlito normal y negrita) y firma (Liberation Sans normal y negrita). */
export interface FuentesCarta {
  cuerpo: Uint8Array
  cuerpoNegrita: Uint8Array
  firma: Uint8Array
  firmaNegrita: Uint8Array
}

export const CUERPO: Variante = 0
export const CUERPO_NEGRITA: Variante = 1
export const FIRMA: Variante = 2
export const FIRMA_NEGRITA: Variante = 3

export interface TextoDeCarta {
  texto: string
  x: number
  y: number
  tamano: number
  variante: Variante
  color: Rgb
}

export interface LineaDeCarta {
  x1: number
  y1: number
  x2: number
  y2: number
  grosor: number
  color: Rgb
}

export interface RellenoDeCarta {
  x: number
  y: number
  ancho: number
  alto: number
  color: Rgb
}

/** Imagen de la firma del Director de operaciones (Fase 9.3c): esquina inferior izquierda. */
export interface ImagenDeCarta {
  x: number
  y: number
  ancho: number
  alto: number
}

export interface PaginaDeCarta {
  textos: TextoDeCarta[]
  lineas: LineaDeCarta[]
  rellenos: RellenoDeCarta[]
  imagenes: ImagenDeCarta[]
}

/** Medidas de la carta de Word (puntos; y desde abajo, como en PDF). */
export const MEDIDAS_CARTA = {
  /** A4 (11906 × 16838 twips). */
  ancho: 595.3,
  alto: 841.9,
  /** Márgenes izquierdo y derecho (1134 twips). */
  margen: 56.7,
  /** Línea base más baja del cuerpo (margen inferior de 1985 twips). */
  limiteInferior: 100,
  /** Cuerpo: Calibri 11, interlineado sencillo (13,4 pt); un renglón vacío entre párrafos. */
  tamano: 11,
  interlinea: 13.4,
  /** Lugar y fecha, a la derecha. */
  yFecha: 718.4,
  tamanoFecha: 10.5,
  /** «Señor(es):», 18,8 pt bajo la fecha. */
  yDestinatario: 699.6,
  /** Recuadro del asunto: del margen izquierdo a 507,2 pt, borde de 0,5 pt. */
  asunto: {
    derecha: 507.2,
    /** Tope del recuadro bajo la línea de la ciudad. */
    separacion: 16.4,
    /** Primera línea base bajo el tope y fondo bajo la última línea base. */
    primeraLinea: 12.8,
    fondo: 5.2,
    xEtiqueta: 62.4,
    xTexto: 115.5,
    margenDerecho: 5.4,
    grosor: 0.5,
  },
  /** Saludo, 24 pt bajo el recuadro. */
  saludo: 24,
  /** Firma: «Cordialmente,» y los renglones bajo él (Arial 10,5 y Calibri 11 en negrita). */
  firma: {
    despedida: 39.6,
    linea: 84.6,
    nombre: 12,
    cargo: 12.8,
    compania: 13.4,
    tamano: 10.5,
    /**
     * Imagen de la firma (Fase 9.3c): cabe en el espacio entre «Cordialmente,» y la línea, con
     * el pie 2 pt sobre la línea, centrada en el ancho de los guiones.
     */
    imagen: { altoMaximo: 60, sobreLaLinea: 2 },
  },
  /** Pie: nombre a la izquierda, dirección al centro (más abajo) y web a la derecha. */
  pie: { y: 72.4, yCentro: 66.5, tamano: 9, color: [0x5e / 255, 0x5e / 255, 0x56 / 255] as Rgb },
  /** Nota en letra pequeña, centrada bajo el pie. */
  notaDelPie: { y: 52, tamano: 7.5 },
  /** Tablas (prototipo `cartaPDF`). */
  tabla: {
    tamano: 10,
    alto: 16,
    relleno: 4,
    fondoEncabezado: [0.89, 0.91, 0.95] as Rgb,
    borde: [0.55, 0.58, 0.62] as Rgb,
    grosor: 0.55,
  },
} as const

const NEGRO: Rgb = [0, 0, 0]

/** El espacio no separable se dibuja y se mide como un espacio común. */
const sinNoSeparable = (t: string): string => t.replace(/\u00A0/g, ' ')

/** Divide el texto en renglones que caben en `ancho` (sin partir palabras). */
export function renglones(texto: string, ancho: number, medir: (t: string) => number): string[][] {
  // Solo los espacios comunes separan palabras: el espacio no separable (U+00A0) las une.
  const palabras = texto.split(/[ \t\r\n\f\v]+/).filter(Boolean)
  const lineas: string[][] = []
  let actual: string[] = []
  for (const palabra of palabras) {
    const prueba = [...actual, palabra].join(' ')
    if (actual.length && medir(prueba) > ancho) {
      lineas.push(actual)
      actual = [palabra]
    } else {
      actual.push(palabra)
    }
  }
  if (actual.length) lineas.push(actual)
  return lineas
}

/** Guiones de la línea de firma (como en la carta de Word). */
const LINEA_DE_FIRMA = ' ______________________'

/**
 * Arma las páginas de la carta: qué texto, línea y relleno va dónde. Con `firma` (tamaño de la
 * imagen de la firma; solo cuenta la proporción) agrega la imagen sobre la línea de firma.
 */
export function planDeCarta(
  c: ContenidoDeCarta,
  m: MetricasDeTexto,
  firma?: Tamano,
): PaginaDeCarta[] {
  const M = MEDIDAS_CARTA
  const derecha = M.ancho - M.margen
  const anchoUtil = derecha - M.margen
  const paginas: PaginaDeCarta[] = []
  let pagina!: PaginaDeCarta

  const texto = (
    t: string,
    x: number,
    y: number,
    variante: Variante,
    tamano: number,
    color = NEGRO,
  ) => pagina.textos.push({ texto: sinNoSeparable(t), x, y, tamano, variante, color })

  const nuevaPagina = () => {
    pagina = { textos: [], lineas: [], rellenos: [], imagenes: [] }
    paginas.push(pagina)
    const { pie } = M
    const anchoDe = (t: string) => m.ancho(t, CUERPO, pie.tamano)
    if (c.pie.izquierda) texto(c.pie.izquierda, M.margen, pie.y, CUERPO, pie.tamano, pie.color)
    if (c.pie.centro) {
      const x = (M.ancho - anchoDe(c.pie.centro)) / 2
      texto(c.pie.centro, x, pie.yCentro, CUERPO, pie.tamano, pie.color)
    }
    if (c.pie.derecha) {
      const x = derecha - anchoDe(c.pie.derecha)
      texto(c.pie.derecha, x, pie.y, CUERPO, pie.tamano, pie.color)
    }
    if (c.pie.nota) {
      const { y, tamano } = M.notaDelPie
      const x = (M.ancho - m.ancho(c.pie.nota, CUERPO, tamano)) / 2
      texto(c.pie.nota, x, y, CUERPO, tamano, pie.color)
    }
  }

  /** Línea base del último renglón escrito. En una página nueva, el primero va en yFecha. */
  let cursor: number = M.yFecha
  const siguiente = (separacion: number, alto = 0): number => {
    let y = cursor - separacion
    if (y - alto < M.limiteInferior) {
      nuevaPagina()
      y = M.yFecha
    }
    return y
  }

  const parrafo = (t: string) => {
    const medir = (s: string) => m.ancho(sinNoSeparable(s), CUERPO, M.tamano)
    const lineas = renglones(t, anchoUtil, medir)
    lineas.forEach((palabras, i) => {
      const y = siguiente(i === 0 ? M.interlinea * 2 : M.interlinea)
      cursor = y
      const ultima = i === lineas.length - 1
      if (ultima || palabras.length === 1) {
        texto(palabras.join(' '), M.margen, y, CUERPO, M.tamano)
        return
      }
      // Justificado: el espacio que sobra se reparte entre las palabras.
      const ocupado = palabras.reduce((s, p) => s + medir(p), 0)
      const espacio = (anchoUtil - ocupado) / (palabras.length - 1)
      let x = M.margen
      for (const p of palabras) {
        texto(p, x, y, CUERPO, M.tamano)
        x += medir(p) + espacio
      }
    })
  }

  const tabla = (t: TablaDeCarta) => {
    const T = M.tabla
    const anchos = t.anchos.map((a) => a * anchoUtil)
    const filaDeTabla = (celdas: string[], tope: number, negrita: boolean, encabezado: boolean) => {
      const variante = negrita ? CUERPO_NEGRITA : CUERPO
      if (encabezado) {
        pagina.rellenos.push({
          x: M.margen,
          y: tope - T.alto,
          ancho: anchoUtil,
          alto: T.alto,
          color: T.fondoEncabezado,
        })
      }
      const base =
        tope -
        T.alto +
        (T.alto - m.ascenso(variante, T.tamano) + m.descenso(variante, T.tamano)) / 2
      let x = M.margen
      celdas.forEach((celda, i) => {
        const ancho = m.ancho(celda, variante, T.tamano)
        const xTexto =
          t.alineacion[i] === 'derecha' ? x + anchos[i] - T.relleno - ancho : x + T.relleno
        texto(celda, xTexto, base, variante, T.tamano)
        x += anchos[i]
      })
      // Bordes: arriba, abajo y entre columnas.
      const linea = (x1: number, y1: number, x2: number, y2: number) =>
        pagina.lineas.push({ x1, y1, x2, y2, grosor: T.grosor, color: T.borde })
      linea(M.margen, tope, M.margen + anchoUtil, tope)
      linea(M.margen, tope - T.alto, M.margen + anchoUtil, tope - T.alto)
      let xBorde = M.margen
      for (const a of [0, ...anchos]) {
        xBorde += a
        linea(xBorde, tope, xBorde, tope - T.alto)
      }
    }
    // Un renglón vacío antes de la tabla.
    let tope = siguiente(M.interlinea, T.alto * 2) - m.descenso(CUERPO, M.tamano) - 4
    filaDeTabla(t.encabezados, tope, true, true)
    tope -= T.alto
    t.filas.forEach((fila, i) => {
      if (tope - T.alto < M.limiteInferior) {
        nuevaPagina()
        tope = M.yFecha + M.interlinea
        filaDeTabla(t.encabezados, tope, true, true)
        tope -= T.alto
      }
      filaDeTabla(fila, tope, Boolean(t.ultimaEnNegrita) && i === t.filas.length - 1, false)
      tope -= T.alto
    })
    // El siguiente párrafo queda a renglón y medio del fondo de la tabla.
    cursor = tope + M.interlinea - 4
  }

  const bloque = (b: BloqueDeCarta) => ('parrafo' in b ? parrafo(b.parrafo) : tabla(b.tabla))

  // --- Encabezado: fecha, destinatario, ciudad y asunto ---
  nuevaPagina()
  texto(c.fecha, derecha - m.ancho(c.fecha, CUERPO, M.tamanoFecha), M.yFecha, CUERPO, M.tamanoFecha)
  let y: number = M.yDestinatario
  texto('Señor(es):', M.margen, y, CUERPO, M.tamano)
  for (const linea of c.destinatario) {
    y -= M.interlinea
    texto(linea, M.margen, y, CUERPO, M.tamano)
  }
  if (c.ciudad) {
    y -= M.interlinea * 2
    texto(c.ciudad, M.margen, y, CUERPO, M.tamano)
  }
  const A = M.asunto
  const tope = y - A.separacion
  const medirAsunto = (s: string) => m.ancho(s, CUERPO, M.tamano)
  const lineasDelAsunto = renglones(c.asunto, A.derecha - A.margenDerecho - A.xTexto, medirAsunto)
  texto('ASUNTO:', A.xEtiqueta, tope - A.primeraLinea, CUERPO_NEGRITA, M.tamano)
  lineasDelAsunto.forEach((palabras, i) =>
    texto(palabras.join(' '), A.xTexto, tope - A.primeraLinea - i * M.interlinea, CUERPO, M.tamano),
  )
  const fondo = tope - A.primeraLinea - (lineasDelAsunto.length - 1) * M.interlinea - A.fondo
  const borde = (x1: number, y1: number, x2: number, y2: number) =>
    pagina.lineas.push({ x1, y1, x2, y2, grosor: A.grosor, color: NEGRO })
  borde(M.margen, tope, A.derecha, tope)
  borde(M.margen, fondo, A.derecha, fondo)
  borde(M.margen, tope, M.margen, fondo)
  borde(A.derecha, tope, A.derecha, fondo)

  // --- Cuerpo ---
  cursor = fondo - M.saludo
  texto(c.saludo, M.margen, cursor, CUERPO, M.tamano)
  parrafo(c.saludoCordial)
  for (const b of c.bloques) bloque(b)

  // --- Cierre y firma: si no caben con el texto de atención, pasan juntos a otra página ---
  const F = M.firma
  const altoDeLaFirma = F.despedida + F.linea + F.nombre + F.cargo + F.compania
  const lineasDeAtencion = renglones(c.atencion, anchoUtil, (s) => m.ancho(s, CUERPO, M.tamano))
  const altoDeAtencion = M.interlinea * (lineasDeAtencion.length + 1)
  if (cursor - altoDeAtencion - altoDeLaFirma < M.limiteInferior) {
    nuevaPagina()
    cursor = M.yFecha + M.interlinea * 2
  }
  parrafo(c.atencion)
  let yFirma = cursor - F.despedida
  texto(c.despedida, M.margen, yFirma, FIRMA, F.tamano)
  yFirma -= F.linea
  texto(LINEA_DE_FIRMA, M.margen, yFirma, FIRMA, F.tamano)
  if (firma) {
    const anchoDeLaLinea = m.ancho(LINEA_DE_FIRMA, FIRMA, F.tamano)
    const tamano = encajar(firma, { ancho: anchoDeLaLinea, alto: F.imagen.altoMaximo })
    pagina.imagenes.push({
      x: M.margen + (anchoDeLaLinea - tamano.ancho) / 2,
      y: yFirma + F.imagen.sobreLaLinea,
      ancho: tamano.ancho,
      alto: tamano.alto,
    })
  }
  yFirma -= F.nombre
  if (c.firma.nombre) texto(c.firma.nombre, M.margen, yFirma, FIRMA_NEGRITA, F.tamano)
  yFirma -= F.cargo
  texto(c.firma.cargo, M.margen, yFirma, CUERPO_NEGRITA, M.tamano)
  yFirma -= F.compania
  if (c.firma.compania) texto(c.firma.compania, M.margen, yFirma, CUERPO_NEGRITA, M.tamano)
  return paginas
}

export interface ResultadoCarta {
  datos: Uint8Array
  paginas: PaginaDeCarta[]
}

const aColor = ([r, g, b]: Rgb) => rgb(r, g, b)

/** Genera el PDF de la carta con las letras incrustadas completas (ver ADR-0011). */
export async function generarPdfDeCarta(
  contenido: ContenidoDeCarta,
  opciones: {
    fuentes: FuentesCarta
    titulo: string
    autor?: string
    /** Firma del Director de operaciones (PNG ya procesado, Fase 9.3c); sin ella, como antes. */
    firma?: { png: Uint8Array; ancho: number; alto: number }
  },
): Promise<ResultadoCarta> {
  const { fuentes, firma } = opciones
  const archivos = [fuentes.cuerpo, fuentes.cuerpoNegrita, fuentes.firma, fuentes.firmaNegrita]
  const paginas = planDeCarta(
    contenido,
    metricasDe(archivos.map((b) => fontkit.create(b))),
    firma && { ancho: firma.ancho, alto: firma.alto },
  )
  const doc = await PDFDocument.create()
  const imagenDeFirma = firma ? await doc.embedPng(firma.png) : null
  doc.registerFontkit(fontkit)
  const incrustadas: PDFFont[] = []
  for (const bytes of archivos) {
    incrustadas.push(await doc.embedFont(bytes, { subset: false, features: RASGOS_APAGADOS }))
  }
  for (const p of paginas) {
    const pagina = doc.addPage([MEDIDAS_CARTA.ancho, MEDIDAS_CARTA.alto])
    for (const r of p.rellenos) {
      pagina.drawRectangle({
        x: r.x,
        y: r.y,
        width: r.ancho,
        height: r.alto,
        color: aColor(r.color),
      })
    }
    for (const l of p.lineas) {
      pagina.drawLine({
        start: { x: l.x1, y: l.y1 },
        end: { x: l.x2, y: l.y2 },
        thickness: l.grosor,
        color: aColor(l.color),
      })
    }
    for (const i of p.imagenes) {
      if (imagenDeFirma) {
        pagina.drawImage(imagenDeFirma, { x: i.x, y: i.y, width: i.ancho, height: i.alto })
      }
    }
    for (const t of p.textos) {
      pagina.drawText(t.texto, {
        x: t.x,
        y: t.y,
        size: t.tamano,
        font: incrustadas[t.variante],
        color: aColor(t.color),
      })
    }
  }
  doc.setTitle(opciones.titulo)
  if (opciones.autor) doc.setAuthor(opciones.autor)
  doc.setCreator('Reportes de Vuelo')
  doc.setLanguage('es-CO')
  return { datos: await doc.save(), paginas }
}
