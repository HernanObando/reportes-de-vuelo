/**
 * Marcas de los datos de la prueba E2E (docs/pruebas/PLAN-DE-DATOS-E2E.md). Todo lo que crea la
 * prueba lleva una de estas marcas o cae en el mes de trabajo, que está vacío antes de empezar.
 */

/** Mes de trabajo de la prueba: vuelos, horas, programación, reportes y cartas. */
export const MES_E2E = '2031-03'
export const PRIMER_DIA_E2E = '2031-03-01'
export const ULTIMO_DIA_E2E = '2031-03-31'
/** Nombre del mes como lo escribe la app («Marzo de 2031»). */
/** Como lo escribe la app en Programación y Reportes (en minúscula). */
export const NOMBRE_MES_E2E = 'marzo de 2031'

export const PREFIJO_TRIPULANTE = 'E2E-'
export const PREFIJO_MATRICULA = 'HKE2E'
/**
 * Aeronave de la importación: el lector de Excel solo reconoce una hoja de aeronave si su nombre trae
 * «HK» seguido de dígitos (la app nombra la hoja «modelo matrícula»), por eso no puede empezar por HKE2E.
 */
export const PREFIJO_MATRICULA_IMPORTACION = 'HK0E2E'
export const PREFIJOS_MATRICULA = [PREFIJO_MATRICULA, PREFIJO_MATRICULA_IMPORTACION] as const
/** Códigos OACI ficticios: empiezan por QQE y no están en la base antes de la prueba. */
export const PREFIJO_AEROPUERTO = 'QQE'
export const PREFIJO_CERTIFICACION = 'CERTIFICACION_HORAS_E2E_'
export const PREFIJO_NOTA_RESPALDO = 'E2E'
/**
 * La cuenta de piloto de la prueba está vinculada a «PRUEBA Piloto», así que su certificación queda
 * a ese nombre. La limpieza borra SOLO este documento (periodo reservado para la prueba) y solo si lo
 * pidió un tripulante (aprobado por Darío). Nada más de PRUEBA Piloto.
 */
export const CERTIFICACION_PROPIA = `CERTIFICACION_HORAS_PRUEBA_PILOTO_${PRIMER_DIA_E2E}_${ULTIMO_DIA_E2E}.pdf`

/**
 * Firma del Director de operaciones (Fase 9.3c): las solicitudes de certificado firmado que crea la
 * prueba llevan este prefijo en el motivo, y el nombre ficticio del director solo se escribe si el
 * nombre estaba vacío (se restaura al final). Mismo valor que NOMBRE_FICTICIO_DEL_DIRECTOR de
 * src/test/firmaFicticia.ts (aquí sin alias: «npm run e2e:limpiar» corre con Node directamente).
 */
export const PREFIJO_MOTIVO_SOLICITUD = 'E2E-'
export const NOMBRE_DIRECTOR_E2E = 'E2E-Director Ficticio'

/** Datos de Darío que la limpieza nunca borra (salvo su programación del mes de trabajo). */
export const MATRICULAS_PROTEGIDAS: readonly string[] = ['HK900', 'HK901', 'HK902']
export const AEROPUERTOS_PROTEGIDOS: readonly string[] = ['SKAR']
export const PREFIJO_PROTEGIDO = 'PRUEBA'

/** Tripulantes que crea la preparación (por la API, como admin). */
export const TRIPULANTES = {
  ana: { nombre: 'E2E-Ana Piloto', cargo: 'piloto' },
  beto: { nombre: 'E2E-Beto Piloto', cargo: 'piloto' },
  carla: { nombre: 'E2E-Carla Copiloto', cargo: 'copiloto' },
  diana: { nombre: 'E2E-Diana Copiloto', cargo: 'copiloto' },
  eva: { nombre: 'E2E-Eva Piloto', cargo: 'piloto' },
  fede: { nombre: 'E2E-Fede Piloto', cargo: 'piloto' },
  gina: { nombre: 'E2E-Gina Copiloto', cargo: 'copiloto' },
  hugo: { nombre: 'E2E-Hugo Piloto', cargo: 'piloto' },
  olga: { nombre: 'E2E-Olga Operadora', cargo: 'operador' },
} as const

/** Licencia de Ana (sale en la carta de certificación). */
export const LICENCIA_ANA = { tipo: 'PTL', numero: 'E2E-0001' }
export const DOCUMENTO_ANA = '1000000001'

/** Aeronaves que crea la preparación. HKE2E1: vuelos de la prueba; HK0E2E2: importación. */
export const AERONAVES = {
  principal: {
    matricula: 'HKE2E1',
    modelo: 'E2E-B200',
    intervaloMin: 50 * 60,
    horasInicialesMin: 1000 * 60,
    servicioBaseMin: 990 * 60,
  },
  importacion: {
    matricula: 'HK0E2E2',
    modelo: 'E2E-C208',
    intervaloMin: 100 * 60,
    horasInicialesMin: 500 * 60,
    servicioBaseMin: 500 * 60,
  },
} as const

/** Aeropuertos: A y B los crea la preparación; C la prueba de aeropuertos; D se crea solo al registrar un vuelo. */
export const AEROPUERTOS = {
  a: { codigo: 'QQEA', descripcion: 'E2E Aeropuerto A (prueba)' },
  b: { codigo: 'QQEB', descripcion: 'E2E Aeropuerto B (prueba)' },
  c: { codigo: 'QQEC', descripcion: 'E2E Aeropuerto C (prueba)' },
  d: { codigo: 'QQED' },
} as const

/** Programación que deja la preparación para probar los avisos de LIBRE y VACACIONES. */
export const DIA_LIBRE_BETO = '2031-03-20'
export const DIA_VACACIONES_BETO = '2031-03-21'
