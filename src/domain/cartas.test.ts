import {
  asuntoDeCertificacion,
  asuntoDeEstadistica,
  bloquesDeEstadistica,
  cartaDeCertificacion,
  cartaDeEstadistica,
  DESTINATARIO_DE_CERTIFICACION,
  DESTINATARIO_DE_ESTADISTICA,
  errorDelPeriodo,
  estadisticaDelMes,
  fechaLarga,
  horasPorAeronave,
  lineaDeFecha,
  lineasDeDestinatario,
  NOTA_SOLICITADA_POR_TRIPULANTE,
  nombreDeArchivoDeCertificacion,
  nombreDeArchivoDeEstadistica,
  parrafoDeCertificacion,
  parrafoDeEstadistica,
  periodoDeCertificacion,
  SIN_TIPO_DE_VUELO,
  tablaDeCertificacion,
  totalDeHoras,
  textoDeExpedicion,
  textoDeLicencias,
  type AeronaveDeLaCarta,
  type CompaniaDeLaCarta,
  type VueloCertificado,
  type VueloParaEstadistica,
} from './cartas'

const compania: CompaniaDeLaCarta = {
  nombre: 'Aerolínea de Prueba S.A.S.',
  direccion: 'Calle 26 # 100-10, Bogotá',
  web: 'www.prueba.com.co',
  ciudad: 'Bogotá D.C.',
  directorOperaciones: 'Capt. Juan Director',
}

describe('fechas y destinatario', () => {
  it('fecha larga en español', () => {
    expect(fechaLarga('2026-12-05')).toBe('5 de diciembre de 2026')
    expect(fechaLarga('2027-01-31')).toBe('31 de enero de 2027')
    expect(() => fechaLarga('5/12/2026')).toThrow('Fecha inválida')
    expect(() => fechaLarga('2026-13-01')).toThrow('Fecha inválida')
  })

  it('línea de fecha con la ciudad; sin ciudad, solo la fecha', () => {
    expect(lineaDeFecha('Bogotá D.C.', '2026-12-05')).toBe('Bogotá D.C., 5 de diciembre de 2026')
    expect(lineaDeFecha('  ', '2026-12-05')).toBe('5 de diciembre de 2026')
  })

  it('destinatario: un renglón por línea; vacío → el texto por defecto', () => {
    expect(lineasDeDestinatario(' Señores\n\n Aerocivil \n', 'X')).toEqual(['Señores', 'Aerocivil'])
    expect(lineasDeDestinatario('   ', 'X')).toEqual(['X'])
    expect(lineasDeDestinatario(null, 'X')).toEqual(['X'])
    expect(lineasDeDestinatario(undefined, 'X')).toEqual(['X'])
  })
})

