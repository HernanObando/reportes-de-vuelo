# ADR-0021: Vuelos externos (Fase 9.3b)

- **Estado:** **Fase 9.3b cerrada y unida a `main` el 14-dic-2026, probada por Darío.** Aceptada (decisiones de Darío, 2026-12-14). Migración `20261214120000_vuelos_externos.sql`
  aplicada a la base el 14-dic-2026 con su aprobación.
- **Fecha:** 2026-12-14
- **Fase:** 9.3b
- **Relacionados:** [ADR-0003](ADR-0003-reglas-horas.md), [ADR-0007](ADR-0007-panel-y-control-de-horas.md),
  [ADR-0018](ADR-0018-retencion-de-documentos.md), [ADR-0019](ADR-0019-bitacora-de-pilotos.md),
  [ADR-0020](ADR-0020-referencia-horaria-de-los-vuelos.md)

## Contexto

Un piloto puede volar por fuera de la compañía (otra empresa u operador, una escuela, un avión que no es de
la flota). Esas horas van en su bitácora y cuentan para sus límites de fatiga, pero no son vuelos de la
compañía: no se reportan a la Aerocivil ni entran en las horas de las aeronaves de la flota.

## Decisiones

### Dónde se guardan

1. **Tabla aparte `vuelos_externos`**, no una marca en `vuelos`. Así todas las pantallas que leen `vuelos`
   (reportes de la Aerocivil, Historial, Mis vuelos, horas de la flota, indicadores, estadísticas, cartas y
   certificados de horas, exportación «Bases de datos») siguen igual sin tocarlas. Solo se suman los
   externos donde se pidió: bitácora, horas y fatiga.
2. Campos: tripulante, fecha, **aeronave escrita a mano** (marca, clase Bimo/Mono, tipo, matrícula; motor y
   H.P. opcionales), origen y destino (OACI libre: 4 letras A–Z, **sin** relación con la tabla de
   aeropuertos), **compañía u operador** (obligatorio, hasta 100 caracteres), **cargo** (`copiloto`,
   `autonomo`, `entrenamiento`), **referencia horaria** (`COL` o `UTC`, obligatoria y sin valor por
   defecto, ADR-0020), encendido y apagado (obligatorios), tiempo total (encendido → apagado, con cruce de
   medianoche, comprobado por la base como en `vuelos`) e instrumentos (opcional, no pasa del total). No hay
   tiempo de vuelo, despegue ni aterrizaje: la bitácora no los usa.
3. **Soporte opcional** (PDF, JPG o PNG, máximo 10 MB) con el mismo mecanismo de adjuntos: columna nueva
   `adjuntos.vuelo_externo_id` (quinto dueño) y bucket privado nuevo **`vuelos-externos-soportes`**
   (carpeta = id del vuelo externo). Las tres restricciones de `adjuntos` (`adjuntos_bucket_check`,
   `adjuntos_un_dueno`, `adjuntos_bucket_y_ruta_coherentes`) se reemplazan para aceptar el quinto dueño; los
   cuatro casos anteriores quedan iguales (aprobado por Darío el 14-dic-2026, «Ampliar restricciones»).
4. **Permisos (RLS):** el piloto registra y ve **solo los suyos**; el director y el administrador ven,
   registran, corrigen y borran **todos**. El piloto no corrige ni borra (como el simulador). Auditoría y
   metadatos con los disparadores de siempre (`fijar_metadatos`, `registrar_auditoria`), permisos
   explícitos (`revoke all` y `grant` a `authenticated`) y función `privado.vuelo_externo_es_propio` para las
   políticas de `adjuntos` y de Storage. `on delete restrict` hacia `tripulantes`. La tabla está en
   `TABLAS_DEL_RESPALDO` (antes de `adjuntos`) y el bucket en la búsqueda de archivos huérfanos.
5. Primero se guarda el vuelo externo y luego se sube el soporte (la carpeta es su id). Si la subida falla,
   el vuelo queda guardado y el mensaje lo dice: «El vuelo externo quedó guardado sin soporte: …». La lista
   lo muestra «Sin soporte».

### Pantalla

6. En **Vuelo**, tarjeta **«Vuelos externos»** con el botón **«Registrar vuelo externo»** (antes de
   «Simulador»). Campos en este orden: Tripulante (el piloto, fijo en él mismo; el director y el
   administrador eligen entre pilotos y copilotos), Fecha del vuelo, Compañía u operador, Cargo en ese vuelo
   (Copiloto · Autónomo (piloto al mando) · Entrenamiento), Marca, Clase, Tipo, Matrícula, Motor (opcional),
   H.P. (opcional), Origen (OACI), Destino (OACI), Horas reportadas en (COL o UTC, sin preselección), Hora
   encendido, Hora apagado y Tiempo instrumentos (`CampoTiempo`, como en Vuelo), con el tiempo total en vivo,
   y Soporte del vuelo (opcional). Debajo, la lista «Vuelos externos registrados» con «Ver» el soporte y, para
   el director y el administrador, «Corregir» y «Eliminar» (con confirmación; borra también el soporte).
7. El formulario de externos **no muestra avisos de límites** al guardar (el de vuelos de la compañía sí,
   y ahora suma los externos: punto 12).

