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
| Retención de documentos (Fase 9.2d)                | dos vuelos de **HKE2E1** con un PDF `E2E-retencion-…pdf` en **marzo y abril de 2020** (`e2e/15-retencion.e2e.ts`); aplazamientos de la alerta de esos dos meses                                                              |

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

Como **marzo de 2031 está vacío** (la preparación lo comprueba y, si no lo está, la prueba **no arranca**), todo lo que
haya ese mes al terminar es de la prueba y se borra. Las horas y alertas de PRUEBA Piloto en 2031 cambian solo mientras
dura la corrida.

**Retención de documentos (Fase 9.2d, ADR-0018)**: la prueba `15-retencion` crea por la API, como admin, dos vuelos de
HKE2E1 con E2E-Ana y un PDF cada uno: **14 de marzo de 2020** (se descarga la copia y se elimina de la app) y **14 de
abril de 2020** (se pulsa «Mantener por ahora»). Antes de crearlos pregunta a la base (con la misma función que usa la
app) si esos meses ya tienen documentos para archivar; si tienen alguno, la prueba **falla sin crear ni archivar nada**.
Así nunca archiva un documento tuyo. Necesita la migración `20261210120000_archivo_de_documentos.sql` aplicada.
**Solo corre con `E2E_RETENCION=1` y nunca contra la base real** (se niega si la URL es la del proyecto enlazado con
la CLI). Sin esa variable se salta, y la limpieza no toca las tablas de retención. La prueba recorre al director
(descarga, aplaza y elimina), al admin (ve «Copia descargada por …» sin poder eliminar) y al piloto (no ve nada).

## 4. Cómo se garantiza la limpieza

- **Antes de empezar** (preparación global): comprueba que marzo de 2031 está vacío en vuelos, programación, horas
  importadas y reportes; si quedaron restos marcados de una corrida anterior, los borra primero.
- **Al terminar** (cierre global de Playwright, que corre **aunque fallen pruebas**): borra en este orden, como admin:
  archivos de Storage de esos datos → adjuntos → vuelos de `HKE2E*`/`HK0E2E*` o de tripulantes `E2E-` → programación y horas
  importadas de 2031-03 → servicios (se van con su aeronave) → aeronaves `HKE2E*` y `HK0E2E*` → licencias y certificados (se van
  con su tripulante) → tripulantes `E2E-` → aeropuertos `QQE*` → aplazamientos de la alerta de retención de 2020-03 y
  2020-04 → reporte de 2031-03 y sus PDF → certificaciones y respaldos creados en la corrida. Los vuelos de 2020 se van
  con HKE2E1 y con ellos sus constancias de archivo (en cascada).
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
- **Paquetes de documentos (retención, Fase 9.2d)**: la tabla `paquetes_de_documentos` no permite borrar (a propósito:
  es el registro de las copias descargadas). Cada corrida de `15-retencion` deja **un paquete** `documentos-2020-03.zip`
  (mes 2020-03, ya aplicado). Si una corrida se corta entre la copia y la eliminación, el paquete queda **sin
  aplicar** y la siguiente corrida de `15-retencion` se detiene con un mensaje (no lo marca ni lo borra por su cuenta).
  **Decisión pendiente de Darío**: aceptarlo como rastro, o dar a la limpieza un permiso de borrado solo para paquetes
  de 2020-03 y 2020-04 (cambio en la base).
- La importación usaría **sus propios archivos** (generados con HKE2E y tripulantes `E2E-` en 2031-03), no los de
  `salida-pruebas`, para no tocar HK900 ni octubre de 2026.

## 6. Lo que la prueba NO hace

- **Limpieza de archivos huérfanos**: solo abre la pantalla y revisa la lista; **no pulsa borrar**, porque podría
  borrar archivos que no creó la prueba.
- No cambia los datos de la compañía en Configuración ni los usuarios.
- No restaura respaldos (la app no lo hace).
