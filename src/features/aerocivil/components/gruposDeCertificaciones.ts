import type { CertificacionArchivada } from '../types'
import { tituloDelMes } from './formato'
import type { GrupoDeArchivos } from './ListaDeArchivados'

/** Certificaciones archivadas → grupos por mes de expedición; `detalle` describe cada una. */
export function gruposDeCertificaciones(
  certificaciones: readonly CertificacionArchivada[],
  detalle: (certificacion: CertificacionArchivada) => string,
): GrupoDeArchivos[] {
  const grupos = new Map<string, GrupoDeArchivos>()
  for (const c of certificaciones) {
    const mes = c.fecha.slice(0, 7)
    const grupo = grupos.get(mes) ?? { titulo: tituloDelMes(mes), archivos: [] }
    grupo.archivos.push({
      clave: c.id,
      etiqueta: 'Certificación de horas',
      detalle: detalle(c),
      nombre: c.nombre,
      ruta: c.ruta,
    })
    grupos.set(mes, grupo)
  }
  return [...grupos.values()]
}
