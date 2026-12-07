/**
 * npm run e2e:limpiar — la misma limpieza del cierre, para usarla si una corrida se cortó (por
 * ejemplo, se cerró la consola). Sin corrida registrada borra solo lo que lleva marca.
 * Se ejecuta con Node directamente (Node 22.18+ entiende TypeScript sin compilar).
 */
import {
  conectarComoAdmin,
  contarRestos,
  desconectar,
  limpiarDatosE2E,
} from './apoyo/baseDeDatos.ts'
import { cerrarCorrida, hayCorridaRegistrada } from './apoyo/corrida.ts'
import { leerEntorno } from './apoyo/entorno.ts'
import { textoDeLimpieza } from './apoyo/informeDeLimpieza.ts'

const conMes = hayCorridaRegistrada()
const c = await conectarComoAdmin(leerEntorno())
try {
  const resumen = await limpiarDatosE2E(c, { conMes })
  const restos = await contarRestos(c)
  console.log(
    textoDeLimpieza(
      conMes
        ? 'Limpieza de la corrida registrada (incluye el mes de trabajo)'
        : 'Limpieza de lo que lleva marca (no hay corrida registrada)',
      resumen,
      restos,
    ),
  )
  if (Object.values(restos).every((n) => n === 0)) cerrarCorrida()
} finally {
  await desconectar(c)
}
