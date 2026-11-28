# Esquema de base de datos (Supabase)

- **Fase:** 1.1 — Diseño. **Estado:** borrador para revisión de Darío y Duvan.
- **Decisión y convenciones:** [ADR-0002](../decisiones/ADR-0002-base-de-datos.md).
- **SQL completo (borrador, NO ejecutado):** `supabase/migrations/BORRADOR_0001_esquema.sql`.
- **Fuente funcional:** [INVENTARIO.md](../legacy/INVENTARIO.md) del prototipo. Algunos tipos se confirmaron
  leyendo el código del prototipo: `operador` es texto libre, `doc` es "Documento de identidad", `vinc` es
  "Fecha de vinculación", `chq.ac` y `chq.pos` son texto libre y las observaciones admiten hasta 2000
  caracteres.

## 1. Resumen

| Tabla                         | Para qué sirve                                                                                |
| ----------------------------- | --------------------------------------------------------------------------------------------- |
| `perfiles`                    | Perfil de cada usuario de Auth: nombre, rol (piloto, director, admin) y tripulante vinculado. |
| `compania`                    | Datos de la compañía (una sola fila).                                                         |
| `tripulantes`                 | Pilotos, copilotos, operadores y despachadores.                                               |
| `tripulante_licencias`        | Licencias de cada tripulante (tipo y número).                                                 |
| `tripulante_certificados`     | Certificado médico, chequeos de vuelo y cursos, con su fecha y vigencia.                      |
| `aeronaves`                   | Flota: matrícula, modelo, intervalo de servicio, horas iniciales y base de servicio.          |
| `servicios_mantenimiento`     | Historial de servicios de cada aeronave.                                                      |
| `vuelos`                      | Registro de vuelos con todos los campos del prototipo.                                        |
| `adjuntos`                    | Metadatos de archivos en Storage de vuelos, servicios y certificados.                         |
| `programacion_dias`           | Programación por tripulante y día: estado programado y ajuste manual de la cumplida.          |
| `horas_importadas`            | Minutos por tripulante y día importados de Excel.                                             |
| `reportes_mensuales`          | Estadísticas guardadas de cada mes.                                                           |
| `reportes_mensuales_archivos` | PDF generados de cada mes (reporte Aerocivil, control de vuelos, horas, programación, carta). |
| `documentos`                  | Biblioteca de documentos generados (por ejemplo, certificaciones de horas).                   |
| `respaldos`                   | Copias de respaldo (archivo JSON en Storage).                                                 |
| `auditoria`                   | Historial de cambios: quién insertó, modificó o borró cada registro y los datos.              |

```mermaid
erDiagram
  AUTH_USERS ||--|| PERFILES : "1 a 1"
  TRIPULANTES |o--o| PERFILES : "usuario del tripulante"
  TRIPULANTES ||--o{ TRIPULANTE_LICENCIAS : tiene
  TRIPULANTES ||--o{ TRIPULANTE_CERTIFICADOS : tiene
  TRIPULANTES ||--o{ PROGRAMACION_DIAS : tiene
  TRIPULANTES ||--o{ HORAS_IMPORTADAS : tiene
  TRIPULANTES ||--o{ VUELOS : "piloto"
  TRIPULANTES |o--o{ VUELOS : "copiloto"
  AERONAVES ||--o{ VUELOS : vuela
  AERONAVES ||--o{ SERVICIOS_MANTENIMIENTO : recibe
  VUELOS |o--o{ ADJUNTOS : tiene
  SERVICIOS_MANTENIMIENTO |o--o{ ADJUNTOS : tiene
  TRIPULANTE_CERTIFICADOS |o--o{ ADJUNTOS : tiene
  REPORTES_MENSUALES ||--o{ REPORTES_MENSUALES_ARCHIVOS : genera
```

`compania`, `documentos`, `respaldos` y `auditoria` no tienen claves foráneas hacia otras tablas del
negocio.

## 2. Convenciones

