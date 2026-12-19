// Cliente de Supabase simulado para las pruebas: nunca se conecta a la base real.
// Uso en un archivo de prueba:
//   vi.mock('@/lib/supabase', async () => ({
//     supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
//   }))
//
// Tablas en memoria con las consultas que usa la app: select (columnas), insert, upsert
// (con onConflict), update,
// delete, eq, in, gte, lte, order, limit, range, single y maybeSingle, y rpc (funciones de la base). No aplica RLS ni CHECK: la seguridad se
// prueba contra la base real con el método de la Fase 1.2. Los errores se inyectan con
// controlSimulado.fallar(...). Storage guarda las rutas de los archivos subidos.
import { vi } from 'vitest'
import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js'

interface SesionSimulada {
  user: { id: string; email: string }
}

interface PerfilSimulado {
  id: string
  nombre: string | null
  rol: string | null
  tripulante_id: string | null
  activo: boolean
}

type Escuchador = (evento: string, sesion: SesionSimulada | null) => void

export type FilaSimulada = Record<string, unknown>
type Operacion = 'select' | 'insert' | 'upsert' | 'update' | 'delete'
type OperacionStorage = 'upload' | 'remove' | 'createSignedUrl' | 'list' | 'download'
interface Resultado {
  data: unknown
  error: unknown
}

/** Error con la forma de PostgREST ({ code, message, details, hint }). */
export function errorPostgrest(code: string, message = `Error simulado ${code}`) {
  return { code, message, details: null, hint: null }
}

/**
 * Error con la forma de StorageApiError: status (estado HTTP) y statusCode en texto (el del
 * cuerpo; supabase/storage puede responder HTTP 400 con statusCode "413" o "415").
 */
export function errorStorage(
  status: number,
  message = `Error simulado ${status}`,
  statusCode = String(status),
) {
  return { name: 'StorageApiError', message, status, statusCode }
}

/** Borrados en cascada de las tablas que usa la app (on delete cascade del esquema). */
const CASCADAS: Record<string, { tabla: string; columna: string }[]> = {
  tripulantes: [
    { tabla: 'tripulante_licencias', columna: 'tripulante_id' },
    { tabla: 'tripulante_certificados', columna: 'tripulante_id' },
  ],
  tripulante_certificados: [{ tabla: 'adjuntos', columna: 'certificado_id' }],
  aeronaves: [{ tabla: 'servicios_mantenimiento', columna: 'aeronave_id' }],
  vuelos: [{ tabla: 'adjuntos', columna: 'vuelo_id' }],
}

export const USUARIOS_PRUEBA = {
  piloto: { id: 'u-piloto', correo: 'prueba.piloto@example.com', nombre: 'Prueba Piloto' },
  director: { id: 'u-director', correo: 'prueba.director@example.com', nombre: 'Prueba Director' },
  admin: { id: 'u-admin', correo: 'prueba.admin@example.com', nombre: 'Prueba Admin' },
} as const

export type RolPrueba = keyof typeof USUARIOS_PRUEBA

const estado = {
  sesion: null as SesionSimulada | null,
  tablas: new Map<string, FilaSimulada[]>(),
  archivos: new Map<string, Set<string>>(),
  /** Tamaño y fecha de creación de los archivos (clave "bucket/ruta"), para `list`. */
  detalles: new Map<string, { tamano: number; creado: string }>(),
  /** Contenido de los archivos subidos como Blob o bytes (clave "bucket/ruta"), para `download`. */
  contenidos: new Map<string, Blob>(),
  errores: new Map<string, unknown[]>(),
  funciones: new Map<string, (argumentos: unknown) => unknown>(),
  secuencia: 0,
  cuentas: new Map<string, { id: string; contrasena: string }>(),
  errorInicioSesion: null as unknown,
  escuchadores: [] as Escuchador[],
}

function emitir(evento: string) {
  for (const escuchador of estado.escuchadores) escuchador(evento, estado.sesion)
}

function filasDe(tabla: string): FilaSimulada[] {
  let filas = estado.tablas.get(tabla)
  if (!filas) {
    filas = []
    estado.tablas.set(tabla, filas)
  }
  return filas
}

function archivosDe(bucket: string): Set<string> {
  let archivos = estado.archivos.get(bucket)
  if (!archivos) {
    archivos = new Set()
    estado.archivos.set(bucket, archivos)
  }
  return archivos
}

const FECHA_POR_DEFECTO = '2026-12-01T00:00:00.000Z'

