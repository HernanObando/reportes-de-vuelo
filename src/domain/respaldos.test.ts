import { describe, expect, it } from 'vitest'
import {
  archivosHuerfanos,
  BUCKETS_A_REVISAR,
  bytesDeObjetos,
  claveDeObjeto,
  contenidoDelRespaldo,
  MARGEN_DE_SUBIDA_MIN,
  nombreDeArchivoDeRespaldo,
  rutaDeRespaldo,
  TABLAS_DEL_RESPALDO,
  tamanoLegible,
  totalDeFilas,
  VERSION_DEL_RESPALDO,
  type ObjetoDeStorage,
  type TablaDelRespaldo,
} from './respaldos'

const tablasVacias = (): Record<TablaDelRespaldo, unknown[]> =>
  Object.fromEntries(TABLAS_DEL_RESPALDO.map((t) => [t, [] as unknown[]])) as Record<
    TablaDelRespaldo,
    unknown[]
  >

describe('respaldo', () => {
  it('incluye todas las tablas de datos y no la lista de respaldos', () => {
    expect(TABLAS_DEL_RESPALDO).toContain('vuelos')
    expect(TABLAS_DEL_RESPALDO).toContain('auditoria')
    expect(TABLAS_DEL_RESPALDO).toContain('horas_previas_tripulante')
    // Fase 9.3c: los datos de texto de la firma sí; la imagen no (no es una tabla).
    expect(TABLAS_DEL_RESPALDO.indexOf('documentos')).toBeLessThan(
      TABLAS_DEL_RESPALDO.indexOf('solicitudes_certificado'),
    )
    expect(TABLAS_DEL_RESPALDO.indexOf('solicitudes_certificado')).toBeLessThan(
      TABLAS_DEL_RESPALDO.indexOf('documentos_firmados'),
    )
    // Las sesiones de simulador antes de adjuntos (adjuntos las referencia).
    // Vuelos externos (Fase 9.3b): antes que adjuntos, que los referencia.
    expect(TABLAS_DEL_RESPALDO.indexOf('vuelos_externos')).toBeLessThan(
      TABLAS_DEL_RESPALDO.indexOf('adjuntos'),
    )
    expect(TABLAS_DEL_RESPALDO.indexOf('sesiones_simulador')).toBeLessThan(
      TABLAS_DEL_RESPALDO.indexOf('adjuntos'),
    )
    expect(TABLAS_DEL_RESPALDO).not.toContain('respaldos')
  })

  it('arma el contenido con la fecha y los conteos', () => {
    const tablas = tablasVacias()
    tablas.vuelos = [{ id: 1 }, { id: 2 }]
    tablas.aeronaves = [{ id: 'a' }]
    const c = contenidoDelRespaldo(new Date('2026-12-06T15:30:00Z'), tablas)
    expect(c.aplicacion).toBe('reportes-vuelo')
    expect(c.version).toBe(VERSION_DEL_RESPALDO)
    expect(c.creado).toBe('2026-12-06T15:30:00.000Z')
    expect(c.conteos.vuelos).toBe(2)
    expect(c.conteos.tripulantes).toBe(0)
    expect(totalDeFilas(c.conteos)).toBe(3)
    expect(c.tablas.vuelos).toHaveLength(2)
  })

  it('nombra el archivo con la fecha y hora de Colombia', () => {
    // 2026-12-07 03:05 UTC = 2026-12-06 22:05 en Bogotá
    expect(nombreDeArchivoDeRespaldo(new Date('2026-12-07T03:05:00Z'))).toBe(
      'respaldo-2026-12-06-2205.json',
    )
  })

  it('la ruta en el bucket es <id>.json', () => {
    expect(rutaDeRespaldo('abc')).toBe('abc.json')
  })

  it('escribe el tamaño en B, KB, MB y GB', () => {
    expect(tamanoLegible(0)).toBe('0 B')
    expect(tamanoLegible(850)).toBe('850 B')
    expect(tamanoLegible(1536)).toBe('1,5 KB')
    expect(tamanoLegible(3.2 * 1024 * 1024)).toBe('3,2 MB')
    expect(tamanoLegible(5 * 1024 ** 3)).toBe('5,0 GB')
    expect(tamanoLegible(2048 * 1024 ** 3)).toBe('2048,0 GB')
  })
})

describe('archivos huérfanos', () => {
  const AHORA = new Date('2026-12-06T12:00:00Z')
  const o = (
    bucket: string,
    ruta: string,
    tamanoBytes: number | null = 10,
    creado: string | null = '2026-12-01T00:00:00Z',
  ): ObjetoDeStorage => ({ bucket, ruta, tamanoBytes, creado })

  it('revisa los buckets de archivos de la aplicación', () => {
    expect(BUCKETS_A_REVISAR).toHaveLength(7)
    expect(BUCKETS_A_REVISAR).toContain('simulador-certificados')
    expect(BUCKETS_A_REVISAR).toContain('vuelos-externos-soportes')
  })

  it('devuelve solo los archivos sin fila y nunca uno con fila', () => {
    const conFila = new Set([
      claveDeObjeto('vuelos-adjuntos', 'v1/a.pdf'),
      claveDeObjeto('reportes', 'documentos/d1/c.pdf'),
    ])
    const huerfanos = archivosHuerfanos(
      [
        o('vuelos-adjuntos', 'v1/a.pdf'),
        o('vuelos-adjuntos', 'v1/b.pdf'),
        o('reportes', 'documentos/d1/c.pdf'),
        o('respaldos', 'z.json'),
        o('reportes', 'mensuales/2026-01/x.pdf'),
      ],
      conFila,
      AHORA,
    )
    expect(huerfanos.map((h) => `${h.bucket}/${h.ruta}`)).toEqual([
      'reportes/mensuales/2026-01/x.pdf',
      'respaldos/z.json',
      'vuelos-adjuntos/v1/b.pdf',
    ])
  })

  it('la misma ruta en otro bucket no cuenta como que tiene fila', () => {
    const conFila = new Set([claveDeObjeto('vuelos-adjuntos', 'x/a.pdf')])
    expect(archivosHuerfanos([o('reportes', 'x/a.pdf')], conFila, AHORA)).toHaveLength(1)
  })

  it('ordena por ruta dentro de un mismo bucket', () => {
    const r = archivosHuerfanos([o('reportes', 'b'), o('reportes', 'a')], new Set(), AHORA)
    expect(r.map((x) => x.ruta)).toEqual(['a', 'b'])
  })

  it('no muestra los archivos recién subidos (pueden ser una subida en curso)', () => {
    const hace = (min: number) => new Date(AHORA.getTime() - min * 60_000).toISOString()
    const r = archivosHuerfanos(
      [
        o('reportes', 'reciente', 10, hace(MARGEN_DE_SUBIDA_MIN - 1)),
        o('reportes', 'justo', 10, hace(MARGEN_DE_SUBIDA_MIN)),
        o('reportes', 'viejo', 10, hace(60)),
        o('reportes', 'sin-fecha', 10, null),
      ],
      new Set(),
      AHORA,
    )
    expect(r.map((x) => x.ruta)).toEqual(['justo', 'sin-fecha', 'viejo'])
  })

  it('suma los tamaños conocidos', () => {
    expect(bytesDeObjetos([o('r', 'a', 100), o('r', 'b', null), o('r', 'c', 5)])).toBe(105)
    expect(bytesDeObjetos([])).toBe(0)
  })
})
