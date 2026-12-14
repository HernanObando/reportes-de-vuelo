import { describe, expect, it } from 'vitest'
import {
  bitacoraDelPiloto,
  horasEnCero,
  nombreDeArchivoDeBitacora,
  type AeronaveDeBitacora,
  type PeriodoDeBitacora,
  type SesionDeSimulador,
  type VueloDeBitacora,
  type VueloExternoDeBitacora,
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
  marcaMotor: 'PT6A',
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
    horaApagado: '09:20',
    referencia: 'COL',
    tiempoTotalMin: 80,
    tiempoInstrumentosMin: 0,
    tipoVueloEtiqueta: null,
    esEntrenamiento: false,
    ...datos,
  }
}

// Diciembre de 2026: 15 renglones (más de los 11 de una hoja). El 1 hay ida y vuelta en el Navajo
// (etapas encadenadas) y otro vuelo en el Caravan como copiloto; el 2 cruza la medianoche (todo
// noche); el 3 un vuelo reportado en UTC (22:20–23:50 Z = 17:20–18:50 COL, instrumentos 00:20) y
// una sesión de simulador. Todo sale del tiempo total (encendido → apagado).
const vuelos: VueloDeBitacora[] = [
  vuelo(1, { tipoVueloEtiqueta: 'Ferry' }),
  vuelo(2, {
    origen: 'SKPE',
    destino: 'SKGY',
    horaEncendido: '14:00',
    horaApagado: '15:20',
    tipoVueloEtiqueta: 'Survey',
  }),
  vuelo(3, {
    aeronave: CARAVAN,
    pilotoId: 'p-2',
    copilotoId: YO,
    horaEncendido: '16:00',
    horaApagado: '17:20',
    tiempoInstrumentosMin: 20,
  }),
  vuelo(4, {
    fecha: '2026-12-02',
    horaEncendido: '23:20',
    horaApagado: '01:10',
    tiempoTotalMin: 110,
  }),
  vuelo(5, {
    fecha: '2026-12-03',
    horaEncendido: '22:20',
    horaApagado: '23:50',
    referencia: 'UTC',
    tiempoTotalMin: 90,
    tiempoInstrumentosMin: 20,
  }),
  // El 10: vuelo de entrenamiento 17:30–18:50 COL con 00:20 de instrumentos (01:20): va en ESCUELA
  // (Día 00:10 → DOBLE COM, Noche 00:50 → NOCHE, Instrum 00:20 → INSTRUM. SIM), no en AUTÓNOMO.
  vuelo(10, {
    fecha: '2026-12-10',
    horaEncendido: '17:30',
    horaApagado: '18:50',
    tiempoInstrumentosMin: 20,
    tipoVueloEtiqueta: 'Entrenamiento',
    esEntrenamiento: true,
  }),
  ...Array.from({ length: 9 }, (_, i) =>
    vuelo(11 + i, { fecha: `2026-12-${String(11 + i).padStart(2, '0')}` }),
  ),
]
const sesiones: SesionDeSimulador[] = [
  {
    id: 's-1',
    tripulanteId: YO,
    fecha: '2026-12-03',
    equipo: 'Simulador estático IFR',
    tiempoMin: 120,
  },
  // Sin descripción, después del último vuelo (no toca las filas 3-7 ya verificadas arriba):
  // ETAPAS debe quedar en «-» y OBSERVACIONES en «Simulador» igual que la otra.
  { id: 's-2', tripulanteId: YO, fecha: '2026-12-20', equipo: '', tiempoMin: 45 },
]
// Horas de la última bitácora en papel (30-nov-2026), una por columna, con el tiempo total tal como
// aparece en ella (la suma de las casillas de vuelo: 1275:00). El periodo empieza el día siguiente,
// así que el TOTAL ANTERIOR de la primera hoja son exactamente estas horas.
const previas = {
  fechaCorte: '2026-11-30',
  horas: {
    ...horasEnCero(),
    simulador: 600,
    escuelaDobleComando: 3000,
    escuelaSolo: 1200,
    escuelaNoche: 300,
    escuelaInstrumentosSim: 600,
    copilotoDia: 24_000,
    copilotoNoche: 3000,
    copilotoInstrumentos: 1800,
    autonomoDia: 36_000,
    autonomoNoche: 4200,
    autonomoInstrumentos: 2400,
    tiempoTotal: 76_500,
  },
}
// Vuelo externo (Fase 9.3b) el 21, después de todo lo demás (no toca las filas ya verificadas):
// como copiloto, reportado en UTC 13:00–15:00 Z (= 08:00–10:00 COL), 00:30 de instrumentos →
// COPILOTO Día 01:30, Instrum 00:30; renglón propio con la aeronave escrita a mano.
const externos: VueloExternoDeBitacora[] = [
  {
    id: 'e-1',
    tripulanteId: YO,
    fecha: '2026-12-21',
    aeronave: {
      matricula: 'N123AB',
      marca: 'Beechcraft',
      clase: 'Bimo',
      tipo: 'BE20',
      marcaMotor: 'PT6A-42',
      hp: 850,
    },
    origen: 'SKBO',
    destino: 'SKRG',
    horaEncendido: '13:00',
    horaApagado: '15:00',
    referencia: 'UTC',
    tiempoTotalMin: 120,
    tiempoInstrumentosMin: 30,
    compania: 'Aerotaxi del Sur',
    cargo: 'copiloto',
  },
]
const periodo: PeriodoDeBitacora = { tipo: 'mes', anioMes: '2026-12' }
const bitacora = bitacoraDelPiloto({
  tripulanteId: YO,
  vuelos,
  sesiones,
  externos,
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
  it('con 17 renglones hace dos hojas con el nombre del piloto y el periodo', async () => {
    const { excel, avisos } = await generar()
    expect(avisos).toEqual([])
    expect(bitacora.renglones).toHaveLength(17)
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
    // OBSERVACIONES: los tipos de vuelo de ambos vuelos del renglón, sin repetir y en orden.
    expect(hoja.getCell('K3').value).toBe('Ferry / Survey')
    expect(minutosDe(hoja.getCell('U3').value)).toBe(160)
    expect(minutosDe(hoja.getCell('X3').value)).toBe(160)
    expect(hoja.getCell('R3').value).toBeNull()
    // Mismo día, otra aeronave y como copiloto: renglón aparte en COPILOTO. Motor en MARCA MOTOR.
    expect(hoja.getCell('E4').value).toBe('HK901')
    expect(hoja.getCell('F4').value).toBe('PT6A')
    expect(hoja.getCell('G4').value).toBeNull()
    // Sin tipo de vuelo: OBSERVACIONES = «-».
    expect(hoja.getCell('K4').value).toBe('-')
    expect(minutosDe(hoja.getCell('R4').value)).toBe(60)
    expect(minutosDe(hoja.getCell('T4').value)).toBe(20)
    expect(minutosDe(hoja.getCell('X4').value)).toBe(80)
    // Cruce de medianoche: todo noche (encendido 23:20 → apagado 01:10).
    expect(minutosDe(hoja.getCell('V5').value)).toBe(110)
    expect(hoja.getCell('U5').value).toBeNull()
    expect(minutosDe(hoja.getCell('X5').value)).toBe(110)
    // En UTC (17:20–18:50 COL): Noche 00:50, Instrum 00:20, Día 00:20; X = suma de las casillas.
    expect(minutosDe(hoja.getCell('U6').value)).toBe(20)
    expect(minutosDe(hoja.getCell('V6').value)).toBe(50)
    expect(minutosDe(hoja.getCell('W6').value)).toBe(20)
    expect(minutosDe(hoja.getCell('X6').value)).toBe(90)
    // Simulador: su propio renglón con fecha, «-» en el avión, su descripción en ETAPAS, siempre
    // «Simulador» en OBSERVACIONES y el tiempo en ENTRENADOR; escuela, copiloto, autónomo y TIEMPO
    // TOTAL en blanco.
    expect(numeroDe(hoja.getCell('A7').value)).toBe(serialDeFecha('2026-12-03'))
    expect(['B7', 'C7', 'D7', 'E7', 'F7', 'G7'].map((r) => hoja.getCell(r).value)).toEqual(
      Array(6).fill('-'),
    )
    expect(hoja.getCell('H7').value).toBe('Simulador estático IFR')
    expect(hoja.getCell('K7').value).toBe('Simulador')
    expect(minutosDe(hoja.getCell('M7').value)).toBe(120)
    for (const ref of ['N7', 'O7', 'P7', 'Q7', 'R7', 'S7', 'T7', 'U7', 'V7', 'W7', 'X7'])
      expect(hoja.getCell(ref).value).toBeNull()
    // SIMULADOR y ESCUELA quedan en blanco.
    for (const ref of ['M3', 'N3', 'O3', 'P3', 'Q3']) expect(hoja.getCell(ref).value).toBeNull()
    // Vuelo de entrenamiento (como piloto): todo en ESCUELA, SOLO en blanco, nada en AUTÓNOMO;
    // suma en TIEMPO TOTAL y OBSERVACIONES lleva su tipo.
    expect(hoja.getCell('K8').value).toBe('Entrenamiento')
    expect(minutosDe(hoja.getCell('N8').value)).toBe(10)
    expect(hoja.getCell('O8').value).toBeNull()
    expect(minutosDe(hoja.getCell('P8').value)).toBe(50)
    expect(minutosDe(hoja.getCell('Q8').value)).toBe(20)
    for (const ref of ['R8', 'S8', 'T8', 'U8', 'V8', 'W8'])
      expect(hoja.getCell(ref).value).toBeNull()
    expect(minutosDe(hoja.getCell('X8').value)).toBe(80)
  })

  it('TOTAL de la hoja, TOTAL ANTERIOR y GRAN TOTAL, con totales de más de 24 h', async () => {
    const { excel } = await generar()
    const primera = excel.getWorksheet('PRUEBA Piloto 2026-12')!
    const segunda = excel.getWorksheet('PRUEBA Piloto 2026-12 (2)')!
    const [h1, h2] = bitacora.hojas
    expect(minutosDe(primera.getCell('X14').value)).toBe(h1.total.tiempoTotal)
    expect(minutosDe(primera.getCell('X15').value)).toBe(76_500)
    expect(minutosDe(primera.getCell('X16').value)).toBe(76_500 + h1.total.tiempoTotal)
    // El simulador suma en su columna y no en el tiempo total.
    expect(minutosDe(primera.getCell('M14').value)).toBe(120)
    expect(minutosDe(primera.getCell('M15').value)).toBe(600)
    expect(minutosDe(primera.getCell('M16').value)).toBe(720)
    expect(h1.total.tiempoTotal).toBe(80 + 80 + 80 + 110 + 90 + 6 * 80)
    expect(minutosDe(segunda.getCell('X15').value)).toBe(h1.granTotal.tiempoTotal)
    expect(minutosDe(segunda.getCell('X16').value)).toBe(h2.granTotal.tiempoTotal)
    // Las columnas sin horas se escriben 00:00 en los totales (SOLO no se usa).
    expect(minutosDe(primera.getCell('O14').value)).toBe(0)
    // ESCUELA: el vuelo de entrenamiento del 10.
    expect(['N14', 'P14', 'Q14'].map((r) => minutosDe(primera.getCell(r).value))).toEqual([
      10, 50, 20,
    ])
    // La segunda hoja trae 6 renglones (la segunda sesión de simulador y el vuelo externo); el
    // resto queda vacío.
    expect(segunda.getCell('A9').value).toBeNull()
    expect(segunda.getCell('X9').value).toBeNull()
    // La segunda sesión, sin descripción: ETAPAS en «-», OBSERVACIONES en «Simulador».
    expect(segunda.getCell('H7').value).toBe('-')
    expect(segunda.getCell('K7').value).toBe('Simulador')
    expect(minutosDe(segunda.getCell('M7').value)).toBe(45)
    // El vuelo externo: la aeronave escrita a mano, ETAPAS = origen - destino, OBSERVACIONES =
    // «Vuelo externo – <compañía>» y sus horas en COPILOTO (su cargo), que suman en el TIEMPO TOTAL.
    expect(numeroDe(segunda.getCell('A8').value)).toBe(serialDeFecha('2026-12-21'))
    expect(['B8', 'C8', 'D8', 'E8', 'F8', 'G8', 'H8'].map((r) => segunda.getCell(r).value)).toEqual(
      ['Beechcraft', 'Bimo', 'BE20', 'N123AB', 'PT6A-42', 850, 'SKBO - SKRG'],
    )
    expect(segunda.getCell('K8').value).toBe('Vuelo externo – Aerotaxi del Sur')
    expect(minutosDe(segunda.getCell('R8').value)).toBe(90)
    expect(segunda.getCell('S8').value).toBeNull()
    expect(minutosDe(segunda.getCell('T8').value)).toBe(30)
    for (const ref of ['M8', 'N8', 'P8', 'Q8', 'U8', 'V8', 'W8'])
      expect(segunda.getCell(ref).value).toBeNull()
    expect(minutosDe(segunda.getCell('X8').value)).toBe(120)
    // Hoja 2: los vuelos del 16 al 19 (4 × 01:20), la sesión del 20 (no suma) y el externo (02:00).
    expect(h2.total.tiempoTotal).toBe(4 * 80 + 120)
  })

  it('TOTAL ANTERIOR de la primera hoja = horas de la última bitácora, escritas en cada columna', async () => {
    const { excel } = await generar()
    const primera = excel.getWorksheet('PRUEBA Piloto 2026-12')!
    const columnas = {
      M: previas.horas.simulador,
      N: previas.horas.escuelaDobleComando,
      O: previas.horas.escuelaSolo,
      P: previas.horas.escuelaNoche,
      Q: previas.horas.escuelaInstrumentosSim,
      R: previas.horas.copilotoDia,
      S: previas.horas.copilotoNoche,
      T: previas.horas.copilotoInstrumentos,
      U: previas.horas.autonomoDia,
      V: previas.horas.autonomoNoche,
      W: previas.horas.autonomoInstrumentos,
      X: previas.horas.tiempoTotal,
    }
    for (const [columna, minutos] of Object.entries(columnas)) {
      const celda = primera.getCell(`${columna}15`)
      expect(minutosDe(celda.value)).toBe(minutos)
      expect(celda.numFmt).toBe(FORMATO_HORAS_BITACORA)
    }
    expect(bitacora.hojas[0].totalAnterior).toEqual(previas.horas)
  })

  it('usa DD/MM/AAAA y [hh]:mm, y conserva la estructura de la plantilla (salvo el ancho de ETAPAS y OBSERVACIONES)', async () => {
    const { partes, excel } = await generar()
    const hoja = excel.getWorksheet('PRUEBA Piloto 2026-12')!
    expect(hoja.getCell('A3').numFmt).toBe(FORMATO_FECHA_BITACORA)
    expect(hoja.getCell('X16').numFmt).toBe(FORMATO_HORAS_BITACORA)
    const plantilla = await partesXml(leerPlantilla('bitacora-pilotos'))
    const sinCabeceraNiAncho = (xml: string) => {
      const doc = parsearXml(estructuraDeHoja(xml), 'hoja')
      for (const el of elementos(doc, 'headerFooter')) el.remove()
      for (const el of elementos(doc, 'cols')) el.remove()
      return new XMLSerializer().serializeToString(doc)
    }
    const original = sinCabeceraNiAncho(plantilla.get('xl/worksheets/sheet1.xml')!)
    for (const nombre of ['PRUEBA Piloto 2026-12', 'PRUEBA Piloto 2026-12 (2)']) {
      expect(sinCabeceraNiAncho(partes.get(rutaDeHoja(partes, nombre))!)).toBe(original)
    }
    // Único cambio de estructura: ETAPAS (H:J) y OBSERVACIONES (K:L) un poco más anchas, para el
    // ajuste de texto de la descripción del simulador y de los tipos de vuelo (pedido de Darío,
    // 12-dic-2026; ADR-0019). La plantilla no traía anchos propios (<cols>); el resto de columnas
    // sigue con el ancho por defecto de Excel.
    for (const nombre of ['PRUEBA Piloto 2026-12', 'PRUEBA Piloto 2026-12 (2)']) {
      const doc = parsearXml(partes.get(rutaDeHoja(partes, nombre))!, 'hoja')
      expect(elementos(doc, 'col').map((c) => new XMLSerializer().serializeToString(c))).toEqual([
        '<col xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" min="8" max="10" width="14" customWidth="1"/>',
        '<col xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" min="11" max="12" width="14" customWidth="1"/>',
      ])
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
