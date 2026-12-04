// Tipos del módulo tripulacion (Fase 3.1). Los tipos de certificado, cargo y la regla de
// vencimientos vienen de src/domain/vencimientos.ts (ADR-0004).
import type {
  CargoTripulante,
  CertificadoTripulante,
  MotivoVencimiento,
  TipoCertificado,
} from '@/domain/vencimientos'

export type { CargoTripulante, TipoCertificado }

/** Texto de cada motivo de alerta, como `cwSt` del prototipo. */
export const TEXTO_MOTIVO_VENCIMIENTO: Record<MotivoVencimiento, string> = {
  vencido: 'vencido',
  vence_1_mes: 'vence en 1 mes o menos',
  vence_2_meses: 'vence en 2 meses o menos',
}

export const ETIQUETA_CARGO: Record<CargoTripulante, string> = {
  piloto: 'Piloto',
  copiloto: 'Copiloto',
  operador: 'Operador',
  despachador: 'Despachador',
}

export const ETIQUETA_CARGO_PLURAL: Record<CargoTripulante, string> = {
  piloto: 'Pilotos',
  copiloto: 'Copilotos',
  operador: 'Operadores',
  despachador: 'Despachadores',
}

/** Secciones de la ficha, en el orden del prototipo (cwHTML). */
export const TIPOS_CERTIFICADO: readonly TipoCertificado[] = [
  'medico',
  'chequeo_vuelo',
  'curso_tierra',
  'simulador',
  'crm',
  'ditching',
  'evacuacion',
  'mercancias_peligrosas',
  'otro_curso',
]

export const ETIQUETA_TIPO_CERTIFICADO: Record<TipoCertificado, string> = {
  medico: 'Certificado médico',
  chequeo_vuelo: 'Chequeos de vuelo',
  curso_tierra: 'Cursos de tierra',
  simulador: 'Simulador',
  crm: 'Curso CRM',
  ditching: 'Curso Ditching',
  evacuacion: 'Curso Evacuación',
  mercancias_peligrosas: 'Curso Mercancías peligrosas',
  otro_curso: 'Otros cursos',
}

/** Nombre de un solo ítem de cada tipo (títulos de los diálogos). */
export const ETIQUETA_TIPO_CERTIFICADO_SINGULAR: Record<TipoCertificado, string> = {
  medico: 'Certificado médico',
  chequeo_vuelo: 'Chequeo de vuelo',
  curso_tierra: 'Curso de tierra',
  simulador: 'Simulador',
  crm: 'Curso CRM',
  ditching: 'Curso Ditching',
  evacuacion: 'Curso Evacuación',
  mercancias_peligrosas: 'Curso Mercancías peligrosas',
  otro_curso: 'Otro curso',
}

/** Vigencias que el usuario elige para médico y chequeo (CHECK de la base: 6 o 12). */
export const VIGENCIAS_ELEGIBLES = [6, 12] as const

/**
 * Campos que admite cada tipo, según los CHECK de tripulante_certificados:
 * - vigencia: 'elegible' (6 o 12), 'libre' (meses del usuario) o null (fija o no vence).
 * - equipo solo en chequeo, curso de tierra y simulador; posición solo en chequeo;
 *   nombre del curso solo en otros cursos.
 * Es la forma de los datos de la tabla; las vigencias fijas y el cálculo de vencimientos
 * viven en src/domain/vencimientos.ts.
 */
export const CAMPOS_POR_TIPO: Record<
  TipoCertificado,
  {
    vigencia: 'elegible' | 'libre' | null
    equipo: boolean
    posicion: boolean
    nombreCurso: boolean
  }
> = {
  medico: { vigencia: 'elegible', equipo: false, posicion: false, nombreCurso: false },
  chequeo_vuelo: { vigencia: 'elegible', equipo: true, posicion: true, nombreCurso: false },
  curso_tierra: { vigencia: null, equipo: true, posicion: false, nombreCurso: false },
  simulador: { vigencia: null, equipo: true, posicion: false, nombreCurso: false },
  crm: { vigencia: null, equipo: false, posicion: false, nombreCurso: false },
  ditching: { vigencia: null, equipo: false, posicion: false, nombreCurso: false },
  evacuacion: { vigencia: null, equipo: false, posicion: false, nombreCurso: false },
  mercancias_peligrosas: { vigencia: null, equipo: false, posicion: false, nombreCurso: false },
  otro_curso: { vigencia: 'libre', equipo: false, posicion: false, nombreCurso: true },
}

/** Bucket privado de Storage con los soportes de los certificados (ADR-0002). */
export const BUCKET_CERTIFICADOS = 'tripulacion-certificados'

/**
 * Tamaño máximo de cada soporte: 10 MB = 10 × 1024 × 1024 bytes (decisión de Darío, ajustes
 * de la Fase 3.1). El bucket tiene el mismo file_size_limit (migración 20261204153107).
 */
export const TAMANO_MAXIMO_ADJUNTO_BYTES = 10 * 1024 * 1024

/** Mensaje cuando un soporte supera TAMANO_MAXIMO_ADJUNTO_BYTES. */
export const MENSAJE_ARCHIVO_GRANDE = 'El archivo supera el límite de 10 MB.'

/** Archivo adjunto de un certificado (tabla adjuntos, bucket tripulacion-certificados). */
export interface Adjunto {
  id: string
  certificadoId: string
  ruta: string
  nombreArchivo: string
  tipoMime: string | null
  tamanoBytes: number | null
}

export interface Licencia {
  id: string
  tripulanteId: string
  tipo: string | null
  numero: string | null
}

/** Certificado con los campos que usa src/domain más su id y sus adjuntos. */
export interface Certificado extends CertificadoTripulante {
  id: string
  tripulanteId: string
  adjuntos: Adjunto[]
}

export interface Tripulante {
  id: string
  nombre: string
  cargo: CargoTripulante
  documentoIdentidad: string | null
  fechaVinculacion: string | null
  activo: boolean
  licencias: Licencia[]
  certificados: Certificado[]
}

export interface DatosTripulante {
  nombre: string
  cargo: CargoTripulante
  documentoIdentidad: string | null
  fechaVinculacion: string | null
  activo: boolean
}

/** Valores iniciales de un tripulante nuevo (el prototipo, crewBlank, empieza en Piloto). */
export const TRIPULANTE_NUEVO: DatosTripulante = {
  nombre: '',
  cargo: 'piloto',
  documentoIdentidad: null,
  fechaVinculacion: null,
  activo: true,
}

export interface DatosLicencia {
  tipo: string | null
  numero: string | null
}

export interface DatosCertificado {
  tipo: TipoCertificado
  fecha: string | null
  vigenciaMeses: number | null
  equipo: string | null
  posicion: string | null
  nombreCurso: string | null
}

/** Usuario de la aplicación vinculado al tripulante (perfiles.tripulante_id). */
export interface UsuarioVinculado {
  id: string
  nombre: string | null
  rol: string | null
  activo: boolean
}

export interface ResultadoEliminacion {
  /** Archivos de Storage que no se pudieron borrar (quedan huérfanos). */
  archivosSinBorrar: number
}
