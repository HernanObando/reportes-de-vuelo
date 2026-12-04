// Contraste WCAG 2.1 AA de la paleta de src/index.css: 4,5:1 para texto normal (1.4.3) y
// 3:1 para contornos de foco y bordes de controles (1.4.11). Lee las variables del CSS
// real, así un cambio de color que rompa el contraste hace fallar la prueba.
import css from '@/index.css?raw'

function leerVariables(texto: string): Map<string, string> {
  const variables = new Map<string, string>()
  for (const [, nombre, valor] of texto.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    variables.set(nombre, valor.toLowerCase())
  }
  return variables
}

/** Luminancia relativa (WCAG 2.1). */
function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contraste(a: string, b: string): number {
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x)
  return (claro + 0.05) / (oscuro + 0.05)
}

const TEXTO = 4.5
const NO_TEXTO = 3

const PARES: [frente: string, fondo: string, minimo: number][] = [
  // Texto general
  ['color-texto', 'color-fondo', TEXTO],
  ['color-texto', 'color-superficie', TEXTO],
  ['color-texto-suave', 'color-superficie', TEXTO],
  ['color-texto-suave', 'color-fondo', TEXTO],
  ['color-texto-suave', 'color-superficie-suave', TEXTO],
  ['color-marino', 'color-superficie', TEXTO],
  ['color-marino', 'color-ambar-fondo', TEXTO],
  ['color-rojo-texto', 'color-superficie', TEXTO],
  // Botones
  ['color-texto-sobre-primario', 'color-primario', TEXTO],
  ['color-texto-sobre-primario', 'color-primario-hover', TEXTO],
  ['color-texto-sobre-peligro', 'color-peligro', TEXTO],
  ['color-texto-sobre-peligro', 'color-peligro-hover', TEXTO],
  // Menú lateral (degradado de marino oscuro a marino medio)
  ['color-menu-texto', 'color-marino-oscuro', TEXTO],
  ['color-menu-texto', 'color-marino-medio', TEXTO],
  ['color-menu-texto-activo', 'color-marino-medio', TEXTO],
  // Insignias de alerta
  ['color-verde-texto', 'color-verde-fondo', TEXTO],
  ['color-ambar-texto', 'color-ambar-fondo', TEXTO],
  ['color-rojo-texto', 'color-rojo-fondo', TEXTO],
  ['color-neutro-texto', 'color-neutro-fondo', TEXTO],
  // Foco visible y bordes de controles
  ['color-foco', 'color-superficie', NO_TEXTO],
  ['color-foco', 'color-fondo', NO_TEXTO],
  ['color-foco-sobre-oscuro', 'color-marino-oscuro', NO_TEXTO],
  ['color-foco-sobre-oscuro', 'color-marino-medio', NO_TEXTO],
  ['color-borde-control', 'color-superficie', NO_TEXTO],
  ['color-borde-control', 'color-fondo', NO_TEXTO],
]

const variables = leerVariables(css)

describe('Contraste AA de la paleta (src/index.css)', () => {
  it('lee las variables de color del CSS', () => {
    expect(variables.size).toBeGreaterThan(30)
  })

  it.each(PARES)('--%s sobre --%s: al menos %d:1', (frente, fondo, minimo) => {
    const a = variables.get(frente)
    const b = variables.get(fondo)
    expect(a, `falta --${frente}`).toBeDefined()
    expect(b, `falta --${fondo}`).toBeDefined()
    expect(contraste(a!, b!)).toBeGreaterThanOrEqual(minimo)
  })

  it('el dorado de la marca no sirve como foco sobre blanco (por eso el foco es azul)', () => {
    expect(
      contraste(variables.get('color-dorado')!, variables.get('color-superficie')!),
    ).toBeLessThan(NO_TEXTO)
  })
})
