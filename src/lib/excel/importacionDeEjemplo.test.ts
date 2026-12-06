/**
 * Archivos de ejemplo de la importación (Fase 8.2, ADR-0014) con problemas a propósito: se generan
 * con los mismos generadores y plantillas que usa la app, se leen con el lector y se comparan con
 * una base de pruebas (HK900, HK901, PRUEBA Piloto/Copiloto y el vuelo del 4 de nov. de 2026).
 * Con SALIDA_PRUEBAS=1 también se guardan en salida-pruebas/ para la prueba manual en la pantalla.
 */
import { describe, expect, it } from 'vitest'
import {
  analizarImportacion,
  leerArchivo,
  type CatalogosDeImportacion,
  type VistaPrevia,
} from '@/domain/importacion'
import type { VueloParaHoras } from '@/domain/horas'
import type { EstadoProgramacion } from '@/domain/programacion'
import {
  aeronavesDelControl,
  fraccionDeHora,
  fraccionDeMinutos,
  mesesDeHoras,
  mesesDeProgramacion,
  serialDeFecha,
  type DiaDeProgramacion,
  type FilaDeControl,
} from '@/domain/reportesAerocivil'
import { generarLibroControl } from './controlVuelos'
import { generarLibroHoras } from './horasPilotos'
import { leerLibro } from './lectorExcel'
import { guardarEnSalida, leerPlantilla } from './paraPruebas'
import { generarLibroProgramacion } from './programacionPilotos'

const encabezado = { codigo: 'EJEMPLO', revision: 'Rev. Original', fechaRevision: 'Abril de 2025' }
const GUARDAR = process.env.SALIDA_PRUEBAS === '1'

function fila(
  n: number,
  c: Partial<FilaDeControl> & { fecha: string; matricula: string; piloto: string },
): FilaDeControl {
  return {
    numeroEnAeronave: n,
    hoja: 200 + n,
    fechaSerial: serialDeFecha(c.fecha),
    mes: 'octubre',
    equipo: 'B200',
    origen: 'SKBO',
    destino: 'SKAR',
    taxiIn: fraccionDeHora('10:00'),
    taxiOut: fraccionDeHora('11:30'),
    tiempoTotal: fraccionDeMinutos(90),
    despegue: fraccionDeHora('10:10'),
    aterrizaje: fraccionDeHora('11:20'),
    tiempoVuelo: fraccionDeMinutos(70),
    copiloto: '',
    operador: '',
    observaciones: '',
    ...c,
  }
}

