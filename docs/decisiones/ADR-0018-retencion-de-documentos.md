# ADR-0018: Retención de documentos y archivo fuera de la app

- **Estado:** Implementada en la rama `fase-9.2d-retencion` (2026-12-10). **La migración NO se ha aplicado** y la
  rama **no se une a `main`** hasta que Duvan pruebe la migración en el entorno de prueba y pasen las pruebas E2E
  (ver «Condición para unir la rama»).
- **Fecha:** 2026-12-08 (propuesta) · 2026-12-10 (plazo confirmado e implementación)
- **Fase:** 9.2c (propuesta) · 9.2d (implementación)
- **Relacionados:** [ADR-0002](ADR-0002-base-de-datos.md),
  [ADR-0013](ADR-0013-estadisticas-exportacion-respaldos-y-limpieza.md),
  [ADR-0017](ADR-0017-paridad-fase-9-2b.md)

## Plazo de conservación: confirmado

**Confirmado por Darío el 10-dic-2026: la norma exige mínimo 3 meses; se conservan 12 meses calendario.**

El plazo vive en dos lugares que deben coincidir:

- En la base: `privado.meses_de_conservacion()` devuelve 12, con ese comentario. Es la regla que decide qué se
  archiva.
- En la app: `MESES_DE_CONSERVACION = 12` en `src/domain/retencion.ts`, solo para calcular qué meses consultar y
  escribir «cumplieron 12 meses».

Un mes cuenta cuando **todo él** cumplió el plazo: el corte es el día 1 del mes de (hoy − 12 meses), en hora de
Colombia. La fecha es la del vuelo, del servicio o del certificado.

## Responsable: el director de operaciones (decisión de Darío, 10-dic-2026)

El **director de operaciones** es el responsable de conservar los registros. La alerta de retención y sus tres
acciones están disponibles para el **director y el admin** (`privado.es_director()`, que ya incluye al admin). El
**piloto no ve la alerta**. Se mantiene: `archivar_documentos` solo aplica un paquete creado por quien llama
(`created_by = auth.uid()`), y nadie puede borrar en `paquetes_de_documentos`.

Comprobado **leyendo las migraciones** (sin ejecutar nada) que el director ya puede todo lo que hace falta, sin
permisos nuevos: borrar filas de `adjuntos` (grant `delete` y política `adjuntos_delete_director`), borrar archivos
de los tres buckets de documentos (`vuelos_adjuntos_delete`, `mantenimiento_adjuntos_delete` y
`tripulacion_certificados_delete`, todas con `es_director()`) y leer los nombres de los perfiles
(`perfiles_select_director`), que se usan para «Copia descargada por …».

## Contexto

