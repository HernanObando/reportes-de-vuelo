import { describe, expect, it } from 'vitest'
import {
  cartaDeCertificacion,
  cartaDeEstadistica,
  estadisticaDelMes,
  type CompaniaDeLaCarta,
  type ContenidoDeCarta,
  type VueloParaEstadistica,
} from '@/domain/cartas'
import {
  CUERPO,
  CUERPO_NEGRITA,
  FIRMA,
  FIRMA_NEGRITA,
  generarPdfDeCarta,
  MEDIDAS_CARTA,
  planDeCarta,
  renglones,
  type PaginaDeCarta,
} from './carta'
import type { MetricasDeTexto } from './planDeHoja'
import { fuentesIncrustadas, leerFuentesCarta, leerPdf } from './paraPruebas'

/** Medidas fijas: cada carácter mide medio tamaño de letra. */
const metricas: MetricasDeTexto = {
  ancho: (texto, _v, tamano) => texto.length * tamano * 0.5,
  ascenso: (_v, tamano) => tamano * 0.75,
  descenso: (_v, tamano) => tamano * 0.25,
}

const compania: CompaniaDeLaCarta = {
  nombre: 'Compañía de Prueba S.A.S.',
  direccion: 'Calle 26 # 100-10, Bogotá',
  web: 'www.prueba.com.co',
  ciudad: 'Bogotá D.C.',
  directorOperaciones: 'Capt. Juan Director',
}

const certificacion = (): ContenidoDeCarta =>
  cartaDeCertificacion(
    compania,
    {
      nombre: 'PRUEBA Piloto',
      cargo: 'piloto',
      documento: '79.000.000',
      licencias: [{ tipo: 'PCA', numero: '1234' }],
      desde: '2026-12-01',
      hasta: '2026-12-31',
    },
    { comoPilotoMin: 754, comoCopilotoMin: 61, totalMin: 815 },
    [
      {
        aeronave: 'HK900 · B200',
        matricula: 'HK900',
        comoPilotoMin: 754,
        comoCopilotoMin: 61,
        totalMin: 815,
      },
    ],
    { hoy: '2026-12-05' },
  )

/** Texto del cuerpo (el pie, de 9 pt, repite el nombre de la compañía). */
const buscar = (pagina: PaginaDeCarta, texto: string) => {
  const t = pagina.textos.find((x) => x.texto === texto && x.tamano !== 9)
  if (!t) throw new Error(`No está «${texto}»`)
  return t
}

