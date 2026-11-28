# Inventario del prototipo `reportes_vuelo.html`

Fuente: `docs/legacy/reportes_vuelo.html` (820372 bytes). Se omitió la línea 553 (`const TPL={...}`, plantillas
Excel en base64). Entre paréntesis va la **función o constante del prototipo** donde está cada elemento.
"POR CONFIRMAR" = no se puede determinar con certeza leyendo el código.

> El prototipo es un solo archivo JS sin módulos: todo vive en el objeto global `state`, se re-renderiza
> con `render()` concatenando HTML, y guarda datos con `put()`/`del()` en `claude.use("db")` o, si no
> existe, en `localStorage` con prefijo `rv_` (`init`, `put`, `del`, `ls`).

---

## 1. Pantallas y funciones

Menú lateral (`render`): Vuelo · Horas · Mant. · Historial · Dirección OPS · Config. Encabezado con fecha
larga y relojes Hora Colombia (UTC-5) y Hora UTC (`tick`, cada 1 s). Fila de KPIs del mes (`kpis`):
vuelos del mes, horas voladas del mes, número de aeronaves, aeronaves en alerta de mantenimiento.

| Pantalla (ruta nueva) | Función del prototipo | Contenido |
|---|---|---|
| Vuelo (`/vuelo`) | `views.vuelo`, `calc`, `guardar`, `condHTML`, `cbHTML` | Formulario de registro de vuelo: fecha, aeronave, piloto, copiloto, origen/destino OACI (lista `AIRPORTS`), horas encendido/apagado/despegue/aterrizaje, visual/instrumentos, combustible, tipo de vuelo (`TIPOS`), hoja N°, operador, adjuntos, observaciones. Al guardar llama `syncProg` y va a Historial. |
| Horas (`/horas`) | `views.horas` → `horasPanel`, `hCalc`, `mtr` | Medidores por piloto (día, quincena, mes, trimestre, año), banner de alertas, historial anual por mes o trimestre móvil, opcional horas por aeronave y por piloto×aeronave. |
| Mantenimiento (`/mantenimiento`) | `views.mant`, `servicio`, `svcHist`, `acHours` | Tarjeta por aeronave: horas totales, desde último servicio, intervalo, restantes, barra; registrar servicio (fecha, notas, documentos) e historial de servicios. |
| Historial (`/historial`) | `views.hist`, `exportar`, `selAll`, `updSel`, `delSel` | Tabla de vuelos con selección múltiple, eliminar, exportar CSV (`;`, con BOM). |
| Dirección OPS (`/direccion`) | `views.dir`, `pinGate`, `pinEntrar`, `pinCrear` | Protegida con código de 4 dígitos. Subsecciones en `dirv` (ver abajo). |
| Configuración (`/configuracion`) | `views.conf`, `nuevoAvion` | Alta/baja de aeronaves (matrícula, modelo, servicio cada 50/100 h, horas acumuladas H:MM). |

### Subsecciones de Dirección OPS (`dirv`)

| Subsección | Función | Contenido |
|---|---|---|
| Tablero de operaciones | `tabOps`, `cwOpen`, `cwHTML`, `cwSave`, `cwItems`, `cwSt`, `cwBadge` | CRUD de tripulantes (Piloto, Copiloto, Operador, Despachador — `CARGOS`) con licencias, médico, chequeos, cursos, simulador, adjuntos; tabla de alertas de vencimiento; filtro por cargo. |
| Programación tripulaciones | `xv.prog`, `paint`, `paintC`, `resetC`, `autoProg`, `candProg`, `restCheck`, `maxRun` | Cuadrícula mensual por piloto con estados (`EST`); vistas Programada y Cumplida; generación automática; validación de descanso y consecutivos. |
| Modificar datos de vuelo | `dirv.datos`, `guardaEdit` | Edición de un vuelo registrado. |
| Documentos | `dirv.docs` | Consulta de adjuntos de vuelos y biblioteca de documentos (`docs`). |
| Control de horas | `dirv.rep`, `repBody`, `wrap` | `horasPanel` + reporte por rango de fechas (descarga HTML para imprimir) + CSV. |
| Certificaciones | `dirv.cert`, `certBody`, `dlCertPDF` | Certificación de horas de un piloto en un rango (PDF carta o HTML). |
| Aeronaves | `dirv.avi`, `guardaAv`, `fuelMes` | Editar aeronave (renombrar matrícula actualiza sus vuelos), combustible tanqueado del mes por aeronave, flota. |
| Respaldos | `dirv.bk`, `crearResp`, `snap`, `restaurar`, `restArch` | Copia en BD, descarga JSON, restaurar desde archivo o copia guardada. |
| Aerocivil | `views.xl` → `xv.db`, `xv.rep`, `xv.est` | Importar Excel, ver/descargar "base de datos" como libro Excel, reportes mensuales Aerocivil (PDF), estadísticas guardadas y carta de estadística. |
| Datos de la compañía | `ciaView`, `ciaSave`, `getCia` | Nombre, dirección, web, ciudad, director de operaciones, destinatario de la estadística. |
| Código de acceso | `pinCambio`, `pinCambiar` | Cambiar el PIN. |

