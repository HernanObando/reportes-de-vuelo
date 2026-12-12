import { useId } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  baseDesdeFaltan,
  faltanDesdeBase,
  horasTotalesMin,
  notaDeAjusteManual,
} from '@/domain/mantenimiento'
import {
  ERROR_DE_FORMATO_DE_TIEMPO,
  errorDeTiempo,
  formatearDuracion,
  minutosDeDuracion,
} from '@/domain/tiempos'
import { CLASES_DE_AERONAVE } from '@/domain/bitacora'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { useHoy } from '@/shared/hooks/useHoy'
import { Boton, CampoSeleccion, CampoTexto, CampoTiempo, Casilla, Dialogo } from '@/shared/ui'
import { useGuardarAeronave } from '../hooks/useMutacionesAeronaves'
import { useRegistrarServicio } from '../hooks/useMutacionesServicios'
import { useTieneServicios } from '../hooks/useServicios'
import type { Aeronave } from '../types'
import { OPCIONES_INTERVALO } from './formato'
import estilos from './mantenimiento.module.css'

/** Clase del avión en la bitácora: bimotor o monomotor (CHECK de aeronaves.clase). */
const OPCIONES_CLASE = [
  { valor: '', etiqueta: 'Sin indicar' },
  ...CLASES_DE_AERONAVE.map((c) => ({ valor: c, etiqueta: c })),
]

const errorDeHoras = (texto: string) =>
  errorDeTiempo(texto, 'duracion') ?? ERROR_DE_FORMATO_DE_TIEMPO

/** «Faltan» de una aeronave guardada, en H:MM; vacío si está vencida o no se puede calcular. */
function textoFaltan(aeronave: Aeronave | undefined, minutosVuelo: number): string {
  if (!aeronave) return ''
  const total = horasTotalesMin(aeronave, minutosVuelo)
  const faltan = faltanDesdeBase(total, aeronave.servicioBaseMin, aeronave.intervaloServicioMin)
  return faltan === null ? '' : formatearDuracion(faltan)
}

/** Horas totales y base de lo escrito en el formulario (null si algo no se puede leer). */
function totalYBase(v: Pick<ValoresAeronave, 'horasIniciales' | 'servicioBase'>, vuelo: number) {
  const iniciales = minutosDeDuracion(v.horasIniciales)
  const base = minutosDeDuracion(v.servicioBase)
  return {
    total: iniciales === null ? null : horasTotalesMin({ horasInicialesMin: iniciales }, vuelo),
    base,
  }
}

/**
 * Validación: matrícula, intervalo (CHECK de la tabla), horas en H:MM (ver
 * `minutosDeDuracion`) y horas al último servicio que no superen las horas totales de la aeronave
 * (si no, "desde el último servicio" quedaría negativo).
 */
