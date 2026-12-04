import { useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ProveedorSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient())
  return (
    <QueryClientProvider client={queryClient}>
      <ProveedorAvisos>
        <ProveedorSesion>{children}</ProveedorSesion>
      </ProveedorAvisos>
    </QueryClientProvider>
  )
}
