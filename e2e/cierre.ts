/**
 * Cierre global de Playwright: corre al final aunque fallen pruebas. Borra los datos de la corrida,
 * comprueba (solo lectura) que no quedó nada, cierra el registro de la corrida y borra las sesiones
 * guardadas del navegador (contienen los tokens de las cuentas de prueba).
 */
import { rmSync } from 'node:fs'
import {
  conectarComoAdmin,
  contarRestos,
  desconectar,
  limpiarDatosE2E,
} from './apoyo/baseDeDatos.ts'
import { cerrarCorrida, hayCorridaRegistrada } from './apoyo/corrida.ts'
import { leerEntorno } from './apoyo/entorno.ts'
import { limpiarFirmaE2E, restosDeFirma } from './apoyo/firmaE2E.ts'
import { guardarTextoDeLimpieza, textoDeLimpieza } from './apoyo/informeDeLimpieza.ts'
import { CARPETA_SESIONES } from './apoyo/sesiones.ts'

export default async function cierre(): Promise<void> {
  rmSync(CARPETA_SESIONES, { recursive: true, force: true })
  const entorno = leerEntorno()
  const c = await conectarComoAdmin(entorno)
  try {
    const resumen = await limpiarDatosE2E(c, { conMes: hayCorridaRegistrada() })
    await limpiarFirmaE2E(entorno, resumen)
    const restos = { ...(await contarRestos(c)), ...restosDeFirma() }
    const texto = textoDeLimpieza('Al terminar: limpieza de la corrida', resumen, restos)
    guardarTextoDeLimpieza(texto, true)
    console.log(texto)
    if (Object.values(restos).every((n) => n === 0)) cerrarCorrida()
    else {
      console.log(
        'El registro de la corrida se conserva: la próxima corrida o «npm run e2e:limpiar» terminará de limpiar.',
      )
    }
  } finally {
    await desconectar(c)
  }
}
