import { useId } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { horasTotalesMin, leerHorasYMinutos } from '@/domain/mantenimiento'
import { formatearDuracion } from '@/domain/tiempos'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { Boton, CampoSeleccion, CampoTexto, Casilla, Dialogo } from '@/shared/ui'
import { useGuardarAeronave } from '../hooks/useMutacionesAeronaves'
import type { Aeronave } from '../types'
import { OPCIONES_INTERVALO } from './formato'
import estilos from './mantenimiento.module.css'

const FORMATO_HORAS = 'Escribe las horas en formato H:MM (ej. 1250:30).'

/**
 * Validación: matrícula, intervalo (CHECK de la tabla), horas en H:MM (como hmIn del
 * prototipo) y horas al último servicio que no superen las horas totales de la aeronave
 * (si no, "desde el último servicio" quedaría negativo).
 */
function esquemaPara(minutosVuelo: number) {
  return z
    .object({
      matricula: z.string().trim(),
      modelo: z.string().trim(),
      intervalo: z.string(),
      horasIniciales: z.string(),
      servicioBase: z.string(),
      activa: z.boolean(),
    })
    .superRefine((v, ctx) => {
      const error = (path: string, message: string) =>
        ctx.addIssue({ code: 'custom', path: [path], message })
      if (v.matricula === '') error('matricula', 'Escribe la matrícula.')
      if (!OPCIONES_INTERVALO.some((o) => o.valor !== '' && o.valor === v.intervalo)) {
        error('intervalo', 'Elige cada cuántas horas es el servicio.')
      }
      const iniciales = leerHorasYMinutos(v.horasIniciales)
      const base = leerHorasYMinutos(v.servicioBase)
      if (iniciales === null) error('horasIniciales', FORMATO_HORAS)
      if (base === null) error('servicioBase', FORMATO_HORAS)
      if (iniciales !== null && base !== null) {
        const total = horasTotalesMin({ horasInicialesMin: iniciales }, minutosVuelo)
        if (base > total) {
          error(
            'servicioBase',
            `No pueden ser más que las horas totales de la aeronave (${formatearDuracion(total)}).`,
          )
        }
      }
    })
}

type ValoresAeronave = z.infer<ReturnType<typeof esquemaPara>>

interface DialogoAeronaveProps {
  /** Aeronave a editar; sin ella se crea una nueva. */
  aeronave?: Aeronave
  alCerrar: () => void
}

/** Crear o editar una aeronave (prototipo: avi y guardaAv). Se monta solo mientras está abierto. */
export function DialogoAeronave({ aeronave, alCerrar }: DialogoAeronaveProps) {
  const idFormulario = useId()
  const guardar = useGuardarAeronave()
  const { avisar } = useAvisos()
  const minutosVuelo = aeronave?.minutosVuelo ?? 0
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ValoresAeronave>({
    resolver: zodResolver(esquemaPara(minutosVuelo)),
    defaultValues: {
      matricula: aeronave?.matricula ?? '',
      modelo: aeronave?.modelo ?? '',
      intervalo: aeronave ? String(aeronave.intervaloServicioMin) : '',
      horasIniciales: formatearDuracion(aeronave?.horasInicialesMin ?? 0),
      servicioBase: formatearDuracion(aeronave?.servicioBaseMin ?? 0),
      activa: aeronave?.activa ?? true,
    },
  })

  const enviar = handleSubmit(async (v) => {
    try {
      await guardar.mutateAsync({
        id: aeronave?.id,
        datos: {
          matricula: v.matricula,
          modelo: v.modelo || null,
          intervaloServicioMin: Number(v.intervalo),
          horasInicialesMin: leerHorasYMinutos(v.horasIniciales) ?? 0,
          servicioBaseMin: leerHorasYMinutos(v.servicioBase) ?? 0,
          activa: v.activa,
        },
      })
      avisar('exito', aeronave ? 'Aeronave actualizada.' : 'Aeronave agregada.')
      alCerrar()
    } catch {
      // El error se muestra en el diálogo (guardar.error).
    }
  })

  const totalActual = aeronave ? horasTotalesMin(aeronave, minutosVuelo) : null

  return (
    <Dialogo
      abierto
      titulo={aeronave ? `Editar aeronave ${aeronave.matricula}` : 'Nueva aeronave'}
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
        <div className={estilos.rejilla}>
          <CampoTexto
            etiqueta="Matrícula"
            autoComplete="off"
            autoCapitalize="characters"
            error={errors.matricula?.message}
            {...register('matricula')}
          />
          <CampoTexto etiqueta="Modelo" autoComplete="off" {...register('modelo')} />
          <CampoSeleccion
            etiqueta="Servicio cada"
            opciones={OPCIONES_INTERVALO}
            error={errors.intervalo?.message}
            {...register('intervalo')}
          />
          <CampoTexto
            etiqueta="Horas iniciales (H:MM)"
            autoComplete="off"
            placeholder="H:MM"
            ayuda="Ej. 1250:30"
            error={errors.horasIniciales?.message}
            {...register('horasIniciales')}
          />
          <CampoTexto
            etiqueta="Horas al último servicio (H:MM)"
            autoComplete="off"
            placeholder="H:MM"
            ayuda={
              totalActual === null
                ? 'Ej. 1250:30'
                : `Horas totales actuales: ${formatearDuracion(totalActual)}`
            }
            error={errors.servicioBase?.message}
            {...register('servicioBase')}
          />
        </div>
        <Casilla
          etiqueta="Activa"
          ayuda="Las aeronaves inactivas no se ofrecen al registrar chequeos y cursos."
          {...register('activa')}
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
