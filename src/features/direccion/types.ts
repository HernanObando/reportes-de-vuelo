// Tipos del módulo direccion (Fase 3.2): lista de aeropuertos.

/**
 * Aeropuerto de la lista que se sugiere como origen y destino de los vuelos (P2). Los vuelos
 * guardan el código como texto: no hay clave foránea hacia esta tabla.
 */
export interface Aeropuerto {
  id: string
  codigoOaci: string
  /** Nombre y ciudad, por ejemplo "El Dorado, Bogotá". */
  descripcion: string
  activo: boolean
}

export interface DatosAeropuerto {
  codigoOaci: string
  descripcion: string
  activo: boolean
}

/** CHECK de aeropuertos.codigo_oaci: 4 letras mayúsculas. */
export const PATRON_CODIGO_OACI = /^[A-Z]{4}$/