describe('carta en PDF: plano', () => {
  it('renglones: no parte palabras y respeta el ancho', () => {
    const medir = (s: string) => s.length
    expect(renglones('uno dos tres cuatro', 8, medir)).toEqual([
      ['uno', 'dos'],
      ['tres'],
      ['cuatro'],
    ])
    expect(renglones('  ', 8, medir)).toEqual([])
    expect(renglones('palabralarguísima', 3, medir)).toEqual([['palabralarguísima']])
  })

  it('encabezado como la carta de Word: fecha a la derecha, destinatario, ciudad y asunto', () => {
    const [pagina, ...resto] = planDeCarta(certificacion(), metricas)
    expect(resto).toEqual([])
    const M = MEDIDAS_CARTA
    const fecha = buscar(pagina, 'Bogotá D.C., 5 de diciembre de 2026')
    expect(fecha.y).toBe(M.yFecha)
    expect(fecha.tamano).toBe(10.5)
    expect(fecha.x + fecha.texto.length * 10.5 * 0.5).toBeCloseTo(M.ancho - M.margen, 6)
    expect(buscar(pagina, 'Señor(es):').y).toBe(M.yDestinatario)
    expect(buscar(pagina, 'A quien corresponda').y).toBeCloseTo(M.yDestinatario - 13.4, 6)
    const ciudad = pagina.textos.filter((t) => t.texto === 'Bogotá D.C.')
    expect(ciudad).toHaveLength(1)
    expect(ciudad[0].y).toBeCloseTo(M.yDestinatario - 13.4 * 3, 6)
    const etiqueta = buscar(pagina, 'ASUNTO:')
    expect(etiqueta.variante).toBe(CUERPO_NEGRITA)
    expect(etiqueta.y).toBeCloseTo(ciudad[0].y - 16.4 - 12.8, 6)
    // Recuadro de 0,5 pt hasta 507,2 pt.
    const recuadro = pagina.lineas.filter((l) => l.grosor === 0.5)
    expect(recuadro).toHaveLength(4)
    expect(Math.max(...recuadro.map((l) => l.x2))).toBe(507.2)
  })

  it('cuerpo: saludo, párrafo justificado, dos tablas, expedición y firma con sus letras', () => {
    const [pagina] = planDeCarta(certificacion(), metricas)
    expect(buscar(pagina, 'Respetados señores:').variante).toBe(CUERPO)
    expect(buscar(pagina, 'Reciba un cordial saludo.').tamano).toBe(11)
    // Justificado: en los renglones completos, la última palabra termina en el margen derecho.
    const porRenglon = new Map<number, typeof pagina.textos>()
    for (const t of pagina.textos.filter((x) => x.tamano === 11 && x.variante === CUERPO)) {
      porRenglon.set(t.y, [...(porRenglon.get(t.y) ?? []), t])
    }
    const justificados = [...porRenglon.values()].filter((r) => r.length > 4)
    expect(justificados.length).toBeGreaterThan(0)
    for (const r of justificados.slice(0, -1)) {
      const ultima = r[r.length - 1]
      const fin = ultima.x + ultima.texto.length * 11 * 0.5
      if (fin > 400) expect(fin).toBeCloseTo(MEDIDAS_CARTA.ancho - MEDIDAS_CARTA.margen, 6)
    }
    // Cuadro de horas y cuadro por aeronave, con el total en negrita y el encabezado con fondo.
    expect(pagina.rellenos).toHaveLength(2)
    expect(buscar(pagina, 'Las horas registradas se discriminan por aeronave así:').variante).toBe(
      CUERPO,
    )
    expect(buscar(pagina, 'HK900 · B200').variante).toBe(CUERPO)
    // Copiloto: en el primer cuadro, en la fila de HK900 y en la fila Total del segundo.
    expect(pagina.textos.filter((t) => t.texto === '1:01')).toHaveLength(3)
    expect(pagina.textos.filter((t) => t.texto === '13:35')).toHaveLength(3)
    expect(buscar(pagina, 'Total').variante).toBe(CUERPO_NEGRITA)
    expect(buscar(pagina, '13:35').variante).toBe(CUERPO_NEGRITA)
    expect(buscar(pagina, '12:34').variante).toBe(CUERPO)
    expect(pagina.textos.some((t) => t.texto.includes('vuelo(s)'))).toBe(false)
    // Firma: «Cordialmente,» y nombre en Liberation Sans; cargo y compañía en Carlito negrita.
    const despedida = buscar(pagina, 'Cordialmente,')
    expect([despedida.variante, despedida.tamano]).toEqual([FIRMA, 10.5])
    const nombre = buscar(pagina, 'CAPT. JUAN DIRECTOR')
    expect([nombre.variante, nombre.tamano]).toEqual([FIRMA_NEGRITA, 10.5])
    // Con las métricas de la prueba (más anchas que Carlito) esta carta usa la firma compacta;
    // las medidas normales se prueban en «primero la firma compacta; si tampoco, otra página».
    expect(nombre.y).toBeCloseTo(despedida.y - MEDIDAS_CARTA.firmaCompacta.linea - 12, 6)
    expect(buscar(pagina, 'DIRECTOR DE OPERACIONES').variante).toBe(CUERPO_NEGRITA)
    expect(buscar(pagina, 'Compañía de Prueba S.A.S.').variante).toBe(CUERPO_NEGRITA)
  })

  it('pie gris en cada página: nombre, dirección (centrada y más abajo) y web', () => {
    const [pagina] = planDeCarta(certificacion(), metricas)
    const pie = pagina.textos.filter((t) => t.tamano === 9)
    expect(pie.map((t) => [t.texto, t.y])).toEqual([
      ['Compañía de Prueba S.A.S.', 72.4],
      ['Calle 26 # 100-10, Bogotá', 66.5],
      ['www.prueba.com.co', 72.4],
    ])
    const centro = pie[1]
    expect(centro.x + (centro.texto.length * 9 * 0.5) / 2).toBeCloseTo(MEDIDAS_CARTA.ancho / 2, 6)
    expect(centro.color.map((c) => Math.round(c * 255))).toEqual([0x5e, 0x5e, 0x56])
  })

  it('sin ciudad, dirección ni web: esas líneas no se escriben', () => {
    const vacia = {
      ...compania,
      ciudad: '',
      direccion: '',
      web: '',
      nombre: '',
      directorOperaciones: '',
    }
    const c = cartaDeCertificacion(
      vacia,
      {
        nombre: 'X',
        cargo: 'piloto',
        documento: null,
        licencias: [],
        desde: '2026-12-01',
        hasta: '2026-12-31',
      },
      { comoPilotoMin: 0, comoCopilotoMin: 0, totalMin: 0 },
      [],
      { hoy: '2026-12-05' },
    )
    const [pagina] = planDeCarta(c, metricas)
    expect(pagina.textos.filter((t) => t.tamano === 9)).toEqual([])
    expect(pagina.textos.filter((t) => t.variante === FIRMA_NEGRITA)).toEqual([])
  })

  it('certificación: si el cierre no cabe, primero la firma compacta; si tampoco, otra página', () => {
    const conAeronaves = (n: number): ContenidoDeCarta => {
      const filas = Array.from({ length: n }, (_, i) => ({
        aeronave: `HK${900 + i} · B200`,
        matricula: `HK${900 + i}`,
        comoPilotoMin: 60,
        comoCopilotoMin: 0,
        totalMin: 60,
      }))
      return cartaDeCertificacion(
        compania,
        {
          nombre: 'PRUEBA Piloto',
          cargo: 'piloto',
          documento: '79.000.000',
          licencias: [],
          desde: '2026-12-01',
          hasta: '2026-12-31',
        },
        { comoPilotoMin: 60 * n, comoCopilotoMin: 0, totalMin: 60 * n },
        filas,
        { hoy: '2026-12-05' },
      )
    }
    const F = MEDIDAS_CARTA.firma
    const C = MEDIDAS_CARTA.firmaCompacta
    const estado = (c: ContenidoDeCarta) => {
      const paginas = planDeCarta(c, metricas)
      const ultima = paginas[paginas.length - 1]
      const despedida = buscar(ultima, 'Cordialmente,')
      const linea = buscar(ultima, ' ______________________')
      const nombre = buscar(ultima, 'CAPT. JUAN DIRECTOR')
      expect(nombre.y).toBeGreaterThanOrEqual(MEDIDAS_CARTA.limiteInferior)
      // Último renglón del texto de atención.
      const atencion = ultima.textos.filter((t) => t.texto.endsWith('atención.'))
      expect(atencion).toHaveLength(1)
      const separacion = Math.round((atencion[0].y - despedida.y) * 10) / 10
      const espacio = Math.round((despedida.y - linea.y) * 10) / 10
      return { paginas: paginas.length, separacion, espacio }
    }
    const normal = { separacion: F.despedida, espacio: F.linea }
    const compacta = { separacion: C.despedida, espacio: C.linea }
    const estados = Array.from({ length: 14 }, (_, i) => estado(conAeronaves(i + 1)))
    const primeraCompacta = estados.findIndex((e) => e.espacio === C.linea)
    const primeraPartida = estados.findIndex((e) => e.paginas === 2)
    expect(primeraCompacta).toBeGreaterThan(0)
    expect(primeraPartida).toBeGreaterThan(primeraCompacta)
    estados.forEach((e, i) => {
      if (i < primeraCompacta) expect(e).toEqual({ paginas: 1, ...normal })
      else if (i < primeraPartida) expect(e).toEqual({ paginas: 1, ...compacta })
      else expect(e).toEqual({ paginas: 2, ...normal })
    })
    // Sin la marca (como la estadística), el mismo cierre pasa a otra página con las medidas de Word.
    const sinMarca = { ...conAeronaves(primeraCompacta + 1), firmaCompactaSiHaceFalta: false }
    expect(estado(sinMarca)).toEqual({ paginas: 2, ...normal })
    expect(
      cartaDeEstadistica(
        compania,
        estadisticaDelMes([], '2026-12', {
          aeronaves: new Map(),
          tripulantes: new Map(),
        }),
        { hoy: '2026-12-05' },
      ).firmaCompactaSiHaceFalta,
    ).toBe(false)
  })

  it('estadística larga: sigue en otras páginas, repite el encabezado de la tabla y la firma va junta', () => {
    const vuelos: VueloParaEstadistica[] = Array.from({ length: 60 }, (_, i) => ({
      fecha: '2026-12-04',
      aeronaveId: `HK${100 + (i % 25)}`,
      pilotoId: `p${i % 30}`,
      copilotoId: `c${i % 7}`,
      tiempoTotalMin: 100,
      tiempoVueloMin: 80,
      tiempoVisualMin: 70,
      tiempoInstrumentosMin: 10,
      tipoVuelo: i % 3 ? 'Ferry' : null,
    }))
    const e = estadisticaDelMes(vuelos, '2026-12', { aeronaves: new Map(), tripulantes: new Map() })
    const paginas = planDeCarta(cartaDeEstadistica(compania, e, { hoy: '2026-12-05' }), metricas)
    expect(paginas.length).toBeGreaterThan(1)
    for (const p of paginas) {
      expect(p.textos.filter((t) => t.tamano === 9)).toHaveLength(3)
      for (const t of p.textos.filter((x) => x.tamano !== 9)) {
        expect(t.y).toBeGreaterThanOrEqual(MEDIDAS_CARTA.limiteInferior - 16)
        // El encabezado de una tabla partida va un renglón más arriba que el primer párrafo.
        expect(t.y).toBeLessThanOrEqual(MEDIDAS_CARTA.yFecha + MEDIDAS_CARTA.interlinea)
      }
    }
    // La segunda página empieza con el encabezado de la tabla que se partió.
    const segunda = paginas[1].textos.filter((t) => t.tamano === 10)
    expect(segunda[0].texto).toBe('Aeronave')
    const ultima = paginas[paginas.length - 1]
    const despedida = buscar(ultima, 'Cordialmente,')
    expect(buscar(ultima, 'Compañía de Prueba S.A.S.').y).toBeLessThan(despedida.y)
  })

  it('si el cierre no cabe, el texto de atención y la firma pasan juntos a la página siguiente', () => {
    const c = certificacion()
    // Se alarga el cuerpo hasta que el cierre ya no quepa en la primera página.
    let paginas: PaginaDeCarta[] = []
    for (let palabras = 10; palabras < 400; palabras += 5) {
      const largo = { ...c, bloques: [...c.bloques, { parrafo: 'palabra '.repeat(palabras) }] }
      paginas = planDeCarta(largo, metricas)
      if (paginas.length === 2 && !paginas[1].textos.some((t) => t.texto === 'palabra')) break
    }
    expect(paginas).toHaveLength(2)
    expect(paginas[0].textos.some((t) => t.texto === 'Quedamos')).toBe(false)
    expect(buscar(paginas[1], 'Quedamos').y).toBe(MEDIDAS_CARTA.yFecha)
    expect(buscar(paginas[1], 'Cordialmente,')).toBeDefined()
  })
})

