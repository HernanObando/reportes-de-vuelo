import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { Boton, CampoTexto, Tarjeta } from '@/shared/ui'
import { useGuardarCompania } from '../hooks/useCompania'
import { DATOS_COMPANIA_INICIALES, type Compania, type DatosCompania } from '../types'
import estilos from './configuracion.module.css'

const requerido = (mensaje: string) => z.string().trim().min(1, mensaje)
const CODIGO = 'Escribe el código del formato.'
const REVISION = 'Escribe la revisión.'
const FECHA = 'Escribe la fecha de revisión.'

// CHECK de compania: nombre, ciudad (ADR-0005, decisión 20) y datos de las plantillas no vacíos.
const esquema = z.object({
  nombre: requerido('Escribe el nombre de la compañía.'),
  direccion: z.string().trim(),
  web: z.string().trim(),
  ciudad: requerido('Escribe la ciudad.'),
  destinatarioEstadistica: z.string().trim(),
  codigoControlVuelos: requerido(CODIGO),
  revisionControlVuelos: requerido(REVISION),
  fechaRevisionControlVuelos: requerido(FECHA),
  codigoHoras: requerido(CODIGO),
  revisionHoras: requerido(REVISION),
  fechaRevisionHoras: requerido(FECHA),
  codigoProgramacion: requerido(CODIGO),
  revisionProgramacion: requerido(REVISION),
  fechaRevisionProgramacion: requerido(FECHA),
})

type ValoresCompania = z.infer<typeof esquema>
type Campo = keyof ValoresCompania

/** Campos de cada plantilla (P1), en el orden en que se muestran. */
const PLANTILLAS: readonly { titulo: string; codigo: Campo; revision: Campo; fecha: Campo }[] = [
  {
    titulo: 'Control de vuelos',
    codigo: 'codigoControlVuelos',
    revision: 'revisionControlVuelos',
    fecha: 'fechaRevisionControlVuelos',
  },
  {
    titulo: 'Horas de vuelo',
    codigo: 'codigoHoras',
    revision: 'revisionHoras',
    fecha: 'fechaRevisionHoras',
  },
  {
    titulo: 'Programación',
    codigo: 'codigoProgramacion',
    revision: 'revisionProgramacion',
    fecha: 'fechaRevisionProgramacion',
  },
]

/** Datos editables por el admin (sin el nombre ni la firma del director, ni el id). */
function aDatos(c: Compania): DatosCompania {
  const datos: Partial<Compania> = { ...c }
  delete datos.id
  delete datos.directorOperaciones
  delete datos.firmaRuta
  delete datos.firmaUsuarioId
  delete datos.firmaActualizadaEn
  return datos as DatosCompania
}

/** Valores del formulario: los null pasan a texto vacío. */
function aValores(d: DatosCompania): ValoresCompania {
  return {
    ...d,
    direccion: d.direccion ?? '',
    web: d.web ?? '',
    destinatarioEstadistica: d.destinatarioEstadistica ?? '',
  }
}

interface FormularioCompaniaProps {
  /** Datos guardados; null si todavía no hay (se proponen los valores iniciales). */
  compania: Compania | null
}

/** Datos de la compañía y de las plantillas (prototipo: ciaView y ciaSave). */
export function FormularioCompania({ compania }: FormularioCompaniaProps) {
  const guardar = useGuardarCompania()
  const { avisar } = useAvisos()
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ValoresCompania>({
    resolver: zodResolver(esquema),
    defaultValues: aValores(compania ? aDatos(compania) : DATOS_COMPANIA_INICIALES),
  })

  const enviar = handleSubmit(async (v) => {
    try {
      await guardar.mutateAsync({
        id: compania?.id ?? null,
        datos: {
          ...v,
          direccion: v.direccion || null,
          web: v.web || null,
          destinatarioEstadistica: v.destinatarioEstadistica || null,
        },
      })
      avisar('exito', 'Datos de la compañía guardados.')
    } catch {
      // El error se muestra en el formulario (guardar.error).
    }
  })

  return (
    <form onSubmit={enviar} noValidate>
      <Tarjeta titulo="Datos de la compañía">
        <p className={estilos.nota}>
          Se usan en el encabezado, la firma y el pie de las cartas en PDF (certificación de horas y
          estadística mensual).
        </p>
        <div className={estilos.rejilla}>
          <CampoTexto
            etiqueta="Nombre de la compañía"
            autoComplete="organization"
            error={errors.nombre?.message}
            {...register('nombre')}
          />
          <CampoTexto etiqueta="Dirección (pie de página)" {...register('direccion')} />
          <CampoTexto etiqueta="Página web (pie de página)" {...register('web')} />
          <CampoTexto etiqueta="Ciudad" error={errors.ciudad?.message} {...register('ciudad')} />
          <CampoTexto
            etiqueta="Nombre del Director de Operaciones"
            className={estilos.soloLectura}
            value={compania?.directorOperaciones ?? ''}
            placeholder="Lo escribe el Director de operaciones"
            readOnly
            ayuda="Solo lo cambia el Director de operaciones, en su Configuración."
          />
          <CampoTexto
            etiqueta="Estadística mensual dirigida a"
            {...register('destinatarioEstadistica')}
          />
        </div>
      </Tarjeta>

      <Tarjeta titulo="Datos de las plantillas">
        <p className={estilos.nota}>
          Código del formato, revisión y fecha de revisión que se imprimen en cada plantilla.
        </p>
        {PLANTILLAS.map((p) => (
          <fieldset key={p.titulo} className={estilos.plantilla}>
            <legend>{p.titulo}</legend>
            <div className={estilos.rejilla}>
              <CampoTexto
                etiqueta="Código del formato"
                autoComplete="off"
                error={errors[p.codigo]?.message}
                {...register(p.codigo)}
              />
              <CampoTexto
                etiqueta="Revisión"
                autoComplete="off"
                error={errors[p.revision]?.message}
                {...register(p.revision)}
              />
              <CampoTexto
                etiqueta="Fecha de revisión"
                autoComplete="off"
                placeholder="Ej. Abril de 2025"
                error={errors[p.fecha]?.message}
                {...register(p.fecha)}
              />
            </div>
          </fieldset>
        ))}
      </Tarjeta>

      {guardar.isError && (
        <p className={estilos.errorFormulario} role="alert">
          {guardar.error.message}
        </p>
      )}
      <div className={estilos.accionesFormulario}>
        <Boton type="submit" cargando={guardar.isPending} textoCargando="Guardando…">
          Guardar datos
        </Boton>
      </div>
    </form>
  )
}
