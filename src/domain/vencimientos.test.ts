import {
  alertasDeTodos,
  alertasDeTripulante,
  certificadosVigentes,
  estadoDeVencimiento,
  etiquetaDeCertificado,
  fechaDeVencimiento,
  sumarMeses,
  type CertificadoTripulante,
  type TripulanteConCertificados,
} from './vencimientos'

const cert = (
  c: Partial<CertificadoTripulante> & Pick<CertificadoTripulante, 'tipo'>,
): CertificadoTripulante => ({
  fecha: null,
  vigenciaMeses: null,
  ...c,
})

describe('sumarMeses (addM)', () => {
  it.each([
    ['2026-01-31', 1, '2026-02-28'],
    ['2028-01-31', 1, '2028-02-29'], // bisiesto
    ['2026-03-31', 1, '2026-04-30'],
    ['2026-08-31', 1, '2026-09-30'],
    ['2026-03-31', -1, '2026-02-28'],
    ['2026-05-15', 12, '2027-05-15'],
    ['2026-12-10', 1, '2027-01-10'], // cambio de año
    ['2026-02-28', 24, '2028-02-28'],
    ['2028-02-29', 12, '2029-02-28'],
    ['2026-06-15', 0, '2026-06-15'],
  ])('%s + %i meses = %s', (fecha, meses, esperado) =>
    expect(sumarMeses(fecha, meses)).toBe(esperado),
  )

  it('rechaza fechas y meses inválidos', () => {
    expect(() => sumarMeses('2026/01/01', 1)).toThrow(RangeError)
    expect(() => sumarMeses('2026-01-01', 1.5)).toThrow(RangeError)
  })
})

describe('fechaDeVencimiento (medVenc, RV, cwItems)', () => {
  it.each([
    [cert({ tipo: 'medico', fecha: '2026-01-31', vigenciaMeses: 6 }), '2026-07-31'],
    [cert({ tipo: 'medico', fecha: '2026-01-31', vigenciaMeses: 12 }), '2027-01-31'],
    [cert({ tipo: 'chequeo_vuelo', fecha: '2026-08-31', vigenciaMeses: 6 }), '2027-02-28'],
    [cert({ tipo: 'simulador', fecha: '2026-03-10' }), '2026-09-10'],
    [cert({ tipo: 'crm', fecha: '2026-03-10' }), '2028-03-10'],
    [cert({ tipo: 'ditching', fecha: '2026-03-10' }), '2028-03-10'],
    [cert({ tipo: 'evacuacion', fecha: '2026-03-10' }), '2028-03-10'],
    [cert({ tipo: 'mercancias_peligrosas', fecha: '2026-03-10' }), '2028-03-10'],
    [cert({ tipo: 'otro_curso', fecha: '2026-03-10', vigenciaMeses: 18 }), '2027-09-10'],
  ])('%j vence %s', (c, vence) => expect(fechaDeVencimiento(c)).toBe(vence))

  it('no vence: curso de tierra, sin fecha, sin vigencia u otro curso con 0 meses', () => {
    expect(fechaDeVencimiento(cert({ tipo: 'curso_tierra', fecha: '2026-03-10' }))).toBeNull()
    expect(fechaDeVencimiento(cert({ tipo: 'crm' }))).toBeNull()
    expect(fechaDeVencimiento(cert({ tipo: 'medico', fecha: '2026-03-10' }))).toBeNull()
    expect(
      fechaDeVencimiento(cert({ tipo: 'otro_curso', fecha: '2026-03-10', vigenciaMeses: 0 })),
    ).toBeNull()
  })
})

