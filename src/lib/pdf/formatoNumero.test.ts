import { codigoDeFormato, formatearValor } from './formatoNumero'

/** Serial de Excel del 5/12/2026 (sábado). */
const SABADO_5_DIC_2026 = 46361
const HORA = 1 / 24
const MINUTO = 1 / 1440

describe('formatearValor: lo que muestra Excel', () => {
  it('textos, vacíos y booleanos', () => {
    expect(formatearValor('Capt. Ana Piloto', 'General')).toBe('Capt. Ana Piloto')
    expect(formatearValor(null, '0.00')).toBe('')
    expect(formatearValor(true, 'General')).toBe('VERDADERO')
    expect(formatearValor(false, 'General')).toBe('FALSO')
  })

  it('General: enteros, decimales con coma y 10 cifras significativas', () => {
    expect(formatearValor(42, 'General')).toBe('42')
    expect(formatearValor(1.5, 'General')).toBe('1,5')
    expect(formatearValor(-3.25, 'General')).toBe('-3,25')
    expect(formatearValor(1 / 3, 'General')).toBe('0,3333333333')
  })

  it('horas: h:mm, [h]:mm acumuladas y h:mm:ss', () => {
    expect(formatearValor(5 * HORA, 'h:mm')).toBe('5:00')
    expect(formatearValor(4 * HORA + 40 * MINUTO, 'h:mm')).toBe('4:40')
    // [h] no vuelve a cero a las 24 h (total del mes).
    expect(formatearValor(27 * HORA + 5 * MINUTO, '[h]:mm')).toBe('27:05')
    expect(formatearValor(27 * HORA + 5 * MINUTO, 'h:mm')).toBe('3:05')
    expect(formatearValor(HORA + 2 * MINUTO + 3 / 86400, 'h:mm:ss')).toBe('1:02:03')
    expect(formatearValor(0, '[h]:mm')).toBe('0:00')
  })

  it('fechas: dd/mm/yyyy, día, mes abreviado y fecha larga del sistema en español', () => {
    expect(formatearValor(SABADO_5_DIC_2026, 'dd/mm/yyyy')).toBe('05/12/2026')
    expect(formatearValor(SABADO_5_DIC_2026, 'd')).toBe('5')
    expect(formatearValor(SABADO_5_DIC_2026, 'mmm-yy')).toBe('dic-26')
    expect(formatearValor(SABADO_5_DIC_2026, 'dddd')).toBe('sábado')
    expect(formatearValor(SABADO_5_DIC_2026, 'ddd')).toBe('sáb')
    expect(formatearValor(SABADO_5_DIC_2026, 'mmmm')).toBe('diciembre')
    expect(formatearValor(SABADO_5_DIC_2026, '[$-F800]dddd, mmmm dd, yyyy')).toBe(
      'sábado, 5 de diciembre de 2026',
    )
  })

  it('"mm" después de la hora son minutos, no el mes', () => {
    expect(formatearValor(SABADO_5_DIC_2026 + 8 * HORA + 7 * MINUTO, 'dd/mm/yyyy h:mm')).toBe(
      '05/12/2026 8:07',
    )
  })

  it('números: decimales, miles con punto, porcentaje y secciones', () => {
    expect(formatearValor(1234.5, '#,##0.00')).toBe('1.234,50')
    expect(formatearValor(7, '0')).toBe('7')
    expect(formatearValor(1.22, '0%')).toBe('122%')
    expect(formatearValor(-5, '0;(0)')).toBe('(5)')
    expect(formatearValor(0, '0;-0;"cero"')).toBe('cero')
  })

  it('códigos de formato integrados y propios del libro', () => {
    expect(codigoDeFormato(20, new Map())).toBe('h:mm')
    expect(codigoDeFormato(14, new Map())).toBe('dd/mm/yyyy')
    expect(codigoDeFormato(164, new Map([[164, '[h]:mm']]))).toBe('[h]:mm')
    expect(codigoDeFormato(999, new Map())).toBe('General')
  })
})
