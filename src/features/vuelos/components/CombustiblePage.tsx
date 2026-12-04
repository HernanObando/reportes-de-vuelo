import { useState } from 'react'
import { tanqueadoDelMes } from '@/domain/combustible'
import { useAeronaves } from '@/features/mantenimiento'
import { useHoy } from '@/shared/hooks/useHoy'
import { Cargando, CampoTexto, EstadoVacio, MensajeError, Tabla, Tarjeta } from '@/shared/ui'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { useVuelos } from '../hooks/useVuelos'
import { MAXIMO_FILAS_API } from '../types'
import estilos from './vuelos.module.css'

const numero = (n: number): string =>
  n.toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 1 })

const MES_VALIDO = /^\d{4}-(0[1-9]|1[0-2])$/

/**
 * Combustible tanqueado en el mes, por aeronave (Fase 5.2; `fuelMes` del prototipo). Vive en
 * Dirección porque el piloto solo ve sus propios vuelos (RLS) y la cifra sería parcial.
 * La cuenta es `tanqueadoDelMes` de src/domain/combustible.ts.
 */
export function CombustiblePage() {
  const hoy = useHoy()
  const [mesElegido, setMesElegido] = useState<string | null>(null)
  const mes = mesElegido !== null && MES_VALIDO.test(mesElegido) ? mesElegido : hoy.slice(0, 7)

  const flota = useAeronaves()
  const vuelos = useVuelos(mes)

  const cabecera = (
    <Tarjeta titulo="Mes">
      <div className={estilos.rejilla}>
        <CampoTexto
          etiqueta="Mes"
          type="month"
          value={mesElegido ?? mes}
          onChange={(e) => setMesElegido(e.target.value)}
        />
      </div>
    </Tarjeta>
  )

  if (flota.isError || vuelos.isError) {
    return (
      <>
        {cabecera}
        <MensajeError
          mensaje={mensajeDeError(flota.error ?? vuelos.error)}
          alReintentar={() => {
            void flota.refetch()
            void vuelos.refetch()
          }}
        />
      </>
    )
  }
  if (flota.isPending || vuelos.isPending) {
    return (
      <>
        {cabecera}
        <Cargando />
      </>
    )
  }

  const resultado = tanqueadoDelMes(flota.data, vuelos.data, mes)

  return (
    <>
      {cabecera}
      <Tarjeta titulo="Combustible tanqueado">
        {vuelos.data.length >= MAXIMO_FILAS_API && (
          <p className={estilos.errorTexto} role="status">
            El mes tiene {MAXIMO_FILAS_API} vuelos o más: la cifra puede estar incompleta.
          </p>
        )}
        {resultado.vuelosEnGalonesSinTipo > 0 && (
          <p className={estilos.errorTexto} role="status">
            {resultado.vuelosEnGalonesSinTipo}{' '}
            {resultado.vuelosEnGalonesSinTipo === 1 ? 'vuelo tiene' : 'vuelos tienen'} combustible
            en galones sin tipo (Jet A1 o Avgas) y no se pudo sumar. Corrígelo en el vuelo.
          </p>
        )}
        {resultado.filas.length === 0 ? (
          <EstadoVacio titulo="No hay aeronaves registradas." />
        ) : (
          <Tabla etiqueta="Tanqueado por aeronave">
            <thead>
              <tr>
                <th scope="col">Aeronave</th>
                <th scope="col">Modelo</th>
                <th scope="col">Vuelos con tanqueo</th>
                <th scope="col">Libras</th>
                <th scope="col">Galones</th>
              </tr>
            </thead>
            <tbody>
              {resultado.filas.map((f) => (
                <tr key={f.aeronaveId}>
                  <th scope="row">{f.matricula}</th>
                  <td>{f.modelo || '—'}</td>
                  <td>{f.vuelos}</td>
                  <td>{numero(f.libras)}</td>
                  <td>{numero(f.galones)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={2}>
                  Total
                </th>
                <td>{resultado.total.vuelos}</td>
                <td>{numero(resultado.total.libras)}</td>
                <td>{numero(resultado.total.galones)}</td>
              </tr>
            </tfoot>
          </Tabla>
        )}
      </Tarjeta>
    </>
  )
}
