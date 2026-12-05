import { useMemo, useState } from 'react'
import {
  ESTADOS_PROGRAMACION,
  MAX_ASIGNACIONES_CONSECUTIVAS,
  calcularCumplida,
  revisarProgramacion,
  type EstadoProgramacion,
} from '@/domain/programacion'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { useHoy } from '@/shared/hooks/useHoy'
import {
  Boton,
  CampoTexto,
  Cargando,
  DialogoConfirmacion,
  EstadoVacio,
  MensajeError,
  Tarjeta,
} from '@/shared/ui'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { armarMes } from '../hooks/armarMes'
import {
  useEditorDeProgramacion,
  useGenerarPropuesta,
  useRestablecerCumplida,
} from '../hooks/useEditorDeProgramacion'
import { useProgramacionDelMes, useTripulantesDeProgramacion } from '../hooks/useProgramacion'
import type { EstadoGuardado, Hoja } from '../types'
import { ASPECTO_ESTADO, nombreDelMes } from './formato'
import { TablaProgramacion } from './TablaProgramacion'
import estilos from './programacion.module.css'

const MES_VALIDO = /^\d{4}-(0[1-9]|1[0-2])$/

const TEXTO_GUARDADO: Record<EstadoGuardado, string> = {
  al_dia: 'Todos los cambios están guardados.',
  pendiente: 'Cambios sin guardar: se guardan solos en un momento.',
  guardando: 'Guardando…',
  error: 'No se guardaron los últimos cambios.',
}

/**
 * Programación de tripulaciones (Dirección, director y admin; Fase 6, ADR-0009). Pestañas
 * Programada y Cumplida, como `xv.prog` del prototipo. Se elige un estado y se tocan días;
 * los cambios se guardan por lote (useEditorDeProgramacion).
 */