function tamanoDe(archivo: unknown): number {
  if (archivo instanceof Blob) return archivo.size
  if (typeof archivo === 'string') return archivo.length
  return 0
}

/** Saca el siguiente error inyectado para esa operación, si hay. */
function errorInyectado(clave: string): unknown {
  const cola = estado.errores.get(clave)
  return cola && cola.length > 0 ? cola.shift() : undefined
}

/** Completa id y created_at como lo haría la base. */
function nuevaFila(valores: FilaSimulada): FilaSimulada {
  estado.secuencia += 1
  const marca = String(estado.secuencia).padStart(6, '0')
  return { id: `id-${marca}`, created_at: `2026-01-01T00:00:00.${marca}Z`, ...valores }
}

function borrarEnCascada(tabla: string, borradas: readonly FilaSimulada[]) {
  for (const { tabla: hija, columna } of CASCADAS[tabla] ?? []) {
    const ids = new Set(borradas.map((f) => f.id))
    const filas = filasDe(hija)
    const hijas = filas.filter((f) => ids.has(f[columna]))
    estado.tablas.set(
      hija,
      filas.filter((f) => !ids.has(f[columna])),
    )
    borrarEnCascada(hija, hijas)
  }
}

/** Consulta encadenable y "thenable", como el constructor de postgrest-js. */
class ConsultaSimulada implements PromiseLike<Resultado> {
  private operacion: Operacion = 'select'
  private columnas: string[] | null = null
  private devolverFilas = false
  private valores: FilaSimulada[] = []
  private columnasConflicto: string[] = []
  private cambios: FilaSimulada = {}
  private readonly filtros: ((f: FilaSimulada) => boolean)[] = []
  private readonly orden: { columna: string; ascendente: boolean }[] = []
  private modo: 'lista' | 'single' | 'maybeSingle' = 'lista'
  private maximo: number | null = null
  private rango: [number, number] | null = null
  private readonly tabla: string

  constructor(tabla: string) {
    this.tabla = tabla
  }

  select(columnas = '*') {
    if (this.operacion !== 'select') this.devolverFilas = true
    this.columnas = columnas === '*' ? null : columnas.split(',').map((c) => c.trim())
    return this
  }
  insert(valores: FilaSimulada | FilaSimulada[]) {
    this.operacion = 'insert'
    this.valores = Array.isArray(valores) ? valores : [valores]
    return this
  }
  /** Como postgrest-js: si ya hay una fila con los mismos valores en onConflict, cambia solo las columnas enviadas. */
  upsert(valores: FilaSimulada | FilaSimulada[], opciones?: { onConflict?: string }) {
    this.operacion = 'upsert'
    this.valores = Array.isArray(valores) ? valores : [valores]
    this.columnasConflicto = (opciones?.onConflict ?? 'id').split(',').map((c) => c.trim())
    return this
  }
  update(cambios: FilaSimulada) {
    this.operacion = 'update'
    this.cambios = cambios
    return this
  }
  delete() {
    this.operacion = 'delete'
    return this
  }
  eq(columna: string, valor: unknown) {
    this.filtros.push((f) => f[columna] === valor)
    return this
  }
  gte(columna: string, valor: string) {
    this.filtros.push((f) => String(f[columna] ?? '') >= valor)
    return this
  }
  lte(columna: string, valor: string) {
    this.filtros.push((f) => String(f[columna] ?? '') <= valor)
    return this
  }
  in(columna: string, valores: readonly unknown[]) {
    this.filtros.push((f) => valores.includes(f[columna]))
    return this
  }
  order(columna: string, opciones?: { ascending?: boolean }) {
    this.orden.push({ columna, ascendente: opciones?.ascending ?? true })
    return this
  }
  limit(cantidad: number) {
    this.maximo = cantidad
    return this
  }
  /** Filas desde..hasta, ambas incluidas (como `.range()` de postgrest-js). */
  range(desde: number, hasta: number) {
    this.rango = [desde, hasta]
    return this
  }
  single() {
    this.modo = 'single'
    return this
  }
  maybeSingle() {
    this.modo = 'maybeSingle'
    return this
  }

  then<R1 = Resultado, R2 = never>(
    alResolver?: ((valor: Resultado) => R1 | PromiseLike<R1>) | null,
    alRechazar?: ((motivo: unknown) => R2 | PromiseLike<R2>) | null,
  ): PromiseLike<R1 | R2> {
    return Promise.resolve()
      .then(() => this.ejecutar())
      .then(alResolver, alRechazar)
  }