Ver [ADR-0002](../decisiones/ADR-0002-base-de-datos.md#convenciones). En resumen:

- `snake_case` en español; PK `id uuid default gen_random_uuid()` (excepto `perfiles.id` = `auth.users.id`).
- Horas y duraciones en **minutos enteros**, sufijo `_min`.
- `date` para días de calendario, `time` para horas locales del vuelo, `timestamptz` para momentos exactos.
  Zona horaria America/Bogota.
- Listas cerradas como `text` + `CHECK`, en minúsculas.
- **Metadatos** en todas las tablas salvo `auditoria`. En las tablas de abajo se omiten:

| Columna      | Tipo          | Nulo | Notas                                             |
| ------------ | ------------- | ---- | ------------------------------------------------- |
| `created_at` | `timestamptz` | no   | Lo fija el trigger `fijar_metadatos` al insertar. |
| `created_by` | `uuid`        | sí   | `auth.uid()` al insertar. FK `auth.users(id)`.    |
| `updated_at` | `timestamptz` | no   | Lo fija el trigger en cada cambio.                |
| `updated_by` | `uuid`        | sí   | `auth.uid()` en cada cambio. FK `auth.users(id)`. |

`created_by` y `updated_by` quedan nulos cuando escribe el sistema (por ejemplo, la migración con la clave
de servicio). El trigger impide que un cliente cambie `created_at` o `created_by` después de crear el
registro.

## 3. Tablas

### 3.1 `perfiles`

| Columna         | Tipo      | Nulo | Clave / defecto                                  | Restricción / nota                                |
| --------------- | --------- | ---- | ------------------------------------------------ | ------------------------------------------------- |
| `id`            | `uuid`    | no   | PK; FK `auth.users(id)` `on delete cascade`      | Mismo id del usuario de Auth.                     |
| `nombre`        | `text`    | sí   |                                                  | Viene de los metadatos al invitarlo.              |
| `rol`           | `text`    | sí   |                                                  | `piloto`, `director`, `admin`. Nulo = sin acceso. |
| `tripulante_id` | `uuid`    | sí   | FK `tripulantes(id)` `on delete restrict`; único |                                                   |
| `activo`        | `boolean` | no   | `true`                                           | Inactivo = sin acceso.                            |

- `CHECK`: si `rol = 'piloto'`, `tripulante_id` es obligatorio.
- El perfil lo crea el trigger `crear_perfil` al crearse el usuario en Auth, sin rol.

### 3.2 `compania`

| Columna                    | Tipo      | Nulo | Clave / defecto | Restricción / nota                       |
| -------------------------- | --------- | ---- | --------------- | ---------------------------------------- |
| `id`                       | `uuid`    | no   | PK              |                                          |
| `unica`                    | `boolean` | no   | `true`; único   | `CHECK (unica)`: una sola fila.          |
| `nombre`                   | `text`    | no   |                 | No vacío.                                |
| `direccion`                | `text`    | sí   |                 |                                          |
| `web`                      | `text`    | sí   |                 |                                          |
| `ciudad`                   | `text`    | sí   |                 |                                          |
| `director_operaciones`     | `text`    | sí   |                 |                                          |
| `destinatario_estadistica` | `text`    | sí   |                 | Destinatario de la carta de estadística. |

### 3.3 `tripulantes`

| Columna               | Tipo      | Nulo | Clave / defecto | Restricción / nota                                       |
| --------------------- | --------- | ---- | --------------- | -------------------------------------------------------- |
| `id`                  | `uuid`    | no   | PK              |                                                          |
| `nombre`              | `text`    | no   |                 | Nombre completo, no vacío.                               |
| `cargo`               | `text`    | no   |                 | `piloto`, `copiloto`, `operador`, `despachador`.         |
| `documento_identidad` | `text`    | sí   |                 |                                                          |
| `fecha_vinculacion`   | `date`    | sí   |                 |                                                          |
| `activo`              | `boolean` | no   | `true`          | Reemplaza el borrado si tiene vuelos.                    |
| `id_legado`           | `text`    | sí   | único           | Clave del prototipo (`uid()` o `p_<nombre>_<apellido>`). |

### 3.4 `tripulante_licencias`

| Columna         | Tipo   | Nulo | Clave / defecto                                  | Restricción / nota               |
| --------------- | ------ | ---- | ------------------------------------------------ | -------------------------------- |
| `id`            | `uuid` | no   | PK                                               |                                  |
| `tripulante_id` | `uuid` | no   | FK `tripulantes(id)` `on delete cascade`; índice |                                  |
| `tipo`          | `text` | sí   |                                                  | `CHECK`: tipo o número no vacío. |
| `numero`        | `text` | sí   |                                                  |                                  |

### 3.5 `tripulante_certificados`

Una fila por certificado médico, chequeo o curso. Varias filas del mismo tipo forman el historial; la
vigente es la de fecha más reciente (regla en `src/domain`).

| Columna          | Tipo       | Nulo | Clave / defecto                                  | Restricción / nota                                 |
| ---------------- | ---------- | ---- | ------------------------------------------------ | -------------------------------------------------- |
| `id`             | `uuid`     | no   | PK                                               |                                                    |
| `tripulante_id`  | `uuid`     | no   | FK `tripulantes(id)` `on delete cascade`; índice |                                                    |
| `tipo`           | `text`     | no   |                                                  | Ver tabla de tipos.                                |
| `fecha`          | `date`     | sí   |                                                  | Expedición o realización.                          |
| `vigencia_meses` | `smallint` | sí   |                                                  | `> 0`. Ver tabla de tipos.                         |
| `equipo`         | `text`     | sí   |                                                  | Solo `chequeo_vuelo`, `curso_tierra`, `simulador`. |
| `posicion`       | `text`     | sí   |                                                  | Solo `chequeo_vuelo`.                              |
| `nombre_curso`   | `text`     | sí   |                                                  | Solo `otro_curso`.                                 |

| `tipo`                  | Prototipo | `vigencia_meses`                                        |
| ----------------------- | --------- | ------------------------------------------------------- |
| `medico`                | `med`     | Obligatoria: 6 o 12.                                    |
| `chequeo_vuelo`         | `chq`     | Obligatoria: 6 o 12.                                    |
| `curso_tierra`          | `tierra`  | Nula (sin vigencia calculada).                          |
| `simulador`             | `sim`     | Nula: la vigencia fija de 6 meses vive en `src/domain`. |
| `crm`                   | `crm`     | Nula: 24 meses fijos en `src/domain`.                   |
| `ditching`              | `dit`     | Nula: 24 meses fijos en `src/domain`.                   |
| `evacuacion`            | `evac`    | Nula: 24 meses fijos en `src/domain`.                   |
| `mercancias_peligrosas` | `mp`      | Nula: 24 meses fijos en `src/domain`.                   |
| `otro_curso`            | `otros`   | Opcional: meses definidos por el usuario.               |

El vencimiento no se guarda: se calcula en `src/domain` sumando meses con la regla de fin de mes del
prototipo (`addM`).

### 3.6 `aeronaves`

| Columna                  | Tipo      | Nulo | Clave / defecto | Restricción / nota                                       |
| ------------------------ | --------- | ---- | --------------- | -------------------------------------------------------- |
| `id`                     | `uuid`    | no   | PK              |                                                          |
| `matricula`              | `text`    | no   | único           | En mayúsculas y sin espacios al inicio o al final.       |
| `modelo`                 | `text`    | sí   |                 |                                                          |
| `intervalo_servicio_min` | `integer` | no   |                 | `3000` (50 h) o `6000` (100 h).                          |
| `horas_iniciales_min`    | `integer` | no   | `0`             | `>= 0`. Prototipo `horasIni` (horas decimales × 60).     |
| `servicio_base_min`      | `integer` | no   | `0`             | `>= 0`. Prototipo `servicioBase` (horas decimales × 60). |
| `activa`                 | `boolean` | no   | `true`          | Reemplaza el borrado si tiene vuelos.                    |
| `id_legado`              | `text`    | sí   | único           | Clave del prototipo (`uid()` o `ac_<matrícula>`).        |

Las horas totales (`horas_iniciales_min` + suma de `tiempo_vuelo_min` de sus vuelos), las restantes y el
estado de mantenimiento se calculan en `src/domain`. Renombrar la matrícula ya no exige actualizar los
vuelos: estos apuntan a `aeronave_id`.

### 3.7 `servicios_mantenimiento`

| Columna              | Tipo      | Nulo | Clave / defecto                                | Restricción / nota                                         |
| -------------------- | --------- | ---- | ---------------------------------------------- | ---------------------------------------------------------- |
| `id`                 | `uuid`    | no   | PK                                             |                                                            |
| `aeronave_id`        | `uuid`    | no   | FK `aeronaves(id)` `on delete cascade`; índice |                                                            |
| `fecha`              | `date`    | no   |                                                |                                                            |
| `horas_aeronave_min` | `integer` | no   |                                                | `>= 0`. Horas totales de la aeronave al hacer el servicio. |
| `notas`              | `text`    | sí   |                                                |                                                            |
| `id_legado`          | `text`    | sí   | único                                          |                                                            |

Trigger `actualizar_servicio_base`: al insertar un servicio, `aeronaves.servicio_base_min` toma el valor
de `horas_aeronave_min`, como hacía `servicio` en el prototipo.

### 3.8 `vuelos`

| Columna                        | Tipo      | Nulo | Clave / defecto                                   | Restricción / nota                                         |
| ------------------------------ | --------- | ---- | ------------------------------------------------- | ---------------------------------------------------------- |
| `id`                           | `uuid`    | no   | PK                                                |                                                            |
| `fecha`                        | `date`    | no   | índice                                            |                                                            |
| `aeronave_id`                  | `uuid`    | no   | FK `aeronaves(id)` `on delete restrict`; índice   |                                                            |
| `piloto_id`                    | `uuid`    | no   | FK `tripulantes(id)` `on delete restrict`; índice |                                                            |
| `copiloto_id`                  | `uuid`    | sí   | FK `tripulantes(id)` `on delete restrict`; índice | Distinto de `piloto_id`.                                   |
| `origen`                       | `text`    | no   |                                                   | OACI: `^[A-Z]{4}$`.                                        |
| `destino`                      | `text`    | no   |                                                   | OACI: `^[A-Z]{4}$`.                                        |
| `hora_encendido`               | `time`    | sí   |                                                   | Obligatoria salvo en vuelos importados.                    |
| `hora_apagado`                 | `time`    | sí   |                                                   | Ídem.                                                      |
| `hora_despegue`                | `time`    | sí   |                                                   | Ídem.                                                      |
| `hora_aterrizaje`              | `time`    | sí   |                                                   | Ídem.                                                      |
| `tiempo_total_min`             | `integer` | no   | `0`                                               | Encendido → apagado. Ver coherencia.                       |
| `tiempo_vuelo_min`             | `integer` | no   | `0`                                               | Despegue → aterrizaje. Ver coherencia.                     |
| `tiempo_visual_min`            | `integer` | sí   |                                                   | `>= 0`.                                                    |
| `tiempo_instrumentos_min`      | `integer` | sí   |                                                   | `>= 0`.                                                    |
| `tipo_vuelo`                   | `text`    | sí   |                                                   | `ferry`, `survey`, `test_flight`, `entrenamiento`, `otro`. |
| `tipo_vuelo_otro`              | `text`    | sí   |                                                   | Texto libre; solo si `tipo_vuelo = 'otro'`.                |
| `numero_hoja`                  | `text`    | sí   |                                                   | "Hoja N°".                                                 |
| `operador`                     | `text`    | sí   |                                                   | Texto libre, como en el prototipo.                         |
| `combustible_tipo`             | `text`    | sí   |                                                   | `jet_a1`, `avgas`.                                         |
| `combustible_tanqueado`        | `numeric` | sí   |                                                   | `>= 0`. Opcional.                                          |
| `combustible_tanqueado_unidad` | `text`    | sí   |                                                   | `lb`, `gal`.                                               |
| `combustible_total`            | `numeric` | sí   |                                                   | `>= 0`. Total en la aeronave.                              |
| `combustible_total_unidad`     | `text`    | sí   |                                                   | `lb`, `gal`.                                               |
| `combustible_remanente`        | `numeric` | sí   |                                                   | `>= 0`.                                                    |
| `combustible_remanente_unidad` | `text`    | sí   |                                                   | `lb`, `gal`.                                               |
| `observaciones`                | `text`    | sí   |                                                   | Máximo 2000 caracteres.                                    |
| `fuente_importacion`           | `text`    | sí   |                                                   | Archivo de Excel de origen; nulo si se registró en la app. |
| `numero_vuelo_importado`       | `text`    | sí   |                                                   | Número de vuelo del Excel (`vn`).                          |
| `id_legado`                    | `text`    | sí   | único                                             | Clave del prototipo.                                       |

Restricciones (`CHECK`):

- `copiloto_id` distinto de `piloto_id`.
- Vuelos registrados en la app (`fuente_importacion` nula):
  - Las 4 horas son obligatorias.
  - `tiempo_total_min` = apagado − encendido y `tiempo_vuelo_min` = aterrizaje − despegue, en minutos;
    si la resta es negativa se suman 1440 (cruce de medianoche).
  - `tiempo_vuelo_min <= tiempo_total_min`.
- Todos los vuelos: `tiempo_visual_min + tiempo_instrumentos_min <= tiempo_total_min` (nulos cuentan 0).
- Combustible: cada valor va con su unidad (los dos nulos o los dos llenos); si hay algún valor, el tipo
  es obligatorio.
- Remanente ≤ total y tanqueado ≤ total exigen convertir unidades con la densidad (Jet A1 6,7 lb/gal,
  AVGAS 6 lb/gal). Se validan en `src/domain`, no en la base de datos.
- Índice único (`aeronave_id`, `numero_vuelo_importado`) cuando hay número importado: evita importar dos
  veces el mismo vuelo (clave del prototipo `cv_<matrícula>_<vn>`).

El tipo de vuelo es obligatorio al registrar un vuelo nuevo (regla en `src/domain`). La base de datos lo
permite nulo porque el prototipo deja editar a "(Sin tipo)" e importar sin tipo.

Trigger `sincronizar_programacion` (`syncProg` del prototipo): al insertar un vuelo, o al cambiar su fecha,
piloto o copiloto, el día queda en `vuelo` en `programacion_dias.estado_programado` del piloto y del
copiloto. Si ya era `vuelo` o `vuelo_escuela` no lo cambia. No aplica a vuelos importados, igual que en el
prototipo.

### 3.9 `adjuntos`

| Columna          | Tipo     | Nulo | Clave / defecto                                              | Restricción / nota                      |
| ---------------- | -------- | ---- | ------------------------------------------------------------ | --------------------------------------- |
| `id`             | `uuid`   | no   | PK                                                           |                                         |
| `vuelo_id`       | `uuid`   | sí   | FK `vuelos(id)` `on delete cascade`; índice                  | Exactamente uno de los tres dueños.     |
| `servicio_id`    | `uuid`   | sí   | FK `servicios_mantenimiento(id)` `on delete cascade`; índice |                                         |
| `certificado_id` | `uuid`   | sí   | FK `tripulante_certificados(id)` `on delete cascade`; índice |                                         |
| `bucket`         | `text`   | no   |                                                              | Debe corresponder al dueño (ver abajo). |
| `ruta`           | `text`   | no   | único con `bucket`                                           | Empieza por `<id del dueño>/`.          |
| `nombre_archivo` | `text`   | no   |                                                              | Nombre original, no vacío.              |
| `tipo_mime`      | `text`   | sí   |                                                              |                                         |
| `tamano_bytes`   | `bigint` | sí   |                                                              | `>= 0`.                                 |

| Dueño            | `bucket`                   | `ruta`                       |
| ---------------- | -------------------------- | ---------------------------- |
| `vuelo_id`       | `vuelos-adjuntos`          | `<vuelo_id>/<archivo>`       |
| `servicio_id`    | `mantenimiento-adjuntos`   | `<servicio_id>/<archivo>`    |
| `certificado_id` | `tripulacion-certificados` | `<certificado_id>/<archivo>` |

Borrar la fila no borra el archivo de Storage: el servicio del módulo borra ambos.

### 3.10 `programacion_dias`

| Columna             | Tipo   | Nulo | Clave / defecto                          | Restricción / nota                         |
| ------------------- | ------ | ---- | ---------------------------------------- | ------------------------------------------ |
| `id`                | `uuid` | no   | PK                                       |                                            |
| `tripulante_id`     | `uuid` | no   | FK `tripulantes(id)` `on delete cascade` | Único con `fecha`.                         |
| `fecha`             | `date` | no   |                                          |                                            |
| `estado_programado` | `text` | sí   |                                          | Estado de la programación (ver lista).     |
| `estado_cumplido`   | `text` | sí   |                                          | Ajuste manual de la programación cumplida. |

- Estados: `vuelo`, `reserva`, `libre`, `simulador`, `escuela_tierra`, `blanco`, `vacaciones`,
  `operaciones` y `vuelo_escuela` (solo datos heredados; el prototipo lo muestra como VUELO).
- `CHECK`: al menos uno de los dos estados. Un día sin fila equivale al valor vacío del prototipo.
- La cumplida efectiva (ajuste manual > día con vuelo registrado > programado), la validación de descansos y
  el máximo de 5 asignaciones consecutivas se calculan en `src/domain`.

### 3.11 `horas_importadas`

| Columna         | Tipo      | Nulo | Clave / defecto                          | Restricción / nota |
| --------------- | --------- | ---- | ---------------------------------------- | ------------------ |
| `id`            | `uuid`    | no   | PK                                       |                    |
| `tripulante_id` | `uuid`    | no   | FK `tripulantes(id)` `on delete cascade` | Único con `fecha`. |
| `fecha`         | `date`    | no   |                                          |                    |
| `minutos`       | `integer` | no   |                                          | Entre 0 y 1440.    |
| `fuente`        | `text`    | sí   |                                          | Archivo de Excel.  |

Regla del prototipo (en `src/domain`): las horas importadas solo cuentan para los meses y tripulantes sin
vuelos registrados.

### 3.12 `reportes_mensuales`

| Columna                     | Tipo          | Nulo | Clave / defecto | Restricción / nota                                         |
| --------------------------- | ------------- | ---- | --------------- | ---------------------------------------------------------- |
| `id`                        | `uuid`        | no   | PK              |                                                            |
| `periodo`                   | `date`        | no   | único           | Primer día del mes (`CHECK` día = 1).                      |
| `estadisticas`              | `jsonb`       | no   |                 | Copia de las estadísticas del mes (`statsMes`) al generar. |
| `estadisticas_generadas_en` | `timestamptz` | no   | `now()`         |                                                            |

Las estadísticas se guardan como `jsonb` porque son una foto del mes en el momento de generar el reporte,
no datos que se editen.

### 3.13 `reportes_mensuales_archivos`

| Columna          | Tipo          | Nulo | Clave / defecto                                 | Restricción / nota                           |
| ---------------- | ------------- | ---- | ----------------------------------------------- | -------------------------------------------- |
| `id`             | `uuid`        | no   | PK                                              |                                              |
| `reporte_id`     | `uuid`        | no   | FK `reportes_mensuales(id)` `on delete cascade` | Único con `tipo`.                            |
| `tipo`           | `text`        | no   |                                                 | Ver lista.                                   |
| `nombre_archivo` | `text`        | no   |                                                 |                                              |
| `ruta`           | `text`        | no   | único                                           | Bucket `reportes`, empieza por `mensuales/`. |
| `generado_en`    | `timestamptz` | no   | `now()`                                         |                                              |

Tipos: `reporte_aerocivil`, `control_vuelos`, `horas_tripulacion`, `programacion_cumplida`,
`carta_estadistica`. Uno por tipo y mes, como en el prototipo (generar de nuevo reemplaza el anterior).

### 3.14 `documentos`

| Columna     | Tipo   | Nulo | Clave / defecto | Restricción / nota                            |
| ----------- | ------ | ---- | --------------- | --------------------------------------------- |
| `id`        | `uuid` | no   | PK              |                                               |
| `nombre`    | `text` | no   |                 |                                               |
| `categoria` | `text` | no   |                 | Por ejemplo, "Certificación de horas".        |
| `fecha`     | `date` | no   |                 |                                               |
| `ruta`      | `text` | no   | único           | Bucket `reportes`, empieza por `documentos/`. |
| `id_legado` | `text` | sí   | único           |                                               |

### 3.15 `respaldos`

| Columna        | Tipo          | Nulo | Clave / defecto | Restricción / nota                  |
| -------------- | ------------- | ---- | --------------- | ----------------------------------- |
| `id`           | `uuid`        | no   | PK              |                                     |
| `fecha`        | `timestamptz` | no   | `now()`         |                                     |
| `nota`         | `text`        | sí   |                 |                                     |
| `ruta`         | `text`        | no   | único           | Archivo JSON en bucket `respaldos`. |
| `tamano_bytes` | `bigint`      | sí   |                 | `>= 0`.                             |

### 3.16 `auditoria`

| Columna         | Tipo          | Nulo | Clave / defecto          | Restricción / nota                                                       |
| --------------- | ------------- | ---- | ------------------------ | ------------------------------------------------------------------------ |
| `id`            | `uuid`        | no   | PK                       |                                                                          |
| `tabla`         | `text`        | no   | índice con `registro_id` |                                                                          |
| `registro_id`   | `uuid`        | no   |                          |                                                                          |
| `operacion`     | `text`        | no   |                          | `INSERT`, `UPDATE`, `DELETE`.                                            |
| `usuario_id`    | `uuid`        | sí   |                          | `auth.uid()`. Sin FK para conservar el historial si se borra el usuario. |
| `fecha`         | `timestamptz` | no   | `now()`; índice          |                                                                          |
| `datos_antes`   | `jsonb`       | sí   |                          | Fila antes del cambio (`UPDATE`, `DELETE`).                              |
| `datos_despues` | `jsonb`       | sí   |                          | Fila después del cambio (`INSERT`, `UPDATE`).                            |

## 4. Mapa del prototipo al nuevo esquema

Cada colección y campo del inventario tiene destino. "domain" = se calcula en `src/domain` (Fase 2), no
se guarda. "Pn" = pregunta abierta de la sección 9.

### 4.1 `flights` → `vuelos`

| Prototipo                             | Nuevo                                                                                    |
| ------------------------------------- | ---------------------------------------------------------------------------------------- |
| clave `uid()` o `cv_<matrícula>_<vn>` | `vuelos.id` (uuid nuevo); la clave antigua en `id_legado`.                               |
| `fecha`                               | `fecha`                                                                                  |
| `avion` (matrícula)                   | `aeronave_id` (se busca la aeronave por matrícula).                                      |
| `equipo` (modelo)                     | No se guarda: se obtiene de `aeronaves.modelo`.                                          |
| `piloto`, `copiloto` (id de `crew`)   | `piloto_id`, `copiloto_id`.                                                              |
| `origen`, `destino`                   | `origen`, `destino`.                                                                     |
| `encendido`, `apagado`                | `hora_encendido`, `hora_apagado`.                                                        |
| `despegue`, `aterrizaje`              | `hora_despegue`, `hora_aterrizaje`.                                                      |
| `total`, `vuelo` (min)                | `tiempo_total_min`, `tiempo_vuelo_min`.                                                  |
| `tvis`, `tins` (min)                  | `tiempo_visual_min`, `tiempo_instrumentos_min`.                                          |
| `cb.tipo`                             | `combustible_tipo` ("Jet A1" → `jet_a1`, "AVGAS" → `avgas`).                             |
| `cb.t` {`v`, `u`}                     | `combustible_tanqueado`, `combustible_tanqueado_unidad`.                                 |
| `cb.a` {`v`, `u`}                     | `combustible_total`, `combustible_total_unidad`.                                         |
| `cb.r` {`v`, `u`}                     | `combustible_remanente`, `combustible_remanente_unidad`.                                 |
| `cb` formato antiguo {`t`, `r`, `u`}  | Se normaliza en la migración con la misma regla de `cbNorm` (Fase 9).                    |
| `tipo`                                | `tipo_vuelo`; un texto fuera de la lista va a `tipo_vuelo = 'otro'` + `tipo_vuelo_otro`. |
| `hoja`                                | `numero_hoja`                                                                            |
| `operador`                            | `operador`                                                                               |
| `obs`                                 | `observaciones`                                                                          |
| `docs` [{`nombre`, `url`}]            | Filas en `adjuntos` (`vuelo_id`); el archivo se copia al bucket `vuelos-adjuntos`.       |
| `fuente`                              | `fuente_importacion`                                                                     |
| `vn`                                  | `numero_vuelo_importado`                                                                 |
| `cond: ""` (en edición)               | **Descartado:** artefacto de `guardaEdit` sin datos.                                     |

### 4.2 `aircraft` → `aeronaves` y `servicios_mantenimiento`

| Prototipo                              | Nuevo                                                         |
| -------------------------------------- | ------------------------------------------------------------- |
| clave `uid()` o `ac_<matrícula>`, `id` | `aeronaves.id` (uuid nuevo); la clave antigua en `id_legado`. |
| `matricula`                            | `matricula`                                                   |
| `modelo`                               | `modelo`                                                      |
| `intervalo` (50 / 100 h)               | `intervalo_servicio_min` (3000 / 6000).                       |
| `horasIni` (horas decimales)           | `horas_iniciales_min` = `round(horasIni × 60)`.               |
| `servicioBase` (horas decimales)       | `servicio_base_min` = `round(servicioBase × 60)`.             |
| `servicios[].id`                       | `servicios_mantenimiento.id_legado`                           |
| `servicios[].fecha`                    | `servicios_mantenimiento.fecha`                               |
| `servicios[].horas` (min)              | `servicios_mantenimiento.horas_aeronave_min`                  |
| `servicios[].nota`                     | `servicios_mantenimiento.notas`                               |
| `servicios[].docs`                     | `adjuntos` (`servicio_id`), bucket `mantenimiento-adjuntos`.  |

### 4.3 `crew` → `tripulantes`, `tripulante_licencias`, `tripulante_certificados`

| Prototipo                                         | Nuevo                                                                                                      |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| clave `uid()` o `p_<nombre>_<apellido>`, `id`     | `tripulantes.id` (uuid nuevo); la clave antigua en `id_legado`.                                            |
| `nombre`                                          | `nombre`                                                                                                   |
| `cargo` (Piloto, Copiloto, Operador, Despachador) | `cargo` (`piloto`, `copiloto`, `operador`, `despachador`).                                                 |
| `doc`                                             | `documento_identidad`                                                                                      |
| `vinc`                                            | `fecha_vinculacion`                                                                                        |
| `lics` [{`tipo`, `num`}]                          | `tripulante_licencias` (`tipo`, `numero`).                                                                 |
| `med.exp`, `med.vig`                              | `tripulante_certificados` tipo `medico` (`fecha`, `vigencia_meses`).                                       |
| `med.venc`                                        | No se guarda: domain (`medVenc`).                                                                          |
| `med.docs`                                        | `adjuntos` del certificado médico.                                                                         |
| `chq` [{`ac`, `pos`, `fecha`, `vig`, `docs`}]     | Tipo `chequeo_vuelo`: `equipo` = `ac`, `posicion` = `pos`, `fecha`, `vigencia_meses`; `docs` → `adjuntos`. |
| `tierra` [{`equipo`, `fecha`, `docs`}]            | Tipo `curso_tierra`: `equipo`, `fecha`; `docs` → `adjuntos`.                                               |
| `sim` [{`equipo`, `fecha`, `docs`}]               | Tipo `simulador`: `equipo`, `fecha`; `docs` → `adjuntos`.                                                  |
| `crm`, `dit`, `evac`, `mp` (fechas)               | Tipos `crm`, `ditching`, `evacuacion`, `mercancias_peligrosas` (`fecha`).                                  |
| `crmD`, `ditD`, `evacD`, `mpD` (docs)             | `adjuntos` de esas filas. Si hay documentos sin fecha, la fila se crea con `fecha` nula.                   |
| `otros` [{`curso`, `fecha`, `vig`, `docs`}]       | Tipo `otro_curso`: `nombre_curso`, `fecha`, `vigencia_meses`; `docs` → `adjuntos`.                         |

### 4.4 `schedule` → `programacion_dias`

| Prototipo                                                                                              | Nuevo                                                                                              |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Programada `<YYYY-MM>_<piloto>`: `ym`, `piloto`, `dias[]`                                              | Una fila por día con estado: `tripulante_id`, `fecha` = mes + día, `estado_programado`.            |
| Cumplida `C_<YYYY-MM>_<piloto>`: `mes`, `piloto`, `cumplida: 1`, `dias[]`                              | `estado_cumplido` del mismo día (ajuste manual).                                                   |
| Día vacío (`""`)                                                                                       | Sin fila o estado nulo.                                                                            |
| Estados VUELO, RESERVA, LIBRE, SIMULADOR, ESCUELA DE TIERRA, BLANCO, VACACIONES (VC / VA), OPERACIONES | `vuelo`, `reserva`, `libre`, `simulador`, `escuela_tierra`, `blanco`, `vacaciones`, `operaciones`. |
| VUELO/ESCUELA (heredado)                                                                               | `vuelo_escuela` (P12).                                                                             |

### 4.5 `hdia` → `horas_importadas`

| Prototipo                                  | Nuevo                                                 |
| ------------------------------------------ | ----------------------------------------------------- |
| clave `<YYYY-MM>_<piloto>`, `ym`, `piloto` | `tripulante_id` y el mes de `fecha`.                  |
| `min[]` (minutos por día)                  | Una fila por día con minutos > 0: `fecha`, `minutos`. |
| `fuente`                                   | `fuente`                                              |

### 4.6 `reportes` → `reportes_mensuales` y `reportes_mensuales_archivos`

| Prototipo                                                 | Nuevo                                                           |
| --------------------------------------------------------- | --------------------------------------------------------------- |
| clave `<YYYY-MM>`, `ym`                                   | `reportes_mensuales.periodo` (primer día del mes).              |
| `fecha`                                                   | `estadisticas_generadas_en`                                     |
| `stats` (`statsMes`)                                      | `estadisticas` (`jsonb`).                                       |
| `archivo`, `url` (PDF mensual Aerocivil, `guardaReporte`) | Archivo tipo `reporte_aerocivil`: `nombre_archivo`, `ruta`.     |
| `ctlUrl`, `ctlArchivo`, `ctlFecha`                        | Tipo `control_vuelos`: `ruta`, `nombre_archivo`, `generado_en`. |
| `hrsUrl`, `hrsArchivo`, `hrsFecha`                        | Tipo `horas_tripulacion`.                                       |
| `progCumUrl`, `progCumArchivo`, `progCumFecha`            | Tipo `programacion_cumplida`.                                   |
| `cartaUrl`, `cartaArchivo`, `cartaFecha`                  | Tipo `carta_estadistica`.                                       |

### 4.7 `docs`, `backups`, `ajustes`, `users`

| Prototipo                                                                    | Nuevo                                                                                                                                                                                                                                   |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs`: clave, `nombre`, `url`, `cat`, `fecha`                               | `documentos`: `id_legado`, `nombre`, `ruta` (archivo copiado a `reportes/documentos/`), `categoria`, `fecha`.                                                                                                                           |
| `backups`: `fecha`, `nota`, `data`                                           | `respaldos`: `fecha`, `nota`, `ruta` (el JSON va como archivo al bucket `respaldos`). Migrar las copias antiguas: P4.                                                                                                                   |
| `ajustes.cia`: `nombre`, `dir`, `web`, `ciudad`, `director`, `destEst`       | `compania`: `nombre`, `direccion`, `web`, `ciudad`, `director_operaciones`, `destinatario_estadistica`.                                                                                                                                 |
| `ajustes.pin`: `salt`, `h`                                                   | **Descartado:** lo reemplazan los usuarios con rol (decisión provisional 6). También el bloqueo de 5 intentos / 60 s.                                                                                                                   |
| `users` (obsoleta): `nombre`, `usuario`, `rol`, `salt`, `h`, `lic`, `licNum` | **Descartada:** el prototipo ya la convierte a `crew` (`migrarUsers`). Las contraseñas no se migran (las gestiona Supabase Auth); los usuarios se crean de nuevo y el rol va en `perfiles.rol`. `lic`/`licNum` ya están en `crew.lics`. |

### 4.8 Constantes y lógica (no son colecciones)

| Prototipo                                                              | Nuevo                                                                        |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `LIM` (límites de horas)                                               | domain (decisión provisional 3).                                             |
| `state.hb` (base de horas)                                             | domain (decisión provisional 1). El esquema guarda ambos tiempos.            |
| `TIPOS`                                                                | `CHECK` de `vuelos.tipo_vuelo`.                                              |
| `CARGOS`                                                               | `CHECK` de `tripulantes.cargo`.                                              |
| `EST`                                                                  | `CHECK` de los estados de `programacion_dias`.                               |
| `ASG`, `MAXC`, `restCheck`, `autoProg`                                 | domain (Fase 6).                                                             |
| `DENS` (densidades)                                                    | domain.                                                                      |
| `RV` (vigencias)                                                       | `CHECK` de `vigencia_meses` + vigencias fijas en domain.                     |
| `AIRPORTS`                                                             | P2.                                                                          |
| Datos fijos de `compHoras` y `compHead`                                | P1.                                                                          |
| KPIs del mes, `fuelMes`, `statsMes`                                    | domain / consultas (`statsMes` se guarda como foto en `reportes_mensuales`). |
| Funciones no enlazadas (`docGen`, `cwImport`, `setLic`, `docVuelo`, …) | P3. El esquema ya admite lo que harían.                                      |

## 5. Usuarios, perfiles y tripulantes

- **`auth.users`** lo gestiona Supabase Auth (correo y contraseña). Solo se referencia su `id`, como
  recomienda la documentación de Supabase.
- **`perfiles`** (1 a 1): `rol` y, si corresponde, `tripulante_id`.
- **Flujo de alta:**
  1. El admin crea o invita al usuario en Auth con el metadato `nombre`. Herramienta: a definir en la
     Fase 1.2; ver P15.
  2. El trigger `crear_perfil` crea el perfil sin rol, así que el usuario no tiene acceso.
  3. El admin asigna el rol y, si es piloto, el tripulante.
- **Piloto:** tripulante con cargo `piloto` o `copiloto` y usuario con rol `piloto`. Se identifica con
  `privado.tripulante_actual()`.
- **Director y admin:** pueden tener o no un tripulante vinculado.
- **Desactivar a un usuario:** `perfiles.activo = false`. Pierde todo acceso sin borrar su historial.

## 6. Matriz de permisos (rol × tabla × operación)

S = select, I = insert, U = update, D = delete. "—" = sin acceso. Un usuario sin rol o inactivo solo ve
su propio perfil. **Supuesto P5:** admin incluye todo lo del director.

| Tabla                         | piloto                                             | director | admin   |
| ----------------------------- | -------------------------------------------------- | -------- | ------- |
| `perfiles`                    | S (el suyo)                                        | S        | S U     |
| `compania`                    | S                                                  | S        | S I U   |
| `tripulantes`                 | S                                                  | S I U D  | S I U D |
| `tripulante_licencias`        | S (las suyas)                                      | S I U D  | S I U D |
| `tripulante_certificados`     | S (los suyos)                                      | S I U D  | S I U D |
| `aeronaves`                   | S                                                  | S U      | S I U D |
| `servicios_mantenimiento`     | —                                                  | S I U D  | S I U D |
| `vuelos`                      | S I (donde es piloto o copiloto; no importados)    | S I U D  | S I U D |
| `adjuntos`                    | S (de sus vuelos y certificados), I (a sus vuelos) | S I U D  | S I U D |
| `programacion_dias`           | S (la suya)                                        | S I U D  | S I U D |
| `horas_importadas`            | S (las suyas)                                      | S I U D  | S I U D |
| `reportes_mensuales`          | —                                                  | S I U D  | S I U D |
| `reportes_mensuales_archivos` | —                                                  | S I U D  | S I U D |
| `documentos`                  | —                                                  | S I U D  | S I U D |
| `respaldos`                   | —                                                  | —        | S I U D |
| `auditoria`                   | —                                                  | S        | S       |

Notas:

- Nadie inserta ni borra perfiles desde la API: los crea el trigger y se borran con el usuario de Auth.
- Nadie escribe en `auditoria` desde la API: solo el trigger.
- `compania` no tiene política de borrado.
- Aeronaves: el director edita (como en Dirección OPS > Aeronaves) y el admin da de alta y de baja (como
  en Configuración).
- La programación del piloto también cambia por el trigger de `syncProg` al registrar un vuelo, aunque el
  piloto no tenga permiso de escritura en `programacion_dias`.

## 7. Políticas RLS (borrador, NO ejecutar)

Copia literal de la sección 6 del SQL borrador. Funciones auxiliares (esquema `privado`, `security
definer`, `set search_path = ''`):

| Función                       | Devuelve                                                              |
| ----------------------------- | --------------------------------------------------------------------- |
| `rol_actual()`                | Rol del usuario actual; nulo si no tiene perfil, rol o está inactivo. |
| `es_director()`               | `true` si el rol es `director` o `admin` (supuesto P5).               |
| `es_admin()`                  | `true` si el rol es `admin`.                                          |
| `es_piloto()`                 | `true` si el rol es `piloto`.                                         |
| `tripulante_actual()`         | `tripulante_id` del usuario actual.                                   |
| `vuelo_es_propio(text)`       | `true` si el usuario es piloto o copiloto de ese vuelo.               |
| `certificado_es_propio(text)` | `true` si el certificado es de su tripulante.                         |

```sql
-- =============================================================================
-- 6. Políticas RLS (una por operación; todas "to authenticated")
--    Sin política = sin acceso. Las políticas permisivas se combinan con OR.
-- =============================================================================

-- 6.1 compania: todos los usuarios con rol leen; solo admin escribe.
create policy compania_select on public.compania
  for select to authenticated
  using ((select privado.rol_actual()) is not null);
create policy compania_insert_admin on public.compania
  for insert to authenticated
  with check ((select privado.es_admin()));
create policy compania_update_admin on public.compania
  for update to authenticated
  using ((select privado.es_admin()))
  with check ((select privado.es_admin()));

-- 6.2 perfiles: cada uno ve el suyo; director ve todos; admin asigna roles.
--     Los perfiles los crea el trigger crear_perfil y se borran en cascada
--     al borrar el usuario de Auth: no hay políticas de insert ni delete.
create policy perfiles_select_propio on public.perfiles
  for select to authenticated
  using (id = (select auth.uid()));
create policy perfiles_select_director on public.perfiles
  for select to authenticated
  using ((select privado.es_director()));
create policy perfiles_update_admin on public.perfiles
  for update to authenticated
  using ((select privado.es_admin()))
  with check ((select privado.es_admin()));

-- 6.3 tripulantes: todos con rol leen (el piloto elige copiloto); director escribe.
create policy tripulantes_select on public.tripulantes
  for select to authenticated
  using ((select privado.rol_actual()) is not null);
create policy tripulantes_insert_director on public.tripulantes
  for insert to authenticated
  with check ((select privado.es_director()));
create policy tripulantes_update_director on public.tripulantes
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy tripulantes_delete_director on public.tripulantes
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.4 tripulante_licencias: director todo; el tripulante ve las suyas.
create policy tripulante_licencias_select_director on public.tripulante_licencias
  for select to authenticated
  using ((select privado.es_director()));
create policy tripulante_licencias_select_propio on public.tripulante_licencias
  for select to authenticated
  using (tripulante_id = (select privado.tripulante_actual()));
create policy tripulante_licencias_insert_director on public.tripulante_licencias
  for insert to authenticated
  with check ((select privado.es_director()));
create policy tripulante_licencias_update_director on public.tripulante_licencias
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy tripulante_licencias_delete_director on public.tripulante_licencias
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.5 tripulante_certificados: director todo; el tripulante ve los suyos.
create policy tripulante_certificados_select_director on public.tripulante_certificados
  for select to authenticated
  using ((select privado.es_director()));
create policy tripulante_certificados_select_propio on public.tripulante_certificados
  for select to authenticated
  using (tripulante_id = (select privado.tripulante_actual()));
create policy tripulante_certificados_insert_director on public.tripulante_certificados
  for insert to authenticated
  with check ((select privado.es_director()));
create policy tripulante_certificados_update_director on public.tripulante_certificados
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy tripulante_certificados_delete_director on public.tripulante_certificados
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.6 aeronaves: todos con rol leen; director edita (Dirección OPS > Aeronaves);
--     admin da de alta y de baja (Configuración).
create policy aeronaves_select on public.aeronaves
  for select to authenticated
  using ((select privado.rol_actual()) is not null);
create policy aeronaves_insert_admin on public.aeronaves
  for insert to authenticated
  with check ((select privado.es_admin()));
create policy aeronaves_update_director on public.aeronaves
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy aeronaves_delete_admin on public.aeronaves
  for delete to authenticated
  using ((select privado.es_admin()));

-- 6.7 servicios_mantenimiento: solo director (supuesto P7).
create policy servicios_mantenimiento_select_director on public.servicios_mantenimiento
  for select to authenticated
  using ((select privado.es_director()));
create policy servicios_mantenimiento_insert_director on public.servicios_mantenimiento
  for insert to authenticated
  with check ((select privado.es_director()));
create policy servicios_mantenimiento_update_director on public.servicios_mantenimiento
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy servicios_mantenimiento_delete_director on public.servicios_mantenimiento
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.8 vuelos: director todo; el piloto ve y registra vuelos donde es piloto o
--     copiloto (no importados). Editar y borrar: solo director (supuesto P8).
create policy vuelos_select_director on public.vuelos
  for select to authenticated
  using ((select privado.es_director()));
create policy vuelos_select_propio on public.vuelos
  for select to authenticated
  using ((select privado.tripulante_actual()) in (piloto_id, copiloto_id));
create policy vuelos_insert_director on public.vuelos
  for insert to authenticated
  with check ((select privado.es_director()));
create policy vuelos_insert_piloto on public.vuelos
  for insert to authenticated
  with check (
    (select privado.es_piloto())
    and (select privado.tripulante_actual()) in (piloto_id, copiloto_id)
    and fuente_importacion is null
  );
create policy vuelos_update_director on public.vuelos
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy vuelos_delete_director on public.vuelos
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.9 adjuntos: director todo; el piloto ve los de sus vuelos y sus
--     certificados, y adjunta archivos a sus vuelos.
create policy adjuntos_select_director on public.adjuntos
  for select to authenticated
  using ((select privado.es_director()));
create policy adjuntos_select_propio on public.adjuntos
  for select to authenticated
  using (
    (vuelo_id is not null and privado.vuelo_es_propio(vuelo_id::text))
    or (certificado_id is not null and privado.certificado_es_propio(certificado_id::text))
  );
create policy adjuntos_insert_director on public.adjuntos
  for insert to authenticated
  with check ((select privado.es_director()));
create policy adjuntos_insert_piloto on public.adjuntos
  for insert to authenticated
  with check (
    (select privado.es_piloto())
    and vuelo_id is not null
    and privado.vuelo_es_propio(vuelo_id::text)
  );
create policy adjuntos_update_director on public.adjuntos
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy adjuntos_delete_director on public.adjuntos
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.10 programacion_dias: director todo; el tripulante ve la suya (supuesto P7).
create policy programacion_dias_select_director on public.programacion_dias
  for select to authenticated
  using ((select privado.es_director()));
create policy programacion_dias_select_propio on public.programacion_dias
  for select to authenticated
  using (tripulante_id = (select privado.tripulante_actual()));
create policy programacion_dias_insert_director on public.programacion_dias
  for insert to authenticated
  with check ((select privado.es_director()));
create policy programacion_dias_update_director on public.programacion_dias
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy programacion_dias_delete_director on public.programacion_dias
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.11 horas_importadas: director todo; el tripulante ve las suyas (sus horas).
create policy horas_importadas_select_director on public.horas_importadas
  for select to authenticated
  using ((select privado.es_director()));
create policy horas_importadas_select_propio on public.horas_importadas
  for select to authenticated
  using (tripulante_id = (select privado.tripulante_actual()));
create policy horas_importadas_insert_director on public.horas_importadas
  for insert to authenticated
  with check ((select privado.es_director()));
create policy horas_importadas_update_director on public.horas_importadas
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy horas_importadas_delete_director on public.horas_importadas
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.12 reportes_mensuales: solo director.
create policy reportes_mensuales_select_director on public.reportes_mensuales
  for select to authenticated
  using ((select privado.es_director()));
create policy reportes_mensuales_insert_director on public.reportes_mensuales
  for insert to authenticated
  with check ((select privado.es_director()));
create policy reportes_mensuales_update_director on public.reportes_mensuales
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy reportes_mensuales_delete_director on public.reportes_mensuales
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.13 reportes_mensuales_archivos: solo director.
create policy reportes_mensuales_archivos_select_director on public.reportes_mensuales_archivos
  for select to authenticated
  using ((select privado.es_director()));
create policy reportes_mensuales_archivos_insert_director on public.reportes_mensuales_archivos
  for insert to authenticated
  with check ((select privado.es_director()));
create policy reportes_mensuales_archivos_update_director on public.reportes_mensuales_archivos
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy reportes_mensuales_archivos_delete_director on public.reportes_mensuales_archivos
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.14 documentos: solo director.
create policy documentos_select_director on public.documentos
  for select to authenticated
  using ((select privado.es_director()));
create policy documentos_insert_director on public.documentos
  for insert to authenticated
  with check ((select privado.es_director()));
create policy documentos_update_director on public.documentos
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy documentos_delete_director on public.documentos
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.15 respaldos: solo admin (supuesto P14).
create policy respaldos_select_admin on public.respaldos
  for select to authenticated
  using ((select privado.es_admin()));
create policy respaldos_insert_admin on public.respaldos
  for insert to authenticated
  with check ((select privado.es_admin()));
create policy respaldos_update_admin on public.respaldos
  for update to authenticated
  using ((select privado.es_admin()))
  with check ((select privado.es_admin()));
create policy respaldos_delete_admin on public.respaldos
  for delete to authenticated
  using ((select privado.es_admin()));

-- 6.16 auditoria: director y admin leen. Nadie escribe desde la API: solo el
--      trigger registrar_auditoria (security definer).
create policy auditoria_select_director on public.auditoria
  for select to authenticated
  using ((select privado.es_director()));
```

## 8. Storage

| Bucket                     | Contenido                                               | Ruta                                                                   |
| -------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------- |
| `vuelos-adjuntos`          | Adjuntos de vuelos.                                     | `<vuelo_id>/<archivo>`                                                 |
| `mantenimiento-adjuntos`   | Documentos de servicios de mantenimiento.               | `<servicio_id>/<archivo>`                                              |
| `tripulacion-certificados` | Soportes de certificados médicos, chequeos y cursos.    | `<certificado_id>/<archivo>`                                           |
| `reportes`                 | PDF mensuales y biblioteca de documentos.               | `mensuales/<YYYY-MM>/<archivo>`, `documentos/<documento_id>/<archivo>` |
| `respaldos`                | Respaldos en JSON (bucket adicional para paridad; P11). | `<respaldo_id>.json`                                                   |

Todos son privados (`public = false`). Permisos:

| Bucket                     | piloto                  | director | admin   |
| -------------------------- | ----------------------- | -------- | ------- |
| `vuelos-adjuntos`          | S I (de sus vuelos)     | S I U D  | S I U D |
| `mantenimiento-adjuntos`   | —                       | S I U D  | S I U D |
| `tripulacion-certificados` | S (de sus certificados) | S I U D  | S I U D |
| `reportes`                 | —                       | S I U D  | S I U D |
| `respaldos`                | —                       | —        | S I U D |

Según la documentación de Supabase: subir = `insert`; descargar y listar = `select`; sobrescribir (upsert)
= `select` + `update`; borrar = `delete`. El piloto no tiene `update`, así que sube sin upsert.

Pendiente para la Fase 1.2: límites de tamaño y tipos MIME por bucket. La documentación de creación de
buckets por SQL solo muestra las columnas `id`, `name` y `public`, así que no se incluyen otras columnas en
el borrador.

```sql
-- =============================================================================
-- 7. Storage: buckets privados y políticas sobre storage.objects
--    Ruta: <id del registro dueño>/<nombre de archivo> (la primera carpeta la
--    lee storage.foldername(name)). Subir = insert; descargar y listar = select;
--    sobrescribir (upsert) = select + update; borrar = delete.
--    Límites de tamaño y tipos MIME: pendientes (Fase 1.2).
-- =============================================================================

insert into storage.buckets (id, name, public)
values
  ('vuelos-adjuntos', 'vuelos-adjuntos', false),
  ('mantenimiento-adjuntos', 'mantenimiento-adjuntos', false),
  ('tripulacion-certificados', 'tripulacion-certificados', false),
  ('reportes', 'reportes', false),
  ('respaldos', 'respaldos', false);

-- 7.1 vuelos-adjuntos: <vuelo_id>/<archivo>
--     Director todo; el piloto descarga y sube archivos de sus vuelos
--     (sin upsert: no tiene update).
create policy vuelos_adjuntos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'vuelos-adjuntos'
    and (
      (select privado.es_director())
      or privado.vuelo_es_propio((storage.foldername(name))[1])
    )
  );
