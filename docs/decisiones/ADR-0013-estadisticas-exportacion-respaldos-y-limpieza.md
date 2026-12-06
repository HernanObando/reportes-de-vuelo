# ADR-0013 — Estadísticas, exportación, respaldos y limpieza (Fase 8.1)

Estado: aceptada y **aprobada por Darío** tras su prueba manual (ver «Revisión de Darío»). Sigue [ADR-0005](ADR-0005-patron-pantallas.md) y
[ADR-0012](ADR-0012-festivos-cartas-y-archivo.md). La **restauración de respaldos no se hizo**: queda a
decisión de Duvan (ver «Restaurar un respaldo»). La importación de los Excel antiguos es la Fase 8.2.

## Qué se hizo

1. **Dirección → Aerocivil → Estadísticas** (director y admin):
   - selector de mes (por defecto, el mes actual);
   - indicadores del mes: vuelos, tiempo total, tiempo de vuelo, visual, instrumentos y combustible tanqueado;
   - tablas por aeronave y por tipo de vuelo;
   - **«Detalle · mes»** por tripulante: Piloto, Quincena 1, Quincena 2, Mes, Vuelos y Días de vuelo;
   - **comparación de los últimos 12 meses** (tabla y barras con `BarraProgreso` de `shared/ui`, sin librerías
     nuevas);
   - enlace al archivo de reportes por mes, que ya existía desde la 7.3.
2. **Dirección → Aerocivil → Bases de datos** (director y admin): vista de solo lectura, en pestañas, de
   vuelos, tripulantes, aeronaves, programación, horas importadas y aeropuertos, y botón **Exportar a Excel**
   con todo en un solo libro (una hoja por tabla).
3. **Dirección → Respaldos** (**solo admin**): «Descargar respaldo» (JSON completo con la fecha) que además se
   guarda en el bucket `respaldos` con su fila en la tabla `respaldos`; lista de respaldos con descarga y
   borrado. No restaura.
4. **Dirección → Limpieza** (**solo admin**): archivos de Storage sin fila, con tamaño y fecha, que se borran
   con confirmación.
5. Dirección → Aerocivil ahora tiene su propio submenú (Reportes · Estadísticas · Bases de datos).

## Decisiones

1. **Código nuevo en el módulo `reportes`** (decisión de Darío). Los componentes, hooks y servicios están en
   `src/features/reportes/`. El módulo no importa nada del interior de otros módulos: usa
   `@/features/vuelos` (etiquetas de tipo de vuelo) a través de su `index.ts`.
2. **Reglas en `src/domain`** (funciones puras, 100 % de cobertura):
   - `estadisticas.ts`: los 12 meses, la comparación y «Detalle · mes». Los indicadores y las tablas por
     aeronave y por tipo de vuelo son las de la carta estadística (`estadisticaDelMes` de `cartas.ts`) y el
     combustible usa `tanqueadoDelMes` de `combustible.ts`: **una sola cuenta** para la pantalla y la carta.
   - `respaldos.ts`: tablas del respaldo, contenido y nombre del archivo, tamaño legible y archivos huérfanos.
   - `exportacion.ts`: las seis tablas de «Bases de datos» y los nombres de hoja válidos en Excel.
3. **«Detalle · mes» sin columnas de descanso ni día libre** (decisión de Darío: eso se ve en la programación
   cumplida). Las horas son **tiempo total** (encendido a apagado, ADR-0002). Las horas importadas de Excel
   cuentan solo en los meses en que el tripulante no tiene vuelos, como en el resto de la app. Quincena 1 =
   días 1 a 15; quincena 2 = del 16 a fin de mes. «Vuelos» cuenta los vuelos del mes como piloto o copiloto y
   «Días de vuelo» los días distintos con vuelo.
