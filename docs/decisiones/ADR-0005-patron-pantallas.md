# ADR-0005: Patrón de pantallas y base visual

- **Estado:** Aceptada
- **Fecha:** 2026-12-03
- **Fase:** 3.1 — Tablero de operaciones (tripulación) y base visual
- **Código:** `src/index.css`, `src/shared/ui/`, `src/shared/utils/fechas.ts`, `src/lib/errores.ts`,
  `src/lib/archivos.ts`, `src/features/tripulacion/`
- **Pruebas:** `src/shared/ui/ui.test.tsx`, `src/shared/ui/contraste.test.ts`, `src/shared/utils/fechas.test.ts`,
  `src/lib/*.test.ts`, `src/features/tripulacion/hooks/tripulacion.test.tsx`,
  `src/features/tripulacion/components/tripulacion.test.tsx`

## Contexto

El tablero de operaciones es la primera pantalla real. Fija la base visual y la receta (services → hooks →
componentes) que copiarán las fases siguientes. Referencia funcional: la sección "Tablero de operaciones" del
prototipo (`tabOps`, `cwHTML`, `cwOpen`, `cwSave`, `cwBadge`, `cwItems` en `docs/legacy/reportes_vuelo.html`).

## Decisiones tomadas en esta fase (Darío)

1. **"Mi ficha" en el menú, solo para el rol piloto** (`/mi-ficha`). El piloto ve su ficha en solo lectura
   (ADR-0002, P9).
2. **Edición por ítem.** Los datos generales tienen su propio botón Guardar. Cada licencia, certificado o
   curso se crea y se edita en su propio diálogo. El prototipo editaba toda la ficha en una sola ventana.
3. **Tipografía Inter.** Al principio se cargaba desde Google Fonts, como el prototipo. Tras la prueba
   manual se sirve desde el propio sitio (decisión 9).
4. **Activo/Inactivo.** Los inactivos aparecen con la insignia "Inactivo" y no generan alertas. Si el borrado
   falla porque el tripulante tiene vuelos o un usuario vinculado, el mensaje sugiere desactivarlo.

### Después de la prueba manual (Darío, 2026-12-04)

5. **Validaciones de los diálogos:** aprobadas como están (sección 3).
6. **Alertas:** sin los inactivos y según el filtro de cargo. Aprobado.
7. **Lista resumida del tablero:** aprobada. La aeronave del chequeo pasará a elegirse de la flota en la
   Fase 3.2.
8. **Adjuntos de máximo 10 MB** (10 × 1024 × 1024 bytes):
   - en la app: `TAMANO_MAXIMO_ADJUNTO_BYTES` (`types.ts`); el service lo valida antes de subir y el selector
     muestra "Máximo 10 MB por archivo.";
   - en el bucket `tripulacion-certificados`: `file_size_limit = 10485760` (migración `20261204153107`).
9. **Inter servida desde el propio sitio**, sin Google Fonts: paquete `@fontsource-variable/inter` (5.3.0,
   licencia OFL-1.1), importado en `src/main.tsx`. Es una fuente variable: un archivo por alfabeto cubre los
   pesos 100 a 900 y el navegador descarga solo el alfabeto que usa la página. En CSS se llama
   `'Inter Variable'` (`--fuente`). Si no carga, se usa la fuente del sistema.
10. **Sin modo oscuro** por ahora.
11. **Fechas en pantalla como DD/MM/AAAA** con `fechaParaMostrar` (`src/shared/utils/fechas.ts`). En la base
    siguen como `date` y en `src/domain` como "AAAA-MM-DD". Los campos de fecha (`<input type="date">`)
    muestran el formato que use el navegador.

## 1. Base visual

- **CSS Modules + variables CSS**, sin frameworks de estilos. Las variables (colores, espacios, radios,
  sombras, alto de controles) viven en `src/index.css`. Cada componente tiene su `*.module.css`.
- **Paleta del prototipo:**
  - azul marino y dorado de la marca;
  - fondo gris azulado y superficies blancas;
  - alertas en verde, ámbar y rojo, cada una con texto, fondo y borde propios.