  private proyectar(fila: FilaSimulada): FilaSimulada {
    if (!this.columnas) return { ...fila }
    return Object.fromEntries(this.columnas.map((c) => [c, fila[c] ?? null]))
  }

  private ejecutar(): Resultado {
    const error = errorInyectado(`${this.tabla}:${this.operacion}`)
    if (error) return { data: null, error }

    const filas = filasDe(this.tabla)
    const coincide = (f: FilaSimulada) => this.filtros.every((filtro) => filtro(f))
    let resultado: FilaSimulada[]
    switch (this.operacion) {
      case 'select':
        resultado = filas.filter(coincide)
        break
      case 'insert':
        resultado = this.valores.map(nuevaFila)
        filas.push(...resultado)
        break
      case 'upsert':
        resultado = this.valores.map((valores) => {
          const existente = filas.find((f) =>
            this.columnasConflicto.every((c) => f[c] === valores[c]),
          )
          if (existente) return Object.assign(existente, valores)
          const nueva = nuevaFila(valores)
          filas.push(nueva)
          return nueva
        })
        break
      case 'update':
        resultado = filas.filter(coincide)
        for (const f of resultado) Object.assign(f, this.cambios)
        break
      case 'delete':
        resultado = filas.filter(coincide)
        estado.tablas.set(
          this.tabla,
          filas.filter((f) => !coincide(f)),
        )
        borrarEnCascada(this.tabla, resultado)
        break
    }
    for (const { columna, ascendente } of [...this.orden].reverse()) {
      resultado = [...resultado].sort((a, b) => {
        const x = String(a[columna] ?? '')
        const y = String(b[columna] ?? '')
        return (x < y ? -1 : x > y ? 1 : 0) * (ascendente ? 1 : -1)
      })
    }
    if (this.rango !== null) resultado = resultado.slice(this.rango[0], this.rango[1] + 1)
    if (this.maximo !== null) resultado = resultado.slice(0, this.maximo)
    if (this.operacion !== 'select' && !this.devolverFilas) return { data: null, error: null }
    const datos = resultado.map((f) => this.proyectar(f))
    if (this.modo === 'lista') return { data: datos, error: null }
    if (datos.length === 1) return { data: datos[0], error: null }
    if (datos.length === 0 && this.modo === 'maybeSingle') return { data: null, error: null }
    return {
      data: null,
      error: errorPostgrest('PGRST116', 'JSON object requested, multiple (or no) rows returned'),
    }
  }
}

