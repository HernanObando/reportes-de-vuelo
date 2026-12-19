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
  /**
   * Celda de los guiones de la firma del Director de operaciones en cada hoja de mes (enero a
   * diciembre; cambia de hoja a hoja en PROGRAMACIÓN). El nombre va en la fila de abajo, en la
   * misma columna, y la imagen de la firma sobre los guiones (Fase 9.3c, ADR-0022).
   */
  lineaDeFirma: readonly string[]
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
  lineaDeFirma: Array.from({ length: 12 }, () => 'W25'),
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
  // ENE … DIC, en el orden de hojasDelMes (en la plantilla la hoja DIC está antes que NOV).
  lineaDeFirma: [
    'X23',
    'X23',
    'X24',
    'X23',
    'Y22',
    'Y22',
    'Y22',
    'Y22',
    'X24',
    'X24',
    'X24',
    'X23',
  ],
}

// --- Bitácora de horas de pilotos (Fase 9.3a, ADR-0019) ----------------------------------------

/**
 * Columnas de horas de la bitácora, de izquierda a derecha (M … X). SIMULADOR y ESCUELA DE
 * ENTRENAMIENTO quedan mapeadas aunque la app aún no registre simulador ni vuelos de escuela.
 */
export type ColumnaDeHorasDeBitacora =
  | 'simulador'
  | 'escuelaDobleComando'
  | 'escuelaSolo'
  | 'escuelaNoche'
  | 'escuelaInstrumentosSim'
  | 'copilotoDia'
  | 'copilotoNoche'
  | 'copilotoInstrumentos'
  | 'autonomoDia'
  | 'autonomoNoche'
  | 'autonomoInstrumentos'
  | 'tiempoTotal'

export interface MapaBitacora {
  /** Archivo en `src/assets/plantillas/` (copia de «Formato Bitacora horas pilotos.xlsx»). */
  archivo: string
  /** Única hoja de la plantilla; con más renglones se agregan hojas idénticas. */
  hoja: string
  /** Primera fila de datos y cuántos renglones caben en una hoja (filas 3 a 13). */
  primeraFila: number
  renglonesPorHoja: number
  /** Filas de TOTAL, TOTAL ANTERIOR y GRAN TOTAL (las sumas van en las columnas de horas). */
  filaTotal: number
  filaTotalAnterior: number
  filaGranTotal: number
  /** Celdas de cada renglón. ETAPAS (H:J) y OBSERVACIONES (K:L) están combinadas. */
  columnas: {
    fecha: string
    marca: string
    clase: string
    tipo: string
    matricula: string
    marcaMotor: string
    hp: string
    etapas: string
    observaciones: string
  }
  columnasDeHoras: Record<ColumnaDeHorasDeBitacora, string>
}

export const PLANTILLA_BITACORA: MapaBitacora = {
  archivo: 'bitacora-pilotos.xlsx',
  hoja: 'Hoja1',
  primeraFila: 3,
  renglonesPorHoja: 11,
  filaTotal: 14,
  filaTotalAnterior: 15,
  filaGranTotal: 16,
  columnas: {
    fecha: 'A',
    marca: 'B',
    clase: 'C',
    tipo: 'D',
    matricula: 'E',
    marcaMotor: 'F',
    hp: 'G',
    etapas: 'H',
    observaciones: 'K',
  },
  columnasDeHoras: {
    simulador: 'M',
    escuelaDobleComando: 'N',
    escuelaSolo: 'O',
    escuelaNoche: 'P',
    escuelaInstrumentosSim: 'Q',
    copilotoDia: 'R',
    copilotoNoche: 'S',
    copilotoInstrumentos: 'T',
    autonomoDia: 'U',
    autonomoNoche: 'V',
    autonomoInstrumentos: 'W',
    tiempoTotal: 'X',
  },
}
