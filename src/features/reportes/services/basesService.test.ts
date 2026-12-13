import { ErrorDeDatos } from '@/lib/errores'
import { controlSimulado, errorPostgrest } from '@/test/supabaseSimulado'
import { consultarBases, generarLibroDeBases } from './basesService'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

beforeEach(() => {
  controlSimulado.reiniciar()
  controlSimulado.sembrar('aeronaves', [
    {
      id: 'a1',
      matricula: 'HK900',
      modelo: 'C208',
      intervalo_servicio_min: 3000,
      horas_iniciales_min: 0,
      servicio_base_min: 120,
      activa: true,
    },
  ])
  controlSimulado.sembrar('tripulantes', [
    {
      id: 'p1',
      nombre: 'PRUEBA Piloto',
      cargo: 'piloto',
      documento_identidad: '123',
      fecha_vinculacion: '2026-01-01',
      activo: true,
    },
    {
      id: 'p2',
      nombre: 'PRUEBA Copiloto',
      cargo: 'copiloto',
      documento_identidad: null,
      fecha_vinculacion: null,
      activo: false,
    },
  ])
  controlSimulado.sembrar('vuelos', [
    {
      fecha: '2026-12-04',
      numero_hoja: '7',
      aeronave_id: 'a1',
      piloto_id: 'p1',
      copiloto_id: 'p2',
      origen: 'SKAR',
      destino: 'SKAR',
      hora_encendido: '08:00:00',
      hora_apagado: '09:30:00',
      referencia_horaria: 'UTC',
      tiempo_total_min: 90,
      tiempo_vuelo_min: 80,
    },
    { fecha: '2026-12-05', aeronave_id: 'otra', piloto_id: 'p1', origen: 'SKAR', destino: 'SKAR' },
  ])
  controlSimulado.sembrar('programacion_dias', [
    { tripulante_id: 'p1', fecha: '2026-12-04', estado_programado: 'vuelo', estado_cumplido: null },
  ])
  controlSimulado.sembrar('horas_importadas', [
    { tripulante_id: 'p1', fecha: '2026-11-04', minutos: 60, fuente: 'Excel' },
  ])
  controlSimulado.sembrar('aeropuertos', [
    { codigo_oaci: 'SKAR', descripcion: 'El Edén, Armenia', activo: true },
  ])
})

describe('consultarBases', () => {
  it('devuelve las seis tablas con nombres en lugar de ids', async () => {
    const tablas = await consultarBases()
    expect(tablas.map((t) => t.nombre)).toEqual([
      'Vuelos',
      'Tripulantes',
      'Aeronaves',
      'Programación',
      'Horas importadas',
      'Aeropuertos',
    ])
    for (const t of tablas) {
      for (const fila of t.filas) expect(fila).toHaveLength(t.columnas.length)
    }
    const [vuelos, tripulantes, aeronaves, programacion, importadas, aeropuertos] = tablas
    const c = (nombre: string) => vuelos.columnas.indexOf(nombre)
    expect(vuelos.filas).toHaveLength(2)
    expect(vuelos.filas[0][c('Matrícula')]).toBe('HK900')
    expect(vuelos.filas[0][c('Piloto')]).toBe('PRUEBA Piloto')
    expect(vuelos.filas[0][c('Copiloto')]).toBe('PRUEBA Copiloto')
    expect(vuelos.filas[0][c('Encendido')]).toBe('08:00')
    expect(vuelos.filas[0][c('Apagado')]).toBe('09:30')
    // La referencia de las horas; sin columna (vuelo anterior) cuenta como COL.
    expect(c('Referencia')).toBe(c('Aterrizaje') + 1)
    expect(vuelos.filas[0][c('Referencia')]).toBe('UTC')
    expect(vuelos.filas[1][c('Referencia')]).toBe('COL')
    expect(vuelos.filas[0][c('Tiempo total')]).toEqual({ duracionMin: 90 })
    expect(vuelos.filas[0][c('Visual')]).toBeNull()
    // Sin copiloto ni horas: celdas vacías; matrícula desconocida: el id.
    expect(vuelos.filas[1][c('Copiloto')]).toBeNull()
    expect(vuelos.filas[1][c('Encendido')]).toBeNull()
    expect(vuelos.filas[1][c('Matrícula')]).toBe('otra')
    expect(tripulantes.filas.map((f) => f[0])).toEqual(['PRUEBA Copiloto', 'PRUEBA Piloto'])
    expect(aeronaves.filas[0]).toEqual([
      'HK900',
      'C208',
      { duracionMin: 3000 },
      { duracionMin: 0 },
      { duracionMin: 120 },
      true,
    ])
    expect(programacion.filas[0]).toEqual(['2026-12-04', 'PRUEBA Piloto', 'vuelo', null])
    expect(importadas.filas[0]).toEqual([
      '2026-11-04',
      'PRUEBA Piloto',
      { duracionMin: 60 },
      'Excel',
    ])
    expect(aeropuertos.filas[0]).toEqual(['SKAR', 'El Edén, Armenia', true])
  })

  it('un tripulante sin ficha visible se muestra con su id', async () => {
    controlSimulado.vaciar('tripulantes')
    const [vuelos] = await consultarBases()
    expect(vuelos.filas[0][vuelos.columnas.indexOf('Piloto')]).toBe('p1')
  })

  it('un error al leer una tabla se informa en español', async () => {
    controlSimulado.fallar('horas_importadas', 'select', errorPostgrest('42501'))
    await expect(consultarBases()).rejects.toBeInstanceOf(ErrorDeDatos)
  })
})

describe('generarLibroDeBases', () => {
  it('genera el libro con el nombre del día en hora de Colombia', async () => {
    const tablas = await consultarBases()
    // 2026-12-07 03:00 UTC = 2026-12-06 22:00 en Bogotá
    const libro = await generarLibroDeBases(tablas, new Date('2026-12-07T03:00:00Z'))
    expect(libro.nombre).toBe('bases-de-datos-2026-12-06.xlsx')
    // Un .xlsx es un zip: empieza con "PK".
    expect(String.fromCharCode(libro.datos[0], libro.datos[1])).toBe('PK')
  })
})
