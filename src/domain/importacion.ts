/**
 * Importación de los Excel anteriores de la compañía (Fase 8.2, ADR-0014): qué se carga, qué ya
 * está cargado y qué tiene problemas. Recibe lo que `importacionLectura.ts` leyó del archivo y
 * lo que ya hay en la base (catálogos) y devuelve la vista previa con contadores, la lista de
 * problemas por fila y la carga lista para enviar a la función `importar_libro` de la base.
 * Nada se escribe aquí: es la parte pura que hace posible mostrar la vista previa antes de cargar.
 *
 * Reglas (ADR-0014):
 * - Aeronaves: por matrícula, sin guion y sin importar mayúsculas. Si no existe, es un problema
 *   (nunca se crea sola).
 * - Tripulantes: por nombre, sin «Capt.», «CAP.», «INST.», sin tildes ni mayúsculas. Si no existe,
 *   es un problema que se resuelve eligiendo uno existente, creándolo u omitiéndolo.
 * - Aeropuertos: por código OACI; si no existe, se agrega en Aeropuertos y se vuelve a importar.
 * - Combustible (PROVISIONAL, pendiente de Duvan): los libros anteriores no dicen el tipo
 *   (Jet A1/AVGAS) ni, a veces, la unidad (lb/gal), y la base no admite combustible sin tipo: se
 *   carga vacío y el valor original queda en las observaciones.
 * - Vuelos repetidos: se reconocen por el número de vuelo de la aeronave, por hoja + encendido +
 *   ruta, o por fecha + ruta + tiempo total + piloto; no se vuelven a cargar.
 * - Horas: no se duplican (mismo tripulante y día); si el valor cambia, se actualiza y se muestra.
 * - Programación: solo el estado programado; lo que ya tenga otro valor en la app se conserva salvo
 *   que se confirme sobrescribir. El estado cumplido no se toca.
 *
 * Funciones puras: sin React, sin E/S.
 */
import {
  claveCorta,
  detectarArchivo,
  leerHoras,
  leerProgramacion,
  leerVuelos,
  nombreNormalizado,
  normalizarTexto,
  tipoDeVueloDeObservaciones,
  type CeldaNoReconocida,
  type DiaLeido,
  type HojaDetectada,
  type HojaLeida,
  type HoraLeida,
  type TipoDeArchivo,
  type VueloLeido,
} from './importacionLectura'
import type { EstadoProgramacion } from './programacion'
import { finDelMes, normalizarMatricula } from './reportesAerocivil'
import { formatearDuracion } from './tiempos'

// --- Lectura del archivo -------------------------------------------------------------------

/** Qué pasó con cada hoja del libro. */
export interface HojaDeArchivo {
  nombre: string
  tipo: TipoDeArchivo | null
  anioMes: string | null
  /** Filas de datos leídas (vuelos, horas o días programados). */
  cantidad: number
  /** Por qué no se importa la hoja (null si se lee). */
  nota: string | null
}

/** Todo lo que se pudo leer de un libro, sin compararlo todavía con la base. */
export interface ArchivoLeido {
  nombre: string
  tipo: TipoDeArchivo | null
  /** Por qué no se puede importar el archivo (null si se reconoció). */
  problema: string | null
  hojas: HojaDeArchivo[]
  vuelos: VueloLeido[]
  horas: HoraLeida[]
  dias: DiaLeido[]
  noReconocidas: CeldaNoReconocida[]
}

const NOTA_SIN_MES = 'No se pudo leer el mes (celda B9): la hoja no se importa.'
const NOTA_CUMPLIDA = 'Es la programación cumplida: solo se importa la programada.'
const NOTA_NO_ES_DE_DATOS = 'No es una hoja de datos: se ignora.'
const NOTA_SIN_MATRICULA =
  'Tiene la tabla de vuelos pero su nombre no trae la matrícula de una aeronave de la flota: se ignora (los vuelos se leen de la hoja de cada aeronave).'

/**
 * Reconoce el libro y lee las hojas de datos (paso 1 del flujo: subir y detectar). `flota`: las
 * matrículas registradas, para reconocer la hoja de cualquier aeronave de la flota (H-03).
 */
