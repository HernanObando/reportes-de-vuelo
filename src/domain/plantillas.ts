/**
 * Mapa de las plantillas de Excel de la compañía (Fase 7.3, ADR-0012): en qué hoja y en qué
 * celda va cada dato. Es el ÚNICO lugar con hojas, celdas, filas y columnas de las plantillas.
 *
 * Las plantillas actuales son de PRUEBA. Para pasar a un formato definitivo (Fase 9):
 * 1. reemplazar el archivo en `src/assets/plantillas/` con el mismo nombre (`archivo`);
 * 2. ajustar aquí las hojas y celdas que cambien;
 * 3. correr las pruebas (`npm run test`) y revisar el libro generado.
 *
 * Solo datos (sin lógica). Las columnas van en letras de Excel y las filas desde 1.
 */

/** Celdas del encabezado que se llenan con Configuración (código, revisión y su fecha). */
export interface CeldasDeEncabezado {
  revision: string
  fechaRevision: string
  codigo: string
  /** Texto que va antes del código en su celda ("Codigo: " en PROGRAMACIÓN). */
  prefijoDelCodigo: string
}

/** Cabecera de fechas de una hoja de mes. */
export interface CeldasDeFechas {
  /** Nombre del mes ("Diciembre") y año. */
  mes: string
  anio: string
  /** Primer y último día del periodo (valor guardado de sus fórmulas). */
  desde: string
  hasta: string
  /** Fila con la abreviatura del día ("dom") y fila con la fecha de cada día. */
  filaDiaDeLaSemana: number
  filaFecha: number
  /** Columna del día 1 (los demás días siguen a la derecha, hasta el 31). */
  columnaDelDia1: string
}

/** Domingos y festivos en rojo (con las reglas de formato condicional de la plantilla). */
export interface MapaDeFestivos {
  /** Hoja con la lista de festivos que usa la regla COINCIDIR de cada hoja de mes. */
  hojaDeLaLista: string
  columnaDeLaLista: string
  primeraFilaDeLaLista: number
  /** Última fila de la lista: caben los 19 festivos del año (la regla se amplía hasta aquí). */
  ultimaFilaDeLaLista: number
  /** Color de letra de los días rojos escritos a mano en la plantilla (se quitan). */
  colorRojoDeLosDias: string
}

/** Tabla «FESTIVOS» del mes (día y nombre) de PROGRAMACIÓN. */
export interface TablaDeFestivosDelMes {
  primeraFila: number
  ultimaFila: number
  columnaDia: string
  columnaNombre: string
}

export interface MapaHojaDeMes {
  /** Archivo en `src/assets/plantillas/`. */
  archivo: string
  /** Hoja de cada mes, de enero a diciembre. */
  hojasDelMes: readonly string[]
  /** Filas de pilotos por hoja; con más pilotos se agregan hojas idénticas ("DIC (2)"). */
  pilotosPorHoja: number
  /** Primera fila de pilotos. */
  filaPilotos: number
  encabezado: CeldasDeEncabezado
  fechas: CeldasDeFechas
  festivos: MapaDeFestivos
}

export interface MapaHoras extends MapaHojaDeMes {
  /** Primera fila de las semanas 1–4 y del nivel de fatiga. */
  filaSemanas: number
  /** Columna de cada semana (celdas combinadas B:G, H:N, O:U, V:AA). */
  columnasSemana: readonly string[]
  columnaFatiga: string
  /** Total del mes de cada piloto (fórmula SUM de la plantilla) y su celda de ejemplo abajo. */
  columnaTotal: string
  /** Última fila del reporte (notas y firma); debajo hay imágenes que no van en el PDF. */
  ultimaFilaDelReporte: number
}

export interface MapaProgramacion extends MapaHojaDeMes {
  celdaTitulo: string
  tablaDeFestivosDelMes: TablaDeFestivosDelMes
}

