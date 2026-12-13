# ADR-0002: Base de datos en Supabase

- **Estado:** Aceptada (Supabase confirmado por Duvan; decisiones de negocio confirmadas por Darío)
- **Fecha:** 2026-11-28 (propuesta en la Fase 1.1, aceptada en la Fase 1.2)
- **Fase:** 1.1 — Diseño de base de datos; 1.2 — Creación en Supabase
- **Diseño detallado:** [esquema-bd.md](../diseno/esquema-bd.md)
- **SQL:** migración `supabase/migrations/20261128202445_esquema_inicial.sql` (aplicada)

## Contexto

El prototipo (`docs/legacy/reportes_vuelo.html`) guarda todo en `claude.use("db")` o, si no existe, en
`localStorage`. Son colecciones JSON sin relaciones ni validación en el servidor. El acceso a Dirección OPS
se protege con un código de 4 dígitos y todos los usuarios son administradores.

La nueva aplicación necesita:

- Varios usuarios con roles reales (piloto, director, admin).
- Integridad de datos: un vuelo apunta a una aeronave y a tripulantes que existen; las horas y los
  estados válidos se comprueban en la base de datos, no solo en la pantalla.
- Archivos adjuntos (vuelos, mantenimiento, certificados) y PDF generados, con el mismo control de
  acceso que los datos.
- Consultas relacionales para horas, estadísticas y reportes mensuales de la Aerocivil.
- Poco mantenimiento de infraestructura (equipo pequeño).

La base de datos del artefacto de claude.ai no se puede usar fuera de claude.ai.

## Decisión

Usar **Supabase**: PostgreSQL + Auth + Storage + Row Level Security (RLS).

### Por qué Supabase

- **PostgreSQL relacional:** claves foráneas, `CHECK`, `unique` y transacciones cubren las reglas de
  integridad del prototipo (piloto ≠ copiloto, OACI de 4 letras, vuelo ≤ tiempo total, etc.).
- **Auth integrado:** reemplaza el código de 4 dígitos por usuarios reales. Cada usuario de `auth.users`
  tiene un perfil con rol.
- **RLS:** la seguridad vive en la base de datos. La aplicación React consulta directamente y cada fila
  se filtra según el rol, sin servidor propio que mantener.
- **Storage con políticas:** los buckets privados usan políticas sobre `storage.objects` que consultan las
  mismas tablas (por ejemplo, un piloto solo descarga adjuntos de sus vuelos).
- **Servicio gestionado:** sin servidores propios que administrar.

Alternativas consideradas:

- **Backend propio** (API + PostgreSQL): más control, pero hay que construir y mantener autenticación,
  almacenamiento de archivos y despliegue.
- **Base NoSQL de documentos:** se parece al prototipo, pero las horas, estadísticas y reportes por
  periodo son consultas relacionales y la integridad entre colecciones quedaría en el código cliente.

## Modelo de seguridad

1. **Usuarios:** `auth.users` (gestionado por Supabase) ↔ `public.perfiles` (1 a 1) con `rol`
   (`piloto`, `director`, `admin`) y, si corresponde, `tripulante_id`. Un perfil sin rol no tiene acceso.
   El rol `piloto` exige estar vinculado a un tripulante.
2. **Alta de usuarios:** el registro público está desactivado ("Allow new users to sign up" apagado en la
   configuración de Auth). El admin crea los usuarios, por ahora desde el panel de Supabase. Al crearse el
   usuario, un trigger crea su perfil sin rol; el admin le asigna rol y tripulante.
3. **RLS en todas las tablas** de `public`, con políticas separadas por operación (`select`, `insert`,
   `update`, `delete`) y `to authenticated`. El rol `anon` no tiene acceso a ninguna tabla.
