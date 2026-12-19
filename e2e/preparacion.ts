/**
 * Preparación global de Playwright (antes de todas las pruebas):
 * 1. Lee las variables (sin imprimir valores) y entra como admin por la API.
 * 2. Si hay una corrida anterior registrada (se cortó), la limpia completa; si no, limpia solo lo
 *    que lleva marca.
 * 3. Comprueba que el mes de trabajo (2031-03) está vacío. Si no lo está, NO arranca.
 * 4. Registra la corrida y crea los datos base. Si algo falla aquí, limpia y se detiene.
 */
import { rmSync } from 'node:fs'
import {
  conectarComoAdmin,
  contenidoDelMes,
  desconectar,
  limpiarDatosE2E,
  mesVacio,
  prepararDatosBase,
} from './apoyo/baseDeDatos.ts'
import { MES_E2E } from './apoyo/constantes.ts'
import { ARCHIVO_CONSOLA, hayCorridaRegistrada, registrarCorrida } from './apoyo/corrida.ts'
import { leerEntorno } from './apoyo/entorno.ts'
import { limpiarFirmaE2E } from './apoyo/firmaE2E.ts'
import { guardarTextoDeLimpieza, textoDeLimpieza } from './apoyo/informeDeLimpieza.ts'

export default async function preparacion(): Promise<void> {
  rmSync(ARCHIVO_CONSOLA, { force: true })
  const entorno = leerEntorno()
  const c = await conectarComoAdmin(entorno)
  try {
    const anterior = hayCorridaRegistrada()
    const previa = await limpiarDatosE2E(c, { conMes: anterior })
    await limpiarFirmaE2E(entorno, previa)
    const texto = textoDeLimpieza(
      anterior
        ? 'Antes de empezar: limpieza de una corrida anterior que no terminó'
        : 'Antes de empezar: restos con marca',
      previa,
      null,
    )
    guardarTextoDeLimpieza(texto)
    console.log(texto)

    const mes = await contenidoDelMes(c)
    if (!mesVacio(mes)) {
      throw new Error(
        `El mes de trabajo ${MES_E2E} no está vacío (vuelos: ${mes.vuelos}, programación: ` +
          `${mes.programacion}, horas importadas: ${mes.horasImportadas}, reportes: ${mes.reportes}). ` +
          'La prueba no arranca para no tocar datos que no creó. Revisa ese mes antes de seguir.',
      )
    }

    registrarCorrida()
    try {
      await prepararDatosBase(c)
    } catch (error) {
      const r = await limpiarDatosE2E(c, { conMes: true })
      await limpiarFirmaE2E(entorno, r)
      console.log(textoDeLimpieza('Limpieza tras fallar la preparación', r, null))
      throw error
    }
  } finally {
    await desconectar(c)
  }
}
