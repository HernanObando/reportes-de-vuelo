/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { huellasDeLosLibros, type Huellas } from './huellas'

/**
 * `huellas.referencia.json`: huellas de los libros generados ANTES de la Fase 7.3 (antes de
 * mover las celdas al mapa de plantillas). Con el mapa, los libros salieron idénticos parte por
 * parte; luego los festivos solo cambiaron las hojas de mes y la hoja de la lista de festivos.
 */
const REFERENCIA = JSON.parse(
  readFileSync(resolve(process.cwd(), 'src/lib/excel/huellas.referencia.json'), 'utf8'),
) as Record<string, Huellas>

const distintas = (antes: Huellas, despues: Huellas): string[] =>
  [...new Set([...Object.keys(antes), ...Object.keys(despues)])]
    .filter((parte) => antes[parte] !== despues[parte])
    .sort()

describe('mapa de plantillas: los libros no cambian salvo los festivos', () => {
  it('CONTROL es idéntico; HORAS y PROGRAMACIÓN solo cambian sus hojas', async () => {
    const actuales = await huellasDeLosLibros()
    expect(Object.keys(actuales).sort()).toEqual(Object.keys(REFERENCIA).sort())
    expect(distintas(REFERENCIA.control, actuales.control)).toEqual([])
    for (const libro of ['horas', 'cumplida', 'programada']) {
      const cambiadas = distintas(REFERENCIA[libro], actuales[libro])
      // 12 hojas de mes + la copia de diciembre (7 pilotos) + la lista de festivos.
      expect(cambiadas).toHaveLength(14)
      for (const parte of cambiadas) expect(parte).toMatch(/^xl\/worksheets\/sheet\d+\.xml$/)
    }
  }, 60_000)
})
