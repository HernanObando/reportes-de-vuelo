/// <reference types="node" />
/**
 * Firma FICTICIA para pruebas y ejemplos (Fase 9.3c): un garabato dibujado por código sobre fondo
 * blanco, en PNG. Nunca se usa una firma real en el repositorio (repositorio público).
 * Solo para pruebas (Vitest y E2E) y para los ejemplos de salida-pruebas/.
 */
import { deflateSync } from 'node:zlib'

/** Nombre ficticio del director para pruebas y ejemplos. */
export const NOMBRE_FICTICIO_DEL_DIRECTOR = 'E2E-Director Ficticio'

const TABLA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const b of bytes) c = TABLA_CRC[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function bloque(tipo: string, datos: Uint8Array): Uint8Array {
  const salida = new Uint8Array(12 + datos.length)
  const vista = new DataView(salida.buffer)
  vista.setUint32(0, datos.length)
  salida.set(new TextEncoder().encode(tipo), 4)
  salida.set(datos, 8)
  vista.setUint32(8 + datos.length, crc32(salida.subarray(4, 8 + datos.length)))
  return salida
}

/** PNG RGBA de 8 bits a partir de sus píxeles. */
export function codificarPng(datos: Uint8ClampedArray, ancho: number, alto: number): Uint8Array {
  const cabecera = new Uint8Array(13)
  const v = new DataView(cabecera.buffer)
  v.setUint32(0, ancho)
  v.setUint32(4, alto)
  cabecera.set([8, 6, 0, 0, 0], 8)
  const filas = new Uint8Array(alto * (ancho * 4 + 1))
  for (let y = 0; y < alto; y++) {
    filas.set(datos.subarray(y * ancho * 4, (y + 1) * ancho * 4), y * (ancho * 4 + 1) + 1)
  }
  const partes = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    bloque('IHDR', cabecera),
    bloque('IDAT', new Uint8Array(deflateSync(filas))),
    bloque('IEND', new Uint8Array()),
  ]
  const salida = new Uint8Array(partes.reduce((s, p) => s + p.length, 0))
  let i = 0
  for (const p of partes) {
    salida.set(p, i)
    i += p.length
  }
  return salida
}

/** Píxeles de la firma ficticia: garabato azul oscuro sobre fondo blanco opaco. */
export function pixelesDeFirmaFicticia(ancho = 360, alto = 120): Uint8ClampedArray {
  const datos = new Uint8ClampedArray(ancho * alto * 4).fill(255)
  const punto = (cx: number, cy: number) => {
    for (let y = Math.floor(cy - 2); y <= cy + 2; y++) {
      for (let x = Math.floor(cx - 2); x <= cx + 2; x++) {
        if (x < 0 || y < 0 || x >= ancho || y >= alto) continue
        if ((x - cx) ** 2 + (y - cy) ** 2 > 4) continue
        datos.set([20, 30, 110, 255], (y * ancho + x) * 4)
      }
    }
  }
  for (let t = 0; t <= 1; t += 0.0005) {
    const x = ancho * (0.1 + 0.8 * t)
    const y = alto * (0.5 + 0.28 * Math.sin(t * Math.PI * 7) * (1 - 0.5 * t))
    punto(x, y)
  }
  // Rúbrica: una línea un poco inclinada debajo.
  for (let t = 0; t <= 1; t += 0.001) punto(ancho * (0.2 + 0.65 * t), alto * (0.85 - 0.08 * t))
  return datos
}

/** PNG de la firma ficticia (con fondo blanco, como una foto o un escaneo). */
export function pngDeFirmaFicticia(ancho = 360, alto = 120): Uint8Array {
  return codificarPng(pixelesDeFirmaFicticia(ancho, alto), ancho, alto)
}
