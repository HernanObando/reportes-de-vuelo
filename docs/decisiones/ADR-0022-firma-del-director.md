# ADR-0022: Firma del Director de operaciones (Fase 9.3c)

- **Estado:** Implementada y **unida a `main` el 19-dic-2026**; la prueba manual de Darío está pendiente (sección 22
  de la guía). Decisiones de Darío del
  19-dic-2026 (con su revisión de la migración del mismo día). Migración `20261219120000_firma_del_director.sql`
  **aplicada el 19-dic-2026** con la aprobación de Darío.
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

1. **El nombre lo edita solo el director de operaciones** (decisión de Darío al pedir la sección solo para el
   director, 19-dic-2026). Es la columna que ya existía, `compania.director_operaciones`. En Configuración el
   admin lo ve de solo lectura; el director ve solo su sección «Firma del Director de operaciones» (nombre e
   imagen), no los datos de la compañía.
2. **Imagen**: PNG o JPG de máximo 2 MB. En el navegador se vuelve transparente el fondo blanco o casi blanco
   (umbral 225 con una franja de suavizado de 40), se recortan los márgenes (margen de 2 px), se reduce a
   máximo 1200 × 600 px y se guarda como **PNG** en el bucket privado `firmas`, en la **carpeta de quien la
   sube**: `director/<id del usuario>/<uuid>.png`. Vista previa sobre fondo de cuadros antes de guardar.
   Reemplazar sube una imagen con otro nombre y borra la anterior; eliminar quita la ruta y luego la imagen.
   Las reglas de la imagen son funciones puras con pruebas en `src/domain/firmaDirector.ts`.
3. En los documentos la firma va **sobre la línea** y el nombre **debajo**: en las cartas (pdf-lib) centrada
   sobre la línea con alto máximo de 60 pt; en los libros (Excel) como imagen anclada a la celda de la línea
   (alto 40 pt, ancho máximo 80 % de la línea, el pie de la firma al 80 % del alto de la línea), con el nombre
   escrito en la celda de debajo (en las hojas del mes elegido, también en sus hojas extra). El PDF de horas y
   de programación cumplida se dibuja desde el Excel, así que la firma sale igual en los dos.
4. **El nombre** va en el Excel tal como está guardado y en las cartas en mayúsculas, como el resto de la línea
   de firma (aceptado por Darío, 19-dic-2026).

### Seguridad

5. **Solo el director de operaciones** (rol `director`; el admin **no**) puede leer o cambiar la imagen. Función
   nueva `privado.es_director_de_operaciones()`; la existente `privado.es_director()` sigue incluyendo al
   admin.
6. **La firma queda amarrada a la persona que la subió**, no a cualquier usuario con rol director (corrección
   de seguridad de Darío al revisar la migración, 19-dic-2026):
   - `compania.firma_usuario_id` (referencia a `auth.users`) guarda quién subió la firma. **La pone la base**
     (disparador de `compania`), no la app: al subir, el usuario actual; al eliminar, vacío.
   - Las políticas del bucket `firmas` (leer, subir, reemplazar, borrar) exigen, además del rol y la
     contraseña reciente, que la carpeta del archivo sea la del usuario (`director/<auth.uid()>/`). Un
     director no puede leer ni tocar la carpeta de otro.
   - Firmar un documento (`documentos_firmados`) y aprobar una solicitud exigen además que el usuario sea el
     dueño de la firma cargada (`privado.es_dueno_de_la_firma()`). Rechazar una solicitud no usa la firma: la
     puede rechazar cualquier director de operaciones.
   - Solo quien subió la firma puede reemplazarla o eliminarla. Otro director puede subir la suya **solo si no
     hay firma cargada**. Una restricción de la tabla exige que la ruta esté en la carpeta del dueño.
   - En la app, si el director que entra no es el dueño de la firma, la casilla «Incluir mi firma» sale
     deshabilitada con «La firma cargada pertenece a otro usuario»; en Configuración no puede reemplazarla ni
     eliminarla, y en Solicitudes no puede aprobar (sí rechazar).
   - Si se borra la cuenta del dueño, `firma_usuario_id` queda vacío y **nadie** puede usar ni cambiar esa
     firma desde la app: se quita desde el panel de Supabase (borrar la imagen del bucket y vaciar
     `firma_ruta`).
7. **Contraseña otra vez**: subir, reemplazar, eliminar la firma y **cada** firma de un documento piden volver
   a escribir la contraseña. La app la comprueba con Supabase Auth (`signInWithPassword` con el correo de la
   sesión); si es incorrecta dice «Contraseña incorrecta» y no hace nada. **La base también lo exige** (Darío
   eligió esa opción, siempre que se pudiera comprobar): `privado.contrasena_reciente()` lee el dato `amr` del
   token y acepta solo un inicio de sesión con contraseña de hace **5 minutos o menos**. Comprobado el
   19-dic-2026 con la base real: volver a entrar con la contraseña renueva esa hora y renovar la sesión la
   conserva. Lo exigen las políticas del bucket `firmas`, el cambio de `compania.firma_ruta`, la aprobación de
   una solicitud y el registro de documentos firmados.
8. `compania` admite ahora que el director de operaciones la actualice, pero un disparador
   (`privado.compania_cambios_permitidos`) solo le deja cambiar su nombre y su firma (el cambio de firma exige
   la contraseña reciente y ser el dueño de la firma cargada, si la hay), no le deja crear la fila, y no deja
   que nadie más cambie el nombre, la firma, su dueño ni su fecha. Sin usuario (panel de Supabase, migraciones)
   no se restringe nada.
