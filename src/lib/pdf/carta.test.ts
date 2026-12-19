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
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib'
import { pngDeFirmaFicticia } from '@/test/firmaFicticia'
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
      documento: '79.000.000',
      licencias: [{ tipo: 'PCA', numero: '1234' }],
      desde: '2026-12-01',
      hasta: '2026-12-31',
    },
    // Tres aeronaves: el máximo que Darío pidió en una página.
    [
      { aeronave: 'HK900 · B200', matricula: 'HK900', totalMin: 754 },
      { aeronave: 'HK901 · C208B', matricula: 'HK901', totalMin: 61 },
      { aeronave: 'HK1000', matricula: 'HK1000', totalMin: 30 },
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

  it('el espacio no separable une las palabras: «Capt.» nunca queda solo al final de un renglón', () => {
    const medir = (s: string) => s.length
    expect(renglones('uno Capt.\u00A0NOMBRE dos', 12, medir)).toEqual([
      ['uno'],
      ['Capt.\u00A0NOMBRE'],
      ['dos'],
    ])
    // Con cualquier largo de nombre, en el plan nunca hay un «Capt.» suelto ni queda el carácter.
    for (let k = 0; k < 60; k++) {
      const c = cartaDeCertificacion(
        compania,
        {
          nombre: 'A'.repeat(k) + ' Piloto',
          documento: '79.000.000',
          licencias: [],
          desde: '2026-12-01',
          hasta: '2026-12-31',
        },
        [{ aeronave: 'HK900', matricula: 'HK900', totalMin: 60 }],
        { hoy: '2026-12-05' },
      )
      for (const pagina of planDeCarta(c, metricas)) {
        expect(pagina.textos.some((t) => t.texto === 'Capt.')).toBe(false)
        expect(pagina.textos.some((t) => t.texto.includes('\u00A0'))).toBe(false)
      }
    }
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
    // Un solo cuadro (aeronave y horas voladas) con el total en negrita y el encabezado con fondo.
    expect(pagina.rellenos).toHaveLength(1)
    expect(buscar(pagina, 'Horas voladas (HH:MM)').variante).toBe(CUERPO_NEGRITA)
    expect(buscar(pagina, 'HK900 · B200').variante).toBe(CUERPO)
    expect(buscar(pagina, '12:34').variante).toBe(CUERPO)
    expect(buscar(pagina, 'Total').variante).toBe(CUERPO_NEGRITA)
    expect(buscar(pagina, '14:05').variante).toBe(CUERPO_NEGRITA)
    const todo = pagina.textos.map((t) => t.texto).join(' ')
    expect(todo).not.toMatch(/Capitán|Copiloto|Como piloto|discriminan|vuelo\(s\)/)
    // Firma: «Cordialmente,» y nombre en Liberation Sans; cargo y compañía en Carlito negrita.
    const despedida = buscar(pagina, 'Cordialmente,')
    expect([despedida.variante, despedida.tamano]).toEqual([FIRMA, 10.5])
    const nombre = buscar(pagina, 'CAPT. JUAN DIRECTOR')
    expect([nombre.variante, nombre.tamano]).toEqual([FIRMA_NEGRITA, 10.5])
    expect(nombre.y).toBeCloseTo(despedida.y - 84.6 - 12, 6)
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

  it('nota de solicitud: letra pequeña, centrada bajo el pie, y nada más cambia', () => {
    const c = certificacion()
    const nota = 'Generado a solicitud del tripulante.'
    const [sin] = planDeCarta(c, metricas)
    const [con] = planDeCarta({ ...c, pie: { ...c.pie, nota } }, metricas)
    const escrita = buscar(con, nota)
    expect(escrita.tamano).toBeLessThan(9)
    expect(escrita.y).toBeLessThan(MEDIDAS_CARTA.pie.yCentro)
    expect(escrita.x + (nota.length * escrita.tamano * 0.5) / 2).toBeCloseTo(
      MEDIDAS_CARTA.ancho / 2,
      6,
    )
    expect(con.textos.filter((t) => t.texto !== nota)).toEqual(sin.textos)
    expect(sin.textos.some((t) => t.texto === nota)).toBe(false)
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
        documento: null,
        licencias: [],
        desde: '2026-12-01',
        hasta: '2026-12-31',
      },
      [],
      { hoy: '2026-12-05' },
    )
    const [pagina] = planDeCarta(c, metricas)
    expect(pagina.textos.filter((t) => t.tamano === 9)).toEqual([])
    expect(pagina.textos.filter((t) => t.variante === FIRMA_NEGRITA)).toEqual([])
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

describe('carta en PDF: firma del Director de operaciones (Fase 9.3c)', () => {
  it('sin firma no hay imagen; con firma va centrada sobre la línea, sin cambiar el texto', () => {
    const sin = planDeCarta(certificacion(), metricas)
    const con = planDeCarta(certificacion(), metricas, { ancho: 300, alto: 100 })
    expect(sin.every((p) => p.imagenes.length === 0)).toBe(true)
    expect(con.map((p) => p.textos)).toEqual(sin.map((p) => p.textos))
    const ultima = con[con.length - 1]
    expect(ultima.imagenes).toHaveLength(1)
    const linea = buscar(ultima, ' ______________________')
    const despedida = buscar(ultima, 'Cordialmente,')
    const imagen = ultima.imagenes[0]
    // Guiones: 23 caracteres × 5,25 = 120,75 pt; la imagen 3:1 cabe a lo ancho (40,25 de alto).
    expect(imagen.ancho).toBeCloseTo(120.75)
    expect(imagen.alto).toBeCloseTo(40.25)
    expect(imagen.x).toBeCloseTo(linea.x)
    expect(imagen.y).toBeCloseTo(linea.y + 2)
    expect(imagen.y + imagen.alto).toBeLessThan(despedida.y)
    // Una firma alta se limita a 60 pt y queda centrada en los guiones.
    const alta = planDeCarta(certificacion(), metricas, { ancho: 100, alto: 200 })
    const i = alta[alta.length - 1].imagenes[0]
    expect(i.alto).toBe(60)
    expect(i.x + i.ancho / 2).toBeCloseTo(linea.x + 120.75 / 2)
  })

  it('el PDF lleva la imagen de la firma incrustada', async () => {
    const { datos } = await generarPdfDeCarta(certificacion(), {
      fuentes: leerFuentesCarta(),
      titulo: 'Certificación de horas',
      firma: { png: pngDeFirmaFicticia(), ancho: 360, alto: 120 },
    })
    const doc = await PDFDocument.load(datos)
    const imagenes = doc.context
      .enumerateIndirectObjects()
      .filter(
        ([, o]) =>
          o instanceof PDFRawStream && o.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'),
      )
    // pdf-lib guarda el PNG con transparencia como imagen y máscara (SMask).
    expect(imagenes.length).toBeGreaterThanOrEqual(1)
    expect((await leerPdf(datos)).textos[0].join(' ')).toContain('Cordialmente,')
  }, 60_000)
})

describe('carta en PDF: archivo', () => {
  it('el PDF del tripulante tiene el mismo texto que el del director más la solicitud', async () => {
    const opciones = { fuentes: leerFuentesCarta(), titulo: 'Certificación de horas' }
    const c = certificacion()
    const nota = 'Generado a solicitud del tripulante.'
    const leer = async (contenido: ContenidoDeCarta) =>
      (await leerPdf((await generarPdfDeCarta(contenido, opciones)).datos)).textos.flat()
    const delDirector = await leer(c)
    const delTripulante = await leer({ ...c, pie: { ...c.pie, nota } })
    expect(delDirector.join(' ')).not.toContain('solicitud del tripulante')
    expect(delTripulante.join(' ')).toContain(nota)
    expect(delTripulante.filter((t) => t !== nota).sort()).toEqual([...delDirector].sort())
  }, 60_000)

  it('A4, una página, textos legibles y las cuatro letras incrustadas', async () => {
    const { datos, paginas } = await generarPdfDeCarta(certificacion(), {
      fuentes: leerFuentesCarta(),
      titulo: 'Certificación de horas',
      autor: 'Compañía de Prueba S.A.S.',
    })
    // Con las letras reales y las medidas de Word, 3 aeronaves caben en una página.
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
      'HK1000',
      '14:05',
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
