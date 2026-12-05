/**
 * Libro PROGRAMACIÓN PILOTOS sobre la plantilla de la compañía (Fase 7.1), en sus dos
 * variantes: programada y cumplida (la que se reporta a la Aerocivil). Prototipo: `fillProg`.
 *
 * Por hoja de mes: título (H1), encabezado (revisión, fecha y "Codigo: …" de Configuración),
 * mes y días; filas 10–14 con el nombre del piloto y la letra de cada día (BLANCO = "B",
 * día sin asignar vacío). Los colores de las letras son el formato condicional de la
 * plantilla. Más de 5 pilotos: hojas extra idénticas ("DIC (2)").
 */
import {
  gruposDeHoja,
  HOJAS_DE_PROGRAMACION,
  nombreDeHojaDelGrupo,
  PILOTOS_POR_HOJA,
  tituloDeProgramacion,
  type EncabezadoPlantilla,
  type MesDeProgramacion,
  type PilotoDeProgramacion,
  type VarianteProgramacion,
} from '@/domain/reportesAerocivil'
import { diasDelMes } from '@/domain/horas'
import { columnaDelDia, llenarFechasDelMes } from './hojaDelMes'
import { LibroExcel, type HojaExcel, type ResultadoLibro } from './libroExcel'

const FILA_PILOTOS = 10

export interface DatosLibroProgramacion {
  encabezado: EncabezadoPlantilla
  variante: VarianteProgramacion
  /** Los 12 meses del año (de `mesesDeProgramacion`). */
  meses: MesDeProgramacion[]
}

function llenarHoja(
  hoja: HojaExcel,
  anioMes: string,
  pilotos: readonly PilotoDeProgramacion[],
  datos: DatosLibroProgramacion,
): void {
  hoja.texto('H1', tituloDeProgramacion(anioMes, datos.variante))
  hoja.texto('X2', datos.encabezado.revision)
  hoja.texto('X3', datos.encabezado.fechaRevision)
  hoja.texto('X4', `Codigo: ${datos.encabezado.codigo}`)
  llenarFechasDelMes(hoja, anioMes)
  const n = diasDelMes(anioMes)
  for (let k = 0; k < PILOTOS_POR_HOJA; k++) {
    const p = pilotos[k]
    const fila = FILA_PILOTOS + k
    hoja.texto(`A${fila}`, p?.nombre ?? '')
    for (let dia = 1; dia <= 31; dia++) {
      hoja.texto(`${columnaDelDia(dia)}${fila}`, p && dia <= n ? p.letras[dia - 1] : '')
    }
  }
}

export async function generarLibroProgramacion(
  plantilla: ArrayBuffer | Uint8Array,
  datos: DatosLibroProgramacion,
): Promise<ResultadoLibro> {
  const libro = await LibroExcel.abrir(plantilla)
  for (const [i, mes] of datos.meses.entries()) {
    const base = HOJAS_DE_PROGRAMACION[i]
    const grupos = gruposDeHoja(mes.pilotos)
    for (let g = 1; g < grupos.length; g++) {
      await libro.clonarHoja(base, nombreDeHojaDelGrupo(base, g), nombreDeHojaDelGrupo(base, g - 1))
    }
    for (const [g, grupo] of grupos.entries()) {
      llenarHoja(await libro.hoja(nombreDeHojaDelGrupo(base, g)), mes.anioMes, grupo, datos)
    }
  }
  return { datos: await libro.generar(), avisos: [] }
}
