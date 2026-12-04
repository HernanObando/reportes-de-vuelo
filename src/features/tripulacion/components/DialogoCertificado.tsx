import { useId } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { Boton, CampoSeleccion, CampoTexto, Dialogo } from '@/shared/ui'
import { useGuardarCertificado } from '../hooks/useMutacionesTripulacion'
import {
  CAMPOS_POR_TIPO,
  ETIQUETA_TIPO_CERTIFICADO_SINGULAR,
  VIGENCIAS_ELEGIBLES,
  type Certificado,
  type TipoCertificado,
} from '../types'
import { etiquetaFecha, textoMeses } from './formato'
import estilos from './tripulacion.module.css'

const ETIQUETA_EQUIPO: Partial<Record<TipoCertificado, string>> = {
  chequeo_vuelo: 'Aeronave',
  curso_tierra: 'Equipo',
  simulador: 'Equipo (opcional)',
}

const OPCIONES_VIGENCIA = [
  { valor: '', etiqueta: '(Seleccione)' },
  ...VIGENCIAS_ELEGIBLES.map((m) => ({ valor: String(m), etiqueta: textoMeses(m) })),
]

/**
 * Validación según el tipo: la fecha siempre; la vigencia de médico y chequeo (CHECK de la
 * base); la aeronave del chequeo, el equipo del curso de tierra y el nombre de otros cursos.
 */
function esquemaPara(tipo: TipoCertificado) {
  const campos = CAMPOS_POR_TIPO[tipo]
  return z
    .object({
      fecha: z.string().min(1, 'Escribe la fecha.'),
      vigencia: z.string(),
      equipo: z.string().trim(),
      posicion: z.string().trim(),
      nombreCurso: z.string().trim(),
    })
    .superRefine((v, ctx) => {
      const error = (path: string, message: string) =>
        ctx.addIssue({ code: 'custom', path: [path], message })
      if (campos.vigencia === 'elegible' && !['6', '12'].includes(v.vigencia)) {
        error('vigencia', 'Elige la vigencia.')
      }
      if (campos.vigencia === 'libre' && v.vigencia !== '' && !/^[1-9]\d*$/.test(v.vigencia)) {
        error('vigencia', 'La vigencia debe ser un número entero de meses mayor que 0.')
      }
      if (tipo === 'chequeo_vuelo' && v.equipo === '') error('equipo', 'Escribe la aeronave.')
      if (tipo === 'curso_tierra' && v.equipo === '') error('equipo', 'Escribe el equipo.')
      if (tipo === 'otro_curso' && v.nombreCurso === '') {
        error('nombreCurso', 'Escribe el nombre del curso.')
      }
    })
}

type ValoresCertificado = z.infer<ReturnType<typeof esquemaPara>>

interface DialogoCertificadoProps {
  tripulanteId: string
  tipo: TipoCertificado
  /** Certificado a editar; sin él se crea uno nuevo. */
  certificado?: Certificado
  alCerrar: () => void
}

/** Crear o editar un certificado o curso. Se monta solo mientras está abierto. */
export function DialogoCertificado({
  tripulanteId,
  tipo,
  certificado,
  alCerrar,
}: DialogoCertificadoProps) {
  const idFormulario = useId()
  const idPosiciones = useId()
  const campos = CAMPOS_POR_TIPO[tipo]
  const guardar = useGuardarCertificado()
  const { avisar } = useAvisos()
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ValoresCertificado>({
    resolver: zodResolver(esquemaPara(tipo)),
    defaultValues: {
      fecha: certificado?.fecha ?? '',
      // El prototipo propone 1 año para el certificado médico nuevo.
      vigencia: certificado?.vigenciaMeses
        ? String(certificado.vigenciaMeses)
        : tipo === 'medico'
          ? '12'
          : '',
      equipo: certificado?.equipo ?? '',
      posicion: certificado?.posicion ?? '',
      nombreCurso: certificado?.nombreCurso ?? '',
    },
  })

  const enviar = handleSubmit(async (v) => {
    try {
      await guardar.mutateAsync({
        tripulanteId,
        id: certificado?.id,
        datos: {
          tipo,
          fecha: v.fecha,
          vigenciaMeses: campos.vigencia && v.vigencia !== '' ? Number(v.vigencia) : null,
          equipo: v.equipo || null,
          posicion: v.posicion || null,
          nombreCurso: v.nombreCurso || null,
        },
      })
      avisar('exito', certificado ? 'Cambios guardados.' : 'Ítem agregado.')
      alCerrar()
    } catch {
      // El error se muestra en el diálogo (guardar.error).
    }
  })

  const nombreTipo = ETIQUETA_TIPO_CERTIFICADO_SINGULAR[tipo]

  return (
    <Dialogo
      abierto
      titulo={certificado ? `Editar: ${nombreTipo}` : `Agregar: ${nombreTipo}`}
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
        {campos.nombreCurso && (
          <CampoTexto
            etiqueta="Curso"
            autoComplete="off"
            error={errors.nombreCurso?.message}
            {...register('nombreCurso')}
          />
        )}
        {campos.equipo && (
          <CampoTexto
            etiqueta={ETIQUETA_EQUIPO[tipo] ?? 'Equipo'}
            autoComplete="off"
            error={errors.equipo?.message}
            {...register('equipo')}
          />
        )}
        {campos.posicion && (
          <>
            <CampoTexto
              etiqueta="Posición"
              autoComplete="off"
              list={idPosiciones}
              error={errors.posicion?.message}
              {...register('posicion')}
            />
            <datalist id={idPosiciones}>
              <option value="Piloto" />
              <option value="Copiloto" />
            </datalist>
          </>
        )}
        <CampoTexto
          etiqueta={etiquetaFecha(tipo)}
          type="date"
          error={errors.fecha?.message}
          {...register('fecha')}
        />
        {campos.vigencia === 'elegible' && (
          <CampoSeleccion
            etiqueta="Vigencia"
            opciones={OPCIONES_VIGENCIA}
            error={errors.vigencia?.message}
            {...register('vigencia')}
          />
        )}
        {campos.vigencia === 'libre' && (
          <CampoTexto
            etiqueta="Vigencia (meses)"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            ayuda="Déjala vacía si el curso no vence."
            error={errors.vigencia?.message}
            {...register('vigencia')}
          />
        )}
        {guardar.isError && (
          <p className={estilos.errorFormulario} role="alert">
            {guardar.error.message}
          </p>
        )}
      </form>
    </Dialogo>
  )
}
