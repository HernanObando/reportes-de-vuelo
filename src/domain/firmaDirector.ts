/**
 * Firma del Director de operaciones (Fase 9.3c, ADR-0022): reglas puras para preparar la imagen
 * de la firma (fondo blanco a transparente, sin márgenes), validarla y ubicarla en los
 * documentos, y los tipos del registro de documentos firmados.
 *
 * Sin E/S: la lectura del archivo, el canvas y el PNG están en src/lib/imagenes.
 */

// --- Archivo que sube el director ------------------------------------------------------------

/** Tipos de imagen que se aceptan al subir la firma. */
export const TIPOS_DE_IMAGEN_DE_FIRMA: readonly string[] = ['image/png', 'image/jpeg']

/** Tamaño máximo del archivo de la firma (2 MB), el mismo límite del bucket «firmas». */
export const TAMANO_MAXIMO_DE_FIRMA = 2 * 1024 * 1024

/** Error del archivo elegido para la firma, o null si se puede usar. */
export function errorDelArchivoDeFirma(archivo: { tipo: string; tamano: number }): string | null {
  if (!TIPOS_DE_IMAGEN_DE_FIRMA.includes(archivo.tipo)) {
    return 'La firma debe ser una imagen PNG o JPG.'
  }
  if (archivo.tamano <= 0) return 'El archivo de la firma está vacío.'
  if (archivo.tamano > TAMANO_MAXIMO_DE_FIRMA) return 'La imagen de la firma pesa más de 2 MB.'
  return null
}

/** Largo máximo del nombre del director (cabe en la línea de firma de las cartas y libros). */
export const LARGO_MAXIMO_DEL_NOMBRE = 120

/** Error del nombre del director, o null si es válido. */
export function errorDelNombreDelDirector(nombre: string): string | null {
  const limpio = nombre.trim()
  if (!limpio) return 'Escribe el nombre del Director de operaciones.'
  if (limpio.length > LARGO_MAXIMO_DEL_NOMBRE) {
    return `El nombre no puede pasar de ${LARGO_MAXIMO_DEL_NOMBRE} caracteres.`
  }
  return null
}

// --- Procesamiento de la imagen --------------------------------------------------------------

/** Píxeles RGBA de una imagen (4 bytes por píxel, fila por fila), como ImageData. */
export interface Pixeles {
  datos: Uint8ClampedArray
  ancho: number
  alto: number
}

/**
 * Un píxel cuyo canal más oscuro llega a este valor (0–255) se considera fondo blanco o casi
 * blanco y queda transparente.
 */
export const UMBRAL_DE_BLANCO = 225

/**
 * Franja por debajo del umbral en la que el píxel queda semitransparente: los bordes suaves del
 * trazo (antialias) no dejan un halo blanco.
 */
export const FRANJA_DE_SUAVIZADO = 40

/** Copia de la imagen con el fondo blanco o casi blanco transparente. */
export function quitarFondoBlanco(
  imagen: Pixeles,
  umbral = UMBRAL_DE_BLANCO,
  franja = FRANJA_DE_SUAVIZADO,
): Pixeles {
  const datos = new Uint8ClampedArray(imagen.datos)
  for (let i = 0; i < datos.length; i += 4) {
    const oscuro = Math.min(datos[i], datos[i + 1], datos[i + 2])
    if (oscuro >= umbral) {
      datos[i + 3] = 0
    } else if (oscuro > umbral - franja) {
      datos[i + 3] = Math.round((datos[i + 3] * (umbral - oscuro)) / franja)
    }
  }
  return { datos, ancho: imagen.ancho, alto: imagen.alto }
}

export interface Rectangulo {
  x: number
  y: number
  ancho: number
  alto: number
}