describe('certificación de horas', () => {
  const diciembre = { desde: '2026-12-01', hasta: '2026-12-31' }
  const aeronaves = new Map<string, AeronaveDeLaCarta>([
    ['a900', { matricula: 'HK900', modelo: 'B200' }],
    ['a1000', { matricula: 'HK1000', modelo: '  ' }],
    ['a901', { matricula: 'HK901', modelo: 'C208B' }],
    ['a77', { matricula: 'HK77', modelo: 'PA31' }],
  ])
  const vuelo = (
    fecha: string,
    aeronaveId: string,
    pilotoId: string,
    copilotoId: string | null,
    tiempoTotalMin: number,
  ): VueloCertificado => ({ fecha, aeronaveId, pilotoId, copilotoId, tiempoTotalMin })
  const vuelos: VueloCertificado[] = [
    vuelo('2026-11-30', 'a900', 'p', null, 999), // fuera del periodo
    vuelo('2026-12-01', 'a901', 'p', 'c', 104),
    vuelo('2026-12-15', 'a900', 'c', 'p', 61),
    vuelo('2026-12-31', 'a900', 'p', null, 30),
    vuelo('2026-12-20', 'a1000', 'p', null, 45),
    vuelo('2026-12-21', 'sin-registro', 'c', 'p', 15),
    vuelo('2026-12-10', 'a77', 'otro', 'otro2', 50), // sin él
    vuelo('2026-12-11', 'a77', 'p', null, 0), // con él, pero 0:00: HK77 no sale
    vuelo('2027-01-01', 'a77', 'p', null, 999), // fuera del periodo
  ]

  it('periodo válido', () => {
    expect(errorDelPeriodo(diciembre)).toBeNull()
    expect(errorDelPeriodo({ desde: '2026-12-01', hasta: '2026-12-01' })).toBeNull()
    expect(errorDelPeriodo({ desde: '', hasta: '2026-12-01' })).toBe(
      'Elige la fecha inicial y la final.',
    )
    expect(errorDelPeriodo({ desde: '2026-02-30', hasta: '2026-12-01' })).toBe(
      'Escribe las fechas como AAAA-MM-DD.',
    )
    expect(errorDelPeriodo({ desde: '2026-12-01', hasta: 'mañana' })).toBe(
      'Escribe las fechas como AAAA-MM-DD.',
    )
    expect(errorDelPeriodo({ desde: '2026-12-02', hasta: '2026-12-01' })).toBe(
      'La fecha final no puede ser anterior a la inicial.',
    )
  })

  it('horas por aeronave: suma como piloto y como copiloto, solo con horas, por matrícula', () => {
    expect(horasPorAeronave(vuelos, 'p', diciembre, aeronaves)).toEqual([
      { aeronave: 'HK900 · B200', matricula: 'HK900', totalMin: 91 },
      { aeronave: 'HK901 · C208B', matricula: 'HK901', totalMin: 104 },
      { aeronave: 'HK1000', matricula: 'HK1000', totalMin: 45 },
      { aeronave: 'sin-registro', matricula: 'sin-registro', totalMin: 15 },
    ])
    expect(horasPorAeronave(vuelos, 'c', diciembre, aeronaves).map((f) => f.totalMin)).toEqual([
      61, 104, 15,
    ])
    expect(horasPorAeronave(vuelos, 'nadie', diciembre, aeronaves)).toEqual([])
    // Las fechas del periodo cuentan completas.
    const unDia = { desde: '2026-12-31', hasta: '2026-12-31' }
    expect(horasPorAeronave(vuelos, 'p', unDia, aeronaves)).toEqual([
      { aeronave: 'HK900 · B200', matricula: 'HK900', totalMin: 30 },
    ])
  })

  it('el total del cuadro es el tiempo total de todos sus vuelos del periodo', () => {
    for (const tripulante of ['p', 'c', 'otro', 'otro2', 'nadie']) {
      for (const periodo of [diciembre, { desde: '2026-11-01', hasta: '2027-01-31' }]) {
        const esperado = vuelos
          .filter((v) => v.fecha >= periodo.desde && v.fecha <= periodo.hasta)
          .filter((v) => v.pilotoId === tripulante || v.copilotoId === tripulante)
          .reduce((suma, v) => suma + v.tiempoTotalMin, 0)
        expect(totalDeHoras(horasPorAeronave(vuelos, tripulante, periodo, aeronaves))).toBe(
          esperado,
        )
      }
    }
  })

  it('cuadro: aeronave y horas voladas en HH:MM, con el total en negrita', () => {
    expect(tablaDeCertificacion(horasPorAeronave(vuelos, 'p', diciembre, aeronaves))).toEqual({
      encabezados: ['Aeronave', 'Horas voladas (HH:MM)'],
      filas: [
        ['HK900 · B200', '01:31'],
        ['HK901 · C208B', '01:44'],
        ['HK1000', '00:45'],
        ['sin-registro', '00:15'],
        ['Total', '04:15'],
      ],
      anchos: [0.65, 0.35],
      alineacion: ['izquierda', 'derecha'],
      ultimaEnNegrita: true,
    })
  })

  it('licencias: tipo y número; se omiten las partes vacías', () => {
    expect(
      textoDeLicencias([
        { tipo: 'PCA', numero: '1234' },
        { tipo: ' ', numero: '99' },
        { tipo: 'PTL', numero: null },
        { tipo: null, numero: '  ' },
      ]),
    ).toBe('PCA No. 1234, No. 99, PTL')
    expect(textoDeLicencias([])).toBe('')
  })

  it('asunto: CAPT. y el nombre, con las fechas largas', () => {
    expect(asuntoDeCertificacion({ nombre: 'PRUEBA Piloto', ...diciembre })).toBe(
      'CERTIFICACIÓN DE HORAS DE VUELO - CAPT. PRUEBA PILOTO - PERIODO DEL 1 DE DICIEMBRE DE 2026 AL 31 DE DICIEMBRE DE 2026',
    )
  })

  it('párrafo: «el Capt.» para todos, con documento y licencia; sin ellos no se inventa nada', () => {
    const base = { compania: compania.nombre, nombre: 'PRUEBA Piloto', ...diciembre }
    expect(
      parrafoDeCertificacion(
        { ...base, documento: '79.000.000', licencias: [{ tipo: 'PCA', numero: '1234' }] },
        true,
      ),
    ).toBe(
      'Por medio de la presente, la Dirección de Operaciones de Aerolínea de Prueba S.A.S. certifica que el Capt.\u00A0PRUEBA PILOTO, identificado(a) con documento de identidad No. 79.000.000, titular de la licencia PCA No. 1234, registró las siguientes horas de vuelo por aeronave entre el 1 de diciembre de 2026 y el 31 de diciembre de 2026, de acuerdo con los reportes de vuelo de la compañía:',
    )
    const sinDatos = parrafoDeCertificacion(
      { ...base, compania: ' ', documento: null, licencias: [] },
      true,
    )
    expect(sinDatos).toContain(
      'Operaciones de la compañía certifica que el Capt.\u00A0PRUEBA PILOTO, registró las siguientes horas de vuelo por aeronave',
    )
    expect(sinDatos).not.toMatch(/Capitán|Copiloto|piloto /)
  })

  it('párrafo sin horas en el periodo: dice que no registró horas', () => {
    expect(
      parrafoDeCertificacion(
        { compania: compania.nombre, nombre: 'Ana', documento: '1', licencias: [], ...diciembre },
        false,
      ),
    ).toBe(
      'Por medio de la presente, la Dirección de Operaciones de Aerolínea de Prueba S.A.S. certifica que el Capt.\u00A0ANA, identificado(a) con documento de identidad No. 1, no registró horas de vuelo entre el 1 de diciembre de 2026 y el 31 de diciembre de 2026, de acuerdo con los reportes de vuelo de la compañía.',
    )
  })

  it('expedición y nombre del archivo', () => {
    expect(textoDeExpedicion('2026-12-05')).toBe(
      'La presente certificación se expide el 5 de diciembre de 2026.',
    )
    expect(nombreDeArchivoDeCertificacion(' José Pérez-Ñoño ', diciembre)).toBe(
      'CERTIFICACION_HORAS_JOSE_PEREZ_NONO_2026-12-01_2026-12-31.pdf',
    )
  })

  it('lee el periodo del nombre del archivo; si no lo trae o no es válido, null', () => {
    expect(
      periodoDeCertificacion(nombreDeArchivoDeCertificacion('PRUEBA Piloto', diciembre)),
    ).toEqual({ desde: '2026-12-01', hasta: '2026-12-31' })
    expect(periodoDeCertificacion('certificado.pdf')).toBeNull()
    expect(periodoDeCertificacion('C_2026-02-30_2026-03-31.pdf')).toBeNull()
    expect(periodoDeCertificacion('C_2026-12-31_2026-12-01.pdf')).toBeNull()
    expect(periodoDeCertificacion('C_2026-12-01_2026-12-31.pdf.bak')).toBeNull()
  })

  it('carta completa: fecha, destinatario, asunto, párrafo, cuadro, expedición, firma y pie', () => {
    const datos = { nombre: 'PRUEBA Piloto', documento: null, licencias: [], ...diciembre }
    const filas = horasPorAeronave(vuelos, 'p', diciembre, aeronaves)
    const c = cartaDeCertificacion(compania, datos, filas, { hoy: '2026-12-05' })
    expect(c.fecha).toBe('Bogotá D.C., 5 de diciembre de 2026')
    expect(c.destinatario).toEqual([DESTINATARIO_DE_CERTIFICACION])
    expect(c.ciudad).toBe('Bogotá D.C.')
    expect(c.asunto).toContain('CAPT. PRUEBA PILOTO')
    expect(c.saludo).toBe('Respetados señores:')
    expect(c.saludoCordial).toBe('Reciba un cordial saludo.')
    expect(c.bloques).toEqual([
      { parrafo: parrafoDeCertificacion({ ...datos, compania: compania.nombre }, true) },
      { tabla: tablaDeCertificacion(filas) },
      { parrafo: 'La presente certificación se expide el 5 de diciembre de 2026.' },
    ])
    // Ni la posición ni la cantidad de vuelos.
    expect(JSON.stringify(c)).not.toMatch(/Capitán|Copiloto|Como piloto|vuelo\(s\)|incluye/)
    expect(c.atencion).toMatch(/^Quedamos atentos/)
    expect(c.despedida).toBe('Cordialmente,')
    expect(c.firma).toEqual({
      nombre: 'CAPT. JUAN DIRECTOR',
      cargo: 'DIRECTOR DE OPERACIONES',
      compania: 'Aerolínea de Prueba S.A.S.',
    })
    expect(c.pie).toEqual({
      izquierda: 'Aerolínea de Prueba S.A.S.',
      centro: 'Calle 26 # 100-10, Bogotá',
      derecha: 'www.prueba.com.co',
    })
    // Sin horas: sin cuadro, el párrafo lo dice; destinatario escrito.
    const sinHoras = cartaDeCertificacion(compania, datos, [], {
      hoy: '2026-12-05',
      destinatario: 'Señores\nBanco',
    })
    expect(sinHoras.destinatario).toEqual(['Señores', 'Banco'])
    expect(sinHoras.bloques).toHaveLength(2)
    expect(sinHoras.bloques[0]).toEqual({
      parrafo: expect.stringContaining('no registró horas de vuelo entre el 1 de diciembre'),
    })
  })

  it('pedida por el tripulante: la misma carta, solo con la línea de solicitud en el pie', () => {
    const datos = { nombre: 'PRUEBA Piloto', documento: null, licencias: [], ...diciembre }
    const filas = horasPorAeronave(vuelos, 'p', diciembre, aeronaves)
    const delDirector = cartaDeCertificacion(compania, datos, filas, { hoy: '2026-12-05' })
    const delTripulante = cartaDeCertificacion(compania, datos, filas, {
      hoy: '2026-12-05',
      solicitadaPorTripulante: true,
    })
    expect(NOTA_SOLICITADA_POR_TRIPULANTE).toBe('Generado a solicitud del tripulante.')
    expect(delDirector.pie.nota).toBeUndefined()
    expect(delTripulante).toEqual({
      ...delDirector,
      pie: { ...delDirector.pie, nota: NOTA_SOLICITADA_POR_TRIPULANTE },
    })
  })
})

