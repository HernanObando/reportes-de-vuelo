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
 * - Domingos y festivos del mes en rojo con las reglas de la plantilla (ver `hojaDelMes`); en
 *   HORAS la regla de festivos también pinta las filas de los pilotos.
 */
import type { EstadoLimite } from '@/domain/limites'
import {
  fraccionDeMinutos,
  gruposDeHoja,
  nombreDeHojaDelGrupo,
  type EncabezadoPlantilla,
  type MesDeHoras,
  type PilotoDeHoras,
} from '@/domain/reportesAerocivil'
import { diasDelMes } from '@/domain/horas'
import { festivosDeColombia } from '@/domain/festivos'
import { PLANTILLA_HORAS } from '@/domain/plantillas'
import {
  ampliarReglaDeFestivos,
  columnaDelDia,
  escribirListaDeFestivos,
  llenarFechasDelMes,
} from './hojaDelMes'
import { firmarHoja, type FirmaDelMes } from './firmaEnHoja'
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
export const ULTIMA_FILA_DEL_REPORTE = PLANTILLA_HORAS.ultimaFilaDelReporte

/** Celdas de la plantilla (mapa de plantillas, ADR-0012). */
const MAPA = PLANTILLA_HORAS

export interface DatosLibroHoras {
  encabezado: EncabezadoPlantilla
  /** Los 12 meses del año (de `mesesDeHoras`). */
  meses: MesDeHoras[]
  /** Firma del Director de operaciones en las hojas del mes "AAAA-MM" (Fase 9.3c). */
  firma?: FirmaDelMes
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
  hoja.texto(MAPA.encabezado.revision, encabezado.revision)
  hoja.texto(MAPA.encabezado.fechaRevision, encabezado.fechaRevision)
  hoja.texto(MAPA.encabezado.codigo, `${MAPA.encabezado.prefijoDelCodigo}${encabezado.codigo}`)
  llenarFechasDelMes(hoja, anioMes, MAPA, f.estilos)
  const n = diasDelMes(anioMes)

  for (let k = 0; k < MAPA.pilotosPorHoja; k++) {
    const p = pilotos[k]
    const fila = MAPA.filaPilotos + k
    hoja.texto(`A${fila}`, p?.nombre ?? '')
    for (let dia = 1; dia <= 31; dia++) {
      const ref = `${columnaDelDia(MAPA, dia)}${fila}`
      const minutos = p && dia <= n ? p.minutosPorDia[dia - 1] : 0
      if (minutos > 0) hoja.numero(ref, fraccionDeMinutos(minutos), delDia(ref))
      else hoja.vaciar(ref)
    }
    const total = `${MAPA.columnaTotal}${fila}`
    hoja.valorCalculado(total, fraccionDeMinutos(p?.totalMin ?? 0), enHoras(total))

    const semana = MAPA.filaSemanas + k
    hoja.texto(`A${semana}`, p?.nombre ?? '')
    MAPA.columnasSemana.forEach((columna, j) => {
      const ref = `${columna}${semana}`
      if (p) hoja.numero(ref, fraccionDeMinutos(p.semanasMin[j]), enHoras(ref))
      else hoja.vaciar(ref)
    })
    const fatiga = `${MAPA.columnaFatiga}${semana}`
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
    const ejemplo = `${MAPA.columnaTotal}${semana}`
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
    const base = MAPA.hojasDelMes[i]
    const grupos = gruposDeHoja(mes.pilotos, MAPA.pilotosPorHoja)
    // Se copian antes de llenar la hoja del mes: las copias salen de la plantilla.
    for (let g = 1; g < grupos.length; g++) {
      await libro.clonarHoja(base, nombreDeHojaDelGrupo(base, g), nombreDeHojaDelGrupo(base, g - 1))
    }
    for (const [g, grupo] of grupos.entries()) {
      const nombre = nombreDeHojaDelGrupo(base, g)
      const hoja = await libro.hoja(nombre)
      llenarHoja(hoja, mes.anioMes, grupo, datos.encabezado, formatos)
      ampliarReglaDeFestivos(hoja, nombre, MAPA.festivos)
      if (datos.firma?.anioMes === mes.anioMes) {
        await firmarHoja(libro, nombre, MAPA.lineaDeFirma[i], datos.firma.firma)
      }
    }
  }
  const anio = Number(datos.meses[0].anioMes.slice(0, 4))
  await escribirListaDeFestivos(libro, MAPA.festivos, festivosDeColombia(anio))
  return { datos: await libro.generar(), avisos: [] }
}
