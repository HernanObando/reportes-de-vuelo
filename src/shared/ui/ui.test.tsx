import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { useAvisos } from '@/shared/hooks/useAvisos'
import {
  Boton,
  CampoSeleccion,
  CampoTexto,
  Cargando,
  Casilla,
  Dialogo,
  DialogoConfirmacion,
  EnlaceBoton,
  EstadoVacio,
  InsigniaAlerta,
  MensajeError,
  ProveedorAvisos,
  Tabla,
  Tarjeta,
} from '.'
import { DURACION_AVISO_MS } from './contextoAvisos'

describe('Boton', () => {
  it('es type="button" por defecto para no enviar formularios sin querer', () => {
    render(<Boton>Guardar</Boton>)
    expect(screen.getByRole('button', { name: 'Guardar' })).toHaveAttribute('type', 'button')
  })

  it('cargando: deshabilitado, aria-busy y texto de carga', () => {
    render(
      <Boton cargando textoCargando="Guardando…">
        Guardar
      </Boton>,
    )
    const boton = screen.getByRole('button', { name: 'Guardando…' })
    expect(boton).toBeDisabled()
    expect(boton).toHaveAttribute('aria-busy', 'true')
  })

  it('EnlaceBoton es un enlace (navegación), no un botón', () => {
    render(
      <MemoryRouter>
        <EnlaceBoton to="/direccion">Ir</EnlaceBoton>
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Ir' })).toHaveAttribute('href', '/direccion')
  })
})

describe('Campos', () => {
  it('CampoTexto asocia etiqueta, ayuda y error', () => {
    render(
      <CampoTexto etiqueta="Nombre" ayuda="Como en el documento." error="Escribe el nombre." />,
    )
    const campo = screen.getByLabelText('Nombre')
    expect(campo).toHaveAttribute('aria-invalid', 'true')
    expect(campo).toHaveAccessibleDescription('Como en el documento. Escribe el nombre.')
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe el nombre.')
  })

  it('CampoTexto sin error no marca aria-invalid', () => {
    render(<CampoTexto etiqueta="Fecha" type="date" />)
    expect(screen.getByLabelText('Fecha')).not.toHaveAttribute('aria-invalid')
  })

  it('CampoSeleccion muestra sus opciones con etiqueta', () => {
    render(
      <CampoSeleccion
        etiqueta="Cargo"
        opciones={[
          { valor: 'piloto', etiqueta: 'Piloto' },
          { valor: 'copiloto', etiqueta: 'Copiloto' },
        ]}
      />,
    )
    const lista = screen.getByLabelText('Cargo')
    expect(
      within(lista)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Piloto', 'Copiloto'])
  })

  it('Casilla es un checkbox con etiqueta', () => {
    render(<Casilla etiqueta="Activo" defaultChecked />)
    expect(screen.getByRole('checkbox', { name: 'Activo' })).toBeChecked()
  })
})

describe('Tarjeta y Tabla', () => {
  it('la tarjeta con título es una región con nombre', () => {
    render(<Tarjeta titulo="Alertas">contenido</Tarjeta>)
    expect(screen.getByRole('region', { name: 'Alertas' })).toHaveTextContent('contenido')
    expect(screen.getByRole('heading', { level: 2, name: 'Alertas' })).toBeInTheDocument()
  })

  it('la tabla está en una región desplazable con nombre y título oculto', () => {
    render(
      <Tabla etiqueta="Tripulantes">
        <tbody>
          <tr>
            <td>Ana</td>
          </tr>
        </tbody>
      </Tabla>,
    )
    const region = screen.getByRole('region', { name: 'Tripulantes' })
    expect(region).toHaveAttribute('tabindex', '0')
    expect(within(region).getByRole('table', { name: 'Tripulantes' })).toBeInTheDocument()
  })
})

describe('InsigniaAlerta', () => {
  it.each(['verde', 'ambar', 'rojo', 'neutro'] as const)(
    '%s: el estado se lee en el texto, no solo en el color',
    (nivel) => {
      render(<InsigniaAlerta nivel={nivel}>Venc. 2027-01-01 · vencido</InsigniaAlerta>)
      const insignia = screen.getByText('Venc. 2027-01-01 · vencido').closest('[data-nivel]')
      expect(insignia).toHaveAttribute('data-nivel', nivel)
    },
  )
})

describe('Estados', () => {
  it('Cargando es un role="status"', () => {
    render(<Cargando texto="Cargando tripulación…" />)
    expect(screen.getByRole('status')).toHaveTextContent('Cargando tripulación…')
  })

  it('EstadoVacio muestra el título y la acción', () => {
    render(<EstadoVacio titulo="Sin tripulantes." accion={<Boton>Nuevo</Boton>} />)
    expect(screen.getByText('Sin tripulantes.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Nuevo' })).toBeInTheDocument()
  })

  it('MensajeError es un role="alert" y permite reintentar', () => {
    const reintentar = vi.fn()
    render(<MensajeError mensaje="No hay conexión." alReintentar={reintentar} />)
    expect(screen.getByRole('alert')).toHaveTextContent('No hay conexión.')
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(reintentar).toHaveBeenCalledOnce()
  })
})

function DialogoDePrueba({ cerrable = true }: { cerrable?: boolean }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)}>
        Abrir
      </button>
      <Dialogo
        abierto={abierto}
        titulo="Agregar licencia"
        alCerrar={() => setAbierto(false)}
        cerrable={cerrable}
        pie={<Boton onClick={() => setAbierto(false)}>Listo</Boton>}
      >
        <CampoTexto etiqueta="Número" />
      </Dialogo>
    </>
  )
}