4. **Excel con JSZip, sin dependencias nuevas** (decisión de Darío). `src/lib/excel/libroDeTablas.ts` escribe
   el `.xlsx` a mano: encabezado en negrita y fijo, anchos según el contenido, números como números, textos
   como cadenas en línea. `exceljs` sigue siendo solo de desarrollo: las pruebas abren el libro con él para
   comprobar que es válido. Se carga bajo demanda, como los otros libros.
5. **Respaldos y Limpieza son solo del admin** (decisión P14 y decisión de Darío): el director **no las ve en
   el menú ni las abre escribiendo la URL** (`RequiereAdmin` en `src/app/RutasProtegidas.tsx`).
6. **Qué lleva el respaldo.** Todas las tablas de datos, en orden de dependencias: `compania`, `aeropuertos`,
   `tripulantes`, `perfiles`, `tripulante_licencias`, `tripulante_certificados`, `aeronaves`,
   `servicios_mantenimiento`, `vuelos`, `adjuntos`, `programacion_dias`, `horas_importadas`,
   `reportes_mensuales`, `reportes_mensuales_archivos`, `documentos` y `auditoria`. Trae `version`, la fecha de
   creación y el conteo de filas por tabla. **No lleva** la tabla `respaldos` (es la lista de los propios
   respaldos), ni los usuarios de acceso (`auth.users`, que no se lee desde la app), ni **los archivos de
   Storage** (PDF, imágenes): son archivos, no filas.
7. **Cómo se guarda.** La app sube el archivo `<id>.json` al bucket `respaldos` (la ruta que esperan las
   políticas) y después guarda la fila; si la fila falla, borra el archivo. **La descarga sale siempre**: si no
   se pudo guardar en el servidor, se avisa y el respaldo no se pierde. Al borrar un respaldo se borra primero
   la fila y luego el archivo (si el archivo no se pudo borrar, queda como huérfano y la Limpieza lo quita).
8. **Limpieza de huérfanos.**
   - Se revisan los cinco buckets: `vuelos-adjuntos`, `mantenimiento-adjuntos`, `tripulacion-certificados`,
     `reportes` y `respaldos`.
   - Un archivo «tiene fila» si su carpeta y ruta están en `adjuntos` (los tres primeros buckets), en
     `documentos` o `reportes_mensuales_archivos` (bucket `reportes`) o en `respaldos` (bucket `respaldos`).
   - **Nunca se borra un archivo con fila:** antes de borrar se vuelven a leer todas las filas y se descarta
     lo que ya tenga una. Si no se pueden leer las filas, no se borra nada.
   - Primero se listan los buckets y después se leen las filas, y no se listan los archivos subidos en los
     últimos **10 minutos**: la app sube el archivo y luego guarda su fila, y uno muy reciente puede ser una
     subida en curso.
   - No se borra nada sin marcar los archivos y confirmar en un diálogo. Nada viene marcado de antemano.
9. **El simulador de Supabase** (`src/test/supabaseSimulado.ts`) ahora también lista Storage (`list`, un nivel
   por consulta, con tamaño y fecha) para probar la limpieza.

## Restaurar un respaldo (no implementado: decisión de Duvan)

Restaurar es delicado porque la base tiene protecciones que un «volver a cargar el JSON» pasa por encima o
rompe:

- **RLS:** la mayoría de las tablas solo se pueden escribir como director o admin y `perfiles` solo la edita el
  admin; escribir todo desde la app obligaría a una función con permisos de propietario (`security definer`),
  y la clave `service_role` **nunca** puede ir al frontend.
- **Disparadores:** `fijar_metadatos` reescribe `created_by`, `updated_by` y las fechas, y `registrar_auditoria`
  llenaría la auditoría de «inserciones» falsas.
- **Orden y claves foráneas:** hay que cargar en orden de dependencias y los borrados posteriores al respaldo
  no se «deshacen» con un upsert.
- **Usuarios:** `perfiles` apunta a `auth.users`, que el JSON no trae.
- **Archivos:** las filas de `adjuntos`, `documentos` y reportes apuntan a archivos de Storage que el respaldo
  no incluye.

