/**
 * Estilos de tabla (ListObject) de Excel para el PDF (Fase 7.2, ADR-0011). Excel dibuja el
 * encabezado, las bandas y los bordes de una tabla con su estilo, no con el formato de las
 * celdas. Los estilos integrados no vienen dentro del .xlsx: aquí está la definición de los que
 * usan las plantillas, copiada sin cambios de `presetTableStyles.xml` (ECMA-376, parte 1;
 * archivo incluido en Apache POI, poi-ooxml/src/main/resources/org/apache/poi/xssf/usermodel).
 * En ese archivo los dxfId de cada estilo cuentan desde 1.
 *
 * También se leen los estilos de tabla propios del libro (<tableStyles> de styles.xml), cuyos
 * dxfId cuentan desde 0 sobre los dxfs del libro.
 */
import { elementos, parsearXml } from '@/lib/excel/libroExcel'
import { leerDiferencial, type FormatoDiferencial } from './estilosLibro'

export type ElementoDeTabla =
  | 'wholeTable'
  | 'headerRow'
  | 'totalRow'
  | 'firstColumn'
  | 'lastColumn'
  | 'firstRowStripe'
  | 'secondRowStripe'
  | 'firstColumnStripe'
  | 'secondColumnStripe'

export type EstiloDeTabla = Partial<Record<ElementoDeTabla, FormatoDiferencial>>

/** TableStyleLight8 (hojas de aeronave de CONTROL DE VUELOS), tal como está en presetTableStyles.xml. */
const TABLE_STYLE_LIGHT_8 = `<TableStyleLight8><dxfs count="9"><dxf><border><left style="thin"><color theme="1"/></left></border></dxf><dxf><border><left style="thin"><color theme="1"/></left></border></dxf><dxf><border><top style="thin"><color theme="1"/></top></border></dxf><dxf><border><top style="thin"><color theme="1"/></top></border></dxf><dxf><font><b/><color theme="1"/></font></dxf><dxf><font><b/><color theme="1"/></font></dxf><dxf><font><b/><color theme="1"/></font><border><top style="double"><color theme="1"/></top></border></dxf><dxf><font><b/><color theme="0"/></font><fill><patternFill patternType="solid"><fgColor theme="1"/><bgColor theme="1"/></patternFill></fill></dxf><dxf><font><color theme="1"/></font><border><left style="thin"><color theme="1"/></left><right style="thin"><color theme="1"/></right><top style="thin"><color theme="1"/></top><bottom style="thin"><color theme="1"/></bottom></border></dxf></dxfs><tableStyles count="1" defaultTableStyle="TableStyleMedium9" defaultPivotStyle="PivotStyleLight16"><tableStyle name="TableStyleLight8" pivot="0" count="9"><tableStyleElement type="wholeTable" dxfId="9"/><tableStyleElement type="headerRow" dxfId="8"/><tableStyleElement type="totalRow" dxfId="7"/><tableStyleElement type="firstColumn" dxfId="6"/><tableStyleElement type="lastColumn" dxfId="5"/><tableStyleElement type="firstRowStripe" dxfId="4"/><tableStyleElement type="secondRowStripe" dxfId="3"/><tableStyleElement type="firstColumnStripe" dxfId="2"/><tableStyleElement type="secondColumnStripe" dxfId="1"/></tableStyle></tableStyles></TableStyleLight8>`

const INTEGRADOS: Readonly<Record<string, string>> = {
  TableStyleLight8: TABLE_STYLE_LIGHT_8,
}

const ELEMENTOS: readonly ElementoDeTabla[] = [
  'wholeTable',
  'headerRow',
  'totalRow',
  'firstColumn',
  'lastColumn',
  'firstRowStripe',
  'secondRowStripe',
  'firstColumnStripe',
  'secondColumnStripe',
]

function armar(
  estilo: Element,
  dxfDe: (id: number) => FormatoDiferencial | undefined,
): EstiloDeTabla {
  const resultado: EstiloDeTabla = {}
  for (const el of elementos(estilo, 'tableStyleElement')) {
    const tipo = el.getAttribute('type') as ElementoDeTabla
    const dxf = dxfDe(Number(el.getAttribute('dxfId')))
    if (ELEMENTOS.includes(tipo) && dxf) resultado[tipo] = dxf
  }
  return resultado
}

/**
 * Estilo de tabla por su nombre: primero los propios del libro, después los integrados que
 * conoce la app. null si no se conoce (la tabla se dibuja solo con el formato de las celdas).
 */
export function estiloDeTabla(
  nombre: string,
  tema: readonly string[],
  estilosDelLibro: Document,
  dxfsDelLibro: readonly FormatoDiferencial[],
): EstiloDeTabla | null {
  const propio = elementos(estilosDelLibro, 'tableStyle').find(
    (t) => t.getAttribute('name') === nombre,
  )
  if (propio) return armar(propio, (id) => dxfsDelLibro[id])
  const xml = INTEGRADOS[nombre]
  if (!xml) return null
  const doc = parsearXml(xml, nombre)
  const dxfs = elementos(doc, 'dxf').map((d) => leerDiferencial(d, tema))
  return armar(elementos(doc, 'tableStyle')[0], (id) => dxfs[id - 1])
}
