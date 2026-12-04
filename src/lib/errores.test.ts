import {
  aErrorDeDatos,
  ErrorDeDatos,
  exigirFila,
  MENSAJE_POR_MOTIVO,
  motivoDeError,
} from './errores'

const postgrest = (code: string) => ({ code, message: 'x', details: null, hint: null })
const storage = (status: number) => ({
  name: 'StorageApiError',
  message: 'x',
  status,
  statusCode: String(status),
})

describe('motivoDeError', () => {
  it.each([
    ['42501', 'sin_permiso'],
    ['23503', 'relacionado'],
    ['23505', 'duplicado'],
    ['23514', 'datos_invalidos'],
    ['23502', 'datos_invalidos'],
    ['22P02', 'datos_invalidos'],
    ['22003', 'datos_invalidos'],
    ['22007', 'datos_invalidos'],
    ['PGRST116', 'no_encontrado'],
    ['XX000', 'desconocido'],
  ])('PostgREST %s → %s', (code, motivo) => {
    expect(motivoDeError(postgrest(code))).toBe(motivo)
  })

  it('PostgREST sin conexión (code vacío, "TypeError: Failed to fetch") → sin_conexion', () => {
    expect(motivoDeError({ code: '', message: 'TypeError: Failed to fetch' })).toBe('sin_conexion')
  })

  it.each([
    [400, 'datos_invalidos'],
    [401, 'sin_permiso'],
    [403, 'sin_permiso'],
    [404, 'no_encontrado'],
    [409, 'duplicado'],
    [413, 'archivo_grande'],
    [415, 'tipo_no_permitido'],
    [500, 'desconocido'],
  ])('Storage %d → %s', (status, motivo) => {
    expect(motivoDeError(storage(status))).toBe(motivo)
  })

  it('Storage con solo statusCode en texto', () => {
    expect(motivoDeError({ name: 'StorageApiError', message: 'x', statusCode: '403' })).toBe(
      'sin_permiso',
    )
  })

  // supabase/storage responde con HTTP 400 y el código real en el statusCode del cuerpo.
  it.each([
    ['413', 'archivo_grande'],
    ['415', 'tipo_no_permitido'],
    ['404', 'no_encontrado'],
  ])('Storage HTTP 400 con statusCode %s en el cuerpo → %s', (statusCode, motivo) => {
    expect(motivoDeError({ name: 'StorageApiError', message: 'x', status: 400, statusCode })).toBe(
      motivo,
    )
  })

  it('Storage con un code en texto en vez de statusCode: usa el estado HTTP', () => {
    expect(
      motivoDeError({
        name: 'StorageApiError',
        message: 'x',
        status: 400,
        statusCode: 'InvalidKey',
      }),
    ).toBe('datos_invalidos')
  })

  it('Storage sin respuesta del servidor → sin_conexion', () => {
    expect(
      motivoDeError({ name: 'StorageUnknownError', message: 'x', statusCode: undefined }),
    ).toBe('sin_conexion')
  })

  it('fetch rechazado → sin_conexion', () => {
    expect(motivoDeError(new TypeError('Failed to fetch'))).toBe('sin_conexion')
  })

  it('otros valores → desconocido', () => {
    expect(motivoDeError(null)).toBe('desconocido')
    expect(motivoDeError('texto')).toBe('desconocido')
    expect(motivoDeError(new Error('otro'))).toBe('desconocido')
  })
})

describe('aErrorDeDatos', () => {
  it('usa el mensaje en español del motivo y conserva el error original', () => {
    const original = postgrest('42501')
    const error = aErrorDeDatos(original)
    expect(error).toBeInstanceOf(ErrorDeDatos)
    expect(error.motivo).toBe('sin_permiso')
    expect(error.message).toBe(MENSAJE_POR_MOTIVO.sin_permiso)
    expect(error.cause).toBe(original)
  })

  it('usa el mensaje de la operación cuando lo hay', () => {
    const error = aErrorDeDatos(postgrest('23503'), { relacionado: 'Tiene vuelos.' })
    expect(error.message).toBe('Tiene vuelos.')
  })

  it('un ErrorDeDatos pasa igual, salvo que la operación cambie su mensaje', () => {
    const propio = new ErrorDeDatos('no_encontrado', 'No está.')
    expect(aErrorDeDatos(propio)).toBe(propio)
    expect(aErrorDeDatos(propio, { no_encontrado: 'Otro texto.' }).message).toBe('Otro texto.')
  })
})

describe('exigirFila', () => {
  it('no hace nada si la operación afectó alguna fila', () => {
    expect(() => exigirFila([{ id: '1' }], 'No se guardó.')).not.toThrow()
  })

  it.each([[[]], [null]])('con %j lanza ErrorDeDatos no_encontrado con el mensaje', (data) => {
    expect(() => exigirFila(data, 'No se guardó.')).toThrow(
      expect.objectContaining({ motivo: 'no_encontrado', message: 'No se guardó.' }),
    )
  })
})
