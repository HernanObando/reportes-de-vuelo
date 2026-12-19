/**
 * Firma FICTICIA del director en la prueba E2E (Fase 9.3c, ADR-0022). La prueba solo sube la firma
 * ficticia si NO había ninguna firma cargada (nunca reemplaza una firma que no creó) y solo escribe
 * el nombre ficticio si el nombre estaba vacío. Antes de subirla deja una marca local
 * (e2e/.generado/firma-e2e.json, ignorada por git) y, al guardarla, anota su ruta. La limpieza:
 * - borra del bucket solo la imagen de esa ruta (la que subió la prueba);
 * - quita la ruta de la configuración solo si sigue siendo esa;
 * - devuelve el nombre al valor anterior solo si sigue siendo el ficticio.
 * La imagen de la firma solo la puede tocar el Director de operaciones con la contraseña reciente:
 * por eso se usa la cuenta director de la prueba (entrar con la contraseña la confirma).
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { conectarComo, desconectar, type ResumenLimpieza } from './baseDeDatos.ts'
import { NOMBRE_DIRECTOR_E2E } from './constantes.ts'
import { CARPETA_GENERADO } from './corrida.ts'
import type { Entorno } from './entorno.ts'

const ARCHIVO = join(CARPETA_GENERADO, 'firma-e2e.json')
const BUCKET_FIRMAS = 'firmas'

export interface MarcaDeFirma {
  /** Ruta de la firma ficticia en el bucket; null mientras la prueba no confirma que la guardó. */
  ruta: string | null
  /** true si la prueba escribió el nombre ficticio (el nombre estaba vacío). */
  nombreCambiado: boolean
  /** Nombre que había antes (para devolverlo). */
  nombreAnterior: string | null
}

export function leerMarcaDeFirma(): MarcaDeFirma | null {
  if (!existsSync(ARCHIVO)) return null
  return JSON.parse(readFileSync(ARCHIVO, 'utf8')) as MarcaDeFirma
}

export function guardarMarcaDeFirma(marca: MarcaDeFirma): void {
  mkdirSync(CARPETA_GENERADO, { recursive: true })
  writeFileSync(ARCHIVO, JSON.stringify(marca, null, 2))
}

export function borrarMarcaDeFirma(): void {
  rmSync(ARCHIVO, { force: true })
}

/**
 * Deshace lo que dejó la prueba de la firma (si la marca existe). Lo que no puede comprobar que
 * creó la prueba lo deja y lo anota en `protegido` (la marca se conserva para revisarlo a mano).
 */
export async function limpiarFirmaE2E(entorno: Entorno, resumen: ResumenLimpieza): Promise<void> {
  const marca = leerMarcaDeFirma()
  if (!marca) return
  const c = await conectarComo(entorno, 'director')
  try {
    const { data, error } = await c
      .from('compania')
      .select('id, firma_ruta, director_operaciones')
      .maybeSingle()
    if (error) throw new Error(`No se pudo leer la configuración: ${error.message}`)
    let pendiente = false
    if (marca.ruta) {
      if (data && data.firma_ruta === marca.ruta) {
        const r = await c
          .from('compania')
          // El dueño y la fecha los quita la base (disparador de compania).
          .update({ firma_ruta: null })
          .eq('id', data.id)
        if (r.error) throw new Error(`No se pudo quitar la firma ficticia: ${r.error.message}`)
      }
      const borrado = await c.storage.from(BUCKET_FIRMAS).remove([marca.ruta])
      if (borrado.error) {
        resumen.archivosSinBorrar.push(`${BUCKET_FIRMAS}/${marca.ruta} (${borrado.error.message})`)
        pendiente = true
      } else {
        resumen.borrado['firma ficticia E2E'] = borrado.data?.length ?? 0
      }
    } else if (data?.firma_ruta) {
      // La prueba iba a subir la firma pero no alcanzó a anotar la ruta: no se sabe si la firma
      // cargada es la ficticia, así que no se toca.
      resumen.protegido.push(
        'firma del director: la prueba no confirmó la ruta de la firma ficticia; revisa ' +
          'Configuración con la cuenta director y bórrala a mano si es la ficticia',
      )
      pendiente = true
    }
    if (marca.nombreCambiado && data && data.director_operaciones === NOMBRE_DIRECTOR_E2E) {
      const r = await c
        .from('compania')
        .update({ director_operaciones: marca.nombreAnterior })
        .eq('id', data.id)
      if (r.error) throw new Error(`No se pudo devolver el nombre del director: ${r.error.message}`)
      resumen.borrado['nombre ficticio del director (devuelto)'] = 1
    }
    if (!pendiente) borrarMarcaDeFirma()
  } finally {
    await desconectar(c)
  }
}

/** 1 si quedó la marca (algo de la firma ficticia sin limpiar), 0 si no. */
export const restosDeFirma = (): Record<string, number> => ({
  'firma ficticia E2E (marca local)': leerMarcaDeFirma() ? 1 : 0,
})
