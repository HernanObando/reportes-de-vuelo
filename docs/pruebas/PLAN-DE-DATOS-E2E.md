# Plan de datos de la prueba E2E (para aprobar antes de correrla)

La prueba de extremo a extremo (E2E) maneja la app en un navegador real (Chromium, con Playwright), contra
`npm run dev` y la **base real** de Supabase, con las tres cuentas de prueba. Este documento dice qué datos crea,
cómo los reconoce y cómo los borra.

## 1. Estado de la base antes de la prueba (consulta de solo lectura, 6 de diciembre de 2026)

- Aeronaves: HK900 y HK901. **HK902 no existe** (el pedido la menciona).
- Tripulantes: PRUEBA Piloto, PRUEBA Copiloto y PRUEBA Operador.
- Perfiles: piloto → PRUEBA Piloto; director y admin sin tripulante.
- Vuelos en 2026-11 y 2026-12. Programación en 2026-02, 2026-11 y 2026-12. Reporte archivado de 2026-12.
- 24 aeropuertos, ninguno empieza por Q. 1 documento, 0 respaldos, 0 servicios, 2 importaciones (deshechas).

## 2. Cómo se reconocen los datos de la prueba

| Dato                                               | Marca                                                                                                                                                                                                                        |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tripulantes                                        | nombre que empieza por `E2E-` (por ejemplo `E2E-Ana Piloto`)                                                                                                                                                                 |
| Aeronaves                                          | matrícula que empieza por `HKE2E` (`HKE2E1`, `HKE2E3`) o `HK0E2E` (`HK0E2E2`, la de la importación: el lector de Excel exige «HK» + dígitos en el nombre de la hoja)                                                         |
| Aeropuertos                                        | códigos ficticios `QQEA`, `QQEB`, `QQEC`, `QQED` (no están en la base; no puedo verificar en una fuente oficial que no existan en el mundo, por eso empiezan por Q, letra que no uso en ningún aeropuerto real del proyecto) |
| Mes de trabajo                                     | **marzo de 2031** (`2031-03`): vuelos, horas, programación, reportes y cartas de la prueba van en ese mes                                                                                                                    |
| Respaldos, documentos (certificaciones) y archivos | los creados después de que empieza la corrida, por las cuentas de prueba                                                                                                                                                     |

## 3. Qué toca de tus datos de prueba (y cómo vuelve a quedar igual)

Nunca se edita ni se borra una fila que exista antes de la corrida. Pero cuatro funciones de la app crean filas
**nuevas** para tus tripulantes, y la limpieza las borra:

1. **El piloto registra vuelos como piloto**: la cuenta `prueba.piloto` está ligada a **PRUEBA Piloto**, y un piloto
   solo puede registrar vuelos en los que vuela. Esos vuelos van en **HKE2E1, en marzo de 2031**, y el disparador de la
   base marca VUELO en la programación de PRUEBA Piloto ese mes.
2. **Propuesta automática** de marzo de 2031: llena la programación de **todos** los pilotos y copilotos activos,
   incluidos PRUEBA Piloto y PRUEBA Copiloto.
3. **Reportes de marzo de 2031**: archivar crea el reporte del mes 2031-03 (fila y PDF).
4. **El piloto genera su certificado de horas** de marzo de 2031: queda a nombre de PRUEBA Piloto. La limpieza borra
   **solo** `CERTIFICACION_HORAS_PRUEBA_PILOTO_2031-03-01_2031-03-31.pdf` cuando lo pidió un tripulante (la fila y su
   archivo). Aprobado por Darío el 7 de diciembre de 2026.

La bitácora de pilotos (15-bitacora, Fase 9.3a) **solo lee** la de PRUEBA Piloto y la descarga; no crea ni cambia
las horas de la última bitácora de tus tripulantes. PRUEBA Piloto abre el formulario «Reportar simulador» y lo cancela:
no guarda nada. Solo escribe en datos marcados:

- marca, clase, tipo y motor de `HKE2E1`;
- las horas de la última bitácora de `E2E-Ana Piloto` (se borran con su ficha, en cascada);
- un vuelo de Ana reportado en UTC, escogido a mano (V7, 25 de marzo de 2031, en `HKE2E1`), que la limpieza borra con
  los demás vuelos de la prueba;
- una sesión de simulador de Ana (S1, 20 de marzo de 2031, C208, 02:00) con su certificado `e2e-simulador.pdf` en el
  bucket `simulador-certificados`. La limpieza borra primero el archivo y la sesión (la sesión no deja borrar a su
  tripulante) y después la ficha de Ana.

Los vuelos externos (16-vuelos-externos, Fase 9.3b, ADR-0021) solo escriben en datos marcados: dos vuelos externos de
`E2E-Ana Piloto` (25 y 26 de marzo de 2031, compañía `E2E-Aerotaxi`, matrícula escrita a mano `NE2E77`, origen y
destino `QQEX` - `QQEY`, que no se crean como aeropuertos) y el soporte `e2e-vuelo-externo.pdf` del primero en el bucket
`vuelos-externos-soportes`. La prueba corrige y elimina el segundo; la limpieza borra el primero con su soporte (primero
el archivo y el adjunto, después el vuelo externo, que no deja borrar a su tripulante) antes que la ficha de Ana.
PRUEBA Piloto solo abre el formulario «Registrar vuelo externo» y lo cancela: no guarda nada.

