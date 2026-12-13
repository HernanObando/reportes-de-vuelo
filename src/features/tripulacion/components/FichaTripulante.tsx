import { useId, useMemo, useState } from 'react'
import { ETIQUETA_ROL } from '@/features/sesion'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { useHoy } from '@/shared/hooks/useHoy'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { Boton, DialogoConfirmacion, InsigniaAlerta, Tarjeta } from '@/shared/ui'
import { useActualizarTripulante, useEliminarTripulante } from '../hooks/useMutacionesTripulacion'
import { useAlertasDeVencimiento, useUsuarioVinculado } from '../hooks/useTripulantes'
import { ETIQUETA_CARGO, type Tripulante } from '../types'
import { avisoArchivosSinBorrar } from './formato'
import { FormularioTripulante } from './FormularioTripulante'
import { SeccionCertificados } from './SeccionCertificados'
import { SeccionHorasPrevias } from './SeccionHorasPrevias'
import { SeccionLicencias } from './SeccionLicencias'
import { TablaAlertas } from './TablaAlertas'
import estilos from './tripulacion.module.css'

const NOMBRE_ROL: Record<string, string> = ETIQUETA_ROL

/** Usuario de la aplicación vinculado (perfiles.tripulante_id). Solo lectura. */
function UsuarioVinculado({ tripulanteId }: { tripulanteId: string }) {
  const consulta = useUsuarioVinculado(tripulanteId)
  let texto: string
  if (consulta.isPending) texto = 'Consultando…'
  else if (consulta.isError) texto = `No se pudo consultar: ${consulta.error.message}`
  else if (!consulta.data) texto = 'Sin usuario vinculado.'
  else {
    const u = consulta.data
    texto = [
      u.nombre ?? 'Sin nombre',
      u.rol ? (NOMBRE_ROL[u.rol] ?? u.rol) : 'sin rol',
      u.activo ? 'activo' : 'inactivo',
    ].join(' · ')
  }
  return (
    <div>
      <dt>Usuario de la aplicación</dt>
      <dd>{texto}</dd>
    </div>
  )
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string | null }) {
  return (
    <div>
      <dt>{etiqueta}</dt>
      <dd>{valor ?? <span className={estilos.sinDato}>—</span>}</dd>
    </div>
  )
}

function DatosGenerales({
  tripulante: t,
  editable,
}: {
  tripulante: Tripulante
  editable: boolean
}) {
  const { avisar } = useAvisos()
  const actualizar = useActualizarTripulante()

  return (
    <Tarjeta titulo="Datos generales" nivel={3}>
      {editable ? (
        <FormularioTripulante
          inicial={t}
          textoGuardar="Guardar datos"
          procesando={actualizar.isPending}
          error={actualizar.error?.message}
          alGuardar={async (datos) => {
            await actualizar.mutateAsync({ id: t.id, datos })
            avisar('exito', 'Datos guardados.')
          }}
        />
      ) : (
        <dl className={estilos.datos}>
          <Dato etiqueta="Nombre completo" valor={t.nombre} />
          <Dato etiqueta="Cargo" valor={ETIQUETA_CARGO[t.cargo]} />
          <Dato etiqueta="Documento de identidad" valor={t.documentoIdentidad} />
          <Dato
            etiqueta="Fecha de vinculación"
            valor={t.fechaVinculacion && fechaParaMostrar(t.fechaVinculacion)}
          />
          <Dato etiqueta="Estado" valor={t.activo ? 'Activo' : 'Inactivo'} />
        </dl>
      )}
      <dl className={estilos.datos}>
        <UsuarioVinculado tripulanteId={t.id} />
      </dl>
    </Tarjeta>
  )
}

function EliminarTripulante({
  tripulante,
  alEliminado,
}: {
  tripulante: Tripulante
  alEliminado: () => void
}) {
  const { avisar } = useAvisos()
  const eliminar = useEliminarTripulante()
  const [abierto, setAbierto] = useState(false)

  async function confirmar() {
    try {
      const resultado = await eliminar.mutateAsync(tripulante.id)
      setAbierto(false)
      avisar('exito', `Se eliminó a ${tripulante.nombre}.`)
      const aviso = avisoArchivosSinBorrar(resultado)
      if (aviso) avisar('info', aviso)
      alEliminado()
    } catch (error) {
      setAbierto(false)
      avisar('error', mensajeDeError(error))
    }
  }

  return (
    <Tarjeta titulo="Eliminar tripulante" nivel={3} className={estilos.zonaPeligro}>
      <p className={estilos.nota}>
        Se eliminan también sus licencias, certificados, archivos adjuntos, programación y horas
        importadas. No se puede eliminar si tiene vuelos o sesiones de simulador registrados o un
        usuario vinculado: en ese caso, desmarca «Activo» en los datos generales.
      </p>
      <Boton variante="peligro" onClick={() => setAbierto(true)}>
        Eliminar tripulante
      </Boton>
      <DialogoConfirmacion
        abierto={abierto}
        titulo="Eliminar tripulante"
        textoConfirmar="Eliminar"
        peligroso
        procesando={eliminar.isPending}
        alConfirmar={() => void confirmar()}
        alCancelar={() => setAbierto(false)}
      >
        {`¿Eliminar a ${tripulante.nombre}? Esta acción no se puede deshacer.`}
      </DialogoConfirmacion>
    </Tarjeta>
  )
}

interface FichaTripulanteProps {
  tripulante: Tripulante
  /** false: solo lectura (piloto en «Mis Datos»). */
  editable: boolean
  /** Se llama tras eliminar el tripulante (solo en modo editable). */
  alEliminado?: () => void
}

/**
 * Ficha completa del tripulante: alertas, datos, licencias, certificados y adjuntos; y, para pilotos
 * y copilotos, las horas de la última bitácora.
 */
export function FichaTripulante({ tripulante, editable, alEliminado }: FichaTripulanteProps) {
  const idNombre = useId()
  const hoy = useHoy()
  const comoLista = useMemo(() => [tripulante], [tripulante])
  const alertas = useAlertasDeVencimiento(comoLista, hoy)

  return (
    <section aria-labelledby={idNombre}>
      <header className={estilos.cabeceraFicha}>
        <h2 id={idNombre}>{tripulante.nombre}</h2>
        <span className={estilos.cargo}>{ETIQUETA_CARGO[tripulante.cargo]}</span>
        {!tripulante.activo && <InsigniaAlerta nivel="neutro">Inactivo</InsigniaAlerta>}
      </header>

      {alertas.length > 0 && (
        <Tarjeta titulo={`Alertas de vencimiento (${alertas.length})`} nivel={3}>
          <TablaAlertas alertas={alertas} hoy={hoy} />
        </Tarjeta>
      )}

      <DatosGenerales tripulante={tripulante} editable={editable} />
      <SeccionLicencias tripulante={tripulante} editable={editable} />
      <SeccionCertificados tripulante={tripulante} hoy={hoy} editable={editable} />
      {(tripulante.cargo === 'piloto' || tripulante.cargo === 'copiloto') && (
        <SeccionHorasPrevias tripulanteId={tripulante.id} editable={editable} />
      )}
      {editable && alEliminado && (
        <EliminarTripulante tripulante={tripulante} alEliminado={alEliminado} />
      )}
    </section>
  )
}
