# ADR-0015 — Mejoras 1: hora en el encabezado, íconos, aeropuertos escritos y faltante de servicio

Estado: aceptada y **probada por Darío** (reloj en iPad e iPhone reales y ajuste de horas de servicio). Sigue [ADR-0005](ADR-0005-patron-pantallas.md). Cuatro
mejoras pedidas por Darío.

## A) Fecha y hora en el encabezado

- `relojDeVuelo(instante)` (`src/domain/tiempos.ts`, pura y probada) devuelve la fecha y la hora de **Colombia**
  (`America/Bogota`) y la **hora UTC**, en 24 h (`HH:MM`, la medianoche es `00:00`).
- El hook `useReloj` (`src/shared/hooks`) revisa el reloj **cada segundo** y solo vuelve a dibujar cuando cambia el
  texto (una vez por minuto): el costo es una comparación por segundo. `RelojEncabezado` lo muestra junto a la
  sesión: «Colombia 06/12/2026 14:35» y «UTC 19:35» (si la fecha UTC es otra, se indica junto a la hora UTC).
- En pantallas de 900 px o menos (iPad vertical, iPhone) el reloj pasa a su propia fila bajo el botón «Menú» y la
  sesión, repartido a lo ancho. No es una región «en vivo»: el lector de pantalla no lo anuncia cada minuto.

**Rediseño (Mejoras 2):** tres bloques estilo aviación, «sáb 5 dic 2026 │ COL 12:51 (UTC−5) │ UTC 17:51 Z». La
fecha es la de Colombia, en español y sin depender del idioma del equipo; números de ancho fijo; ícono en cada
bloque de hora (`MapPin` para Colombia, `Globe` para UTC) y separadores sutiles. Si en UTC ya es otro día se añade
«(1 ene)» junto a la Z (se conserva ese dato de la versión anterior). Los lectores de pantalla leen «Fecha sábado 5
de diciembre de 2026», «Hora de Colombia 12:51» y «Hora UTC 17:51». En iPad vertical e iPhone los tres bloques van
en una franja compacta bajo la fila del botón «Menú»; si no caben, baja un bloque entero, sin cortar texto.

## B) Íconos

- Librería: **`lucide-react` 1.88.0** (licencia ISC, `npm view`; React 19 compatible), aprobada por Darío. Los íconos
  se importan uno a uno (el build solo incluye los usados).
- Acompañan al texto y **no lo reemplazan**; llevan `aria-hidden="true"` y el nombre accesible del enlace sigue
  siendo su texto (comprobado en pruebas).
- Menú lateral: Vuelo (`Plane`), Mis vuelos (`ClipboardList`), Mi programación (`CalendarDays`), Horas (`Clock`),
  Mantenimiento (`Wrench`), Historial (`History`), Mi ficha (`IdCard`), Dirección (`Landmark`), Configuración
  (`Settings`).
- Dirección: Tablero (`LayoutDashboard`), Control de horas (`Timer`), Programación (`CalendarRange`), Combustible
  (`Fuel`), Aeropuertos (`MapPin`), Aerocivil (`Landmark`), Certificaciones (`Award`), Respaldos
  (`DatabaseBackup`), Limpieza (`Eraser`). Aerocivil: Reportes (`FileText`), Estadísticas (`ChartColumn`), Bases de
  datos (`Database`), Importar Excel (`FileUp`).

## C) Aeropuertos escritos en el registro de vuelo

- **Origen** y **Destino** (registrar y editar) son casillas de texto: se escribe cualquier código OACI de 4 letras,
  pasa a mayúsculas al escribir (`maxLength` 4) y se valida `^[A-Z]{4}$` (mensaje: «El código OACI son 4 letras de la
  A a la Z (ej. SKAR)»). Ya no hay tabla de selección. Como sugerencia hay un **`<datalist>` nativo** con los
  aeropuertos activos (no limita lo que se escribe; funciona en iPad e iPhone).