- **Contraste AA comprobado por una prueba** (`contraste.test.ts`). La prueba lee las variables del CSS real:
  - 4,5:1 para texto (WCAG 1.4.3);
  - 3:1 para el foco y los bordes de controles (WCAG 1.4.11).
  - Ajustes que salieron de la revisión:
    - El dorado `#b8913a` sobre blanco da 2,94, así que el foco es azul (`--color-foco`) sobre fondos claros
      y dorado solo sobre el menú oscuro.
    - El ámbar del prototipo sobre blanco da 3,64, así que el texto ámbar es `#7a4a00` sobre `#fdf3dc`.
    - El borde de campos y botones usa `--color-borde-control` (3,96:1 sobre blanco).
  - Para leer `index.css` en la prueba, `vite.config.ts` procesa solo la importación `?raw` de ese archivo
    (`test.css.include`). El resto del CSS sigue sin procesarse en las pruebas.
- **Responsive:**
  - Menú lateral fijo en PC.
  - Hasta 1100 px de ancho, el menú se angosta.
  - Hasta 900 px (iPad vertical, iPhone), el menú es un panel que se abre con el botón "Menú":
    - se cierra con Escape, al tocar fuera o al cambiar de ruta;
    - un velo cubre el contenido mientras está abierto.
  - Las tablas se desplazan en horizontal dentro de su tarjeta.
  - Los controles miden 44 px de alto (36 px las acciones pequeñas).
- **Componentes de `src/shared/ui`:**

  | Componente                                | Uso                                                                                              |
  | ----------------------------------------- | ------------------------------------------------------------------------------------------------ |
  | `Boton`, `EnlaceBoton`                    | Variantes primario, secundario, peligro y texto. `type="button"` por defecto. Estado de carga.   |
  | `CampoTexto`, `CampoSeleccion`, `Casilla` | Etiqueta asociada, ayuda y error (`aria-invalid`, `aria-describedby`, error con `role="alert"`). |
  | `Tarjeta`                                 | `section` con título (h2 o h3) y acciones.                                                       |
  | `Tabla`                                   | Región desplazable con nombre y `<caption>` oculto.                                              |
  | `InsigniaAlerta`                          | Verde, ámbar, rojo o neutro. Siempre con texto y símbolo, nunca solo color.                      |
  | `Dialogo`, `DialogoConfirmacion`          | Modal accesible: foco atrapado, Escape, devuelve el foco. Reemplazan `alert()` y `confirm()`.    |
  | `ProveedorAvisos` + `useAvisos`           | Avisos breves: `role="status"`, o `role="alert"` si es un error. Se cierran solos.               |
  | `Cargando`, `EstadoVacio`, `MensajeError` | Estados de carga, lista vacía y error con "Reintentar".                                          |
  | `EncabezadoPagina`                        | h1 de la página con subtítulo y acciones.                                                        |

- **Prohibido** usar `alert()`, `confirm()` y `prompt()` del navegador.

## 2. Patrón de datos (receta para cada módulo)

### services/ (único lugar que usa `src/lib`)

- Consultas a Supabase tipadas con `database.types.ts`, con las columnas explícitas en `select(...)`.
- Convierten las filas (snake_case) a los tipos del módulo (camelCase, en `types.ts`).
- Todo error sale como `ErrorDeDatos` (`src/lib/errores.ts`), con el mensaje en español:
  - `aErrorDeDatos(error, { motivo: 'mensaje de esta operación' })` precisa el texto por operación (por
    ejemplo, `relacionado` al eliminar un tripulante);
  - tabla de códigos:
    - 42501 → sin permiso;
    - 23503 → relacionado;
    - 23505 → duplicado;
    - 23514, 23502, 22P02, 22003, 22007 y 22008 → datos inválidos;
    - PGRST116 → no encontrado;
    - code vacío o `Failed to fetch` → sin conexión;
    - Storage: 400, 401, 403, 404, 409 y 413.
- **RLS no da error al editar o borrar sin permiso: afecta 0 filas.** Toda edición o borrado pide
  `.select('id')` y comprueba que volvió al menos una fila (`exigirFila`). Así no se muestra un "guardado"
  falso.
