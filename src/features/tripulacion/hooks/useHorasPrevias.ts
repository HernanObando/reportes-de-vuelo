import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { HorasPrevias } from '@/domain/bitacora'
import { consultarHorasPrevias, guardarHorasPrevias } from '../services/horasPreviasService'
import { CLAVES } from './claves'

/** Horas de la última bitácora en papel del tripulante (hasta su fecha), o null. */
export function useHorasPrevias(tripulanteId: string | null | undefined) {
  return useQuery({
    queryKey: CLAVES.horasPrevias(tripulanteId ?? ''),
    queryFn: () => consultarHorasPrevias(tripulanteId as string),
    enabled: Boolean(tripulanteId),
  })
}

/** Guarda las horas de la última bitácora (director y admin) y recarga las de ese tripulante. */
export function useGuardarHorasPrevias() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ tripulanteId, previas }: { tripulanteId: string; previas: HorasPrevias }) =>
      guardarHorasPrevias(tripulanteId, previas),
    onSuccess: (_, { tripulanteId }) =>
      queryClient.invalidateQueries({ queryKey: CLAVES.horasPrevias(tripulanteId) }),
  })
}
