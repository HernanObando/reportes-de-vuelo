# ADR-0019: Bitácora de horas de pilotos (Fase 9.3a)

- **Estado:** **Fase 9.3a cerrada y unida a `main` el 12-dic-2026** (aprobada por Darío; migraciones
  aplicadas). Aceptada (decisiones de Darío, 2026-12-12; correcciones del mismo día: tiempos desde el tiempo
  total, simulador, «Motor» y «Horas de la última bitácora»). Migración aplicada a la base el 12-dic-2026 con su aprobación.
- **Fecha:** 2026-12-12
- **Fase:** 9.3a
- **Relacionados:** [ADR-0002](ADR-0002-base-de-datos.md), [ADR-0003](ADR-0003-reglas-horas.md),
  [ADR-0007](ADR-0007-panel-y-control-de-horas.md), [ADR-0017](ADR-0017-paridad-fase-9-2b.md),
  [ADR-0018](ADR-0018-retencion-de-documentos.md), [ADR-0020](ADR-0020-referencia-horaria-de-los-vuelos.md),
  [ADR-0021](ADR-0021-vuelos-externos.md)

## Contexto

ADR-0017 dejó pendiente el formato propio de bitácora del piloto: «Mis vuelos» exportaba las columnas del
historial. Darío entregó el formato definitivo, `docs/plantillas/Formato Bitacora horas pilotos.xlsx`: una
hoja (`Hoja1`, A1:X16) con 11 renglones de datos (filas 3 a 13) y las filas TOTAL (14), TOTAL ANTERIOR (15) y
GRAN TOTAL (16). La plantilla no tiene celda para el nombre del piloto ni para el periodo.

## Decisiones

### Dónde está

1. La bitácora está en **Horas**: una tabla en pantalla igual al Excel y el botón **«Descargar bitácora
   (Excel)»** arriba de la tabla. El piloto ve y descarga solo la suya, y en su página **la bitácora va
   primero** (el botón se ve sin bajar) y el panel de horas debajo; el director y el administrador eligen al
   piloto con el selector «Tripulante» y ven primero el panel (decisión de Darío, 12-dic-2026).
   - **Tabla en pantalla como la planilla** (pedido de Darío, 12-dic-2026): encabezado de dos filas agrupado
     como la plantilla (FECHA · CARACTERÍSTICAS DEL AVIÓN: Marca, Clase, Tipo, Matrícula, Marca motor, H.P. ·
     ETAPAS · OBSERVACIONES · SIMULADOR: Entrenador · ESCUELA DE ENTRENAMIENTO: Doble com. día, Solo, Noche,
     Instrum. sim · COPILOTO y AUTÓNOMO: Día, Noche, Instrum · TIEMPO TOTAL), bordes en todas las celdas,
     horas `HH:MM` y desplazamiento lateral dentro de su recuadro en iPhone/iPad.
   - **Páginas de 11 renglones** («Hoja 1 de N», «Anterior» y «Siguiente»); al final de cada página TOTAL,
     TOTAL ANTERIOR y GRAN TOTAL. Pantalla y Excel usan las mismas hojas (`hojasDeBitacora`) y los mismos
     textos de cada renglón (`textosDelRenglon`): no se recalcula nada aparte.
   - Ya no hay una tabla aparte «Totales de la bitácora» (decisión de Darío): el TOTAL ANTERIOR de la hoja 1
     y el GRAN TOTAL de la última hoja son los del periodo.
2. **«Exportar a Excel» sale de «Mis vuelos»** (reemplaza la decisión 4 de ADR-0017 para el piloto). El
   Historial de Dirección conserva su exportación. «Mis vuelos» indica que la bitácora está en «Horas».
3. Periodo: **un mes** (por defecto el actual) **o un rango de fechas**.

### Renglones y columnas

4. **Un renglón por fecha (la reportada en el vuelo) y aeronave.** Los vuelos del renglón se ordenan por
   hora de encendido en Colombia (un vuelo en UTC se pasa a hora Colombia, ADR-0020) y las
   ETAPAS se encadenan: `SKGY - SKPE - SKGY`. Si un vuelo no sale de donde llegó el anterior se separa con
   « / » (`SKGY - SKPE / SKBO - SKGY`). Otra aeronave el mismo día es
   otro renglón.
