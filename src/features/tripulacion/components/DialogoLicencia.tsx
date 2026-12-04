import { useId } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { Boton, CampoTexto, Dialogo } from '@/shared/ui'
import { useGuardarLicencia } from '../hooks/useMutacionesTripulacion'
import type { Licencia } from '../types'
import estilos from './tripulacion.module.css'

// CHECK tripulante_licencias_no_vacia: tipo o número no vacío.
const esquema = z
  .object({ tipo: z.string().trim(), numero: z.string().trim() })
  .refine((v) => v.tipo !== '' || v.numero !== '', {
    message: 'Escribe el tipo o el número de la licencia.',
    path: ['tipo'],
  })

type ValoresLicencia = z.infer<typeof esquema>

interface DialogoLicenciaProps {
  tripulanteId: string
  /** Licencia a editar; sin ella se crea una nueva. */
  licencia?: Licencia
  alCerrar: () => void
}

/** Crear o editar una licencia (tipo libre y número). Se monta solo mientras está abierto. */
export function DialogoLicencia({ tripulanteId, licencia, alCerrar }: DialogoLicenciaProps) {
  const idFormulario = useId()
  const guardar = useGuardarLicencia()
  const { avisar } = useAvisos()
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ValoresLicencia>({
    resolver: zodResolver(esquema),
    defaultValues: { tipo: licencia?.tipo ?? '', numero: licencia?.numero ?? '' },
  })

  const enviar = handleSubmit(async (valores) => {
    try {
      await guardar.mutateAsync({
        tripulanteId,
        id: licencia?.id,
        datos: { tipo: valores.tipo || null, numero: valores.numero || null },
      })
      avisar('exito', licencia ? 'Licencia actualizada.' : 'Licencia agregada.')
      alCerrar()
    } catch {
      // El error se muestra en el diálogo (guardar.error).
    }
  })

  return (
    <Dialogo
      abierto
      titulo={licencia ? 'Editar licencia' : 'Agregar licencia'}
      alCerrar={alCerrar}
      cerrable={!guardar.isPending}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar} disabled={guardar.isPending}>
            Cancelar
          </Boton>
          <Boton
            type="submit"
            form={idFormulario}
            cargando={guardar.isPending}
            textoCargando="Guardando…"
          >
            Guardar
          </Boton>
        </>
      }
    >
      <form id={idFormulario} onSubmit={enviar} noValidate>
        <CampoTexto
          etiqueta="Tipo de licencia"
          autoComplete="off"
          error={errors.tipo?.message}
          {...register('tipo')}
        />
        <CampoTexto etiqueta="Número" autoComplete="off" {...register('numero')} />
        {guardar.isError && (
          <p className={estilos.errorFormulario} role="alert">
            {guardar.error.message}
          </p>
        )}
      </form>
    </Dialogo>
  )
}
