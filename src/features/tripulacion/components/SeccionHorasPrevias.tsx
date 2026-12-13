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
  'Lo que trae la última bitácora en papel hasta su fecha, en el orden del formato; el tiempo ' +
  'total se escribe como aparece en ella. La bitácora de la app lo suma en «TOTAL ANTERIOR» con ' +
  'los vuelos y sesiones de simulador registrados después de esa fecha (los de esa fecha o antes ' +
  'no se suman: ya están aquí). Lo vacío cuenta como 00:00.'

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
      avisar('exito', 'Horas de la última bitácora guardadas.')
    } catch {
      // El error se muestra debajo del formulario (guardar.error).
    }
  }

  return (
    <form onSubmit={(e) => void enviar(e)} noValidate>
      <div className={estilos.rejilla}>
        <CampoTexto
          etiqueta="Fecha de la última bitácora"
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
        Guardar horas de la última bitácora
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

/** Horas de la última bitácora en papel del piloto o copiloto (Fase 9.3a, ADR-0019). */
export function SeccionHorasPrevias({ tripulanteId, editable }: SeccionHorasPreviasProps) {
  const consulta = useHorasPrevias(tripulanteId)

  let contenido
  if (consulta.isPending) contenido = <Cargando texto="Cargando las horas de la última bitácora…" />
  else if (consulta.isError) {
    contenido = (
      <MensajeError
        titulo="No se pudieron cargar las horas de la última bitácora"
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
    contenido = (
      <p className={estilos.vacio}>
        Sin horas de la última bitácora registradas (cuentan como 00:00).
      </p>
    )
  } else {
    const { fechaCorte, horas } = consulta.data
    contenido = (
      <dl className={estilos.datos}>
        <div>
          <dt>Fecha de la última bitácora</dt>
          <dd>{fechaCorte ? fechaParaMostrar(fechaCorte) : 'Sin fecha'}</dd>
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
    <Tarjeta titulo="Horas de la última bitácora" nivel={3}>
      <p className={estilos.nota}>{NOTA}</p>
      {contenido}
    </Tarjeta>
  )
}
