import type { VueloParaHoras } from '@/domain/horas'
import {
  aeronavesDelControl,
  filasDeControl,
  mesesDeHoras,
  mesesDeProgramacion,
  serialDeFecha,
  type AeronaveParaReporte,
  type VueloParaReporte,
} from '@/domain/reportesAerocivil'
import {
  ErrorDePlantilla,
  generarLibroControl,
  generarLibroHoras,
  generarLibroProgramacion,
} from '@/lib/excel'
import { leerPlantilla } from '@/lib/excel/paraPruebas'
import { A3_HORIZONTAL, CARTA_HORIZONTAL, generarPdfDeLibro, type FuentesPdf } from './index'
import { fuentesIncrustadas, leerFuentes, leerPdf } from './paraPruebas'

/**
 * PDF de los libros llenados por los generadores de la Fase 7.1 con las plantillas reales. El
 * PDF se lee con otra librería (pdfjs-dist) para comprobar páginas, textos y letra.
 */

const ESPERA = 60_000
const encabezado = { codigo: 'COD-1', revision: 'Rev. 1', fechaRevision: 'Mayo de 2026' }
// 7 pilotos con horas en diciembre (más de los 5 que caben en una hoja).
const pilotos = Array.from({ length: 7 }, (_, i) => ({
  id: `p${i + 1}`,
  nombre: `PILOTO ${i + 1}`,
}))
const vuelosDeHoras: VueloParaHoras[] = pilotos.map((p, i) => ({
  fecha: `2026-12-0${i + 1}`,
  pilotoId: p.id,
  copilotoId: null,
  // P1: 11 h en un día = 122 % del límite diario de 9 h → ROJO.
  tiempoTotalMin: i === 0 ? 660 : 60,
}))

let fuentes: FuentesPdf
beforeAll(() => {
  fuentes = leerFuentes()
})

const textoDe = (paginas: string[][], n: number) => paginas[n].join(' ')

