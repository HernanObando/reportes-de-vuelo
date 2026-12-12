import { useState } from 'react'
import { limitesCercanosConVuelo, horasPreviasSinVuelo } from '@/domain/avisosVuelo'
import { Controller, useForm, useWatch, type Resolver } from 'react-hook-form'
import { calcularCombustible } from '@/domain/combustible'
import {
  NOMBRE_DE_REFERENCIA,
  REFERENCIAS_HORARIAS,
  referenciaSugerida,
} from '@/domain/referenciaHoraria'
import { diferenciaMinutos, formatearDuracion, formatearTiempoEscrito } from '@/domain/tiempos'
import type { Aeropuerto } from '@/features/direccion'
import type { Aeronave } from '@/features/mantenimiento'
import { useSesion } from '@/features/sesion'
import {
  Boton,
  CampoSeleccion,
  CampoTiempo,
  CampoTexto,
  DialogoConfirmacion,
  MensajeError,
  Tarjeta,
} from '@/shared/ui'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { useActualizarVuelo } from '../hooks/useMutacionesVuelo'
import { useRegistrarVuelo } from '../hooks/useRegistrarVuelo'
import { useHorasPrevias } from '../hooks/useVuelos'
import { useRevisarAvisos, type ResultadoAvisos } from '../hooks/useRevisarAvisos'
import {
  MAX_OBSERVACIONES,
  TIPOS_VUELO,
  type AdjuntoDeVuelo,
  type DatosVuelo,
  type TripulanteDelDirectorio,
  type VueloGuardado,
} from '../types'
import { CampoAeropuerto } from './CampoAeropuerto'
import {
  textoDuracion,
  validarVuelo,
  valoresDeVuelo,
  VALORES_VUELO_VACIOS,
  type ErroresVuelo,
  type ValoresVuelo,
} from './esquemaVuelo'
import { SelectorArchivos } from './SelectorArchivos'
import { formatoCombustible, textoLimite, textoNotaCercana } from './formato'
import estilos from './vuelos.module.css'

interface FormularioVueloProps {
  hoy: string
  aeronaves: readonly Aeronave[]
  aeropuertos: readonly Aeropuerto[]
  tripulacion: readonly TripulanteDelDirectorio[]
  /** Si se indica, el formulario edita este vuelo en lugar de registrar uno nuevo (Fase 4.2). */
  vuelo?: VueloGuardado
  /** Documentos que ya tiene el vuelo que se edita. */
  adjuntosActuales?: readonly AdjuntoDeVuelo[]
  /** Se llama al guardar los cambios (por ejemplo, para volver al detalle). */
  alGuardarCambios?: () => void
}

const UNIDADES = [
  { valor: 'lb', etiqueta: 'lb' },
  { valor: 'gal', etiqueta: 'gal' },
]

const SIN_ELEGIR = { valor: '', etiqueta: '(Elige)' }

const OPCIONES_REFERENCIA = REFERENCIAS_HORARIAS.map((r) => ({
  valor: r,
  etiqueta: NOMBRE_DE_REFERENCIA[r],
}))

