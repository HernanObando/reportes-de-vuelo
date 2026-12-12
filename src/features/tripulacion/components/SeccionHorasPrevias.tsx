import { useState, type FormEvent } from 'react'
import {
  COLUMNAS_DE_HORAS,
  etiquetaDeColumna,
  horasEnCero,
  type HorasDeBitacora,
} from '@/domain/bitacora'
import { esFechaValida } from '@/domain/horas'
import { errorDeTiempo, formatearDuracion, minutosDeDuracion } from '@/domain/tiempos'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { Boton, Cargando, CampoTexto, CampoTiempo, MensajeError, Tarjeta } from '@/shared/ui'
import { useGuardarHorasPrevias, useHorasPrevias } from '../hooks/useHorasPrevias'
import estilos from './tripulacion.module.css'

type Textos = Record<keyof HorasDeBitacora, string>

const NOTA =
  'Horas de la bitácora en papel hasta la fecha de corte. La bitácora de la app las suma en ' +
  '«TOTAL ANTERIOR» con los vuelos registrados después de esa fecha (los de esa fecha o antes no ' +
  'se suman: ya están aquí). Lo vacío cuenta como 00:00.'

function textosDe(horas: HorasDeBitacora): Textos {
  return Object.fromEntries(
    COLUMNAS_DE_HORAS.map((c) => [c, formatearDuracion(horas[c])]),
  ) as Textos
}

function Formulario({
  tripulanteId,
  fechaCorte,
  horas,
}: {
  tripulanteId: string
  fechaCorte: string
  horas: HorasDeBitacora
}) {
  const { avisar } = useAvisos()
  const guardar = useGuardarHorasPrevias()
  const [corte, setCorte] = useState(fechaCorte)
  const [textos, setTextos] = useState<Textos>(() => textosDe(horas))
  const [intentado, setIntentado] = useState(false)

  const errorCorte =
    corte !== '' && !esFechaValida(corte) ? 'Escribe una fecha válida o déjala vacía.' : undefined
  const errores = Object.fromEntries(
    COLUMNAS_DE_HORAS.map((c) => [c, errorDeTiempo(textos[c], 'duracion') ?? undefined]),
  ) as Record<keyof HorasDeBitacora, string | undefined>
  const hayErrores = Boolean(errorCorte) || COLUMNAS_DE_HORAS.some((c) => errores[c])

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (hayErrores) return
    const nuevas = horasEnCero()
    for (const c of COLUMNAS_DE_HORAS) nuevas[c] = minutosDeDuracion(textos[c]) ?? 0
    try {
      await guardar.mutateAsync({
        tripulanteId,
        previas: { fechaCorte: corte === '' ? null : corte, horas: nuevas },
      })
      avisar('exito', 'Horas previas guardadas.')
    } catch {
      // El error se muestra debajo del formulario (guardar.error).
    }
  }

  return (
    <form onSubmit={(e) => void enviar(e)} noValidate>
      <div className={estilos.rejilla}>
        <CampoTexto
          etiqueta="Fecha de corte"
          type="date"
          value={corte}
          onChange={(e) => setCorte(e.target.value)}
          error={intentado ? errorCorte : undefined}
        />
        {COLUMNAS_DE_HORAS.map((c) => (
          <CampoTiempo
            key={c}
            tipo="duracion"
            etiqueta={`${etiquetaDeColumna(c)} (HH:MM)`}
            value={textos[c]}
            onChange={(texto) => setTextos((t) => ({ ...t, [c]: texto }))}
            error={intentado ? errores[c] : undefined}
          />
        ))}
      </div>
      <Boton type="submit" cargando={guardar.isPending} textoCargando="Guardando…">
        Guardar horas previas
      </Boton>
      {guardar.isError && (
        <p className={estilos.errorFormulario} role="alert">
          {guardar.error.message}
        </p>
      )}
    </form>
  )
}

interface SeccionHorasPreviasProps {
  tripulanteId: string
  /** Director y admin las cambian; el piloto las ve en «Mis Datos». */
  editable: boolean
}

/** Horas previas del piloto o copiloto para la bitácora (Fase 9.3a, ADR-0019). */
export function SeccionHorasPrevias({ tripulanteId, editable }: SeccionHorasPreviasProps) {
  const consulta = useHorasPrevias(tripulanteId)

  let contenido
  if (consulta.isPending) contenido = <Cargando texto="Cargando horas previas…" />
  else if (consulta.isError) {
    contenido = (
      <MensajeError
        titulo="No se pudieron cargar las horas previas"
        mensaje={consulta.error.message}
        alReintentar={() => void consulta.refetch()}
      />
    )
  } else if (editable) {
    contenido = (
      <Formulario
        // Al guardar se vuelve a montar con lo que quedó en la base.
        key={JSON.stringify(consulta.data)}
        tripulanteId={tripulanteId}
        fechaCorte={consulta.data?.fechaCorte ?? ''}
        horas={consulta.data?.horas ?? horasEnCero()}
      />
    )
  } else if (!consulta.data) {
    contenido = <p className={estilos.vacio}>Sin horas previas registradas (cuentan como 00:00).</p>
  } else {
    const { fechaCorte, horas } = consulta.data
    contenido = (
      <dl className={estilos.datos}>
        <div>
          <dt>Fecha de corte</dt>
          <dd>{fechaCorte ? fechaParaMostrar(fechaCorte) : 'Sin fecha de corte'}</dd>
        </div>
        {COLUMNAS_DE_HORAS.map((c) => (
          <div key={c}>
            <dt>{etiquetaDeColumna(c)}</dt>
            <dd>{formatearDuracion(horas[c])}</dd>
          </div>
        ))}
      </dl>
    )
  }

  return (
    <Tarjeta titulo="Horas previas (bitácora)" nivel={3}>
      <p className={estilos.nota}>{NOTA}</p>
      {contenido}
    </Tarjeta>
  )
}
