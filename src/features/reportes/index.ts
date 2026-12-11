// Módulo reportes (Fases 8.1 y 8.2, ADR-0013 y ADR-0014): estadísticas, bases de datos e importar
// los Excel anteriores de Aerocivil (solo admin), respaldos y limpieza de archivos huérfanos
// (solo admin).
export { AerocivilLayout } from './components/AerocivilLayout'
// Alerta de retención de documentos (Fase 9.2d, ADR-0018): solo el admin la ve.
export { AlertasDeRetencion } from './components/AlertasDeRetencion'
export { BasesDeDatosPage } from './components/BasesDeDatosPage'
// Dirección → Documentos (Fase 9.2b): director y admin, solo lectura.
export { DocumentosPage } from './components/DocumentosPage'
export { EstadisticasPage } from './components/EstadisticasPage'
export { ImportarExcelPage } from './components/ImportarExcelPage'
export { LimpiezaPage } from './components/LimpiezaPage'
export { RespaldosPage } from './components/RespaldosPage'
