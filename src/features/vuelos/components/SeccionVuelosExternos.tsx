import { useState, type FormEvent } from 'react'
import { CLASES_DE_AERONAVE } from '@/domain/bitacora'
import { NOMBRE_DE_REFERENCIA, REFERENCIAS_HORARIAS } from '@/domain/referenciaHoraria'
import { diferenciaMinutos, formatearDuracion, formatearTiempoEscrito } from '@/domain/tiempos'
import { CARGOS_EXTERNOS, ETIQUETA_DE_CARGO_EXTERNO } from '@/domain/vuelosExternos'
import { useSesion } from '@/features/sesion'
import { useAvisos } from '@/shared/hooks/useAvisos'
import {
  Boton,
  CampoSeleccion,
  CampoTexto,
  CampoTiempo,
  Cargando,
  DialogoConfirmacion,
  MensajeError,
  SelectorArchivos,
  Tabla,
  Tarjeta,
} from '@/shared/ui'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import {
  useActualizarVueloExterno,
  useEliminarVueloExterno,
  useRegistrarVueloExterno,
  useUrlDeSoporteDeVueloExterno,
  useVuelosExternos,
} from '../hooks/useVuelosExternos'
import type { SoporteDeVueloExterno, TripulanteDelDirectorio, VueloExterno } from '../types'
import {
  validarVueloExterno,
  type ErroresVueloExterno,
  type ValoresVueloExterno,
} from './esquemaVueloExterno'
import estilos from './vuelos.module.css'

const NOTA =
  'Vuelos hechos por fuera de la compañía, en una aeronave que no es de la flota. Van en la ' +
  'bitácora del piloto (renglón propio) y cuentan en sus horas, alertas y límites de fatiga. No ' +
  'entran en los reportes de la Aerocivil, el Historial, las horas de la flota, los indicadores, ' +
  'las estadísticas ni las cartas y certificados de horas de la compañía.'

const SIN_ELEGIR = { valor: '', etiqueta: '(Elige)' }
const OPCIONES_CLASE = [SIN_ELEGIR, ...CLASES_DE_AERONAVE.map((c) => ({ valor: c, etiqueta: c }))]
const OPCIONES_CARGO = [
  SIN_ELEGIR,
  ...CARGOS_EXTERNOS.map((c) => ({ valor: c, etiqueta: ETIQUETA_DE_CARGO_EXTERNO[c] })),
]
const OPCIONES_REFERENCIA = [
  SIN_ELEGIR,
  ...REFERENCIAS_HORARIAS.map((r) => ({ valor: r, etiqueta: NOMBRE_DE_REFERENCIA[r] })),
]

function valoresIniciales(
  hoy: string,
  fijo: TripulanteDelDirectorio | undefined,
  vuelo: VueloExterno | undefined,
): ValoresVueloExterno {
  if (!vuelo) {
    return {
      tripulanteId: fijo?.id ?? '',
      fecha: hoy,
      marca: '',
      clase: '',
      tipo: '',
      matricula: '',
      motor: '',
      hp: '',
      origen: '',
      destino: '',
      compania: '',
      cargo: '',
      // Sin opción preseleccionada, como en «Registrar vuelo» (ADR-0020).
      referenciaHoraria: '',
      horaEncendido: '',
      horaApagado: '',
      tiempoInstrumentos: '',
    }
  }
  return {
    tripulanteId: vuelo.tripulanteId,
    fecha: vuelo.fecha,
    marca: vuelo.marca,
    clase: vuelo.clase,
    tipo: vuelo.tipo,
    matricula: vuelo.matricula,
    motor: vuelo.motor ?? '',
    hp: vuelo.hp === null ? '' : String(vuelo.hp),
    origen: vuelo.origen,
    destino: vuelo.destino,
    compania: vuelo.compania,
    cargo: vuelo.cargo,
    referenciaHoraria: vuelo.referenciaHoraria,
    horaEncendido: vuelo.horaEncendido,
    horaApagado: vuelo.horaApagado,
    tiempoInstrumentos:
      vuelo.tiempoInstrumentosMin === null ? '' : formatearDuracion(vuelo.tiempoInstrumentosMin),
  }
}

