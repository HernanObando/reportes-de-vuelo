import { useState, type FormEvent } from 'react'
import { formatearDuracion } from '@/domain/tiempos'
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
  useActualizarSesionSimulador,
  useEliminarSesionSimulador,
  useRegistrarSesionSimulador,
  useSesionesSimulador,
  useUrlDeCertificadoDeSimulador,
} from '../hooks/useSimulador'
import type { CertificadoDeSesion, SesionSimulador, TripulanteDelDirectorio } from '../types'
import {
  validarSesionSimulador,
  type ErroresSimulador,
  type ValoresSimulador,
} from './esquemaSimulador'
import estilos from './vuelos.module.css'

const NOTA =
  'Las sesiones de simulador solo van en la bitácora de horas (columna Simulador). No cuentan ' +
  'en horas de vuelo, control de horas, alertas, fatiga, indicadores ni certificados de horas.'

interface FormularioProps {
  hoy: string
  /** Tripulantes que se pueden elegir (director y admin) o solo el propio (piloto). */
  opciones: readonly TripulanteDelDirectorio[]
  /** Piloto: su tripulante queda fijo. */
  fijo: TripulanteDelDirectorio | undefined
  /** Al editar, la sesión que se cambia. */
  sesion?: SesionSimulador
  alTerminar: () => void
}