export function ProgramacionPage() {
  const hoy = useHoy()
  const { avisar } = useAvisos()
  const [mesElegido, setMesElegido] = useState<string | null>(null)
  const anioMes = mesElegido !== null && MES_VALIDO.test(mesElegido) ? mesElegido : hoy.slice(0, 7)
  const [hoja, setHoja] = useState<Hoja>('programada')
  const [pincel, setPincel] = useState<EstadoProgramacion>('vuelo')
  const [confirmando, setConfirmando] = useState<'propuesta' | 'restablecer' | null>(null)
  const [sinCumplir, setSinCumplir] = useState<string[] | null>(null)

  const tripulantes = useTripulantesDeProgramacion()
  const datos = useProgramacionDelMes(anioMes)
  const editor = useEditorDeProgramacion(anioMes)
  const propuesta = useGenerarPropuesta(anioMes, editor.guardarAhora)
  const restablecer = useRestablecerCumplida(anioMes, editor.guardarAhora)

  const meses = useMemo(
    () =>
      tripulantes.lista && datos.data
        ? armarMes(anioMes, tripulantes.lista, datos.data, editor.pendientes)
        : [],
    [anioMes, tripulantes.lista, datos.data, editor.pendientes],
  )

  function cambiarMes(valor: string) {
    void editor.guardarAhora()
    setSinCumplir(null)
    setMesElegido(valor)
  }

  function cambiarHoja(nueva: Hoja) {
    void editor.guardarAhora()
    setHoja(nueva)
  }

  async function confirmar() {
    const lista = tripulantes.lista ?? []
    try {
      if (confirmando === 'propuesta') {
        const nombres = await propuesta.mutateAsync(lista)
        setSinCumplir(nombres)
        avisar('exito', 'Propuesta generada.')
      } else if (confirmando === 'restablecer') {
        await restablecer.mutateAsync(lista.map((t) => t.id))
        avisar('exito', 'Programación cumplida restablecida.')
      }
    } catch (error) {
      avisar('error', mensajeDeError(error))
    }
    setConfirmando(null)
  }

  const error = tripulantes.error ?? datos.error
  const cuerpo = error ? (
    <MensajeError
      mensaje={mensajeDeError(error)}
      alReintentar={() => {
        void tripulantes.refetch()
        void datos.refetch()
      }}
    />
  ) : tripulantes.cargando || datos.isPending ? (
    <Cargando />
  ) : meses.length === 0 ? (
    <EstadoVacio titulo="No hay pilotos ni copilotos activos." />
  ) : (
    <TablaProgramacion
      etiqueta={`Programación ${hoja === 'programada' ? 'programada' : 'cumplida'} de ${nombreDelMes(anioMes)}`}
      anioMes={anioMes}
      hoja={hoja}
      meses={meses}
      hoy={hoy}
      alTocar={(tripulanteId, dia, actual) =>
        editor.pintar(hoja, tripulanteId, dia, pincel, actual)
      }
    />
  )

  const hayQueNoCumplen = meses.some((m) => {
    const dias =
      hoja === 'cumplida'
        ? calcularCumplida(m.programada, m.diasConVuelo, m.ajustes).dias
        : m.programada
    return !revisarProgramacion(dias).cumple
  })

  return (
    <>
      <Tarjeta titulo="Programación de tripulaciones">
        <div className={estilos.barra}>
          <CampoTexto
            etiqueta="Mes"
            type="month"
            value={mesElegido ?? anioMes}
            onChange={(e) => cambiarMes(e.target.value)}
          />
          <div role="tablist" aria-label="Programación" className={estilos.pestanas}>
            {(['programada', 'cumplida'] as const).map((h) => (
              <button
                key={h}
                type="button"
                role="tab"
                aria-selected={hoja === h}
                className={estilos.pestana}
                onClick={() => cambiarHoja(h)}
              >
                {h === 'programada' ? 'Programada' : 'Cumplida'}
              </button>
            ))}
          </div>
          {hoja === 'programada' ? (
            <Boton
              variante="secundario"
              onClick={() => setConfirmando('propuesta')}
              disabled={!tripulantes.lista?.length}
            >
              Generar propuesta automática
            </Boton>
          ) : (
            <Boton
              variante="secundario"
              onClick={() => setConfirmando('restablecer')}
              disabled={!tripulantes.lista?.length}
            >
              Restablecer cumplida
            </Boton>
          )}
        </div>

        <p className={estilos.ayuda}>
          {hoja === 'cumplida'
            ? 'Programación cumplida: parte de lo programado y marca VUELO los días con vuelos reportados. Elija un estado y toque un día para ajustarlo (borde dorado); toque de nuevo con el mismo estado para volver al valor calculado. «!» = había vuelo ese día y se cambió a otro estado.'
            : 'Elija un estado y toque los días para asignarlo; toque de nuevo con el mismo estado para dejar el día vacío. «?» con borde rojo = VUELO programado en un día ya pasado sin vuelo registrado.'}
        </p>

        <div role="group" aria-label="Estado para asignar" className={estilos.pinceles}>
          {ESTADOS_PROGRAMACION.map((e) => (
            <button
              key={e}
              type="button"
              className={estilos.pincel}
              style={{ background: ASPECTO_ESTADO[e].fondo, color: ASPECTO_ESTADO[e].texto }}
              aria-pressed={pincel === e}
              onClick={() => setPincel(e)}
            >
              {ASPECTO_ESTADO[e].letra} {ASPECTO_ESTADO[e].etiqueta}
            </button>
          ))}
        </div>

        <p className={estilos.guardado} role="status">
          {TEXTO_GUARDADO[editor.estado]}
        </p>
        {editor.estado === 'error' && editor.mensajeError && (
          <p className={estilos.error} role="alert">
            {editor.mensajeError} Se muestra lo que está guardado.
          </p>
        )}
        {sinCumplir && sinCumplir.length > 0 && (
          <p className={estilos.error} role="alert">
            {sinCumplir.length === 1 ? 'No cumple' : 'No cumplen'} todas las reglas por sus
            vacaciones: {sinCumplir.join(', ')}. Revise y ajuste.
          </p>
        )}
      </Tarjeta>

      {cuerpo}

      <p className={estilos.ayuda}>
        Regla de descanso: mínimo 9 días LIBRE en el mes, en 3 periodos de 2 días seguidos y 1 de 3
        días seguidos. Máximo {MAX_ASIGNACIONES_CONSECUTIVAS} asignaciones seguidas (vuelo, escuela
        de tierra, simulador, reserva).{' '}
        {hayQueNoCumplen && (
          <strong className={estilos.error}>Hay tripulantes que no cumplen.</strong>
        )}
      </p>

      <DialogoConfirmacion
        abierto={confirmando !== null}
        titulo={
          confirmando === 'propuesta' ? 'Generar propuesta automática' : 'Restablecer cumplida'
        }
        textoConfirmar={confirmando === 'propuesta' ? 'Generar propuesta' : 'Restablecer'}
        peligroso
        procesando={propuesta.isPending || restablecer.isPending}
        alConfirmar={() => void confirmar()}
        alCancelar={() => setConfirmando(null)}
      >
        {confirmando === 'propuesta'
          ? `Se reemplazará la programación de ${nombreDelMes(anioMes)} de todos los pilotos y copilotos activos (se conservan las VACACIONES). Máximo ${MAX_ASIGNACIONES_CONSECUTIVAS} asignaciones seguidas. ¿Continuar?`
          : `Se descartarán los ajustes de la programación cumplida de ${nombreDelMes(anioMes)} y volverá a lo programado más los vuelos reportados. ¿Continuar?`}
      </DialogoConfirmacion>
    </>
  )
}