async function libroDeControl(): Promise<Uint8Array> {
  const aeronaves = [
    { id: 'a1', matricula: 'HK900', modelo: 'B200', activa: true },
    { id: 'a2', matricula: 'HK901', modelo: 'C208', activa: true },
    { id: 'a3', matricula: 'HK1234', modelo: 'C172', activa: true },
  ]
  const filas: FilaDeControl[] = [
    fila(1, {
      fecha: '2026-10-05',
      matricula: 'HK900',
      piloto: 'Capt. PRUEBA Piloto',
      copiloto: 'Capt. PRUEBA Copiloto',
      observaciones: 'SURVEY zona norte',
    }),
    fila(2, {
      fecha: '2026-10-06',
      matricula: 'HK900',
      piloto: 'Capt. PRUEBA Copiloto',
      hoja: 202,
      origen: 'SKAR',
      destino: 'SKBO',
      observaciones: 'Vuelo de entrenamiento',
    }),
    // Con otro título y en minúsculas: se reconoce igual.
    fila(3, {
      fecha: '2026-10-07',
      matricula: 'HK900',
      piloto: 'INST. prueba piloto',
      hoja: 203,
      origen: 'SKGY',
      destino: 'SKPE',
    }),
    // Tripulante que no está en la base.
    fila(4, {
      fecha: '2026-10-08',
      matricula: 'HK900',
      piloto: 'Capt. ZOE REY',
      copiloto: 'Capt. PRUEBA Piloto',
      hoja: 204,
    }),
    // Aeropuerto que no está en la base.
    fila(5, {
      fecha: '2026-10-10',
      matricula: 'HK900',
      piloto: 'Capt. PRUEBA Piloto',
      hoja: 205,
      destino: 'SKZZ',
    }),
    // Repetido: el mismo vuelo que el primero, dos veces en el archivo.
    fila(1, {
      fecha: '2026-10-05',
      matricula: 'HK900',
      piloto: 'Capt. PRUEBA Piloto',
      copiloto: 'Capt. PRUEBA Copiloto',
      observaciones: 'SURVEY zona norte',
    }),
    // Ya está en la base de pruebas: vuelo del 4 de noviembre (HK900, SKGY → SKPE, 1:30).
    fila(7, {
      fecha: '2026-11-04',
      matricula: 'HK900',
      piloto: 'Capt. PRUEBA Piloto',
      hoja: 16,
      origen: 'SKGY',
      destino: 'SKPE',
      taxiIn: fraccionDeHora('23:00'),
      taxiOut: fraccionDeHora('00:30'),
    }),
    // Piloto y copiloto son la misma persona.
    fila(1, {
      fecha: '2026-10-12',
      matricula: 'HK901',
      piloto: 'Capt. PRUEBA Piloto',
      copiloto: 'Capt. PRUEBA Piloto',
      hoja: 206,
      equipo: 'C208',
    }),
    // Aeronave que no está registrada.
    fila(1, {
      fecha: '2026-10-09',
      matricula: 'HK1234',
      piloto: 'Capt. PRUEBA Piloto',
      hoja: 301,
      equipo: 'C172',
    }),
  ]
  const { datos } = await generarLibroControl(leerPlantilla('control-vuelos'), {
    encabezado,
    filas,
    aeronaves: aeronavesDelControl(aeronaves, filas),
    generadoSerial: serialDeFecha('2026-12-06'),
    generadoTexto: '06/12/2026 10:00',
  })
  return datos
}

const tripulantes = [
  { id: 'p', nombre: 'PRUEBA Piloto' },
  { id: 'c', nombre: 'PRUEBA Copiloto' },
  { id: 'z', nombre: 'ZOE REY' },
]

async function libroDeHoras(): Promise<Uint8Array> {
  const vuelos: VueloParaHoras[] = [
    { fecha: '2026-10-05', pilotoId: 'p', copilotoId: 'c', tiempoTotalMin: 90 },
    { fecha: '2026-10-06', pilotoId: 'p', copilotoId: null, tiempoTotalMin: 60 },
    { fecha: '2026-10-12', pilotoId: 'z', copilotoId: null, tiempoTotalMin: 120 },
  ]
  const { datos } = await generarLibroHoras(leerPlantilla('horas-pilotos'), {
    encabezado,
    meses: mesesDeHoras(tripulantes, vuelos, [], '2026-10'),
  })
  return datos
}

async function libroDeProgramacion(): Promise<Uint8Array> {
  const dia = (id: string, fecha: string, estado: EstadoProgramacion): DiaDeProgramacion => ({
    tripulanteId: id,
    fecha,
    estadoProgramado: estado,
    estadoCumplido: null,
  })
  const { datos } = await generarLibroProgramacion(leerPlantilla('programacion-pilotos'), {
    encabezado,
    variante: 'programada',
    meses: mesesDeProgramacion(
      tripulantes,
      [
        dia('p', '2026-10-01', 'vuelo'),
        dia('p', '2026-10-02', 'vuelo'),
        dia('p', '2026-10-03', 'libre'),
        dia('c', '2026-10-01', 'reserva'),
        dia('c', '2026-10-02', 'simulador'),
        dia('z', '2026-10-01', 'vuelo'),
      ],
      [],
      [],
      2026,
      'programada',
    ),
  })
  return datos
}

