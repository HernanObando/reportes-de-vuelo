import { useId } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { Boton, CampoTexto, Casilla, Dialogo } from '@/shared/ui'
import { useGuardarAeropuerto } from '../hooks/useAeropuertos'
import { PATRON_CODIGO_OACI, type Aeropuerto } from '../types'
import estilos from './direccion.module.css'

// CHECK de aeropuertos: código de 4 letras mayúsculas y descripción no vacía. Se acepta en
// minúsculas y se guarda en mayúsculas.
const esquema = z
  .object({ codigo: z.string(), descripcion: z.string().trim(), activo: z.boolean() })
  .superRefine((v, ctx) => {
    if (!PATRON_CODIGO_OACI.test(v.codigo.trim().toUpperCase())) {
      ctx.addIssue({
        code: 'custom',
        path: ['codigo'],
        message: 'El código OACI son 4 letras (A-Z), por ejemplo SKBO.',
      })
    }
    if (v.descripcion === '') {
      ctx.addIssue({
        code: 'custom',
        path: ['descripcion'],
        message: 'Escribe el nombre y la ciudad del aeropuerto.',
      })
    }
  })

type ValoresAeropuerto = z.infer<typeof esquema>

interface DialogoAeropuertoProps {
  /** Aeropuerto a editar; sin él se crea uno nuevo. */
  aeropuerto?: Aeropuerto
  alCerrar: () => void
}

/** Crear o editar un aeropuerto. Se monta solo mientras está abierto. */
export function DialogoAeropuerto({ aeropuerto, alCerrar }: DialogoAeropuertoProps) {
  const idFormulario = useId()
  const guardar = useGuardarAeropuerto()
  const { avisar } = useAvisos()
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ValoresAeropuerto>({
    resolver: zodResolver(esquema),
    defaultValues: {
      codigo: aeropuerto?.codigoOaci ?? '',
      descripcion: aeropuerto?.descripcion ?? '',
      activo: aeropuerto?.activo ?? true,
    },
  })

  const enviar = handleSubmit(async (v) => {
    try {
      await guardar.mutateAsync({
        aeropuerto,
        datos: { codigoOaci: v.codigo, descripcion: v.descripcion, activo: v.activo },
      })
      avisar('exito', aeropuerto ? 'Aeropuerto actualizado.' : 'Aeropuerto agregado.')
      alCerrar()
    } catch {
      // El error se muestra en el diálogo (guardar.error).
    }
  })

  return (
    <Dialogo
      abierto
      titulo={aeropuerto ? `Editar aeropuerto ${aeropuerto.codigoOaci}` : 'Nuevo aeropuerto'}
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
          etiqueta="Código OACI"
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={4}
          placeholder="SKBO"
          ayuda="4 letras."
          error={errors.codigo?.message}
          {...register('codigo')}
        />
        <CampoTexto
          etiqueta="Descripción"
          autoComplete="off"
          placeholder="El Dorado, Bogotá"
          error={errors.descripcion?.message}
          {...register('descripcion')}
        />
        <Casilla
          etiqueta="Activo"
          ayuda="Los aeropuertos inactivos no se sugieren al registrar un vuelo."
          {...register('activo')}
        />
        {guardar.isError && (
          <p className={estilos.errorFormulario} role="alert">
            {guardar.error.message}
          </p>
        )}
      </form>
    </Dialogo>
  )
}
