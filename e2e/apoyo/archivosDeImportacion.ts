/**
 * Libros de Excel para probar la importación con datos de la prueba (HK0E2E2, tripulantes «E2E-»,
 * aeropuertos QQE y marzo de 2031), generados con los MISMOS generadores y plantillas de la app
 * (como los archivos de ejemplo de salida-pruebas, Fase 8.2). Los generadores editan el XML con
 * DOMParser/XMLSerializer, que Node no trae: se toman de jsdom (dependencia de desarrollo).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'
import { AERONAVES, AEROPUERTOS, TRIPULANTES } from './constantes.ts'
import { RAIZ } from './entorno.ts'

export const NOMBRE_NUEVO_IMPORTADO = 'E2E-Imp Nuevo'

const encabezado = { codigo: 'E2E', revision: 'Rev. Original', fechaRevision: 'Marzo de 2031' }

function prepararXml(): void {
  const { window } = new JSDOM('')
  const global = globalThis as unknown as Record<string, unknown>
  global.DOMParser ??= window.DOMParser
  global.XMLSerializer ??= window.XMLSerializer
}

const plantilla = (nombre: string) =>
  new Uint8Array(readFileSync(join(RAIZ, 'src', 'assets', 'plantillas', `${nombre}.xlsx`)))

export interface ArchivoParaSubir {
  name: string
  mimeType: string
  buffer: Buffer
}

const comoArchivo = (name: string, datos: Uint8Array): ArchivoParaSubir => ({
  name,
  mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  buffer: Buffer.from(datos),
})

/** CONTROL DE VUELOS: dos vuelos en HK0E2E2; uno con Ana y otro con un piloto que no existe. */
export async function libroDeControlE2E(): Promise<ArchivoParaSubir> {
  prepararXml()
  const { generarLibroControl } = await import('@/lib/excel/controlVuelos')
  const r = await import('@/domain/reportesAerocivil')
  const base = {
    equipo: AERONAVES.importacion.modelo,
    mes: 'marzo',
    matricula: AERONAVES.importacion.matricula,
    taxiIn: r.fraccionDeHora('09:00'),
    taxiOut: r.fraccionDeHora('10:30'),
    tiempoTotal: r.fraccionDeMinutos(90),
    despegue: r.fraccionDeHora('09:10'),
    aterrizaje: r.fraccionDeHora('10:20'),
    tiempoVuelo: r.fraccionDeMinutos(70),
    copiloto: '',
    operador: '',
    observaciones: 'E2E importación',
  }
  const filas = [
    {
      ...base,
      numeroEnAeronave: 1,
      hoja: 9001,
      fecha: '2031-03-03',
      fechaSerial: r.serialDeFecha('2031-03-03'),
      origen: AEROPUERTOS.a.codigo,
      destino: AEROPUERTOS.b.codigo,
      piloto: `Capt. ${TRIPULANTES.ana.nombre}`,
    },
    {
      ...base,
      numeroEnAeronave: 2,
      hoja: 9002,
      fecha: '2031-03-04',
      fechaSerial: r.serialDeFecha('2031-03-04'),
      origen: AEROPUERTOS.b.codigo,
      destino: AEROPUERTOS.a.codigo,
      piloto: `Capt. ${NOMBRE_NUEVO_IMPORTADO}`,
    },
  ]
  const aeronaves = [
    {
      id: 'e2e2',
      matricula: AERONAVES.importacion.matricula,
      modelo: AERONAVES.importacion.modelo,
      activa: true,
    },
  ]
  const { datos } = await generarLibroControl(plantilla('control-vuelos'), {
    encabezado,
    filas,
    aeronaves: r.aeronavesDelControl(aeronaves, filas),
    generadoSerial: r.serialDeFecha('2031-03-31'),
    generadoTexto: '31/03/2031 10:00',
  })
  return comoArchivo('E2E_IMPORTAR_CONTROL_2031-03.xlsx', datos)
}

/** HORAS: dos horas de Beto el 6 de marzo de 2031. */
export async function libroDeHorasE2E(): Promise<ArchivoParaSubir> {
  prepararXml()
  const { generarLibroHoras } = await import('@/lib/excel/horasPilotos')
  const r = await import('@/domain/reportesAerocivil')
  const { datos } = await generarLibroHoras(plantilla('horas-pilotos'), {
    encabezado,
    meses: r.mesesDeHoras(
      [{ id: 'b', nombre: TRIPULANTES.beto.nombre }],
      [{ fecha: '2031-03-06', pilotoId: 'b', copilotoId: null, tiempoTotalMin: 120 }],
      [],
      '2031-03',
    ),
  })
  return comoArchivo('E2E_IMPORTAR_HORAS_2031-03.xlsx', datos)
}

/** PROGRAMACIÓN (programada): dos días de Hugo en marzo de 2031. */
export async function libroDeProgramacionE2E(): Promise<ArchivoParaSubir> {
  prepararXml()
  const { generarLibroProgramacion } = await import('@/lib/excel/programacionPilotos')
  const r = await import('@/domain/reportesAerocivil')
  const dia = (fecha: string, estado: 'simulador' | 'reserva') => ({
    tripulanteId: 'h',
    fecha,
    estadoProgramado: estado,
    estadoCumplido: null,
  })
  const { datos } = await generarLibroProgramacion(plantilla('programacion-pilotos'), {
    encabezado,
    variante: 'programada',
    meses: r.mesesDeProgramacion(
      [{ id: 'h', nombre: TRIPULANTES.hugo.nombre }],
      [dia('2031-03-25', 'simulador'), dia('2031-03-26', 'reserva')],
      [],
      [],
      2031,
      'programada',
    ),
  })
  return comoArchivo('E2E_IMPORTAR_PROGRAMACION_2031-03.xlsx', datos)
}