### Código presente pero no enlazado desde la interfaz

Solo aparecen en su propia definición (sin llamadas): `setup`, `mkAdmin`, `login`/`entrar`, `salir`
(flujo de usuario/contraseña desactivado: `me()` devuelve siempre `{nombre:"Operador",rol:"admin"}`),
`dlComp`, `dlCtl`, `dlPDF`, `makePDF`, `dlTpl`, `nuevoUsuario`, `setLic`, `docVuelo`, `docGen`, `cwImport`,
`repHTML`. **POR CONFIRMAR** si alguna de estas funciones debe existir en la nueva versión.

---

## 2. Reglas de negocio

### 2.1 Tiempos
- Formato de hora 24 h `HH:MM` validado con `/^([01]\d|2[0-3]):[0-5]\d$/` (`m`, `fmt`).
- Duración = fin − inicio en minutos; si es negativa suma 1440 (cruce de medianoche) (`diff`).
- Tiempo total = encendido→apagado; tiempo de vuelo = despegue→aterrizaje; vuelo no puede superar total (`guardar`, `guardaEdit`).
- Visual + instrumentos ≤ tiempo total; ambos opcionales (`readCond`, `condSum`).
- Duraciones se guardan en **minutos** (`total`, `vuelo`, `tvis`, `tins`). Visualización `H:MM` (`hm`).
- Horas de aeronave (`horasIni`, `servicioBase`) se guardan en **horas decimales**, no minutos (`nuevoAvion`, `hmIn`, `guardaAv`). Inconsistencia a resolver.
- Origen/destino: 4 letras OACI `/^[A-Z]{4}$/`; piloto ≠ copiloto; aeronave, piloto y tipo obligatorios (`guardar`).

### 2.2 Límites de horas por tripulante (`LIM`, `horasPanel`, `hCalc`)
| Periodo | Límite | Minutos | Definición en el código |
|---|---|---|---|
| Día | 9 h | 540 | Fecha de referencia |
| Quincena | 50 h | 3000 | 1–15 o 16–fin de mes según el día de referencia |
| Mes | 90 h | 5400 | Mes calendario |
| Trimestre | 270 h | 16200 | Mes de referencia + 2 meses anteriores (móvil) |
| Año | 1000 h | 60000 | Año calendario |

- Suma vuelos como piloto **y** como copiloto (`hAgg`).
- **Base de cálculo:** `state.hb="total"` → `fh()` usa el tiempo **total (encendido a apagado)**, no el de vuelo; el texto de pantalla lo confirma. **POR CONFIRMAR** que esta sea la regla deseada.
- `fh()` incluye horas importadas de Excel (`hdia`) solo para meses/pilotos sin vuelos registrados.
- Alertas en Horas (`hCls`, `horasPanel`): ok < 80 %, ámbar 80–99 %, rojo ≥ 100 %. **Distinto** del nivel de fatiga (ver 2.3).
- "Resumen horas" (`repSheets`) marca exceso de quincena 50 h y mes 90 h.
- Leyenda en plantilla de horas (`compHoras`): (A) quincena 50 h, (B) mes 90 h, (C) trimestre 270 h, (D) año 1.000 h.

