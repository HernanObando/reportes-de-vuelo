# ADR-0002: Base de datos en Supabase

- **Estado:** Propuesta (pendiente de confirmación de Duvan y de las decisiones de negocio marcadas abajo)
- **Fecha:** 2026-11-28
- **Fase:** 1.1 — Diseño de base de datos
- **Diseño detallado:** [esquema-bd.md](../diseno/esquema-bd.md)
- **SQL borrador (no ejecutado):** `supabase/migrations/BORRADOR_0001_esquema.sql`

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
2. **Alta de usuarios:** la hace un administrador. Al crearse el usuario en Auth, un trigger crea su perfil
   sin rol; el admin le asigna rol y tripulante. Se propone desactivar el registro público en la
   configuración de Auth (a verificar en la Fase 1.2).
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

Resumen de roles (la matriz completa está en el diseño):

| Rol      | Puede                                                                                                                                          |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| piloto   | Registrar vuelos donde es piloto o copiloto, adjuntarles archivos, ver sus vuelos, sus horas, su programación y sus licencias y certificados.  |
| director | Todo lo operativo: vuelos, tripulación, mantenimiento, programación, horas importadas, reportes, Aerocivil, documentos y edición de aeronaves. |
| admin    | Todo lo del director (supuesto, ver P5) más usuarios y configuración: datos de la compañía, alta y baja de aeronaves, respaldos.               |

## Convenciones

- **Nombres:** `snake_case` y en español (`vuelos`, `tripulantes`, `matricula`, `tiempo_total_min`).
- **Clave primaria:** `id uuid primary key default gen_random_uuid()`. Excepción: `perfiles.id` es el
  mismo `id` del usuario en `auth.users`.
- **Metadatos en cada tabla:** `created_at`, `updated_at` (`timestamptz`), `created_by`, `updated_by`
  (`uuid` → `auth.users(id)`), fijados por el trigger `privado.fijar_metadatos()`.
- **Horas y duraciones:** minutos enteros (`integer`), con sufijo `_min`. Incluye las horas de aeronave
  (ver decisión provisional 4).
- **Fechas y horas:** zona horaria **America/Bogota**.
  - Días de calendario (fecha de vuelo, expedición de un certificado): `date`, interpretado en hora de
    Colombia.
  - Horas del vuelo (encendido, apagado, despegue, aterrizaje): `time`, hora local de Colombia en 24 h.
  - Momentos exactos (creación, generación de un reporte): `timestamptz`.
- **Listas cerradas** (cargo, tipo de vuelo, estado de programación, unidad y tipo de combustible): `text`
  con `CHECK (... in (...))` en minúsculas. Se prefirió a `enum` porque agregar o quitar un valor es un
  cambio simple de restricción. Las etiquetas visibles ("Test flight", "VUELO") las pone la interfaz.
- **Datos derivados no se guardan:** vencimientos, horas acumuladas, alertas y niveles de fatiga se
  calculan en `src/domain` (Fase 2). La base de datos solo comprueba la coherencia básica.
- **`id_legado`:** columna opcional y única en las tablas que reciben datos del prototipo, para la
  migración (Fase 9).

## Decisiones de negocio provisionales (pendientes de confirmación de Darío)

Se usan en el diseño, pero Darío aún no las confirma:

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

Supuestos de diseño propios, también pendientes de confirmación: ver las preguntas P5 a P15 en el diseño.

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
- El SQL es un borrador **no ejecutado ni validado** contra PostgreSQL. Se probará en un proyecto de
  Supabase en la Fase 1.2, donde también se verificará la versión de PostgreSQL (las vistas con
  `security_invoker` requieren PostgreSQL 15 o superior; este borrador no usa vistas).