La firma del director (17-firma-director, Fase 9.3c, ADR-0022) usa una **firma ficticia** dibujada por código y, si
el nombre del director está vacío, el nombre `E2E-Director Ficticio`:

- **Solo sube la firma ficticia si no hay ninguna firma cargada.** Si ya hay una (por ejemplo, la tuya), las pruebas
  que firman se saltan: nunca se reemplaza ni se usa una firma que no creó la prueba.
- Antes de subirla deja una marca local (`e2e/.generado/firma-e2e.json`, ignorada por git) y, al guardarla, anota
  su ruta. Al final la prueba la elimina desde Configuración; si no alcanza, la limpieza (con la cuenta director, la
  única que puede tocar el bucket `firmas`) borra solo la imagen de esa ruta, quita la ruta de la configuración
  solo si sigue siendo esa y devuelve el nombre al valor anterior solo si sigue siendo el ficticio.
- PRUEBA Piloto (la cuenta `prueba.piloto`) pide dos certificados firmados de **marzo de 2031** con motivo que empieza
  por `E2E-`; el director rechaza uno y aprueba el otro. La aprobación crea la certificación
  `CERTIFICACION_HORAS_PRUEBA_PILOTO_2031-03-01_2031-03-31.pdf` en la carpeta del piloto (como la del punto 4) y una
  fila del registro de documentos firmados. El director también firma el Excel de horas de marzo de 2031.
- La limpieza borra, como admin: las solicitudes con motivo `E2E-`, sus certificados (fila y archivo) y sus filas
  del registro y, con corrida registrada, las filas del registro de documentos firmados de marzo de 2031.
- **Segundo director (opcional).** Para comprobar que la firma queda amarrada a quien la subió, la prueba necesita
  otra cuenta director (`E2E_DIRECTOR2_EMAIL` y `E2E_DIRECTOR2_CLAVE` en `.env.e2e.local`, con nombre que empiece
  por `E2E-`). La prueba **no crea ni borra usuarios** (haría falta la `service_role`, que no usa): esa cuenta la
  crea una persona a mano y queda para las siguientes corridas. Si falta, esas dos pruebas se saltan. Con ella, la
  prueba intenta leer, usar, reemplazar y eliminar la firma ficticia del primer director (todo debe fallar) y mira la
  pantalla. Lo único que puede subir es una imagen de prueba en **su propia** carpeta del bucket `firmas`, que borra
  enseguida con la misma cuenta.

Como **marzo de 2031 está vacío** (la preparación lo comprueba y, si no lo está, la prueba **no arranca**), todo lo que
haya ese mes al terminar es de la prueba y se borra. Las horas y alertas de PRUEBA Piloto en 2031 cambian solo mientras
dura la corrida.

## 4. Cómo se garantiza la limpieza

- **Antes de empezar** (preparación global): comprueba que marzo de 2031 está vacío en vuelos, programación, horas
  importadas y reportes; si quedaron restos marcados de una corrida anterior, los borra primero.
- **Al terminar** (cierre global de Playwright, que corre **aunque fallen pruebas**): borra en este orden, como admin:
  archivos de Storage de esos datos → adjuntos → vuelos de `HKE2E*`/`HK0E2E*` o de tripulantes `E2E-` → programación y horas
  importadas de 2031-03 → servicios (se van con su aeronave) → aeronaves `HKE2E*` y `HK0E2E*` → licencias, certificados y horas previas
  (se van con su tripulante) → tripulantes `E2E-` → aeropuertos `QQE*` → reporte de 2031-03 y sus PDF → certificaciones y
  respaldos creados en la corrida → registro de documentos firmados y solicitudes `E2E-` (con su certificado) → la
  firma ficticia y el nombre ficticio (con la cuenta director, solo si los dejó la prueba).
- **Lista de protección**: la limpieza se niega a borrar cualquier fila de HK900, HK901, SKAR o de un tripulante cuyo
  nombre empiece por `PRUEBA`, salvo filas de programación de **2031-03** (punto 3) y la certificación del punto 4.
- **Si la corrida se corta** (por ejemplo, se cierra la consola), `npm run e2e:limpiar` hace la misma limpieza, y la
  siguiente corrida la hace al empezar.
- **Comprobación final**: una consulta de solo lectura confirma que no quedó nada marcado.

## 5. Lo que NO se puede borrar (necesita tu decisión)

- **Auditoría**: la base registra cada cambio en `auditoria`, y esa tabla no permite borrar (a propósito). Cada corrida
  deja ahí el rastro de lo que creó y borró.
- **Registro de importaciones**: la tabla `importaciones` tampoco permite borrar. Si la prueba importa un Excel y lo
  deshace, queda una fila «deshecha» por archivo importado (como las 2 que ya hay de tu prueba manual).
- La importación usaría **sus propios archivos** (generados con HKE2E y tripulantes `E2E-` en 2031-03), no los de
  `salida-pruebas`, para no tocar HK900 ni octubre de 2026.

## 6. Lo que la prueba NO hace

- **Limpieza de archivos huérfanos**: solo abre la pantalla y revisa la lista; **no pulsa borrar**, porque podría
  borrar archivos que no creó la prueba.
- No cambia los datos de la compañía en Configuración ni los usuarios (no crea ni borra cuentas, tampoco la del
  segundo director). La única excepción es la firma del director (punto 3): solo si no había firma o nombre, y los
  deja como estaban al terminar.
- No restaura respaldos (la app no lo hace).
