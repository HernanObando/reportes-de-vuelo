import { useId, useState } from 'react'
import { MAX_NOTAS_SERVICIO, validarServicio, type ErroresServicio } from '@/domain/mantenimiento'
import { formatearDuracion } from '@/domain/tiempos'
import { useHoy } from '@/shared/hooks/useHoy'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { Boton, CampoTexto, Dialogo, SelectorArchivos } from '@/shared/ui'
import { useActualizarServicio, useRegistrarServicio } from '../hooks/useMutacionesServicios'
import type { AdjuntoDeServicio, ServicioMantenimiento } from '../types'
import estilos from './mantenimiento.module.css'

interface DialogoServicioProps {
  aeronaveId: string
  matricula: string
  /** Horas totales actuales de la aeronave (por defecto del servicio y tope). */
  totalMin: number
  /** Servicio a editar; sin él se registra uno nuevo. */
  servicio?: ServicioMantenimiento
  /** Documentos que ya tiene el servicio (al editar). */
  adjuntos?: readonly AdjuntoDeServicio[]
  alCerrar: () => void
}

/**
 * Registrar o editar un servicio realizado (prototipo: servicio(id) y su modal). Se monta solo
 * mientras está abierto. Al registrar, la base pone el contador de servicio de la aeronave en
 * cero desde las horas del servicio; al editar, la base sigue al servicio más reciente.
 */
export function DialogoServicio({
  aeronaveId,
  matricula,
  totalMin,
  servicio,
  adjuntos = [],
  alCerrar,
}: DialogoServicioProps) {
  const idFormulario = useId()
  const hoy = useHoy()
  const { avisar } = useAvisos()
  const registrar = useRegistrarServicio()
  const actualizar = useActualizarServicio()
  const mutacion = servicio ? actualizar : registrar

  const [fecha, setFecha] = useState(servicio?.fecha ?? hoy)
  const [horas, setHoras] = useState(formatearDuracion(servicio?.horasAeronaveMin ?? totalMin))
  const [notas, setNotas] = useState(servicio?.notas ?? '')
  const [archivos, setArchivos] = useState<File[]>([])
  const [rechazados, setRechazados] = useState<string[]>([])
  const [quitar, setQuitar] = useState<string[]>([])
  const [errores, setErrores] = useState<ErroresServicio>({})
  const idNotas = useId()

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault()
    const resultado = validarServicio({ fecha, horasTexto: horas, notas, totalMin, hoy })
    if (!resultado.ok) {
      setErrores(resultado.errores)
      return
    }
    setErrores({})
    try {
      if (servicio) {
        const r = await actualizar.mutateAsync({
          id: servicio.id,
          datos: resultado.datos,
          archivos,
          quitar: adjuntos.filter((a) => quitar.includes(a.id)),
        })
        avisar('exito', `Servicio de ${matricula} actualizado.`)
        if (r.adjuntos.fallidos.length > 0) {
          avisar(
            'error',
            `No se pudieron adjuntar: ${r.adjuntos.fallidos.map((f) => f.nombre).join(', ')}.`,
          )
        }
        if (r.archivosSinBorrar > 0) {
          avisar(
            'info',
            'Algunos documentos quitados no se borraron del almacenamiento (quedan ocultos).',
          )
        }
      } else {
        const r = await registrar.mutateAsync({ aeronaveId, datos: resultado.datos, archivos })
        avisar(
          'exito',
          `Servicio registrado en ${matricula}${r.adjuntos.subidos > 0 ? ` con ${r.adjuntos.subidos} documento(s)` : ''}.`,
        )
        if (r.adjuntos.fallidos.length > 0) {
          avisar(
            'error',
            `El servicio se guardó, pero no se pudieron adjuntar: ${r.adjuntos.fallidos.map((f) => f.nombre).join(', ')}.`,
          )
        }
      }
      alCerrar()
    } catch {
      // El error se muestra en el diálogo (mutacion.error).
    }
  }

  return (
    <Dialogo
      abierto
      titulo={servicio ? `Editar servicio · ${matricula}` : `Registrar servicio · ${matricula}`}
      alCerrar={alCerrar}
      cerrable={!mutacion.isPending}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar} disabled={mutacion.isPending}>
            Cancelar
          </Boton>
          <Boton
            type="submit"
            form={idFormulario}
            cargando={mutacion.isPending}
            textoCargando="Guardando…"
          >
            {servicio ? 'Guardar cambios' : 'Confirmar servicio'}
          </Boton>
        </>
      }
    >
      <form id={idFormulario} onSubmit={(e) => void enviar(e)} noValidate>
        {!servicio && (
          <p className={estilos.nota}>
            Al confirmar, el contador de servicio de {matricula} vuelve a cero desde estas horas.
          </p>
        )}
        <div className={estilos.rejilla}>
          <CampoTexto
            etiqueta="Fecha del servicio"
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            error={errores.fecha}
          />
          <CampoTexto
            etiqueta="Horas de la aeronave (H:MM)"
            autoComplete="off"
            placeholder="H:MM"
            value={horas}
            onChange={(e) => setHoras(e.target.value)}
            ayuda={`Horas totales actuales: ${formatearDuracion(totalMin)}`}
            error={errores.horas}
          />
        </div>
        <label htmlFor={idNotas} className={estilos.etiquetaCampo}>
          Descripción / notas
        </label>
        <textarea
          id={idNotas}
          className={estilos.notas}
          rows={3}
          value={notas}
          maxLength={MAX_NOTAS_SERVICIO + 200}
          onChange={(e) => setNotas(e.target.value)}
          placeholder="Servicio realizado, taller, novedades…"
          aria-invalid={errores.notas ? true : undefined}
          aria-describedby={errores.notas ? `${idNotas}-error` : undefined}
        />
        <p className={estilos.contador}>
          {notas.length} / {MAX_NOTAS_SERVICIO}
        </p>
        {errores.notas && (
          <p id={`${idNotas}-error`} className={estilos.error} role="alert">
            {errores.notas}
          </p>
        )}

        {adjuntos.length > 0 && (
          <>
            <p className={estilos.etiquetaCampo}>Documentos actuales</p>
            <ul className={estilos.documentos} aria-label="Documentos actuales">
              {adjuntos.map((a) => {
                const marcado = quitar.includes(a.id)
                return (
                  <li key={a.id}>
                    <span className={marcado ? estilos.marcado : undefined}>{a.nombreArchivo}</span>
                    <Boton
                      variante="texto"
                      tamano="pequeno"
                      aria-label={`${marcado ? 'Conservar' : 'Quitar'} ${a.nombreArchivo}`}
                      onClick={() =>
                        setQuitar((q) => (marcado ? q.filter((x) => x !== a.id) : [...q, a.id]))
                      }
                    >
                      {marcado ? 'Conservar' : 'Quitar'}
                    </Boton>
                  </li>
                )
              })}
            </ul>
          </>
        )}
        <div className={estilos.etiquetaCampo} aria-hidden="true" />
        <SelectorArchivos
          etiqueta="Documentos del servicio"
          archivos={archivos}
          alCambiar={setArchivos}
          rechazados={rechazados}
          alRechazar={setRechazados}
        />
        {servicio && (
          <p className={estilos.aviso}>
            La base de servicio de {matricula} sigue al servicio más reciente: al guardar, si este
            es el más reciente, el contador se calcula desde sus horas.
          </p>
        )}
        {mutacion.isError && (
          <p className={estilos.errorFormulario} role="alert">
            {mutacion.error.message}
          </p>
        )}
      </form>
    </Dialogo>
  )
}
