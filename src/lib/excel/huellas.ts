/// <reference types="node" />
/**
 * SOLO para las pruebas (Fase 7.3): genera los tres libros con datos fijos y calcula la huella
 * (SHA-256) del contenido de cada parte del .xlsx. Sirve para comprobar que mover las celdas
 * al mapa de plantillas no cambia los libros (`huellas.test.ts`).
 */
import { createHash } from 'node:crypto'
import JSZip from 'jszip'
import type { VueloParaHoras } from '@/domain/horas'
import {
  aeronavesDelControl,
  filasDeControl,
  mesesDeHoras,
  mesesDeProgramacion,
  serialDeFecha,
  type AeronaveParaReporte,
  type DiaDeProgramacion,
  type VueloParaReporte,
} from '@/domain/reportesAerocivil'
import { generarLibroControl } from './controlVuelos'
import { generarLibroHoras } from './horasPilotos'
import { leerPlantilla } from './paraPruebas'
import { generarLibroProgramacion } from './programacionPilotos'

const encabezado = { codigo: 'COD-1', revision: 'Rev. 1', fechaRevision: 'Mayo de 2026' }
const pilotos = Array.from({ length: 7 }, (_, i) => ({
  id: `p${i + 1}`,
  nombre: `PILOTO ${i + 1}`,
}))
const vuelosDeHoras: VueloParaHoras[] = pilotos.map((p, i) => ({
  fecha: `2026-12-0${i + 1}`,
  pilotoId: p.id,
  copilotoId: null,
  tiempoTotalMin: i === 0 ? 660 : 60,
}))
const aeronaves: AeronaveParaReporte[] = [
  { id: 'a1', matricula: 'HK5429', modelo: 'C208B', activa: true },
  { id: 'a2', matricula: 'HK900', modelo: 'B200', activa: true },
]
const vuelos: VueloParaReporte[] = ['2026-03-10', '2026-12-04', '2026-12-05'].map((fecha, i) => ({
  fecha,
  numeroHoja: String(100 + i),
  aeronaveId: i === 2 ? 'a2' : 'a1',
  origen: 'SKBO',
  destino: 'SKAR',
  horaEncendido: '15:10:00',
  horaApagado: '16:54:00',
  horaDespegue: '15:24:00',
  horaAterrizaje: '16:49:00',
  referenciaHoraria: 'COL',
  tiempoTotalMin: 104,
  tiempoVueloMin: 85,
  pilotoId: 'p1',
  copilotoId: 'p2',
  operador: 'PRUEBA Operador',
  observaciones: null,
}))
const dias: DiaDeProgramacion[] = pilotos.map((p, i) => ({
  tripulanteId: p.id,
  fecha: `2026-12-0${i + 1}`,
  estadoProgramado: 'vuelo',
  estadoCumplido: i === 0 ? 'reserva' : null,
}))

export type Huellas = Record<string, string>

async function huellasDe(datos: Uint8Array): Promise<Huellas> {
  const zip = await JSZip.loadAsync(datos)
  const huellas: Huellas = {}
  for (const ruta of Object.keys(zip.files).sort()) {
    if (zip.files[ruta].dir) continue
    const bytes = await zip.files[ruta].async('uint8array')
    huellas[ruta] = createHash('sha256').update(bytes).digest('hex')
  }
  return huellas
}

/** Los cuatro libros de diciembre de 2026 con datos fijos y la huella de cada parte. */
export async function huellasDeLosLibros(): Promise<Record<string, Huellas>> {
  const filas = filasDeControl(vuelos, aeronaves, pilotos, '2026-12')
  const control = await generarLibroControl(leerPlantilla('control-vuelos'), {
    encabezado,
    filas,
    aeronaves: aeronavesDelControl(aeronaves, filas),
    generadoSerial: serialDeFecha('2026-12-05'),
    generadoTexto: '05/12/2026 09:00',
  })
  const horas = await generarLibroHoras(leerPlantilla('horas-pilotos'), {
    encabezado,
    meses: mesesDeHoras(pilotos, vuelosDeHoras, [], '2026-12'),
  })
  const libros: Record<string, Huellas> = {
    control: await huellasDe(control.datos),
    horas: await huellasDe(horas.datos),
  }
  for (const variante of ['cumplida', 'programada'] as const) {
    const prog = await generarLibroProgramacion(leerPlantilla('programacion-pilotos'), {
      encabezado,
      variante,
      meses: mesesDeProgramacion(pilotos, dias, vuelosDeHoras, [], 2026, variante),
    })
    libros[variante] = await huellasDe(prog.datos)
  }
  return libros
}
