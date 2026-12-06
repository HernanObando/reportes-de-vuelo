import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import JSZip from 'jszip'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { ProveedorAvisos } from '@/shared/ui'
import { controlSimulado, errorPostgrest } from '@/test/supabaseSimulado'
import { ImportarExcelPage } from './ImportarExcelPage'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const ESPERA = { timeout: 5000 }
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

type Celdas = Record<string, string | number>

/** Libro de Excel mínimo: una hoja por entrada, con las celdas indicadas ("A1": valor). */
async function libro(hojas: Record<string, Celdas>): Promise<Uint8Array> {
  const zip = new JSZip()
  const nombres = Object.keys(hojas)
  zip.file(
    'xl/workbook.xml',
    `<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>${nombres
      .map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join('')}</sheets></workbook>`,
  )
  zip.file(
    'xl/_rels/workbook.xml.rels',
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${nombres
      .map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`)
      .join('')}</Relationships>`,
  )
  nombres.forEach((nombre, i) => {
    const porFila = new Map<number, string[]>()
    for (const [ref, valor] of Object.entries(hojas[nombre])) {
      const fila = Number(/\d+/.exec(ref)![0])
      const xml =
        typeof valor === 'number'
          ? `<c r="${ref}"><v>${valor}</v></c>`
          : `<c r="${ref}" t="inlineStr"><is><t>${valor}</t></is></c>`
      porFila.set(fila, [...(porFila.get(fila) ?? []), xml])
    }
    const filas = [...porFila.entries()]
      .sort(([a], [b]) => a - b)
      .map(([n, celdas]) => `<row r="${n}">${celdas.join('')}</row>`)
    zip.file(
      `xl/worksheets/sheet${i + 1}.xml`,
      `<worksheet xmlns="${NS}"><sheetData>${filas.join('')}</sheetData></worksheet>`,
    )
  })
  return zip.generateAsync({ type: 'uint8array' })
}

const ENCABEZADO: Celdas = {
  A11: 'Vuelo',
  B11: 'Hoja N°',
  C11: 'Fecha',
  D11: 'Mes',
  E11: 'Equipo',
  F11: 'Matricula',
}

/** Una fila de vuelo en la hoja de control (fila `n`). */
const vuelo = (
  n: number,
  c: { piloto: string; matricula?: string; copiloto?: string },
): Celdas => ({
  [`A${n}`]: n - 11,
  [`B${n}`]: 180 + n,
  [`C${n}`]: 46360,
  [`F${n}`]: c.matricula ?? 'HK900',
  [`G${n}`]: 'SKBO',
  [`H${n}`]: 'SKAR',
  [`K${n}`]: 0.0722222222222222,
  [`O${n}`]: c.piloto,
  ...(c.copiloto ? { [`P${n}`]: c.copiloto } : {}),
})

/** Archivo de prueba con problemas a propósito: HK1234 no existe y ZOE REY no está en la base. */
const controlConProblemas = async (): Promise<Uint8Array> =>
  libro({
    'B200 HK900': {
      ...ENCABEZADO,
      ...vuelo(12, { piloto: 'Capt. PRUEBA Piloto', copiloto: 'Capt. PRUEBA Copiloto' }),
      ...vuelo(13, { piloto: 'Capt. ZOE REY' }),
      ...vuelo(14, { piloto: 'Capt. PRUEBA Piloto', matricula: 'HK1234' }),
    },
    'Resumen Vuelos': { ...ENCABEZADO, ...vuelo(12, { piloto: 'Capt. PRUEBA Piloto' }) },
  })

const archivoFalso = (nombre: string, bytes: Uint8Array): File =>
  ({
    name: nombre,
    size: bytes.length,
    arrayBuffer: async () => bytes.slice().buffer,
  }) as unknown as File

function renderizar() {
  const router = createMemoryRouter([{ path: '/', element: <ImportarExcelPage /> }], {
    initialEntries: ['/'],
  })
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={cliente}>
      <ProveedorAvisos>
        <RouterProvider router={router} />
      </ProveedorAvisos>
    </QueryClientProvider>,
  )
}

/** Elige un archivo en el selector de la página. */
async function subir(nombre: string, bytes: Uint8Array) {
  const entrada = await screen.findByLabelText('Libro de Excel (.xlsx)')
  fireEvent.change(entrada, { target: { files: [archivoFalso(nombre, bytes)] } })
}