Opciones:

| Opción                                  | Qué es                                                                                                                                                                        | Riesgo                                                                                                                  |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| A. Restaurar solo en una base de prueba | Un script (lo revisa Duvan) lee el JSON y lo carga en un proyecto de Supabase aparte, con los disparadores desactivados, para comprobar el respaldo o consultar datos viejos. | Bajo: no toca producción.                                                                                               |
| B. Importar por tablas con vista previa | En la app, el admin elige una tabla del JSON, ve cuántas filas serían nuevas, cambiadas o ausentes y confirma.                                                                | Alto: exige una función `security definer`, decidir qué hacer con los disparadores y la auditoría, y probar cada tabla. |
| C. Copias de Supabase                   | Restaurar el proyecto completo desde el panel de Supabase (copias diarias o por punto en el tiempo).                                                                          | Medio: es todo o nada, y depende del plan.                                                                              |

**Recomendación:** A + C. El JSON sirve como respaldo propio y para consultar o recuperar datos puntuales en una
base de prueba (A); para un desastre real se usan las copias de Supabase (C), siempre que el plan las incluya.
**No** construir la restauración dentro de la app (B) mientras no exista una necesidad concreta: es la opción más
riesgosa y la que más trabajo de prueba pide. Si Duvan quiere B, que sea por tabla, con vista previa, dentro de
una transacción y solo para el admin.

## Copias automáticas de Supabase

Verificado en la documentación oficial de Supabase (<https://supabase.com/docs/guides/platform/backups>,
consultada el 6 de diciembre de 2026):

- **Plan gratuito:** sin copias automáticas.
- **Plan Pro:** copias diarias, con 7 días de retención.
- **Plan Team:** copias diarias, con 14 días de retención.
- **Recuperación a un punto en el tiempo (PITR):** complemento de pago.
- Las copias cubren **la base de datos, no los archivos de Storage**.

**No se pudo verificar en qué plan está el proyecto** (no se consulta desde la app ni desde la CLI usada aquí):
Darío o Duvan lo ven en el panel de Supabase. Si el proyecto está en el plan gratuito, **el respaldo de esta
pantalla es la única copia automática** de los datos, y conviene descargarlo con regularidad.

## Verificación contra la base real (6 de diciembre de 2026)

Un bloque de prueba con rollback (`npx supabase db query --remote --yes -f <prueba>.sql`; termina en una
excepción a propósito y se comprobó después que no quedó nada) con las cuentas de prueba. Filas visibles y
resultados por rol:

|                                                                                                           | Piloto            | Director         | Admin        |
| --------------------------------------------------------------------------------------------------------- | ----------------- | ---------------- | ------------ |
| Leer vuelos / aeronaves / aeropuertos                                                                     | 4 / 2 / 22        | 4 / 2 / 22       | 4 / 2 / 22   |
| Leer tripulantes (tabla completa)                                                                         | 1 (solo él)       | 3                | 3            |
| Leer programación del día                                                                                 | 32 (solo la suya) | 64               | 64           |
| Leer auditoría                                                                                            | 0                 | 160              | 160          |
| Ver / crear / borrar filas de `respaldos`                                                                 | no / **no** / no  | no / **no** / no | sí / sí / sí |
| Ver / subir archivos del bucket `respaldos`                                                               | no / **no**       | no / **no**      | sí / sí      |
| Borrar un archivo del bucket `respaldos`                                                                  | no                | no               | sí           |
| Borrar un archivo de `reportes`, `mantenimiento-adjuntos`, `vuelos-adjuntos` o `tripulacion-certificados` | no                | **sí**           | sí           |

Lo que confirma: el **piloto y el director no pueden respaldar** (ni la tabla ni el bucket), y el **director
ve las tablas completas** de estadísticas y bases de datos.