5. **MARCA, CLASE, TIPO, MARCA MOTOR y H.P.** salen de la aeronave. Se agregan a `aeronaves` las columnas
   `marca`, `clase` (`Bimo` o `Mono`), `tipo`, `marca_motor` y `hp` (todas opcionales) y se editan en
   Mantenimiento (director y admin: política `aeronaves_update_director`, sin cambios). En la pantalla
   `marca_motor` se llama **«Motor»** (por ejemplo PT6A en el C208) y va en MARCA MOTOR. Si una aeronave de
   la bitácora no tiene marca, clase o tipo, la pantalla lo avisa.
6. **La columna depende del papel del piloto en ese vuelo:** como copiloto → R Día, S Noche, T Instrum.; como
   piloto → AUTÓNOMO U Día, V Noche, W Instrum.
6b. **Vuelos de entrenamiento** (tipo de vuelo «Entrenamiento», valor `entrenamiento`, el que ya existía
    en la lista; decisión de Darío, 12-dic-2026): sus horas van en **ESCUELA DE ENTRENAMIENTO** en lugar de
    COPILOTO o AUTÓNOMO, **sin importar el cargo**: Día → **N «DOBLE COM Día»**, Noche (la misma regla del
    punto 7) → **P «NOCHE»**, Instrum. → **Q «INSTRUM. SIM»**; **O «SOLO» no se usa**. Suman en TIEMPO
    TOTAL (X) como cualquier vuelo y OBSERVACIONES lleva su tipo como los demás. Si en el mismo renglón hay
    un vuelo de entrenamiento y otro normal, cada uno suma en sus columnas. Lo hace `horasDelVuelo` en
    `src/domain/bitacora.ts` (campo `esEntrenamiento` de `VueloDeBitacora`, que llena el service a partir de
    `vuelos.tipo_vuelo`), la misma función para el Excel y la pantalla. Solo cambia la bitácora: Horas,
    control de horas, alertas y fatiga cuentan esas horas igual que antes. Sin cambios en la base.
7. **Día, noche e instrumentos: todo sale del TIEMPO TOTAL del reporte (encendido a apagado)**, no del
   tiempo de vuelo (corrección de Darío, 12-dic-2026). Por vuelo:
   - **Instrum.** = instrumentos reportados.
   - **Día** = tiempo total − instrumentos.
   - **NOCHE** = minutos entre **ENCENDIDO y APAGADO** que caen entre las **18:00 y las 06:00** hora de
     Colombia, también al cruzar la medianoche. Los dos límites son constantes en un solo lugar
     (`INICIO_DE_LA_NOCHE` y `FIN_DE_LA_NOCHE` en `src/domain/bitacora.ts`). La noche no pasa del tiempo
     total.
   - La noche se descuenta **primero de Día** y, si no alcanza, **de Instrum.** Así **Día + Noche +
     Instrum. = tiempo total del vuelo**.
   - Un vuelo reportado en **UTC** se pasa antes a hora Colombia con `src/domain/referenciaHoraria.ts`
     (UTC − 5 h): la noche es 23:00–11:00 UTC y el mismo vuelo reportado en COL o en UTC da la misma
     bitácora (ADR-0020).
   - El tiempo visual y las horas de despegue y aterrizaje no se usan en la bitácora.
8. **X TIEMPO TOTAL de cada renglón = suma de sus casillas de vuelo** (Escuela N–Q + Copiloto R–T +
   Autónomo U–W). El SIMULADOR (M) nunca suma en el tiempo total. Cada renglón es independiente.
8b. **OBSERVACIONES de un renglón de vuelo = el «tipo de vuelo» escogido al registrar cada vuelo**
    (decisión de Darío, 12-dic-2026): un vuelo lleva su tipo (Ferry, Survey, Test flight,
    Entrenamiento u Otro: texto); varios vuelos en el mismo renglón (mismo día y aeronave) llevan sus
    tipos **sin repetir, en el orden en que se volaron, separados por « / »** (ej. «Comercial /
    Traslado»); un vuelo sin tipo no agrega nada, y si ninguno de los vuelos del renglón tiene tipo,
    OBSERVACIONES = **«-»**. Lo calcula `textoDeObservaciones` en `src/domain/bitacora.ts`, la misma
    función de dominio que usan el Excel y la tabla en pantalla (vía `textosDelRenglon`). En el Excel,
    OBSERVACIONES tiene el mismo **ajuste de texto** y el mismo ancho (K:L, 14 caracteres) que ETAPAS,
    para que varios tipos no se corten; en la tabla en pantalla, la columna Observaciones es igual de
    ancha y el texto largo pasa a dos líneas.
