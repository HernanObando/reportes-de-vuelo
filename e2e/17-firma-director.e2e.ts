/**
 * Firma del Director de operaciones (Fase 9.3c, ADR-0022), con una firma FICTICIA generada por
 * código (src/test/firmaFicticia.ts) y datos del mes de trabajo (marzo de 2031).
 *
 * Seguridad de los datos de Darío: la prueba solo sube la firma ficticia si NO hay ninguna firma
 * cargada, y solo escribe el nombre ficticio si el nombre está vacío (firmaE2E.ts lo deshace al
 * final). Si ya hay una firma, las pruebas que firman se saltan (no se reemplaza ni se usa una
 * firma que no creó la prueba). Las solicitudes llevan el motivo «E2E-» y se borran al final.
 *
 * Verifica: el admin no ve la casilla «Incluir mi firma»; la contraseña incorrecta no firma; el
 * piloto (ni el admin) puede leer el bucket «firmas»; el flujo de una solicitud aprobada y otra
 * rechazada; el registro de documentos firmados.
 */
import { randomUUID } from 'node:crypto'
import { expect, type Page } from '@playwright/test'
import JSZip from 'jszip'
import { pngDeFirmaFicticia } from '@/test/firmaFicticia'
import { conectarComo, desconectar } from './apoyo/baseDeDatos.ts'
import {
  MES_E2E,
  NOMBRE_DIRECTOR_E2E,
  PREFIJO_MOTIVO_SOLICITUD,
  PRIMER_DIA_E2E,
  ULTIMO_DIA_E2E,
} from './apoyo/constantes.ts'
import { resumenDelPdf, textosDelLibro } from './apoyo/documentos.ts'
import { leerEntorno } from './apoyo/entorno.ts'
import { guardarMarcaDeFirma, leerMarcaDeFirma } from './apoyo/firmaE2E.ts'
import { comoRol, descargar, dialogo, esperarAviso, fechaCorta, test } from './apoyo/pruebas.ts'

const entorno = leerEntorno()
const CLAVE_DIRECTOR = entorno.cuentas.director.clave
const MOTIVO_APROBAR = `${PREFIJO_MOTIVO_SOLICITUD}para aprobar`
const MOTIVO_RECHAZAR = `${PREFIJO_MOTIVO_SOLICITUD}para rechazar`
const MOTIVO_DEL_RECHAZO = `${PREFIJO_MOTIVO_SOLICITUD}periodo de prueba`
const PERIODO = `${fechaCorta(PRIMER_DIA_E2E)} al ${fechaCorta(ULTIMO_DIA_E2E)}`
const SIN_FIRMA_FICTICIA =
  'Ya había una firma cargada: la prueba no la reemplaza ni firma con ella (no la creó la prueba).'

/** Estado compartido entre las pruebas del archivo (corren en orden, en una sola pestaña). */
const estado = { firmaPrevia: true, nombre: '' }

async function leerCompania() {
  const c = await conectarComo(entorno, 'admin')
  try {
    const { data, error } = await c
      .from('compania')
      .select('firma_ruta, director_operaciones')
      .maybeSingle()
    if (error) throw new Error(`No se pudo leer la configuración: ${error.message}`)
    if (!data)
      throw new Error('No hay datos de la compañía: la prueba necesita la fila de compania.')
    return data as { firma_ruta: string | null; director_operaciones: string | null }
  } finally {
    await desconectar(c)
  }
}

async function documentosFirmadosDelMes() {
  const c = await conectarComo(entorno, 'admin')
  try {
    const { data, error } = await c
      .from('documentos_firmados')
      .select('tipo, formato, para_quien, solicitud_id, firmado_por_nombre, nombre_archivo')
      .gte('periodo_desde', PRIMER_DIA_E2E)
      .lte('periodo_hasta', ULTIMO_DIA_E2E)
    if (error) throw new Error(`No se pudo leer el registro de firmas: ${error.message}`)
    return data
  } finally {
    await desconectar(c)
  }
}

async function escribirContrasena(
  page: Page,
  titulo: string | RegExp,
  clave: string,
  boton: string,
) {
  const d = dialogo(page, titulo)
  await d.getByLabel('Tu contraseña').fill(clave)
  await d.getByRole('button', { name: boton }).click()
  return d
}