export function leerArchivo(
  nombre: string,
  hojas: readonly HojaLeida[],
  flota: readonly string[] = [],
): ArchivoLeido {
  const detectado = detectarArchivo(hojas, flota)
  const archivo: ArchivoLeido = {
    nombre,
    tipo: detectado.tipo,
    problema: detectado.problema,
    hojas: [],
    vuelos: [],
    horas: [],
    dias: [],
    noReconocidas: [],
  }
  if (detectado.tipo === null) {
    archivo.hojas = detectado.hojas.map((h) => ({ ...resumenDeHoja(h), cantidad: 0, nota: null }))
    return archivo
  }
  detectado.hojas.forEach((detectada, i) => {
    const hoja = hojas[i]
    const resumen = resumenDeHoja(detectada)
    if (detectada.tipo === null) {
      const nota = detectada.sinMatricula ? NOTA_SIN_MATRICULA : NOTA_NO_ES_DE_DATOS
      archivo.hojas.push({ ...resumen, cantidad: 0, nota })
    } else if (detectada.tipo === 'control') {
      const vuelos = leerVuelos(hoja, detectada.matricula ?? '')
      archivo.vuelos.push(...vuelos)
      archivo.hojas.push({ ...resumen, cantidad: vuelos.length, nota: null })
    } else if (detectada.cumplida) {
      archivo.hojas.push({ ...resumen, cantidad: 0, nota: NOTA_CUMPLIDA })
    } else if (detectada.anioMes === null) {
      archivo.hojas.push({ ...resumen, cantidad: 0, nota: NOTA_SIN_MES })
    } else if (detectada.tipo === 'horas') {
      const horas = leerHoras(hoja, detectada.anioMes)
      archivo.horas.push(...horas)
      archivo.hojas.push({ ...resumen, cantidad: horas.length, nota: null })
    } else {
      const { dias, noReconocidas } = leerProgramacion(hoja, detectada.anioMes)
      archivo.dias.push(...dias)
      archivo.noReconocidas.push(...noReconocidas)
      archivo.hojas.push({ ...resumen, cantidad: dias.length, nota: null })
    }
  })
  return archivo
}

const resumenDeHoja = (h: HojaDetectada): Pick<HojaDeArchivo, 'nombre' | 'tipo' | 'anioMes'> => ({
  nombre: h.nombre,
  tipo: h.tipo,
  anioMes: h.anioMes,
})

// --- Lo que ya hay en la base --------------------------------------------------------------

export interface AeronaveDelCatalogo {
  id: string
  matricula: string
}

export interface TripulanteDelCatalogo {
  id: string
  nombre: string
}

export interface VueloDelCatalogo {
  aeronaveId: string
  fecha: string
  pilotoId: string
  copilotoId: string | null
  numeroHoja: string | null
  horaEncendido: string | null
  origen: string
  destino: string
  tiempoTotalMin: number
  numeroVueloImportado: string | null
}

export interface HoraDelCatalogo {
  tripulanteId: string
  fecha: string
  minutos: number
}

export interface DiaDelCatalogo {
  tripulanteId: string
  fecha: string
  estadoProgramado: EstadoProgramacion | null
}

export interface CatalogosDeImportacion {
  aeronaves: readonly AeronaveDelCatalogo[]
  tripulantes: readonly TripulanteDelCatalogo[]
  /** Códigos OACI de la tabla de aeropuertos. */
  aeropuertos: readonly string[]
  vuelos: readonly VueloDelCatalogo[]
  horas: readonly HoraDelCatalogo[]
  dias: readonly DiaDelCatalogo[]
}

// --- Decisiones del usuario ----------------------------------------------------------------

/** Qué hacer con un nombre que no está entre los tripulantes. */
export type DecisionDeTripulante =
  { tipo: 'existente'; id: string } | { tipo: 'crear' } | { tipo: 'omitir' }

export interface DecisionesDeImportacion {
  /** Por nombre normalizado (`nombreNormalizado`). */
  tripulantes: Readonly<Record<string, DecisionDeTripulante>>
  /** Cambiar lo que ya tiene otro estado programado en la app (por defecto no). */
  sobrescribirProgramacion: boolean
}

// --- Resultado -----------------------------------------------------------------------------

export type EstadoDeFila = 'cargar' | 'actualizar' | 'duplicado' | 'conflicto' | 'problema'

