/**
 * Libro HORAS DIARIAS QUINCENALES MENSUALES PILOTOS sobre la plantilla de la compañía
 * (Fase 7.1). Prototipo: `fillHoras` y `hrsStyles`.
 *
 * Por hoja de mes: encabezado (revisión, fecha y código de Configuración), mes y días; filas
 * 10–14 con los minutos de cada día y el total (columna AG, fórmula SUM de la plantilla);
 * filas 18–22 con las semanas 1–4 y el nivel de fatiga. Más de 5 pilotos: hojas extra
 * idénticas ("DICIEMBRE (2)").
 *
 * Formatos (se agregan variantes del estilo de cada celda; los de la plantilla no cambian):
 * - Horas de cada día: h:mm, el formato de los datos de ejemplo de la plantilla, con «Reducir
 *   hasta ajustar»: la columna (4,44) solo muestra hasta 9:59; con 10 h o más Excel achica la
 *   letra en vez de mostrar ### (decisión de Darío). La regla de la plantilla que pone la
 *   letra roja oscura con más de 7 h en el día se conserva.
 * - Total del mes y semanas: [h]:mm, para que se vean más de 24 h.
 * - Nivel de fatiga: relleno verde, ámbar o rojo con letra negra (contraste 7,3:1, 12,8:1 y
 *   5,3:1; la blanca sobre rojo no llega a 4,5:1).
 * - AG18:AG22: algunas hojas traen ahí un ejemplo («ALTO» en rojo); queda vacía y sin relleno
 *   (excepción aprobada por Darío).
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

/** Formato de las horas: H:MM sin tope de 24 h (total del mes y semanas). */
export const FORMATO_HORAS = '[h]:mm'

/** Formato integrado de Excel "h:mm" (el de los datos de ejemplo de la plantilla). */
export const FORMATO_HORAS_DEL_DIA = 20

/** Letra del nivel de fatiga: negra, legible sobre los tres rellenos. */
export const LETRA_FATIGA = 'FF000000'

/** Rellenos del nivel de fatiga (verde, ámbar y rojo de Excel; prototipo `hrsStyles`). */
export const RELLENO_FATIGA: Record<EstadoLimite, string> = {
  verde: 'FF00B050',
  ambar: 'FFFFC000',
  rojo: 'FFFF0000',
}

/**
 * Última fila del reporte en cada hoja de mes (notas y firma). Debajo, algunas hojas traen
 * imágenes de referencia que no van en el PDF (decisión de Darío, Fase 7.2).
 */
export const ULTIMA_FILA_DEL_REPORTE = 30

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
  const delDia = (ref: string) =>
    f.estilos.variante(hoja.estilo(ref) ?? 0, { numFmtId: FORMATO_HORAS_DEL_DIA, ajustar: true })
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
      if (minutos > 0) hoja.numero(ref, fraccionDeMinutos(minutos), delDia(ref))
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
        colorDeLetra: LETRA_FATIGA,
      })
      hoja.texto(fatiga, p.textoFatiga, estilo)
    } else {
      hoja.vaciar(fatiga)
    }
    // Algunas hojas de la plantilla traen aquí un ejemplo ("ALTO" con relleno rojo).
    const ejemplo = `${COLUMNA_TOTAL}${semana}`
    const estiloEjemplo = hoja.estilo(ejemplo)
    hoja.vaciar(
      ejemplo,
      estiloEjemplo !== null && f.estilos.rellenoDe(estiloEjemplo) !== 0
        ? f.estilos.variante(estiloEjemplo, { fillId: 0 })
        : undefined,
    )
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
