/**
 * Bitácora de horas de pilotos sobre el formato definitivo de Darío (Fase 9.3a, ADR-0019):
 * `src/assets/plantillas/bitacora-pilotos.xlsx`, copia de «Formato Bitacora horas pilotos.xlsx».
 *
 * Por hoja: 11 renglones (filas 3–13) con fecha, características del avión, etapas, observaciones
 * y horas (un renglón de vuelo lleva en OBSERVACIONES sus tipos de vuelo, sin repetir y en orden;
 * uno de simulador lleva la fecha, «-» en las columnas del avión, su descripción en ETAPAS o «-» si
 * no tiene, siempre «Simulador» en OBSERVACIONES y su tiempo en SIMULADOR · ENTRENADOR; las demás
 * horas en blanco, también el TIEMPO TOTAL). Los textos salen de textosDelRenglon (los mismos que
 * en pantalla); filas 14 TOTAL, 15 TOTAL ANTERIOR y 16 GRAN TOTAL en las columnas de horas (M a X).
 * Más renglones: hojas adicionales idénticas («<piloto> <periodo> (2)»). La plantilla no tiene
 * celda para el piloto ni el periodo: van en el nombre de la hoja, en el del archivo y en el
 * encabezado de impresión (decisión de Darío).
 *
 * Formatos (variantes del estilo de cada celda; los de la plantilla no cambian): fecha DD/MM/AAAA;
 * horas [hh]:mm, que muestra 00:30 y también totales de más de 24 h (1250:30). En los renglones
 * una columna sin horas queda vacía; en los totales se escribe 00:00.
 */
import {
  COLUMNAS_DE_HORAS,
  encabezadoDeBitacora,
  nombreDeHojaDeBitacora,
  textosDelRenglon,
  type Bitacora,
  type HorasDeBitacora,
  type PeriodoDeBitacora,
  type RenglonDeBitacora,
} from '@/domain/bitacora'
import { PLANTILLA_BITACORA } from '@/domain/plantillas'
import { fraccionDeMinutos, serialDeFecha } from '@/domain/reportesAerocivil'
import { LibroExcel, type EstilosExcel, type HojaExcel, type ResultadoLibro } from './libroExcel'

/** Horas: dos dígitos o más en la hora y sin tope de 24 h. */
export const FORMATO_HORAS_BITACORA = '[hh]:mm'

/** Fecha de cada renglón. */
export const FORMATO_FECHA_BITACORA = 'dd/mm/yyyy'

const MAPA = PLANTILLA_BITACORA

export interface DatosLibroBitacora {
  piloto: string
  periodo: PeriodoDeBitacora
  bitacora: Bitacora
}

interface Formatos {
  estilos: EstilosExcel
  horas: number
  fecha: number
}

function con(hoja: HojaExcel, ref: string, f: Formatos, numFmtId: number): number {
  return f.estilos.variante(hoja.estilo(ref) ?? 0, { numFmtId })
}

/**
 * ETAPAS u OBSERVACIONES con ajuste de texto (varias líneas): una descripción larga de simulador,
 * o varios tipos de vuelo, no se cortan.
 */
function conAjusteDeTexto(hoja: HojaExcel, ref: string, f: Formatos): number {
  return f.estilos.variante(hoja.estilo(ref) ?? 0, { ajusteDeTexto: true })
}

function textoOVacio(
  hoja: HojaExcel,
  ref: string,
  valor: string | null | undefined,
  estilo?: number,
): void {
  if (valor) hoja.texto(ref, valor, estilo)
  else hoja.vaciar(ref, estilo)
}

