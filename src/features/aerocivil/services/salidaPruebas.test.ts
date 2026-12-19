/// <reference types="node" />
/**
 * Genera los libros de diciembre con los datos de prueba reales para que Darío los compare en
 * Excel (Fase 7.1), sus PDF (Fase 7.2, ADR-0011) y las cartas de la Fase 7.3 (certificación de
 * PRUEBA Piloto y estadística de diciembre, ADR-0012) y, desde la Fase 9.3c (ADR-0022), ejemplos
 * FIRMADOS con la firma y el nombre FICTICIOS de src/test/firmaFicticia.ts. No corre en `npm run test`: solo con
 * SALIDA_PRUEBAS=1 y el volcado salida-pruebas/datos-reales-7-3.json (consulta de solo lectura;
 * ver ADR-0010 y ADR-0012). Usa los mismos servicios que la app, con la base simulada cargada con
 * el volcado.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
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
import { leerPdf } from '@/lib/pdf/paraPruebas'
import { procesarFirma } from '@/domain/firmaDirector'
import {
  codificarPng,
  NOMBRE_FICTICIO_DEL_DIRECTOR,
  pixelesDeFirmaFicticia,
} from '@/test/firmaFicticia'
import { consultarDatosDeReportes, generarArchivo, generarPdf } from './reportesService'
import {
  consultarTripulantesCertificables,
  generarCartaDeEstadistica,
  generarCertificacion,
} from './cartasService'
import type { LibroAerocivil, LibroPdf } from '../types'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const MES = '2026-12'
const LIBROS: LibroAerocivil[] = ['control', 'horas', 'cumplida', 'programada']
const PDFS: LibroPdf[] = ['control', 'horas', 'cumplida']
const PLANTILLAS: NombrePlantilla[] = ['control-vuelos', 'horas-pilotos', 'programacion-pilotos']

/** Firma ficticia procesada como en la app: fondo transparente y sin márgenes. */
function firmaFicticiaProcesada() {
  const procesada = procesarFirma({ datos: pixelesDeFirmaFicticia(), ancho: 360, alto: 120 })
  if (!procesada) throw new Error('La firma ficticia quedó vacía.')
  return {
    png: codificarPng(procesada.datos, procesada.ancho, procesada.alto),
    ancho: procesada.ancho,
    alto: procesada.alto,
  }
}

describe.runIf(generarSalidaDePruebas())(
  'salida-pruebas: libros de diciembre con datos reales',
  () => {
    it('genera los libros y exceljs los abre', async () => {
      const volcado = leerJsonDeSalida<Record<string, FilaSimulada[]>>('datos-reales-7-3.json')
      for (const [tabla, filas] of Object.entries(volcado)) controlSimulado.sembrar(tabla, filas)
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
          const nombre = PLANTILLAS.find((p) => url.includes(p))
          const letra = /(Carlito|LiberationSans)-[A-Za-z]+\.ttf/.exec(url)?.[0]
          const bytes = nombre
            ? leerPlantilla(nombre)
            : new Uint8Array(readFileSync(resolve(process.cwd(), 'src/assets/fuentes', letra!)))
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
      for (const libro of PDFS) {
        const resultado = await generarPdf(libro, MES, datos, new Date())
        if (resultado.tipo === 'sin_datos') {
          console.info(`PDF de ${libro}: ${resultado.mensaje}`)
          continue
        }
        const { archivo } = resultado
        const ruta = guardarEnSalida(archivo.nombre, archivo.datos)
        const pdf = await leerPdf(archivo.datos)
        console.info(
          `${ruta} · ${pdf.paginas} páginas · ${Math.round(archivo.datos.length / 1024)} KB · avisos: ${archivo.avisos.join(' ') || 'ninguno'}`,
        )
        expect(pdf.paginas).toBeGreaterThan(0)
      }
      // Cartas de la Fase 7.3.
      const ahora = new Date()
      const tripulantes = await consultarTripulantesCertificables()
      const piloto = tripulantes.find((t) => t.nombre === 'PRUEBA Piloto')
      expect(piloto).toBeDefined()
      const certificacion = await generarCertificacion(
        { tripulanteId: piloto!.id, desde: `${MES}-01`, hasta: `${MES}-31`, destinatario: '' },
        tripulantes,
        ahora,
      )
      const { estadistica, ...carta } = await generarCartaDeEstadistica(MES, datos, '', ahora)
      for (const archivo of [certificacion, carta]) {
        const ruta = guardarEnSalida(archivo.nombre, archivo.datos)
        const pdf = await leerPdf(archivo.datos)
        console.info(
          `${ruta} · ${pdf.paginas} páginas · ${Math.round(archivo.datos.length / 1024)} KB`,
        )
        expect(pdf.paginas).toBeGreaterThan(0)
      }
      console.info(`Estadística de ${MES}: ${JSON.stringify(estadistica)}`)
      vi.unstubAllGlobals()
    }, 120_000)

    it('ejemplos firmados con la firma y el nombre ficticios (Fase 9.3c)', async () => {
      controlSimulado.reiniciar()
      const volcado = leerJsonDeSalida<Record<string, FilaSimulada[]>>('datos-reales-7-3.json')
      for (const [tabla, filas] of Object.entries(volcado)) {
        // Nunca el nombre real del director en los ejemplos: el ficticio.
        controlSimulado.sembrar(
          tabla,
          tabla === 'compania'
            ? filas.map((f) => ({ ...f, director_operaciones: NOMBRE_FICTICIO_DEL_DIRECTOR }))
            : filas,
        )
      }
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
          const nombre = PLANTILLAS.find((p) => url.includes(p))
          const letra = /(Carlito|LiberationSans)-[A-Za-z]+\.ttf/.exec(url)?.[0]
          const bytes = nombre
            ? leerPlantilla(nombre)
            : new Uint8Array(readFileSync(resolve(process.cwd(), 'src/assets/fuentes', letra!)))
          return { ok: true, arrayBuffer: async () => bytes.slice().buffer }
        }),
      )
      const firma = firmaFicticiaProcesada()
      guardarEnSalida('EJEMPLO_FIRMA_FICTICIA.png', firma.png)
      const datos = await consultarDatosDeReportes(2026)
      const ahora = new Date()
      const tripulantes = await consultarTripulantesCertificables()
      const piloto = tripulantes.find((t) => t.nombre === 'PRUEBA Piloto')
      expect(piloto).toBeDefined()
      const certificacion = await generarCertificacion(
        { tripulanteId: piloto!.id, desde: `${MES}-01`, hasta: `${MES}-31`, destinatario: '' },
        tripulantes,
        ahora,
        { firma },
      )
      const carta = await generarCartaDeEstadistica(MES, datos, '', ahora, firma)
      const horas = await generarArchivo('horas', MES, datos, ahora, firma)
      const horasPdf = await generarPdf('horas', MES, datos, ahora, firma)
      const archivos = [certificacion, carta, horas]
      if (horasPdf.tipo === 'archivo') archivos.push(horasPdf.archivo)
      for (const archivo of archivos) {
        const ruta = guardarEnSalida(`EJEMPLO_FIRMADO_${archivo.nombre}`, archivo.datos)
        console.info(`${ruta} · ${Math.round(archivo.datos.length / 1024)} KB`)
        expect(archivo.datos.length).toBeGreaterThan(0)
      }
      vi.unstubAllGlobals()
    }, 120_000)
  },
)