function FormularioSimulador({ hoy, opciones, fijo, sesion, alTerminar }: FormularioProps) {
  const { avisar } = useAvisos()
  const registrar = useRegistrarSesionSimulador()
  const actualizar = useActualizarSesionSimulador()
  const editando = sesion !== undefined
  const [valores, setValores] = useState<ValoresSimulador>(() =>
    sesion
      ? {
          tripulanteId: sesion.tripulanteId,
          fecha: sesion.fecha,
          tiempo: formatearDuracion(sesion.tiempoMin),
          equipo: sesion.equipo ?? '',
        }
      : { tripulanteId: fijo?.id ?? '', fecha: hoy, tiempo: '', equipo: '' },
  )
  const [archivos, setArchivos] = useState<File[]>([])
  const [rechazados, setRechazados] = useState<string[]>([])
  const [errores, setErrores] = useState<ErroresSimulador>({})
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null)

  const cambiar = (campo: keyof ValoresSimulador, valor: string) =>
    setValores((v) => ({ ...v, [campo]: valor }))

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setErrorGuardar(null)
    const r = validarSesionSimulador(valores, {
      elegido: archivos.length > 0,
      exigirCertificado: !editando,
    })
    if (!r.ok) {
      setErrores(r.errores)
      return
    }
    setErrores({})
    try {
      if (sesion) {
        const { archivosSinBorrar } = await actualizar.mutateAsync({
          sesion,
          datos: r.datos,
          certificado: archivos[0] ?? null,
        })
        avisar(
          'exito',
          archivosSinBorrar > 0
            ? 'Sesión actualizada. El certificado anterior no se pudo borrar del almacenamiento.'
            : 'Sesión de simulador actualizada.',
        )
      } else {
        await registrar.mutateAsync({ datos: r.datos, certificado: archivos[0] })
        avisar('exito', 'Sesión de simulador registrada.')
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
      aria-label={editando ? 'Editar sesión de simulador' : 'Reportar simulador'}
    >
      <div className={estilos.rejilla}>
        <CampoSeleccion
          etiqueta="Tripulante"
          opciones={[
            ...(fijo ? [] : [{ valor: '', etiqueta: '(Elige)' }]),
            ...opciones.map((t) => ({ valor: t.id, etiqueta: t.nombre })),
          ]}
          value={valores.tripulanteId}
          onChange={(e) => cambiar('tripulanteId', e.target.value)}
          disabled={fijo !== undefined}
          ayuda={fijo ? 'Eres tú: un piloto solo reporta sus propias sesiones.' : undefined}
          error={errores.tripulanteId}
        />
        <CampoTexto
          etiqueta="Fecha de la sesión"
          type="date"
          value={valores.fecha}
          onChange={(e) => cambiar('fecha', e.target.value)}
          error={errores.fecha}
        />
        <CampoTiempo
          tipo="duracion"
          etiqueta="Tiempo de simulador"
          value={valores.tiempo}
          onChange={(texto) => cambiar('tiempo', texto)}
          error={errores.tiempo}
        />
        <CampoTexto
          etiqueta="Descripción (va en Etapas, opcional)"
          autoComplete="off"
          autoCapitalize="sentences"
          ayuda="Ej.: Simulador IFR estático"
          value={valores.equipo}
          onChange={(e) => cambiar('equipo', e.target.value)}
          error={errores.equipo}
        />
      </div>
      <SelectorArchivos
        etiqueta={editando ? 'Cambiar certificado' : 'Certificado del simulador'}
        unSolo
        obligatorio={!editando}
        archivos={archivos}
        alCambiar={setArchivos}
        rechazados={rechazados}
        alRechazar={setRechazados}
        error={errores.certificado}
      />
      {errorGuardar && (
        <MensajeError titulo="No se pudo guardar la sesión" mensaje={errorGuardar} />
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
          {editando ? 'Guardar cambios de la sesión' : 'Guardar sesión'}
        </Boton>
      </div>
    </form>
  )
}

interface SeccionSimuladorProps {
  hoy: string
  tripulacion: readonly TripulanteDelDirectorio[]
}

/**
 * Simulador (Fase 9.3a, ADR-0019) en la página Vuelo: «Reportar simulador» y la lista de
 * sesiones con su certificado. Mismos permisos que los vuelos: el piloto reporta y ve las suyas;
 * director y admin eligen el tripulante, editan y eliminan.
 */
export function SeccionSimulador({ hoy, tripulacion }: SeccionSimuladorProps) {
  const { perfil } = useSesion()
  const { avisar } = useAvisos()
  const consulta = useSesionesSimulador()
  const url = useUrlDeCertificadoDeSimulador()
  const eliminar = useEliminarSesionSimulador()
  const [formulario, setFormulario] = useState<'nuevo' | SesionSimulador | null>(null)
  const [aEliminar, setAEliminar] = useState<SesionSimulador | null>(null)

  const esPiloto = perfil?.rol === 'piloto'
  const puedeEditar = perfil?.rol === 'director' || perfil?.rol === 'admin'
  const yo = esPiloto ? tripulacion.find((t) => t.id === perfil?.tripulanteId) : undefined
  const volantes = tripulacion.filter((t) => t.cargo === 'piloto' || t.cargo === 'copiloto')
  const nombreDe = (id: string) => tripulacion.find((t) => t.id === id)?.nombre ?? '—'

  async function ver(c: CertificadoDeSesion) {
    // La ventana se abre antes de pedir la URL para que el navegador no la bloquee.
    const ventana = window.open('', '_blank')
    if (ventana) ventana.opener = null
    try {
      const enlace = await url.mutateAsync({ ruta: c.ruta })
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
          ? 'Sesión eliminada. El certificado no se pudo borrar del almacenamiento.'
          : 'Sesión de simulador eliminada.',
      )
    } catch (error) {
      avisar('error', mensajeDeError(error))
    } finally {
      setAEliminar(null)
    }
  }

  let lista
  if (consulta.isPending) lista = <Cargando texto="Cargando sesiones de simulador…" />
  else if (consulta.isError) {
    lista = (
      <MensajeError
        mensaje={mensajeDeError(consulta.error)}
        alReintentar={() => void consulta.refetch()}
      />
    )
  } else if (consulta.data.length === 0) {
    lista = <p className={estilos.nota}>No hay sesiones de simulador registradas.</p>
  } else {
    lista = (
      <Tabla etiqueta="Sesiones de simulador">
        <thead>
          <tr>
            <th scope="col">Fecha</th>
            <th scope="col">Tripulante</th>
            <th scope="col">Descripción</th>
            <th scope="col">Tiempo</th>
            <th scope="col">Certificado</th>
            {puedeEditar && <th scope="col">Acciones</th>}
          </tr>
        </thead>
        <tbody>
          {consulta.data.map((s) => (
            <tr key={s.id}>
              <td>{fechaParaMostrar(s.fecha)}</td>
              <td>{nombreDe(s.tripulanteId)}</td>
              <td>{s.equipo}</td>
              <td>{formatearDuracion(s.tiempoMin)}</td>
              <td>
                {s.certificados.length === 0
                  ? 'Sin certificado'
                  : s.certificados.map((c) => (
                      <Boton
                        key={c.id}
                        variante="texto"
                        tamano="pequeno"
                        aria-label={`Ver ${c.nombreArchivo}`}
                        onClick={() => void ver(c)}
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
                    aria-label={`Editar sesión del ${fechaParaMostrar(s.fecha)}`}
                    onClick={() => setFormulario(s)}
                  >
                    Editar
                  </Boton>
                  <Boton
                    variante="texto"
                    tamano="pequeno"
                    aria-label={`Eliminar sesión del ${fechaParaMostrar(s.fecha)}`}
                    onClick={() => setAEliminar(s)}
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
      titulo="Simulador"
      acciones={
        formulario === null && !sinTripulante ? (
          <Boton variante="secundario" onClick={() => setFormulario('nuevo')}>
            Reportar simulador
          </Boton>
        ) : undefined
      }
    >
      <p className={estilos.nota}>{NOTA}</p>
      {formulario !== null && (
        <FormularioSimulador
          // Un formulario nuevo por cada sesión que se edita.
          key={formulario === 'nuevo' ? 'nuevo' : formulario.id}
          hoy={hoy}
          opciones={yo ? [yo] : volantes.filter((t) => t.activo || t.id === sesionDe(formulario))}
          fijo={yo}
          sesion={formulario === 'nuevo' ? undefined : formulario}
          alTerminar={() => setFormulario(null)}
        />
      )}
      {lista}
      <DialogoConfirmacion
        abierto={aEliminar !== null}
        titulo="Eliminar sesión de simulador"
        textoConfirmar="Eliminar sesión"
        peligroso
        procesando={eliminar.isPending}
        alConfirmar={() => void confirmarEliminar()}
        alCancelar={() => setAEliminar(null)}
      >
        {aEliminar && (
          <p>
            ¿Eliminar la sesión de simulador del {fechaParaMostrar(aEliminar.fecha)} de{' '}
            {nombreDe(aEliminar.tripulanteId)}
            {aEliminar.equipo && aEliminar.equipo.trim() !== '' && ` (${aEliminar.equipo})`} y su
            certificado? No se
            puede deshacer.
          </p>
        )}
      </DialogoConfirmacion>
    </Tarjeta>
  )
}

/** Tripulante de la sesión que se edita (sigue disponible aunque esté inactivo). */
function sesionDe(formulario: 'nuevo' | SesionSimulador): string | null {
  return formulario === 'nuevo' ? null : formulario.tripulanteId
}
