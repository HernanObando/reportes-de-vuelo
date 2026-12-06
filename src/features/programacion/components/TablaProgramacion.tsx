import { esDomingoOFestivo, festivosDelMes } from '@/domain/festivos'
import {
  calcularCumplida,
  diasVueloSinVueloReal,
  letraDelDia,
  MAX_ASIGNACIONES_CONSECUTIVAS,
  revisarProgramacion,
  type DiaProgramacion,
} from '@/domain/programacion'
import type { MesDeTripulante } from '../hooks/armarMes'
import type { Hoja } from '../types'
import { ASPECTO_ESTADO, ASPECTO_VACIO, etiquetaDe, textoDeDescanso } from './formato'
import estilos from './programacion.module.css'

interface TablaProgramacionProps {
  etiqueta: string
  anioMes: string
  hoja: Hoja
  meses: readonly MesDeTripulante[]
  /** "AAAA-MM-DD": los VUELO programados sin vuelo se señalan solo antes de hoy. */
  hoy: string
  /** Sin esto la tabla es de solo lectura. */
  alTocar?: (tripulanteId: string, dia: number, actual: DiaProgramacion) => void
}

/**
 * Tabla tripulantes × días del mes (`xv.prog` del prototipo). En la programada muestra lo
 * planeado; en la cumplida, lo calculado (ajuste > día con vuelo > programado). Al final de
 * cada fila, el resumen con las reglas en texto (no solo color). Los domingos y festivos de
 * Colombia van con el encabezado en rojo y lo dicen en texto (Fase 7.3).
 */