/** Rectángulo mínimo que contiene los píxeles visibles (alfa > 0), o null si no hay trazo. */
export function limitesDelTrazo(imagen: Pixeles): Rectangulo | null {
  let x1 = imagen.ancho
  let y1 = imagen.alto
  let x2 = -1
  let y2 = -1
  for (let y = 0; y < imagen.alto; y++) {
    for (let x = 0; x < imagen.ancho; x++) {
      if (imagen.datos[(y * imagen.ancho + x) * 4 + 3] === 0) continue
      if (x < x1) x1 = x
      if (x > x2) x2 = x
      if (y < y1) y1 = y
      if (y > y2) y2 = y
    }
  }
  if (x2 < 0) return null
  return { x: x1, y: y1, ancho: x2 - x1 + 1, alto: y2 - y1 + 1 }
}

/** Copia del rectángulo indicado, ampliado `margen` píxeles por lado sin salirse de la imagen. */
export function recortar(imagen: Pixeles, caja: Rectangulo, margen = 0): Pixeles {
  const x = Math.max(0, caja.x - margen)
  const y = Math.max(0, caja.y - margen)
  const ancho = Math.min(imagen.ancho, caja.x + caja.ancho + margen) - x
  const alto = Math.min(imagen.alto, caja.y + caja.alto + margen) - y
  const datos = new Uint8ClampedArray(ancho * alto * 4)
  for (let fila = 0; fila < alto; fila++) {
    const inicio = ((y + fila) * imagen.ancho + x) * 4
    datos.set(imagen.datos.subarray(inicio, inicio + ancho * 4), fila * ancho * 4)
  }
  return { datos, ancho, alto }
}

/** Margen transparente que queda alrededor del trazo después de recortar. */
export const MARGEN_DEL_RECORTE = 2

/**
 * Firma lista para guardar: fondo blanco transparente y sin márgenes vacíos. null si la imagen
 * no tiene trazo (toda blanca o transparente).
 */
export function procesarFirma(imagen: Pixeles): Pixeles | null {
  const transparente = quitarFondoBlanco(imagen)
  const caja = limitesDelTrazo(transparente)
  return caja ? recortar(transparente, caja, MARGEN_DEL_RECORTE) : null
}

export interface Tamano {
  ancho: number
  alto: number
}

/** Tamaño máximo (en píxeles) con que se guarda la firma: de sobra para imprimirla. */
export const TAMANO_MAXIMO_EN_PIXELES: Tamano = { ancho: 1200, alto: 600 }

/**
 * Tamaño entero, sin agrandar, que cabe en `maximo` conservando la proporción (para reducir la
 * imagen antes de procesarla y guardarla).
 */
export function tamanoReducido(tamano: Tamano, maximo: Tamano = TAMANO_MAXIMO_EN_PIXELES): Tamano {
  const escala = Math.min(1, maximo.ancho / tamano.ancho, maximo.alto / tamano.alto)
  return {
    ancho: Math.max(1, Math.round(tamano.ancho * escala)),
    alto: Math.max(1, Math.round(tamano.alto * escala)),
  }
}

/** Tamaño que cabe en `caja` conservando la proporción (puede agrandar o achicar). */
export function encajar(tamano: Tamano, caja: Tamano): Tamano {
  const escala = Math.min(caja.ancho / tamano.ancho, caja.alto / tamano.alto)
  return { ancho: tamano.ancho * escala, alto: tamano.alto * escala }
}

// --- Ubicación de la firma en las hojas de Excel ---------------------------------------------

/** Alto máximo de la firma sobre la línea de los libros de Excel (puntos). */
export const ALTO_DE_FIRMA_EN_HOJA = 40

/** Parte del ancho de la línea de firma que puede ocupar la imagen. */
export const PROPORCION_DEL_ANCHO_EN_HOJA = 0.8

/**
 * Altura, dentro de la fila de la línea, donde termina la firma (desde arriba): los guiones van
 * abajo en la celda y la firma los toca un poco, como una firma a mano.
 */
export const PIE_DE_FIRMA_EN_LA_LINEA = 0.8