### 2.3 Nivel de fatiga (`fatiga`, `LIMD`, dentro de `XL`)
- Ratio = máximo entre: día máximo del mes / 540, quincena 1 / 3000, quincena 2 / 3000, mes / 5400.
- **Verde** < 50 %, **Ámbar** 50 % a < 100 %, **Rojo** ≥ 100 %.
- No incluye trimestre ni año. Se escribe en la hoja de horas (celda `AB` de filas 18–22) al generar el Excel/PDF de horas.
- **POR CONFIRMAR:** se usan dos umbrales distintos (fatiga 50 % vs. alertas de pantalla 80 %).

### 2.4 Programación y descanso (`restCheck`, `maxRun`, `ASG`, `MAXC`, `autoProg`, `candProg`)
- Mínimo **9 días LIBRE** en el mes calendario, en **3 periodos de 2 días consecutivos + 1 periodo de 3 días consecutivos** (`restCheck`: un bloque ≥ 3 y el resto aportando ≥ 3 pares; total ≥ 9).
- Máximo **5 asignaciones consecutivas** (`MAXC=5`); cuentan como asignación: VUELO, VUELO/ESCUELA, ESCUELA DE TIERRA, SIMULADOR, RESERVA (`ASG`).
- Estados (`EST`): VUELO (V), RESERVA (R), LIBRE (L), SIMULADOR (S), ESCUELA DE TIERRA (E), BLANCO (B), VACACIONES (VC en pantalla / VA en plantilla), OPERACIONES (O). Legado: VUELO/ESCUELA (V/E) se muestra como VUELO (`getS`).
- Propuesta automática: conserva VACACIONES, prueba patrones de bloques de descanso 3-2-2-2 en distinto orden, y convierte en RESERVA los días VUELO donde `(día+índice piloto)%7===3` (`autoProg`). **POR CONFIRMAR** si esa heurística de RESERVA es regla de negocio.
- Programación cumplida = edición manual > día con vuelo reportado (VUELO) > programado (`getC`, `cumRaw`).
- Al registrar/editar un vuelo, el día queda en VUELO para piloto y copiloto; avisa si estaba LIBRE o VACACIONES (`syncProg`).

### 2.5 Combustible (`DENS`, `cbCalc`, `cbRead`, `fuelMes`)
- Densidades: **Jet A1 6.7 lb/gal**, **AVGAS 6 lb/gal**.
- Campos: tanqueado (opcional), total en aeronave, remanente; cada uno en lb o gal.
- Usado = total − remanente; antes de tanquear = total − tanqueado.
- Validaciones: remanente ≤ total; tanqueado ≤ total; números ≥ 0; si hay datos, tipo obligatorio.

### 2.6 Mantenimiento (`views.mant`, `kpis`, `servicio`)
- Horas totales = `horasIni`×60 + suma de `vuelo` de sus vuelos (`acHours`). Usa tiempo de **vuelo**.
- Intervalo de servicio: 50 o 100 h (`views.conf`, `dirv.avi`); importadas desde Excel quedan en 100 (`saveControl`).
- Restante = intervalo − (total − servicioBase). Estado: rojo si vencido, ámbar si restante < 10 % del intervalo, verde en otro caso.
- Registrar servicio pone `servicioBase` = horas totales actuales y agrega al historial.

### 2.7 Vigencias de certificados y cursos (`RV`, `medVenc`, `cwSingle`, `cwItems`, `cwSt`, `addM`)
| Ítem | Vigencia |
|---|---|
| Certificado médico | 6 o 12 meses desde expedición (por defecto 12) |
| Chequeo de vuelo (por aeronave y posición) | 6 o 12 meses (por defecto 12) |
| Simulador | 6 meses |
| Curso CRM, Ditching, Evacuación, Mercancías peligrosas | 24 meses |
| Otros cursos | Meses definidos por el usuario |
| Cursos de tierra | Sin vigencia calculada |
| Licencias | Sin vigencia (solo tipo y número) |

- Alertas (`cwSt`): **rojo** si vencido o vence en ≤ 1 mes; **ámbar** si vence en ≤ 2 meses. Para "otros cursos": rojo solo al vencer, ámbar a ≤ 2 meses.
- Suma de meses respeta fin de mes (`addM`). Fecha "hoy" en America/Bogota (`hoyB`).