/** La base de pruebas del proyecto: HK900, HK901, PRUEBA Piloto/Copiloto y un vuelo de noviembre. */
const catalogos: CatalogosDeImportacion = {
  aeronaves: [
    { id: 'a900', matricula: 'HK900' },
    { id: 'a901', matricula: 'HK901' },
  ],
  tripulantes: [
    { id: 'p1', nombre: 'PRUEBA Piloto' },
    { id: 'p2', nombre: 'PRUEBA Copiloto' },
  ],
  aeropuertos: ['SKAR', 'SKBO', 'SKGY', 'SKPE'],
  vuelos: [
    {
      aeronaveId: 'a900',
      fecha: '2026-11-04',
      pilotoId: 'p1',
      copilotoId: 'p2',
      numeroHoja: '16',
      horaEncendido: '23:00:00',
      origen: 'SKGY',
      destino: 'SKPE',
      tiempoTotalMin: 90,
      numeroVueloImportado: null,
    },
  ],
  horas: [],
  dias: [],
}

async function vistaDe(nombre: string, datos: Uint8Array): Promise<VistaPrevia> {
  if (GUARDAR) guardarEnSalida(`IMPORTAR_ejemplo_${nombre}.xlsx`, datos)
  const archivo = leerArchivo(nombre, await leerLibro(datos))
  if (archivo.tipo === null) throw new Error(archivo.problema ?? 'archivo sin tipo')
  return analizarImportacion({ ...archivo, tipo: archivo.tipo }, catalogos, {
    tripulantes: {},
    sobrescribirProgramacion: false,
  })
}

describe('archivos de ejemplo de la importación', () => {
  it('CONTROL con problemas: se carga lo bueno y cada problema queda en su fila', async () => {
    const vista = await vistaDe('CONTROL_con_problemas', await libroDeControl())
    expect(vista.tipo).toBe('control')
    expect(vista.contadores).toMatchObject({
      total: 9,
      cargar: 3,
      duplicados: 2,
      conProblemas: 4,
    })
    expect(vista.filas.filter((f) => f.estado === 'problema').map((f) => f.problemas[0])).toEqual([
      'Falta resolver al tripulante «Capt. ZOE REY» (piloto).',
      'El aeropuerto SKZZ (destino) no está registrado.',
      'El piloto y el copiloto son la misma persona.',
      'La aeronave HK1234 no está registrada.',
    ])
    expect(vista.filas.filter((f) => f.estado === 'duplicado').map((f) => f.avisos[0])).toEqual([
      'Repetido en el archivo: no se vuelve a cargar.',
      'Ya está cargado: no se vuelve a cargar.',
    ])
    expect(vista.aeronavesFaltantes).toEqual([{ codigo: 'HK1234', filas: 1 }])
    expect(vista.aeropuertosFaltantes).toEqual([{ codigo: 'SKZZ', filas: 1 }])
    expect(vista.desconocidos.map((d) => d.nombre)).toEqual(['Capt. ZOE REY'])
    // «Resumen Vuelos» repite todos los vuelos y no se lee.
    expect(vista.hojas.find((h) => h.nombre === 'Resumen Vuelos')?.cantidad).toBe(0)
  })

  it('HORAS: lee el mes y pide resolver al tripulante que no está', async () => {
    const vista = await vistaDe('HORAS', await libroDeHoras())
    expect(vista.tipo).toBe('horas')
    expect(vista.meses).toEqual(['2026-10'])
    expect(vista.contadores).toMatchObject({ total: 4, cargar: 3, conProblemas: 1 })
  })

  it('PROGRAMACIÓN: lee los estados y pide resolver al tripulante que no está', async () => {
    const vista = await vistaDe('PROGRAMACION', await libroDeProgramacion())
    expect(vista.tipo).toBe('programacion')
    expect(vista.contadores).toMatchObject({ total: 6, cargar: 5, conProblemas: 1 })
  })
})
