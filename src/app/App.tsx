import { RouterProvider } from 'react-router-dom'
import { LimiteDeErrores } from './ErroresDeApp'
import { Providers } from './Providers'
import { router } from './router'

export function App() {
  return (
    <LimiteDeErrores>
      <Providers>
        <RouterProvider router={router} />
      </Providers>
    </LimiteDeErrores>
  )
}