/** Storage simulado de un bucket: guarda solo las rutas. */
function almacenSimulado(bucket: string) {
  const archivos = archivosDe(bucket)
  const fallo = (operacion: OperacionStorage) => errorInyectado(`storage:${bucket}:${operacion}`)
  return {
    upload: vi.fn(async (ruta: string, _archivo: unknown, opciones?: { upsert?: boolean }) => {
      const error = fallo('upload')
      if (error) return { data: null, error }
      if (archivos.has(ruta) && !opciones?.upsert) {
        return { data: null, error: errorStorage(409, 'The resource already exists') }
      }
      archivos.add(ruta)
      estado.detalles.set(`${bucket}/${ruta}`, {
        tamano: tamanoDe(_archivo),
        creado: new Date().toISOString(),
      })
      if (_archivo instanceof Blob) estado.contenidos.set(`${bucket}/${ruta}`, _archivo)
      else if (_archivo instanceof Uint8Array) {
        estado.contenidos.set(`${bucket}/${ruta}`, new Blob([_archivo as Uint8Array<ArrayBuffer>]))
      }
      return { data: { path: ruta, id: `obj-${ruta}`, fullPath: `${bucket}/${ruta}` }, error: null }
    }),
    remove: vi.fn(async (rutas: string[]) => {
      const error = fallo('remove')
      if (error) return { data: null, error }
      const borradas = rutas.filter((r) => archivos.delete(r))
      for (const r of borradas) {
        estado.detalles.delete(`${bucket}/${r}`)
        estado.contenidos.delete(`${bucket}/${r}`)
      }
      return { data: borradas.map((name) => ({ name, bucket_id: bucket })), error: null }
    }),
    /**
     * Lista UN nivel del bucket, como Storage: las carpetas salen con id null y los archivos con
     * su tamaño y fecha. Admite limit y offset.
     */
    list: vi.fn(async (carpeta = '', opciones?: { limit?: number; offset?: number }) => {
      const error = fallo('list')
      if (error) return { data: null, error }
      const prefijo = carpeta === '' || carpeta.endsWith('/') ? carpeta : `${carpeta}/`
      const nivel = new Map<
        string,
        {
          name: string
          id: string | null
          created_at: string | null
          updated_at: string | null
          metadata: { size: number } | null
        }
      >()
      for (const ruta of [...archivos].sort()) {
        if (!ruta.startsWith(prefijo)) continue
        const resto = ruta.slice(prefijo.length)
        const [nombre, ...mas] = resto.split('/')
        if (mas.length > 0) {
          nivel.set(nombre, {
            name: nombre,
            id: null,
            created_at: null,
            updated_at: null,
            metadata: null,
          })
        } else {
          const d = estado.detalles.get(`${bucket}/${ruta}`)
          const fecha = d?.creado ?? FECHA_POR_DEFECTO
          nivel.set(nombre, {
            name: nombre,
            id: `obj-${ruta}`,
            created_at: fecha,
            updated_at: fecha,
            metadata: { size: d?.tamano ?? 0 },
          })
        }
      }
      const desde = opciones?.offset ?? 0
      const hasta = opciones?.limit === undefined ? undefined : desde + opciones.limit
      return { data: [...nivel.values()].slice(desde, hasta), error: null }
    }),
    /** Devuelve el contenido subido (o sembrado con sembrarContenido); 404 si no existe. */
    download: vi.fn(async (ruta: string) => {
      const error = fallo('download')
      if (error) return { data: null, error }
      const contenido = estado.contenidos.get(`${bucket}/${ruta}`)
      if (!archivos.has(ruta) || !contenido) {
        return { data: null, error: errorStorage(404, 'Object not found') }
      }
      return { data: contenido, error: null }
    }),
    createSignedUrl: vi.fn(
      async (ruta: string, segundos: number, opciones?: { download?: string | boolean }) => {
        const error = fallo('createSignedUrl')
        if (error) return { data: null, error }
        if (!archivos.has(ruta)) return { data: null, error: errorStorage(404, 'Object not found') }
        const descarga = opciones?.download ? `&download=${String(opciones.download)}` : ''
        return {
          data: {
            signedUrl: `https://simulado.test/${bucket}/${ruta}?expira=${segundos}${descarga}`,
          },
          error: null,
        }
      },
    ),
  }
}

export const supabaseSimulado = {
  auth: {
    getSession: vi.fn(async () => ({ data: { session: estado.sesion }, error: null })),
    onAuthStateChange: vi.fn((escuchador: Escuchador) => {
      estado.escuchadores.push(escuchador)
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              estado.escuchadores = estado.escuchadores.filter((e) => e !== escuchador)
            },
          },
        },
      }
    }),
    signInWithPassword: vi.fn(async ({ email, password }: { email: string; password: string }) => {
      if (estado.errorInicioSesion) {
        return { data: { user: null, session: null }, error: estado.errorInicioSesion }
      }
      const cuenta = estado.cuentas.get(email)
      if (!cuenta || cuenta.contrasena !== password) {
        // Supabase responde igual si el correo no existe o la contraseña es incorrecta.
        return {
          data: { user: null, session: null },
          error: new AuthApiError('Invalid login credentials', 400, 'invalid_credentials'),
        }
      }
      estado.sesion = { user: { id: cuenta.id, email } }
      emitir('SIGNED_IN')
      return { data: { user: estado.sesion.user, session: estado.sesion }, error: null }
    }),
    signOut: vi.fn(async () => {
      estado.sesion = null
      emitir('SIGNED_OUT')
      return { error: null }
    }),
  },
  from: vi.fn((tabla: string) => new ConsultaSimulada(tabla)),
  // Funciones de la base (supabase.rpc): sin definir devuelven una lista vacía.
  rpc: vi.fn(async (nombre: string, argumentos?: unknown) => {
    const error = errorInyectado(`rpc:${nombre}`)
    if (error) return { data: null, error }
    const funcion = estado.funciones.get(nombre)
    return { data: funcion ? funcion(argumentos) : [], error: null }
  }),
  storage: {
    from: vi.fn((bucket: string) => almacenSimulado(bucket)),
  },
}