describe('estadoDeVencimiento (cwSt) con hoy = 2026-12-03', () => {
  const hoy = '2026-12-03'
  it.each([
    ['2026-12-02', 'rojo', 'vencido'],
    ['2026-12-03', 'rojo', 'vence_1_mes'], // vence hoy: aún no ha vencido
    ['2027-01-03', 'rojo', 'vence_1_mes'], // exactamente 1 mes
    ['2027-01-04', 'ambar', 'vence_2_meses'],
    ['2027-02-03', 'ambar', 'vence_2_meses'], // exactamente 2 meses
    ['2027-02-04', 'verde', null],
  ] as const)('vence %s → %s (%s)', (vence, estado, motivo) => {
    expect(estadoDeVencimiento(vence, hoy, 'medico')).toEqual({ estado, motivo })
  })

  it('otros cursos: ámbar a 2 meses o menos y rojo solo al vencer', () => {
    expect(estadoDeVencimiento('2026-12-03', hoy, 'otro_curso')).toEqual({
      estado: 'ambar',
      motivo: 'vence_2_meses',
    })
    expect(estadoDeVencimiento('2027-01-03', hoy, 'otro_curso')).toEqual({
      estado: 'ambar',
      motivo: 'vence_2_meses',
    })
    expect(estadoDeVencimiento('2026-12-02', hoy, 'otro_curso')).toEqual({
      estado: 'rojo',
      motivo: 'vencido',
    })
  })

  it('fin de mes: hoy 31 de enero + 1 mes = 28 de febrero', () => {
    expect(estadoDeVencimiento('2027-02-28', '2027-01-31', 'medico').estado).toBe('rojo')
    expect(estadoDeVencimiento('2027-03-01', '2027-01-31', 'medico').estado).toBe('ambar')
  })
})

describe('etiquetaDeCertificado (cwItems)', () => {
  it.each([
    [cert({ tipo: 'medico' }), 'Certificado médico'],
    [
      cert({ tipo: 'chequeo_vuelo', equipo: 'C208', posicion: 'Piloto' }),
      'Chequeo de vuelo C208 Piloto',
    ],
    [cert({ tipo: 'chequeo_vuelo' }), 'Chequeo de vuelo '],
    [cert({ tipo: 'simulador', equipo: 'B1900' }), 'Simulador B1900'],
    [cert({ tipo: 'simulador' }), 'Simulador '],
    [cert({ tipo: 'crm' }), 'Curso CRM'],
    [cert({ tipo: 'ditching' }), 'Curso Ditching'],
    [cert({ tipo: 'evacuacion' }), 'Curso Evacuación'],
    [cert({ tipo: 'mercancias_peligrosas' }), 'Curso Mercancías peligrosas'],
    [cert({ tipo: 'otro_curso', nombreCurso: 'Primeros auxilios' }), 'Curso Primeros auxilios'],
    [cert({ tipo: 'otro_curso' }), 'Curso otro'],
    [cert({ tipo: 'curso_tierra', equipo: 'C208' }), 'Curso de tierra C208'],
  ])('%j → %j', (c, etiqueta) => expect(etiquetaDeCertificado(c)).toBe(etiqueta))
})

describe('certificadosVigentes (solo el más reciente de cada grupo)', () => {
  it('médico y cursos fijos: el más reciente por tipo', () => {
    const viejo = cert({ tipo: 'medico', fecha: '2025-01-10', vigenciaMeses: 12 })
    const nuevo = cert({ tipo: 'medico', fecha: '2026-01-10', vigenciaMeses: 12 })
    expect(certificadosVigentes([nuevo, viejo])).toEqual([nuevo])
  })
  it('chequeos: por aeronave + posición (sin distinguir mayúsculas ni espacios)', () => {
    const a1 = cert({
      tipo: 'chequeo_vuelo',
      fecha: '2025-05-01',
      vigenciaMeses: 12,
      equipo: 'C208',
      posicion: 'Piloto',
    })
    const a2 = cert({
      tipo: 'chequeo_vuelo',
      fecha: '2026-05-01',
      vigenciaMeses: 12,
      equipo: ' c208 ',
      posicion: 'PILOTO',
    })
    const b = cert({
      tipo: 'chequeo_vuelo',
      fecha: '2025-05-01',
      vigenciaMeses: 12,
      equipo: 'C208',
      posicion: 'Copiloto',
    })
    expect(certificadosVigentes([a1, b, a2])).toEqual([a2, b])
  })
  it('empate de fecha con una fila sin vencimiento: gana la que vence', () => {
    const sinVigencia = cert({ tipo: 'medico', fecha: '2026-01-10' })
    const conVigencia = cert({ tipo: 'medico', fecha: '2026-01-10', vigenciaMeses: 6 })
    expect(certificadosVigentes([sinVigencia, conVigencia])).toEqual([conVigencia])
    expect(certificadosVigentes([conVigencia, sinVigencia])).toEqual([conVigencia])
  })

  it('simulador por equipo y otros cursos por nombre', () => {
    const s1 = cert({ tipo: 'simulador', fecha: '2025-01-01', equipo: 'X' })
    const s2 = cert({ tipo: 'simulador', fecha: '2025-06-01', equipo: 'Y' })
    const o1 = cert({
      tipo: 'otro_curso',
      fecha: '2025-01-01',
      vigenciaMeses: 12,
      nombreCurso: 'A',
    })
    const o2 = cert({
      tipo: 'otro_curso',
      fecha: '2026-01-01',
      vigenciaMeses: 12,
      nombreCurso: 'a',
    })
    expect(certificadosVigentes([s1, s2, o1, o2])).toEqual([s1, s2, o2])
  })
  it('las filas sin fecha no reemplazan a una con fecha; empate de fecha: el vencimiento más lejano', () => {
    const conFecha = cert({ tipo: 'medico', fecha: '2026-01-10', vigenciaMeses: 6 })
    const sinFecha = cert({ tipo: 'medico', vigenciaMeses: 12 })
    const mismaFecha = cert({ tipo: 'medico', fecha: '2026-01-10', vigenciaMeses: 12 })
    expect(certificadosVigentes([sinFecha, conFecha])).toEqual([conFecha])
    expect(certificadosVigentes([conFecha, sinFecha])).toEqual([conFecha])
    expect(certificadosVigentes([conFecha, mismaFecha])).toEqual([mismaFecha])
    expect(certificadosVigentes([mismaFecha, conFecha])).toEqual([mismaFecha])
  })
})