create policy vuelos_adjuntos_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'vuelos-adjuntos'
    and (
      (select privado.es_director())
      or ((select privado.es_piloto()) and privado.vuelo_es_propio((storage.foldername(name))[1]))
    )
  );
create policy vuelos_adjuntos_update on storage.objects
  for update to authenticated
  using (bucket_id = 'vuelos-adjuntos' and (select privado.es_director()))
  with check (bucket_id = 'vuelos-adjuntos' and (select privado.es_director()));
create policy vuelos_adjuntos_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'vuelos-adjuntos' and (select privado.es_director()));

-- 7.2 mantenimiento-adjuntos: <servicio_id>/<archivo>. Solo director.
create policy mantenimiento_adjuntos_select on storage.objects
  for select to authenticated
  using (bucket_id = 'mantenimiento-adjuntos' and (select privado.es_director()));
create policy mantenimiento_adjuntos_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'mantenimiento-adjuntos' and (select privado.es_director()));
create policy mantenimiento_adjuntos_update on storage.objects
  for update to authenticated
  using (bucket_id = 'mantenimiento-adjuntos' and (select privado.es_director()))
  with check (bucket_id = 'mantenimiento-adjuntos' and (select privado.es_director()));
create policy mantenimiento_adjuntos_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'mantenimiento-adjuntos' and (select privado.es_director()));