- **Datos de varias tablas:** consultas en paralelo y unión en una función pura del service
  (`armarTripulantes`), en vez de selects anidados.
  - Es más fácil de probar.
  - El simulador no tiene que interpretar la sintaxis de PostgREST.
  - Valida los valores que garantiza un CHECK (cargo, tipo) y falla con un mensaje claro si llega uno
    desconocido.
- **Forma de las filas según los CHECK de la tabla:** el service solo envía los campos que admite cada tipo
  (`CAMPOS_POR_TIPO` en `types.ts`). Es la forma de los datos, no una regla de negocio.

### Archivos en Storage (adjuntos)

- **Subir:**
  1. Se sube el archivo a `<dueño_id>/<uuid>-<nombre seguro>` (`nombreDeArchivoSeguro` de
     `src/lib/archivos.ts`), sin upsert.
  2. Se inserta la fila en `adjuntos`.
  3. Si la fila falla, se borra el archivo recién subido.
- **Quitar:** primero la fila, después el archivo. Si el archivo no se puede borrar, queda huérfano pero
  invisible. El service lo informa (`archivosSinBorrar`) y la pantalla lo avisa.
  - Al eliminar un tripulante o un certificado se buscan antes las rutas de sus adjuntos. La base borra las
    filas en cascada y el service borra los archivos.
- **Ver y descargar:** URL firmada de 60 s.
  - "Ver" abre la ventana antes de pedir la URL, para que el navegador no la bloquee, y le quita `opener`.
  - "Descargar" usa la opción `download` de Storage.
- **Tipos aceptados:** PDF o imagen. Se validan en el service, y el selector tiene `accept`.
- **Tamaño máximo:** 10 MB por archivo (decisión 8). El service lo valida antes de subir; el bucket tiene el
  mismo límite como segunda barrera. Si Storage responde 413, se muestra el mismo mensaje.

### hooks/ (TanStack Query; nunca `src/lib`)

- Claves por módulo: `['<módulo>', ...]` (`hooks/claves.ts`).
- Una consulta para la lista. El detalle usa la misma consulta con `select`, así comparte la caché.
- Las mutaciones pasan por un ayudante que, al terminar bien, **invalida todo el módulo y espera la
  recarga**. La pantalla muestra lo guardado sin pasos manuales.
- Los cálculos de negocio se hacen con funciones de `src/domain` dentro de `useMemo` (por ejemplo,
  `useAlertasDeVencimiento` usa `alertasDeTodos`).
- "Hoy" sale de `useHoy` (`src/shared/hooks`). Es el único que lee el reloj, en hora de Colombia
  (`fechaEnBogota`).

### components/ (vista)

- Cada página maneja cuatro estados:
  - cargando: `Cargando`;
  - error: `MensajeError` con "Reintentar";
  - vacío: `EstadoVacio`;
  - datos.
- **Formularios:** react-hook-form + zod.
  - Errores de campo bajo cada control.
  - El error del servidor va dentro del formulario o del diálogo, con `role="alert"`.
- **Resultados:** "guardado", "eliminado" o el error de una acción rápida se avisan con un toast
  (`useAvisos`).
- **Diálogos de edición:** se montan solo mientras están abiertos, así el formulario arranca con los valores
  del ítem. Toda acción destructiva pide confirmación con `DialogoConfirmacion`.
- **Textos de presentación** (vigencia "1 año", tamaño "1,4 MB"): en un `.ts` del módulo (`formato.ts`), no en
  `src/domain`.
- **Fechas:** toda fecha que se muestra pasa por `fechaParaMostrar` (DD/MM/AAAA, decisión 11). Los componentes
  no pueden importar `src/lib` (regla de capas), por eso está en `src/shared/utils`.

### Pruebas (nunca contra la base real)

- `src/test/supabaseSimulado.ts` simula:
  - tablas en memoria: select, insert, update, delete, eq, in, order, single y maybeSingle;
  - borrado en cascada de las tablas de tripulación;
  - Storage: upload, remove y createSignedUrl;
  - errores inyectados: `controlSimulado.fallar(...)` y `fallarStorage(...)`.
