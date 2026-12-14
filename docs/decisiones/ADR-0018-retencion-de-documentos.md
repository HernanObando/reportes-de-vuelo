# ADR-0018: Retención de documentos y archivo fuera de la app

- **Estado:** Propuesta (2026-12-08). **No se implementa hasta que Darío confirme el plazo de conservación.**
  La migración está escrita pero **no se ha aplicado**.
- **Fecha:** 2026-12-08
- **Fase:** 9.2c
- **Relacionados:** [ADR-0002](ADR-0002-base-de-datos.md),
  [ADR-0013](ADR-0013-estadisticas-exportacion-respaldos-y-limpieza.md),
  [ADR-0017](ADR-0017-paridad-fase-9-2b.md)

## Plazo de conservación: pendiente de confirmar por Darío

**Pendiente.** No se implementa la retención hasta que Darío lo confirme.

Los **12 meses** son una sugerencia de trabajo. **Darío debe confirmar el plazo según la normativa
aplicable** (por ejemplo, la de la Aerocivil para registros de vuelo, mantenimiento y certificados de
tripulación) antes de archivar documentos reales. No he verificado ninguna norma. El plazo puede ser distinto
para cada tipo de documento.

## Contexto

Los adjuntos se acumulan en Storage. El plan Free de Supabase incluye **1 GB de archivos**, sumado entre todos
los proyectos de la organización y medido como promedio del periodo de facturación, no como el tamaño del
momento. Al excederlo hay un aviso y un periodo de gracia; después pueden aplicarse restricciones. Fuentes,
consultadas el 2026-12-08:
[precios](https://supabase.com/pricing),
[tamaño de Storage](https://supabase.com/docs/guides/platform/manage-your-usage/storage-size),
[facturación](https://supabase.com/docs/guides/platform/billing-faq). El plan también limita las descargas
(5 GB de egreso), y cada paquete ZIP consume parte.

## Propuesta

1. **Aviso** en Dirección → Documentos: cuántos documentos tienen más de 12 meses y cuánto ocupan, por mes.
   Un mes cuenta cuando **todo él** tiene más de 12 meses. La fecha es la del vuelo, del servicio o del
   certificado.
2. **Certificados:** solo se archiva el soporte de un certificado **reemplazado** por otro más nuevo del mismo
   tipo (y equipo y curso) de la misma persona. El vigente nunca sale. Sin fecha, no se archiva.
3. **Paquete ZIP por mes** (solo admin, ver «Revisión»), con `jszip` y un índice en Excel:

   ```
   documentos-2025-03.zip
     indice.xlsx
     vuelos/2025-03-14/HK900/hoja-de-vuelo.pdf
     mantenimiento/2025-03-02/HK901/orden-de-trabajo.pdf
     certificados/2025-03-10/Nombre del tripulante/medico.pdf
   ```

   Si un solo archivo no se puede bajar, no hay paquete y no se puede archivar.

4. **Archivar** (solo admin): después de descargar él mismo el paquete de ese mes. La confirmación muestra
   mes, cantidad y tamaño, y exige marcar «Abrí el ZIP y lo guardé en un lugar seguro»: el navegador no puede
   comprobar que el archivo quedó guardado. Nunca hay borrado automático.
5. **Qué queda:** los vuelos, servicios y certificados no se tocan. Se borran el archivo y su fila de
   `adjuntos`, y queda una constancia que se muestra como «documento archivado fuera de la app», con el nombre
   del ZIP.
6. **Espacio usado:** total de todos los buckets de este proyecto frente a 1 GB, avisando que el límite es de
   la organización y se mide como promedio.

## Decisiones aprobadas por Darío (2026-12-10) para cuando se implemente

- Archivar solo certificados **reemplazados**; nunca el vigente.
- Carpetas del ZIP: `vuelos/fecha/aeronave`, `mantenimiento/fecha/aeronave` y
  `certificados/fecha/tripulante`.
- El archivo mensual lo hace solo el admin.
- La E2E usará datos de prueba en **marzo de 2020**, que se crean y se borran en cada corrida
  ([plan de datos](../pruebas/PLAN-DE-DATOS-E2E.md), por actualizar entonces).

## Revisión de la propuesta (2026-12-10)

Comprobado **leyendo las migraciones existentes**, sin ejecutar nada: `adjuntos` tiene las columnas que usa la
propuesta; `es_director()` es verdadero también para el admin; el admin puede borrar filas de `adjuntos` y
archivos de los tres buckets (grant y políticas por `es_director()`); `authenticated` tiene `usage` sobre
`privado`, que es como se exponen las funciones desde `importar_libro`; y `vuelo_es_propio` y
`certificado_es_propio` reciben `text`, como en la propuesta. No hizo falta crear permisos nuevos sobre tablas
existentes.

Correcciones hechas a la propuesta:

1. **Una sola regla de elegibilidad:** `privado.documentos_archivables(p_mes)`. La app la usa para armar el ZIP
   y `archivar_documentos` la usa para borrar. Solo el admin la puede usar (la función lo exige; todos los
   usuarios con sesión pueden llamarla, pero los demás reciben un error).
2. **El plazo en un solo lugar:** `privado.meses_de_conservacion()`, con la marca «PENDIENTE: confirmar plazo
   con Darío según la norma». Nada más escribe el número.
3. **Coincidencia estricta:** si algún id del paquete ya no es elegible, `archivar_documentos` da el error «El
   paquete ya no coincide, descárgalo de nuevo».
4. **Paquete vacío:** si no hay nada elegible, error y `aplicado_en` no se marca.
5. **Comprobación del borrado:** se cuentan las constancias insertadas y las filas borradas de `adjuntos`; si
   alguna cantidad no es igual a la de ids del paquete, se lanza un error y se deshace toda la transacción.
6. **Permisos de `paquetes_de_documentos`:** insertar solo el admin; actualizar solo la columna `aplicado_en`;
   nadie borra.
7. El SQL recuerda que las dos tablas nuevas deben sumarse a `TABLAS_DEL_RESPALDO`.

Como solo el admin crea paquetes y consulta `documentos_archivables`, **descargar el ZIP también queda solo
para el admin**. Confirmado por Darío (2026-12-10), que aprobó el SQL corregido como propuesta.

## Antes de aplicar: probar en un entorno de prueba

El SQL **no se ha ejecutado en ninguna base**. Antes de aplicarlo hay que probarlo en un entorno de prueba, y
**Duvan decide cuál**: Docker Desktop con `supabase start`, o un segundo proyecto Supabase Free solo para
pruebas. Después, `supabase db push --dry-run --remote` y la aprobación de Darío.

Al probar, verificar especialmente:

1. Que `privado.uso_de_almacenamiento()` pueda leer `storage.objects` con el rol dueño de la función (es
   `security definer`: los permisos que cuentan son los de ese rol, no los de quien la llama).
2. Que `public.archivar_documentos` funcione bien siendo una función SQL que llama a otra que modifica datos
   (inserta constancias, borra adjuntos y marca el paquete): que los cambios queden hechos, que devuelva las
   rutas y que un error deshaga todo.

## Cambios en la base

Migración propuesta, **fuera de `supabase/migrations/` a propósito** para que no se aplique por accidente:
[`docs/propuestas/20261208160000_archivo_de_documentos.sql`](../propuestas/20261208160000_archivo_de_documentos.sql).
Al aprobarse, se mueve a `supabase/migrations/` (con una marca de tiempo nueva, posterior a la última
migración aplicada). Contenido: tablas `paquetes_de_documentos` y `adjuntos_archivados` y funciones
`meses_de_conservacion`, `documentos_archivables`, `archivar_documentos` y `uso_de_almacenamiento`. Las dos
tablas nuevas deberán entrar al respaldo (`TABLAS_DEL_RESPALDO`).

### Cuarto dueño de adjuntos: el simulador (Fase 9.3a, 12-dic-2026)

La migración de la bitácora (`20261212150000_bitacora_de_pilotos.sql`, ADR-0019, todavía sin aplicar) agrega a
`adjuntos` la columna `sesion_simulador_id` (certificado de una sesión de simulador) y el bucket privado
`simulador-certificados`, y amplía sus tres restricciones (`adjuntos_bucket_check`, `adjuntos_un_dueno` y
`adjuntos_bucket_y_ruta_coherentes`) para aceptar ese cuarto dueño. Para la retención significa:

- `adjuntos_archivados` de esta propuesta solo acepta vuelo, servicio y certificado
  (`num_nonnulls(vuelo_id, servicio_id, certificado_id) = 1`). Si se aplica después de la bitácora, hay que
  agregarle `sesion_simulador_id` (y el bucket nuevo en su check) antes de aplicarla; si no, un certificado de
  simulador no se podría archivar.
- `documentos_archivables` y `archivar_documentos` tendrán que incluir (o excluir a propósito) los certificados de
  simulador. **Decisión pendiente de Darío:** ¿los certificados de simulador se archivan con el mismo plazo que los
  documentos de vuelo?
- Mientras tanto, la limpieza de huérfanos ya revisa el bucket `simulador-certificados` (`BUCKETS_A_REVISAR`).

### Quinto dueño de adjuntos: el vuelo externo (Fase 9.3b, 14-dic-2026)

La migración de vuelos externos (`20261214120000_vuelos_externos.sql`, ADR-0021, aplicada el 14-dic-2026)
agrega a `adjuntos` la columna `vuelo_externo_id` (soporte opcional de un vuelo externo) y el bucket privado
`vuelos-externos-soportes`, y amplía otra vez sus tres restricciones para aceptar ese quinto dueño (aprobado
por Darío el 14-dic-2026). Para la retención significa:

- `adjuntos_archivados` tendrá que aceptar también `vuelo_externo_id` (y el bucket nuevo en su check) antes de
  aplicar la migración de retención; si no, un soporte de vuelo externo no se podría archivar.
- **Decidido por Darío (14-dic-2026): los soportes de vuelos externos se conservan**, igual que los
  certificados de simulador: **no entran** en la alerta automática de retención de 12 meses
  (`documentos_archivables` no los incluye). Solo el **director de operaciones** (y el **administrador**) los
  elimina, **uno a uno y con confirmación**; eliminar el soporte **no borra** el vuelo externo ni sus horas.
  Se implementa al retomar la retención (Fase 9.2d).
- La limpieza de huérfanos ya revisa el bucket `vuelos-externos-soportes` (`BUCKETS_A_REVISAR`).

## Límites

- «Solo el admin» aplica a **archivar**. El director ya puede hoy quitar adjuntos uno por uno desde el vuelo, el
  servicio o la ficha, y eso no cambia.
- Los respaldos de la app guardan datos, no archivos: el ZIP será la única copia de lo archivado.
- Si falla el borrado de un archivo en Storage, queda huérfano y lo recoge Limpieza.

## Regla de uso mientras la migración no esté aplicada (10-dic-2026)

**Mientras la migración de retención no esté aplicada en la base, la app que usa Darío (iPhone, iPad y
PC, con `scripts/iniciar-app-red-local.bat`) siempre se compila y se corre desde `main`.**

Por qué: la rama `fase-9.2d-retencion` consulta las tablas nuevas (`adjuntos_archivados`,
`paquetes_de_documentos`, `retencion_pospuesta`) que todavía no existen en la base. Por ejemplo, la carga de
la tripulación (`listarTripulantes`) también lee `adjuntos_archivados`, y entonces Dirección mostraba «No se
pudo cargar la tripulación». Pasó el 10-dic-2026 al correr la app desde esa rama en la red local.

Cómo aplicarlo: antes de compilar para probar en el iPhone o el iPad, comprobar con `git branch --show-current`
que la rama es `main`. La rama de retención se prueba solo en el entorno de prueba que decida Duvan (ver
«Antes de aplicar»). Esta regla se quita cuando la migración esté aplicada y la rama unida a `main`.

## Estado al 12-dic-2026: la rama sigue pendiente

La rama `fase-9.2d-retencion` **sigue pendiente de la prueba de Duvan** y no se ha unido a `main`. Al cerrarse
la Fase 9.3a (ADR-0019, unida a `main` el 12-dic-2026) quedan dos ajustes antes de aplicarla:

1. **Fecha nueva para su migración:** la de retención (`20261210120000`) quedó con fecha anterior a las
   migraciones ya aplicadas de la bitácora (hasta `20261212190000`). Hay que renombrarla con una fecha
   posterior (o aplicarla con `--include-all`) cuando se decida.
2. **Cuarto dueño de los adjuntos:** `adjuntos` tiene ahora `sesion_simulador_id` (certificados de
   simulador). `adjuntos_archivados` solo acepta vuelo, servicio y certificado (`num_nonnulls(...) = 1`): hay
   que agregarle `sesion_simulador_id`. Los certificados de simulador no se archivan con la alerta (ADR-0019).
