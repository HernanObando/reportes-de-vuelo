import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { Boton, CampoTexto, Dialogo } from '@/shared/ui'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { useConfirmarContrasena } from '../hooks/useConfirmarContrasena'
import estilos from './contrasena.module.css'

interface DialogoContrasenaProps {
  abierto: boolean
  titulo: string
  /** Qué se va a hacer con la contraseña (por ejemplo, «Se generará el PDF con tu firma»). */
  children?: ReactNode
  textoConfirmar: string
  /**
   * La acción que exige la contraseña. Se llama solo si la contraseña es correcta; si lanza un
   * error, se muestra en el diálogo y no se cierra.
   */
  alConfirmar: () => Promise<void>
  alCerrar: () => void
}

/**
 * Pide otra vez la contraseña de la cuenta antes de una acción delicada (Fase 9.3c, ADR-0022):
 * la verifica Supabase Auth. Si no es correcta avisa «Contraseña incorrecta» y no hace nada.
 */
export function DialogoContrasena({
  abierto,
  titulo,
  children,
  textoConfirmar,
  alConfirmar,
  alCerrar,
}: DialogoContrasenaProps) {
  const [contrasena, setContrasena] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [procesando, setProcesando] = useState(false)
  const confirmar = useConfirmarContrasena()
  const idFormulario = useId()

  const cerrar = () => {
    setContrasena('')
    setError(null)
    alCerrar()
  }

  const enviar = async (evento: FormEvent) => {
    evento.preventDefault()
    if (!contrasena) {
      setError('Escribe tu contraseña.')
      return
    }
    setError(null)
    setProcesando(true)
    try {
      await confirmar.mutateAsync(contrasena)
      setContrasena('')
      await alConfirmar()
      setProcesando(false)
      cerrar()
    } catch (e) {
      setProcesando(false)
      setError(mensajeDeError(e))
    }
  }

  return (
    <Dialogo
      abierto={abierto}
      titulo={titulo}
      alCerrar={cerrar}
      cerrable={!procesando}
      pie={
        <>
          <Boton variante="secundario" onClick={cerrar} disabled={procesando}>
            Cancelar
          </Boton>
          <Boton
            type="submit"
            form={idFormulario}
            cargando={procesando}
            textoCargando="Procesando…"
          >
            {textoConfirmar}
          </Boton>
        </>
      }
    >
      <form id={idFormulario} onSubmit={(e) => void enviar(e)} noValidate>
        {children}
        <CampoTexto
          etiqueta="Tu contraseña"
          type="password"
          autoComplete="current-password"
          value={contrasena}
          onChange={(e) => setContrasena(e.target.value)}
          disabled={procesando}
        />
        {error && (
          <p className={estilos.error} role="alert">
            {error}
          </p>
        )}
      </form>
    </Dialogo>
  )
}
