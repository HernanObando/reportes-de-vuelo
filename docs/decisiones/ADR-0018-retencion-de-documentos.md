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

### Alerta para el admin (solo admin; el director no la ve)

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

2. **Eliminar de la app.** Deshabilitado hasta que exista un paquete **descargado por ese mismo admin** de ese mes y
   **sin aplicar**. Pide confirmación: «Se eliminarán N documentos de la app. Asegúrate de haber guardado la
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
   y `archivar_documentos` la usa para borrar. Solo el admin la puede usar.
2. **El plazo en un solo lugar de la base:** `privado.meses_de_conservacion()`.
3. **Coincidencia estricta:** si algún id del paquete ya no es elegible, «El paquete ya no coincide, descárgalo de
   nuevo».
4. **Paquete vacío:** si no hay nada elegible, error y `aplicado_en` no se marca.
5. **Comprobación del borrado:** si las constancias insertadas o las filas borradas no son tantas como los ids del
   paquete, error y se deshace toda la transacción.
6. **Permisos de `paquetes_de_documentos`:** insertar solo el admin; actualizar solo la columna `aplicado_en`;
   nadie borra. Descargar el ZIP también queda solo para el admin.

## Cambios en la base (Fase 9.2d)

Migración: [`supabase/migrations/20261210120000_archivo_de_documentos.sql`](../../supabase/migrations/20261210120000_archivo_de_documentos.sql),
movida desde `docs/propuestas/` con fecha nueva. **Está solo en la rama y no se ha aplicado.**

Cambios respecto del SQL aprobado como propuesta (necesitan el visto bueno de Darío):

- Comentario del plazo confirmado en `meses_de_conservacion()`.
- Columna `paquete_nombre` en `adjuntos_archivados` (copia del nombre del ZIP, para que el piloto vea la
  constancia completa); `archivar_documentos` la llena.
- Tabla nueva `retencion_pospuesta` («Mantener por ahora»): `mes` único y `hasta`; RLS de lectura, inserción,
  actualización y borrado **solo para el admin**. El borrado se permite para que la limpieza E2E quite sus filas;
  borrar una fila solo hace que la alerta vuelva a verse.

Los tipos de las tablas y funciones nuevas se escribieron **a mano** en `src/lib/database.types.ts` porque la
migración no está aplicada. Al aplicarla, se regenera el archivo completo con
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
3. Que el admin pueda guardar, cambiar y borrar en `retencion_pospuesta`, y que el director y el piloto no.

## Condición para unir la rama a `main`

La rama `fase-9.2d-retencion` **no se une a `main`** hasta que:

1. Duvan pruebe la migración en el entorno de prueba (puntos de arriba);
2. se aplique la migración a la base con la aprobación de Darío y se regeneren los tipos; y
3. pasen las pruebas E2E, incluida `e2e/15-retencion.e2e.ts`, que necesita la migración aplicada.

Mientras tanto, esta rama **no sirve contra la base actual**: la app y el respaldo consultan tablas y funciones que
aún no existen.

## Pruebas

- Unitarias del dominio (`src/domain/retencion.test.ts`, 100 % de cobertura), del servicio con el doble de
  Supabase (`retencionService.test.ts`), de la alerta (`retencion.test.tsx`) y de las constancias en vuelos,
  mantenimiento y tripulación.
- E2E preparada y **no ejecutada**: `e2e/15-retencion.e2e.ts`, con vuelos de HKE2E1 en marzo y abril de 2020 que
  crea y borra la propia prueba ([plan de datos](../pruebas/PLAN-DE-DATOS-E2E.md)). Deja un paquete en
  `paquetes_de_documentos` por corrida, porque esa tabla no permite borrar: **pendiente de decisión de Darío**.

## Pendiente (no entra en la Fase 9.2d)

De la propuesta original quedan sin hacer, porque el pedido de la Fase 9.2d definió otro flujo:

- `indice.xlsx` dentro del ZIP.
- La casilla «Abrí el ZIP y lo guardé en un lugar seguro» (se cambió por el texto de confirmación).
- Mostrar el espacio usado (`uso_de_almacenamiento()` queda en la migración, sin pantalla).

## Límites

- «Solo el admin» aplica a **archivar**. El director ya puede hoy quitar adjuntos uno por uno desde el vuelo, el
  servicio o la ficha, y eso no cambia.
- El navegador no puede comprobar que el ZIP quedó guardado: lo recuerda el texto de confirmación.
- Si falla el borrado de un archivo en Storage, queda huérfano y lo recoge Limpieza.
