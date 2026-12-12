import { describe, expect, it } from 'vitest'
import {
  bitacoraDelPiloto,
  horasEnCero,
  nombreDeArchivoDeBitacora,
  type AeronaveDeBitacora,
  type PeriodoDeBitacora,
  type VueloDeBitacora,
} from '@/domain/bitacora'
import { serialDeFecha } from '@/domain/reportesAerocivil'
import {
  FORMATO_FECHA_BITACORA,
  FORMATO_HORAS_BITACORA,
  generarLibroBitacora,
} from './bitacoraPilotos'
import { parsearXml, elementos } from './libroExcel'
import {
  abrirConExcelJs,
  estructuraDeHoja,
  guardarEnSalida,
  leerPlantilla,
  numeroDe,
  partesXml,
  rutaDeHoja,
} from './paraPruebas'

const YO = 'p-1'
const NAVAJO: AeronaveDeBitacora = {
  id: 'av-900',
  matricula: 'HK900',
  marca: 'Piper',
  clase: 'Bimo',
  tipo: 'PA31',
  marcaMotor: 'Lycoming',
  hp: 350,
}
const CARAVAN: AeronaveDeBitacora = {
  id: 'av-901',
  matricula: 'HK901',
  marca: 'Cessna',
  clase: 'Mono',
  tipo: 'C208',
  marcaMotor: null,
  hp: null,
}

function vuelo(i: number, datos: Partial<VueloDeBitacora>): VueloDeBitacora {
  return {
    id: `v-${i}`,
    fecha: '2026-12-01',
    pilotoId: YO,
    copilotoId: 'p-2',
    aeronave: NAVAJO,
    origen: 'SKGY',
    destino: 'SKPE',
    horaEncendido: '08:00',
    horaDespegue: '08:10',
    horaAterrizaje: '09:10',
    referencia: 'COL',
    tiempoTotalMin: 80,
    tiempoVisualMin: 60,
    tiempoInstrumentosMin: 0,
    ...datos,
  }
}

// Diciembre de 2026: 13 días con vuelos (más de los 11 renglones de una hoja). El 1 hay ida y
// vuelta en el Navajo (etapas encadenadas) y otro vuelo en el Caravan como copiloto; el 2 cruza la
// medianoche (todo noche); el 3 despega 17:30 y aterriza 18:40.
const vuelos: VueloDeBitacora[] = [
  vuelo(1, {}),
  vuelo(2, {
    origen: 'SKPE',
    destino: 'SKGY',
    horaEncendido: '14:00',
    horaDespegue: '14:10',
    horaAterrizaje: '15:10',
  }),
  vuelo(3, {
    aeronave: CARAVAN,
    pilotoId: 'p-2',
    copilotoId: YO,
    horaEncendido: '16:00',
    horaDespegue: '16:10',
    horaAterrizaje: '17:10',
    tiempoVisualMin: 40,
    tiempoInstrumentosMin: 20,
  }),
  vuelo(4, {
    fecha: '2026-12-02',
    horaEncendido: '23:20',
    horaDespegue: '23:30',
    horaAterrizaje: '01:00',
    tiempoTotalMin: 110,
    tiempoVisualMin: 90,
  }),
  vuelo(5, {
    fecha: '2026-12-03',
    horaEncendido: '17:20',
    horaDespegue: '17:30',
    horaAterrizaje: '18:40',
    tiempoVisualMin: 70,
  }),
  ...Array.from({ length: 10 }, (_, i) =>
    vuelo(10 + i, { fecha: `2026-12-${String(10 + i).padStart(2, '0')}` }),
  ),
]
const previas = {
  fechaCorte: '2026-11-30',
  horas: { ...horasEnCero(), autonomoDia: 74_970, tiempoTotal: 75_000 },
}
const periodo: PeriodoDeBitacora = { tipo: 'mes', anioMes: '2026-12' }
const bitacora = bitacoraDelPiloto({
  tripulanteId: YO,
  vuelos,
  previas,
  desde: '2026-12-01',
  hasta: '2026-12-31',
})

async function generar() {
  const resultado = await generarLibroBitacora(leerPlantilla('bitacora-pilotos'), {
    piloto: 'PRUEBA Piloto',
    periodo,
    bitacora,
  })
  return {
    ...resultado,
    excel: await abrirConExcelJs(resultado.datos),
    partes: await partesXml(resultado.datos),
  }
}

const minutosDe = (valor: Parameters<typeof numeroDe>[0]) =>
  Math.round((numeroDe(valor) ?? NaN) * 1440)