/** Formulario "Registrar vuelo": todos los campos del prototipo, con avisos antes de guardar. */
export function FormularioVuelo({
  hoy,
  aeronaves,
  aeropuertos,
  tripulacion,
  vuelo,
  adjuntosActuales = [],
  alGuardarCambios,
}: FormularioVueloProps) {
  const editando = vuelo !== undefined
  const { perfil } = useSesion()
  const { avisar } = useAvisos()
  const revisar = useRevisarAvisos()
  const registrar = useRegistrarVuelo()
  const actualizar = useActualizarVuelo()

  // Al editar, lo que el vuelo ya usa sigue disponible aunque hoy esté inactivo.
  const aeronavesActivas = aeronaves.filter((a) => a.activa || a.id === vuelo?.aeronaveId)
  const aeropuertosActivos = aeropuertos.filter(
    (a) => a.activo || a.codigoOaci === vuelo?.origen || a.codigoOaci === vuelo?.destino,
  )
  const activos = tripulacion.filter(
    (t) =>
      t.activo ||
      t.id === vuelo?.pilotoId ||
      t.id === vuelo?.copilotoId ||
      t.nombre === vuelo?.operador,
  )

  // Un piloto solo puede registrar vuelos en los que participa (RLS): su propio tripulante queda fijo.
  const esPiloto = !editando && perfil?.rol === 'piloto'
  const yo = esPiloto ? tripulacion.find((t) => t.id === perfil?.tripulanteId) : undefined
  const pilotoFijo = yo && yo.cargo !== 'copiloto' ? yo : undefined
  const copilotoFijo = yo && yo.cargo === 'copiloto' ? yo : undefined

  const { register, handleSubmit, control, setValue, reset, formState } = useForm<ValoresVuelo>({
    defaultValues: vuelo
      ? valoresDeVuelo(vuelo)
      : {
          ...VALORES_VUELO_VACIOS,
          fecha: hoy,
          pilotoId: pilotoFijo?.id ?? '',
          copilotoId: copilotoFijo?.id ?? '',
        },
    resolver: ((valores) => {
      const r = validarVuelo(valores, {
        aeronaves: aeronavesActivas.map((a) => a.id),
      })
      if (r.ok) return { values: valores, errors: {} }
      const errors: Record<string, { type: string; message: string }> = {}
      for (const [campo, message] of Object.entries(r.errores)) {
        errors[campo] = { type: 'validate', message }
      }
      return { values: {}, errors }
    }) as Resolver<ValoresVuelo>,
  })
  const errores: ErroresVuelo = Object.fromEntries(
    Object.entries(formState.errors).map(([campo, e]) => [campo, e?.message]),
  )

  const v = useWatch({ control }) as ValoresVuelo
  const [archivos, setArchivos] = useState<File[]>([])
  const [rechazados, setRechazados] = useState<string[]>([])
  const [pendiente, setPendiente] = useState<{ datos: DatosVuelo; avisos: ResultadoAvisos } | null>(
    null,
  )
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null)
  const [aQuitar, setAQuitar] = useState<readonly string[]>([])
  // Mientras no se elija a mano, la referencia sigue al origen y al destino (UTC si alguno no es
  // «SK…»). Al editar se respeta la guardada.
  const [referenciaElegida, setReferenciaElegida] = useState(editando)

  const original = vuelo && {
    fecha: vuelo.fecha,
    tiempoTotalMin: vuelo.tiempoTotalMin,
    tripulantes: vuelo.copilotoId ? [vuelo.pilotoId, vuelo.copilotoId] : [vuelo.pilotoId],
  }

  const cambiarAeropuerto = (campo: 'origen' | 'destino', codigo: string) => {
    setValue(campo, codigo, { shouldValidate: formState.isSubmitted })
    if (referenciaElegida) return
    const origen = campo === 'origen' ? codigo : v.origen
    const destino = campo === 'destino' ? codigo : v.destino
    setValue('referenciaHoraria', referenciaSugerida(origen, destino))
  }
  const sufijoHora = v.referenciaHoraria === 'UTC' ? 'UTC' : 'COL'
  const ayudaReferencia =
    referenciaSugerida(v.origen, v.destino) === 'UTC' && v.referenciaHoraria !== 'UTC'
      ? 'El origen o el destino está fuera de Colombia: esos vuelos se reportan normalmente en UTC.'
      : 'Vuelos nacionales en hora local Colombia; internacionales o fuera del país en UTC.'

  const nombreDe = (id: string) => tripulacion.find((t) => t.id === id)?.nombre ?? 'Tripulante'

  // Cálculo en vivo (total, vuelo) y combustible consumido.
  const hora = (texto: string) => formatearTiempoEscrito(texto, 'hora')
  const totalMin = diferenciaMinutos(hora(v.horaEncendido), hora(v.horaApagado))
  const vueloMin = diferenciaMinutos(hora(v.horaDespegue), hora(v.horaAterrizaje))
  const textoTotal = textoDuracion(totalMin ?? undefined)
  const textoVuelo = textoDuracion(vueloMin ?? undefined)
  const vistoTotal = totalMin
  const consumo = (() => {
    const tipo = v.combustibleTipo
    const leer = (t: string) => Number(t.trim().replace(',', '.'))
    if (!tipo || v.total.trim() === '' || v.remanente.trim() === '') return null
    const a = leer(v.total)
    const r = leer(v.remanente)
    if (!Number.isFinite(a) || !Number.isFinite(r) || a < 0 || r < 0) return null
    return calcularCombustible({
      tipo: tipo as 'jet_a1' | 'avgas',
      tanqueado: null,
      total: { valor: a, unidad: v.totalUnidad },
      remanente: { valor: r, unidad: v.remanenteUnidad },
    })
  })()

  // Nota ámbar (50 % a menos de 100 %), sin diálogo: con las horas previas de la base y este vuelo.
  const tripulantesDelForm = [v.pilotoId, v.copilotoId].filter((id) => id)
  const horasPrevias = useHorasPrevias(v.fecha, tripulantesDelForm)
  const notasCercanas =
    horasPrevias.data && totalMin !== null
      ? limitesCercanosConVuelo({
          fecha: v.fecha,
          tiempoTotalMin: totalMin,
          tripulantes: tripulantesDelForm,
          horasPrevias: original
            ? horasPreviasSinVuelo(horasPrevias.data, original)
            : horasPrevias.data,
        })
      : []

  const guardar = async (datos: DatosVuelo) => {
    setErrorGuardar(null)
    try {
      if (vuelo) {
        const r = await actualizar.mutateAsync({
          vueloId: vuelo.id,
          datos,
          archivos,
          quitar: adjuntosActuales.filter((a) => aQuitar.includes(a.id)),
        })
        setPendiente(null)
        avisar('exito', 'Vuelo actualizado correctamente.')
        const problemas = [
          ...r.adjuntos.fallidos.map((f) => `no se adjuntó ${f.nombre} (${f.motivo})`),
          ...r.sinQuitar.map((n) => `no se quitó ${n}`),
        ]
        if (problemas.length > 0) {
          avisar('error', `El vuelo quedó guardado, pero ${problemas.join('; ')}.`)
        }
        alGuardarCambios?.()
        return
      }
      const { adjuntos } = await registrar.mutateAsync({ datos, archivos })
      setPendiente(null)
      avisar('exito', 'Vuelo registrado correctamente.')
      if (adjuntos.fallidos.length > 0) {
        avisar(
          'error',
          `El vuelo quedó guardado, pero no se adjuntaron: ${adjuntos.fallidos
            .map((f) => `${f.nombre} (${f.motivo})`)
            .join('; ')}`,
        )
      }
      reset({
        ...VALORES_VUELO_VACIOS,
        fecha: hoy,
        pilotoId: pilotoFijo?.id ?? '',
        copilotoId: copilotoFijo?.id ?? '',
      })
      setArchivos([])
      setRechazados([])
      setReferenciaElegida(false)
    } catch (e) {
      setPendiente(null)
      setErrorGuardar(mensajeDeError(e))
    }
  }

  const alEnviar = handleSubmit(async () => {
    const r = validarVuelo(v, {
      aeronaves: aeronavesActivas.map((a) => a.id),
    })
    if (!r.ok) return
    setErrorGuardar(null)
    const datos = r.datos
    const tripulantes = datos.copilotoId ? [datos.pilotoId, datos.copilotoId] : [datos.pilotoId]
    const avisos = await revisar.mutateAsync({
      fecha: datos.fecha,
      tiempoTotalMin: datos.tiempoTotalMin,
      tripulantes,
      original,
    })
    if (avisos.programacion.length + avisos.limites.length + avisos.noRevisado.length === 0) {
      await guardar(datos)
    } else {
      setPendiente({ datos, avisos })
    }
  })

  if (esPiloto && !yo) {
    return (
      <MensajeError
        titulo="No puedes registrar vuelos todavía"
        mensaje="Tu usuario no está vinculado a un tripulante activo de la lista. Pide al director que lo vincule."
      />
    )
  }

  const opcionesPiloto = [
    SIN_ELEGIR,
    ...activos
      .filter((t) => t.cargo === 'piloto')
      .map((t) => ({ valor: t.id, etiqueta: t.nombre })),
  ]
  const opcionesCopiloto = [
    { valor: '', etiqueta: '(Ninguno)' },
    ...activos
      .filter((t) => (t.cargo === 'copiloto' || t.cargo === 'piloto') && t.id !== v.pilotoId)
      .map((t) => ({ valor: t.id, etiqueta: t.nombre })),
  ]
  const opcionesOperador = [
    { valor: '', etiqueta: '(Ninguno)' },
    ...activos
      .filter((t) => t.cargo === 'operador')
      .map((t) => ({ valor: t.nombre, etiqueta: t.nombre })),
  ]

  return (
    <form onSubmit={alEnviar} noValidate className={estilos.formulario}>
      <Tarjeta titulo="Datos del vuelo">
        <div className={estilos.rejilla}>
          <CampoTexto etiqueta="Fecha" type="date" error={errores.fecha} {...register('fecha')} />
          <CampoSeleccion
            etiqueta="Aeronave"
            error={errores.aeronaveId}
            opciones={[
              SIN_ELEGIR,
              ...aeronavesActivas.map((a) => ({ valor: a.id, etiqueta: a.matricula })),
            ]}
            {...register('aeronaveId')}
          />
          <CampoSeleccion
            etiqueta="Tipo de vuelo"
            error={errores.tipoVuelo}
            opciones={[
              SIN_ELEGIR,
              ...TIPOS_VUELO.map((t) => ({ valor: t.valor, etiqueta: t.etiqueta })),
            ]}
            {...register('tipoVuelo')}
          />
          {v.tipoVuelo === 'otro' && (
            <CampoTexto
              etiqueta="Especifique el tipo"
              maxLength={80}
              error={errores.tipoVueloOtro}
              {...register('tipoVueloOtro')}
            />
          )}
          <CampoTexto
            etiqueta="Hoja N°"
            inputMode="numeric"
            maxLength={20}
            error={errores.numeroHoja}
            {...register('numeroHoja')}
          />
        </div>
        <div className={estilos.rejilla}>
          <CampoAeropuerto
            etiqueta="Origen"
            valor={v.origen}
            alCambiar={(c) => cambiarAeropuerto('origen', c)}
            aeropuertos={aeropuertosActivos}
            error={errores.origen}
          />
          <CampoAeropuerto
            etiqueta="Destino"
            valor={v.destino}
            alCambiar={(c) => cambiarAeropuerto('destino', c)}
            aeropuertos={aeropuertosActivos}
            error={errores.destino}
          />
        </div>
      </Tarjeta>

      <Tarjeta titulo="Tripulación">
        <div className={estilos.rejilla}>
          {pilotoFijo ? (
            <CampoSeleccion
              etiqueta="Piloto"
              value={pilotoFijo.id}
              onChange={() => undefined}
              disabled
              opciones={[{ valor: pilotoFijo.id, etiqueta: pilotoFijo.nombre }]}
              ayuda="Eres tú: un piloto solo registra sus propios vuelos."
            />
          ) : (
            <CampoSeleccion
              etiqueta="Piloto"
              error={errores.pilotoId}
              opciones={opcionesPiloto}
              {...register('pilotoId')}
            />
          )}
          {copilotoFijo ? (
            <CampoSeleccion
              etiqueta="Copiloto"
              value={copilotoFijo.id}
              onChange={() => undefined}
              disabled
              opciones={[{ valor: copilotoFijo.id, etiqueta: copilotoFijo.nombre }]}
              ayuda="Eres tú: un copiloto registra solo vuelos en los que participa."
            />
          ) : (
            <CampoSeleccion
              etiqueta="Copiloto"
              error={errores.copilotoId}
              opciones={opcionesCopiloto}
              {...register('copilotoId')}
            />
          )}
          <CampoSeleccion
            etiqueta="Operador"
            opciones={opcionesOperador}
            {...register('operador')}
          />
        </div>
      </Tarjeta>

      <Tarjeta titulo="Horas del vuelo (24 h)">
        <div className={estilos.rejilla}>
          <CampoSeleccion
            etiqueta="Horas reportadas en"
            opciones={OPCIONES_REFERENCIA}
            ayuda={ayudaReferencia}
            {...register('referenciaHoraria', { onChange: () => setReferenciaElegida(true) })}
          />
        </div>
        <div className={estilos.rejilla}>
          <Controller
            control={control}
            name="horaEncendido"
            render={({ field }) => (
              <CampoTiempo
                {...field}
                tipo="hora"
                etiqueta="Hora encendido"
                sufijo={sufijoHora}
                error={errores.horaEncendido}
              />
            )}
          />
          <Controller
            control={control}
            name="horaApagado"
            render={({ field }) => (
              <CampoTiempo
                {...field}
                tipo="hora"
                etiqueta="Hora apagado"
                sufijo={sufijoHora}
                error={errores.horaApagado}
              />
            )}
          />
          <Controller
            control={control}
            name="horaDespegue"
            render={({ field }) => (
              <CampoTiempo
                {...field}
                tipo="hora"
                etiqueta="Hora despegue"
                sufijo={sufijoHora}
                error={errores.horaDespegue}
              />
            )}
          />
          <Controller
            control={control}
            name="horaAterrizaje"
            render={({ field }) => (
              <CampoTiempo
                {...field}
                tipo="hora"
                etiqueta="Hora aterrizaje"
                sufijo={sufijoHora}
                error={errores.horaAterrizaje}
              />
            )}
          />
        </div>
        <p className={estilos.resultado} aria-live="polite" data-testid="calculo-tiempos">
          Tiempo total: <strong>{textoTotal ?? '—'}</strong> · Tiempo de vuelo:{' '}
          <strong>{textoVuelo ?? '—'}</strong>
        </p>
        <div className={estilos.rejillaPareja}>
          <Controller
            control={control}
            name="tiempoVisual"
            render={({ field }) => (
              <CampoTiempo
                {...field}
                tipo="duracion"
                etiqueta="Tiempo visual (HH:MM)"
                error={errores.tiempoVisual}
              />
            )}
          />
          <Controller
            control={control}
            name="tiempoInstrumentos"
            render={({ field }) => (
              <CampoTiempo
                {...field}
                tipo="duracion"
                etiqueta="Tiempo instrumentos (HH:MM)"
                error={errores.tiempoInstrumentos}
                ayuda={
                  vistoTotal !== null
                    ? `Visual + instrumentos no pueden superar ${formatearDuracion(vistoTotal)}.`
                    : undefined
                }
              />
            )}
          />
        </div>
      </Tarjeta>

      <Tarjeta titulo="Combustible (opcional)">
        <div className={estilos.rejilla}>
          <CampoSeleccion
            etiqueta="Tipo de combustible"
            error={errores.combustibleTipo}
            opciones={[
              { valor: '', etiqueta: '(Sin combustible)' },
              { valor: 'jet_a1', etiqueta: 'Jet A1' },
              { valor: 'avgas', etiqueta: 'AVGAS' },
            ]}
            {...register('combustibleTipo')}
          />
        </div>
        <div className={estilos.rejillaCombustible}>
          <CampoTexto
            etiqueta="Tanqueado"
            inputMode="decimal"
            autoComplete="off"
            error={errores.tanqueado}
            {...register('tanqueado')}
          />
          <CampoSeleccion
            etiqueta="Unidad tanqueado"
            opciones={UNIDADES}
            {...register('tanqueadoUnidad')}
          />
          <CampoTexto
            etiqueta="Total en aeronave"
            inputMode="decimal"
            autoComplete="off"
            error={errores.total}
            {...register('total')}
          />
          <CampoSeleccion
            etiqueta="Unidad total"
            opciones={UNIDADES}
            {...register('totalUnidad')}
          />
          <CampoTexto
            etiqueta="Remanente"
            inputMode="decimal"
            autoComplete="off"
            error={errores.remanente}
            {...register('remanente')}
          />
          <CampoSeleccion
            etiqueta="Unidad remanente"
            opciones={UNIDADES}
            {...register('remanenteUnidad')}
          />
        </div>
        <p className={estilos.resultado} aria-live="polite" data-testid="calculo-combustible">
          Consumido:{' '}
          <strong>
            {consumo ? formatoCombustible(consumo.consumidoLb, consumo.consumidoGal) : '—'}
          </strong>
        </p>
      </Tarjeta>

      <Tarjeta titulo="Documentos">
        {editando && adjuntosActuales.length > 0 && (
          <ul className={estilos.listaArchivos} aria-label="Documentos actuales del vuelo">
            {adjuntosActuales.map((a) => {
              const quitado = aQuitar.includes(a.id)
              return (
                <li key={a.id}>
                  <span className={quitado ? estilos.tachado : undefined}>{a.nombreArchivo}</span>
                  <Boton
                    variante="texto"
                    tamano="pequeno"
                    aria-label={`${quitado ? 'Conservar' : 'Quitar'} ${a.nombreArchivo}`}
                    onClick={() =>
                      setAQuitar((previo) =>
                        quitado ? previo.filter((id) => id !== a.id) : [...previo, a.id],
                      )
                    }
                  >
                    {quitado ? 'Conservar' : 'Quitar'}
                  </Boton>
                </li>
              )
            })}
          </ul>
        )}
        {aQuitar.length > 0 && (
          <p className={estilos.ayuda}>
            Los documentos marcados se quitarán al guardar los cambios.
          </p>
        )}
        <SelectorArchivos
          archivos={archivos}
          alCambiar={setArchivos}
          rechazados={rechazados}
          alRechazar={setRechazados}
        />
      </Tarjeta>

      <Tarjeta titulo="Observaciones">
        <label htmlFor="observaciones" className={estilos.etiquetaSuelta}>
          Observaciones
        </label>
        <textarea
          id="observaciones"
          className={estilos.observaciones}
          rows={6}
          maxLength={MAX_OBSERVACIONES}
          placeholder="Escriba aquí cualquier información relevante al vuelo"
          aria-invalid={errores.observaciones ? true : undefined}
          {...register('observaciones')}
        />
        {errores.observaciones && (
          <p className={estilos.errorTexto} role="alert">
            {errores.observaciones}
          </p>
        )}
      </Tarjeta>

      {notasCercanas.length > 0 && (
        <div className={estilos.notaAmbar} role="status" aria-label="Nota sobre límites de horas">
          <strong>Ten en cuenta:</strong>
          <ul>
            {notasCercanas.map((n) => (
              <li key={`${n.tripulanteId}-${n.evaluacion.periodo}`}>
                {textoNotaCercana(nombreDe(n.tripulanteId), n.evaluacion)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {revisar.isError && (
        <MensajeError
          titulo="No se pudo revisar el vuelo"
          mensaje={mensajeDeError(revisar.error)}
        />
      )}
      {errorGuardar && <MensajeError titulo="No se pudo guardar el vuelo" mensaje={errorGuardar} />}

      <div className={estilos.acciones}>
        <Boton
          type="submit"
          cargando={revisar.isPending || registrar.isPending || actualizar.isPending}
          textoCargando="Guardando…"
        >
          {editando ? 'Guardar cambios' : 'Guardar reporte'}
        </Boton>
      </div>

      <DialogoConfirmacion
        abierto={pendiente !== null}
        titulo="Revisa antes de guardar"
        textoConfirmar="Guardar de todos modos"
        alConfirmar={() => pendiente && void guardar(pendiente.datos)}
        alCancelar={() => setPendiente(null)}
        procesando={registrar.isPending || actualizar.isPending}
      >
        {pendiente && (
          <ul className={estilos.listaAvisos}>
            {pendiente.avisos.programacion.map((a) => (
              <li key={`p-${a.tripulanteId}`}>
                {nombreDe(a.tripulanteId)} estaba programado en {a.estado.toUpperCase()} ese día.
              </li>
            ))}
            {pendiente.avisos.limites.map((l) => (
              <li key={`l-${l.tripulanteId}-${l.evaluacion.periodo}`}>
                {nombreDe(l.tripulanteId)} {textoLimite(l.evaluacion)}
              </li>
            ))}
            {pendiente.avisos.noRevisado.map((n) => (
              <li key={`n-${n.que}`}>
                No se pudo revisar{' '}
                {n.que === 'programacion' ? 'la programación' : 'los límites de horas'}: {n.motivo}
              </li>
            ))}
          </ul>
        )}
        <p>Los avisos no impiden guardar. ¿Quieres guardar el vuelo de todos modos?</p>
      </DialogoConfirmacion>
    </form>
  )
}