interface FormularioProps {
  hoy: string
  /** Tripulantes que se pueden elegir (director y admin) o solo el propio (piloto). */
  opciones: readonly TripulanteDelDirectorio[]
  /** Piloto: su tripulante queda fijo. */
  fijo: TripulanteDelDirectorio | undefined
  /** Al corregir, el vuelo que se cambia. */
  vuelo?: VueloExterno
  alTerminar: () => void
}

function FormularioVueloExterno({ hoy, opciones, fijo, vuelo, alTerminar }: FormularioProps) {
  const { avisar } = useAvisos()
  const registrar = useRegistrarVueloExterno()
  const actualizar = useActualizarVueloExterno()
  const editando = vuelo !== undefined
  const [valores, setValores] = useState<ValoresVueloExterno>(() =>
    valoresIniciales(hoy, fijo, vuelo),
  )
  const [archivos, setArchivos] = useState<File[]>([])
  const [rechazados, setRechazados] = useState<string[]>([])
  const [errores, setErrores] = useState<ErroresVueloExterno>({})
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null)

  const cambiar = (campo: keyof ValoresVueloExterno, valor: string) =>
    setValores((v) => ({ ...v, [campo]: valor }))

  // Junto a cada hora, la referencia escogida (nada mientras no se escoja).
  const sufijoHora =
    valores.referenciaHoraria === 'COL' || valores.referenciaHoraria === 'UTC'
      ? valores.referenciaHoraria
      : undefined
  const totalMin = diferenciaMinutos(
    formatearTiempoEscrito(valores.horaEncendido, 'hora'),
    formatearTiempoEscrito(valores.horaApagado, 'hora'),
  )

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setErrorGuardar(null)
    const r = validarVueloExterno(valores)
    if (!r.ok) {
      setErrores(r.errores)
      return
    }
    setErrores({})
    try {
      if (vuelo) {
        const { archivosSinBorrar } = await actualizar.mutateAsync({
          vuelo,
          datos: r.datos,
          soporte: archivos[0] ?? null,
        })
        avisar(
          'exito',
          archivosSinBorrar > 0
            ? 'Vuelo externo corregido. El soporte anterior no se pudo borrar del almacenamiento.'
            : 'Vuelo externo corregido.',
        )
      } else {
        await registrar.mutateAsync({ datos: r.datos, soporte: archivos[0] ?? null })
        avisar('exito', 'Vuelo externo registrado.')
      }
      alTerminar()
    } catch (e) {
      setErrorGuardar(mensajeDeError(e))
    }
  }

  return (
    <form
      onSubmit={(e) => void enviar(e)}
      noValidate
      aria-label={editando ? 'Corregir vuelo externo' : 'Registrar vuelo externo'}
    >
      <div className={estilos.rejilla}>
        <CampoSeleccion
          etiqueta="Tripulante"
          opciones={[
            ...(fijo ? [] : [SIN_ELEGIR]),
            ...opciones.map((t) => ({ valor: t.id, etiqueta: t.nombre })),
          ]}
          value={valores.tripulanteId}
          onChange={(e) => cambiar('tripulanteId', e.target.value)}
          disabled={fijo !== undefined}
          ayuda={fijo ? 'Eres tú: un piloto solo registra sus propios vuelos externos.' : undefined}
          error={errores.tripulanteId}
        />
        <CampoTexto
          etiqueta="Fecha del vuelo"
          type="date"
          value={valores.fecha}
          onChange={(e) => cambiar('fecha', e.target.value)}
          error={errores.fecha}
        />
        <CampoTexto
          etiqueta="Compañía u operador"
          autoComplete="off"
          ayuda="Va en Observaciones de la bitácora: «Vuelo externo – <compañía>»."
          value={valores.compania}
          onChange={(e) => cambiar('compania', e.target.value)}
          error={errores.compania}
        />
        <CampoSeleccion
          etiqueta="Cargo en ese vuelo"
          opciones={OPCIONES_CARGO}
          value={valores.cargo}
          onChange={(e) => cambiar('cargo', e.target.value)}
          error={errores.cargo}
        />
      </div>

      <h3 className={estilos.subtitulo}>Aeronave (no es de la flota)</h3>
      <div className={estilos.rejilla}>
        <CampoTexto
          etiqueta="Marca"
          autoComplete="off"
          ayuda="Ej.: Cessna"
          value={valores.marca}
          onChange={(e) => cambiar('marca', e.target.value)}
          error={errores.marca}
        />
        <CampoSeleccion
          etiqueta="Clase"
          opciones={OPCIONES_CLASE}
          value={valores.clase}
          onChange={(e) => cambiar('clase', e.target.value)}
          error={errores.clase}
        />
        <CampoTexto
          etiqueta="Tipo"
          autoComplete="off"
          ayuda="Ej.: C208"
          value={valores.tipo}
          onChange={(e) => cambiar('tipo', e.target.value)}
          error={errores.tipo}
        />
        <CampoTexto
          etiqueta="Matrícula"
          autoComplete="off"
          autoCapitalize="characters"
          value={valores.matricula}
          onChange={(e) => cambiar('matricula', e.target.value.toUpperCase())}
          error={errores.matricula}
        />
        <CampoTexto
          etiqueta="Motor (opcional)"
          autoComplete="off"
          ayuda="Ej.: PT6A"
          value={valores.motor}
          onChange={(e) => cambiar('motor', e.target.value)}
          error={errores.motor}
        />
        <CampoTexto
          etiqueta="H.P. (opcional)"
          inputMode="numeric"
          value={valores.hp}
          onChange={(e) => cambiar('hp', e.target.value)}
          error={errores.hp}
        />
      </div>

      <h3 className={estilos.subtitulo}>Ruta y horas (24 h)</h3>
      <div className={estilos.rejilla}>
        <CampoTexto
          etiqueta="Origen (OACI)"
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={4}
          value={valores.origen}
          onChange={(e) => cambiar('origen', e.target.value.toUpperCase())}
          error={errores.origen}
        />
        <CampoTexto
          etiqueta="Destino (OACI)"
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={4}
          value={valores.destino}
          onChange={(e) => cambiar('destino', e.target.value.toUpperCase())}
          error={errores.destino}
        />
        <CampoSeleccion
          etiqueta="Horas reportadas en"
          opciones={OPCIONES_REFERENCIA}
          value={valores.referenciaHoraria}
          onChange={(e) => cambiar('referenciaHoraria', e.target.value)}
          error={errores.referenciaHoraria}
        />
      </div>
      <div className={estilos.rejilla}>
        <CampoTiempo
          tipo="hora"
          etiqueta="Hora encendido"
          sufijo={sufijoHora}
          value={valores.horaEncendido}
          onChange={(texto) => cambiar('horaEncendido', texto)}
          error={errores.horaEncendido}
        />
        <CampoTiempo
          tipo="hora"
          etiqueta="Hora apagado"
          sufijo={sufijoHora}
          value={valores.horaApagado}
          onChange={(texto) => cambiar('horaApagado', texto)}
          error={errores.horaApagado}
        />
        <CampoTiempo
          tipo="duracion"
          etiqueta="Tiempo instrumentos (HH:MM)"
          value={valores.tiempoInstrumentos}
          onChange={(texto) => cambiar('tiempoInstrumentos', texto)}
          error={errores.tiempoInstrumentos}
        />
      </div>
      <p className={estilos.resultado} aria-live="polite" data-testid="calculo-tiempo-externo">
        Tiempo total: <strong>{totalMin === null ? '—' : formatearDuracion(totalMin)}</strong>
      </p>

      <SelectorArchivos
        etiqueta={editando ? 'Cambiar soporte (opcional)' : 'Soporte del vuelo (opcional)'}
        unSolo
        archivos={archivos}
        alCambiar={setArchivos}
        rechazados={rechazados}
        alRechazar={setRechazados}
      />
      {errorGuardar && (
        <MensajeError titulo="No se pudo guardar el vuelo externo" mensaje={errorGuardar} />
      )}
      <div className={estilos.accionesSimulador}>
        <Boton variante="secundario" onClick={alTerminar}>
          Cancelar
        </Boton>
        <Boton
          type="submit"
          cargando={registrar.isPending || actualizar.isPending}
          textoCargando="Guardando…"
        >
          {editando ? 'Guardar corrección' : 'Guardar vuelo externo'}
        </Boton>
      </div>
    </form>
  )
}