const indicador = (titulo: string) =>
  within(screen.getByText(titulo, { selector: 'dt' }).parentElement as HTMLElement).getByText(/^\d/)
    .textContent

beforeEach(() => {
  controlSimulado.reiniciar()
  controlSimulado.sembrar('aeronaves', [{ id: 'a1', matricula: 'HK900' }])
  controlSimulado.sembrar('tripulantes', [
    { id: 'p1', nombre: 'PRUEBA Piloto' },
    { id: 'p2', nombre: 'PRUEBA Copiloto' },
  ])
  controlSimulado.sembrar('aeropuertos', [{ codigo_oaci: 'SKBO' }, { codigo_oaci: 'SKAR' }])
})

describe('ImportarExcelPage', () => {
  it('paso 1: pide el archivo y muestra el registro vacío', async () => {
    renderizar()
    expect(await screen.findByLabelText('Libro de Excel (.xlsx)')).toBeInTheDocument()
    expect(
      await screen.findByText('Todavía no se ha importado ningún archivo.', {}, ESPERA),
    ).toBeInTheDocument()
  })

  it('un archivo que no es .xlsx o no se reconoce se explica sin cargar nada', async () => {
    renderizar()
    await subir('datos.csv', new Uint8Array(1))
    expect(
      await screen.findByText('El archivo debe ser un libro de Excel (.xlsx).', {}, ESPERA),
    ).toBeInTheDocument()

    await subir('otro.xlsx', await libro({ Hoja1: { A1: 'hola' } }))
    expect(await screen.findByText(/No se reconoce el archivo/, {}, ESPERA)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Elegir otro archivo/ })).toBeInTheDocument()
    expect(controlSimulado.filas('importaciones')).toEqual([])
  })

  it('paso 2: vista previa con contadores, problemas, aeronave faltante y tripulantes sin coincidencia', async () => {
    renderizar()
    await subir('control.xlsx', await controlConProblemas())
    await screen.findByText(/2\. Vista previa/, {}, ESPERA)
    expect(indicador('Filas leídas')).toBe('3')
    expect(indicador('Se cargarán')).toBe('1')
    expect(indicador('Con problemas')).toBe('2')
    // La hoja «Resumen Vuelos» no se lee (repite los vuelos de las hojas de aeronave).
    expect(
      within(screen.getByRole('table', { name: 'Hojas del archivo' })).getByText(
        /no trae la matrícula/,
      ),
    ).toBeInTheDocument()
    expect(screen.getByText(/La importación nunca crea aeronaves/)).toHaveTextContent(
      'HK1234 (1 filas)',
    )

    // Lista de problemas por fila.
    const problemas = screen.getByRole('table', { name: 'Filas del archivo' })
    expect(within(problemas).getByText(/La aeronave HK1234 no está registrada/)).toBeInTheDocument()
    expect(
      within(problemas).getByText(/Falta resolver al tripulante «Capt. ZOE REY»/),
    ).toBeInTheDocument()

    // El tripulante desconocido se resuelve con un selector (sin decidir por defecto).
    const selector = screen.getByRole('combobox', { name: 'Qué hacer con Capt. ZOE REY' })
    expect(selector).toHaveValue('')
    fireEvent.change(selector, { target: { value: 'crear' } })
    await waitFor(() => expect(indicador('Se cargarán')).toBe('2'))
    expect(indicador('Con problemas')).toBe('1')
  })

  it('confirmar carga todo en una transacción y deja el resumen', async () => {
    controlSimulado.definirFuncion('importar_libro', () => 'imp-1')
    renderizar()
    await subir('control.xlsx', await controlConProblemas())
    await screen.findByText(/2\. Vista previa/, {}, ESPERA)
    fireEvent.change(screen.getByRole('combobox', { name: 'Qué hacer con Capt. ZOE REY' }), {
      target: { value: 'crear' },
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar y cargar 2 filas' }))
    const dialogo = await screen.findByRole('dialog', { name: 'Confirmar la importación' })
    expect(dialogo).toHaveTextContent(
      'Se cargarán 2 filas de control.xlsx y se crearán 1 tripulantes nuevos',
    )
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Cargar' }))

    expect(await screen.findByText(/Se importó/, {}, ESPERA)).toHaveTextContent(
      'Se importó control.xlsx: 2 filas cargadas y 1 tripulante nuevo',
    )
    const { supabaseSimulado } = await import('@/test/supabaseSimulado')
    const [nombre, argumentos] = vi.mocked(supabaseSimulado.rpc).mock.calls[0] as [
      string,
      {
        p: {
          tipo: string
          vuelos: { piloto_id: string | null; piloto_clave: string | null }[]
          tripulantes_nuevos: unknown[]
        }
      },
    ]
    expect(nombre).toBe('importar_libro')
    expect(argumentos.p.tipo).toBe('control')
    expect(argumentos.p.vuelos.map((v) => [v.piloto_id, v.piloto_clave])).toEqual([
      ['p1', null],
      [null, 'ZOE REY'],
    ])
    expect(argumentos.p.tripulantes_nuevos).toEqual([
      { clave: 'ZOE REY', nombre: 'ZOE REY', cargo: 'piloto' },
    ])
    expect(screen.getByRole('button', { name: 'Importar otro archivo' })).toBeInTheDocument()
  })

  it('si la base rechaza la carga, no se cargó nada y se explica', async () => {
    controlSimulado.fallarFuncion('importar_libro', errorPostgrest('42501'))
    renderizar()
    await subir('control.xlsx', await controlConProblemas())
    await screen.findByText(/2\. Vista previa/, {}, ESPERA)
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar y cargar 1 filas' }))
    fireEvent.click(
      within(await screen.findByRole('dialog', { name: 'Confirmar la importación' })).getByRole(
        'button',
        { name: 'Cargar' },
      ),
    )
    const alerta = await screen.findByText('No se cargó nada', {}, ESPERA)
    expect(alerta.closest('[role="alert"]')).toHaveTextContent(
      'No tienes permiso para hacer esta acción.',
    )
    expect(screen.queryByText(/Se importó/)).not.toBeInTheDocument()
  })

  it('sin nada que cargar el botón de confirmar está desactivado', async () => {
    renderizar()
    await subir(
      'control.xlsx',
      await libro({ 'B200 HK900': { ...ENCABEZADO, ...vuelo(12, { piloto: 'Capt. ZOE REY' }) } }),
    )
    await screen.findByText(/2\. Vista previa/, {}, ESPERA)
    expect(screen.getByRole('button', { name: 'Confirmar y cargar 0 filas' })).toBeDisabled()
  })

  it('PROGRAMACIÓN: muestra la casilla de sobrescribir y los conflictos con lo que ya hay', async () => {
    controlSimulado.sembrar('programacion_dias', [
      {
        tripulante_id: 'p1',
        fecha: '2026-12-01',
        estado_programado: 'libre',
        estado_cumplido: null,
      },
    ])
    const hoja: Celdas = {
      H1: 'PROGRAMACION PILOTOS DICIEMBRE 2026',
      B9: 46357,
      A10: 'Capt. PRUEBA Piloto',
      B10: 'V',
      C10: 'L',
    }
    renderizar()
    await subir('programacion.xlsx', await libro({ DIC: hoja }))
    await screen.findByText(/2\. Vista previa/, {}, ESPERA)
    expect(indicador('Se cargarán')).toBe('1')
    expect(indicador('En conflicto')).toBe('1')
    const casilla = screen.getByRole('checkbox', {
      name: /Sobrescribir lo que ya tiene otro estado/,
    })
    expect(casilla).not.toBeChecked()
    fireEvent.click(casilla)
    await waitFor(() => expect(indicador('Se actualizarán')).toBe('1'))
    expect(indicador('En conflicto')).toBe('0')
  })

  it('el filtro cambia la lista de filas y «Cancelar» vuelve al paso 1', async () => {
    renderizar()
    await subir('control.xlsx', await controlConProblemas())
    await screen.findByText(/2\. Vista previa/, {}, ESPERA)
    fireEvent.change(screen.getByRole('combobox', { name: 'Mostrar' }), {
      target: { value: 'cargar' },
    })
    const tabla = screen.getByRole('table', { name: 'Filas del archivo' })
    expect(within(tabla).getAllByRole('row')).toHaveLength(2)
    fireEvent.change(screen.getByRole('combobox', { name: 'Mostrar' }), {
      target: { value: 'duplicados' },
    })
    expect(screen.getByText('No hay filas en esta lista.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(await screen.findByLabelText('Libro de Excel (.xlsx)')).toBeInTheDocument()
  })

  describe('registro de importaciones', () => {
    beforeEach(() => {
      controlSimulado.sembrar('perfiles', [{ id: 'u1', nombre: 'Darío Obando' }])
      controlSimulado.sembrar('importaciones', [
        {
          id: 'i1',
          archivo: 'vieja.xlsx',
          tipo: 'horas',
          estado: 'aplicada',
          resumen: { creados: { horas: 4 } },
          created_at: '2026-12-01T10:00:00Z',
          created_by: 'u1',
          deshecha_en: null,
          deshecha_por: null,
        },
        {
          id: 'i2',
          archivo: 'nueva.xlsx',
          tipo: 'control',
          estado: 'aplicada',
          resumen: { creados: { vuelos: 12, tripulantes: 1 } },
          created_at: '2026-12-05T10:00:00Z',
          created_by: 'u1',
          deshecha_en: null,
          deshecha_por: null,
        },
        {
          id: 'i0',
          archivo: 'antigua.xlsx',
          tipo: 'programacion',
          estado: 'deshecha',
          resumen: {},
          created_at: '2026-11-01T10:00:00Z',
          created_by: 'u1',
          deshecha_en: '2026-11-02T10:00:00Z',
          deshecha_por: null,
        },
      ])
    })

    it('lista las importaciones y ofrece deshacer solo la última aplicada', async () => {
      renderizar()
      const tabla = await screen.findByRole('table', { name: 'Importaciones anteriores' }, ESPERA)
      const filas = within(tabla).getAllByRole('row').slice(1)
      expect(filas.map((f) => f.querySelectorAll('td')[0].textContent)).toEqual([
        'nueva.xlsx',
        'vieja.xlsx',
        'antigua.xlsx',
      ])
      expect(filas[0]).toHaveTextContent('12 vuelos, 1 tripulantes nuevos')
      expect(filas[2]).toHaveTextContent('nada')
      expect(filas[0]).toHaveTextContent('Darío Obando')
      expect(filas[2]).toHaveTextContent('Deshecha el')
      expect(within(tabla).getAllByRole('button', { name: /Deshacer/ })).toHaveLength(1)
      expect(
        within(filas[0]).getByRole('button', { name: 'Deshacer la importación de nueva.xlsx' }),
      ).toBeInTheDocument()
    })

    it('deshacer pide confirmación y llama a la función de la base', async () => {
      controlSimulado.definirFuncion('deshacer_importacion', () => null)
      renderizar()
      fireEvent.click(
        await screen.findByRole(
          'button',
          { name: 'Deshacer la importación de nueva.xlsx' },
          ESPERA,
        ),
      )
      const dialogo = await screen.findByRole('dialog', { name: 'Deshacer la importación' })
      expect(dialogo).toHaveTextContent('12 vuelos, 1 tripulantes nuevos')
      fireEvent.click(within(dialogo).getByRole('button', { name: 'Deshacer importación' }))
      expect(
        await screen.findByText('Se deshizo la importación de nueva.xlsx.', {}, ESPERA),
      ).toBeInTheDocument()
      const { supabaseSimulado } = await import('@/test/supabaseSimulado')
      expect(supabaseSimulado.rpc).toHaveBeenCalledWith('deshacer_importacion', { p_id: 'i2' })
    })

    it('si la base no deja deshacer, muestra su mensaje', async () => {
      controlSimulado.fallarFuncion(
        'deshacer_importacion',
        errorPostgrest(
          'P0001',
          'No se puede deshacer: lo importado ya tiene otros datos que dependen de él.',
        ),
      )
      renderizar()
      fireEvent.click(
        await screen.findByRole(
          'button',
          { name: 'Deshacer la importación de nueva.xlsx' },
          ESPERA,
        ),
      )
      fireEvent.click(
        within(await screen.findByRole('dialog', { name: 'Deshacer la importación' })).getByRole(
          'button',
          {
            name: 'Deshacer importación',
          },
        ),
      )
      expect(
        await screen.findByText(
          /No se puede deshacer: lo importado ya tiene otros datos/,
          {},
          ESPERA,
        ),
      ).toBeInTheDocument()
    })

    it('si el registro no carga, ofrece reintentar', async () => {
      controlSimulado.fallar('importaciones', 'select', errorPostgrest('42501'))
      renderizar()
      expect(
        await screen.findByText('No se pudo cargar el registro', {}, ESPERA),
      ).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
      expect(
        await screen.findByRole('table', { name: 'Importaciones anteriores' }, ESPERA),
      ).toBeInTheDocument()
    })
  })
})
