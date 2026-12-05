/**
 * PDF de hojas de un libro .xlsx (Fase 7.2, ADR-0011): abre el libro ya generado, arma el plano
 * de cada hoja y lo dibuja con pdf-lib. La letra es Carlito (SIL OFL 1.1, métricas iguales a
 * Calibri), incrustada completa en las variantes que se usan (normal, negrita, cursiva, negrita
 * cursiva). Prototipo: `XP.make` (con Helvetica).
 *
 * La fuente va completa porque el subconjunto de @pdf-lib/fontkit 1.1.1 deja a Carlito sin la
 * mayoría de sus glifos (pdfjs solo dibuja algunas letras); completa, cada PDF pesa ~1 MB.
 */
import fontkit from '@pdf-lib/fontkit'
import {
  clip,
  endPath,
  PDFDocument,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
  type PDFFont,
  type PDFImage,
} from 'pdf-lib'
import { rangosExternosDe } from './condiciones'
import type { Rgb } from './estilosLibro'
import { LibroLeido, type ImagenDeHoja, type Valor } from './lectorLibro'
import {
  planDeHoja,
  type FormatoPagina,
  type MetricasDeTexto,
  type PaginaPlano,
  type TrabajoDeHoja,
  type Variante,
} from './planDeHoja'

/** Archivos .ttf de la letra: normal, negrita, cursiva y negrita cursiva. */
export interface FuentesPdf {
  normal: Uint8Array
  negrita: Uint8Array
  cursiva: Uint8Array
  negritaCursiva: Uint8Array
}

export interface OpcionesPdf {
  pagina: FormatoPagina
  fuentes: FuentesPdf
  titulo: string
  autor?: string
}

export interface ResultadoPdf {
  datos: Uint8Array
  paginas: number
  /** Planos de cada hoja, en orden (para las pruebas). */
  planos: PaginaPlano[][]
  /** Lo que no se pudo dibujar igual que en Excel (reglas o estilos de tabla desconocidos). */
  avisos: string[]
}

const aColor = ([r, g, b]: Rgb) => rgb(r, g, b)

/**
 * Rasgos tipográficos apagados: Excel no usa ligaduras (p. ej. «ti») ni interletraje. Los mismos
 * se usan al medir y al incrustar, para que el texto mida lo que ocupa.
 */
export const RASGOS_APAGADOS = { liga: false, clig: false, calt: false, dlig: false, kern: false }

type FuenteFontkit = ReturnType<typeof fontkit.create>

/**
 * Medidas del texto con fontkit (la misma librería con la que pdf-lib incrusta la letra): ancho
 * = suma de los avances de los glifos, como `PDFFont.widthOfTextAtSize`; ascenso y descenso del
 * encabezado horizontal de la fuente (en Carlito, iguales a los de Calibri).
 */
export function metricasDe(fuentes: readonly FuenteFontkit[]): MetricasDeTexto {
  const medidas = new Map<string, number>()
  return {
    ancho: (texto, variante, tamano) => {
      const clave = `${variante}|${texto}`
      let unidades = medidas.get(clave)
      if (unidades === undefined) {
        const f = fuentes[variante]
        const avance = f
          .layout(texto, RASGOS_APAGADOS)
          .glyphs.reduce((suma, g) => suma + g.advanceWidth, 0)
        unidades = avance / f.unitsPerEm
        medidas.set(clave, unidades)
      }
      return unidades * tamano
    },
    ascenso: (variante, tamano) =>
      (fuentes[variante].ascent / fuentes[variante].unitsPerEm) * tamano,
    descenso: (variante, tamano) =>
      (Math.abs(fuentes[variante].descent) / fuentes[variante].unitsPerEm) * tamano,
  }
}

