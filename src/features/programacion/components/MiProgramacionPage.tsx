import { useMemo, useState } from 'react'
import { MAX_ASIGNACIONES_CONSECUTIVAS } from '@/domain/programacion'
import { useSesion } from '@/features/sesion'
import { useHoy } from '@/shared/hooks/useHoy'
import {
  CampoTexto,
  Cargando,
  EncabezadoPagina,
  EstadoVacio,
  MensajeError,
  Tarjeta,
} from '@/shared/ui'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { armarMes } from '../hooks/armarMes'
import { useProgramacionDelMes, useTripulantesDeProgramacion } from '../hooks/useProgramacion'
import { nombreDelMes } from './formato'
import { TablaProgramacion } from './TablaProgramacion'
import estilos from './programacion.module.css'

const MES_VALIDO = /^\d{4}-(0[1-9]|1[0-2])$/
const SIN_PENDIENTES = new Map()

/**
 * Mi programación (piloto, solo lectura; decisión P7): su programada y su cumplida del mes.
 * La base solo le devuelve lo suyo (RLS).
 */
export function MiProgramacionPage() {
  const hoy = useHoy()
  const { perfil } = useSesion()
  const [mesElegido, setMesElegido] = useState<string | null>(null)
  const anioMes = mesElegido !== null && MES_VALIDO.test(mesElegido) ? mesElegido : hoy.slice(0, 7)
  const tripulantes = useTripulantesDeProgramacion()
  const datos = useProgramacionDelMes(anioMes)

  const tripulanteId = perfil?.tripulanteId ?? null
  const meses = useMemo(() => {
    if (!tripulanteId || !datos.data) return []
    const nombre =
      tripulantes.lista?.find((t) => t.id === tripulanteId)?.nombre ?? perfil?.nombre ?? 'Yo'
    return armarMes(anioMes, [{ id: tripulanteId, nombre }], datos.data, SIN_PENDIENTES)
  }, [anioMes, tripulanteId, tripulantes.lista, datos.data, perfil?.nombre])

  let cuerpo
  if (!tripulanteId) {
    cuerpo = (
      <EstadoVacio titulo="Tu usuario no está vinculado a un tripulante.">
        Pide al administrador que lo vincule para ver tu programación.
      </EstadoVacio>
    )
  } else if (datos.isError) {
    cuerpo = (
      <MensajeError
        mensaje={mensajeDeError(datos.error)}
        alReintentar={() => void datos.refetch()}
      />
    )
  } else if (datos.isPending || tripulantes.cargando) {
    cuerpo = <Cargando />
  } else {
    cuerpo = (
      <>
        <Tarjeta titulo="Programada">
          <TablaProgramacion
            etiqueta={`Mi programación programada de ${nombreDelMes(anioMes)}`}
            anioMes={anioMes}
            hoja="programada"
            meses={meses}
            hoy={hoy}
          />
        </Tarjeta>
        <Tarjeta titulo="Cumplida">
          <TablaProgramacion
            etiqueta={`Mi programación cumplida de ${nombreDelMes(anioMes)}`}
            anioMes={anioMes}
            hoja="cumplida"
            meses={meses}
            hoy={hoy}
          />
        </Tarjeta>
        <p className={estilos.ayuda}>
          La cumplida parte de lo programado, marca VUELO los días con vuelos reportados y aplica
          los ajustes del director (borde dorado). Regla de descanso: mínimo 9 días LIBRE en 3
          periodos de 2 días y 1 de 3. Máximo {MAX_ASIGNACIONES_CONSECUTIVAS} asignaciones seguidas.
        </p>
      </>
    )
  }

  return (
    <section>
      <EncabezadoPagina
        titulo="Mi programación"
        subtitulo="Consulta en solo lectura. La programación la hace el director."
      />
      <Tarjeta>
        <div className={estilos.barra}>
          <CampoTexto
            etiqueta="Mes"
            type="month"
            value={mesElegido ?? anioMes}
            onChange={(e) => setMesElegido(e.target.value)}
          />
        </div>
      </Tarjeta>
      {cuerpo}
    </section>
  )
}
