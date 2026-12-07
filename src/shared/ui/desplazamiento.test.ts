/// <reference types="node" />
// H-02: en iPad y iPhone, Programación e Historial se dejaban arrastrar de lado hacia un espacio en
// blanco. El texto oculto para lectores de pantalla (.solo-lector) es absoluto y, dentro de un
// recuadro con desplazamiento que no está posicionado, escapa del recorte y ensancha la página.
// jsdom no calcula el diseño, así que la prueba revisa el CSS real: todo recuadro con
// desplazamiento horizontal debe estar posicionado.
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const SRC = join(process.cwd(), 'src')

function archivosCss(carpeta: string): string[] {
  return readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => {
    const ruta = join(carpeta, e.name)
    if (e.isDirectory()) return archivosCss(ruta)
    return e.name.endsWith('.css') ? [ruta] : []
  })
}

interface Regla {
  archivo: string
  selector: string
  cuerpo: string
}

/** Reglas «selector { declaraciones }» (las de dentro de @media también), sin comentarios. */
function reglas(archivo: string): Regla[] {
  const texto = readFileSync(archivo, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  return [...texto.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, cuerpo]) => ({
    archivo: relative(SRC, archivo).replaceAll('\\', '/'),
    selector: selector.trim(),
    cuerpo,
  }))
}

const desplazaDeLado = (cuerpo: string) => /overflow(-x)?\s*:\s*[^;]*\b(auto|scroll)\b/.test(cuerpo)
const posicionado = (cuerpo: string) =>
  /position\s*:\s*(relative|absolute|fixed|sticky)\b/.test(cuerpo)

const todas = archivosCss(SRC).flatMap(reglas)

describe('H-02: el texto oculto no se sale de los recuadros con desplazamiento', () => {
  it('.solo-lector es absoluto (por eso el recuadro tiene que estar posicionado)', () => {
    const soloLector = todas.find((r) => r.archivo === 'index.css' && r.selector === '.solo-lector')
    expect(soloLector).toBeDefined()
    expect(soloLector?.cuerpo).toMatch(/position\s*:\s*absolute/)
  })

  it('hay recuadros con desplazamiento horizontal (las tablas)', () => {
    const recuadros = todas.filter((r) => desplazaDeLado(r.cuerpo)).map((r) => r.archivo)
    expect(recuadros).toEqual(
      expect.arrayContaining([
        'shared/ui/Tabla.module.css',
        'features/programacion/components/programacion.module.css',
      ]),
    )
  })

  it('todo recuadro con desplazamiento horizontal está posicionado', () => {
    const sinPosicion = todas
      .filter((r) => desplazaDeLado(r.cuerpo) && !posicionado(r.cuerpo))
      .map((r) => `${r.archivo} ${r.selector}`)
    expect(sinPosicion).toEqual([])
  })
})