describe('carta en PDF: archivo', () => {
  it('A4, una página, textos legibles y las cuatro letras incrustadas', async () => {
    const { datos, paginas } = await generarPdfDeCarta(certificacion(), {
      fuentes: leerFuentesCarta(),
      titulo: 'Certificación de horas',
      autor: 'Compañía de Prueba S.A.S.',
    })
    expect(paginas).toHaveLength(1)
    const leido = await leerPdf(datos)
    expect(leido.paginas).toBe(1)
    expect(leido.tamanos[0].ancho).toBeCloseTo(595.3, 1)
    expect(leido.tamanos[0].alto).toBeCloseTo(841.9, 1)
    const texto = leido.textos[0].join(' ')
    for (const parte of [
      'ASUNTO:',
      'Señor(es):',
      'Cordialmente,',
      'DIRECTOR DE OPERACIONES',
      '13:35',
    ]) {
      expect(texto).toContain(parte)
    }
    const fuentes = await fuentesIncrustadas(datos)
    // pdf-lib agrega un número al nombre de cada letra incrustada ("Carlito-Bold-4801").
    expect(fuentes.map((f) => f.nombre.replace(/-\d+$/, '')).sort()).toEqual([
      'Carlito-Bold',
      'Carlito-Regular',
      'LiberationSans',
      'LiberationSans-Bold',
    ])
    expect(fuentes.every((f) => f.conArchivo)).toBe(true)
  }, 60_000)
})