const libroDeHoras = (page: Page) =>
  page
    .getByRole('list', { name: 'Libros para descargar' })
    .getByRole('listitem')
    .filter({ hasText: 'Horas de pilotos' })

test.describe.configure({ mode: 'serial' })

test.describe('admin', () => {
  test.use(comoRol('admin'))

  test('no ve la casilla «Incluir mi firma» ni la sección de la firma', async ({ page }) => {
    await page.goto('/direccion/aerocivil/reportes')
    await page.getByLabel('Mes', { exact: true }).fill(MES_E2E)
    await expect(
      libroDeHoras(page)
        .getByRole('button', { name: /^Descargar/ })
        .first(),
    ).toBeEnabled()
    await expect(page.getByLabel('Incluir mi firma')).toHaveCount(0)
    await page.goto('/configuracion')
    await expect(page.getByLabel('Nombre de la compañía')).toBeVisible()
    await expect(
      page.getByRole('heading', { name: 'Firma del Director de operaciones' }),
    ).toHaveCount(0)
    await expect(page.getByLabel('Nombre del Director de Operaciones')).not.toBeEditable()
  })
})

test.describe('director: su firma en Configuración', () => {
  test.use(comoRol('director'))

  test('sube la firma ficticia: con la contraseña incorrecta no se guarda', async ({ page }) => {
    const compania = await leerCompania()
    estado.firmaPrevia = Boolean(compania.firma_ruta)
    test.skip(estado.firmaPrevia, SIN_FIRMA_FICTICIA)
    const nombreVacio = !compania.director_operaciones?.trim()
    // La marca va ANTES de subir nada: si la prueba se corta, la limpieza sabe qué deshacer.
    guardarMarcaDeFirma({
      ruta: null,
      nombreCambiado: nombreVacio,
      nombreAnterior: compania.director_operaciones,
    })

    await page.goto('/configuracion')
    await expect(
      page.getByRole('heading', { name: 'Firma del Director de operaciones' }),
    ).toBeVisible()
    await expect(page.getByLabel('Nombre de la compañía')).toHaveCount(0)
    if (nombreVacio) {
      await page.getByLabel('Nombre del Director de Operaciones').fill(NOMBRE_DIRECTOR_E2E)
      await page.getByRole('button', { name: 'Guardar nombre' }).click()
      await esperarAviso(page, 'Nombre guardado.')
    }
    estado.nombre = nombreVacio ? NOMBRE_DIRECTOR_E2E : (compania.director_operaciones ?? '')

    await page.getByLabel('Elegir la imagen de la firma').setInputFiles({
      name: 'firma-ficticia.png',
      mimeType: 'image/png',
      buffer: Buffer.from(pngDeFirmaFicticia()),
    })
    await expect(
      page.getByRole('img', { name: 'Vista previa de la firma (fondo transparente)' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Guardar firma' }).click()
    const d = await escribirContrasena(page, 'Guardar la firma', 'no-es-la-clave-E2E', 'Guardar')
    await expect(d.getByRole('alert')).toHaveText('Contraseña incorrecta')
    expect((await leerCompania()).firma_ruta).toBeNull()

    await escribirContrasena(page, 'Guardar la firma', CLAVE_DIRECTOR, 'Guardar')
    await esperarAviso(page, 'Firma guardada.')
    const ruta = (await leerCompania()).firma_ruta
    expect(ruta).toMatch(/^director\/[0-9a-f-]{36}\.png$/)
    guardarMarcaDeFirma({
      ...(leerMarcaDeFirma() ?? { nombreCambiado: false, nombreAnterior: null }),
      ruta,
    })
    await expect(page.getByText(/Firma cargada el/)).toBeVisible()
  })
})

test.describe('nadie más lee la firma', () => {
  test('ni el piloto ni el admin pueden leer, listar ni subir al bucket «firmas»', async () => {
    const ruta = (await leerCompania()).firma_ruta
    for (const rol of ['piloto', 'admin'] as const) {
      const c = await conectarComo(entorno, rol)
      try {
        const lista = await c.storage.from('firmas').list('director')
        expect(lista.data ?? [], `${rol}: listar`).toEqual([])
        if (ruta) {
          const bajada = await c.storage.from('firmas').download(ruta)
          expect(bajada.data, `${rol}: descargar`).toBeNull()
          expect(bajada.error, `${rol}: descargar`).not.toBeNull()
        }
        const subida = await c.storage
          .from('firmas')
          .upload(`director/${randomUUID()}.png`, Buffer.from(pngDeFirmaFicticia(40, 20)), {
            contentType: 'image/png',
          })
        expect(subida.error, `${rol}: subir`).not.toBeNull()
      } finally {
        await desconectar(c)
      }
    }
    const piloto = await conectarComo(entorno, 'piloto')
    try {
      const registro = await piloto.from('documentos_firmados').select('id')
      expect(registro.data ?? []).toEqual([])
    } finally {
      await desconectar(piloto)
    }
  })
})

test.describe('director: firmar un reporte', () => {
  test.use(comoRol('director'))

  test('horas de pilotos con firma: la contraseña incorrecta no firma; la correcta firma y registra', async ({
    page,
  }) => {
    test.skip(estado.firmaPrevia, SIN_FIRMA_FICTICIA)
    await page.goto('/direccion/aerocivil/reportes')
    await page.getByLabel('Mes', { exact: true }).fill(MES_E2E)
    const libro = libroDeHoras(page)
    await libro.getByLabel('Incluir mi firma').check()
    await libro.getByRole('button', { name: 'Descargar horas de pilotos' }).click()
    const d = await escribirContrasena(
      page,
      'Firmar horas de pilotos (Excel)',
      'no-es-la-clave-E2E',
      'Firmar',
    )
    await expect(d.getByRole('alert')).toHaveText('Contraseña incorrecta')
    expect(await documentosFirmadosDelMes()).toEqual([])

    const { descarga, datos } = await descargar(page, () =>
      escribirContrasena(page, 'Firmar horas de pilotos (Excel)', CLAVE_DIRECTOR, 'Firmar').then(
        () => undefined,
      ),
    )
    expect(descarga.suggestedFilename()).toMatch(new RegExp(`${MES_E2E}\\.xlsx$`))
    const zip = await JSZip.loadAsync(datos)
    expect(Object.keys(zip.files).some((n) => /^xl\/media\/.+\.png$/.test(n))).toBe(true)
    const textos = [...(await textosDelLibro(datos)).values()].flat()
    expect(textos).toContain(estado.nombre)
    expect(await documentosFirmadosDelMes()).toEqual([
      expect.objectContaining({
        tipo: 'horas_pilotos',
        formato: 'excel',
        para_quien: 'Aerocivil',
        firmado_por_nombre: expect.any(String),
      }),
    ])
  })
})

test.describe('solicitudes de certificado firmado', () => {
  test.describe('el piloto pide dos', () => {
    test.use(comoRol('piloto'))

    test('desde «Mis Datos», con periodo y motivo; quedan pendientes', async ({ page }) => {
      await page.goto('/mis-datos')
      for (const motivo of [MOTIVO_APROBAR, MOTIVO_RECHAZAR]) {
        await page.getByRole('button', { name: 'Solicitar certificado firmado' }).click()
        const d = dialogo(page, 'Solicitar certificado firmado')
        await d.getByLabel('Desde').fill(PRIMER_DIA_E2E)
        await d.getByLabel('Hasta').fill(ULTIMO_DIA_E2E)
        await d.getByLabel('Motivo (opcional)').fill(motivo)
        await d.getByRole('button', { name: 'Enviar solicitud' }).click()
        await esperarAviso(page, 'Solicitud enviada al Director de operaciones.')
        await expect(d).toHaveCount(0)
      }
      const tabla = page.getByRole('table', { name: 'Mis solicitudes de certificado firmado' })
      for (const motivo of [MOTIVO_APROBAR, MOTIVO_RECHAZAR]) {
        const fila = tabla.getByRole('row').filter({ hasText: motivo })
        await expect(fila).toContainText('Pendiente')
        await expect(fila).toContainText(PERIODO)
      }
    })
  })

  test.describe('el director las resuelve', () => {
    test.use(comoRol('director'))

    test('ve el contador; rechaza una con motivo', async ({ page }) => {
      await page.goto('/direccion')
      await expect(
        page
          .getByRole('navigation', { name: 'Secciones de Dirección' })
          .getByRole('link', { name: /^Solicitudes de certificado\s*\d+\s*pendientes?$/ }),
      ).toBeVisible()
      await page.goto('/direccion/solicitudes')
      const fila = page.getByRole('row').filter({ hasText: MOTIVO_RECHAZAR })
      await fila.getByRole('button', { name: /^Rechazar la solicitud/ }).click()
      const d = dialogo(page, 'Rechazar la solicitud')
      await d.getByLabel('Motivo del rechazo').fill(MOTIVO_DEL_RECHAZO)
      await d.getByRole('button', { name: 'Rechazar' }).click()
      await esperarAviso(page, /rechazada\.$/)
      await expect(fila).toContainText('Rechazada')
      await expect(fila).toContainText(MOTIVO_DEL_RECHAZO)
    })

    test('aprueba la otra con la contraseña: el certificado firmado queda para el piloto', async ({
      page,
    }) => {
      test.skip(estado.firmaPrevia, SIN_FIRMA_FICTICIA)
      await page.goto('/direccion/solicitudes')
      const fila = page.getByRole('row').filter({ hasText: MOTIVO_APROBAR })
      await fila.getByRole('button', { name: /^Aprobar la solicitud/ }).click()
      const d = await escribirContrasena(
        page,
        /^Aprobar y firmar el certificado de /,
        'no-es-la-clave-E2E',
        'Firmar',
      )
      await expect(d.getByRole('alert')).toHaveText('Contraseña incorrecta')
      await expect(fila).toContainText('Pendiente')

      await escribirContrasena(
        page,
        /^Aprobar y firmar el certificado de /,
        CLAVE_DIRECTOR,
        'Firmar',
      )
      await esperarAviso(page, /firmado y entregado\.$/)
      await expect(fila).toContainText('Aprobada')
      const registro = await documentosFirmadosDelMes()
      expect(registro).toContainEqual(
        expect.objectContaining({
          tipo: 'certificacion_horas',
          formato: 'pdf',
          solicitud_id: expect.any(String),
        }),
      )
    })
  })

  test.describe('el piloto ve la respuesta', () => {
    test.use(comoRol('piloto'))

    test('la rechazada con el motivo; la aprobada se descarga firmada (PDF A4)', async ({
      page,
    }) => {
      await page.goto('/mis-datos')
      const tabla = page.getByRole('table', { name: 'Mis solicitudes de certificado firmado' })
      const rechazada = tabla.getByRole('row').filter({ hasText: MOTIVO_RECHAZAR })
      await expect(rechazada).toContainText('Rechazada')
      await expect(rechazada).toContainText(MOTIVO_DEL_RECHAZO)
      if (estado.firmaPrevia) return
      const aprobada = tabla.getByRole('row').filter({ hasText: MOTIVO_APROBAR })
      await expect(aprobada).toContainText('Aprobada')
      const { descarga, datos } = await descargar(page, () =>
        aprobada
          .getByRole('button', { name: `Descargar el certificado firmado del ${PERIODO}` })
          .click(),
      )
      expect(descarga.suggestedFilename()).toMatch(/^CERTIFICACION_HORAS_.+\.pdf$/)
      const pdf = await resumenDelPdf(datos)
      expect(pdf.paginas).toBeGreaterThanOrEqual(1)
      expect(pdf.tamanos[0].ancho).toBeCloseTo(595.3, 0)
    })
  })
})

test.describe('director: registro y limpieza de su firma', () => {
  test.use(comoRol('director'))

  test('Documentos firmados lista lo firmado (solo lectura)', async ({ page }) => {
    test.skip(estado.firmaPrevia, SIN_FIRMA_FICTICIA)
    await page.goto('/direccion/firmados')
    const tabla = page.getByRole('table')
    await expect(tabla).toContainText('Aerocivil')
    await expect(tabla.getByRole('row').filter({ hasText: /\.xlsx/ })).not.toHaveCount(0)
    await expect(
      tabla.getByRole('row').filter({ hasText: /CERTIFICACION_HORAS_/ }),
    ).not.toHaveCount(0)
    await expect(tabla.getByRole('button')).toHaveCount(0)
  })

  test('elimina la firma ficticia con la contraseña', async ({ page }) => {
    test.skip(estado.firmaPrevia, SIN_FIRMA_FICTICIA)
    await page.goto('/configuracion')
    await page.getByRole('button', { name: 'Eliminar firma' }).click()
    await escribirContrasena(page, 'Eliminar la firma', CLAVE_DIRECTOR, 'Eliminar')
    await esperarAviso(page, 'Firma eliminada.')
    expect((await leerCompania()).firma_ruta).toBeNull()
  })
})