4. **Funciones auxiliares** (`rol_actual`, `es_director`, `es_admin`, `tripulante_actual`, …) en el esquema
   `privado`, que no se expone en la API. Son `security definer` con `set search_path = ''`, como recomienda
   la documentación de Supabase. En las políticas se llaman como `(select privado.es_director())` para que
   PostgreSQL las evalúe una vez por consulta.
5. **Storage:** buckets privados. La primera carpeta de la ruta es el `id` del registro dueño (vuelo,
   servicio o certificado) y la política consulta ese registro.
6. **Auditoría:** cada tabla registra `created_by`/`updated_by` (fijados por trigger desde `auth.uid()`,
   no por el cliente) y la tabla `auditoria` guarda cada inserción, cambio y borrado con los datos antes y
   después.
7. **Datos que el piloto ve de otros sin acceso a la tabla:** dos vistas en `public` con
   `security_invoker = true` sobre funciones `security definer` del esquema `privado`:
   `tripulantes_directorio` (nombre y cargo, sin datos personales) y `aeronaves_minutos_vuelo` (minutos de
   vuelo por aeronave, para ver el estado de mantenimiento sin ver los vuelos de otros).
8. **Claves en el frontend:** solo la clave publicable (`VITE_SUPABASE_PUBLISHABLE_KEY`). La clave secreta
   o `service_role` nunca va en el frontend ni en el repositorio.

Resumen de roles (la matriz completa está en el diseño):

| Rol      | Puede                                                                                                                                                                                                                             |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| piloto   | Registrar vuelos donde es piloto o copiloto, adjuntarles archivos, ver sus vuelos, sus horas, su programación, sus licencias y certificados, nombre y cargo de los demás tripulantes y el estado de mantenimiento (solo lectura). |
| director | Todo lo operativo: vuelos, tripulación, mantenimiento, programación, horas importadas, reportes, Aerocivil, documentos, aeropuertos y edición de aeronaves.                                                                       |
| admin    | Todo lo del director más usuarios y configuración: datos de la compañía, alta y baja de aeronaves, respaldos.                                                                                                                     |

## Convenciones

- **Nombres:** `snake_case` y en español (`vuelos`, `tripulantes`, `matricula`, `tiempo_total_min`).
- **Clave primaria:** `id uuid primary key default gen_random_uuid()`. Excepción: `perfiles.id` es el
  mismo `id` del usuario en `auth.users`.
- **Metadatos en cada tabla:** `created_at`, `updated_at` (`timestamptz`), `created_by`, `updated_by`
  (`uuid` → `auth.users(id)`), fijados por el trigger `privado.fijar_metadatos()`.
- **Horas y duraciones:** minutos enteros (`integer`), con sufijo `_min`. Incluye las horas de aeronave
  (ver decisión de negocio 4).
- **Fechas y horas:** zona horaria **America/Bogota**.
  - Días de calendario (fecha de vuelo, expedición de un certificado): `date`, interpretado en hora de
    Colombia.
  - Horas del vuelo (encendido, apagado, despegue, aterrizaje): `time`, hora local de Colombia en 24 h.
    Desde ADR-0020 cada vuelo indica su referencia (`referencia_horaria`: COL o UTC) y las horas se guardan
    tal como se reportan.
  - Momentos exactos (creación, generación de un reporte): `timestamptz`.
- **Listas cerradas** (cargo, tipo de vuelo, estado de programación, unidad y tipo de combustible): `text`
  con `CHECK (... in (...))` en minúsculas. Se prefirió a `enum` porque agregar o quitar un valor es un
  cambio simple de restricción. Las etiquetas visibles ("Test flight", "VUELO") las pone la interfaz.
- **Datos derivados no se guardan:** vencimientos, horas acumuladas, alertas y niveles de fatiga se
  calculan en `src/domain` (Fase 2). La base de datos solo comprueba la coherencia básica.
- **`id_legado`:** columna opcional y única en las tablas que reciben datos del prototipo, para la
  migración (Fase 9).

## Decisiones de negocio (confirmadas por Darío en la Fase 1.2)