describe('generarPdfDeLibro con las plantillas de la compañía', () => {
  it(
    'HORAS: la hoja del mes y la extra en carta horizontal, con horas, fatiga y la letra incrustada',
    async () => {
      const libro = await generarLibroHoras(leerPlantilla('horas-pilotos'), {
        encabezado,
        meses: mesesDeHoras(pilotos, vuelosDeHoras, [], '2026-12'),
      })
      const pdf = await generarPdfDeLibro(
        libro.datos,
        [
          { hoja: 'DICIEMBRE', ultimaFila: 30 },
          { hoja: 'DICIEMBRE (2)', ultimaFila: 30 },
        ],
        { pagina: CARTA_HORIZONTAL, fuentes, titulo: 'Horas de prueba' },
      )
      expect(pdf.avisos).toEqual([])
      expect(pdf.paginas).toBe(2)
      const leido = await leerPdf(pdf.datos)
      expect(leido.paginas).toBe(2)
      expect(leido.tamanos).toEqual([
        { ancho: 792, alto: 612 },
        { ancho: 792, alto: 612 },
      ])
      const primera = textoDe(leido.textos, 0)
      expect(primera).toContain('REGISTRO MENSUAL HORAS DE VUELO PILOTOS')
      expect(primera).toContain('Capt. PILOTO 1')
      expect(primera).toContain('11:00')
      expect(primera).toContain('ROJO 122 %')
      expect(primera).toContain('01/12/2026')
      expect(primera).not.toContain('PILOTO 6')
      const segunda = textoDe(leido.textos, 1)
      expect(segunda).toContain('Capt. PILOTO 6')
      expect(segunda).toContain('Capt. PILOTO 7')
      expect(segunda).toContain('VERDE 11 %')

      // Carlito incrustada con su archivo .ttf (no una letra del sistema).
      const letras = await fuentesIncrustadas(pdf.datos)
      expect(letras.length).toBeGreaterThan(0)
      for (const letra of letras) {
        expect(letra.nombre).toMatch(/^Carlito/)
        expect(letra.conArchivo).toBe(true)
      }
    },
    ESPERA,
  )

  it(
    'CONTROL: muchos vuelos en A3 horizontal, varias páginas con el encabezado repetido',
    async () => {
      const aeronaves: AeronaveParaReporte[] = [
        { id: 'a1', matricula: 'HK5429', modelo: 'C208B', activa: true },
      ]
      const vuelos: VueloParaReporte[] = Array.from({ length: 90 }, (_, i) => ({
        referenciaHoraria: 'COL',
        fecha: '2026-12-04',
        numeroHoja: String(100 + i),
        aeronaveId: 'a1',
        origen: 'SKBO',
        destino: 'SKAR',
        horaEncendido: '15:10:00',
        horaApagado: '16:54:00',
        horaDespegue: '15:24:00',
        horaAterrizaje: '16:49:00',
        tiempoTotalMin: 104,
        tiempoVueloMin: 85,
        pilotoId: 'p1',
        copilotoId: 'p2',
        operador: 'PRUEBA Operador',
        observaciones: null,
      }))
      const filas = filasDeControl(vuelos, aeronaves, pilotos, '2026-12')
      const libro = await generarLibroControl(leerPlantilla('control-vuelos'), {
        encabezado,
        filas,
        aeronaves: aeronavesDelControl(aeronaves, filas),
        generadoSerial: serialDeFecha('2026-12-05'),
        generadoTexto: '05/12/2026 09:00',
      })
      const conVuelos = libro.hojasDeAeronaves.filter((h) => h.vuelos > 0)
      expect(conVuelos).toEqual([{ hoja: 'TEXTRON GRAND CARAVAN HK-5429', vuelos: 90 }])
      const pdf = await generarPdfDeLibro(
        libro.datos,
        conVuelos.map((h) => ({
          hoja: h.hoja,
          ultimaFila: 11 + h.vuelos,
          ultimaColumna: 18,
          filasDeEncabezado: 11,
        })),
        { pagina: A3_HORIZONTAL, fuentes, titulo: 'Control de prueba' },
      )
      expect(pdf.avisos).toEqual([])
      const leido = await leerPdf(pdf.datos)
      expect(leido.paginas).toBeGreaterThan(1)
      expect(leido.tamanos[0]).toEqual({ ancho: 1190.55, alto: 841.89 })
      for (let n = 0; n < leido.paginas; n++) {
        const pagina = textoDe(leido.textos, n)
        expect(pagina).toContain('CONTROL DE OPERACIONES AEREAS')
        expect(pagina).toContain('Matricula')
        expect(pagina).toContain('HK5429')
        expect(pagina).toContain('Capt. PILOTO 1')
      }
      // La fecha larga del encabezado (I2), como la muestra Excel en español.
      expect(textoDe(leido.textos, 0)).toContain('sábado, 5 de diciembre de 2026')
      // Cada vuelo sale una vez: las hojas N° 100 a 189 repartidas en las páginas.
      const hojas = leido.textos.flat().filter((t) => /^1[0-8]\d$/.test(t))
      expect(new Set(hojas).size).toBe(90)
    },
    ESPERA,
  )

  it(
    'PROGRAMACIÓN CUMPLIDA: la hoja del mes y la extra, con las letras de los estados',
    async () => {
      const libro = await generarLibroProgramacion(leerPlantilla('programacion-pilotos'), {
        encabezado,
        variante: 'cumplida',
        meses: mesesDeProgramacion(
          pilotos,
          pilotos.map((p) => ({
            tripulanteId: p.id,
            fecha: '2026-12-02',
            estadoProgramado: 'vuelo',
            estadoCumplido: 'reserva',
          })),
          [],
          [],
          2026,
          'cumplida',
        ),
      })
      const pdf = await generarPdfDeLibro(libro.datos, [{ hoja: 'DIC' }, { hoja: 'DIC (2)' }], {
        pagina: CARTA_HORIZONTAL,
        fuentes,
        titulo: 'Programación de prueba',
      })
      expect(pdf.avisos).toEqual([])
      const leido = await leerPdf(pdf.datos)
      expect(leido.paginas).toBe(2)
      expect(textoDe(leido.textos, 0)).toContain('PROGRAMACION CUMPLIDA PILOTOS')
      expect(textoDe(leido.textos, 0)).toContain('Capt. PILOTO 1')
      expect(leido.textos[0]).toContain('R')
      expect(textoDe(leido.textos, 1)).toContain('Capt. PILOTO 7')
    },
    ESPERA,
  )

  it('si el libro no es un .xlsx o no tiene la hoja, lanza ErrorDePlantilla', async () => {
    const opciones = { pagina: CARTA_HORIZONTAL, fuentes, titulo: 'x' }
    await expect(
      generarPdfDeLibro(new Uint8Array([1, 2, 3]), [{ hoja: 'DIC' }], opciones),
    ).rejects.toBeInstanceOf(ErrorDePlantilla)
    await expect(
      generarPdfDeLibro(leerPlantilla('programacion-pilotos'), [{ hoja: 'NO EXISTE' }], opciones),
    ).rejects.toThrow('El libro no tiene la hoja «NO EXISTE».')
  })
})
