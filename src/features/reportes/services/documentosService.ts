/**
 * Documentos de Dirección (Fase 9.2b): la tabla adjuntos con el vuelo, el servicio, el
 * certificado, la sesión de simulador o el vuelo externo (Fase 9.3b) de cada archivo. Solo
 * lectura; qué filas y archivos se ven lo decide la base (RLS).
 */
import type { OrigenDeDocumento } from '@/domain/documentos'
import { supabase } from '@/lib/supabase'
import type { DatosDeDocumentos, Documento } from '../types'
import { leerTodas } from './lecturas'

interface FilaAdjunto {
  id: string
  vuelo_id: string | null
  servicio_id: string | null
  certificado_id: string | null
  sesion_simulador_id: string | null
  vuelo_externo_id: string | null
  bucket: string
  ruta: string
  nombre_archivo: string
  tamano_bytes: number | null
}

type Duenos = Pick<Documento, 'origen' | 'fecha' | 'aeronaveId' | 'tripulanteIds' | 'detalle'>

async function leerDuenos(): Promise<Record<OrigenDeDocumento, Map<string, Duenos>>> {
  const [vuelos, servicios, certificados, sesiones, externos] = await Promise.all([
    leerTodas((desde, hasta) =>
      supabase
        .from('vuelos')
        .select('id, fecha, aeronave_id, piloto_id, copiloto_id, origen, destino')
        .order('id')
        .range(desde, hasta),
    ),
    leerTodas((desde, hasta) =>
      supabase
        .from('servicios_mantenimiento')
        .select('id, aeronave_id, fecha, tipo')
        .order('id')
        .range(desde, hasta),
    ),
    leerTodas((desde, hasta) =>
      supabase
        .from('tripulante_certificados')
        .select('id, tripulante_id, tipo, fecha, nombre_curso')
        .order('id')
        .range(desde, hasta),
    ),
    leerTodas((desde, hasta) =>
      supabase
        .from('sesiones_simulador')
        .select('id, tripulante_id, fecha, equipo')
        .order('id')
        .range(desde, hasta),
    ),
    leerTodas((desde, hasta) =>
      supabase
        .from('vuelos_externos')
        .select('id, tripulante_id, fecha, matricula, origen, destino, compania')
        .order('id')
        .range(desde, hasta),
    ),
  ])
  return {
    vuelo: new Map(
      vuelos.map((v) => [
        v.id,
        {
          origen: 'vuelo',
          fecha: v.fecha,
          aeronaveId: v.aeronave_id,
          tripulanteIds: v.copiloto_id ? [v.piloto_id, v.copiloto_id] : [v.piloto_id],
          detalle: { clase: 'vuelo', origen: v.origen, destino: v.destino },
        },
      ]),
    ),
    mantenimiento: new Map(
      servicios.map((s) => [
        s.id,
        {
          origen: 'mantenimiento',
          fecha: s.fecha,
          aeronaveId: s.aeronave_id,
          tripulanteIds: [],
          detalle: { clase: 'mantenimiento', tipo: s.tipo },
        },
      ]),
    ),
    certificado: new Map(
      certificados.map((c) => [
        c.id,
        {
          origen: 'certificado',
          fecha: c.fecha,
          aeronaveId: null,
          tripulanteIds: [c.tripulante_id],
          detalle: { clase: 'certificado', tipo: c.tipo, nombreCurso: c.nombre_curso },
        },
      ]),
    ),
    simulador: new Map(
      sesiones.map((s) => [
        s.id,
        {
          origen: 'simulador',
          fecha: s.fecha,
          aeronaveId: null,
          tripulanteIds: [s.tripulante_id],
          detalle: { clase: 'simulador', equipo: s.equipo },
        },
      ]),
    ),
    externo: new Map(
      externos.map((e) => [
        e.id,
        {
          origen: 'externo',
          fecha: e.fecha,
          aeronaveId: null,
          tripulanteIds: [e.tripulante_id],
          detalle: {
            clase: 'externo',
            origen: e.origen,
            destino: e.destino,
            matricula: e.matricula,
            compania: e.compania,
          },
        },
      ]),
    ),
  }
}

function duenoDe(
  a: FilaAdjunto,
  duenos: Record<OrigenDeDocumento, Map<string, Duenos>>,
): Duenos | undefined {
  if (a.vuelo_id) return duenos.vuelo.get(a.vuelo_id)
  if (a.servicio_id) return duenos.mantenimiento.get(a.servicio_id)
  if (a.certificado_id) return duenos.certificado.get(a.certificado_id)
  if (a.sesion_simulador_id) return duenos.simulador.get(a.sesion_simulador_id)
  if (a.vuelo_externo_id) return duenos.externo.get(a.vuelo_externo_id)
  return undefined
}

export async function consultarDocumentos(): Promise<DatosDeDocumentos> {
  const [adjuntos, duenos, aeronaves, directorio] = await Promise.all([
    leerTodas<FilaAdjunto>((desde, hasta) =>
      supabase
        .from('adjuntos')
        .select(
          'id, vuelo_id, servicio_id, certificado_id, sesion_simulador_id, vuelo_externo_id, bucket, ruta, nombre_archivo, tamano_bytes',
        )
        .order('id')
        .range(desde, hasta),
    ),
    leerDuenos(),
    leerTodas((desde, hasta) =>
      supabase.from('aeronaves').select('id, matricula').order('matricula').range(desde, hasta),
    ),
    leerTodas((desde, hasta) =>
      supabase
        .from('tripulantes_directorio')
        .select('id, nombre')
        .order('nombre')
        .range(desde, hasta),
    ),
  ])

  const documentos: Documento[] = []
  for (const a of adjuntos) {
    const dueno = duenoDe(a, duenos)
    if (!dueno) continue
    documentos.push({
      ...dueno,
      id: a.id,
      bucket: a.bucket,
      ruta: a.ruta,
      nombreArchivo: a.nombre_archivo,
      tamanoBytes: a.tamano_bytes,
    })
  }
  return {
    documentos,
    aeronaves,
    tripulantes: directorio.flatMap((t) =>
      t.id && t.nombre ? [{ id: t.id, nombre: t.nombre }] : [],
    ),
  }
}