export interface FilaDeVistaPrevia {
  hoja: string
  /** Fila en Excel (desde 1). */
  fila: number
  resumen: string
  estado: EstadoDeFila
  /** Por qué no se carga (cuando el estado es «problema»). */
  problemas: string[]
  /** Observaciones que no impiden cargar. */
  avisos: string[]
}

export interface Contadores {
  total: number
  cargar: number
  actualizar: number
  duplicados: number
  conflictos: number
  conProblemas: number
  /** Filas que se cargan pero traen avisos. */
  conAvisos: number
}

export interface PersonaDesconocida {
  /** Nombre normalizado: la clave de las decisiones. */
  clave: string
  /** Como está escrito en el libro la primera vez. */
  nombre: string
  usos: number
  cargo: 'piloto' | 'copiloto'
  /** Tripulantes con la misma primera y última palabra (o los que empatan en el nombre). */
  sugerencias: TripulanteDelCatalogo[]
  decision: DecisionDeTripulante | null
}

export interface ItemFaltante {
  codigo: string
  filas: number
}

export interface VueloParaCargar {
  fecha: string
  aeronave_id: string
  piloto_id: string | null
  piloto_clave: string | null
  copiloto_id: string | null
  copiloto_clave: string | null
  origen: string
  destino: string
  hora_encendido: string | null
  hora_apagado: string | null
  hora_despegue: string | null
  hora_aterrizaje: string | null
  tiempo_total_min: number
  tiempo_vuelo_min: number
  tipo_vuelo: string | null
  numero_hoja: string | null
  operador: string | null
  observaciones: string | null
  numero_vuelo_importado: string | null
}

export interface HoraParaCargar {
  tripulante_id: string | null
  tripulante_clave: string | null
  fecha: string
  minutos: number
}

export interface DiaParaCargar {
  tripulante_id: string | null
  tripulante_clave: string | null
  fecha: string
  estado: EstadoProgramacion
}

export interface TripulanteNuevo {
  clave: string
  nombre: string
  cargo: 'piloto' | 'copiloto'
}

export interface ResumenDeImportacion {
  meses: string[]
  contadores: Contadores
  tripulantes_nuevos: number
}

/** Lo que recibe la función `importar_libro` de la base. */
export interface CargaDeImportacion {
  archivo: string
  tipo: TipoDeArchivo
  sobrescribir_programacion: boolean
  resumen: ResumenDeImportacion
  tripulantes_nuevos: TripulanteNuevo[]
  vuelos: VueloParaCargar[]
  horas: HoraParaCargar[]
  programacion: DiaParaCargar[]
}

export interface VistaPrevia {
  tipo: TipoDeArchivo
  archivo: string
  hojas: HojaDeArchivo[]
  meses: string[]
  contadores: Contadores
  filas: FilaDeVistaPrevia[]
  desconocidos: PersonaDesconocida[]
  aeronavesFaltantes: ItemFaltante[]
  aeropuertosFaltantes: ItemFaltante[]
  carga: CargaDeImportacion
}

// --- Tripulantes ---------------------------------------------------------------------------

type Persona =
  | { tipo: 'id'; id: string }
  | { tipo: 'nuevo'; clave: string }
  | { tipo: 'omitido' }
  | { tipo: 'pendiente' }

type PersonaResuelta = Extract<Persona, { tipo: 'id' | 'nuevo' }>

/** Identificador de una persona resuelta, para comparar y armar claves. */
const claveDePersona = (p: PersonaResuelta): string => (p.tipo === 'id' ? p.id : `nuevo:${p.clave}`)

const TITULOS = new Set(['CAPT', 'CAP', 'INST'])

/** Nombre del libro sin «Capt.»/«CAP.»/«INST.» al inicio, con las mayúsculas originales. */
export function nombreSinTitulo(nombre: string): string {
  const palabras = nombre.trim().split(/\s+/)
  while (palabras.length > 1 && TITULOS.has(normalizarTexto(palabras[0]))) palabras.shift()
  return palabras.join(' ')
}

