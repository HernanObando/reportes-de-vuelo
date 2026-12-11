/**
 * Acceso a la base real para preparar y limpiar los datos de la prueba E2E. Se conecta con la
 * clave publicable y la cuenta de ADMIN (las mismas reglas RLS que la app; nunca service_role).
 *
 * Garantía de limpieza (docs/pruebas/PLAN-DE-DATOS-E2E.md):
 * - Siempre se puede borrar lo que lleva marca: tripulantes «E2E-», aeronaves «HKE2E» y «HK0E2E», aeropuertos
 *   «QQE», certificaciones «CERTIFICACION_HORAS_E2E_» y respaldos con nota «E2E».
 * - Lo del mes de trabajo (2031-03) que no lleva marca (programación de los tripulantes PRUEBA,
 *   reporte archivado del mes) solo se borra si hay una corrida registrada (archivo de corrida):
 *   así nunca se borra algo del mes que no haya creado la prueba.
 * - Lista de protección: nada de HK900, HK901, HK902, SKAR ni de tripulantes «PRUEBA», salvo su
 *   programación del mes de trabajo.
 * - Retención (Fase 9.2d): los vuelos de marzo y abril de 2020 son de HKE2E1 (se borran con su
 *   aeronave, y con ellos sus constancias de archivo); con E2E_RETENCION=1, los aplazamientos de esos dos meses se borran
 *   solo con corrida registrada. Los paquetes registrados NO se pueden borrar (la base no lo permite):
 *   ver PLAN-DE-DATOS-E2E.md.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import {
  AERONAVES,
  AEROPUERTOS,
  AEROPUERTOS_PROTEGIDOS,
  DIA_LIBRE_BETO,
  DIA_VACACIONES_BETO,
  DOCUMENTO_ANA,
  LICENCIA_ANA,
  MATRICULAS_PROTEGIDAS,
  MES_E2E,
  MESES_RETENCION,
  PREFIJO_AEROPUERTO,
  PREFIJO_CERTIFICACION,
  CERTIFICACION_PROPIA,
  PREFIJOS_MATRICULA,
  PREFIJO_NOTA_RESPALDO,
  PREFIJO_PROTEGIDO,
  PREFIJO_TRIPULANTE,
  PRIMER_DIA_E2E,
  RETENCION,
  TRIPULANTES,
  ULTIMO_DIA_E2E,
} from './constantes.ts'
import { retencionActivada, type Entorno } from './entorno.ts'

export type Cliente = SupabaseClient

/** Cliente de Supabase con la sesión del admin de prueba (sin guardar la sesión en disco). */
export async function conectarComoAdmin(entorno: Entorno): Promise<Cliente> {
  const cliente = createClient(entorno.supabaseUrl, entorno.supabaseClave, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { error } = await cliente.auth.signInWithPassword({
    email: entorno.cuentas.admin.correo,
    password: entorno.cuentas.admin.clave,
  })
  // Solo el mensaje de Supabase (nunca el correo ni la clave).
  if (error)
    throw new Error(`No se pudo iniciar sesión con la cuenta admin de prueba: ${error.message}`)
  return cliente
}

export async function desconectar(cliente: Cliente): Promise<void> {
  await cliente.auth.signOut({ scope: 'local' })
}

function comprobar<T>(r: { data: T | null; error: { message: string } | null }, que: string): T {
  if (r.error) throw new Error(`${que}: ${r.error.message}`)
  return r.data as T
}

// ---------------------------------------------------------------------------------------------
// Mes de trabajo vacío
// ---------------------------------------------------------------------------------------------

export interface ContenidoDelMes {
  vuelos: number
  programacion: number
  horasImportadas: number
  reportes: number
}

/** Filas del mes de trabajo en cada tabla (solo lectura). */
export async function contenidoDelMes(c: Cliente): Promise<ContenidoDelMes> {
  const contar = async (tabla: string, columna: string, desde: string, hasta: string) => {
    const r = await c
      .from(tabla)
      .select('id', { count: 'exact', head: true })
      .gte(columna, desde)
      .lte(columna, hasta)
    if (r.error) throw new Error(`No se pudo contar ${tabla}: ${r.error.message}`)
    return r.count ?? 0
  }
  return {
    vuelos: await contar('vuelos', 'fecha', PRIMER_DIA_E2E, ULTIMO_DIA_E2E),
    programacion: await contar('programacion_dias', 'fecha', PRIMER_DIA_E2E, ULTIMO_DIA_E2E),
    horasImportadas: await contar('horas_importadas', 'fecha', PRIMER_DIA_E2E, ULTIMO_DIA_E2E),
    reportes: await contar('reportes_mensuales', 'periodo', PRIMER_DIA_E2E, PRIMER_DIA_E2E),
  }
}

export const mesVacio = (m: ContenidoDelMes) =>
  m.vuelos + m.programacion + m.horasImportadas + m.reportes === 0

// ---------------------------------------------------------------------------------------------
// Datos base de la corrida
// ---------------------------------------------------------------------------------------------

/** Crea tripulantes, licencia, aeronaves, aeropuertos y dos días de programación de la prueba. */
export async function prepararDatosBase(c: Cliente): Promise<void> {
  const filas = Object.values(TRIPULANTES).map((t) => ({
    nombre: t.nombre,
    cargo: t.cargo,
    activo: true,
    documento_identidad: t.nombre === TRIPULANTES.ana.nombre ? DOCUMENTO_ANA : null,
    fecha_vinculacion: '2020-01-15',
  }))
  const creados = comprobar(
    await c.from('tripulantes').insert(filas).select('id, nombre'),
    'No se pudieron crear los tripulantes E2E',
  ) as { id: string; nombre: string }[]
  const id = (nombre: string) => {
    const t = creados.find((x) => x.nombre === nombre)
    if (!t) throw new Error(`No se creó ${nombre}.`)
    return t.id
  }

  comprobar(
    await c
      .from('tripulante_licencias')
      .insert({ tripulante_id: id(TRIPULANTES.ana.nombre), ...LICENCIA_ANA }),
    'No se pudo crear la licencia de Ana',
  )

  comprobar(
    await c.from('aeronaves').insert(
      Object.values(AERONAVES).map((a) => ({
        matricula: a.matricula,
        modelo: a.modelo,
        intervalo_servicio_min: a.intervaloMin,
        horas_iniciales_min: a.horasInicialesMin,
        servicio_base_min: a.servicioBaseMin,
        activa: true,
      })),
    ),
    'No se pudieron crear las aeronaves E2E',
  )

  comprobar(
    await c.from('aeropuertos').insert(
      [AEROPUERTOS.a, AEROPUERTOS.b].map((a) => ({
        codigo_oaci: a.codigo,
        descripcion: a.descripcion,
        activo: true,
      })),
    ),
    'No se pudieron crear los aeropuertos E2E',
  )

  const beto = id(TRIPULANTES.beto.nombre)
  comprobar(
    await c.from('programacion_dias').insert([
      { tripulante_id: beto, fecha: DIA_LIBRE_BETO, estado_programado: 'libre' },
      { tripulante_id: beto, fecha: DIA_VACACIONES_BETO, estado_programado: 'vacaciones' },
    ]),
    'No se pudo crear la programación de Beto',
  )
}

// ---------------------------------------------------------------------------------------------
// Retención de documentos (Fase 9.2d)
// ---------------------------------------------------------------------------------------------

export interface DatosDeRetencion {
  /** Vuelo de marzo de 2020 (se archiva) y de abril de 2020 (se aplaza). */
  vueloArchivar: string
  vueloPosponer: string
}

/**
 * Crea los dos vuelos de 2020 en HKE2E1 con su PDF. Antes comprueba, con la misma función que usa la
 * app, que esos meses no tienen documentos para archivar: así la prueba nunca archiva algo que no creó.
 */
export async function prepararRetencion(c: Cliente, pdf: Buffer): Promise<DatosDeRetencion> {
  for (const mes of MESES_RETENCION) {
    const ya = comprobar(
      await c.rpc('documentos_archivables', { p_mes: mes }),
      `No se pudo revisar ${mes}`,
    ) as unknown[]
    if (ya.length > 0) {
      throw new Error(
        `${mes} ya tiene ${ya.length} documento(s) para archivar que no creó la prueba. ` +
          'La prueba de retención no sigue para no archivarlos.',
      )
    }
  }
  // Un paquete sin aplicar de esos meses (por ejemplo, de una corrida que se cortó entre la copia y
  // la eliminación) habilitaría «Eliminar de la app» antes de la copia: la prueba no sigue.
  const sinAplicar = (
    comprobar(
      await c.from('paquetes_de_documentos').select('mes, aplicado_en').in('mes', MESES_RETENCION),
      'No se pudieron revisar los paquetes',
    ) as { mes: string; aplicado_en: string | null }[]
  ).filter((p) => p.aplicado_en === null)
  if (sinAplicar.length > 0) {
    throw new Error(
      `Hay ${sinAplicar.length} paquete(s) sin aplicar de ${MESES_RETENCION.join(' o ')}. ` +
        'La prueba de retención no sigue: revisa paquetes_de_documentos (no se borran solos).',
    )
  }
  const aeronave = comprobar(
    await c.from('aeronaves').select('id').eq('matricula', AERONAVES.principal.matricula).single(),
    'No se encontró la aeronave principal E2E',
  ) as { id: string }
  const ana = comprobar(
    await c.from('tripulantes').select('id').eq('nombre', TRIPULANTES.ana.nombre).single(),
    'No se encontró a E2E-Ana',
  ) as { id: string }

  const crear = async ({ fecha, archivo }: { fecha: string; archivo: string }) => {
    const vuelo = comprobar(
      await c
        .from('vuelos')
        .insert({
          aeronave_id: aeronave.id,
          piloto_id: ana.id,
          fecha,
          origen: AEROPUERTOS.a.codigo,
          destino: AEROPUERTOS.b.codigo,
          hora_encendido: '08:00',
          hora_apagado: '08:30',
          hora_despegue: '08:05',
          hora_aterrizaje: '08:25',
          tiempo_total_min: 30,
          tiempo_vuelo_min: 20,
          observaciones: 'E2E retención de documentos',
        })
        .select('id')
        .single(),
      `No se pudo crear el vuelo E2E del ${fecha}`,
    ) as { id: string }
    const ruta = `${vuelo.id}/e2e-${archivo}`
    const subida = await c.storage
      .from('vuelos-adjuntos')
      .upload(ruta, pdf, { contentType: 'application/pdf', upsert: false })
    if (subida.error) throw new Error(`No se pudo subir ${archivo}: ${subida.error.message}`)
    comprobar(
      await c.from('adjuntos').insert({
        bucket: 'vuelos-adjuntos',
        vuelo_id: vuelo.id,
        ruta,
        nombre_archivo: archivo,
        tipo_mime: 'application/pdf',
        tamano_bytes: pdf.length,
      }),
      `No se pudo registrar ${archivo}`,
    )
    return vuelo.id
  }
  return {
    vueloArchivar: await crear(RETENCION.archivar),
    vueloPosponer: await crear(RETENCION.posponer),
  }
}

// ---------------------------------------------------------------------------------------------
// Limpieza
// ---------------------------------------------------------------------------------------------

export interface ResumenLimpieza {
  borrado: Record<string, number>
  /** Lo que la limpieza encontró pero NO borró por la lista de protección. */
  protegido: string[]
  /** Archivos de Storage que no se pudieron borrar (quedan como huérfanos). */
  archivosSinBorrar: string[]
}

const enTrozos = <T>(lista: readonly T[], tamano = 100): T[][] => {
  const trozos: T[][] = []
  for (let i = 0; i < lista.length; i += tamano) trozos.push(lista.slice(i, i + tamano))
  return trozos
}

async function borrarArchivos(
  c: Cliente,
  bucket: string,
  rutas: readonly string[],
  resumen: ResumenLimpieza,
): Promise<void> {
  for (const trozo of enTrozos(rutas)) {
    const { data, error } = await c.storage.from(bucket).remove(trozo)
    if (error) {
      resumen.archivosSinBorrar.push(...trozo.map((r) => `${bucket}/${r} (${error.message})`))
      continue
    }
    const borrados = new Set((data ?? []).map((o) => o.name))
    resumen.borrado[`archivos de ${bucket}`] =
      (resumen.borrado[`archivos de ${bucket}`] ?? 0) + borrados.size
  }
}

async function adjuntosDe(
  c: Cliente,
  columna: 'vuelo_id' | 'servicio_id' | 'certificado_id',
  ids: readonly string[],
): Promise<{ bucket: string; ruta: string }[]> {
  const todos: { bucket: string; ruta: string }[] = []
  for (const trozo of enTrozos(ids)) {
    const filas = comprobar(
      await c.from('adjuntos').select('bucket, ruta').in(columna, trozo),
      'No se pudieron leer los adjuntos',
    ) as { bucket: string; ruta: string }[]
    todos.push(...filas)
  }
  return todos
}

async function borrarPorIds(
  c: Cliente,
  tabla: string,
  ids: readonly string[],
  resumen: ResumenLimpieza,
  etiqueta = tabla,
): Promise<void> {
  for (const trozo of enTrozos(ids)) {
    const filas = comprobar(
      await c.from(tabla).delete().in('id', trozo).select('id'),
      `No se pudo borrar en ${tabla}`,
    ) as { id: string }[]
    resumen.borrado[etiqueta] = (resumen.borrado[etiqueta] ?? 0) + filas.length
  }
}

async function borrarAdjuntosConArchivos(
  c: Cliente,
  adjuntos: readonly { bucket: string; ruta: string }[],
  resumen: ResumenLimpieza,
): Promise<void> {
  const porBucket = new Map<string, string[]>()
  for (const a of adjuntos) porBucket.set(a.bucket, [...(porBucket.get(a.bucket) ?? []), a.ruta])
  for (const [bucket, rutas] of porBucket) await borrarArchivos(c, bucket, rutas, resumen)
}

/**
 * Borra los datos de la prueba. `conMes`: también lo del mes de trabajo sin marca (solo si hay una
 * corrida registrada). Devuelve qué borró y qué dejó por la lista de protección.
 */
export async function limpiarDatosE2E(
  c: Cliente,
  { conMes }: { conMes: boolean },
): Promise<ResumenLimpieza> {
  const resumen: ResumenLimpieza = { borrado: {}, protegido: [], archivosSinBorrar: [] }

  // 1. Lo marcado: tripulantes y aeronaves (con la lista de protección por si acaso).
  const tripulantes = (
    comprobar(
      await c.from('tripulantes').select('id, nombre').ilike('nombre', `${PREFIJO_TRIPULANTE}%`),
      'No se pudieron leer los tripulantes',
    ) as { id: string; nombre: string }[]
  ).filter((t) => {
    const protegido = t.nombre.toUpperCase().startsWith(PREFIJO_PROTEGIDO)
    if (protegido) resumen.protegido.push(`tripulante ${t.nombre}`)
    return !protegido
  })
  const marcadas: { id: string; matricula: string }[] = []
  for (const prefijo of PREFIJOS_MATRICULA) {
    marcadas.push(
      ...(comprobar(
        await c.from('aeronaves').select('id, matricula').ilike('matricula', `${prefijo}%`),
        'No se pudieron leer las aeronaves',
      ) as { id: string; matricula: string }[]),
    )
  }
  const aeronaves = marcadas.filter((a) => {
    const protegida = MATRICULAS_PROTEGIDAS.includes(a.matricula)
    if (protegida) resumen.protegido.push(`aeronave ${a.matricula}`)
    return !protegida
  })
  const idsTripulantes = tripulantes.map((t) => t.id)
  const idsAeronaves = aeronaves.map((a) => a.id)
  const todasLasAeronaves = comprobar(
    await c.from('aeronaves').select('id, matricula'),
    'No se pudo leer la flota',
  ) as { id: string; matricula: string }[]
  const matriculaDe = new Map(todasLasAeronaves.map((a) => [a.id, a.matricula]))

  // 2. Vuelos: de aeronaves o tripulantes marcados y, con corrida registrada, los del mes.
  const vuelos = new Map<string, { id: string; aeronave_id: string; fecha: string }>()
  const agregar = (filas: { id: string; aeronave_id: string; fecha: string }[]) => {
    for (const v of filas) vuelos.set(v.id, v)
  }
  const columnas = 'id, aeronave_id, fecha'
  for (const trozo of enTrozos(idsAeronaves)) {
    agregar(comprobar(await c.from('vuelos').select(columnas).in('aeronave_id', trozo), 'vuelos'))
  }
  for (const trozo of enTrozos(idsTripulantes)) {
    agregar(comprobar(await c.from('vuelos').select(columnas).in('piloto_id', trozo), 'vuelos'))
    agregar(comprobar(await c.from('vuelos').select(columnas).in('copiloto_id', trozo), 'vuelos'))
  }
  if (conMes) {
    agregar(
      comprobar(
        await c
          .from('vuelos')
          .select(columnas)
          .gte('fecha', PRIMER_DIA_E2E)
          .lte('fecha', ULTIMO_DIA_E2E),
        'vuelos del mes',
      ),
    )
  }
  const vuelosABorrar = [...vuelos.values()].filter((v) => {
    const matricula = matriculaDe.get(v.aeronave_id) ?? ''
    const protegido = MATRICULAS_PROTEGIDAS.includes(matricula)
    if (protegido) resumen.protegido.push(`vuelo del ${v.fecha} en ${matricula}`)
    return !protegido
  })
  const idsVuelos = vuelosABorrar.map((v) => v.id)
  await borrarAdjuntosConArchivos(c, await adjuntosDe(c, 'vuelo_id', idsVuelos), resumen)
  await borrarPorIds(c, 'vuelos', idsVuelos, resumen)

  // 3. Archivos de servicios (aeronaves marcadas) y de certificados (tripulantes marcados): las
  //    filas se borran en cascada con su aeronave o tripulante; los archivos de Storage no.
  const servicios = [] as { id: string }[]
  for (const trozo of enTrozos(idsAeronaves)) {
    servicios.push(
      ...(comprobar(
        await c.from('servicios_mantenimiento').select('id').in('aeronave_id', trozo),
        'servicios',
      ) as { id: string }[]),
    )
  }
  await borrarAdjuntosConArchivos(
    c,
    await adjuntosDe(
      c,
      'servicio_id',
      servicios.map((s) => s.id),
    ),
    resumen,
  )
  const certificados = [] as { id: string }[]
  for (const trozo of enTrozos(idsTripulantes)) {
    certificados.push(
      ...(comprobar(
        await c.from('tripulante_certificados').select('id').in('tripulante_id', trozo),
        'certificados',
      ) as { id: string }[]),
    )
  }
  await borrarAdjuntosConArchivos(
    c,
    await adjuntosDe(
      c,
      'certificado_id',
      certificados.map((x) => x.id),
    ),
    resumen,
  )

  // 4. Programación y horas importadas del mes (con corrida registrada: también las de PRUEBA).
  if (conMes) {
    for (const tabla of ['programacion_dias', 'horas_importadas']) {
      const filas = comprobar(
        await c
          .from(tabla)
          .delete()
          .gte('fecha', PRIMER_DIA_E2E)
          .lte('fecha', ULTIMO_DIA_E2E)
          .select('id'),
        `No se pudo borrar ${tabla} del mes`,
      ) as { id: string }[]
      resumen.borrado[`${tabla} (${MES_E2E})`] = filas.length
    }
  }

  // 5. Aeronaves (servicios en cascada) y tripulantes (licencias, certificados, programación y
  //    horas en cascada).
  await borrarPorIds(c, 'aeronaves', idsAeronaves, resumen)
  await borrarPorIds(c, 'tripulantes', idsTripulantes, resumen)

  // 6. Aeropuertos ficticios.
  const aeropuertos = (
    comprobar(
      await c
        .from('aeropuertos')
        .select('id, codigo_oaci')
        .ilike('codigo_oaci', `${PREFIJO_AEROPUERTO}%`),
      'aeropuertos',
    ) as { id: string; codigo_oaci: string }[]
  ).filter((a) => {
    const protegido = AEROPUERTOS_PROTEGIDOS.includes(a.codigo_oaci)
    if (protegido) resumen.protegido.push(`aeropuerto ${a.codigo_oaci}`)
    return !protegido
  })
  await borrarPorIds(
    c,
    'aeropuertos',
    aeropuertos.map((a) => a.id),
    resumen,
  )

  // 7. Aplazamientos de la alerta de retención de los meses de la prueba (solo con corrida
  //    registrada y con E2E_RETENCION=1: sin la migración aplicada la tabla no existe). Los vuelos
  //    de 2020 ya se borraron con HKE2E1 (paso 2).
  if (conMes && retencionActivada()) {
    const filas = comprobar(
      await c.from('retencion_pospuesta').delete().in('mes', MESES_RETENCION).select('id'),
      'No se pudieron borrar los aplazamientos de retención',
    ) as { id: string }[]
    resumen.borrado['aplazamientos de retención (2020-03 y 2020-04)'] = filas.length
  }

  // 8. Reporte archivado del mes de trabajo (solo con corrida registrada) y sus PDF.
  if (conMes) {
    const reportes = comprobar(
      await c.from('reportes_mensuales').select('id').eq('periodo', PRIMER_DIA_E2E),
      'reportes del mes',
    ) as { id: string }[]
    const rutas = new Set<string>()
    for (const r of reportes) {
      const archivos = comprobar(
        await c.from('reportes_mensuales_archivos').select('ruta').eq('reporte_id', r.id),
        'archivos del reporte',
      ) as { ruta: string }[]
      for (const a of archivos) rutas.add(a.ruta)
    }
    const carpeta = `mensuales/${MES_E2E}`
    const listado = await c.storage.from('reportes').list(carpeta, { limit: 1000 })
    if (listado.error) throw new Error(`No se pudo listar ${carpeta}: ${listado.error.message}`)
    for (const o of listado.data ?? []) rutas.add(`${carpeta}/${o.name}`)
    await borrarArchivos(c, 'reportes', [...rutas], resumen)
    await borrarPorIds(
      c,
      'reportes_mensuales',
      reportes.map((r) => r.id),
      resumen,
    )
  }

  // 9. Certificaciones de tripulantes E2E, la que pide el piloto de la prueba y respaldos «E2E».
  const deTripulantesE2E = comprobar(
    await c.from('documentos').select('id, ruta').ilike('nombre', `${PREFIJO_CERTIFICACION}%`),
    'documentos',
  ) as { id: string; ruta: string }[]
  const pedidaPorElPiloto = comprobar(
    await c
      .from('documentos')
      .select('id, ruta')
      .eq('nombre', CERTIFICACION_PROPIA)
      .not('tripulante_solicitante_id', 'is', null),
    'documentos',
  ) as { id: string; ruta: string }[]
  const documentos = [...deTripulantesE2E, ...pedidaPorElPiloto]
  await borrarArchivos(
    c,
    'reportes',
    documentos.map((d) => d.ruta),
    resumen,
  )
  await borrarPorIds(
    c,
    'documentos',
    documentos.map((d) => d.id),
    resumen,
  )
  const respaldos = comprobar(
    await c.from('respaldos').select('id, ruta').ilike('nota', `${PREFIJO_NOTA_RESPALDO}%`),
    'respaldos',
  ) as { id: string; ruta: string }[]
  await borrarArchivos(
    c,
    'respaldos',
    respaldos.map((r) => r.ruta),
    resumen,
  )
  await borrarPorIds(
    c,
    'respaldos',
    respaldos.map((r) => r.id),
    resumen,
  )

  return resumen
}

// ---------------------------------------------------------------------------------------------
// Restos (solo lectura)
// ---------------------------------------------------------------------------------------------

/** Cuenta lo que quede con marca o en el mes de trabajo. Todo en cero = limpio. */
export async function contarRestos(c: Cliente): Promise<Record<string, number>> {
  const contar = async (consulta: PromiseLike<{ count: number | null; error: unknown }>) => {
    const r = await consulta
    if (r.error) throw new Error('No se pudieron contar los restos de la prueba.')
    return r.count ?? 0
  }
  const cabeza = { count: 'exact', head: true } as const
  const mes = await contenidoDelMes(c)
  return {
    'tripulantes E2E-': await contar(
      c.from('tripulantes').select('id', cabeza).ilike('nombre', `${PREFIJO_TRIPULANTE}%`),
    ),
    'aeronaves HKE2E/HK0E2E': (
      await Promise.all(
        PREFIJOS_MATRICULA.map((p) =>
          contar(c.from('aeronaves').select('id', cabeza).ilike('matricula', `${p}%`)),
        ),
      )
    ).reduce((a, b) => a + b, 0),
    'aeropuertos QQE': await contar(
      c.from('aeropuertos').select('id', cabeza).ilike('codigo_oaci', `${PREFIJO_AEROPUERTO}%`),
    ),
    'certificaciones E2E': await contar(
      c.from('documentos').select('id', cabeza).ilike('nombre', `${PREFIJO_CERTIFICACION}%`),
    ),
    'certificación pedida por el piloto': await contar(
      c
        .from('documentos')
        .select('id', cabeza)
        .eq('nombre', CERTIFICACION_PROPIA)
        .not('tripulante_solicitante_id', 'is', null),
    ),
    'respaldos E2E': await contar(
      c.from('respaldos').select('id', cabeza).ilike('nota', `${PREFIJO_NOTA_RESPALDO}%`),
    ),
    [`vuelos ${MES_E2E}`]: mes.vuelos,
    [`programación ${MES_E2E}`]: mes.programacion,
    [`horas importadas ${MES_E2E}`]: mes.horasImportadas,
    [`reporte archivado ${MES_E2E}`]: mes.reportes,
    ...(retencionActivada()
      ? {
          'aplazamientos de retención 2020-03/2020-04': await contar(
            c.from('retencion_pospuesta').select('id', cabeza).in('mes', MESES_RETENCION),
          ),
        }
      : {}),
  }
}