### Bitácora (ADR-0019)

8. **Cada vuelo externo es su propio renglón**, ordenado por fecha con los demás; en la misma fecha los
   vuelos (de la compañía y externos) van **por hora de encendido en Colombia** (un externo reportado en
   UTC se pasa a hora Colombia, ADR-0020). Nunca se une con otro vuelo aunque sea el mismo día y la misma
   matrícula.
9. CARACTERÍSTICAS DEL AVIÓN = lo escrito a mano; ETAPAS = `ORIGEN - DESTINO`; **OBSERVACIONES = «Vuelo
   externo – &lt;compañía&gt;»**.
10. Día, Noche e Instrum. con **las mismas reglas** que los vuelos de la compañía (todo del tiempo total,
    noche 18:00–06:00 hora Colombia, la noche se descuenta primero de Día). La columna sale del cargo:
    **Copiloto → COPILOTO**, **Autónomo → AUTÓNOMO**, **Entrenamiento → ESCUELA DE ENTRENAMIENTO** (Doble com.
    día, Noche, Instrum. sim., como el punto 6b de ADR-0019). Suma en TIEMPO TOTAL, en TOTAL ANTERIOR (si es
    posterior a la última bitácora y anterior al periodo) y en GRAN TOTAL. Lo hacen las mismas funciones:
    `vueloExternoEnLaBitacora` convierte el externo en un `VueloDeBitacora` y `grupoDelVuelo` /
    `horasDelVuelo` (`src/domain/bitacora.ts`) reparten las horas.
11. Un externo nunca sale en «Vuelos por verificar» por falta de horas (la base las exige) ni en el aviso de
    aeronaves sin marca, clase o tipo (también son obligatorios).

### Horas y fatiga

12. **Cuentan en las horas y límites del piloto** (día, quincena, mes, trimestre, año), en el panel de Horas,
    Control de horas, la alerta de límites y el aviso al registrar un vuelo de la compañía:
    `privado.horas_para_limites` se reemplaza (`create or replace`, misma firma y permisos; aprobado por
    Darío) para sumar los externos con origen `'externo'`. En el panel de Horas, la tabla «Tiempo volado por aeronave» los muestra por matrícula como
    «&lt;MATRÍCULA&gt; (externo)», sin tiempo de vuelo.
13. **Horas importadas:** los externos **no cuentan** como «mes con vuelos» para la regla que descarta las
    horas importadas de un mes con vuelos (propuesta de Claude Code, aceptada por Darío al aprobar la
    migración, 14-dic-2026).
14. **Indicadores del tablero:** «Tripulantes en alerta» sí cuenta los externos; los totales del mes (vuelos y
    tiempos) son solo de la compañía (decisión de Darío, «Alerta sí, totales no»).

### Lo que no los incluye

15. No entran en: reportes de la Aerocivil (Excel y PDF), Historial y Mis vuelos, horas de la flota y por
    piloto y aeronave (Control de horas), totales del mes de los indicadores, estadísticas, exportación
    «Bases de datos», cartas y certificados de horas, ni los «días con vuelo» de la programación cumplida.
16. Los soportes salen en **Dirección → Documentos** con el tipo **«Vuelo externo»**; el detalle muestra
    «&lt;compañía&gt;: ORIGEN → DESTINO» y la aeronave «&lt;MATRÍCULA&gt; (externo)».

## Consecuencias

- **Migración `20261214120000_vuelos_externos.sql`** (aplicada el 14-dic-2026): crea `vuelos_externos` con sus índices,
  disparadores, RLS y políticas, la función `privado.vuelo_externo_es_propio`, la columna
  `adjuntos.vuelo_externo_id`, el bucket y sus políticas, y **cambia dos cosas existentes** (aprobadas por
  Darío al aprobar esta migración, 14-dic-2026): las tres restricciones de `adjuntos` y la función
  `privado.horas_para_limites`.
- `src/lib/database.types.ts` se escribió a mano para la tabla y la columna nuevas; regenerado desde la base
  después de aplicar la migración (`supabase gen types --remote`), quedó idéntico.
- La prueba E2E (`e2e/16-vuelos-externos.e2e.ts`, marzo de 2031, solo datos E2E-) se corre después de
  aplicar la migración. La limpieza de la E2E borra los vuelos externos de los tripulantes E2E- (primero sus
  soportes) antes que su ficha.
- **Retención (9.2d, ADR-0018):** `adjuntos` tiene ahora un **quinto dueño**. `adjuntos_archivados` tendrá que
  aceptar `vuelo_externo_id` y el bucket nuevo.
- **Conservación de los soportes de vuelos externos (decisión de Darío, 14-dic-2026):** se tratan igual que
  los certificados de simulador (ADR-0019). **Se conservan**: **no entran** en la alerta automática de
  retención de 12 meses (`documentos_archivables` no los incluye). Solo el **director de operaciones** (y el
  **administrador**) los elimina, **uno a uno y con confirmación**; eliminar el soporte **no borra** el vuelo
  externo ni sus horas (bitácora, horas y fatiga). Se implementa al retomar la retención (Fase 9.2d); la nota
  está también en ADR-0018 de la rama `fase-9.2d-retencion`.
