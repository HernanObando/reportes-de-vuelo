# ADR-0005: Patrón de pantallas y base visual

- **Estado:** Aceptada
- **Fecha:** 2026-12-03
- **Fase:** 3.1 — Tablero de operaciones (tripulación) y base visual. Ampliada en la Fase 3.2 —
  Aeronaves, datos de la compañía y aeropuertos (sección 4).
- **Código:** `src/index.css`, `src/shared/ui/`, `src/shared/utils/fechas.ts`,
  `src/shared/utils/archivos.ts`, `src/lib/errores.ts`, `src/lib/archivos.ts`, `src/features/tripulacion/`,
  `src/features/mantenimiento/`, `src/features/configuracion/`, `src/features/direccion/`
- **Pruebas:** `src/shared/ui/ui.test.tsx`, `src/shared/ui/contraste.test.ts`, `src/shared/utils/*.test.ts`,
  `src/lib/*.test.ts` y, en cada módulo, `hooks/*.test.tsx` (services y hooks) y `components/*.test.tsx`
  (pantallas)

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

### Ajustes de la Fase 3.1 (Darío, 2026-12-04)

12. **Respuesta real de Storage a un archivo de más de 10 MB:** aceptado como está. La app lo rechaza antes
    de subirlo. En la Fase 3.2 se leyó el código de Storage (supabase/storage): responde con `statusCode`
    "413" en el cuerpo y puede usar el estado HTTP 400. Por eso la app ahora lee primero ese `statusCode`
    (sección 2).
13. **Tipos de archivo en los buckets:** sí, restringirlos. Se hizo en la Fase 3.2 (decisión 16).
14. **Campos de fecha al editar:** aceptado. El formato de `<input type="date">` depende del idioma del
    navegador o de Windows. Las fechas de solo lectura siempre salen en DD/MM/AAAA.

### Fase 3.2 (Darío, 2026-12-04)

15. **Restricciones de los buckets con una migración SQL.** La documentación de Supabase las muestra solo con
    el cliente JS (`updateBucket`: `fileSizeLimit`, `allowedMimeTypes`) o con el panel. La migración
    actualiza las columnas de `storage.buckets` que las guardan (`file_size_limit`, `allowed_mime_types`),
    comprobadas en la base con `information_schema`.
16. **Cuatro buckets ya restringidos:** `vuelos-adjuntos`, `mantenimiento-adjuntos`,
    `tripulacion-certificados` y `reportes` aceptan máximo 10 MB y solo PDF, JPG o PNG (migración
    `20261204155131`). La app valida lo mismo antes de subir (`src/shared/utils/archivos.ts`). El bucket
    `respaldos` se decide en su fase.
17. **Datos fijos de cada plantilla (P1):** código del formato, revisión y fecha de revisión de control de
    vuelos, horas y programación. Son 9 columnas de `compania`, que reemplazan `revision_plantillas` y
    `fecha_revision_plantillas` (migración `20261204155129`). Se regeneró `src/lib/database.types.ts`.
18. **Pantallas:**
    - flota en Mantenimiento: todos la ven, el director edita y el admin además agrega y elimina;
    - datos de la compañía en Configuración: solo el admin;
    - aeropuertos como sección de Dirección: director y admin.

### Cierre de la Fase 3.2 (Darío, 2026-12-04)

19. **No se cambia el código OACI de un aeropuerto que usan vuelos:** confirmado. La descripción sí se puede
    cambiar (sección 4).
20. **Ciudad obligatoria en Configuración y en la base:** el formulario no guarda sin ciudad ("Escribe la
    ciudad."). En la base, `compania.ciudad` es `not null` y no puede quedar vacía (migración
    `20261204193147`; se aplicó cuando la única fila ya tenía ciudad).
21. **Aeronaves inactivas:** no se pueden elegir en chequeos de vuelo ni en cursos de tierra. Los registros
    que ya las tienen se siguen viendo, como "(fuera de la flota activa)". Confirmado.