- **Crear al guardar.** Antes de guardar el vuelo, el servicio llama a la función de la base
  `asegurar_aeropuerto(p_codigo)`, que inserta el aeropuerto si no existe (activo, descripción «Sin descripción»; la
  tabla exige una descripción no vacía) para respetar la clave foránea `vuelos_origen_fkey` / `vuelos_destino_fkey`.
  - **SQL aprobado por Darío**: migración `20261206170000_asegurar_aeropuerto.sql`. `SECURITY DEFINER`,
    `search_path` vacío, exige un rol activo (piloto, director o admin), valida el formato (`22023`), solo inserta
    (`on conflict do nothing`: nunca modifica ni borra), `revoke` a `public` y `anon`, `grant` a `authenticated`. El
    piloto no puede insertar en `aeropuertos` por RLS: por eso es una función.
  - Si el código ya existe (incluso inactivo) no se toca. Si la función falla, el vuelo no se guarda.
- **Dirección → Aeropuertos** mantiene la tabla completa; los «Sin descripción» salen **resaltados** (fondo ámbar e
  insignia) y un aviso cuenta cuántos hay, para que el director les ponga el nombre con «Editar».
- Los vuelos importados desde Excel no cambian: la importación sigue exigiendo que el aeropuerto exista (ADR-0014).

### Verificación contra la base real (6 de diciembre de 2026)

Con la cuenta de piloto de prueba, `anon` y un usuario sin rol, en un bloque que **termina siempre en excepción**
(se deshace todo; después: 0 aeropuertos `ZZQ*`). Segunda ejecución, con su aprobación, para ver la salida completa:
`OK 1 OK 2 OK 3 OK 3b OK 3c OK 4 OK 4n OK 5 OK 6`.

| Comprobación                                                            | Resultado |
| ----------------------------------------------------------------------- | --------- |
| 1. El piloto no puede insertar directo en `aeropuertos` (RLS)           | correcto  |
| 2. `asegurar_aeropuerto(' zzqa ')` crea ZZQA activo y «Sin descripción» | correcto  |
| 3. Repetirla no duplica; un existente (SKAR) no cambia su descripción   | correcto  |
| 4. `AB1`, `ABCDE`, vacío, `ÁBCD`, `AB D` y `null` se rechazan (`22023`) | correcto  |
| 5. `anon` no puede ejecutarla                                           | correcto  |
| 6. Un usuario sin rol no puede ejecutarla (`42501`)                     | correcto  |

## D) «Faltan para el próximo servicio»

- En el formulario de aeronave hay un campo nuevo **«Faltan para el próximo servicio (H:MM)»**, sincronizado con
  «Horas al último servicio»: `faltan = intervalo − (total − base)` y `base = total − (intervalo − faltan)`
  (`faltanDesdeBase` y `baseDesdeFaltan` en `src/domain/mantenimiento.ts`, puras y probadas).
  Ejemplo de Darío: HK900 con 1250:00 h, servicio cada 100 h y faltan 70:00 → ya voló 30:00 desde el servicio y la
  base es **1220:00**.
- Validación: `0:00 ≤ faltan ≤ intervalo` y la base que resulta no puede ser negativa. El intervalo (50/100 h) no
  cambia. Si se cambia el intervalo o las horas iniciales, «Faltan» se recalcula con la misma base (queda vacío si el
  servicio ya está vencido).
- **Aeronave sin servicios registrados**: escribir «Faltan» calcula «Horas al último servicio» y al revés; se guarda la
  base (que también es la base inicial), como hasta ahora.
- **Con servicios ya registrados** (la base sale del servicio más reciente, ADR-0008), «Horas al último servicio» sigue
  de solo lectura. Decisión de Darío (propuesta A): si se escribe un «Faltan» distinto, al guardar la app registra un
  **servicio «Ajuste manual»** con fecha de hoy, las horas = total − (intervalo − faltan) y la nota «Ajuste manual:
  faltaban 70:00 para el próximo servicio (servicio cada 100 h).». Así manda el mismo trigger de la base, no se rompe
  la regla del ADR-0008 y el ajuste queda en el historial de «Servicios» (donde se puede editar o eliminar como
  cualquier servicio; al eliminarlo la base vuelve al servicio anterior). No hay cambios en la base. Si ese servicio
  no se puede registrar, la aeronave igual queda guardada y se avisa. Si «Faltan» no cambia, no se registra nada.

## Prueba manual (guía para Darío)