describe('Dialogo', () => {
  it('es modal, se nombra con su título y enfoca el primer campo', () => {
    render(<DialogoDePrueba />)
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }))
    const dialogo = screen.getByRole('dialog', { name: 'Agregar licencia' })
    expect(dialogo).toHaveAttribute('aria-modal', 'true')
    expect(screen.getByLabelText('Número')).toHaveFocus()
  })

  it('Escape cierra y devuelve el foco al botón que lo abrió', () => {
    render(<DialogoDePrueba />)
    const abrir = screen.getByRole('button', { name: 'Abrir' })
    abrir.focus()
    fireEvent.click(abrir)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(abrir).toHaveFocus()
  })

  it('Tab desde el último control vuelve al primero (foco atrapado)', () => {
    render(<DialogoDePrueba />)
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }))
    const ultimo = screen.getByRole('button', { name: 'Listo' })
    ultimo.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(screen.getByRole('button', { name: 'Cerrar' })).toHaveFocus()
  })

  it('no cerrable: Escape no cierra y el botón Cerrar está deshabilitado', () => {
    render(<DialogoDePrueba cerrable={false} />)
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeDisabled()
  })
})

describe('DialogoConfirmacion', () => {
  it('confirma o cancela sin usar confirm() del navegador', () => {
    const confirmar = vi.fn()
    const cancelar = vi.fn()
    const confirmNativo = vi.spyOn(window, 'confirm')
    render(
      <DialogoConfirmacion
        abierto
        titulo="Eliminar tripulante"
        textoConfirmar="Eliminar"
        peligroso
        alConfirmar={confirmar}
        alCancelar={cancelar}
      >
        ¿Eliminar a Ana?
      </DialogoConfirmacion>,
    )
    const dialogo = screen.getByRole('dialog', { name: 'Eliminar tripulante' })
    expect(dialogo).toHaveTextContent('¿Eliminar a Ana?')
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Eliminar' }))
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
    expect(confirmar).toHaveBeenCalledOnce()
    expect(cancelar).toHaveBeenCalledOnce()
    expect(confirmNativo).not.toHaveBeenCalled()
  })

  it('procesando: botones deshabilitados y "Procesando…"', () => {
    render(
      <DialogoConfirmacion
        abierto
        titulo="Eliminar"
        textoConfirmar="Eliminar"
        procesando
        alConfirmar={() => {}}
        alCancelar={() => {}}
      >
        ¿Seguro?
      </DialogoConfirmacion>,
    )
    expect(screen.getByRole('button', { name: 'Procesando…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
  })
})

function BotonesDeAviso() {
  const { avisar } = useAvisos()
  return (
    <>
      <Boton onClick={() => avisar('exito', 'Datos guardados.')}>Éxito</Boton>
      <Boton onClick={() => avisar('error', 'No hay conexión.')}>Error</Boton>
    </>
  )
}

describe('Avisos', () => {
  afterEach(() => vi.useRealTimers())

  it('el éxito es role="status", el error role="alert", y se cierran con el botón', () => {
    render(
      <ProveedorAvisos>
        <BotonesDeAviso />
      </ProveedorAvisos>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Éxito' }))
    fireEvent.click(screen.getByRole('button', { name: 'Error' }))
    expect(screen.getByRole('status')).toHaveTextContent('Datos guardados.')
    expect(screen.getByRole('alert')).toHaveTextContent('No hay conexión.')
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Cerrar aviso' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('desaparecen solos (el error dura más que el éxito)', () => {
    vi.useFakeTimers()
    render(
      <ProveedorAvisos>
        <BotonesDeAviso />
      </ProveedorAvisos>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Éxito' }))
    fireEvent.click(screen.getByRole('button', { name: 'Error' }))
    act(() => vi.advanceTimersByTime(DURACION_AVISO_MS.exito))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(DURACION_AVISO_MS.error - DURACION_AVISO_MS.exito))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('useAvisos fuera del proveedor avisa del error de uso', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<BotonesDeAviso />)).toThrow(/ProveedorAvisos/)
  })
})
