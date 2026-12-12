import {
  nombreDeArchivoDelHistorial,
  tablaDelHistorial,
  type VueloDelHistorial,
} from './exportacionHistorial'

const vuelo: VueloDelHistorial = {
  fecha: '2026-05-02',
  numeroHoja: '12',
  aeronaveId: 'a',
  pilotoId: 'p',
  copilotoId: null,
  origen: 'SKAR',
  destino: 'SKBO',
  horaEncendido: '08:00',
  horaApagado: '09:30',
  horaDespegue: '',
  horaAterrizaje: '',
  referenciaHoraria: 'COL',
  tiempoTotalMin: 1500,
  tiempoVueloMin: 80,
  tiempoVisualMin: null,
  tiempoInstrumentosMin: 20,
  operador: null,
  combustible: {
    tipo: 'jet_a1',
    tanqueado: { valor: 100, unidad: 'gal' },
    total: null,
    remanente: null,
  },
  observaciones: null,
}

const textos = {
  matricula: () => 'HK900',
  nombre: () => 'Ana',
  tipo: () => 'Ferry',
}

it('arma una fila por vuelo, con los tiempos como duración y lo vacío en null', () => {
  const tabla = tablaDelHistorial([vuelo], textos)
  const fila = Object.fromEntries(tabla.columnas.map((c, i) => [c, tabla.filas[0][i]]))
  expect(tabla.filas[0]).toHaveLength(tabla.columnas.length)
  expect(fila).toMatchObject({
    Fecha: '2026-05-02',
    Matrícula: 'HK900',
    Piloto: 'Ana',
    Copiloto: null,
    Despegue: null,
    Referencia: 'COL',
    'Tiempo total': { duracionMin: 1500 },
    Visual: null,
    Instrumentos: { duracionMin: 20 },
    'Tipo de vuelo': 'Ferry',
    Combustible: 'Jet A1',
    Tanqueado: 100,
    'Unidad tanqueado': 'gal',
    Remanente: null,
  })
})

it('la referencia (COL o UTC) va junto a las horas, que quedan tal como se reportaron', () => {
  const tabla = tablaDelHistorial([{ ...vuelo, referenciaHoraria: 'UTC' }], textos)
  const i = tabla.columnas.indexOf('Referencia')
  expect(tabla.columnas.slice(i - 4, i + 1)).toEqual([
    'Encendido',
    'Apagado',
    'Despegue',
    'Aterrizaje',
    'Referencia',
  ])
  expect(tabla.filas[0].slice(i - 4, i + 1)).toEqual(['08:00', '09:30', null, null, 'UTC'])
})

it('nombra el archivo con el mes elegido o con la fecha si son todos', () => {
  expect(nombreDeArchivoDelHistorial('historial-de-vuelos', '2026-05', '2026-12-08')).toBe(
    'historial-de-vuelos-2026-05.xlsx',
  )
  expect(nombreDeArchivoDelHistorial('mis-vuelos', '', '2026-12-08')).toBe(
    'mis-vuelos-todos-2026-12-08.xlsx',
  )
})