export interface EntradaDeUbicacion {
  /** Ancho en puntos de cada columna de la línea de firma (celdas combinadas), en orden. */
  anchos: readonly number[]
  /** Alto en puntos de la fila de la línea de firma. */
  altoDeLaLinea: number
  /** Alto en puntos de las filas de arriba, empezando por la inmediata anterior. */
  altosArriba: readonly number[]
  /** Tamaño de la imagen (cualquier unidad: solo cuenta la proporción). */
  imagen: Tamano
  altoMaximo?: number
}

/**
 * Esquina y tamaño de la firma sobre la línea: centrada en el ancho de la línea y con el pie
 * sobre los guiones. `columna` es la columna desde la primera de la línea (0, 1…), `filasArriba`
 * cuántas filas arriba de la línea empieza (0: en la misma fila) y `dx`/`dy` el desplazamiento
 * dentro de esa celda; todo en puntos.
 */
export function ubicarFirmaEnHoja(entrada: EntradaDeUbicacion): {
  columna: number
  dx: number
  filasArriba: number
  dy: number
  tamano: Tamano
} {
  const anchoTotal = entrada.anchos.reduce((s, a) => s + a, 0)
  const tamano = encajar(entrada.imagen, {
    ancho: anchoTotal * PROPORCION_DEL_ANCHO_EN_HOJA,
    alto: entrada.altoMaximo ?? ALTO_DE_FIRMA_EN_HOJA,
  })

  let x = (anchoTotal - tamano.ancho) / 2
  let columna = 0
  while (columna < entrada.anchos.length - 1 && x >= entrada.anchos[columna]) {
    x -= entrada.anchos[columna]
    columna++
  }

  // Arriba de la fila de la línea el desplazamiento es negativo: se sube fila por fila.
  let y = entrada.altoDeLaLinea * PIE_DE_FIRMA_EN_LA_LINEA - tamano.alto
  let filasArriba = 0
  while (y < 0 && filasArriba < entrada.altosArriba.length) {
    y += entrada.altosArriba[filasArriba]
    filasArriba++
  }
  return { columna, dx: x, filasArriba, dy: Math.max(0, y), tamano }
}

// --- Registro de documentos firmados ---------------------------------------------------------

/** Documentos que salen con la firma (columna documentos_firmados.tipo). */
export type TipoDeDocumentoFirmado =
  | 'certificacion_horas'
  | 'estadistica_mensual'
  | 'horas_pilotos'
  | 'programacion_cumplida'
  | 'programacion_programada'

export const ETIQUETA_DEL_DOCUMENTO_FIRMADO: Record<TipoDeDocumentoFirmado, string> = {
  certificacion_horas: 'Certificación de horas',
  estadistica_mensual: 'Carta de estadística mensual',
  horas_pilotos: 'Horas diarias, quincenales y mensuales de pilotos',
  programacion_cumplida: 'Programación de pilotos cumplida',
  programacion_programada: 'Programación de pilotos programada',
}

export type FormatoDeDocumentoFirmado = 'pdf' | 'excel'

export const ETIQUETA_DEL_FORMATO: Record<FormatoDeDocumentoFirmado, string> = {
  pdf: 'PDF',
  excel: 'Excel',
}

/** Tipo del registro de un libro de la Aerocivil firmado (el de control no lleva firma). */
export function tipoDelLibroFirmado(
  libro: 'horas' | 'cumplida' | 'programada',
): TipoDeDocumentoFirmado {
  if (libro === 'horas') return 'horas_pilotos'
  return libro === 'cumplida' ? 'programacion_cumplida' : 'programacion_programada'
}

/** Texto «para quién» de los libros y la estadística, que no son de un tripulante. */
export const PARA_LA_AEROCIVIL = 'Aerocivil'

/** Primer y último día del mes "AAAA-MM" (periodo del registro de un documento mensual). */
export function periodoDelMes(anioMes: string): { desde: string; hasta: string } {
  const [anio, mes] = anioMes.split('-').map(Number)
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate()
  return { desde: `${anioMes}-01`, hasta: `${anioMes}-${String(ultimo).padStart(2, '0')}` }
}
