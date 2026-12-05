/**
 * Genera los libros de diciembre con los datos de prueba reales para que Darío los compare en
 * Excel (Fase 7.1). No corre en `npm run test`: solo con SALIDA_PRUEBAS=1 y el volcado
 * salida-pruebas/datos-reales.json (consulta de solo lectura; ver la guía de la prueba manual
 * en ADR-0010). Usa el mismo servicio que la app, con la base simulada cargada con el volcado.
 */
import { controlSimulado, type FilaSimulada } from '@/test/supabaseSimulado'
import {
  abrirConExcelJs,
  filasDeTabla,
  generarSalidaDePruebas,
  guardarEnSalida,
  leerJsonDeSalida,
  leerPlantilla,
  partesXml,
  type NombrePlantilla,
} from '@/lib/excel/paraPruebas'
import { consultarDatosDeReportes, generarArchivo } from './reportesService'
import type { LibroAerocivil } from '../types'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const MES = '2026-12'
const LIBROS: LibroAerocivil[] = ['control', 'horas', 'cumplida', 'programada']
const PLANTILLAS: NombrePlantilla[] = ['control-vuelos', 'horas-pilotos', 'programacion-pilotos']

describe.runIf(generarSalidaDePruebas())(
  'salida-pruebas: libros de diciembre con datos reales',
  () => {
    it('genera los libros y exceljs los abre', async () => {
      const volcado = leerJsonDeSalida<Record<string, FilaSimulada[]>>('datos-reales.json')
      for (const [tabla, filas] of Object.entries(volcado)) controlSimulado.sembrar(tabla, filas)
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
          const nombre = PLANTILLAS.find((p) => url.includes(p)) as NombrePlantilla
          const bytes = leerPlantilla(nombre)
          return { ok: true, arrayBuffer: async () => bytes.slice().buffer }
        }),
      )
      const datos = await consultarDatosDeReportes(2026)
      for (const libro of LIBROS) {
        const archivo = await generarArchivo(libro, MES, datos, new Date())
        const ruta = guardarEnSalida(archivo.nombre, archivo.datos)
        const excel = await abrirConExcelJs(archivo.datos)
        console.info(
          `${ruta} · ${excel.worksheets.length} hojas · avisos: ${archivo.avisos.join(' ') || 'ninguno'}`,
        )
        expect(excel.worksheets.length).toBeGreaterThan(0)
        if (libro === 'control') {
          // Los vuelos se ven: ninguna fila oculta y todas dentro de la tabla de su hoja.
          const partes = await partesXml(archivo.datos)
          for (const hoja of excel.worksheets.map((w) => w.name).filter((n) => n !== 'DASHBOARD')) {
            const tabla = hoja === 'Resumen Vuelos' ? 'DatosConsolidados' : undefined
            const estado = filasDeTabla(partes, excel, hoja, tabla)
            console.info(
              `  ${hoja}: filas con datos ${estado.conDatos.join(', ') || 'ninguna'}; tabla hasta ${estado.ultima}`,
            )
            expect(estado.ocultas).toEqual([])
            for (const fila of estado.conDatos) {
              expect(fila).toBeGreaterThan(estado.encabezado)
              expect(fila).toBeLessThanOrEqual(estado.ultima)
            }
          }
        }
      }
      vi.unstubAllGlobals()
    })
  },
)