-- 7.3 tripulacion-certificados: <certificado_id>/<archivo>
--     Director todo; el tripulante descarga los de sus certificados.
create policy tripulacion_certificados_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'tripulacion-certificados'
    and (
      (select privado.es_director())
      or privado.certificado_es_propio((storage.foldername(name))[1])
    )
  );
create policy tripulacion_certificados_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'tripulacion-certificados' and (select privado.es_director()));
create policy tripulacion_certificados_update on storage.objects
  for update to authenticated
  using (bucket_id = 'tripulacion-certificados' and (select privado.es_director()))
  with check (bucket_id = 'tripulacion-certificados' and (select privado.es_director()));
create policy tripulacion_certificados_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'tripulacion-certificados' and (select privado.es_director()));

-- 7.4 reportes: mensuales/<YYYY-MM>/<archivo> y documentos/<documento_id>/<archivo>.
--     Solo director.
create policy reportes_select on storage.objects
  for select to authenticated
  using (bucket_id = 'reportes' and (select privado.es_director()));
create policy reportes_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'reportes' and (select privado.es_director()));
create policy reportes_update on storage.objects
  for update to authenticated
  using (bucket_id = 'reportes' and (select privado.es_director()))
  with check (bucket_id = 'reportes' and (select privado.es_director()));
