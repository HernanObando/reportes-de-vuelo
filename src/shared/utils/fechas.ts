/**
 * Fechas para mostrar en pantalla como DD/MM/AAAA (decisión de Darío, ajustes de la Fase 3.1).
 * En la base y en src/domain las fechas siguen como "AAAA-MM-DD" (tipo date); solo cambia
 * cómo se ven.
 */

const FECHA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/

/** "2027-01-20" → "20/01/2027". Si no es una fecha "AAAA-MM-DD", la devuelve igual. */
export function fechaParaMostrar(fecha: string): string {
  const partes = FECHA_ISO.exec(fecha)
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : fecha
}
