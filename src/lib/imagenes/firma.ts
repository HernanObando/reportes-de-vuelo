/**
 * Imagen de la firma del Director de operaciones en el navegador (Fase 9.3c, ADR-0022): lee el
 * PNG o JPG que sube el director, lo reduce, vuelve transparente el fondo blanco, recorta los
 * márgenes vacíos (reglas puras de src/domain/firmaDirector.ts) y lo entrega como PNG.
 * Usa createImageBitmap y canvas (no hay en las pruebas con jsdom: lo cubren las pruebas E2E).
 */
import { procesarFirma, tamanoReducido, type Pixeles, type Tamano } from '@/domain/firmaDirector'

/** La imagen no se pudo leer o no tiene trazo. Mensaje en español para el usuario. */
export class ErrorDeImagen extends Error {
  constructor(mensaje: string) {
    super(mensaje)
    this.name = 'ErrorDeImagen'
  }
}

export interface FirmaProcesada {
  png: Blob
  ancho: number
  alto: number
}

function lienzo(tamano: Tamano): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  canvas.width = tamano.ancho
  canvas.height = tamano.alto
  const contexto = canvas.getContext('2d')
  if (!contexto) throw new ErrorDeImagen('Este navegador no puede procesar imágenes.')
  return contexto
}

function aPng(contexto: CanvasRenderingContext2D): Promise<Blob> {
  return new Promise((resolver, rechazar) =>
    contexto.canvas.toBlob(
      (blob) => (blob ? resolver(blob) : rechazar(new ErrorDeImagen('No se pudo crear el PNG.'))),
      'image/png',
    ),
  )
}

/** Prepara la firma para guardarla: fondo transparente, sin márgenes y en PNG. */
export async function prepararFirma(archivo: Blob): Promise<FirmaProcesada> {
  let mapa: ImageBitmap
  try {
    mapa = await createImageBitmap(archivo)
  } catch {
    throw new ErrorDeImagen('No se pudo leer la imagen. Usa un archivo PNG o JPG.')
  }
  const tamano = tamanoReducido({ ancho: mapa.width, alto: mapa.height })
  const original = lienzo(tamano)
  original.drawImage(mapa, 0, 0, tamano.ancho, tamano.alto)
  mapa.close()
  const datos = original.getImageData(0, 0, tamano.ancho, tamano.alto)
  const firma = procesarFirma({ datos: datos.data, ancho: datos.width, alto: datos.height })
  if (!firma) {
    throw new ErrorDeImagen('La imagen está en blanco: no se encontró el trazo de la firma.')
  }
  const resultado = lienzo(firma)
  resultado.putImageData(aImageData(firma), 0, 0)
  return { png: await aPng(resultado), ancho: firma.ancho, alto: firma.alto }
}

function aImageData(p: Pixeles): ImageData {
  const copia = new Uint8ClampedArray(p.ancho * p.alto * 4)
  copia.set(p.datos)
  return new ImageData(copia, p.ancho, p.alto)
}
