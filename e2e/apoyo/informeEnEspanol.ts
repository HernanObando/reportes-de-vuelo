/**
 * Informe en español de la prueba E2E: informe-e2e/index.html, un solo archivo con el resultado de
 * cada prueba, el error (si falló) y la captura de pantalla del fallo incrustada. El informe HTML de
 * Playwright (playwright-report/) sigue disponible con más detalle, pero su interfaz es en inglés.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FullResult, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter'

interface Fila {
  proyecto: string
  archivo: string
  titulo: string
  estado: TestResult['status'] | 'sin correr'
  duracionMs: number
  error: string | null
  capturas: string[]
}

const ESTADO: Record<Fila['estado'], string> = {
  passed: '✅ Pasó',
  failed: '❌ Falló',
  timedOut: '❌ Se agotó el tiempo',
  skipped: '⏭ Omitida',
  interrupted: '⚠ Interrumpida',
  'sin correr': '⏭ Sin correr',
}

const PROYECTO: Record<string, string> = {
  sesiones: 'Sesiones',
  escritorio: 'Computador',
  ipad: 'iPad (emulado)',
  iphone: 'iPhone (emulado)',
}

const html = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// Códigos de color de la consola (ESC [ … m) que trae el mensaje de error.
const sinColores = (t: string) =>
  t.replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g'), '')

export default class InformeEnEspanol implements Reporter {
  private filas = new Map<string, Fila>()
  private raiz: Suite | null = null
  private inicio = new Date()
  private readonly carpeta = join(process.cwd(), 'informe-e2e')

  onBegin(_config: unknown, suite: Suite): void {
    this.raiz = suite
    this.inicio = new Date()
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const capturas = result.attachments
      .filter((a) => a.contentType === 'image/png' && a.path && existsSync(a.path))
      .map((a) => readFileSync(a.path as string).toString('base64'))
    this.filas.set(test.id, {
      proyecto: test.parent.project()?.name ?? '',
      archivo: test.location.file.replace(/^.*[\\/]e2e[\\/]/, ''),
      titulo: test.titlePath().slice(3).join(' › '),
      estado: result.status,
      duracionMs: result.duration,
      error: result.error ? sinColores(result.error.message ?? String(result.error.value)) : null,
      capturas,
    })
  }

  onEnd(result: FullResult): void {
    for (const t of this.raiz?.allTests() ?? []) {
      if (!this.filas.has(t.id)) {
        this.filas.set(t.id, {
          proyecto: t.parent.project()?.name ?? '',
          archivo: t.location.file.replace(/^.*[\\/]e2e[\\/]/, ''),
          titulo: t.titlePath().slice(3).join(' › '),
          estado: 'sin correr',
          duracionMs: 0,
          error: null,
          capturas: [],
        })
      }
    }
    const filas = [...this.filas.values()]
    const cuenta = (e: (f: Fila) => boolean) => filas.filter(e).length
    const pasaron = cuenta((f) => f.estado === 'passed')
    const fallaron = cuenta((f) => f.estado === 'failed' || f.estado === 'timedOut')
    const otras = filas.length - pasaron - fallaron
    const general =
      result.status === 'passed'
        ? '✅ Todas las pruebas pasaron'
        : result.status === 'failed'
          ? '❌ Hubo pruebas que fallaron'
          : `⚠ La corrida terminó con estado «${result.status}»`

    const cuerpo = filas
      .map((f) => {
        const error = f.error ? `<pre>${html(f.error)}</pre>` : ''
        const capturas = f.capturas
          .map((b) => `<img alt="Captura del fallo" src="data:image/png;base64,${b}">`)
          .join('')
        const clase =
          f.estado === 'passed'
            ? 'ok'
            : f.estado === 'skipped' || f.estado === 'sin correr'
              ? 'omitida'
              : 'mal'
        return `<tr class="${clase}"><td>${html(PROYECTO[f.proyecto] ?? f.proyecto)}</td><td>${html(f.archivo)}</td><td>${html(f.titulo)}${error}${capturas}</td><td>${ESTADO[f.estado]}</td><td>${(f.duracionMs / 1000).toFixed(1)} s</td></tr>`
      })
      .join('\n')

    const pagina = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Prueba E2E · Reportes de Vuelo</title>
<style>
body{font-family:system-ui,sans-serif;margin:24px;color:#1b2430}
h1{font-size:1.4rem} table{border-collapse:collapse;width:100%;font-size:.9rem}
th,td{border:1px solid #cfd6e0;padding:6px 8px;text-align:left;vertical-align:top}
th{background:#eef1f6} tr.mal td{background:#fdecec} tr.omitida td{color:#5b6675}
pre{white-space:pre-wrap;background:#fff6f6;border:1px solid #e8b4b4;padding:8px;font-size:.8rem}
img{max-width:100%;border:1px solid #cfd6e0;margin-top:8px}
</style></head><body>
<h1>Prueba E2E de la plataforma · ${html(general)}</h1>
<p>Inicio: ${html(this.inicio.toLocaleString('es-CO', { timeZone: 'America/Bogota' }))} · Duración: ${(result.duration / 1000 / 60).toFixed(1)} min</p>
<p><strong>${pasaron}</strong> pasaron · <strong>${fallaron}</strong> fallaron · <strong>${otras}</strong> omitidas o sin correr · ${filas.length} en total.</p>
<p>La limpieza de los datos de la prueba queda en <a href="limpieza.txt">limpieza.txt</a>. Detalle técnico (en inglés): carpeta playwright-report.</p>
<table><thead><tr><th>Pantalla</th><th>Archivo</th><th>Prueba</th><th>Resultado</th><th>Tiempo</th></tr></thead>
<tbody>
${cuerpo}
</tbody></table></body></html>`
    mkdirSync(this.carpeta, { recursive: true })
    writeFileSync(join(this.carpeta, 'index.html'), pagina)
  }

  printsToStdio(): boolean {
    return false
  }
}