9. **Respaldos**: la imagen no entra (los respaldos guardan solo tablas). Las tablas nuevas sí
   (`solicitudes_certificado` y `documentos_firmados`, después de `documentos` y antes de `auditoria`), por eso
   el admin las puede **leer** (y borrar, para la limpieza de datos de prueba); la app no se las muestra al
   admin (aceptado por Darío, 19-dic-2026). La limpieza de archivos huérfanos no lista el bucket `firmas` (el
   admin no lo puede leer).

### Generar con firma

10. En cada documento con espacio de firma hay una casilla **«Incluir mi firma»**. Solo la ve el director de
    operaciones; el admin no la ve y genera sin firma, como hoy. Sin firma cargada, la casilla sale
    deshabilitada con «Sube tu firma en Configuración»; con la firma de otro usuario, con «La firma cargada
    pertenece a otro usuario». Sin marcarla, todo sigue como hoy. Al firmar hace falta el nombre del director
    (va debajo de la firma).
11. **Registro de documentos firmados** (tabla `documentos_firmados`): tipo, formato (PDF o Excel), para quién
    («Aerocivil» o el tripulante), periodo, nombre del archivo, la solicitud (si viene de una), cuándo y quién
    firmó (los pone la base). El registro se escribe **antes** de entregar el archivo: si no se puede
    registrar, el documento firmado no se entrega. Se ve en Dirección → «Documentos firmados», solo lectura.
12. **El archivo de reportes guarda SIEMPRE la versión sin firma** (decisión de Darío, 19-dic-2026): cuando el
    director descarga un PDF del mes o la carta de estadística con su firma, la app genera otra vez el
    documento sin firma y archiva esa. La versión firmada solo la descarga el director y queda registrada en
    `documentos_firmados`. Así el admin, que puede abrir el archivo de reportes, nunca ve la firma.

### Solicitudes de certificado firmado

13. En «Mis Datos», además del certificado **sin firma** de siempre, el piloto o copiloto puede
    **«Solicitar certificado firmado»** (periodo y motivo opcional, hasta 300 caracteres). Ve sus solicitudes:
    pendiente, aprobada (con «Descargar») o rechazada (con el motivo), fecha y quién la resolvió.
14. El director las ve en Dirección → «Solicitudes de certificado» (con un contador de pendientes en el menú
    de Dirección). **Aprobar** (solo el dueño de la firma cargada) pide la contraseña, genera la certificación
    del periodo con su firma, la registra y la guarda como certificado del piloto (`documentos`, carpeta
    `documentos/solicitadas/<tripulante>/…`, como la que genera él mismo). El certificado aprobado no lleva la
    nota «Generado a solicitud del tripulante» (aceptado por Darío, 19-dic-2026). **Rechazar** pide un motivo
    que el piloto ve. Una solicitud solo se resuelve una vez; lo que pidió el piloto no se puede cambiar; quién
    y cuándo resolvió los pone la base (disparador `privado.resolver_solicitud_certificado`).
15. **El piloto nunca lee la imagen**: solo recibe el PDF firmado. Solo el director ve las solicitudes de
    todos y el registro (Darío eligió que el admin no los vea en la app).

## Antes de subir la firma real (Fase 9.5)

Antes de que el director suba su **firma real**:

- la cuenta real del director debe tener una **contraseña fuerte**, y
- el usuario de prueba `prueba.director` debe **desactivarse o cambiar de contraseña**.

Con la firma amarrada a su dueño, otra cuenta director no puede usar la firma real; pero una cuenta director con
una contraseña conocida sí podría cambiar el nombre del director, rechazar solicitudes o subir una firma propia
si no hay ninguna cargada. Esto queda para la Fase 9.5 (paso a datos reales).

## Consecuencias

- La rama `fase-9.3c-firma-director` **no puede correr** mientras la migración no esté aplicada (consulta
  tablas y columnas nuevas).
- Pruebas: unitarias de las reglas puras (100 % de `src/domain`), del Excel y del PDF con firma, de las
  pantallas y servicios (incluida la firma de otro usuario y el archivo sin firma); E2E
  `e2e/17-firma-director.e2e.ts` con una **firma ficticia** generada por código (`src/test/firmaFicticia.ts`)
  y el nombre «E2E-Director Ficticio». La E2E solo escribe el nombre ficticio si el nombre está vacío (y lo
  devuelve al final), solo sube la firma ficticia si no hay ninguna cargada y la borra al final; si ya hay una
  firma, salta las pruebas que firman (aceptado por Darío, 19-dic-2026).
- La E2E con **dos directores** (el segundo no puede leer, usar, reemplazar ni eliminar la firma del primero)
  necesita una segunda cuenta director (`E2E_DIRECTOR2_EMAIL` y `E2E_DIRECTOR2_CLAVE`, opcionales). La prueba
  no puede crear ni borrar usuarios: haría falta la `service_role`, que la E2E no usa, o la función de
  gestión de usuarios (ADR-0016, aplazada). Sin esa cuenta, esas dos pruebas se saltan. **Decisión de Darío (19-dic-2026): se dejan saltadas**; se retoman
  cuando exista la gestión de usuarios (ADR-0016). Mientras tanto, la separación entre directores está cubierta
  por las pruebas unitarias y por las reglas de la base, pero no por una prueba contra la base real.
- Ejemplos con la firma y el nombre ficticios en `salida-pruebas/` (ignorada por git), con
  `SALIDA_PRUEBAS=1`.

## Pendiente (decisiones de Darío o de Duvan)

- Las 2 pruebas E2E del segundo director, con la gestión de usuarios (ADR-0016).
- La retención de documentos (ADR-0018, rama `fase-9.2d-retencion`) no incluye todavía las tablas nuevas;
  quedó anotado en ADR-0018. **Decidido por Darío (19-dic-2026):** el bucket `firmas` no entra en la retención, y
  los certificados de Certificaciones y los aprobados se guardan **con firma**.