9. **SIMULADOR:** cada sesión de simulador va en **su propio renglón**, ordenado por fecha con los vuelos
   (en la misma fecha, después de los vuelos): FECHA; **«-»** en MARCA, CLASE, TIPO, MATRÍCULA, MARCA MOTOR
   y H.P.; **OBSERVACIONES = «Simulador», siempre y automático**; **ETAPAS = la descripción que escribió
   quien reportó la sesión** (ej. «Simulador IFR estático»), **opcional**: si no se escribió nada, ETAPAS
   queda en **«-»**; ENTRENADOR (M) = tiempo; escuela, copiloto, autónomo y X en blanco: el simulador nunca
   suma (decisión de Darío, 12-dic-2026: antes OBSERVACIONES llevaba la descripción y ETAPAS era siempre
   «-»; ahora es al revés, y OBSERVACIONES ya no depende de lo escrito). En los renglones de vuelo ESCUELA
   (N a Q) queda en blanco salvo en los vuelos de entrenamiento (punto 6b); sus totales suman además las
   horas de la última bitácora. Todo está en el mapa de
   celdas (`PLANTILLA_BITACORA` en `src/domain/plantillas.ts`) y en la función `textosDelRenglon`
   (`src/domain/bitacora.ts`), compartida por el Excel y la tabla en pantalla.
   - En el Excel, ETAPAS y OBSERVACIONES tienen **ajuste de texto** (varias líneas) para que una
     descripción larga de simulador, o varios tipos de vuelo, no se corten, y sus columnas (H:J y K:L,
     fusionadas) son un poco más anchas (14 caracteres; la plantilla no traía anchos propios). En la tabla
     en pantalla, las columnas Etapas y Observaciones son más anchas y el texto largo pasa a dos líneas.

Ejemplos de Darío (piloto):

| Encendido–apagado | Total | Instrum. reportados | Día   | Noche | Instrum. |
| ----------------- | ----- | ------------------- | ----- | ----- | -------- |
| 17:20–18:50 COL   | 01:30 | 00:20               | 00:20 | 00:50 | 00:20    |
| 05:10–06:40 COL   | 01:30 | —                   | 00:40 | 00:50 | —        |
| 19:00–20:00 COL   | 01:00 | 00:30               | —     | 01:00 | —        |
| 22:20–23:50 UTC   | 01:30 | 00:20               | 00:20 | 00:50 | 00:20    |

El último es el primero reportado en UTC: da lo mismo.

### Hojas y totales

10. Más de 11 renglones → hojas adicionales idénticas. En cada hoja: **TOTAL** = suma de esa hoja; **TOTAL
    ANTERIOR** = todo lo anterior a esa hoja; **GRAN TOTAL** = TOTAL + TOTAL ANTERIOR, por columna.
11. TOTAL ANTERIOR de la primera hoja = **horas de la última bitácora** + vuelos y sesiones de simulador de
    la app **después de la fecha de esa bitácora y antes del periodo**. Los de esa fecha o antes no se suman:
    ya están en la bitácora de papel. TOTAL = suma de la hoja; TOTAL ANTERIOR y GRAN TOTAL, por columna.
    Si el periodo empieza el día siguiente a la fecha de la última bitácora, TOTAL ANTERIOR de la primera
    hoja es **exactamente** esas horas. Se escribe en el Excel en todas las columnas (simulador, escuela,
    copiloto, autónomo y tiempo total). **Sin horas de la última bitácora** se parte de 0 y la pantalla lo
    avisa: al piloto, «No hay horas de la última bitácora registradas; pídele al director de operaciones que
    las ingrese.»; al director y al administrador, que se ingresan en la ficha del tripulante (pedido de
    Darío, 12-dic-2026).
12. Formatos: tiempos `HH:MM`; en el Excel, horas acumuladas sin tope de 24 h con el formato `[hh]:mm`
    (muestra `00:30` y también `1275:00`; Excel las suma como duración), fechas
    `DD/MM/AAAA`. En los renglones un tiempo en cero queda en blanco; los totales siempre se escriben.
13. **Nombre del piloto y periodo** (la plantilla no tiene celda): van en el nombre del archivo
    (`BITACORA_HORAS_<Nombre>_<2026-12>.xlsx` o `..._<desde>_a_<hasta>.xlsx`), en el nombre de la hoja
    (`<Nombre> 2026-12`, máximo 31 caracteres, con ` (2)`, ` (3)`… en las hojas extra) y en el encabezado de
    impresión («Bitácora de horas — <Nombre> — diciembre de 2026»). Las celdas de la plantilla no cambian.

### Horas de la última bitácora