export interface MapaControl {
  archivo: string
  /** Hojas de aeronave: la matrícula sale del nombre de la hoja ("… HK-5429"). */
  aeronave: {
    celdaFechaDeGeneracion: string
    celdaCodigo: string
    celdaRevision: string
    /** Fila de encabezados de la tabla de vuelos; los vuelos van desde la siguiente. */
    filaEncabezado: number
    /** Columnas A … de la tabla de vuelos. */
    columnas: number
    /** Columnas con fórmula en la tabla de la plantilla (Mes, Tiempo Total, Tiempo de Vuelo). */
    columnaMes: string
    columnaTiempoTotal: string
    columnaTiempoDeVuelo: string
  }
  resumen: { hoja: string; tabla: string; filaModelo: number }
  tablero: { hoja: string; celdaActualizacion: string }
}

const FECHAS_DE_LA_HOJA_DE_MES: CeldasDeFechas = {
  mes: 'B5',
  anio: 'H5',
  desde: 'C6',
  hasta: 'H6',
  filaDiaDeLaSemana: 8,
  filaFecha: 9,
  columnaDelDia1: 'B',
}

export const PLANTILLA_CONTROL: MapaControl = {
  archivo: 'control-vuelos.xlsx',
  aeronave: {
    celdaFechaDeGeneracion: 'I2',
    celdaCodigo: 'I5',
    celdaRevision: 'I6',
    filaEncabezado: 11,
    columnas: 18,
    columnaMes: 'D',
    columnaTiempoTotal: 'K',
    columnaTiempoDeVuelo: 'N',
  },
  resumen: { hoja: 'Resumen Vuelos', tabla: 'DatosConsolidados', filaModelo: 2 },
  tablero: { hoja: 'DASHBOARD', celdaActualizacion: 'B3' },
}

export const PLANTILLA_HORAS: MapaHoras = {
  archivo: 'horas-pilotos.xlsx',
  hojasDelMes: [
    'ENERO',
    'FEBRERO',
    'MARZO',
    'ABRIL',
    'MAYO',
    'JUNIO',
    'JULIO',
    'AGOSTO',
    'SEPTIEMBRE',
    'OCTUBRE',
    'NOVIEMBRE',
    'DICIEMBRE',
  ],
  pilotosPorHoja: 5,
  filaPilotos: 10,
  encabezado: { revision: 'X2', fechaRevision: 'X3', codigo: 'X4', prefijoDelCodigo: '' },
  fechas: FECHAS_DE_LA_HOJA_DE_MES,
  festivos: {
    hojaDeLaLista: 'LISTA ',
    columnaDeLaLista: 'B',
    primeraFilaDeLaLista: 2,
    ultimaFilaDeLaLista: 20,
    colorRojoDeLosDias: 'FFFF0000',
  },
  filaSemanas: 18,
  columnasSemana: ['B', 'H', 'O', 'V'],
  columnaFatiga: 'AB',
  columnaTotal: 'AG',
  ultimaFilaDelReporte: 30,
}

export const PLANTILLA_PROGRAMACION: MapaProgramacion = {
  archivo: 'programacion-pilotos.xlsx',
  hojasDelMes: ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'],
  pilotosPorHoja: 5,
  filaPilotos: 10,
  celdaTitulo: 'H1',
  encabezado: { revision: 'X2', fechaRevision: 'X3', codigo: 'X4', prefijoDelCodigo: 'Codigo: ' },
  fechas: FECHAS_DE_LA_HOJA_DE_MES,
  festivos: {
    hojaDeLaLista: 'LISTA FESTIVOS ',
    columnaDeLaLista: 'B',
    primeraFilaDeLaLista: 2,
    ultimaFilaDeLaLista: 20,
    colorRojoDeLosDias: 'FFFF0000',
  },
  tablaDeFestivosDelMes: { primeraFila: 18, ultimaFila: 21, columnaDia: 'B', columnaNombre: 'C' },
}
