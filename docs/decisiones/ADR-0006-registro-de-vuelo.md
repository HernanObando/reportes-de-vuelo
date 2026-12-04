# ADR-0006 — Registro de vuelo (Fase 4.1)

Estado: aceptada. Sigue el patrón de [ADR-0005](ADR-0005-patron-pantallas.md) (services → hooks →
componentes; reglas solo en `src/domain`; piezas visuales de `src/shared/ui`).

## Qué se hizo

- Pantalla "Registrar vuelo" (`/vuelo`, módulo `vuelos`) con todos los campos del prototipo
  (`views.vuelo`, `guardar`, `readCond`, `cbHTML/cbRead/cbCalc`, `condHTML`, `TIPOS`).
- Claves foráneas `vuelos.origen` y `vuelos.destino` → `aeropuertos.codigo_oaci` (decisión 22 de ADR-0005).
- Dos funciones seguras para los avisos previos al guardado.

## Decisiones

1. **Claves foráneas aplicadas** (`20261204194612_vuelos_aeropuertos_fk.sql`, `on update restrict on delete
restrict`). La base rechaza borrar o cambiar un aeropuerto en uso (error 23503, traducido al español). Se
   quitó la búsqueda previa de vuelos de `aeropuertosService`: ya no hay hueco entre la búsqueda y el
   borrado. _Pendiente: que Duvan confirme las claves foráneas._
2. **Quién registra qué (RLS).** El director y el admin eligen piloto y copiloto libremente. Un piloto solo
   inserta vuelos en los que participa, así que su propio tripulante queda **fijo** (como piloto, o como
   copiloto si su cargo es copiloto) y la pantalla no ofrece lo que RLS rechazaría. Un piloto sin tripulante
   vinculado no puede registrar y la pantalla lo explica.
3. **Listas.** Aeronaves: solo activas. Aeropuertos: solo activos, con búsqueda por código o nombre sin
   tildes (`shared/utils/busqueda.ts`). Piloto: cargo piloto. Copiloto: cargos copiloto y piloto (como el
   prototipo), distinto del piloto. Operador: cargo operador; se guarda el nombre (`vuelos.operador` es
   texto, como en el prototipo). La tripulación se lee de la vista `tripulantes_directorio` (el piloto no
   puede leer la tabla `tripulantes`).
4. **Tiempos y combustible.** Solo se llaman las reglas de `src/domain` (`tiempos.ts`, `combustible.ts`).
   El formulario reparte los mensajes por campo (`esquemaVuelo.ts`). Tiempo total y de vuelo se muestran en
   vivo en cuanto las dos horas correspondientes son válidas; visual e instrumentos van en dos columnas
   iguales. Tipo "Otro": el texto es obligatorio (el prototipo lo dejaba opcional).
5. **Avisos antes de guardar (no bloquean; se confirman con el Diálogo).**
   - Programación: el piloto o el copiloto tiene LIBRE o VACACIONES ese día. En el prototipo (`syncProg`)
     este aviso salía **después** de guardar; ahora sale antes.
   - Límites: con este vuelo alguien alcanza o supera un límite (día, quincena, mes, trimestre, año). El
     prototipo **no avisaba** al registrar. Criterio: estado rojo de `limites.ts` (100 % o más: "alcanza o
     supera"). Se cuenta el tiempo total (ADR-0002, decisión 1) y las horas importadas solo en meses sin
     vuelos (regla de `registrosDeHoras`).
   - Reglas puras en `src/domain/avisosVuelo.ts` (100 % de cobertura). Los datos llegan por dos funciones de la
     base (`20261204194814_funciones_avisos_vuelo.sql`): `estado_programado_del_dia` (solo LIBRE o
     VACACIONES de ese día) y `horas_para_limites` (minutos por día desde el inicio del año o trimestre).
     Son `security definer` en `privado`, con envoltorio `security invoker` en `public`; responden al
     director y al admin para cualquiera, y al piloto solo si él está en la lista consultada (máximo 2
     personas por consulta). Anónimos no pueden ejecutarlas.
   - Si una de las dos consultas falla, el diálogo lo dice y deja guardar; no bloquea el registro.
6. **Documentos.** PDF, JPG o PNG de máximo 10 MB, varios por vuelo, validados al elegirlos y de nuevo antes
   de subir. Primero se guarda el vuelo y luego se sube cada archivo (`<vuelo_id>/<uuid>-<nombre>` en el
   bucket `vuelos-adjuntos` + fila en `adjuntos`). Si un archivo falla, el vuelo queda guardado y se avisa
   cuál no se adjuntó. El piloto no puede borrar objetos de Storage, así que un archivo subido cuya fila
   de `adjuntos` falla puede quedar sin referencia (nadie lo ve sin su fila). La lógica de subida se
   repite respecto de tripulación porque un módulo no importa los services de otro (ADR-0001).
7. **Al guardar.** Aviso de confirmación, formulario limpio (fecha de hoy y piloto fijo por rol) y se
   refrescan las horas de las aeronaves (`CLAVE_MANTENIMIENTO`). El trigger de la base marca VUELO en la
   programación de piloto y copiloto (P10).

## Verificación contra la base real

Bloque SQL que siempre termina con una excepción (todo se deshace). Como el piloto de prueba, registró un
vuelo HK900 con copiloto PRUEBA Copiloto: la programación del día quedó en `vuelo` para los dos, las horas
de HK900 pasaron de 0 a 80 min (tiempo de vuelo), `horas_para_limites` devolvió 2 filas y consultar a dos
terceros devolvió 0. Después: 0 vuelos y 0 filas de programación ese día.