1. **Hora:** inicia sesión. En el encabezado ves «Colombia» con fecha y hora y «UTC» con la hora; cambian solas cada
   minuto. Achica la ventana (o mira en el iPhone): el reloj pasa a una fila propia bajo el botón «Menú».
2. **Íconos:** el menú lateral y las pestañas de Dirección y de Aerocivil muestran un ícono junto a cada texto.
3. **Aeropuertos:** entra a **Vuelo** y en Origen escribe `skbo` (pasa a `SKBO` y sugiere el aeropuerto). En Destino
   escribe un código nuevo, por ejemplo `SKZZ`, llena el resto y guarda. Luego, en **Dirección → Aeropuertos**, SKZZ
   aparece resaltado como «Sin descripción» con un aviso: pulsa «Editar» y ponle un nombre (el resaltado desaparece).
   Prueba también con un código inválido (`SK1`): no deja guardar y explica el formato. Para dejar la base como estaba,
   elimina SKZZ en Dirección → Aeropuertos una vez borrado el vuelo de prueba.
4. **Faltan:** en **Mantenimiento** edita una aeronave **sin servicios** (HK900): escribe «Faltan» 70:00 y mira cómo
   cambia «Horas al último servicio» (y al revés). Prueba 100:01 (error de rango). Luego, en una con servicios, escribe
   otro «Faltan»: al guardar aparece en «Servicios» un servicio «Ajuste manual» de hoy y la tabla muestra el nuevo
   «faltan».

## Pendiente

- El `<datalist>` nativo se ve distinto en cada navegador; en iPhone/iPad se despliega como lista del sistema. Si no
  gusta, se cambia por una lista propia.

## Revisión de Darío (6 de diciembre de 2026)

- El ajuste de «faltan para el próximo servicio» quedó **aprobado**.
- Las sugerencias nativas de aeropuerto (`datalist`) **se mantienen**.
- **Tipo de servicio**: `servicios_mantenimiento` tiene la columna `tipo` (`servicio` | `ajuste`, por defecto
  `servicio`), migración `20261206180000_tipo_de_servicio.sql`, aplicada con aprobación. La migración marca como
  `ajuste` las filas cuya nota empieza por «Ajuste manual:» (al aplicarla la tabla estaba vacía: no marcó ninguna). El
  historial muestra el tipo y permite filtrar (Todos, Servicios, Ajustes manuales). El filtro no cambia la regla de
  la base de servicio (manda la fila más reciente, sea del tipo que sea). Un servicio nuevo es `servicio`; editar una
  fila no cambia su tipo.
- **npm audit**: la app publicada no tiene avisos (`npm audit --omit=dev`: 0). Todos eran de desarrollo: `minimatch`
  (de eslint) se corrigió a 11.0.10; quedan 7 «moderate» bajo `exceljs` (`glob` y `uuid`), que solo usan las pruebas y
  cuyo arreglo exige `--force` y bajar `exceljs` a 3.4.0 (no se hizo).

## Prueba manual de Mejoras 2 (guía para Darío)

1. **Reloj:** en el encabezado ves tres bloques: la fecha, «COL hh:mm (UTC−5)» y «UTC hh:mm Z». En el iPhone y el
   iPad vertical van en una franja bajo el botón «Menú»; gira el equipo y comprueba que ningún texto se corta.
2. **Descanso:** entra a **Dirección → Programación**, elige un mes sin datos y, en la fila de un piloto, pinta LIBRE:
   - del 1 al 10 seguidos → «✔ Cumple el descanso: 10 días contados…»;
   - tres periodos de 3 días → cumple;
   - cinco periodos de 2 días → «✖ No cumple… falta un periodo de 3 o más seguidos»;
   - un periodo de 3, dos de 2 y dos días sueltos → no cumple y dice cuántos días faltan.
     Pinta VACACIONES 15 días seguidos: cumple.
3. En la pestaña **Cumplida**, el descanso solo aparece en quien no cumple.
4. «Generar propuesta automática» en ese mes: todos quedan en «Cumple».
5. **Tipo de servicio:** en **Mantenimiento → Servicios** de una aeronave con servicios, cambia «Faltan» desde
   «Editar aeronave»: aparece una fila «Ajuste manual». Usa «Mostrar» para ver solo servicios o solo ajustes.