describe('alertas', () => {
  const hoy = '2026-12-03'
  const ana: TripulanteConCertificados = {
    id: 't1',
    nombre: 'Ana',
    cargo: 'piloto',
    certificados: [
      cert({ tipo: 'crm', fecha: '2025-01-20' }), // vence 2027-01-20 → ámbar
      cert({ tipo: 'medico', fecha: '2025-12-01', vigenciaMeses: 12 }), // vence 2026-12-01 → rojo vencido
      cert({ tipo: 'curso_tierra', fecha: '2020-01-01' }), // no vence
      cert({ tipo: 'simulador', fecha: '2026-11-01', equipo: 'X' }), // vence 2027-05-01 → verde
      cert({ tipo: 'otro_curso', fecha: '2026-06-03', vigenciaMeses: 6, nombreCurso: 'B' }), // vence 2026-12-03 → ámbar
    ],
  }

  it('de un tripulante: solo ámbar y rojo, en el orden del prototipo (médico, …, cursos, otros)', () => {
    const a = alertasDeTripulante(ana, hoy)
    expect(a.map((x) => [x.etiqueta, x.vence, x.estado, x.motivo])).toEqual([
      ['Certificado médico', '2026-12-01', 'rojo', 'vencido'],
      ['Curso CRM', '2027-01-20', 'ambar', 'vence_2_meses'],
      ['Curso B', '2026-12-03', 'ambar', 'vence_2_meses'],
    ])
    expect(a[0]).toMatchObject({ tripulanteId: 't1', nombre: 'Ana', cargo: 'piloto' })
  })

  it('de todos: rojo primero y luego por fecha; empates en orden de cargo y nombre', () => {
    const beto: TripulanteConCertificados = {
      id: 't2',
      nombre: 'Beto',
      cargo: 'copiloto',
      certificados: [cert({ tipo: 'medico', fecha: '2025-12-20', vigenciaMeses: 12 })], // 2026-12-20 → rojo 1 mes
    }
    const carla: TripulanteConCertificados = {
      id: 't3',
      nombre: 'Carla',
      cargo: 'piloto',
      certificados: [cert({ tipo: 'crm', fecha: '2025-01-20' })], // 2027-01-20 → ámbar (igual que Ana)
    }
    const todas = alertasDeTodos([beto, carla, ana], hoy)
    expect(todas.map((x) => [x.nombre, x.etiqueta, x.estado])).toEqual([
      ['Ana', 'Certificado médico', 'rojo'],
      ['Beto', 'Certificado médico', 'rojo'],
      ['Ana', 'Curso B', 'ambar'],
      ['Ana', 'Curso CRM', 'ambar'],
      ['Carla', 'Curso CRM', 'ambar'],
    ])
  })
})