create policy reportes_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'reportes' and (select privado.es_director()));

-- 7.5 respaldos: <respaldo_id>.json. Solo admin.
create policy respaldos_select on storage.objects
  for select to authenticated
  using (bucket_id = 'respaldos' and (select privado.es_admin()));
create policy respaldos_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'respaldos' and (select privado.es_admin()));
create policy respaldos_update on storage.objects
  for update to authenticated
  using (bucket_id = 'respaldos' and (select privado.es_admin()))
  with check (bucket_id = 'respaldos' and (select privado.es_admin()));
create policy respaldos_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'respaldos' and (select privado.es_admin()));
```

## 9. Preguntas abiertas

### Del INVENTARIO ("POR CONFIRMAR") con impacto en el esquema

- **P1. Datos fijos de las plantillas:** empresa "Xcalibur Multiphysics S.A.S" (`compHoras`), "Rev.
  Original" y "Abril de 2025" (`compHead`). ¿Deben ser configurables? Si sí, se agregan columnas a
  `compania`.
- **P2. Lista de aeropuertos (`AIRPORTS`):** ¿tabla `aeropuertos` editable o lista fija en el código? Hoy
  el esquema solo valida 4 letras OACI.
- **P3. Funciones no enlazadas** (`docGen`, `cwImport`, `setLic`, `docVuelo`, `dlComp`, `dlCtl`, `dlPDF`,
  `makePDF`, `dlTpl`, `repHTML`, `nuevoUsuario`): ¿cuáles se implementan? El esquema ya admite subir
  documentos con categoría (`documentos`) e importar tripulación (`tripulantes`).

Los demás puntos "POR CONFIRMAR" no cambian el esquema:

- Los resuelven las decisiones provisionales del ADR-0002: base de horas, umbrales, fatiga, unidades de
  aeronave, 5 pilotos por hoja y usuarios y roles.
- Son lógica de `src/domain` o de la interfaz: heurística de RESERVA y abreviatura VC / VA.

### Supuestos de este diseño (a confirmar)

- **P4. Respaldos antiguos:** ¿se migran las copias guardadas en el prototipo? Su JSON tiene el formato
  viejo y habría que convertirlo.
- **P5. Admin y director:** ¿el admin incluye todo lo del director? Supuesto: sí.
- **P6. Operadores y despachadores:** ¿tienen usuario? ¿Con qué rol? Supuesto: no tienen usuario; el rol
  `piloto` exige un tripulante vinculado.
- **P7. Pantallas del piloto:** supuesto: ve su programación (solo lectura), pero no Mantenimiento ni el
  historial completo de vuelos. Si debe ver Mantenimiento, hace falta una forma de leer las horas
  acumuladas de cada aeronave sin darle acceso a los vuelos de otros.
- **P8. Corrección de vuelos:** ¿el piloto puede corregir o borrar un vuelo que registró? Supuesto: no; solo
  el director, como "Modificar datos de vuelo" en Dirección OPS.
- **P9. Privacidad:** el piloto ve la lista de tripulantes para elegir copiloto y, con ella, el documento de
  identidad y la fecha de vinculación de todos. ¿Es aceptable? Si no, esos datos pasan a otra tabla.
- **P10. `syncProg` como trigger:** ¿se mantiene que registrar un vuelo marque VUELO en la programación
  programada? El aviso "estaba LIBRE o VACACIONES" del copiloto necesitará una función en el servidor en
  la Fase 4, porque el piloto no puede leer la programación del copiloto.
- **P11. Bucket `respaldos`:** es un quinto bucket, además de los cuatro pedidos, para mantener la función
  de respaldos del prototipo. ¿Se aprueba?
- **P12. VUELO/ESCUELA heredado:** supuesto: se conserva como `vuelo_escuela` y se muestra como VUELO. ¿O
  se convierte a `vuelo` en la migración?
- **P13. Configuración frente a operación:** datos de la compañía y alta y baja de aeronaves para admin;
  edición de aeronaves para director. ¿Correcto?
- **P14. Respaldos:** solo admin (en el prototipo estaban en Dirección OPS). ¿Correcto?
- **P15. Alta de usuarios:** ¿quién crea los usuarios y con qué herramienta (panel de Supabase o una función
  en el servidor)? Se propone desactivar el registro público. Se define en la Fase 1.2.

## 10. Pendiente de verificar al ejecutar (Fase 1.2)

Este borrador no se ha ejecutado. Al probarlo en un proyecto de Supabase hay que comprobar:

- **Sintaxis completa** del SQL y orden de creación.
- **Triggers:** que funcionen con `revoke execute on all functions in schema privado from public`
  (`crear_perfil`, `fijar_metadatos`, `registrar_auditoria`, `sincronizar_programacion`,
  `actualizar_servicio_base`).
- **Restricciones de tiempos:** cálculo de `extract(epoch from (time - time))` en los `CHECK` de
  coherencia, con casos que crucen la medianoche.
- **Políticas de Storage:** que las llamadas a funciones de `privado` funcionen con el rol `authenticated`.
- **Configuración del proyecto:** versión de PostgreSQL y nombre del archivo de migración según la CLI de
  Supabase.