describe('bitácora de horas de pilotos', () => {
  it('con 14 renglones hace dos hojas con el nombre del piloto y el periodo', async () => {
    const { excel, avisos } = await generar()
    expect(avisos).toEqual([])
    expect(bitacora.renglones).toHaveLength(14)
    expect(excel.worksheets.map((h) => h.name)).toEqual([
      'PRUEBA Piloto 2026-12',
      'PRUEBA Piloto 2026-12 (2)',
    ])
  })

  it('llena cada renglón con fecha, avión, etapas y horas en su columna', async () => {
    const { excel } = await generar()
    const hoja = excel.getWorksheet('PRUEBA Piloto 2026-12')!
    expect(numeroDe(hoja.getCell('A3').value)).toBe(serialDeFecha('2026-12-01'))
    expect(['B3', 'C3', 'D3', 'E3', 'F3', 'G3', 'H3'].map((r) => hoja.getCell(r).value)).toEqual([
      'Piper',
      'Bimo',
      'PA31',
      'HK900',
      'Lycoming',
      350,
      'SKGY - SKPE - SKGY',
    ])
    expect(minutosDe(hoja.getCell('U3').value)).toBe(120)
    expect(minutosDe(hoja.getCell('X3').value)).toBe(160)
    expect(hoja.getCell('R3').value).toBeNull()
    // Mismo día, otra aeronave y como copiloto: renglón aparte en COPILOTO.
    expect(hoja.getCell('E4').value).toBe('HK901')
    expect(hoja.getCell('F4').value).toBeNull()
    expect(hoja.getCell('G4').value).toBeNull()
    expect(minutosDe(hoja.getCell('R4').value)).toBe(40)
    expect(minutosDe(hoja.getCell('T4').value)).toBe(20)
    // Cruce de medianoche: 90 min de noche; 17:30 → 18:40: Día 00:30, Noche 00:40.
    expect(minutosDe(hoja.getCell('V5').value)).toBe(90)
    expect(hoja.getCell('U5').value).toBeNull()
    expect(minutosDe(hoja.getCell('U6').value)).toBe(30)
    expect(minutosDe(hoja.getCell('V6').value)).toBe(40)
    // SIMULADOR, ESCUELA y OBSERVACIONES quedan en blanco.
    for (const ref of ['M3', 'N3', 'O3', 'P3', 'Q3', 'K3'])
      expect(hoja.getCell(ref).value).toBeNull()
  })

  it('TOTAL de la hoja, TOTAL ANTERIOR y GRAN TOTAL, con totales de más de 24 h', async () => {
    const { excel } = await generar()
    const primera = excel.getWorksheet('PRUEBA Piloto 2026-12')!
    const segunda = excel.getWorksheet('PRUEBA Piloto 2026-12 (2)')!
    const [h1, h2] = bitacora.hojas
    expect(minutosDe(primera.getCell('X14').value)).toBe(h1.total.tiempoTotal)
    expect(minutosDe(primera.getCell('X15').value)).toBe(75_000)
    expect(minutosDe(primera.getCell('X16').value)).toBe(75_000 + h1.total.tiempoTotal)
    expect(minutosDe(segunda.getCell('X15').value)).toBe(h1.granTotal.tiempoTotal)
    expect(minutosDe(segunda.getCell('X16').value)).toBe(h2.granTotal.tiempoTotal)
    // Las columnas sin horas se escriben 00:00 en los totales.
    expect(minutosDe(primera.getCell('M14').value)).toBe(0)
    // La segunda hoja trae 3 renglones; el resto queda vacío.
    expect(segunda.getCell('A6').value).toBeNull()
    expect(segunda.getCell('X6').value).toBeNull()
  })

  it('usa DD/MM/AAAA y [hh]:mm, y conserva la estructura de la plantilla', async () => {
    const { partes, excel } = await generar()
    const hoja = excel.getWorksheet('PRUEBA Piloto 2026-12')!
    expect(hoja.getCell('A3').numFmt).toBe(FORMATO_FECHA_BITACORA)
    expect(hoja.getCell('X16').numFmt).toBe(FORMATO_HORAS_BITACORA)
    const plantilla = await partesXml(leerPlantilla('bitacora-pilotos'))
    const sinEncabezado = (xml: string) => {
      const doc = parsearXml(estructuraDeHoja(xml), 'hoja')
      for (const el of elementos(doc, 'headerFooter')) el.remove()
      return new XMLSerializer().serializeToString(doc)
    }
    const original = sinEncabezado(plantilla.get('xl/worksheets/sheet1.xml')!)
    for (const nombre of ['PRUEBA Piloto 2026-12', 'PRUEBA Piloto 2026-12 (2)']) {
      expect(sinEncabezado(partes.get(rutaDeHoja(partes, nombre))!)).toBe(original)
    }
  })

  it('pone el encabezado de impresión con el piloto y el periodo', async () => {
    const { partes } = await generar()
    for (const nombre of ['PRUEBA Piloto 2026-12', 'PRUEBA Piloto 2026-12 (2)']) {
      const doc = parsearXml(partes.get(rutaDeHoja(partes, nombre))!, 'hoja')
      expect(elementos(doc, 'oddHeader').map((e) => e.textContent)).toEqual([
        '&CBitácora de horas — PRUEBA Piloto — diciembre de 2026',
      ])
      // Después de pageMargins, como pide el esquema de Excel.
      expect(elementos(doc, 'headerFooter')[0].previousElementSibling?.localName).toBe(
        'pageMargins',
      )
    }
  })

  it('sin vuelos hace una hoja con los totales anteriores', async () => {
    const vacia = bitacoraDelPiloto({
      tripulanteId: YO,
      vuelos: [],
      previas: null,
      desde: '2026-12-01',
      hasta: '2026-12-31',
    })
    const resultado = await generarLibroBitacora(leerPlantilla('bitacora-pilotos'), {
      piloto: 'Ana & Cía',
      periodo,
      bitacora: vacia,
    })
    const partes = await partesXml(resultado.datos)
    const doc = parsearXml(partes.get(rutaDeHoja(partes, 'Ana & Cía 2026-12'))!, 'hoja')
    expect(elementos(doc, 'oddHeader')[0].textContent).toBe(
      '&CBitácora de horas — Ana && Cía — diciembre de 2026',
    )
  })

  // Ejemplo para que Darío lo abra en Excel (salida-pruebas/ no se sube): SALIDA_PRUEBAS=1.
  it.runIf(process.env.SALIDA_PRUEBAS === '1')('guarda un ejemplo en salida-pruebas', async () => {
    const { datos } = await generar()
    const ruta = guardarEnSalida(nombreDeArchivoDeBitacora('PRUEBA Piloto', periodo), datos)
    expect(ruta).toMatch(/BITACORA_HORAS_PRUEBA_Piloto_2026-12\.xlsx$/)
  })
})