function esquemaPara(minutosVuelo: number) {
  return z
    .object({
      matricula: z.string().trim(),
      modelo: z.string().trim(),
      marca: z.string().trim(),
      clase: z.string(),
      tipo: z.string().trim(),
      marcaMotor: z.string().trim(),
      hp: z.string().trim(),
      intervalo: z.string(),
      horasIniciales: z.string(),
      servicioBase: z.string(),
      faltan: z.string(),
      activa: z.boolean(),
    })
    .superRefine((v, ctx) => {
      const error = (path: string, message: string) =>
        ctx.addIssue({ code: 'custom', path: [path], message })
      if (v.matricula === '') error('matricula', 'Escribe la matrícula.')
      if (v.hp !== '' && !/^[1-9]\d{0,4}$/.test(v.hp)) {
        error('hp', 'Escribe los H.P. como un número entero, por ejemplo 350.')
      }
      if (!OPCIONES_INTERVALO.some((o) => o.valor !== '' && o.valor === v.intervalo)) {
        error('intervalo', 'Elige cada cuántas horas es el servicio.')
      }
      const iniciales = minutosDeDuracion(v.horasIniciales)
      const base = minutosDeDuracion(v.servicioBase)
      if (iniciales === null) error('horasIniciales', errorDeHoras(v.horasIniciales))
      if (base === null) error('servicioBase', errorDeHoras(v.servicioBase))
      if (iniciales !== null && base !== null) {
        const total = horasTotalesMin({ horasInicialesMin: iniciales }, minutosVuelo)
        if (base > total) {
          error(
            'servicioBase',
            `No pueden ser más que las horas totales de la aeronave (${formatearDuracion(total)}).`,
          )
        }
        // «Faltan para el próximo servicio»: 00:00 a intervalo, y la base que resulta no puede ser negativa.
        const faltan = v.faltan.trim() === '' ? undefined : minutosDeDuracion(v.faltan)
        const intervalo = Number(v.intervalo)
        if (faltan === null) error('faltan', errorDeHoras(v.faltan))
        else if (faltan !== undefined && intervalo > 0) {
          const r = baseDesdeFaltan(total, intervalo, faltan)
          if (!r.ok) error('faltan', r.error)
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
  const registrarServicio = useRegistrarServicio()
  const hoy = useHoy()
  const { avisar } = useAvisos()
  const minutosVuelo = aeronave?.minutosVuelo ?? 0
  // Con servicios registrados, la base la fija el servicio más reciente (trigger de la base).
  const servicios = useTieneServicios(aeronave?.id)
  // Si la consulta falla no se bloquea: el trigger de la base manda igual.
  const baseBloqueada = aeronave !== undefined && (servicios.isPending || servicios.data === true)
  const {
    control,
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<ValoresAeronave>({
    resolver: zodResolver(esquemaPara(minutosVuelo)),
    defaultValues: {
      matricula: aeronave?.matricula ?? '',
      modelo: aeronave?.modelo ?? '',
      marca: aeronave?.marca ?? '',
      clase: aeronave?.clase ?? '',
      tipo: aeronave?.tipo ?? '',
      marcaMotor: aeronave?.marcaMotor ?? '',
      hp: aeronave?.hp ? String(aeronave.hp) : '',
      intervalo: aeronave ? String(aeronave.intervaloServicioMin) : '',
      horasIniciales: formatearDuracion(aeronave?.horasInicialesMin ?? 0),
      servicioBase: formatearDuracion(aeronave?.servicioBaseMin ?? 0),
      faltan: textoFaltan(aeronave, minutosVuelo),
      activa: aeronave?.activa ?? true,
    },
  })

  /** Recalcula «Faltan» a partir de la base escrita (si cambia la base, las horas iniciales o el intervalo). */
  function actualizarFaltan() {
    const v = getValues()
    const { total, base } = totalYBase(v, minutosVuelo)
    const intervalo = Number(v.intervalo)
    const faltan =
      total === null || base === null || !(intervalo > 0)
        ? null
        : faltanDesdeBase(total, base, intervalo)
    setValue('faltan', faltan === null ? '' : formatearDuracion(faltan))
  }

  /** Con una aeronave sin servicios, escribir «Faltan» calcula la base (total − (intervalo − faltan)). */
  function actualizarBase(texto: string) {
    if (baseBloqueada) return
    const v = getValues()
    const { total } = totalYBase(v, minutosVuelo)
    const faltan = minutosDeDuracion(texto)
    const intervalo = Number(v.intervalo)
    if (texto.trim() === '' || total === null || faltan === null || !(intervalo > 0)) return
    const r = baseDesdeFaltan(total, intervalo, faltan)
    if (r.ok) setValue('servicioBase', formatearDuracion(r.baseMin))
  }

  const totalActual = aeronave ? horasTotalesMin(aeronave, minutosVuelo) : null

  const enviar = handleSubmit(async (v) => {
    try {
      await guardar.mutateAsync({
        id: aeronave?.id,
        datos: {
          matricula: v.matricula,
          modelo: v.modelo || null,
          marca: v.marca || null,
          clase: CLASES_DE_AERONAVE.find((c) => c === v.clase) ?? null,
          tipo: v.tipo || null,
          marcaMotor: v.marcaMotor || null,
          hp: v.hp === '' ? null : Number(v.hp),
          intervaloServicioMin: Number(v.intervalo),
          horasInicialesMin: minutosDeDuracion(v.horasIniciales) ?? 0,
          servicioBaseMin: minutosDeDuracion(v.servicioBase) ?? 0,
          activa: v.activa,
        },
      })
      // Con servicios registrados la base sale del más reciente: un «Faltan» distinto se registra como
      // servicio «Ajuste manual» de hoy, y el mismo trigger de la base recalcula la base.
      const faltan = v.faltan.trim() === '' ? null : minutosDeDuracion(v.faltan)
      const intervalo = Number(v.intervalo)
      if (aeronave && servicios.data === true && faltan !== null) {
        const r = baseDesdeFaltan(totalActual ?? 0, intervalo, faltan)
        if (r.ok && r.baseMin !== aeronave.servicioBaseMin) {
          try {
            await registrarServicio.mutateAsync({
              aeronaveId: aeronave.id,
              datos: {
                fecha: hoy,
                horasAeronaveMin: r.baseMin,
                notas: notaDeAjusteManual(faltan, intervalo),
                tipo: 'ajuste',
              },
              archivos: [],
            })
          } catch (error) {
            avisar(
              'error',
              `Se guardó la aeronave, pero no se pudo registrar el ajuste de servicio: ${
                error instanceof Error ? error.message : 'error desconocido'
              }`,
            )
            alCerrar()
            return
          }
        }
      }
      avisar('exito', aeronave ? 'Aeronave actualizada.' : 'Aeronave agregada.')
      alCerrar()
    } catch {
      // El error se muestra en el diálogo (guardar.error).
    }
  })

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
          <CampoTexto
            etiqueta="Marca"
            autoComplete="off"
            ayuda="Para la bitácora de pilotos. Ej. Piper"
            {...register('marca')}
          />
          <CampoSeleccion etiqueta="Clase" opciones={OPCIONES_CLASE} {...register('clase')} />
          <CampoTexto
            etiqueta="Tipo"
            autoComplete="off"
            autoCapitalize="characters"
            ayuda="Ej. PA31 o C208"
            {...register('tipo')}
          />
          <CampoTexto
            etiqueta="Motor"
            autoComplete="off"
            autoCapitalize="characters"
            ayuda="Ej. PT6A (opcional)"
            {...register('marcaMotor')}
          />
          <CampoTexto
            etiqueta="H.P."
            autoComplete="off"
            inputMode="numeric"
            ayuda="Opcional"
            error={errors.hp?.message}
            {...register('hp')}
          />
          <CampoSeleccion
            etiqueta="Servicio cada"
            opciones={OPCIONES_INTERVALO}
            error={errors.intervalo?.message}
            {...register('intervalo', { onChange: actualizarFaltan })}
          />
          <Controller
            control={control}
            name="horasIniciales"
            render={({ field }) => (
              <CampoTiempo
                {...field}
                onChange={(texto) => {
                  field.onChange(texto)
                  actualizarFaltan()
                }}
                tipo="duracion"
                etiqueta="Horas iniciales (HH:MM)"
                ayuda="Ej. 1250:30"
                error={errors.horasIniciales?.message}
              />
            )}
          />
          <Controller
            control={control}
            name="servicioBase"
            render={({ field }) => (
              <CampoTiempo
                {...field}
                onChange={(texto) => {
                  field.onChange(texto)
                  actualizarFaltan()
                }}
                tipo="duracion"
                etiqueta="Horas al último servicio (HH:MM)"
                readOnly={baseBloqueada}
                ayuda={
                  totalActual === null
                    ? 'Ej. 1250:30'
                    : baseBloqueada
                      ? servicios.isPending
                        ? 'Comprobando sus servicios…'
                        : 'Sale del último servicio registrado: se cambia desde «Servicios».'
                      : `Horas totales actuales: ${formatearDuracion(totalActual)}`
                }
                error={errors.servicioBase?.message}
              />
            )}
          />
          <Controller
            control={control}
            name="faltan"
            render={({ field }) => (
              <CampoTiempo
                {...field}
                onChange={(texto) => {
                  field.onChange(texto)
                  actualizarBase(texto)
                }}
                tipo="duracion"
                etiqueta="Faltan para el próximo servicio (HH:MM)"
                readOnly={servicios.isPending && aeronave !== undefined}
                ayuda={
                  baseBloqueada
                    ? 'Si lo cambias, se registra en «Servicios» un ajuste manual de hoy (la base sale del servicio más reciente).'
                    : 'Entre 00:00 y el intervalo. Se calcula con la base de servicio y al revés: escribirlo cambia «Horas al último servicio».'
                }
                error={errors.faltan?.message}
              />
            )}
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