describe('estadística del mes', () => {
  const v = (o: Partial<VueloParaEstadistica>): VueloParaEstadistica => ({
    fecha: '2026-12-04',
    aeronaveId: 'a1',
    pilotoId: 'p1',
    copilotoId: 'p2',
    tiempoTotalMin: 100,
    tiempoVueloMin: 80,
    tiempoVisualMin: 70,
    tiempoInstrumentosMin: 10,
    tipoVuelo: 'Ferry',
    ...o,
  })
  const vuelos = [
    v({}),
    v({
      aeronaveId: 'a2',
      copilotoId: null,
      tipoVuelo: null,
      tiempoVisualMin: null,
      tiempoInstrumentosMin: null,
    }),
    v({
      pilotoId: 'p2',
      copilotoId: 'p1',
      tipoVuelo: '  ',
      tiempoTotalMin: 50,
      tiempoVueloMin: 40,
    }),
    v({ fecha: '2026-11-30' }), // otro mes
    v({ aeronaveId: 'a9', pilotoId: 'p9', copilotoId: null, tipoVuelo: 'Entrenamiento' }),
  ]
  const nombres = {
    aeronaves: new Map([
      ['a1', 'HK900'],
      ['a2', 'HK901'],
    ]),
    tripulantes: new Map([
      ['p1', 'PRUEBA Piloto'],
      ['p2', 'PRUEBA Copiloto'],
    ]),
  }

  it('indicadores del mes y tablas ordenadas por nombre', () => {
    const e = estadisticaDelMes(vuelos, '2026-12', nombres)
    expect(e).toMatchObject({
      anioMes: '2026-12',
      vuelos: 4,
      tiempoTotalMin: 350,
      tiempoVueloMin: 280,
      tiempoVisualMin: 210,
      tiempoInstrumentosMin: 30,
    })
    expect(e.porAeronave).toEqual([
      { nombre: 'a9', vuelos: 1, tiempoTotalMin: 100, tiempoVueloMin: 80 }, // sin matrícula: su id
      { nombre: 'HK900', vuelos: 2, tiempoTotalMin: 150, tiempoVueloMin: 120 },
      { nombre: 'HK901', vuelos: 1, tiempoTotalMin: 100, tiempoVueloMin: 80 },
    ])
    expect(e.porTipoDeVuelo.map((f) => [f.nombre, f.vuelos])).toEqual([
      ['Entrenamiento', 1],
      ['Ferry', 1],
      [SIN_TIPO_DE_VUELO, 2],
    ])
    // Cada vuelo cuenta para el piloto y para el copiloto.
    expect(e.porTripulante).toEqual([
      { nombre: 'p9', vuelos: 1, tiempoTotalMin: 100, tiempoVueloMin: 80 },
      { nombre: 'PRUEBA Copiloto', vuelos: 2, tiempoTotalMin: 150, tiempoVueloMin: 120 },
      { nombre: 'PRUEBA Piloto', vuelos: 3, tiempoTotalMin: 250, tiempoVueloMin: 200 },
    ])
  })

  it('orden por nombre con los números en orden (HK90 antes de HK100)', () => {
    const e = estadisticaDelMes(
      [v({ aeronaveId: 'HK100' }), v({ aeronaveId: 'HK90' })],
      '2026-12',
      nombres,
    )
    expect(e.porAeronave.map((f) => f.nombre)).toEqual(['HK90', 'HK100'])
  })

  it('mes sin vuelos: ceros y sin tablas de detalle', () => {
    const e = estadisticaDelMes([], '2026-09', nombres)
    expect(e.vuelos).toBe(0)
    const bloques = bloquesDeEstadistica(compania.nombre, e)
    expect(bloques).toHaveLength(2)
    expect(() => estadisticaDelMes([], '2026-9', nombres)).toThrow('Mes inválido')
  })

  it('asunto, párrafo, bloques y nombre del archivo', () => {
    expect(asuntoDeEstadistica('2026-12')).toBe(
      'INFORME ESTADÍSTICO MENSUAL DE OPERACIONES DE VUELO - DICIEMBRE 2026',
    )
    expect(parrafoDeEstadistica('', '2026-12')).toBe(
      'Por medio de la presente, la Dirección de Operaciones de la compañía remite la estadística de operaciones de vuelo correspondiente al mes de diciembre de 2026, con base en los reportes de vuelo registrados por la compañía:',
    )
    const bloques = bloquesDeEstadistica(
      compania.nombre,
      estadisticaDelMes(vuelos, '2026-12', nombres),
    )
    expect(
      bloques.map((b) => ('parrafo' in b ? b.parrafo.slice(0, 30) : b.tabla.encabezados[0])),
    ).toEqual([
      'Por medio de la presente, la D',
      'Indicador',
      'Operación por aeronave:',
      'Aeronave',
      'Operación por tipo de vuelo:',
      'Tipo de vuelo',
      'Operación por tripulante:',
      'Tripulante',
    ])
    const indicadores = bloques[1]
    expect('tabla' in indicadores && indicadores.tabla.filas).toEqual([
      ['Vuelos realizados', '4'],
      ['Tiempo total (encendido a apagado)', '05:50'],
      ['Tiempo de vuelo (despegue a aterrizaje)', '04:40'],
      ['Tiempo en condiciones visuales', '03:30'],
      ['Tiempo en condiciones instrumentales', '00:30'],
    ])
    const aeronaves = bloques[3]
    expect('tabla' in aeronaves && aeronaves.tabla.filas[1]).toEqual([
      'HK900',
      '2',
      '02:30',
      '02:00',
    ])
    expect(nombreDeArchivoDeEstadistica('2026-12')).toBe('ESTADISTICA_MENSUAL_2026-12.pdf')
    expect(() => nombreDeArchivoDeEstadistica('2026')).toThrow('Mes inválido')
  })

  it('carta de estadística: destinatario de Configuración o el de la Aerocivil', () => {
    const e = estadisticaDelMes(vuelos, '2026-12', nombres)
    const c = cartaDeEstadistica(compania, e, { hoy: '2026-12-05', destinatario: null })
    expect(c.destinatario).toEqual([DESTINATARIO_DE_ESTADISTICA])
    expect(c.asunto).toBe('INFORME ESTADÍSTICO MENSUAL DE OPERACIONES DE VUELO - DICIEMBRE 2026')
    expect(
      cartaDeEstadistica(compania, e, { hoy: '2026-12-05', destinatario: 'Aerocivil' })
        .destinatario,
    ).toEqual(['Aerocivil'])
  })
})