Los adjuntos se acumulan en Storage. El plan Free de Supabase incluye **1 GB de archivos**, sumado entre todos
los proyectos de la organización y medido como promedio del periodo de facturación, no como el tamaño del
momento. Al excederlo hay un aviso y un periodo de gracia; después pueden aplicarse restricciones. Fuentes,
consultadas el 2026-12-08:
[precios](https://supabase.com/pricing),
[tamaño de Storage](https://supabase.com/docs/guides/platform/manage-your-usage/storage-size),
[facturación](https://supabase.com/docs/guides/platform/billing-faq). El plan también limita las descargas
(5 GB de egreso), y cada paquete ZIP consume parte.

## Decisión

### Qué se archiva

- Documentos de vuelos, de servicios de mantenimiento y soportes de certificados de los meses que cumplieron
  12 meses.
- **Certificados:** solo el soporte de un certificado **reemplazado** por otro más nuevo del mismo tipo (y equipo y
  curso) de la misma persona. El vigente nunca sale. Sin fecha, no se archiva.
- Los vuelos, servicios y certificados **no se tocan**: se borran el archivo de Storage y su fila de `adjuntos`, y
  queda una constancia en `adjuntos_archivados`.

### Alerta para el director y el admin (el piloto no la ve)

En el **tablero de Dirección** y en **Dirección → Documentos**, una tarjeta «Documentos para archivar» con un renglón
por cada mes que cumplió 12 meses y tiene documentos archivables (según `documentos_archivables`):

> Documentos de marzo de 2020 cumplieron 12 meses: N archivos, X MB

Sin meses pendientes la tarjeta no aparece. Cada mes tiene tres botones:

1. **Descargar copia.** Baja cada archivo de Storage y arma el ZIP en el navegador (`jszip`, ya instalada):

   ```
   documentos-2020-03.zip
     vuelos/2020-03-14/HK900/hoja-de-vuelo.pdf
     mantenimiento/2020-03-02/HK901/orden-de-trabajo.pdf
     certificados/2020-03-10/Nombre del tripulante/medico.pdf
   ```

   Si dos archivos quedan con la misma ruta, el segundo lleva « (2)». Si **un solo** archivo no se puede bajar, no
   hay ZIP ni paquete. Con el ZIP armado, registra el paquete en `paquetes_de_documentos` (mes, nombre, ids y
   tamaño) y lo descarga.

2. **Eliminar de la app.** Deshabilitado hasta que exista un paquete de ese mes **sin aplicar** y **descargado por
   la misma persona** que lo quiere eliminar. Si la copia la descargó otra persona, el mes muestra «Copia descargada
   por <nombre> el <fecha>» y el botón queda deshabilitado (cada quien puede descargar su propia copia). Pide confirmación: «Se eliminarán N documentos de la app. Asegúrate de haber guardado la
   copia.». Llama a `archivar_documentos` (la base comprueba que el paquete coincide con lo que hoy se puede
   archivar, deja las constancias, borra las filas de `adjuntos` y marca el paquete como aplicado, todo o nada) y
   después borra los archivos con la API de Storage. Si algún archivo no se borra, lo informa: queda huérfano y lo
   recoge **Limpieza**.

3. **Mantener por ahora.** No borra nada: oculta la alerta de **ese mes** hasta el **día 1 del mes siguiente**. Se
   guarda en la base (tabla `retencion_pospuesta`, una fila por mes con la fecha `hasta`), no en el navegador.

### Dónde se veía el documento

En el detalle del vuelo, en el historial de servicios de la aeronave y en el certificado de la ficha del
tripulante, cada documento archivado se muestra con su nombre y «Documento archivado fuera de la app (paquete
documentos-2020-03.zip, 10/12/2026)». La fecha es la del archivo (hora de Colombia). El piloto ve las constancias de
sus vuelos y certificados (RLS); por eso la constancia guarda una copia del nombre del paquete (`paquete_nombre`),
ya que el piloto no puede leer `paquetes_de_documentos`.

### Respaldo

`paquetes_de_documentos`, `adjuntos_archivados` y `retencion_pospuesta` entran a `TABLAS_DEL_RESPALDO`, después de
`adjuntos` (el paquete antes de sus constancias). Los respaldos guardan datos, no archivos: **el ZIP es la única
copia** de lo archivado.

## Revisión de la propuesta (2026-12-10)

Comprobado **leyendo las migraciones existentes**, sin ejecutar nada: `adjuntos` tiene las columnas que usa la
propuesta; `es_director()` es verdadero también para el admin; el admin puede borrar filas de `adjuntos` y
archivos de los tres buckets (grant y políticas por `es_director()`); `authenticated` tiene `usage` sobre
`privado`, que es como se exponen las funciones desde `importar_libro`; y `vuelo_es_propio` y
`certificado_es_propio` reciben `text`, como en la propuesta.

Correcciones hechas a la propuesta y aprobadas por Darío:

1. **Una sola regla de elegibilidad:** `privado.documentos_archivables(p_mes)`. La app la usa para armar el ZIP
   y `archivar_documentos` la usa para borrar. Solo el director y el admin la pueden usar.
2. **El plazo en un solo lugar de la base:** `privado.meses_de_conservacion()`.
3. **Coincidencia estricta:** si algún id del paquete ya no es elegible, «El paquete ya no coincide, descárgalo de
   nuevo».
4. **Paquete vacío:** si no hay nada elegible, error y `aplicado_en` no se marca.
5. **Comprobación del borrado:** si las constancias insertadas o las filas borradas no son tantas como los ids del
   paquete, error y se deshace toda la transacción.
6. **Permisos de `paquetes_de_documentos`:** insertar director y admin (al principio era solo el admin; cambió con
   la decisión del 10-dic-2026); actualizar solo la columna `aplicado_en`; nadie borra.

## Cambios en la base (Fase 9.2d)

Migración: [`supabase/migrations/20261210120000_archivo_de_documentos.sql`](../../supabase/migrations/20261210120000_archivo_de_documentos.sql),
movida desde `docs/propuestas/` con fecha nueva. **Está solo en la rama y no se ha aplicado.**

Cambios respecto del SQL aprobado como propuesta:

- Comentario del plazo confirmado en `meses_de_conservacion()`.
- Columna `paquete_nombre` en `adjuntos_archivados` (copia del nombre del ZIP, para que el piloto vea la
  constancia completa); `archivar_documentos` la llena. **Aceptada por Darío.**
- Tabla nueva `retencion_pospuesta` («Mantener por ahora»): `mes` único y `hasta`; RLS de lectura, inserción,
  actualización y borrado para **director y admin**. El borrado se permite para que la limpieza E2E quite sus filas;
  borrar una fila solo hace que la alerta vuelva a verse.
- De `es_admin()` a `es_director()` (decisión del 10-dic-2026): `documentos_archivables` y `archivar_documentos`
  (mensaje «Solo el director de operaciones o el administrador pueden archivar documentos»), las políticas de
  insertar y actualizar de `paquetes_de_documentos`, la de insertar de `adjuntos_archivados` y las de
  `retencion_pospuesta`.

Los tipos de las tablas y funciones nuevas se escribieron **a mano** en `src/lib/database.types.ts` porque la
migración no está aplicada (**aceptado por Darío**). Al aplicarla, se regenera el archivo completo con
`npx supabase gen types --lang typescript --remote`.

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
3. Que el director y el admin puedan crear paquetes, archivar y guardar, cambiar y borrar en `retencion_pospuesta`,
   y que el piloto no; y que nadie pueda aplicar un paquete que descargó otra persona.

## Condición para unir la rama a `main`

La rama `fase-9.2d-retencion` **no se une a `main`** hasta que:

1. Duvan pruebe la migración en el entorno de prueba (puntos de arriba);
2. se aplique la migración a la base con la aprobación de Darío y se regeneren los tipos; y
3. pasen las pruebas E2E, incluida `e2e/15-retencion.e2e.ts`, que necesita la migración aplicada.

Mientras tanto, esta rama **no sirve contra la base actual**: la app y el respaldo consultan tablas y funciones que
aún no existen.

## Al retomar la rama: fecha nueva y cuarto dueño de adjuntos (nota del 12-dic-2026)

El 12-dic-2026 se aplicó a la base la migración de la bitácora
`20261212150000_bitacora_de_pilotos.sql` (Fase 9.3a, [ADR-0019](ADR-0019-bitacora-de-pilotos.md)). Esa migración
agregó un **cuarto dueño** a `public.adjuntos`: la columna `sesion_simulador_id` (certificados de las sesiones de
simulador, bucket `simulador-certificados`), y reemplazó las restricciones `adjuntos_bucket_check`,
`adjuntos_un_dueno` y `adjuntos_bucket_y_ruta_coherentes`. El SQL de esta rama **todavía no se toca**; al
retomarla:

1. **Fecha nueva.** La migración `20261210120000_archivo_de_documentos.sql` tiene una fecha anterior a una que ya
   está aplicada. Se le pone una fecha nueva, **posterior a `20261212150000`**, para que quede en orden.
2. **Ajustarla para el cuarto dueño (`sesion_simulador_id`).** Revisar en el SQL todo lo que hoy cuenta tres
   dueños (`vuelo_id`, `servicio_id`, `certificado_id`): la tabla `adjuntos_archivados` y su
   `check (num_nonnulls(...) = 1)`, la política de lectura de constancias propias (con
   `privado.sesion_simulador_es_propia`), `documentos_archivables` y `archivar_documentos`. También los tipos, el
   dominio, los servicios y las pruebas de retención, y la limpieza E2E.
3. **Decidido por Darío (12-dic-2026): los certificados de simulador se conservan.**
   - **No entran** en la alerta automática de retención de 12 meses: `documentos_archivables` no los incluye.
   - Solo el **director de operaciones** (y el **administrador**) puede eliminarlos, **uno a uno y con
     confirmación**.
   - Eliminar el certificado **no borra** la sesión de simulador ni sus horas en la bitácora; queda la
     constancia **«Certificado eliminado por &lt;nombre&gt; el &lt;fecha&gt;»**.
   - Se implementa **al retomar esta rama (Fase 9.2d)**, junto con el punto 2. Hoy no cambia código ni SQL.

## Al retomar la rama: quinto dueño de adjuntos, los vuelos externos (nota del 14-dic-2026)

La migración `20261214120000_vuelos_externos.sql` (Fase 9.3b, [ADR-0021](ADR-0021-vuelos-externos.md), aprobada
por Darío el 14-dic-2026) agrega un **quinto dueño** a `public.adjuntos`: la columna `vuelo_externo_id` (soporte
opcional de un vuelo externo, bucket `vuelos-externos-soportes`), y reemplaza otra vez las tres restricciones de
`adjuntos`. El SQL de esta rama **todavía no se toca**; al retomarla:

1. **Fecha nueva:** posterior también a `20261214120000`.
2. **Ajustarla para el quinto dueño (`vuelo_externo_id`)**, igual que el punto 2 de la nota anterior:
   `adjuntos_archivados` y su `num_nonnulls(...) = 1`, la política de lectura de constancias propias (con
   `privado.vuelo_externo_es_propio`), `documentos_archivables`, `archivar_documentos`, los tipos, el dominio,
   los servicios, las pruebas de retención y la limpieza E2E.
3. **Decidido por Darío (14-dic-2026): los soportes de vuelos externos se conservan**, igual que los
   certificados de simulador.
   - **No entran** en la alerta automática de retención de 12 meses: `documentos_archivables` no los incluye.
   - Solo el **director de operaciones** (y el **administrador**) puede eliminarlos, **uno a uno y con
     confirmación**.
   - Eliminar el soporte **no borra** el vuelo externo ni sus horas (bitácora, horas y fatiga).
   - Se implementa **al retomar esta rama (Fase 9.2d)**. Hoy no cambia código ni SQL.

## Al retomar la rama: firma del director (nota del 19-dic-2026)

La migración `20261219120000_firma_del_director.sql` (Fase 9.3c, [ADR-0022](ADR-0022-firma-del-director.md),
**todavía sin aplicar**: espera la aprobación de Darío) agrega cosas que **la retención de esta rama no incluye**:

- la tabla `solicitudes_certificado` (el piloto pide su certificado firmado; la aprobada apunta a su certificado
  en `documentos`, carpeta `documentos/solicitadas/<tripulante>/…`);
- la tabla `documentos_firmados` (registro de cada documento que sale con la firma; solo datos, sin archivo);
- el bucket privado `firmas` (la imagen de la firma, en la carpeta de quien la subió).

El SQL de esta rama **todavía no se toca**; al retomarla:

1. **Fecha nueva:** posterior también a `20261219120000` (si esa migración ya se aplicó).
2. **Decidir con Darío** si esas tablas entran en la retención (alerta, paquete y archivado) o se conservan, y
   cómo se trata un certificado aprobado que la retención archive (la solicitud lo referencia con
   `documento_id`, que pasa a vacío si se borra el documento).
3. **Decidido por Darío (19-dic-2026):** el bucket `firmas` **no entra** en la retención (la imagen es una sola,
   la cambia solo su dueño y no es un documento de vuelo). Los certificados que se generan con firma
   (Certificaciones y las solicitudes aprobadas) se guardan **con firma**.
   La limpieza de archivos huérfanos tampoco lo lista (el admin no lo puede leer).

## Pruebas

- Unitarias del dominio (`src/domain/retencion.test.ts`, 100 % de cobertura), del servicio con el doble de
  Supabase (`retencionService.test.ts`), de la alerta (`retencion.test.tsx`) y de las constancias en vuelos,
  mantenimiento y tripulación.
- E2E preparada y **no ejecutada**: `e2e/15-retencion.e2e.ts`, con vuelos de HKE2E1 en marzo y abril de 2020 que
  crea y borra la propia prueba ([plan de datos](../pruebas/PLAN-DE-DATOS-E2E.md)). Cubre al director (descarga,
  aplaza y elimina), al admin (ve «Copia descargada por …» y no puede eliminar) y al piloto (no ve nada). **Solo
  corre con `E2E_RETENCION=1` y nunca contra la base real**: se niega si la URL es la del proyecto enlazado con la
  CLI (`supabase/.temp/project-ref`), acepta una base local y, si no puede saberlo, no corre. Sin la variable,
  la prueba se salta y la limpieza no toca las tablas de retención. Deja un paquete en
  `paquetes_de_documentos` por corrida, porque esa tabla no permite borrar: **pendiente de decisión de Darío**.

## Pendiente (no entra en la Fase 9.2d)

- `indice.xlsx` dentro del ZIP: **opcional** (decisión de Darío); no se hace por ahora.
- Mostrar el espacio usado: **Fase 9.5** (decisión de Darío). `uso_de_almacenamiento()` queda en la migración,
  sin pantalla.
- La casilla «Abrí el ZIP y lo guardé en un lugar seguro» se cambió por el texto de confirmación.

## Límites

- Archivar por mes es del director y del admin. Ambos ya podían quitar adjuntos uno por uno desde el vuelo, el
  servicio o la ficha, y eso no cambia.
- El navegador no puede comprobar que el ZIP quedó guardado: lo recuerda el texto de confirmación.
- Si falla el borrado de un archivo en Storage, queda huérfano y lo recoge Limpieza.