22. **Aeropuertos en uso: el cierre se hace en la base, en la Fase 4.** Aprobado por Darío; falta que
    Duvan lo confirme. Dos claves foráneas, `vuelos.origen` y `vuelos.destino` → `aeropuertos.codigo_oaci`,
    con `on update restrict on delete restrict`. Se aplican al empezar la Fase 4.
    - Por qué clave foránea y no trigger: `codigo_oaci` ya es `unique`, que es lo que exige una clave
      foránea, y es el mismo mecanismo que ya protege `vuelos.aeronave_id` (`on delete restrict`). La base
      rechaza el borrado o el cambio de código en la misma operación, aunque dos personas actúen a la vez,
      con el error 23503 que `src/lib/errores.ts` ya traduce. Un trigger necesitaría código propio y
      bloqueos para no repetir el hueco de los dos pasos (pendientes).
    - Consecuencia: un vuelo solo se podrá guardar con un código que esté en la lista (activo o inactivo).
      Si se vuela a un aeródromo que no está, Dirección o el admin lo agregan primero. Los vuelos que se
      importen del sistema anterior necesitarán antes sus aeropuertos en la lista.
23. **README:** se pone al día en un commit aparte, solo de documentación y sin actualizar el grafo.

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
  | `CampoTiempo`                             | Horas y duraciones `[HH] : [MM]` en una casilla (ADR-0003, H-04). Ver abajo.                     |
  | `Tarjeta`                                 | `section` con título (h2 o h3) y acciones.                                                       |
  | `Tabla`                                   | Región desplazable con nombre y `<caption>` oculto.                                              |
  | `InsigniaAlerta`                          | Verde, ámbar, rojo o neutro. Siempre con texto y símbolo, nunca solo color.                      |
  | `Dialogo`, `DialogoConfirmacion`          | Modal accesible: foco atrapado, Escape, devuelve el foco. Reemplazan `alert()` y `confirm()`.    |
  | `ProveedorAvisos` + `useAvisos`           | Avisos breves: `role="status"`, o `role="alert"` si es un error. Se cierran solos.               |
  | `Cargando`, `EstadoVacio`, `MensajeError` | Estados de carga, lista vacía y error con "Reintentar".                                          |
  | `EncabezadoPagina`                        | h1 de la página con subtítulo y acciones.                                                        |

- **Prohibido** usar `alert()`, `confirm()` y `prompt()` del navegador.

**`CampoTiempo` (H-04, decisión de Darío).** Una sola casilla (un borde) con dos `input` de solo números y
los dos puntos como texto fijo en el centro. Reemplaza al campo de texto con botón «:», que a Darío no le
agradó. Como nadie tiene que escribir «:», sirve el teclado numérico (`inputmode="numeric"`) en iPhone y iPad.

- **Controlado:** recibe `value` («HH:MM», o a medias «10:») y avisa con `onChange(texto)`. Con
  react-hook-form se conecta con `Controller`, no con `register`.
- **Horas del día:** al segundo dígito de la hora el foco pasa a los minutos. **Duraciones:** se pasa tocando
  los minutos, o con Tab, «:», «.», «,» o Enter.
- Borrar en los minutos vacíos regresa a las horas con el cursor al final y sin seleccionar: cada borrado
  quita solo el último número. Al entrar a una parte de cualquier otra forma se selecciona su contenido.
- Pegar un tiempo completo lo reparte; al salir de la casilla se completa con ceros.
- **Accesibilidad:** la casilla es un grupo con la etiqueta; cada parte se llama «<etiqueta>, horas» o
  «…, minutos» y describe el valor («10 horas 0 minutos»), la ayuda y el error. El foco se ve en la casilla.
- Una hora o unos minutos fuera de rango se avisan al salir de la casilla, sin esperar a guardar; el error del
  formulario tiene prioridad.
