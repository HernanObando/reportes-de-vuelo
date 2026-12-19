/**
 * Libro PROGRAMACIÓN PILOTOS sobre la plantilla de la compañía (Fase 7.1), en sus dos
 * variantes: programada y cumplida (la que se reporta a la Aerocivil). Prototipo: `fillProg`.
 *
 * Por hoja de mes: título (H1), encabezado (revisión, fecha y "Codigo: …" de Configuración),
 * mes y días; filas 10–14 con el nombre del piloto y la letra de cada día (BLANCO = "B",
 * día sin asignar vacío). Los colores de las letras son el formato condicional de la
 * plantilla. Más de 5 pilotos: hojas extra idénticas ("DIC (2)").
 *
 * Domingos y festivos del mes en rojo con las reglas de la plantilla (ver `hojaDelMes`) y la
 * tabla «FESTIVOS» de la hoja con el día y el nombre de los festivos del mes (Fase 7.3).
 */
import { festivosDeColombia, festivosDelMes } from '@/domain/festivos'
import { PLANTILLA_PROGRAMACION } from '@/domain/plantillas'
import {
  gruposDeHoja,
  nombreDeHojaDelGrupo,
  tituloDeProgramacion,
  type EncabezadoPlantilla,
  type MesDeProgramacion,
  type PilotoDeProgramacion,
  type VarianteProgramacion,
} from '@/domain/reportesAerocivil'
import { diasDelMes } from '@/domain/horas'
import {
  ampliarReglaDeFestivos,
  columnaDelDia,
  escribirListaDeFestivos,
  llenarFechasDelMes,
} from './hojaDelMes'
import { firmarHoja, type FirmaDelMes } from './firmaEnHoja'
import { LibroExcel, type EstilosExcel, type HojaExcel, type ResultadoLibro } from './libroExcel'

/** Celdas de la plantilla (mapa de plantillas, ADR-0012). */
const MAPA = PLANTILLA_PROGRAMACION

export interface DatosLibroProgramacion {
  encabezado: EncabezadoPlantilla
  variante: VarianteProgramacion
  /** Los 12 meses del año (de `mesesDeProgramacion`). */
  meses: MesDeProgramacion[]
  /** Firma del Director de operaciones en las hojas del mes "AAAA-MM" (Fase 9.3c). */
  firma?: FirmaDelMes
}

function llenarHoja(
  hoja: HojaExcel,
  anioMes: string,
  pilotos: readonly PilotoDeProgramacion[],
  datos: DatosLibroProgramacion,
  estilos: EstilosExcel,
): string | null {
  const { encabezado } = datos
  hoja.texto(MAPA.celdaTitulo, tituloDeProgramacion(anioMes, datos.variante))
  hoja.texto(MAPA.encabezado.revision, encabezado.revision)
  hoja.texto(MAPA.encabezado.fechaRevision, encabezado.fechaRevision)
  hoja.texto(MAPA.encabezado.codigo, `${MAPA.encabezado.prefijoDelCodigo}${encabezado.codigo}`)
  llenarFechasDelMes(hoja, anioMes, MAPA, estilos)
  const n = diasDelMes(anioMes)
  for (let k = 0; k < MAPA.pilotosPorHoja; k++) {
    const p = pilotos[k]
    const fila = MAPA.filaPilotos + k
    hoja.texto(`A${fila}`, p?.nombre ?? '')
    for (let dia = 1; dia <= 31; dia++) {
      const ref = `${columnaDelDia(MAPA, dia)}${fila}`
      hoja.texto(ref, p && dia <= n ? p.letras[dia - 1] : '')
    }
  }
  return llenarTablaDeFestivos(hoja, anioMes)
}

/**
 * Tabla «FESTIVOS» de la hoja: día y nombre de los festivos del mes; las filas sobrantes
 * quedan vacías. El día usa el formato de la primera fila (en la plantilla de prueba las
 * últimas filas no tienen borde). Devuelve un aviso si no caben.
 */
function llenarTablaDeFestivos(hoja: HojaExcel, anioMes: string): string | null {
  const tabla = MAPA.tablaDeFestivosDelMes
  const festivos = festivosDelMes(anioMes)
  const estiloDia = hoja.estilo(`${tabla.columnaDia}${tabla.primeraFila}`) ?? undefined
  for (let fila = tabla.primeraFila; fila <= tabla.ultimaFila; fila++) {
    const festivo = festivos[fila - tabla.primeraFila]
    const dia = `${tabla.columnaDia}${fila}`
    const nombre = `${tabla.columnaNombre}${fila}`
    if (festivo) {
      hoja.numero(dia, Number(festivo.fecha.slice(8)), estiloDia)
      hoja.texto(nombre, festivo.nombre)
    } else {
      hoja.vaciar(dia)
      hoja.vaciar(nombre)
    }
  }
  const filas = tabla.ultimaFila - tabla.primeraFila + 1
  if (festivos.length <= filas) return null
  const faltan = festivos.slice(filas).map((f) => `${Number(f.fecha.slice(8))} ${f.nombre}`)
  return `${anioMes}: la tabla «FESTIVOS» tiene ${filas} filas; no caben: ${faltan.join(', ')}.`
}

export async function generarLibroProgramacion(
  plantilla: ArrayBuffer | Uint8Array,
  datos: DatosLibroProgramacion,
): Promise<ResultadoLibro> {
  const libro = await LibroExcel.abrir(plantilla)
  const avisos = new Set<string>()
  for (const [i, mes] of datos.meses.entries()) {
    const base = MAPA.hojasDelMes[i]
    const grupos = gruposDeHoja(mes.pilotos, MAPA.pilotosPorHoja)
    for (let g = 1; g < grupos.length; g++) {
      await libro.clonarHoja(base, nombreDeHojaDelGrupo(base, g), nombreDeHojaDelGrupo(base, g - 1))
    }
    for (const [g, grupo] of grupos.entries()) {
      const nombre = nombreDeHojaDelGrupo(base, g)
      const hoja = await libro.hoja(nombre)
      const aviso = llenarHoja(hoja, mes.anioMes, grupo, datos, libro.estilos)
      if (aviso) avisos.add(aviso)
      ampliarReglaDeFestivos(hoja, nombre, MAPA.festivos)
      if (datos.firma?.anioMes === mes.anioMes) {
        await firmarHoja(libro, nombre, MAPA.lineaDeFirma[i], datos.firma.firma)
      }
    }
  }
  const anio = Number(datos.meses[0].anioMes.slice(0, 4))
  await escribirListaDeFestivos(libro, MAPA.festivos, festivosDeColombia(anio))
  return { datos: await libro.generar(), avisos: [...avisos] }
}
