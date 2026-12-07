/** Sesiones del navegador guardadas por rol (carpeta ignorada por git; el cierre la borra). */
import { join } from 'node:path'
import { RAIZ, type Rol } from './entorno.ts'

export const CARPETA_SESIONES = join(RAIZ, 'e2e', '.sesiones')

export const archivoDeSesion = (rol: Rol) => join(CARPETA_SESIONES, `${rol}.json`)
