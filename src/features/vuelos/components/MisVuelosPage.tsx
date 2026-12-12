import { PaginaDeLista } from './PaginaDeLista'

/** "Mis vuelos" del piloto: sus vuelos como piloto o copiloto, en solo lectura (decisión P7). */
export function MisVuelosPage() {
  return (
    <PaginaDeLista
      titulo="Mis vuelos"
      subtitulo="Los vuelos en los que participaste, como piloto o copiloto. Tu bitácora de horas en Excel está en «Horas»."
      rutaBase="/mis-vuelos"
      conFiltroTripulante={false}
    />
  )
}