- **No aplica RLS:** los permisos se prueban contra la base con el método de la Fase 1.2 (rol `authenticated`
  - claim `sub` dentro de una transacción que se deshace).
- Las pantallas se prueban con Testing Library por roles y nombres accesibles (`fireEvent`, sin user-event).
- Las pruebas se corren desde la consola de VS Code (PowerShell). Desde Git Bash, Vitest carga dos veces
  `expect` por la diferencia `c:`/`C:` y fallan las aserciones de jest-dom.

## 3. Módulo tripulación

| Ruta                           | Pantalla                | Quién                                         |
| ------------------------------ | ----------------------- | --------------------------------------------- |
| `/direccion`                   | Tablero de operaciones  | director y admin (`RequiereRol` de Dirección) |
| `/direccion/tripulantes/nuevo` | Nuevo tripulante        | director y admin                              |
| `/direccion/tripulantes/:id`   | Ficha (edición)         | director y admin                              |
| `/mi-ficha`                    | Mi ficha (solo lectura) | piloto                                        |

- **Tablero:**
  - filtros por cargo con conteos ("Todos (n)", "Pilotos (n)"…, con `aria-pressed`);
  - tarjeta "Alertas de vencimiento (n)", con los rojos primero;
  - lista de tripulantes con estado y resumen de vencimientos;
  - las alertas siguen el filtro de cargo, como en `tabOps`.
- **Ficha:**
  - alertas del tripulante;
  - datos generales (con "Activo" y el usuario de la aplicación vinculado, en solo lectura);
  - licencias;
  - certificados y cursos por tipo:
    - el más reciente de cada grupo muestra su vencimiento;
    - los anteriores se marcan "Histórico: hay uno más reciente" (ADR-0004, decisión 2);
  - adjuntos por ítem;
  - "Eliminar tripulante".
- **Vencimientos:** solo con `src/domain/vencimientos.ts`. Se muestran como "Venc. DD/MM/AAAA" o
  "Venc. DD/MM/AAAA · vence en 1 mes o menos / vence en 2 meses o menos / vencido", como `cwBadge` y `cwSt`.
- **Validaciones de los diálogos:**
  - Licencia: tipo o número (CHECK de la tabla).
  - Certificado o curso:
    - la fecha, siempre;
    - la vigencia de médico y chequeo (6 meses o 1 año; el médico nuevo propone 1 año, como `cwOpen`);
    - la aeronave del chequeo;
    - el equipo del curso de tierra;
    - el nombre de los otros cursos.
  - En otros cursos, la vigencia en meses es opcional: si está vacía, el curso no vence.

### Diferencias intencionales con el prototipo

1. **La lista del tablero es un resumen:** nombre, cargo, documento, vinculación, estado y vencimientos. El
   detalle (licencias, certificados, adjuntos) está en la ficha. El prototipo mostraba una tabla de 15
   columnas, que no se lee en un iPhone.
2. **Edición por ítem en diálogos**, no una ventana con toda la ficha (decisión 2).
3. **Historial de certificados:** se guardan todos, solo el más reciente alerta y el resto se marca como
   histórico (ADR-0004).
4. **Aeronave y posición del chequeo:** texto libre. Posición sugiere "Piloto" y "Copiloto", como el
   prototipo. El prototipo también sugería las matrículas y los modelos de la flota. En la Fase 3.2 la
   aeronave se elegirá de la flota (decisión 7).
5. **Fechas en pantalla como DD/MM/AAAA.** El prototipo las mostraba en ISO (AAAA-MM-DD) (decisión 11).

## Pendientes y preguntas abiertas

- **Respuesta real de Storage a un archivo de más de 10 MB:** no se probó contra el servidor, porque la app
  lo rechaza antes de subirlo. La traducción de 413 está probada con el simulador. Si el servidor respondiera
  con otro estado, se vería un mensaje genérico.
- **Los demás buckets** (`vuelos-adjuntos`, `mantenimiento-adjuntos`, `reportes`, `respaldos`) siguen sin
  límite de tamaño. Se ajustan en las fases de sus módulos.
- **Tipos de archivo en el bucket:** `tripulacion-certificados` no restringe tipos (`allowed_mime_types`); la
  app sí (PDF o imagen).
