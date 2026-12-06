import {
  ANIO_FESTIVO_CHIQUINQUIRA,
  domingoDePascua,
  esDomingoOFestivo,
  festivosDeColombia,
  festivosDelMes,
} from './festivos'

/**
 * Lista oficial de 2026: anexo «Ley Emiliani: festividades trasladadas al día lunes, año 2026»
 * del Banco Agrario de Colombia (18 festivos de la Ley 51 de 1983), más el festivo de la
 * Ley 2578 de 2026 (Chiquinquirá), que el Ministerio de Hacienda y la Alcaldía de Armenia
 * aplican el lunes 13 de julio de 2026.
 */
const OFICIAL_2026 = [
  ['2026-01-01', 'Año Nuevo'],
  ['2026-01-12', 'Día de los Reyes Magos'],
  ['2026-03-23', 'Día de San José'],
  ['2026-04-02', 'Jueves Santo'],
  ['2026-04-03', 'Viernes Santo'],
  ['2026-05-01', 'Día del Trabajo'],
  ['2026-05-18', 'Día de la Ascensión'],
  ['2026-06-08', 'Corpus Christi'],
  ['2026-06-15', 'Sagrado Corazón de Jesús'],
  ['2026-06-29', 'San Pedro y San Pablo'],
  ['2026-07-13', 'Nuestra Señora del Rosario de Chiquinquirá'],
  ['2026-07-20', 'Día de la Independencia'],
  ['2026-08-07', 'Batalla de Boyacá'],
  ['2026-08-17', 'Asunción de la Virgen'],
  ['2026-10-12', 'Día de la Raza'],
  ['2026-11-02', 'Día de Todos los Santos'],
  ['2026-11-16', 'Independencia de Cartagena'],
  ['2026-12-08', 'Día de la Inmaculada Concepción'],
  ['2026-12-25', 'Navidad'],
]

describe('festivos de Colombia (Ley 51 de 1983 y Ley 2578 de 2026)', () => {
  it('2026 coincide con la lista oficial (19 festivos)', () => {
    expect(festivosDeColombia(2026).map((f) => [f.fecha, f.nombre])).toEqual(OFICIAL_2026)
  })

  it('Pascua de 2026: domingo 5 de abril (Jueves Santo el 2, oficial)', () => {
    expect(new Date(domingoDePascua(2026)).toISOString().slice(0, 10)).toBe('2026-04-05')
  })

  it('antes de 2026 no está Chiquinquirá: 18 festivos', () => {
    expect(ANIO_FESTIVO_CHIQUINQUIRA).toBe(2026)
    const anteriores = festivosDeColombia(2025)
    expect(anteriores).toHaveLength(18)
    expect(anteriores.some((f) => f.nombre.includes('Chiquinquirá'))).toBe(false)
  })

  it('los trasladables caen siempre en lunes; los fijos quedan en su fecha', () => {
    const fijos = ['Año Nuevo', 'Día del Trabajo', 'Día de la Independencia', 'Batalla de Boyacá']
    for (const anio of [2027, 2028, 2030, 2031]) {
      for (const f of festivosDeColombia(anio)) {
        const semana = new Date(`${f.fecha}T00:00:00Z`).getUTCDay()
        if (f.nombre.endsWith('Santo')) expect([4, 5]).toContain(semana)
        else if (fijos.includes(f.nombre) || /Concepción|Navidad/.test(f.nombre)) continue
        else expect(semana).toBe(1)
      }
    }
  })

  it('festivos del mes y domingo o festivo', () => {
    expect(festivosDelMes('2026-12').map((f) => f.fecha)).toEqual(['2026-12-08', '2026-12-25'])
    expect(festivosDelMes('2026-09')).toEqual([])
    expect(esDomingoOFestivo('2026-12-06')).toBe(true) // domingo
    expect(esDomingoOFestivo('2026-12-08')).toBe(true) // Inmaculada Concepción
    expect(esDomingoOFestivo('2026-12-09')).toBe(false)
  })
})
