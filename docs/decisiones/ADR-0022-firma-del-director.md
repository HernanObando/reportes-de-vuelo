# ADR-0022: Firma del Director de operaciones (Fase 9.3c)

- **Estado:** Propuesta, implementada en la rama `fase-9.3c-firma-director`. Decisiones de Darío del
  19-dic-2026. Migración `20261219120000_firma_del_director.sql` **pendiente de aplicar** (dry-run correcto;
  se aplica solo con la aprobación de Darío). Mientras no esté aplicada, la app se sigue corriendo desde `main`.
- **Fecha:** 2026-12-19
- **Fase:** 9.3c
- **Relacionados:** [ADR-0011](ADR-0011-reportes-aerocivil-pdf.md), [ADR-0012](ADR-0012-festivos-cartas-y-archivo.md),
  [ADR-0016](ADR-0016-gestion-de-usuarios.md), [ADR-0018](ADR-0018-retencion-de-documentos.md)

## Contexto

Las cartas (certificación de horas y estadística mensual) y los libros de horas y de programación tienen un
espacio para la firma del Director de operaciones. Hasta ahora salían sin firma: el director los imprimía y
firmaba a mano. Darío pidió que el director pueda subir su firma una vez y ponerla en los documentos que
genera, y que los pilotos puedan pedirle su certificado de horas firmado.

El repositorio es **público**: la imagen de la firma y el nombre real del director nunca van en el repositorio
(código, documentos, pruebas ni ejemplos). Se guardan en la base.

## Documentos con espacio de firma (PASO 0)

| Documento                                             | Dónde se genera                  | Espacio de firma hoy                                           |
| ----------------------------------------------------- | -------------------------------- | -------------------------------------------------------------- |
| Carta de certificación de horas (PDF)                 | Dirección → Certificaciones      | «Cordialmente,», línea, NOMBRE, «DIRECTOR DE OPERACIONES»      |
| Certificado de horas del piloto (PDF, la misma carta) | Mis Datos                        | Igual; el piloto lo genera **sin firma**                       |
| Carta de estadística mensual (PDF)                    | Dirección → Aerocivil → Reportes | Igual que la certificación                                     |
| Horas diarias, quincenales y mensuales (Excel y PDF)  | Dirección → Aerocivil → Reportes | Línea (W25) y «Director de Operacines» (W27); sin nombre (W26) |
| Programación cumplida (Excel y PDF)                   | Dirección → Aerocivil → Reportes | Línea y etiqueta; celda distinta por mes (X22–Y24)             |
| Programación programada (Excel)                       | Dirección → Aerocivil → Reportes | Igual que la cumplida                                          |
| Control de vuelos, bitácora de pilotos                | —                                | Sin espacio de firma: no se firman                             |

No hay documentos Word generados por la app.

## Decisiones

### Nombre e imagen

1. **El nombre lo edita solo el director** (decisión de Darío). Es la columna que ya existía,
   `compania.director_operaciones`. En Configuración el admin lo ve de solo lectura; el director ve solo su
   sección «Firma del Director de operaciones» (nombre e imagen), no los datos de la compañía.
2. **Imagen**: PNG o JPG de máximo 2 MB. En el navegador se vuelve transparente el fondo blanco o casi blanco
   (umbral 225 con una franja de suavizado de 40), se recortan los márgenes (margen de 2 px), se reduce a
   máximo 1200 × 600 px y se guarda como **PNG** en el bucket privado `firmas`, con nombre
   `director/<uuid>.png`. Vista previa sobre fondo de cuadros antes de guardar. Reemplazar sube una imagen con
   otro nombre y borra la anterior; eliminar quita la ruta y luego la imagen. Las reglas de la imagen son
   funciones puras con pruebas en `src/domain/firmaDirector.ts`.
3. En los documentos la firma va **sobre la línea** y el nombre **debajo**: en las cartas (pdf-lib) centrada
   sobre la línea con alto máximo de 60 pt; en los libros (Excel) como imagen anclada a la celda de la línea
   (alto 40 pt, ancho máximo 80 % de la línea, el pie de la firma al 80 % del alto de la línea), con el nombre
   escrito en la celda de debajo (en las hojas del mes elegido, también en sus hojas extra). El PDF de horas y
   de programación cumplida se dibuja desde el Excel, así que la firma sale igual en los dos.

### Seguridad

4. **Solo el director** (rol `director`; el admin **no**) puede leer o cambiar la imagen. Función nueva
   `privado.es_director_de_operaciones()`; la existente `privado.es_director()` sigue incluyendo al admin.
