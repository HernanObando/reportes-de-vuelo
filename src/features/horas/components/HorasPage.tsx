import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { esFechaValida } from '@/domain/horas'
import { useAeronaves } from '@/features/mantenimiento'
import { useSesion } from '@/features/sesion'
import { useHoy } from '@/shared/hooks/useHoy'
import {
  Cargando,
  CampoSeleccion,
  CampoTexto,
  EncabezadoPagina,
  EnlaceBoton,
  EstadoVacio,
  MensajeError,
  Tarjeta,
} from '@/shared/ui'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { useDatosDeHoras } from '../hooks/useDatosDeHoras'
import { useTripulantesDeHoras } from '../hooks/useTripulantesDeHoras'
import { BitacoraDelPiloto } from './BitacoraDelPiloto'
import { PanelDeHoras } from './PanelDeHoras'
import estilos from './horas.module.css'

/**
 * Horas (/horas). El piloto ve solo las suyas; el director y el admin eligen un piloto o
 * copiloto. Desde el control de horas se llega con ?tripulante=<id>&fecha=<AAAA-MM-DD>. Debajo del
 * panel va la bitácora de horas del tripulante elegido (Fase 9.3a, ADR-0019).
 */
export function HorasPage() {
  const { perfil } = useSesion()
  const hoy = useHoy()
  const [parametros] = useSearchParams()
  const esPiloto = perfil?.rol === 'piloto'
  const [fechaEscrita, setFechaEscrita] = useState(parametros.get('fecha') ?? hoy)
  const [elegido, setElegido] = useState(parametros.get('tripulante') ?? '')
  const referencia = esFechaValida(fechaEscrita) ? fechaEscrita : null

  const tripulantes = useTripulantesDeHoras()
  const aeronaves = useAeronaves()
  const datos = useDatosDeHoras(referencia)

  // El piloto nunca elige: solo ve su propio tripulante (y la base solo le entrega los suyos).
  const tripulanteId = esPiloto
    ? perfil.tripulanteId
    : (tripulantes.lista?.find((t) => t.id === elegido)?.id ?? tripulantes.lista?.[0]?.id ?? null)
  const nombre = esPiloto
    ? (tripulantes.lista?.find((t) => t.id === tripulanteId)?.nombre ??
      perfil.nombre ??
      'Mis horas')
    : (tripulantes.lista?.find((t) => t.id === tripulanteId)?.nombre ?? '')

  const fallida = [tripulantes, aeronaves, datos].find((c) => c.error)
  const matriculas = new Map((aeronaves.data ?? []).map((a) => [a.id, a.matricula]))

  const controles = (
    <Tarjeta>
      <div className={estilos.controles}>
        {!esPiloto && (
          <CampoSeleccion
            etiqueta="Tripulante"
            opciones={(tripulantes.lista ?? []).map((t) => ({ valor: t.id, etiqueta: t.nombre }))}
            value={tripulanteId ?? ''}
            onChange={(e) => setElegido(e.target.value)}
          />
        )}
        <CampoTexto
          etiqueta="Fecha de referencia"
          type="date"
          value={fechaEscrita}
          onChange={(e) => setFechaEscrita(e.target.value)}
          error={referencia ? undefined : 'Escribe una fecha válida.'}
        />
        {!esPiloto && (
          <div>
            <EnlaceBoton
              to={`/direccion/horas${referencia ? `?fecha=${referencia}` : ''}`}
              variante="secundario"
            >
              Ver control de todos
            </EnlaceBoton>
          </div>
        )}
      </div>
    </Tarjeta>
  )

  let contenido
  if (fallida) {
    contenido = (
      <MensajeError
        mensaje={mensajeDeError(fallida.error)}
        alReintentar={() => {
          void tripulantes.refetch()
          void aeronaves.refetch()
          void datos.refetch()
        }}
      />
    )
  } else if (esPiloto && !perfil.tripulanteId) {
    contenido = (
      <EstadoVacio titulo="Tu usuario no está vinculado a un tripulante">
        Pide al director que lo vincule para ver tus horas.
      </EstadoVacio>
    )
  } else if (!referencia) {
    contenido = null
  } else if (tripulantes.cargando || !aeronaves.data || !datos.data) {
    contenido = <Cargando />
  } else if (!tripulanteId) {
    contenido = <EstadoVacio titulo="No hay pilotos ni copilotos activos" />
  } else {
    const panel = (
      <PanelDeHoras
        tripulante={{ id: tripulanteId, nombre }}
        referencia={referencia}
        datos={datos.data}
        matriculas={matriculas}
      />
    )
    const bitacora = (
      <BitacoraDelPiloto
        // Otro tripulante: la bitácora empieza de nuevo con el mes actual.
        key={tripulanteId}
        tripulante={{ id: tripulanteId, nombre }}
        aeronaves={aeronaves.data}
        rutaDeVuelos={esPiloto ? '/mis-vuelos' : '/historial'}
        esPiloto={esPiloto}
      />
    )
    // El piloto ve primero su bitácora (con «Descargar bitácora (Excel)» sin tener que bajar);
    // director y admin, el panel de horas y debajo la bitácora (decisión de Darío, 12-dic-2026).
    contenido = esPiloto ? (
      <>
        {bitacora}
        {panel}
      </>
    ) : (
      <>
        {panel}
        {bitacora}
      </>
    )
  }

  // Sin el perfil no se sabe si es piloto: no se muestra nada (ni selector) hasta tenerlo.
  if (!perfil) return <Cargando />

  return (
    <>
      <EncabezadoPagina
        titulo="Horas"
        subtitulo={
          esPiloto
            ? 'Tus horas de vuelo frente a los límites.'
            : 'Horas de cada piloto y copiloto frente a los límites.'
        }
      />
      {controles}
      {contenido}
    </>
  )
}
