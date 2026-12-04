import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ORDEN_CARGOS } from '@/domain/vencimientos'
import { Boton, CampoSeleccion, CampoTexto, Casilla } from '@/shared/ui'
import { ETIQUETA_CARGO, type DatosTripulante } from '../types'
import estilos from './tripulacion.module.css'

const esquema = z.object({
  nombre: z.string().trim().min(1, 'Escribe el nombre completo.'),
  cargo: z.enum(['piloto', 'copiloto', 'operador', 'despachador'], 'Elige el cargo.'),
  documentoIdentidad: z.string().trim(),
  fechaVinculacion: z.string(),
  activo: z.boolean(),
})

type ValoresFormulario = z.infer<typeof esquema>

const OPCIONES_CARGO = ORDEN_CARGOS.map((valor) => ({ valor, etiqueta: ETIQUETA_CARGO[valor] }))

interface FormularioTripulanteProps {
  inicial: DatosTripulante
  /** Guarda los datos. Si lanza, el error se muestra con `error`. */
  alGuardar: (datos: DatosTripulante) => Promise<void>
  textoGuardar: string
  procesando: boolean
  error?: string
}

/** Datos generales del tripulante: nombre, cargo, documento, vinculación y estado. */
export function FormularioTripulante({
  inicial,
  alGuardar,
  textoGuardar,
  procesando,
  error,
}: FormularioTripulanteProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ValoresFormulario>({
    resolver: zodResolver(esquema),
    defaultValues: {
      nombre: inicial.nombre,
      cargo: inicial.cargo,
      documentoIdentidad: inicial.documentoIdentidad ?? '',
      fechaVinculacion: inicial.fechaVinculacion ?? '',
      activo: inicial.activo,
    },
  })

  const enviar = handleSubmit(async (valores) => {
    const datos: DatosTripulante = {
      nombre: valores.nombre,
      cargo: valores.cargo,
      documentoIdentidad: valores.documentoIdentidad || null,
      fechaVinculacion: valores.fechaVinculacion || null,
      activo: valores.activo,
    }
    try {
      await alGuardar(datos)
      reset(valores)
    } catch {
      // El error de la mutación se muestra con la prop `error`.
    }
  })

  return (
    <form onSubmit={enviar} noValidate aria-label="Datos generales">
      <div className={estilos.rejilla}>
        <CampoTexto
          etiqueta="Nombre completo"
          autoComplete="off"
          error={errors.nombre?.message}
          {...register('nombre')}
        />
        <CampoSeleccion
          etiqueta="Cargo"
          opciones={OPCIONES_CARGO}
          error={errors.cargo?.message}
          {...register('cargo')}
        />
        <CampoTexto
          etiqueta="Documento de identidad"
          autoComplete="off"
          error={errors.documentoIdentidad?.message}
          {...register('documentoIdentidad')}
        />
        <CampoTexto
          etiqueta="Fecha de vinculación"
          type="date"
          error={errors.fechaVinculacion?.message}
          {...register('fechaVinculacion')}
        />
      </div>
      <Casilla
        etiqueta="Activo"
        ayuda="Los tripulantes inactivos aparecen con la insignia «Inactivo» y no generan alertas."
        {...register('activo')}
      />
      {error && (
        <p className={estilos.errorFormulario} role="alert">
          {error}
        </p>
      )}
      <div className={estilos.accionesFormulario}>
        <Boton type="submit" cargando={procesando} textoCargando="Guardando…">
          {textoGuardar}
        </Boton>
      </div>
    </form>
  )
}