function dibujar(
  doc: PDFDocument,
  plano: PaginaPlano,
  fuentes: readonly (PDFFont | undefined)[],
  imagenes: ReadonlyMap<string, PDFImage>,
): void {
  const pagina = doc.addPage([plano.ancho, plano.alto])
  for (const r of plano.rellenos) {
    pagina.drawRectangle({ x: r.x, y: r.y, width: r.ancho, height: r.alto, color: aColor(r.color) })
  }
  for (const im of plano.imagenes) {
    const imagen = imagenes.get(im.ruta)
    if (imagen) pagina.drawImage(imagen, { x: im.x, y: im.y, width: im.ancho, height: im.alto })
  }
  for (const l of plano.lineas) {
    pagina.drawLine({
      start: { x: l.x1, y: l.y1 },
      end: { x: l.x2, y: l.y2 },
      thickness: l.grosor,
      color: aColor(l.color),
      ...(l.guiones ? { dashArray: l.guiones } : {}),
    })
  }
  for (const t of plano.textos) {
    // Cada texto se recorta a su celda (o a las celdas vacías sobre las que sigue).
    pagina.pushOperators(
      pushGraphicsState(),
      rectangle(t.recorte.x, t.recorte.y, t.recorte.ancho, t.recorte.alto),
      clip(),
      endPath(),
    )
    pagina.drawText(t.texto, {
      x: t.x,
      y: t.y,
      size: t.tamano,
      font: fuentes[t.variante],
      color: aColor(t.color),
    })
    pagina.pushOperators(popGraphicsState())
  }
}

/** Genera un PDF con las hojas pedidas del libro, en orden. */
export async function generarPdfDeLibro(
  libro: Uint8Array,
  trabajos: readonly TrabajoDeHoja[],
  opciones: OpcionesPdf,
): Promise<ResultadoPdf> {
  const leido = await LibroLeido.abrir(libro)
  const f = opciones.fuentes
  const archivos = [f.normal, f.negrita, f.cursiva, f.negritaCursiva]
  const metricas = metricasDe(archivos.map((bytes) => fontkit.create(bytes)))
  const planos: PaginaPlano[][] = []
  const avisos = new Set<string>()
  const imagenesUsadas = new Map<string, ImagenDeHoja>()

  // 1. Planos de todas las hojas (sin pdf-lib).
  for (const trabajo of trabajos) {
    const hoja = await leido.hoja(trabajo.hoja)
    const externos = new Map<string, readonly Valor[]>()
    for (const ref of rangosExternosDe(hoja)) {
      if (leido.nombresDeHojas().includes(ref.hoja)) {
        externos.set(ref.clave, await leido.valoresDeRango(ref.hoja, ref.rango))
      }
    }
    const plan = planDeHoja(hoja, leido.estilos, trabajo, opciones.pagina, metricas, externos)
    for (const regla of plan.reglasNoSoportadas) {
      avisos.add(`Hoja «${trabajo.hoja}»: formato condicional no dibujado (${regla}).`)
    }
    for (const estilo of plan.estilosDeTablaDesconocidos) {
      avisos.add(`Hoja «${trabajo.hoja}»: estilo de tabla ${estilo} no disponible.`)
    }
    for (const imagen of hoja.imagenes) {
      if (plan.paginas.some((p) => p.imagenes.some((i) => i.ruta === imagen.ruta))) {
        imagenesUsadas.set(imagen.ruta, imagen)
      }
    }
    planos.push(plan.paginas)
  }

  // 2. PDF: solo las variantes de la letra y las imágenes que se usan.
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  const usadas = new Set(planos.flat().flatMap((p) => p.textos.map((t) => t.variante)))
  const fuentes: (PDFFont | undefined)[] = []
  for (const [variante, bytes] of archivos.entries()) {
    if (!usadas.has(variante as Variante)) continue
    fuentes[variante] = await doc.embedFont(bytes, {
      subset: false,
      features: RASGOS_APAGADOS,
    })
  }
  const imagenes = new Map<string, PDFImage>()
  for (const imagen of imagenesUsadas.values()) {
    imagenes.set(
      imagen.ruta,
      imagen.tipo === 'png' ? await doc.embedPng(imagen.datos) : await doc.embedJpg(imagen.datos),
    )
  }
  for (const pagina of planos.flat()) dibujar(doc, pagina, fuentes, imagenes)

  doc.setTitle(opciones.titulo)
  if (opciones.autor) doc.setAuthor(opciones.autor)
  doc.setCreator('Reportes de Vuelo')
  doc.setLanguage('es-CO')
  const datos = await doc.save()
  return { datos, paginas: doc.getPageCount(), planos, avisos: [...avisos] }
}