14. Tabla nueva **`horas_previas_tripulante`**: una fila por piloto o copiloto, con la **fecha de la última
    bitácora** en papel (`fecha_corte`) y los minutos de cada columna de la bitácora. Todo es opcional y vale
    0 por defecto. ESCUELA tiene **cuatro** columnas (doble comando día, solo, noche, instrum. sim.), una por
    columna de la plantilla.
15. En la pantalla se llama **«Horas de la última bitácora»** (antes «Horas previas»). El director y el
    administrador la registran en la ficha del tripulante (Dirección → Tripulación), con campos `HH:MM` **en
    el orden del formato**: Simulador – Escuela (Doble comando día, Solo, Noche, Instrum. sim.) – Copiloto
    (Día, Noche, Instrum.) – Autónomo (Día, Noche, Instrum.) – Tiempo total, que se escribe como aparece en la
    bitácora física. El piloto la ve en **Mis Datos** sin poder cambiarla. RLS y auditoría como las demás
    tablas; está en `TABLAS_DEL_RESPALDO`. Al borrar el tripulante se borra en cascada.

### Simulador

16. Tabla nueva **`sesiones_simulador`** (tripulante, fecha, tiempo en minutos y tipo de simulador en la
    columna `equipo`) y su
    certificado **obligatorio** (PDF, JPG o PNG, máximo 10 MB) en `adjuntos`, con la columna nueva
    `sesion_simulador_id` y el bucket privado nuevo **`simulador-certificados`**.
    - Se reporta en la página **Vuelo** con **«Reportar simulador»**. El piloto solo para sí mismo; el director y
      el administrador eligen el tripulante.
    - Ver, editar y borrar con **las mismas reglas que los vuelos** (RLS): el piloto ve y crea las suyas; el
      director y el administrador ven, editan y borran todas.
    - `on delete restrict` hacia `tripulantes`, como los vuelos: no se borra un tripulante con sesiones.
17. Las tres restricciones de `adjuntos` (bucket, un solo dueño y bucket/ruta coherentes) se reemplazan para
    aceptar el cuarto dueño; los tres casos anteriores quedan iguales (aprobado por Darío, «Ampliar
    restricciones»). Políticas nuevas en `adjuntos` y en `storage.objects` para el bucket nuevo, con la
    función `privado.sesion_simulador_es_propia`.
18. Primero se guarda la sesión y luego se sube el certificado, porque la carpeta del archivo es el id de la
    sesión. Si la subida falla, la app intenta borrar la sesión: el director y el administrador pueden; el
    piloto no (RLS), y entonces el mensaje dice que la sesión quedó sin certificado y que el director lo
    adjunte (la lista la muestra «Sin certificado»).
    - En el formulario el campo se llama **«Descripción (va en Etapas, opcional)»** (ayuda «Ej.: Simulador
      IFR estático»), hasta **100 caracteres** (migración `20261212180000_tipo_de_simulador_hasta_100.sql`,
      aplicada el 12-dic-2026; amplió el check de 30 a 100, sin cambiar la columna ni sus datos). Es
      **opcional**: vacío o solo espacios se guarda como `null` (columna `equipo` opcional desde la
      migración `20261212190000_descripcion_de_simulador_opcional.sql`, aprobada y aplicada el
      12-dic-2026).
19. El simulador **solo va en la bitácora**: no cuenta en Horas, Control de horas, alertas, fatiga,
    indicadores ni certificados de horas. Sus certificados aparecen en **Documentos** con el tipo
    **«Simulador»** y su detalle muestra la descripción (ej. «Simulador IFR estático»); si está vacía,
    muestra **«Simulador»** (decisión de Darío, 12-dic-2026). La tabla está en `TABLAS_DEL_RESPALDO` y el
    bucket en la búsqueda de archivos huérfanos.

#### Conservación de los certificados de simulador (decisión de Darío, 12-dic-2026)

- Los certificados de simulador **se conservan**: **no entran** en la alerta automática de retención de 12 meses
  (ADR-0018); `documentos_archivables` no los incluye.
- Solo el **director de operaciones** (y el **administrador**) puede eliminarlos, **uno a uno y con
  confirmación**.
- Eliminar el certificado **no borra** la sesión de simulador ni sus horas en la bitácora; queda la constancia
  **«Certificado eliminado por &lt;nombre&gt; el &lt;fecha&gt;»**.
- Se implementa **al retomar la retención (Fase 9.2d)**. Hoy no cambia código ni SQL.

### Vuelos externos (Fase 9.3b, ADR-0021)