export const controlSimulado = {
  reiniciar() {
    estado.sesion = null
    estado.tablas.clear()
    estado.archivos.clear()
    estado.detalles.clear()
    estado.contenidos.clear()
    estado.errores.clear()
    estado.funciones.clear()
    estado.secuencia = 0
    estado.cuentas.clear()
    estado.errorInicioSesion = null
    estado.escuchadores = []
    vi.clearAllMocks()
  },
  /** Agrega filas a una tabla (se completan id y created_at si faltan). */
  sembrar(tabla: string, filas: FilaSimulada[]) {
    filasDe(tabla).push(...filas.map(nuevaFila))
  },
  /** Copia de las filas actuales de una tabla. */
  filas(tabla: string): FilaSimulada[] {
    return filasDe(tabla).map((f) => ({ ...f }))
  },
  /** Borra todas las filas de una tabla (por ejemplo, para simular que otro usuario las eliminó). */
  vaciar(tabla: string) {
    estado.tablas.set(tabla, [])
  },
  /** Agrega archivos a un bucket. */
  sembrarArchivos(bucket: string, rutas: string[], detalle?: { tamano: number; creado: string }) {
    for (const ruta of rutas) {
      archivosDe(bucket).add(ruta)
      if (detalle) estado.detalles.set(`${bucket}/${ruta}`, detalle)
    }
  },
  /** Agrega un archivo con contenido a un bucket (para `download`). */
  sembrarContenido(bucket: string, ruta: string, bytes: Uint8Array) {
    archivosDe(bucket).add(ruta)
    estado.contenidos.set(`${bucket}/${ruta}`, new Blob([bytes as Uint8Array<ArrayBuffer>]))
    estado.detalles.set(`${bucket}/${ruta}`, { tamano: bytes.length, creado: FECHA_POR_DEFECTO })
  },
  /** Rutas guardadas en un bucket. */
  archivos(bucket: string): string[] {
    return [...archivosDe(bucket)]
  },
  /** La próxima operación sobre esa tabla devuelve `error` (se puede llamar varias veces). */
  fallar(tabla: string, operacion: Operacion, error: unknown) {
    const clave = `${tabla}:${operacion}`
    estado.errores.set(clave, [...(estado.errores.get(clave) ?? []), error])
  },
  /** Define lo que devuelve una función de la base (rpc) según sus argumentos. */
  definirFuncion(nombre: string, funcion: (argumentos: unknown) => unknown) {
    estado.funciones.set(nombre, funcion)
  },
  /** La próxima llamada a esa función de la base (rpc) devuelve `error`. */
  fallarFuncion(nombre: string, error: unknown) {
    const clave = `rpc:${nombre}`
    estado.errores.set(clave, [...(estado.errores.get(clave) ?? []), error])
  },
  /** La próxima operación de Storage sobre ese bucket devuelve `error`. */
  fallarStorage(bucket: string, operacion: OperacionStorage, error: unknown) {
    const clave = `storage:${bucket}:${operacion}`
    estado.errores.set(clave, [...(estado.errores.get(clave) ?? []), error])
  },
  /** Crea la cuenta y el perfil del usuario de prueba de ese rol (sin iniciar sesión). */
  registrar(rol: RolPrueba, cambios: Partial<PerfilSimulado> = {}) {
    const u = USUARIOS_PRUEBA[rol]
    estado.cuentas.set(u.correo, { id: u.id, contrasena: 'clave-de-prueba' })
    const perfiles = filasDe('perfiles')
    const perfil: PerfilSimulado = {
      id: u.id,
      nombre: u.nombre,
      rol,
      tripulante_id: rol === 'piloto' ? 't-piloto' : null,
      activo: true,
      ...cambios,
    }
    estado.tablas.set('perfiles', [...perfiles.filter((p) => p.id !== u.id), { ...perfil }])
  },
  /** Deja la sesión ya iniciada para el usuario de prueba de ese rol. */
  conSesion(rol: RolPrueba, cambios: Partial<PerfilSimulado> = {}) {
    controlSimulado.registrar(rol, cambios)
    const u = USUARIOS_PRUEBA[rol]
    estado.sesion = { user: { id: u.id, email: u.correo } }
  },
  /** Sesión iniciada de un usuario sin fila en perfiles. */
  conSesionSinPerfil() {
    estado.sesion = { user: { id: 'u-sin-perfil', email: 'sin.perfil@example.com' } }
  },
  fallarInicioSesionSinConexion() {
    estado.errorInicioSesion = new AuthRetryableFetchError('Failed to fetch', 0)
  },
}