- No se usa `type="time"`: no sirve para duraciones de más de 24 h.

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
    - Storage: 400, 401, 403, 404, 409, 413 (archivo grande) y 415 (tipo no permitido). Se mira primero el
      `statusCode` del cuerpo y después el estado HTTP (decisión 12).
- **RLS no da error al editar o borrar sin permiso: afecta 0 filas.** Toda edición o borrado pide
  `.select('id')` y comprueba que volvió al menos una fila (`exigirFila`, en `src/lib/errores.ts`). Así no se
  muestra un "guardado" falso.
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
- **Tipos aceptados:** PDF, JPG o PNG (decisión 16). Se validan en el service, y el selector tiene `accept`
  con los mismos tipos. Hasta la Fase 3.1 se aceptaba cualquier imagen.
- **Tamaño máximo:** 10 MB por archivo (decisión 8).
  - El service lo valida antes de subir.
  - El bucket tiene el mismo límite como segunda barrera.
  - Si Storage lo rechaza (413), se muestra el mismo mensaje.
- **Reglas en un solo lugar:** `src/shared/utils/archivos.ts` (tipos, tamaño, `accept`, mensajes y
  `problemaDeArchivo`). Está en `shared` porque lo usan los services y los componentes.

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
  - tablas y vistas en memoria: select, insert, update, delete, eq, in, order, limit, single y maybeSingle;
  - borrado en cascada de las tablas de tripulación y de los servicios de una aeronave;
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
4. **Aeronave del chequeo y equipo del curso de tierra:** desde la Fase 3.2 se eligen de una lista con la
   flota activa (sección 4). El prototipo solo los sugería y dejaba escribir cualquier texto. La posición
   sigue siendo texto libre y sugiere "Piloto" y "Copiloto", como el prototipo.
5. **Fechas en pantalla como DD/MM/AAAA.** El prototipo las mostraba en ISO (AAAA-MM-DD) (decisión 11).

## 4. Fase 3.2: aeronaves, datos de la compañía y aeropuertos

| Ruta                     | Pantalla                                 | Quién                         |
| ------------------------ | ---------------------------------------- | ----------------------------- |
| `/mantenimiento`         | Flota                                    | todos (ver abajo quién edita) |
| `/configuracion`         | Datos de la compañía y de las plantillas | admin                         |
| `/direccion/aeropuertos` | Aeropuertos                              | director y admin              |

En la flota, el piloto solo lee, el director edita y el admin además agrega y elimina. Los botones siguen
la misma matriz que la RLS de cada tabla (ADR-0002); la seguridad real la pone la base.

### Flota (módulo mantenimiento)

- **Por qué en mantenimiento:** según ADR-0001, el módulo mantenimiento es el de las aeronaves y su
  mantenimiento. Otros módulos usan la flota por `@/features/mantenimiento` (`useAeronaves`).
- **Lista:** matrícula, modelo, servicio cada (50 o 100 h), horas totales, horas desde el último servicio y
  estado. El estado sale de `situacionDeMantenimiento` (`src/domain/mantenimiento.ts`):
  - ámbar si falta menos del 10 % del intervalo;
  - rojo si el servicio está vencido;
  - "Inactiva", sin alerta, si la aeronave está inactiva.
- **Horas totales = horas iniciales + tiempo de vuelo de la vista `aeronaves_minutos_vuelo`.** Hoy la vista
  no trae nada, porque no hay vuelos. Cuando la Fase 4 registre vuelos, la pantalla los sumará sin cambios.
  La suma está en el dominio (`horasTotalesMin`), que usan la situación y el formulario.
- **Formulario** (prototipo: `avi` y `guardaAv`):
  - horas iniciales y horas al último servicio en HH:MM, con `CampoTiempo` (vacío = 0; ADR-0003); se guardan en
    minutos;
  - las horas al último servicio no pueden superar las horas totales, porque "desde el último servicio"
    quedaría negativo (el prototipo no lo validaba);
  - la matrícula se guarda en mayúsculas y sin espacios a los lados (CHECK de la tabla);
  - casilla "Activa": las inactivas no se ofrecen en chequeos ni cursos.
