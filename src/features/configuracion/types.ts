// Tipos del módulo configuracion (Fase 3.2): datos de la compañía y de las plantillas.

/**
 * Datos de la compañía (tabla compania, una sola fila). Se usan en las cartas en PDF y en
 * las plantillas de los reportes (prototipo: ciaView, cartaPDF y compHead; P1).
 */
export interface DatosCompania {
  nombre: string
  direccion: string | null
  web: string | null
  /** Obligatoria (ADR-0005, decisión 20). */
  ciudad: string
  /** Destinatario por defecto de la carta de estadística mensual. */
  destinatarioEstadistica: string | null
  // Datos fijos de cada plantilla (P1): código del formato, revisión y fecha de revisión.
  codigoControlVuelos: string
  revisionControlVuelos: string
  fechaRevisionControlVuelos: string
  codigoHoras: string
  revisionHoras: string
  fechaRevisionHoras: string
  codigoProgramacion: string
  revisionProgramacion: string
  fechaRevisionProgramacion: string
}

export interface Compania extends DatosCompania {
  id: string
  /**
   * Nombre del Director de operaciones: lo escribe solo el director en su sección de
   * Configuración (Fase 9.3c, ADR-0022); el admin lo ve sin poder cambiarlo.
   */
  directorOperaciones: string | null
  /** Ruta de la imagen de la firma en el bucket privado «firmas» (null: sin firma). */
  firmaRuta: string | null
  /** Quién subió la firma (lo pone la base): solo esa persona la usa, la cambia o la quita. */
  firmaUsuarioId: string | null
  firmaActualizadaEn: string | null
}

/**
 * Valores que propone el formulario mientras la compañía no tiene datos guardados: ciudad y
 * destinatario como getCia del prototipo; los de las plantillas, iguales a los valores por
 * defecto de las columnas (migración 20261204155129_compania_plantillas.sql).
 */
export const DATOS_COMPANIA_INICIALES: DatosCompania = {
  nombre: '',
  direccion: null,
  web: null,
  ciudad: 'Bogotá D.C.',
  destinatarioEstadistica: 'Unidad Administrativa Especial de Aeronáutica Civil',
  codigoControlVuelos: '4_XCL_AVI_BOG_COL_018',
  revisionControlVuelos: 'Rev. Original',
  fechaRevisionControlVuelos: 'Abril de 2025',
  codigoHoras: '4_XCL_AVI_COL_BOG_012',
  revisionHoras: 'Rev. Original',
  fechaRevisionHoras: 'Abril de 2025',
  codigoProgramacion: '4_XCL_AVI_COL_BOG_011',
  revisionProgramacion: 'Rev. Original',
  fechaRevisionProgramacion: 'Abril de 2025',
}