### 2.8 Tipos de vuelo (`TIPOS`, `tipoDe`)
Ferry, Survey, Test flight, Entrenamiento, Otro (texto libre). Al importar Excel se deduce de las
observaciones por palabras clave (FERRY, SURVEY, TEST/PRUEBA/COMPROBA, ENTREN/TRAINING/PROFICIEN/CHEQUEO/CHECK).

### 2.9 Acceso
- Dirección OPS con PIN de 4 dígitos, SHA-256 con sal; 5 intentos fallidos → bloqueo de 60 s (`pinEntrar`, `hash`).
- Todos los usuarios son admin (`me`, `isAdmin`). **POR CONFIRMAR** el modelo de usuarios/roles real.

---

## 3. Colecciones de datos y campos

Colecciones (`state.D`, `init`): `users`, `aircraft`, `flights`, `docs`, `backups`, `schedule`, `hdia`,
`reportes`, `crew`, `ajustes`. Respaldos incluyen `COLS` = todas menos `backups` y `ajustes`.

| Colección | Clave | Campos (función de origen) |
|---|---|---|
| `flights` | `uid()` o `cv_<matrícula>_<vn>` si se importó | `fecha`, `avion` (matrícula), `equipo` (modelo), `piloto` (id crew), `copiloto`, `origen`, `destino`, `encendido`, `apagado`, `despegue`, `aterrizaje` (HH:MM), `total`, `vuelo` (min), `tvis`, `tins` (min), `cb` {`tipo`, `t`, `a`, `r` → {`v`,`u`}}, `tipo`, `hoja`, `operador`, `obs`, `docs` [{`nombre`,`url`}]; si importado: `fuente`, `vn`; en edición `cond:""` (`guardar`, `guardaEdit`, `saveControl`). Formato antiguo de `cb` {`t`,`r`,`u`} normalizado por `cbNorm`. |
| `aircraft` | `uid()` o `ac_<matrícula>` | `id`, `matricula`, `modelo`, `intervalo` (50/100), `horasIni`, `servicioBase` (horas decimales), `servicios` [{`id`,`fecha`,`horas` (min),`nota`,`docs`}] (`nuevoAvion`, `guardaAv`, `servicio`) |
| `crew` | `uid()` o `p_<nombre>_<apellido>` | `id`, `nombre`, `cargo`, `doc`, `vinc`, `lics` [{`tipo`,`num`}], `med` {`exp`,`vig`,`venc`,`docs`}, `chq` [{`ac`,`pos`,`fecha`,`vig`,`docs`}], `tierra` [{`equipo`,`fecha`,`docs`}], `sim` [{`equipo`,`fecha`,`docs`}], `crm`, `dit`, `evac`, `mp` (fechas), `crmD`, `ditD`, `evacD`, `mpD` (docs), `otros` [{`curso`,`fecha`,`vig`,`docs`}] (`crewBlank`, `cwSave`) |
| `schedule` | `<YYYY-MM>_<piloto>` (programada) / `C_<YYYY-MM>_<piloto>` (ajustes cumplida) | Programada: `ym`, `piloto`, `dias` [estado por día]. Cumplida: `mes`, `piloto`, `cumplida:1`, `dias` (`paint`, `paintC`) |
| `hdia` | `<YYYY-MM>_<piloto>` | `ym`, `piloto`, `min` [minutos por día], `fuente` (`importXL`) |
| `reportes` | `<YYYY-MM>` | `ym`, `fecha`, `archivo`, `url`, `stats` (ver `statsMes`), `ctlUrl/ctlArchivo/ctlFecha`, `hrsUrl/…`, `progCumUrl/…`, `cartaUrl/…` |
| `docs` | `uid()` | `nombre`, `url`, `cat`, `fecha` (`dlCertPDF`, `docGen`) |
| `backups` | `uid()` | `fecha`, `nota`, `data` (JSON de `snap`) |
| `ajustes` | `pin` / `cia` | `pin`: {`salt`,`h`}; `cia`: {`nombre`,`dir`,`web`,`ciudad`,`director`,`destEst`} |
| `users` | usuario | **Obsoleta**: `migrarUsers` la convierte a `crew` y la borra. Campos: `nombre`, `usuario`, `rol`, `salt`, `h`, `lic`, `licNum`. |