5. **Contraseña otra vez**: subir, reemplazar, eliminar la firma y **cada** firma de un documento piden volver
   a escribir la contraseña. La app la comprueba con Supabase Auth (`signInWithPassword` con el correo de la
   sesión); si es incorrecta dice «Contraseña incorrecta» y no hace nada. **La base también lo exige**
   (decisión de Darío «sí, si se puede comprobar»): `privado.contrasena_reciente()` lee el dato `amr` del
   token y acepta solo un inicio de sesión con contraseña de hace **5 minutos o menos**. Comprobado el
   19-dic-2026 con la base real: volver a entrar con la contraseña renueva esa hora y renovar la sesión la
   conserva. Lo exigen las políticas del bucket `firmas`, el cambio de `compania.firma_ruta`, la aprobación de
   una solicitud y el registro de documentos firmados.
6. `compania` admite ahora que el director la actualice, pero un disparador
   (`privado.compania_cambios_permitidos`) solo le deja cambiar su nombre y su firma (y el cambio de firma
   exige la contraseña reciente), no le deja crear la fila, y no deja que nadie más cambie esas tres columnas.
   Sin usuario (panel de Supabase, migraciones) no se restringe nada.
7. **Respaldos**: la imagen no entra (los respaldos guardan solo tablas). Las tablas nuevas sí
   (`solicitudes_certificado` y `documentos_firmados`, después de `documentos` y antes de `auditoria`), por eso
   el admin las puede **leer** (y borrar, para la limpieza de datos de prueba); la app solo se las muestra al
   director. La limpieza de archivos huérfanos no lista el bucket `firmas` (el admin no lo puede leer).

### Generar con firma

8. En cada documento con espacio de firma hay una casilla **«Incluir mi firma»**. Solo la ve el director; el
   admin no la ve y genera sin firma, como hoy. Sin firma cargada, la casilla sale deshabilitada con «Sube tu
   firma en Configuración». Sin marcarla, todo sigue como hoy. Al firmar hace falta el nombre del director
   (va debajo de la firma).
9. **Registro de documentos firmados** (tabla `documentos_firmados`): tipo, formato (PDF o Excel), para quién
   («Aerocivil» o el tripulante), periodo, nombre del archivo, la solicitud (si viene de una), cuándo y quién
   firmó (los pone la base). El registro se escribe **antes** de entregar el archivo: si no se puede
   registrar, el documento firmado no se entrega. Se ve en Dirección → «Documentos firmados», solo lectura.
10. Los PDF mensuales firmados se archivan como hoy (reemplazan al del mismo mes y tipo). **El admin puede
    abrir el archivo de reportes**, y esos PDF llevan la firma: decisión pendiente de Darío (ver abajo).

### Solicitudes de certificado firmado

11. En «Mis Datos», además del certificado **sin firma** de siempre, el piloto o copiloto puede
    **«Solicitar certificado firmado»** (periodo y motivo opcional, hasta 300 caracteres). Ve sus solicitudes:
    pendiente, aprobada (con «Descargar») o rechazada (con el motivo), fecha y quién la resolvió.
12. El director las ve en Dirección → «Solicitudes de certificado» (con un contador de pendientes en el menú
    de Dirección). **Aprobar** pide la contraseña, genera la certificación del periodo con su firma, la
    registra y la guarda como certificado del piloto (`documentos`, carpeta
    `documentos/solicitadas/<tripulante>/…`, como la que genera él mismo). **Rechazar** pide un motivo que el
    piloto ve. Una solicitud solo se resuelve una vez; lo que pidió el piloto no se puede cambiar; quién y
    cuándo resolvió los pone la base (disparador `privado.resolver_solicitud_certificado`).
13. **El piloto nunca lee la imagen**: solo recibe el PDF firmado. Solo el director ve las solicitudes de
    todos y el registro (decisión de Darío «solo el director»).

## Consecuencias

- La rama `fase-9.3c-firma-director` **no puede correr** mientras la migración no esté aplicada (consulta
  tablas y columnas nuevas).
- Pruebas: unitarias de las reglas puras (100 % de `src/domain`), del Excel y del PDF con firma, de las
  pantallas y servicios; E2E `e2e/17-firma-director.e2e.ts` con una **firma ficticia** generada por código
  (`src/test/firmaFicticia.ts`) y el nombre «E2E-Director Ficticio». La E2E solo sube la firma ficticia si no
  hay ninguna cargada y la borra al final; si ya hay una firma, salta las pruebas que firman.
- Ejemplos con la firma y el nombre ficticios en `salida-pruebas/` (ignorada por git), con
  `SALIDA_PRUEBAS=1`.

## Pendiente (decisiones de Darío o de Duvan)

- Los PDF mensuales firmados quedan en el archivo de reportes, que el admin puede abrir: ¿se archivan igual
  (con la firma) o se archiva siempre la versión sin firma?
- La retención de documentos (ADR-0018, rama `fase-9.2d-retencion`) no incluye todavía las tablas nuevas.