function crearResolutor(
  tripulantes: readonly TripulanteDelCatalogo[],
  decisiones: DecisionesDeImportacion['tripulantes'],
) {
  const idsPorNombre = new Map<string, string[]>()
  for (const t of tripulantes) {
    const clave = nombreNormalizado(t.nombre)
    idsPorNombre.set(clave, [...(idsPorNombre.get(clave) ?? []), t.id])
  }
  const desconocidos = new Map<string, PersonaDesconocida>()
  const usados = new Set<string>()

  const sugerenciasDe = (nombre: string): TripulanteDelCatalogo[] => {
    const corta = claveCorta(nombre)
    return tripulantes
      .filter((t) => claveCorta(t.nombre) === corta)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  }

  function resolver(nombre: string, cargo: 'piloto' | 'copiloto'): Persona {
    const clave = nombreNormalizado(nombre)
    const ids = idsPorNombre.get(clave)
    if (ids?.length === 1) return { tipo: 'id', id: ids[0] }
    const previa = desconocidos.get(clave)
    const desconocido: PersonaDesconocida = previa ?? {
      clave,
      nombre: nombre.trim(),
      usos: 0,
      cargo,
      sugerencias: sugerenciasDe(nombre),
      decision: decisiones[clave] ?? null,
    }
    desconocido.usos += 1
    if (cargo === 'piloto') desconocido.cargo = 'piloto'
    desconocidos.set(clave, desconocido)
    const decision = desconocido.decision
    if (decision === null) return { tipo: 'pendiente' }
    if (decision.tipo === 'existente') return { tipo: 'id', id: decision.id }
    if (decision.tipo === 'crear') return { tipo: 'nuevo', clave }
    return { tipo: 'omitido' }
  }

  return {
    resolver,
    desconocidos: () =>
      [...desconocidos.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    usar: (p: Persona) => {
      if (p.tipo === 'nuevo') usados.add(p.clave)
    },
    usados: () => usados,
  }
}

/** Por qué una persona no se pudo resolver (null si sí). */
function problemaDePersona(p: Persona, nombre: string, papel: string): string | null {
  if (p.tipo === 'pendiente') return `Falta resolver al tripulante «${nombre}» (${papel}).`
  if (p.tipo === 'omitido') return `El tripulante «${nombre}» (${papel}) se omitió: no se carga.`
  return null
}

// --- Vuelos --------------------------------------------------------------------------------

const LIMITE_DE_OBSERVACIONES = 2000

/** Nota con el combustible original, que no se carga (regla provisional). */
export function notaDeCombustible(
  combustible: readonly { titulo: string; valor: string }[],
): string {
  return combustible.length === 0
    ? ''
    : `Combustible original (sin tipo, no se cargó): ${combustible
        .map((c) => `${c.titulo}: ${c.valor}`)
        .join('; ')}`
}

interface DatosParaClaves {
  aeronaveId: string
  fecha: string
  numeroImportado: string | null
  hoja: string
  encendido: string | null
  origen: string
  destino: string
  totalMin: number
  piloto: string
}

/**
 * Claves con las que se reconoce un vuelo ya cargado (el mismo vuelo en la base y en el archivo
 * debe dar al menos una clave igual): número de vuelo de la aeronave, hoja + encendido + ruta, y
 * fecha + ruta + tiempo total + piloto.
 */
export function clavesDeVuelo(v: DatosParaClaves): string[] {
  const claves: string[] = []
  if (v.numeroImportado !== null) claves.push(`n|${v.aeronaveId}|${v.numeroImportado}`)
  if (v.hoja !== '' || v.encendido !== null) {
    claves.push(
      `h|${v.aeronaveId}|${v.fecha}|${v.hoja}|${v.encendido ?? ''}|${v.origen}|${v.destino}`,
    )
  }
  claves.push(`t|${v.aeronaveId}|${v.fecha}|${v.origen}|${v.destino}|${v.totalMin}|${v.piloto}`)
  return claves
}

const CODIGO_OACI = /^[A-Z]{4}$/

const sinVacio = (texto: string): string | null => (texto === '' ? null : texto)

// --- Estados de programación ---------------------------------------------------------------

const ETIQUETA_DE_ESTADO: Record<EstadoProgramacion, string> = {
  vuelo: 'Vuelo',
  reserva: 'Reserva',
  libre: 'Libre',
  simulador: 'Simulador',
  escuela_tierra: 'Escuela de tierra',
  blanco: 'Blanco',
  vacaciones: 'Vacaciones',
  operaciones: 'Operaciones',
}

// --- Análisis ------------------------------------------------------------------------------

function contar(filas: readonly FilaDeVistaPrevia[]): Contadores {
  const de = (estado: EstadoDeFila): number => filas.filter((f) => f.estado === estado).length
  return {
    total: filas.length,
    cargar: de('cargar'),
    actualizar: de('actualizar'),
    duplicados: de('duplicado'),
    conflictos: de('conflicto'),
    conProblemas: de('problema'),
    conAvisos: filas.filter(
      (f) => (f.estado === 'cargar' || f.estado === 'actualizar') && f.avisos.length > 0,
    ).length,
  }
}

const contarPor = (codigos: readonly string[]): ItemFaltante[] =>
  [...new Set(codigos)]
    .sort()
    .map((codigo) => ({ codigo, filas: codigos.filter((c) => c === codigo).length }))

const fila = (
  origen: { hoja: string; fila: number },
  resumen: string,
  estado: EstadoDeFila,
  problemas: string[] = [],
  avisos: string[] = [],
): FilaDeVistaPrevia => ({
  hoja: origen.hoja,
  fila: origen.fila,
  resumen,
  estado,
  problemas,
  avisos,
})

/**
 * Paso 2 del flujo: compara el archivo con la base y con las decisiones del usuario. No escribe
 * nada; se vuelve a llamar cada vez que el usuario cambia una decisión.
 */
export function analizarImportacion(
  archivo: ArchivoLeido & { tipo: TipoDeArchivo },
  catalogos: CatalogosDeImportacion,
  decisiones: DecisionesDeImportacion,
): VistaPrevia {
  const resolutor = crearResolutor(catalogos.tripulantes, decisiones.tripulantes)
  const filas: FilaDeVistaPrevia[] = []
  const vuelos: VueloParaCargar[] = []
  const horas: HoraParaCargar[] = []
  const programacion: DiaParaCargar[] = []
  const aeronavesFaltantes: string[] = []
  const aeropuertosFaltantes: string[] = []

  // --- vuelos
  const aeronavePorMatricula = new Map(
    catalogos.aeronaves.map((a) => [normalizarMatricula(a.matricula), a.id]),
  )
  const aeropuertos = new Set(catalogos.aeropuertos.map((c) => c.toUpperCase()))
  const clavesDeLaBase = new Set(
    catalogos.vuelos.flatMap((v) =>
      clavesDeVuelo({
        aeronaveId: v.aeronaveId,
        fecha: v.fecha,
        numeroImportado: v.numeroVueloImportado,
        hoja: (v.numeroHoja ?? '').trim(),
        encendido: v.horaEncendido?.slice(0, 5) ?? null,
        origen: v.origen,
        destino: v.destino,
        totalMin: v.tiempoTotalMin,
        piloto: v.pilotoId,
      }),
    ),
  )

  const clavesDelArchivo = new Set<string>()
  for (const v of archivo.vuelos) {
    const problemas = [...v.problemas]
    const avisos = [...v.avisos]
    const matricula = normalizarMatricula(v.matricula)
    const aeronaveId = aeronavePorMatricula.get(matricula)
    if (matricula === '') problemas.push('No tiene matrícula.')
    else if (aeronaveId === undefined) {
      problemas.push(`La aeronave ${v.matricula} no está registrada.`)
      aeronavesFaltantes.push(matricula)
    }
    for (const [papel, codigo] of [
      ['origen', v.origen],
      ['destino', v.destino],
    ] as const) {
      if (!CODIGO_OACI.test(codigo)) {
        problemas.push(`El ${papel} «${codigo}» no es un código OACI de 4 letras.`)
      } else if (!aeropuertos.has(codigo)) {
        problemas.push(`El aeropuerto ${codigo} (${papel}) no está registrado.`)
        aeropuertosFaltantes.push(codigo)
      }
    }
    let piloto: Persona = { tipo: 'pendiente' }
    if (v.piloto === '') problemas.push('No tiene piloto.')
    else {
      piloto = resolutor.resolver(v.piloto, 'piloto')
      const motivo = problemaDePersona(piloto, v.piloto, 'piloto')
      if (motivo !== null) problemas.push(motivo)
    }
    let copiloto: PersonaResuelta | null = null
    if (v.copiloto !== '') {
      const persona = resolutor.resolver(v.copiloto, 'copiloto')
      if (persona.tipo === 'pendiente') {
        problemas.push(`Falta resolver al tripulante «${v.copiloto}» (copiloto).`)
      } else if (persona.tipo === 'omitido') {
        avisos.push('El copiloto se omitió: el vuelo se carga sin copiloto.')
      } else {
        copiloto = persona
      }
    }
    const resumen = `${v.fecha ?? 'sin fecha'} · ${v.matricula || '—'} ${v.origen}→${v.destino} · ${
      v.totalMin === null ? '—' : formatearDuracion(v.totalMin)
    }`
    const origen = { hoja: v.hoja, fila: v.fila }
    if (
      (piloto.tipo === 'id' || piloto.tipo === 'nuevo') &&
      copiloto !== null &&
      claveDePersona(copiloto) === claveDePersona(piloto)
    ) {
      problemas.push('El piloto y el copiloto son la misma persona.')
    }
    if (problemas.length > 0) {
      filas.push(fila(origen, resumen, 'problema', problemas, avisos))
      continue
    }
    // Sin problemas, la fecha, el tiempo total, la aeronave y el piloto están resueltos.
    const fecha = v.fecha as string
    const totalMin = v.totalMin as number
    const pilotoResuelto = piloto as PersonaResuelta
    const aeronaveCargada = aeronaveId as string
    const claves = clavesDeVuelo({
      aeronaveId: aeronaveCargada,
      fecha,
      numeroImportado: v.numero === null ? null : `${fecha.slice(0, 4)}-${v.numero}`,
      hoja: v.numeroHoja ?? '',
      encendido: v.encendido,
      origen: v.origen,
      destino: v.destino,
      totalMin,
      piloto: claveDePersona(pilotoResuelto),
    })
    if (claves.some((c) => clavesDeLaBase.has(c))) {
      filas.push(
        fila(origen, resumen, 'duplicado', [], ['Ya está cargado: no se vuelve a cargar.']),
      )
      continue
    }
    if (claves.some((c) => clavesDelArchivo.has(c))) {
      filas.push(
        fila(origen, resumen, 'duplicado', [], ['Repetido en el archivo: no se vuelve a cargar.']),
      )
      continue
    }
    for (const c of claves) clavesDelArchivo.add(c)
    resolutor.usar(pilotoResuelto)
    if (copiloto !== null) resolutor.usar(copiloto)
    const nota = notaDeCombustible(v.combustible)
    if (nota !== '') {
      avisos.push(
        'Trae combustible sin tipo: se carga vacío y el valor original queda en las observaciones.',
      )
    }
    const observaciones = [v.observaciones, nota].filter((t) => t !== '').join('\n')
    vuelos.push({
      fecha,
      aeronave_id: aeronaveCargada,
      piloto_id: pilotoResuelto.tipo === 'id' ? pilotoResuelto.id : null,
      piloto_clave: pilotoResuelto.tipo === 'nuevo' ? pilotoResuelto.clave : null,
      copiloto_id: copiloto?.tipo === 'id' ? copiloto.id : null,
      copiloto_clave: copiloto?.tipo === 'nuevo' ? copiloto.clave : null,
      origen: v.origen,
      destino: v.destino,
      hora_encendido: v.encendido,
      hora_apagado: v.apagado,
      hora_despegue: v.despegue,
      hora_aterrizaje: v.aterrizaje,
      tiempo_total_min: totalMin,
      tiempo_vuelo_min: v.vueloMin ?? 0,
      tipo_vuelo: tipoDeVueloDeObservaciones(v.observaciones),
      numero_hoja: v.numeroHoja,
      operador: sinVacio(v.operador),
      observaciones: sinVacio(observaciones.slice(0, LIMITE_DE_OBSERVACIONES)),
      numero_vuelo_importado: v.numero === null ? null : `${fecha.slice(0, 4)}-${v.numero}`,
    })
    filas.push(fila(origen, resumen, 'cargar', [], avisos))
  }

  // --- horas
  const horasConocidas = new Map(
    catalogos.horas.map((h) => [`${h.tripulanteId}|${h.fecha}`, h.minutos]),
  )
  const conVuelosEnElMes = new Set(
    catalogos.vuelos.flatMap((v) =>
      [v.pilotoId, v.copilotoId].flatMap((id) =>
        id === null ? [] : [`${id}|${v.fecha.slice(0, 7)}`],
      ),
    ),
  )
  const horasDelArchivo = new Map<string, number>()
  for (const h of archivo.horas) {
    const persona = resolutor.resolver(h.nombre, 'piloto')
    const resumen = `${h.nombre} · ${h.fecha} · ${formatearDuracion(h.minutos)}`
    const origen = { hoja: h.hoja, fila: h.fila }
    const motivo = problemaDePersona(persona, h.nombre, 'horas')
    if (motivo !== null) {
      filas.push(fila(origen, resumen, 'problema', [motivo]))
      continue
    }
    const resuelta = persona as PersonaResuelta
    if (h.minutos > 1440) {
      filas.push(fila(origen, resumen, 'problema', ['Tiene más de 24 horas en un día.']))
      continue
    }
    const clave = `${claveDePersona(resuelta)}|${h.fecha}`
    const delArchivo = horasDelArchivo.get(clave)
    if (delArchivo !== undefined) {
      filas.push(
        delArchivo === h.minutos
          ? fila(
              origen,
              resumen,
              'duplicado',
              [],
              ['Repetido en el archivo: no se vuelve a cargar.'],
            )
          : fila(origen, resumen, 'problema', [
              `El archivo trae dos valores distintos para el mismo día (${formatearDuracion(delArchivo)} y ${formatearDuracion(h.minutos)}).`,
            ]),
      )
      continue
    }
    horasDelArchivo.set(clave, h.minutos)
    const previo = horasConocidas.get(clave)
    if (previo === h.minutos) {
      filas.push(
        fila(origen, resumen, 'duplicado', [], ['Ya está cargado: no se vuelve a cargar.']),
      )
      continue
    }
    const avisos: string[] = []
    if (previo !== undefined) {
      avisos.push(`Cambia de ${formatearDuracion(previo)} a ${formatearDuracion(h.minutos)}.`)
    }
    if (conVuelosEnElMes.has(`${claveDePersona(resuelta)}|${h.fecha.slice(0, 7)}`)) {
      avisos.push('No se sumará: el tripulante ya tiene vuelos registrados ese mes.')
    }
    resolutor.usar(resuelta)
    horas.push({
      tripulante_id: resuelta.tipo === 'id' ? resuelta.id : null,
      tripulante_clave: resuelta.tipo === 'nuevo' ? resuelta.clave : null,
      fecha: h.fecha,
      minutos: h.minutos,
    })
    filas.push(fila(origen, resumen, previo === undefined ? 'cargar' : 'actualizar', [], avisos))
  }

  // --- programación
  const diasConocidos = new Map(
    catalogos.dias.map((d) => [`${d.tripulanteId}|${d.fecha}`, d.estadoProgramado]),
  )
  const diasDelArchivo = new Map<string, EstadoProgramacion>()
  for (const celda of archivo.noReconocidas) {
    filas.push(
      fila(
        { hoja: celda.hoja, fila: celda.fila },
        `${celda.nombre} · ${celda.fecha} · «${celda.texto}»`,
        'problema',
        [`«${celda.texto}» no se reconoce como un estado de programación.`],
      ),
    )
  }
  for (const d of archivo.dias) {
    const persona = resolutor.resolver(d.nombre, 'piloto')
    const resumen = `${d.nombre} · ${d.fecha} · ${ETIQUETA_DE_ESTADO[d.estado]}`
    const origen = { hoja: d.hoja, fila: d.fila }
    const motivo = problemaDePersona(persona, d.nombre, 'programación')
    if (motivo !== null) {
      filas.push(fila(origen, resumen, 'problema', [motivo]))
      continue
    }
    const resuelta = persona as PersonaResuelta
    const clave = `${claveDePersona(resuelta)}|${d.fecha}`
    const delArchivo = diasDelArchivo.get(clave)
    if (delArchivo !== undefined) {
      filas.push(
        delArchivo === d.estado
          ? fila(
              origen,
              resumen,
              'duplicado',
              [],
              ['Repetido en el archivo: no se vuelve a cargar.'],
            )
          : fila(origen, resumen, 'problema', [
              `El archivo trae dos estados distintos para el mismo día (${ETIQUETA_DE_ESTADO[delArchivo]} y ${ETIQUETA_DE_ESTADO[d.estado]}).`,
            ]),
      )
      continue
    }
    diasDelArchivo.set(clave, d.estado)
    const previo = diasConocidos.get(clave)
    if (previo === d.estado) {
      filas.push(
        fila(origen, resumen, 'duplicado', [], ['Ya está programado: no se vuelve a cargar.']),
      )
      continue
    }
    if (previo !== undefined && previo !== null && !decisiones.sobrescribirProgramacion) {
      filas.push(
        fila(
          origen,
          resumen,
          'conflicto',
          [],
          [
            `Ya tiene «${ETIQUETA_DE_ESTADO[previo]}» en la app: se conserva (marque «Sobrescribir» para cambiarlo).`,
          ],
        ),
      )
      continue
    }
    resolutor.usar(resuelta)
    programacion.push({
      tripulante_id: resuelta.tipo === 'id' ? resuelta.id : null,
      tripulante_clave: resuelta.tipo === 'nuevo' ? resuelta.clave : null,
      fecha: d.fecha,
      estado: d.estado,
    })
    const cambia = previo !== undefined && previo !== null
    filas.push(
      fila(
        origen,
        resumen,
        cambia ? 'actualizar' : 'cargar',
        [],
        cambia
          ? [`Cambia de «${ETIQUETA_DE_ESTADO[previo]}» a «${ETIQUETA_DE_ESTADO[d.estado]}».`]
          : [],
      ),
    )
  }

  const desconocidos = resolutor.desconocidos()
  const tripulantesNuevos: TripulanteNuevo[] = desconocidos
    .filter((d) => resolutor.usados().has(d.clave))
    .map((d) => ({ clave: d.clave, nombre: nombreSinTitulo(d.nombre), cargo: d.cargo }))
  const contadores = contar(filas)
  const fechas = [
    ...archivo.vuelos.map((v) => v.fecha ?? ''),
    ...archivo.horas.map((h) => h.fecha),
    ...archivo.dias.map((d) => d.fecha),
  ]
  const meses = [...new Set(fechas.filter((f) => f !== '').map((f) => f.slice(0, 7)))].sort()
  return {
    tipo: archivo.tipo,
    archivo: archivo.nombre,
    hojas: archivo.hojas,
    meses,
    contadores,
    filas,
    desconocidos,
    aeronavesFaltantes: contarPor(aeronavesFaltantes),
    aeropuertosFaltantes: contarPor(aeropuertosFaltantes),
    carga: {
      archivo: archivo.nombre,
      tipo: archivo.tipo,
      sobrescribir_programacion: decisiones.sobrescribirProgramacion,
      resumen: { meses, contadores, tripulantes_nuevos: tripulantesNuevos.length },
      tripulantes_nuevos: tripulantesNuevos,
      vuelos,
      horas,
      programacion,
    },
  }
}

/** ¿Hay algo que cargar? (el botón «Confirmar y cargar» se activa solo entonces). */
export const hayQueCargar = (vista: VistaPrevia): boolean =>
  vista.contadores.cargar + vista.contadores.actualizar > 0

/**
 * Fechas que hay que consultar en la base para comparar con el archivo: del primer día del primer
 * mes al último día del último mes (los meses completos, porque las horas se comparan con los
 * vuelos del mes). null si el archivo no trae ninguna fecha.
 */
export function rangoDeFechas(archivo: ArchivoLeido): { desde: string; hasta: string } | null {
  const fechas = [
    ...archivo.vuelos.map((v) => v.fecha ?? ''),
    ...archivo.horas.map((h) => h.fecha),
    ...archivo.dias.map((d) => d.fecha),
  ]
    .filter((f) => f !== '')
    .sort()
  if (fechas.length === 0) return null
  return {
    desde: `${fechas[0].slice(0, 7)}-01`,
    hasta: finDelMes(fechas[fechas.length - 1].slice(0, 7)),
  }
}

/**
 * Decisiones con las que arranca la pantalla: cada nombre desconocido que tiene UN solo parecido
 * (misma primera y última palabra) queda asociado a ese tripulante; el usuario lo ve y puede
 * cambiarlo. Los demás quedan sin decidir.
 */
export function decisionesSugeridas(vista: VistaPrevia): DecisionesDeImportacion['tripulantes'] {
  return Object.fromEntries(
    vista.desconocidos
      .filter((d) => d.sugerencias.length === 1)
      .map((d): [string, DecisionDeTripulante] => [
        d.clave,
        { tipo: 'existente', id: d.sugerencias[0].id },
      ]),
  )
}