`statsMes` produce: `vuelos`, `min_total`, `min_vuelo`, `min_visual`, `min_instr`, `base`, `pilotos{id:{nombre,q1,q2,mes,vuelos,diasVuelo,libre,descansoOk}}`, `aeronaves{mat:{vuelos,min_total,min_vuelo}}`, `tipos{tipo:{vuelos,min_total}}`, `comb{tipo:{vuelos,lb,gal}}`.

---

## 4. Reportes generados

| Reporte | Formato | Función | Notas |
|---|---|---|---|
| Control de vuelos (plantilla) | PDF | `dlCtlPDF` → `XL("ctl")` + `XP.make` | Una hoja por matrícula `HK-xxxx` de la plantilla; código `4_XCL_AVI_BOG_COL_018` (`ctlSheets`). Aeronaves sin hoja en plantilla → advertencia. |
| Horas diarias, quincenales y mensuales (plantilla) | PDF | `dlHrsPDF` → `XL("hrs")` (`fillHoras`) | Código `4_XCL_AVI_COL_BOG_012`. Máximo **5 pilotos** por hoja de mes; incluye semanas y nivel de fatiga. |
| Programación de pilotos cumplida (plantilla) | PDF y Excel | `dlProgPDF`, `dlProgExcel` → `XL("prg")` (`fillProg`) | Código `4_XCL_AVI_COL_BOG_011`. Máximo 5 pilotos. |
| Certificación de horas | PDF carta (o HTML) | `dlCertPDF`, `cartaPDF`, `certBody` | Estructura del Word "Cartas - comunicados". Se archiva en `docs`. |
| Carta de estadística mensual | PDF carta | `dlEstPDF`, `cartaPDF`, `statsMes` | Dirigida a la Aerocivil (`destEst`). Se archiva en `reportes`. |
| Reporte de operaciones por rango | HTML imprimible | `dirv.rep`, `repBody`, `wrap` | Por piloto, aeronave, tipo, visual/instrumentos, combustible, detalle. |
| Historial de vuelos | CSV (`;`) | `exportar` | |
| Libro "base de datos" | XLSX (SheetJS) | `dlDB`, `SH` | Hojas: Vuelos, Tripulación, Pilotos, Aeronaves, Programación, Programación cumplida, Horas diarias, Documentos. |
| Respaldo | JSON | `snap`, `bajar` | |

**Importación** (`importXL`, `parseControl`, `parseSheet`, `saveControl`, `pilotId`): lee libros de
Control de vuelos (fila 11 con "Vuelo"/"Hoja"), Horas (título con "HORAS") y Programación (título con
"PROGR"); crea tripulantes y aeronaves faltantes; los nombres se emparejan por primer + último token
normalizado (`pkey`).

**Datos fijos en el código** (**POR CONFIRMAR** si deben ser configurables): nombre de empresa
"Xcalibur Multiphysics S.A.S" en `compHoras`; "Rev. Original" / "Abril de 2025" en `compHead`;
lista de aeropuertos `AIRPORTS`; dependencias externas por CDN: SheetJS 0.18.5, JSZip 3.10.1, pdf-lib 1.17.1.

---

## 5. Puntos POR CONFIRMAR (resumen)

1. Base de horas para límites: tiempo total (encendido–apagado, actual) vs. tiempo de vuelo.
2. Dos umbrales de alerta: fatiga (50 %/100 %) y pantalla de horas (80 %/100 %).
3. El nivel de fatiga ignora trimestre y año.
4. Unidades de aeronave en horas decimales vs. regla del proyecto de minutos enteros.
5. Heurística de RESERVA en la programación automática.
6. Modelo de usuarios/roles (hoy todos admin; login desactivado).
7. Límite de 5 pilotos por hoja en las plantillas.
8. Funciones no enlazadas (sección 1) y datos fijos (sección 4).
9. Abreviatura de VACACIONES: "VC" en pantalla vs. "VA" en plantilla.
