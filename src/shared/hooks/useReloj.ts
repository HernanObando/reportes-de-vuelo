import { useEffect, useState } from 'react'
import { relojDeVuelo, type RelojDeVuelo } from '@/domain/tiempos'

/**
 * Fecha y hora de Colombia y hora UTC, al día (24 h). Se revisa cada segundo para cambiar justo al
 * empezar cada minuto, pero solo se vuelve a dibujar cuando el texto cambia (una vez por minuto):
 * el costo es una comparación por segundo.
 */
export function useReloj(): RelojDeVuelo {
  const [reloj, setReloj] = useState(() => relojDeVuelo(new Date()))
  useEffect(() => {
    const id = setInterval(() => {
      const nuevo = relojDeVuelo(new Date())
      setReloj((actual) =>
        actual.horaLocal === nuevo.horaLocal &&
        actual.horaUtc === nuevo.horaUtc &&
        actual.fechaLocal === nuevo.fechaLocal &&
        actual.fechaUtc === nuevo.fechaUtc
          ? actual
          : nuevo,
      )
    }, 1000)
    return () => clearInterval(id)
  }, [])
  return reloj
}