export function TablaProgramacion({
  etiqueta,
  anioMes,
  hoja,
  meses,
  hoy,
  alTocar,
}: TablaProgramacionProps) {
  const n = meses[0]?.programada.length ?? 0
  const dias = Array.from({ length: n }, (_, i) => i + 1)
  const festivos = new Map(
    festivosDelMes(anioMes).map((f) => [Number(f.fecha.slice(8)), f.nombre] as const),
  )
  return (
    // Región enfocable con desplazamiento horizontal (como Tabla de shared/ui, con casillas compactas).
    <div className={estilos.contenedor} role="region" aria-label={etiqueta} tabIndex={0}>
      <table className={estilos.rejilla}>
        <caption className="solo-lector">{etiqueta}</caption>
        <thead>
          <tr>
            <th scope="col" className={estilos.nombre}>
              Tripulante
            </th>
            {dias.map((d) => {
              const letra = letraDelDia(anioMes, d)
              const festivo = festivos.get(d)
              // Varios festivos pueden caer el mismo día: se nombra el primero de la lista.
              const fecha = `${anioMes}-${String(d).padStart(2, '0')}`
              const nota = festivo
                ? `festivo: ${festivo}`
                : esDomingoOFestivo(fecha)
                  ? 'domingo'
                  : null
              return (
                <th
                  key={d}
                  scope="col"
                  className={nota ? estilos.domingoOFestivo : undefined}
                  data-festivo={festivo ? 'true' : undefined}
                >
                  <abbr title={nota ? `Día ${d}, ${nota}` : `Día ${d}`}>{letra}</abbr>
                  <br />
                  {d}
                  {nota && <span className="solo-lector">, {nota}</span>}
                </th>
              )
            })}
            <th scope="col">{hoja === 'cumplida' ? 'Resumen' : 'Descanso y consecutivas'}</th>
          </tr>
        </thead>
        <tbody>
          {meses.map((m) => (
            <FilaTripulante
              key={m.tripulante.id}
              mes={m}
              anioMes={anioMes}
              hoja={hoja}
              hoy={hoy}
              alTocar={alTocar}
            />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function FilaTripulante({
  mes,
  anioMes,
  hoja,
  hoy,
  alTocar,
}: {
  mes: MesDeTripulante
  anioMes: string
  hoja: Hoja
  hoy: string
  alTocar?: (tripulanteId: string, dia: number, actual: DiaProgramacion) => void
}) {
  const { tripulante, programada, ajustes, diasConVuelo } = mes
  const cumplida = hoja === 'cumplida' ? calcularCumplida(programada, diasConVuelo, ajustes) : null
  const dias = cumplida ? cumplida.dias : programada
  const revision = revisarProgramacion(dias)
  const ajustados = new Set(cumplida?.diasAjustados ?? [])
  const conVueloCambiados = new Set(cumplida?.diasConVueloCambiados ?? [])
  const sinVuelo =
    hoja === 'programada' ? diasVueloSinVueloReal(programada, diasConVuelo, anioMes, hoy) : []
  const sinVueloSet = new Set(sinVuelo)
  const { descanso, maximoConsecutivas } = revision
  const consecutivasOk = maximoConsecutivas <= MAX_ASIGNACIONES_CONSECUTIVAS

  return (
    <tr>
      <th scope="row" className={estilos.nombre}>
        {tripulante.nombre}
      </th>
      {dias.map((estado, i) => {
        const dia = i + 1
        const aspecto = estado ? ASPECTO_ESTADO[estado] : ASPECTO_VACIO
        const letra = estado ? ASPECTO_ESTADO[estado].letra : ''
        const marcaVuelo = conVueloCambiados.has(dia)
        const marcaSinVuelo = sinVueloSet.has(dia)
        const notas = [
          ajustados.has(dia) ? 'ajustado' : null,
          marcaVuelo ? 'hay vuelo reportado este día' : null,
          marcaSinVuelo ? 'VUELO programado sin vuelo registrado' : null,
        ].filter(Boolean)
        const descripcion = `${tripulante.nombre}, día ${dia}: ${etiquetaDe(estado)}${
          notas.length ? ` (${notas.join('; ')})` : ''
        }`
        const contenido = (
          <>
            {letra}
            {marcaVuelo ? '!' : ''}
            {marcaSinVuelo ? '?' : ''}
          </>
        )
        const props = {
          className: estilos.casilla,
          style: { background: aspecto.fondo, color: aspecto.texto },
          title: descripcion,
          'data-estado': estado ?? 'vacio',
          'data-ajustado': ajustados.has(dia) ? 'true' : undefined,
          'data-sin-vuelo': marcaSinVuelo ? 'true' : undefined,
        }
        return (
          <td key={dia}>
            {alTocar ? (
              <button
                type="button"
                {...props}
                aria-label={descripcion}
                onClick={() =>
                  alTocar(tripulante.id, dia, hoja === 'cumplida' ? ajustes[i] : programada[i])
                }
              >
                {contenido}
              </button>
            ) : (
              <span {...props} role="img" aria-label={descripcion}>
                {contenido}
              </span>
            )}
          </td>
        )
      })}
      <td className={estilos.resumen}>
        {cumplida && (
          <div>
            VUELO: {cumplida.diasVueloCumplida} cumplidos / {cumplida.diasVueloProgramada}{' '}
            programados · {cumplida.cambios} {cumplida.cambios === 1 ? 'cambio' : 'cambios'}
          </div>
        )}
        {/* En la cumplida solo se avisa si el descanso quedó por debajo del mínimo. */}
        {(hoja === 'programada' || !descanso.cumple) && (
          <div className={descanso.cumple ? estilos.cumple : estilos.noCumple}>
            {textoDeDescanso(descanso)}
          </div>
        )}
        <div className={consecutivasOk ? estilos.cumple : estilos.noCumple}>
          {consecutivasOk ? '✔' : '✖'} Máximo seguidos: {maximoConsecutivas}
          {consecutivasOk ? '' : ` (más de ${MAX_ASIGNACIONES_CONSECUTIVAS})`}
        </div>
        {sinVuelo.length > 0 && (
          <div className={estilos.noCumple}>
            VUELO sin vuelo registrado: {sinVuelo.length === 1 ? 'día' : 'días'}{' '}
            {sinVuelo.join(', ')}
          </div>
        )}
      </td>
    </tr>
  )
}
