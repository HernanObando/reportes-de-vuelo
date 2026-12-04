import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ContextoAvisos, DURACION_AVISO_MS, type Aviso, type TipoAviso } from './contextoAvisos'
import estilos from './Avisos.module.css'

/** Avisos breves (toast) de toda la aplicación. Ver useAvisos. */
export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const siguienteId = useRef(1)
  const temporizadores = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const quitar = useCallback((id: number) => {
    setAvisos((actuales) => actuales.filter((a) => a.id !== id))
    const t = temporizadores.current.get(id)
    if (t) clearTimeout(t)
    temporizadores.current.delete(id)
  }, [])

  const avisar = useCallback(
    (tipo: TipoAviso, mensaje: string) => {
      const id = siguienteId.current++
      setAvisos((actuales) => [...actuales, { id, tipo, mensaje }])
      temporizadores.current.set(
        id,
        setTimeout(() => quitar(id), DURACION_AVISO_MS[tipo]),
      )
    },
    [quitar],
  )

  useEffect(() => {
    const mapa = temporizadores.current
    return () => {
      for (const t of mapa.values()) clearTimeout(t)
      mapa.clear()
    }
  }, [])

  const valor = useMemo(() => ({ avisar }), [avisar])

  return (
    <ContextoAvisos.Provider value={valor}>
      {children}
      <div className={estilos.zona} aria-live="polite">
        {avisos.map((a) => (
          <div
            key={a.id}
            className={`${estilos.aviso} ${estilos[a.tipo]}`}
            role={a.tipo === 'error' ? 'alert' : 'status'}
          >
            <span>{a.mensaje}</span>
            <button
              type="button"
              className={estilos.cerrar}
              aria-label="Cerrar aviso"
              onClick={() => quitar(a.id)}
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </ContextoAvisos.Provider>
  )
}