function llenarRenglon(
  hoja: HojaExcel,
  fila: number,
  r: RenglonDeBitacora | undefined,
  f: Formatos,
): void {
  const c = MAPA.columnas
  const ref = (columna: string) => `${columna}${fila}`
  if (r) hoja.numero(ref(c.fecha), serialDeFecha(r.fecha), con(hoja, ref(c.fecha), f, f.fecha))
  else hoja.vaciar(ref(c.fecha))
  const textos = r ? textosDelRenglon(r) : undefined
  textoOVacio(hoja, ref(c.marca), textos?.marca)
  textoOVacio(hoja, ref(c.clase), textos?.clase)
  textoOVacio(hoja, ref(c.tipo), textos?.tipo)
  textoOVacio(hoja, ref(c.matricula), textos?.matricula)
  textoOVacio(hoja, ref(c.marcaMotor), textos?.marcaMotor)
  // H.P. de un vuelo como número (como lo trae la plantilla); el «-» del simulador como texto.
  if (r?.tipo === 'vuelo' && r.aeronave.hp) hoja.numero(ref(c.hp), r.aeronave.hp)
  else textoOVacio(hoja, ref(c.hp), textos?.hp)
  const estiloEtapas = conAjusteDeTexto(hoja, ref(c.etapas), f)
  textoOVacio(hoja, ref(c.etapas), textos?.etapas, estiloEtapas)
  const estiloObservaciones = conAjusteDeTexto(hoja, ref(c.observaciones), f)
  textoOVacio(hoja, ref(c.observaciones), textos?.observaciones, estiloObservaciones)
  for (const columna of COLUMNAS_DE_HORAS) {
    const celda = ref(MAPA.columnasDeHoras[columna])
    const minutos = r?.horas[columna] ?? 0
    if (minutos > 0) hoja.numero(celda, fraccionDeMinutos(minutos), con(hoja, celda, f, f.horas))
    else hoja.vaciar(celda)
  }
}

function llenarTotales(hoja: HojaExcel, fila: number, horas: HorasDeBitacora, f: Formatos) {
  for (const columna of COLUMNAS_DE_HORAS) {
    const celda = `${MAPA.columnasDeHoras[columna]}${fila}`
    hoja.numero(celda, fraccionDeMinutos(horas[columna]), con(hoja, celda, f, f.horas))
  }
}

export async function generarLibroBitacora(
  plantilla: ArrayBuffer | Uint8Array,
  datos: DatosLibroBitacora,
): Promise<ResultadoLibro> {
  const libro = await LibroExcel.abrir(plantilla)
  const estilos = libro.estilos
  const formatos: Formatos = {
    estilos,
    horas: estilos.formatoDeNumero(FORMATO_HORAS_BITACORA),
    fecha: estilos.formatoDeNumero(FORMATO_FECHA_BITACORA),
  }
  const { hojas } = datos.bitacora
  const nombres = hojas.map((_, i) => nombreDeHojaDeBitacora(datos.piloto, datos.periodo, i))
  // Las copias salen de la plantilla vacía: se clonan antes de llenar.
  for (let i = 1; i < hojas.length; i++) {
    await libro.clonarHoja(MAPA.hoja, nombres[i], i === 1 ? MAPA.hoja : nombres[i - 1])
  }
  libro.renombrarHoja(MAPA.hoja, nombres[0])

  const encabezado = encabezadoDeBitacora(datos.piloto, datos.periodo)
  for (const [i, h] of hojas.entries()) {
    const hoja = await libro.hoja(nombres[i])
    for (let k = 0; k < MAPA.renglonesPorHoja; k++) {
      llenarRenglon(hoja, MAPA.primeraFila + k, h.renglones[k], formatos)
    }
    llenarTotales(hoja, MAPA.filaTotal, h.total, formatos)
    llenarTotales(hoja, MAPA.filaTotalAnterior, h.totalAnterior, formatos)
    llenarTotales(hoja, MAPA.filaGranTotal, h.granTotal, formatos)
    // Ancho un poco mayor en ETAPAS (H:J) y OBSERVACIONES (K:L) para que la descripción del
    // simulador y los tipos de vuelo, con ajuste de texto activado, se lean en dos líneas sin
    // agrandar demasiado la hoja impresa (pedido de Darío, 12-dic-2026; ADR-0019). La plantilla
    // no tenía anchos propios (<cols>): el resto de columnas sigue con el ancho por defecto.
    hoja.anchoDeColumna('H', 'J', 14)
    hoja.anchoDeColumna('K', 'L', 14)
    hoja.encabezadoDeImpresion(encabezado)
  }
  return { datos: await libro.generar(), avisos: [] }
}