- **Eliminar** (solo admin, con confirmación):
  - la base borra en cascada el historial de servicios;
  - si la aeronave tiene vuelos, la base no deja borrarla (`on delete restrict`) y el mensaje sugiere
    desmarcar "Activa".
- **No incluye** el historial de servicios ni sus documentos: son de la Fase 5.

### Aeronave del chequeo y equipo del curso de tierra (tripulación)

- Lista con la flota activa: cada matrícula (con su modelo) y cada modelo, como el `datalist` `cw_ac` del
  prototipo. El equipo del simulador sigue en texto libre (opcional).
- Un valor ya guardado que no está en la flota activa (escrito a mano en la Fase 3.1 o de una aeronave
  inactiva) aparece como "(fuera de la flota activa)" y se conserva al guardar.
- La lista aparece cuando la flota ya cargó, así react-hook-form deja seleccionado el valor guardado.
- Si no hay aeronaves activas, la ayuda del campo lo explica.

### Datos de la compañía (módulo configuracion)

- Una sola fila. Si todavía no existe, "Guardar datos" la crea; después la actualiza (`exigirFila`).
- Mientras no hay datos, el formulario propone la ciudad y el destinatario del prototipo (`getCia`) y los
  valores por defecto de las plantillas (los mismos de la migración).
- La ciudad es obligatoria (decisión 20). Diferencia con el prototipo: si quedaba vacía, el prototipo ponía
  "Bogotá D.C." sin avisar.
- `useCompania` queda exportado para los módulos que arman cartas y reportes.

### Aeropuertos (módulo direccion)

- Lista con búsqueda por código o descripción, sin importar mayúsculas ni tildes.
- Código OACI: 4 letras de la A a la Z (CHECK de la tabla). Se acepta en minúsculas y se guarda en
  mayúsculas.
- Activar o desactivar desde la lista o el diálogo. Los inactivos no se sugerirán en el formulario de vuelo
  (Fase 4).
- **No se elimina si un vuelo lo usa** como origen o destino. Los vuelos guardan el código como texto, sin
  clave foránea, así que el service busca un vuelo con ese código antes de borrar (`limit(1)`). En la
  Fase 4 lo cerrará la base con claves foráneas (decisión 22). _Actualización (Fase 4.1, ADR-0006): las claves
  foráneas ya están aplicadas y el service no hace esa búsqueda._
- **Tampoco se cambia el código si un vuelo lo usa**, porque esos vuelos quedarían con un código que no
  está en la lista. La descripción sí se puede cambiar (decisión 19).
- Dirección tiene dos secciones con enlaces: "Tablero de operaciones" (incluye la ficha y el alta de
  tripulantes) y "Aeropuertos". La sección actual lleva `aria-current="page"`.

## Pendientes y preguntas abiertas

- **Respuesta real de Storage a un archivo grande o de otro tipo:** no se probó contra el servidor, porque la
  app los rechaza antes de subirlos. Según el código de Storage, el cuerpo trae `statusCode` "413" o "415".
  Las dos traducciones están probadas con el simulador, también con estado HTTP 400 (decisión 12).
- **Bucket `respaldos`:** sigue sin límite de tamaño ni de tipos. Se decide en su fase.
- **Aeropuertos:** la búsqueda de vuelos y el borrado son dos pasos. Si alguien registra un vuelo con ese
  código justo entre los dos, el vuelo quedaría con un código fuera de la lista. Es poco probable y se
  cierra en la Fase 4 (decisión 22).
- **Fase 4:**
  - el formulario de vuelo debe sugerir solo los aeropuertos activos y elegir la aeronave entre las activas;
  - claves foráneas de `vuelos.origen` y `vuelos.destino` a `aeropuertos.codigo_oaci` (decisión 22;
    aprobadas por Darío, falta la confirmación de Duvan).
- **Fase 5:** al eliminar una aeronave habrá que borrar también los documentos de sus servicios en Storage.
