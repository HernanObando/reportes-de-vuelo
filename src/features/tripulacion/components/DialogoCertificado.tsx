import { useId, useMemo } from 'react'
import { useForm, type UseFormRegisterReturn } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAeronaves } from '@/features/mantenimiento'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { Boton, Cargando, CampoSeleccion, CampoTexto, Dialogo } from '@/shared/ui'
import { useGuardarCertificado } from '../hooks/useMutacionesTripulacion'
import {
  CAMPOS_POR_TIPO,
  ETIQUETA_TIPO_CERTIFICADO_SINGULAR,
  VIGENCIAS_ELEGIBLES,
  type Certificado,
  type TipoCertificado,
} from '../types'
import { etiquetaFecha, opcionesDeFlota, textoMeses } from './formato'
import estilos from './tripulacion.module.css'

const ETIQUETA_EQUIPO: Partial<Record<TipoCertificado, string>> = {
  chequeo_vuelo: 'Aeronave',
  curso_tierra: 'Equipo',
  simulador: 'Equipo (opcional)',
}

/** Tipos cuya aeronave o equipo se elige de la flota (decisión 7). El simulador sigue libre. */
const EQUIPO_DE_LA_FLOTA: readonly TipoCertificado[] = ['chequeo_vuelo', 'curso_tierra']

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
      if (tipo === 'chequeo_vuelo' && v.equipo === '') error('equipo', 'Elige la aeronave.')
      if (tipo === 'curso_tierra' && v.equipo === '') error('equipo', 'Elige el equipo.')
      if (tipo === 'otro_curso' && v.nombreCurso === '') {
        error('nombreCurso', 'Escribe el nombre del curso.')
      }
    })
}

type ValoresCertificado = z.infer<ReturnType<typeof esquemaPara>>

interface EquipoDeLaFlotaProps extends UseFormRegisterReturn<'equipo'> {
  etiqueta: string
  /** Aeronave o equipo ya guardado ('' en uno nuevo). */
  valorGuardado: string
  error?: string
}

/**
 * Aeronave o equipo elegido de la flota activa (módulo mantenimiento). La lista se muestra
 * cuando la flota ya cargó, así al montarse tiene la opción del valor guardado y
 * react-hook-form la deja seleccionada.
 */
function EquipoDeLaFlota({ etiqueta, valorGuardado, error, ...registro }: EquipoDeLaFlotaProps) {
  const flota = useAeronaves()
  const opciones = useMemo(
    () => opcionesDeFlota(flota.data ?? [], valorGuardado),
    [flota.data, valorGuardado],
  )
  if (flota.isPending) return <Cargando texto="Cargando la flota…" />
  let ayuda: string | undefined
  if (flota.isError) ayuda = `No se pudo cargar la flota: ${flota.error.message}`
  else if (!flota.data.some((a) => a.activa)) {
    ayuda = 'No hay aeronaves activas en la flota. El administrador las agrega en Mantenimiento.'
  }
  return (
    <CampoSeleccion
      etiqueta={etiqueta}
      opciones={opciones}
      ayuda={ayuda}
      error={error}
      {...registro}
    />
  )
}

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
  const deLaFlota = EQUIPO_DE_LA_FLOTA.includes(tipo)
  const equipoGuardado = (certificado?.equipo ?? '').trim()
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
      equipo: equipoGuardado,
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
        {campos.equipo && deLaFlota && (
          <EquipoDeLaFlota
            etiqueta={ETIQUETA_EQUIPO[tipo] ?? 'Equipo'}
            valorGuardado={equipoGuardado}
            error={errors.equipo?.message}
            {...register('equipo')}
          />
        )}
        {campos.equipo && !deLaFlota && (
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