19b. Los **vuelos externos** (los que el piloto hace por fuera de la compañía, en una aeronave escrita a
     mano) van en la bitácora: **cada uno en su propio renglón**, ordenado con los demás por fecha y, en la
     misma fecha, por hora de encendido en Colombia (un externo en UTC se pasa a hora Colombia). Nunca se une
     con otro vuelo aunque sea la misma fecha y matrícula. CARACTERÍSTICAS DEL AVIÓN = lo escrito a mano
     (motor y H.P. en blanco si no se escribieron); ETAPAS = `ORIGEN - DESTINO`; **OBSERVACIONES = «Vuelo
     externo – &lt;compañía&gt;»**. Día, Noche e Instrum. con las mismas reglas del punto 7; la columna sale
     del cargo escogido al registrarlo: **Copiloto → COPILOTO**, **Autónomo → AUTÓNOMO**, **Entrenamiento →
     ESCUELA DE ENTRENAMIENTO** (como el punto 6b). Suman en TIEMPO TOTAL, TOTAL ANTERIOR y GRAN TOTAL. Lo
     hacen las mismas funciones (`vueloExternoEnLaBitacora`, `grupoDelVuelo` y `horasDelVuelo` en
     `src/domain/bitacora.ts`), para la pantalla y el Excel.

### Vuelos por verificar

20. **No se calculan** y salen en «Vuelos por verificar» (con fecha, aeronave, ruta, motivo y enlace al
    vuelo) los vuelos **sin hora de encendido o de apagado** (por ejemplo, importados de los Excel de la
    compañía) o **con instrumentos mayores que el tiempo total**. No entran en los renglones ni en los totales
    hasta que el director los corrija editando el vuelo. Al registrar, encendido y apagado ya son
    obligatorios (el formulario no guarda sin ellos y la base los exige salvo en los vuelos importados).

## No incluido

- Las **horas importadas** (`horas_importadas`, totales por día sin vuelo ni aeronave) no entran en la
  bitácora: no tienen etapas, aeronave ni despegue/aterrizaje. Si hacen falta, van en las horas previas.
- No se agregó configuración de página a la plantilla (no tenía una propia, y no se pidió); el único ancho
  de columna agregado es el de ETAPAS (ver punto 9). No se pudo verificar en este entorno cuántas páginas
  ocupa al imprimir (no hay LibreOffice/soffice disponible aquí): Darío lo revisa con la vista previa de
  impresión de Excel.

## Consecuencias

- Migración `20261212190000_descripcion_de_simulador_opcional.sql` (aprobada y aplicada el 12-dic-2026):
  quita el `not null` de `sesiones_simulador.equipo` y cambia su check para permitir vacío o nulo (o, si
  tiene texto, que no sea solo espacios y máximo 100 caracteres). El formulario ya no exige el campo; vacío
  o solo espacios se guarda como `null`.
- Migración `20261212150000_bitacora_de_pilotos.sql`: agrega 5 columnas opcionales en `aeronaves`, la
  referencia horaria de `vuelos`, las tablas `horas_previas_tripulante` y `sesiones_simulador`, la columna
  `adjuntos.sesion_simulador_id` y el bucket `simulador-certificados`; reemplaza las tres restricciones de
  `adjuntos` para el cuarto dueño. **Mientras no esté aplicada, la app de Darío no debe correr desde esta rama**: Mantenimiento
  y Horas consultan las columnas nuevas.
- Orden con la Fase 9.2d: la migración de retención (`20261210120000`, ADR-0018) tampoco está aplicada y vive
  solo en su rama. Si se aplica primero esta, la de 9.2d queda con fecha anterior a la última aplicada: habrá
  que renombrarla con una fecha nueva o aplicarla con `--include-all`. Se decide al unir las ramas.
- **Retención (9.2d):** `adjuntos` tiene ahora un cuarto dueño. La tabla `adjuntos_archivados` de la migración
  de retención solo acepta vuelo, servicio y certificado (`num_nonnulls(...) = 1`): antes de aplicarla hay
  que agregarle `sesion_simulador_id`. Decidido (12-dic-2026): los certificados de simulador **no se archivan**
  con la alerta; solo se eliminan uno a uno, con constancia (ver «Conservación de los certificados de
  simulador» y ADR-0018).
- La pantalla lee todos los vuelos del piloto hasta el fin del periodo para calcular TOTAL ANTERIOR. Con
  muchos años de datos convendrá sumar en la base.
- Tipos de vuelo que existen en la app: Ferry, Survey, Test flight, Entrenamiento y Otro (`TIPOS_VUELO` en
  `src/features/vuelos/types.ts`). «Entrenamiento» va en ESCUELA DE ENTRENAMIENTO (punto 6b, decidido por
  Darío el 12-dic-2026).