interface SeccionVuelosExternosProps {
  hoy: string
  tripulacion: readonly TripulanteDelDirectorio[]
}

/**
 * Vuelos externos (Fase 9.3b, ADR-0021) en la página Vuelo: «Registrar vuelo externo» y la lista
 * con su soporte. El piloto registra y ve los suyos; director y admin eligen el tripulante,
 * corrigen y eliminan.
 */
export function SeccionVuelosExternos({ hoy, tripulacion }: SeccionVuelosExternosProps) {
  const { perfil } = useSesion()
  const { avisar } = useAvisos()
  const consulta = useVuelosExternos()
  const url = useUrlDeSoporteDeVueloExterno()
  const eliminar = useEliminarVueloExterno()
  const [formulario, setFormulario] = useState<'nuevo' | VueloExterno | null>(null)
  const [aEliminar, setAEliminar] = useState<VueloExterno | null>(null)

  const esPiloto = perfil?.rol === 'piloto'
  const puedeEditar = perfil?.rol === 'director' || perfil?.rol === 'admin'
  const yo = esPiloto ? tripulacion.find((t) => t.id === perfil?.tripulanteId) : undefined
  const volantes = tripulacion.filter((t) => t.cargo === 'piloto' || t.cargo === 'copiloto')
  const nombreDe = (id: string) => tripulacion.find((t) => t.id === id)?.nombre ?? '—'

  async function ver(s: SoporteDeVueloExterno) {
    // La ventana se abre antes de pedir la URL para que el navegador no la bloquee.
    const ventana = window.open('', '_blank')
    if (ventana) ventana.opener = null
    try {
      const enlace = await url.mutateAsync({ ruta: s.ruta })
      if (ventana) ventana.location.href = enlace
      else window.location.assign(enlace)
    } catch (error) {
      ventana?.close()
      avisar('error', mensajeDeError(error))
    }
  }

  async function confirmarEliminar() {
    if (!aEliminar) return
    try {
      const { archivosSinBorrar } = await eliminar.mutateAsync(aEliminar)
      avisar(
        'exito',
        archivosSinBorrar > 0
          ? 'Vuelo externo eliminado. El soporte no se pudo borrar del almacenamiento.'
          : 'Vuelo externo eliminado.',
      )
    } catch (error) {
      avisar('error', mensajeDeError(error))
    } finally {
      setAEliminar(null)
    }
  }

  let lista
  if (consulta.isPending) lista = <Cargando texto="Cargando vuelos externos…" />
  else if (consulta.isError) {
    lista = (
      <MensajeError
        mensaje={mensajeDeError(consulta.error)}
        alReintentar={() => void consulta.refetch()}
      />
    )
  } else if (consulta.data.length === 0) {
    lista = <p className={estilos.nota}>No hay vuelos externos registrados.</p>
  } else {
    lista = (
      <Tabla etiqueta="Vuelos externos registrados">
        <thead>
          <tr>
            <th scope="col">Fecha</th>
            <th scope="col">Tripulante</th>
            <th scope="col">Aeronave</th>
            <th scope="col">Ruta</th>
            <th scope="col">Compañía</th>
            <th scope="col">Cargo</th>
            <th scope="col">Tiempo total</th>
            <th scope="col">Soporte</th>
            {puedeEditar && <th scope="col">Acciones</th>}
          </tr>
        </thead>
        <tbody>
          {consulta.data.map((v) => (
            <tr key={v.id}>
              <td>{fechaParaMostrar(v.fecha)}</td>
              <td>{nombreDe(v.tripulanteId)}</td>
              <td>
                {v.matricula} · {v.tipo}
              </td>
              <td>
                {v.origen} → {v.destino}
              </td>
              <td>{v.compania}</td>
              <td>{ETIQUETA_DE_CARGO_EXTERNO[v.cargo]}</td>
              <td>{formatearDuracion(v.tiempoTotalMin)}</td>
              <td>
                {v.soportes.length === 0
                  ? 'Sin soporte'
                  : v.soportes.map((s) => (
                      <Boton
                        key={s.id}
                        variante="texto"
                        tamano="pequeno"
                        aria-label={`Ver ${s.nombreArchivo}`}
                        onClick={() => void ver(s)}
                      >
                        Ver
                      </Boton>
                    ))}
              </td>
              {puedeEditar && (
                <td>
                  <Boton
                    variante="texto"
                    tamano="pequeno"
                    aria-label={`Corregir vuelo externo del ${fechaParaMostrar(v.fecha)} (${v.matricula})`}
                    onClick={() => setFormulario(v)}
                  >
                    Corregir
                  </Boton>
                  <Boton
                    variante="texto"
                    tamano="pequeno"
                    aria-label={`Eliminar vuelo externo del ${fechaParaMostrar(v.fecha)} (${v.matricula})`}
                    onClick={() => setAEliminar(v)}
                  >
                    Eliminar
                  </Boton>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </Tabla>
    )
  }

  const sinTripulante = esPiloto && !yo

  return (
    <Tarjeta
      titulo="Vuelos externos"
      acciones={
        formulario === null && !sinTripulante ? (
          <Boton variante="secundario" onClick={() => setFormulario('nuevo')}>
            Registrar vuelo externo
          </Boton>
        ) : undefined
      }
    >
      <p className={estilos.nota}>{NOTA}</p>
      {formulario !== null && (
        <FormularioVueloExterno
          // Un formulario nuevo por cada vuelo que se corrige.
          key={formulario === 'nuevo' ? 'nuevo' : formulario.id}
          hoy={hoy}
          opciones={
            yo
              ? [yo]
              : volantes.filter(
                  (t) => t.activo || (formulario !== 'nuevo' && t.id === formulario.tripulanteId),
                )
          }
          fijo={yo}
          vuelo={formulario === 'nuevo' ? undefined : formulario}
          alTerminar={() => setFormulario(null)}
        />
      )}
      {lista}
      <DialogoConfirmacion
        abierto={aEliminar !== null}
        titulo="Eliminar vuelo externo"
        textoConfirmar="Eliminar vuelo externo"
        peligroso
        procesando={eliminar.isPending}
        alConfirmar={() => void confirmarEliminar()}
        alCancelar={() => setAEliminar(null)}
      >
        {aEliminar && (
          <p>
            ¿Eliminar el vuelo externo del {fechaParaMostrar(aEliminar.fecha)} de{' '}
            {nombreDe(aEliminar.tripulanteId)} ({aEliminar.matricula}, {aEliminar.compania}) y su
            soporte? Sale de su bitácora y de sus horas. No se puede deshacer.
          </p>
        )}
      </DialogoConfirmacion>
    </Tarjeta>
  )
}