**Hallazgo para Darío y Duvan:** el director **sí puede borrar** archivos de los otros cuatro buckets. Es la
política que existe desde la Fase 1 («director todo»): la necesita para quitar adjuntos de vuelos, servicios y
certificados desde la app. Por eso la protección de la **Limpieza** es la de la aplicación (menú y ruta solo del
admin, comprobado en las pruebas) y no una regla de la base. Para blindarla también en la base haría falta una
migración distinta (por ejemplo, que el borrado directo de archivos sin fila solo lo pueda hacer el admin), y
eso afectaría a cómo la app borra los adjuntos. **Decisión pendiente.**

## Prueba manual (guía para Darío)

Con `npm run dev` y las cuentas de prueba:

1. **Director** → Dirección → Aerocivil. Debe haber tres opciones: Reportes, Estadísticas y Bases de datos.
2. **Estadísticas.** Aparece el mes actual. Revisa los seis indicadores y las tablas por aeronave y por tipo de
   vuelo. En «Detalle · mes» las columnas son Piloto, Quincena 1, Quincena 2, Mes, Vuelos y Días de vuelo
   (nada de descanso). Cambia el mes con el selector: todo se recalcula. Abajo, los 12 meses con su barra. El
   enlace «Reportes → Archivo de reportes» lleva al archivo de PDF por mes.
3. **Bases de datos.** Cada pestaña muestra su cantidad de filas. Pulsa **Exportar a Excel** y abre el
   `bases-de-datos-AAAA-MM-DD.xlsx`: seis hojas, con el encabezado en negrita.
4. **Director** → Dirección: no hay «Respaldos» ni «Limpieza» en el menú. Escribe en la barra
   `/direccion/respaldos`: dice «No tienes acceso». Igual con `/direccion/limpieza`.
5. **Admin** → Dirección → **Respaldos**. Escribe una nota y pulsa **Descargar respaldo**: se baja un
   `respaldo-AAAA-MM-DD-HHMM.json` y el aviso dice cuántas filas tenía y que quedó guardado. Aparece en la lista:
   pulsa **Descargar** y **Borrar** (pide confirmación). Abajo dice que la restauración todavía no está.
6. **Admin** → Dirección → **Limpieza**. Si dice «No hay archivos huérfanos», es lo esperado con los datos de
   prueba. Si hay alguno, no viene marcado: márcalo y confirma para borrarlo.

## Observaciones

- El respaldo lee todas las tablas desde el navegador del admin, por páginas de 1000 filas. Con muchos años de
  datos (sobre todo la auditoría) puede tardar y pesar bastante.
- La descarga de la lista de respaldos usa una URL firmada de 60 segundos, como el resto de archivos.
- Los tiempos de «Bases de datos» van en H:MM, en pantalla y en el Excel (ver «Revisión de Darío»).

## Pendiente

- Prueba manual de Darío.
- Decisión de Duvan sobre la restauración (A, B o C) y sobre blindar la Limpieza también en la base.
- Confirmar en qué plan de Supabase está el proyecto.
- Fase 8.2: importar los Excel antiguos.

## Revisión de Darío (6 de diciembre de 2026)

La prueba manual salió bien: estadísticas, bases de datos, exportar a Excel, respaldo descargado y limpieza
visible solo para el admin (no se borró nada). **Fase 8.1 aprobada.** Decisiones:

1. **Plan de Supabase: FREE** (sin copias automáticas). En la **Fase 9** se decide si pasar a Pro o hacer un
   respaldo manual periódico. Mientras tanto, el respaldo de la pantalla Respaldos es la única copia.
2. **Restauración:** se recomienda A + C; sigue **pendiente de Duvan**.
3. **Limpieza blindada en la base:** no por ahora; pendiente de Duvan.
4. **Tiempos en Bases de datos:** todos en **H:MM**, en pantalla y en el Excel exportado, sin columnas de
   minutos. En el Excel son un valor de tiempo (fracción de día) con formato `[h]:mm`, así que suman bien
   pasando de 24 h. El **respaldo JSON se mantiene en minutos** (es técnico).