Eran provisionales en la Fase 1.1; quedan confirmadas:

1. Las horas para límites se cuentan de encendido a apagado (tiempo total). _El esquema guarda ambos
   tiempos, así que cambiar la regla no cambia las tablas._
2. Alertas unificadas: verde < 50 %, ámbar 50–99 %, rojo ≥ 100 % del límite. _Sin impacto en el esquema._
3. Nivel de fatiga con 5 límites: día 9 h, quincena 50 h, mes 90 h, trimestre 270 h, año 1000 h. _Sin
   impacto en el esquema; los límites viven en `src/domain`._
4. Horas de aeronaves en minutos enteros. El prototipo guardaba `horasIni` y `servicioBase` en horas
   decimales. **Conversión:** `minutos = round(horas_decimales × 60)`; por ejemplo, 1250,5 h → 75 030 min.
   El intervalo de servicio de 50 o 100 h se guarda como 3000 o 6000 min.
5. El límite de 5 pilotos por plantilla se resuelve en reportes (Fase 7). El esquema no limita el número
   de pilotos.
6. Usuarios reales con roles desde esta fase. Reemplaza el código de 4 dígitos (`ajustes.pin`), que no se
   migra.

## Preguntas de diseño resueltas (Fase 1.2)

| #   | Pregunta                                          | Decisión                                                                                             |
| --- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| P1  | Datos fijos de las plantillas                     | Configurables en `compania`.                                                                         |
| P2  | Lista de aeropuertos                              | Tabla `aeropuertos` editable, con semilla de los OACI del prototipo.                                 |
| P3  | Funciones no enlazadas del prototipo              | No se implementan.                                                                                   |
| P4  | Respaldos antiguos del prototipo                  | No se migran.                                                                                        |
| P5  | ¿Admin incluye todo lo del director?              | Sí.                                                                                                  |
| P6  | ¿Operadores y despachadores tienen usuario?       | No.                                                                                                  |
| P7  | Pantallas del piloto                              | Ve su programación y sus horas, registra sus vuelos y ve el estado de mantenimiento en solo lectura. |
| P8  | ¿El piloto corrige o borra vuelos?                | No: solo el director edita y borra vuelos.                                                           |
| P9  | Datos personales de tripulantes                   | El piloto solo ve nombre y cargo (vista segura); los datos personales, solo director y admin.        |
| P10 | `syncProg`                                        | Se mantiene como trigger.                                                                            |
| P11 | Bucket `respaldos`                                | Aprobado.                                                                                            |
| P12 | Estado heredado VUELO/ESCUELA                     | Se convierte a `vuelo`.                                                                              |
| P13 | Configuración para admin, operación para director | Sí.                                                                                                  |
| P14 | Respaldos                                         | Solo admin.                                                                                          |
| P15 | Alta de usuarios                                  | Registro público desactivado; usuarios creados por el admin, por ahora desde el panel de Supabase.   |

El detalle del efecto de cada decisión en el esquema está en la sección 9 del diseño.

## Consecuencias

- La integridad básica la garantiza la base de datos, aunque cambie la interfaz.
- Cada tabla nueva necesita sus políticas RLS; sin ellas, nadie puede leerla. Hay que revisar las
  políticas en cada fase.
- Dos sincronizaciones del prototipo pasan a triggers para que sean atómicas: registrar un vuelo marca
  VUELO en la programación (`syncProg`) y registrar un servicio actualiza la base de servicio de la
  aeronave.
- Borrar una aeronave o un tripulante con vuelos queda bloqueado (`on delete restrict`); en su lugar se
  marcan como inactivos (`activa` / `activo`).
- Borrar una fila de `adjuntos` no borra el archivo en Storage: el servicio de cada módulo debe borrar
  ambos.
- Las vistas con `security_invoker` requieren PostgreSQL 15 o superior; se verifica la versión del
  proyecto al aplicar la migración.
