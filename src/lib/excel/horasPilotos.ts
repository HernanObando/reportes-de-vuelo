/**
 * Libro HORAS DIARIAS QUINCENALES MENSUALES PILOTOS sobre la plantilla de la compañía
 * (Fase 7.1). Prototipo: `fillHoras` y `hrsStyles`.
 *
 * Por hoja de mes: encabezado (revisión, fecha y código de Configuración), mes y días; filas
 * 10–14 con los minutos de cada día y el total (columna AG, fórmula SUM de la plantilla);
 * filas 18–22 con las semanas 1–4 y el nivel de fatiga. Las horas van con formato [h]:mm
 * (para que se vean más de 24 h): se agrega una variante del estilo de cada celda con ese
 * formato. El nivel de fatiga lleva relleno verde, ámbar o rojo. Más de 5 pilotos: hojas
 * extra idénticas ("DICIEMBRE (2)").
 */
import type { EstadoLimite } from '@/domain/limites'
import {
  fraccionDeMinutos,
  gruposDeHoja,
  HOJAS_DE_HORAS,
  nombreDeHojaDelGrupo,
  PILOTOS_POR_HOJA,
  type EncabezadoPlantilla,
  type MesDeHoras,
  type PilotoDeHoras,
} from '@/domain/reportesAerocivil'
import { diasDelMes } from '@/domain/horas'
import { columnaDelDia, llenarFechasDelMes } from './hojaDelMes'
import { LibroExcel, type EstilosExcel, type HojaExcel, type ResultadoLibro } from './libroExcel'

/** Formato de las horas: H:MM sin tope de 24 h. */
export const FORMATO_HORAS = '[h]:mm'

/** Rellenos del nivel de fatiga (verde, ámbar y rojo de Excel; prototipo `hrsStyles`). */
export const RELLENO_FATIGA: Record<EstadoLimite, string> = {
  verde: 'FF00B050',
  ambar: 'FFFFC000',
  rojo: 'FFFF0000',
}

/** Primera fila de pilotos (horas por día) y de semanas. */
const FILA_DIAS = 10
const FILA_SEMANAS = 18
/** Columnas de las semanas 1–4 (celdas combinadas B:G, H:N, O:U, V:AA) y del nivel de fatiga. */
const COLUMNAS_SEMANA = ['B', 'H', 'O', 'V'] as const
const COLUMNA_FATIGA = 'AB'
const COLUMNA_TOTAL = 'AG'

export interface DatosLibroHoras {
  encabezado: EncabezadoPlantilla
  /** Los 12 meses del año (de `mesesDeHoras`). */
  meses: MesDeHoras[]
}

interface Formatos {
  estilos: EstilosExcel
  horas: number
  fatiga: Record<EstadoLimite, number>
}

function llenarHoja(
  hoja: HojaExcel,
  anioMes: string,
  pilotos: readonly PilotoDeHoras[],
  encabezado: EncabezadoPlantilla,
  f: Formatos,
): void {
  const enHoras = (ref: string) => f.estilos.variante(hoja.estilo(ref) ?? 0, { numFmtId: f.horas })
  hoja.texto('X2', encabezado.revision)
  hoja.texto('X3', encabezado.fechaRevision)
  hoja.texto('X4', encabezado.codigo)
  llenarFechasDelMes(hoja, anioMes)
  const n = diasDelMes(anioMes)

  for (let k = 0; k < PILOTOS_POR_HOJA; k++) {
    const p = pilotos[k]
    const fila = FILA_DIAS + k
    hoja.texto(`A${fila}`, p?.nombre ?? '')
    for (let dia = 1; dia <= 31; dia++) {
      const ref = `${columnaDelDia(dia)}${fila}`
      const minutos = p && dia <= n ? p.minutosPorDia[dia - 1] : 0
      if (minutos > 0) hoja.numero(ref, fraccionDeMinutos(minutos), enHoras(ref))
      else hoja.vaciar(ref)
    }
    const total = `${COLUMNA_TOTAL}${fila}`
    hoja.valorCalculado(total, fraccionDeMinutos(p?.totalMin ?? 0), enHoras(total))

    const semana = FILA_SEMANAS + k
    hoja.texto(`A${semana}`, p?.nombre ?? '')
    COLUMNAS_SEMANA.forEach((columna, j) => {
      const ref = `${columna}${semana}`
      if (p) hoja.numero(ref, fraccionDeMinutos(p.semanasMin[j]), enHoras(ref))
      else hoja.vaciar(ref)
    })
    const fatiga = `${COLUMNA_FATIGA}${semana}`
    if (p) {
      const estilo = f.estilos.variante(hoja.estilo(fatiga) ?? 0, {
        fillId: f.fatiga[p.nivel.estado],
      })
      hoja.texto(fatiga, p.textoFatiga, estilo)
    } else {
      hoja.vaciar(fatiga)
    }
    // Algunas hojas de la plantilla traen aquí un texto de ejemplo ("ALTO").
    hoja.vaciar(`${COLUMNA_TOTAL}${semana}`)
  }
}

export async function generarLibroHoras(
  plantilla: ArrayBuffer | Uint8Array,
  datos: DatosLibroHoras,
): Promise<ResultadoLibro> {
  const libro = await LibroExcel.abrir(plantilla)
  const estilos = libro.estilos
  const formatos: Formatos = {
    estilos,
    horas: estilos.formatoDeNumero(FORMATO_HORAS),
    fatiga: {
      verde: estilos.relleno(RELLENO_FATIGA.verde),
      ambar: estilos.relleno(RELLENO_FATIGA.ambar),
      rojo: estilos.relleno(RELLENO_FATIGA.rojo),
    },
  }
  for (const [i, mes] of datos.meses.entries()) {
    const base = HOJAS_DE_HORAS[i]
    const grupos = gruposDeHoja(mes.pilotos)
    // Se copian antes de llenar la hoja del mes: las copias salen de la plantilla.
    for (let g = 1; g < grupos.length; g++) {
      await libro.clonarHoja(base, nombreDeHojaDelGrupo(base, g), nombreDeHojaDelGrupo(base, g - 1))
    }
    for (const [g, grupo] of grupos.entries()) {
      const hoja = await libro.hoja(nombreDeHojaDelGrupo(base, g))
      llenarHoja(hoja, mes.anioMes, grupo, datos.encabezado, formatos)
    }
  }
  return { datos: await libro.generar(), avisos: [] }
}
