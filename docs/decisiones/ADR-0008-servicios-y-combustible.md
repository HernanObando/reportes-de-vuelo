# ADR-0008 — Servicios de mantenimiento y combustible por aeronave (Fase 5.2)

Estado: aceptada. Sigue el patrón de [ADR-0005](ADR-0005-patron-pantallas.md). Las reglas puras viven en
`src/domain/mantenimiento.ts` y `src/domain/combustible.ts` (100 % de cobertura).

## Qué se hizo

- **Historial de servicios por aeronave** (`/mantenimiento/:aeronaveId`, enlace «Servicios» en la flota):
  fecha, horas de la aeronave (H:MM), notas y documentos, del más reciente al más antiguo.
- **Registrar, editar y eliminar** un servicio (director y admin). El diálogo trae la fecha de hoy
  (America/Bogotá) y las horas totales actuales de la aeronave; las horas no pueden superar las totales y la
  fecha no puede ser futura. Documentos PDF/JPG/PNG de máximo 10 MB, varios por servicio, en el bucket
  `mantenimiento-adjuntos` mediante `src/shared/services/adjuntos.ts`.
- **Combustible tanqueado en el mes** en Dirección (`/direccion/combustible`), con la regla
  `tanqueadoDelMes` de `src/domain/combustible.ts`.
- El selector de archivos pasó a `src/shared/ui/SelectorArchivos` (el de `vuelos` es un envoltorio).

## Decisiones

1. **La base de servicio sigue al último servicio (trigger, decisión de Darío: opción A).** _Reemplazada
   tras la prueba manual por la regla única del punto 2 de «Decisiones de Darío»._ El trigger
   `actualizar_servicio_base` solo actuaba al insertar. Al editar las horas del último servicio o al
   eliminarlo, la aeronave quedaba «Al día» con un servicio que ya no existía. Migración
   `20261204214201_recalcular_servicio_base.sql`: tras cambiar la fecha o las horas de un servicio, o tras
   eliminar uno, `aeronaves.servicio_base_min` pasa a las horas del servicio más reciente (por fecha y luego
   por creación). Si no queda ningún servicio, la base **no se toca** (se ajusta en «Editar aeronave»).
   La pantalla explica esto antes de eliminar y en el diálogo de edición. La misma regla está en el dominio
   (`baseDeServicioTrasCambio`) para el texto.
2. **El piloto ve el historial, no los documentos.** RLS: `servicios_mantenimiento` lo lee cualquier rol
   (P7), pero `adjuntos` solo lo lee el director (o el piloto en lo suyo: sus vuelos y certificados) y el
   Storage de `mantenimiento-adjuntos` solo el director y el admin. La pantalla lo dice en lugar de mostrar
   una lista vacía. No se cambió la base.
3. **Combustible en Dirección, no en Mantenimiento.** El piloto solo ve sus propios vuelos (RLS) y la
   cifra de la flota le saldría parcial. El componente vive en el módulo `vuelos` (dueño de los vuelos) y
   Dirección solo lo enruta.
4. **Corrección:** `deFilaVuelo` descartaba el combustible de un vuelo si solo tenía «tanqueado» (sin tipo,
   total ni remanente); ahora cuenta también `combustible_tanqueado`. Sin esto, esos vuelos no sumaban.
5. **Fecha futura rechazada** en el servicio (el prototipo no la validaba).
6. **Aviso de 1000 vuelos:** si el mes llega al máximo de la API (1000 filas), la pantalla avisa que la
   cifra puede estar incompleta.

## Pendientes y límites conocidos

- ~~Registrar un servicio con fecha anterior al último pone la base en las horas de ese servicio.~~
  Resuelto tras la prueba manual: ver «Decisiones de Darío», punto 2 (migración `20261205163510`).
- Los archivos de Storage huérfanos (si falla el borrado) se limpiarán con la herramienta de la Fase 8.

## Verificación contra la base real

Bloque SQL que siempre termina con una excepción (se deshace todo). Director en HK901 (base 44400):
insertar servicio A (100) → base 100; insertar B (200) → 200; editar B a 250 → 250; eliminar B → 100;
los documentos de B caen en cascada. Piloto: insertar rechazado por RLS, `update` 0 filas, `delete` 0 filas,
ve los 2 servicios, 0 documentos. Después: 0 servicios, 0 adjuntos, base de HK901 en 44400.

## Decisiones de Darío tras la prueba manual de la Fase 5.2

1. **Documentos de servicio:** el piloto **no** los ve (se mantiene la RLS actual).
2. **La base de servicio sale siempre del servicio más reciente por fecha** (al insertar, editar o
   eliminar). **Aprobado por Darío y aplicado** con `supabase db push --remote` (antes, `--dry-run`): migración
   `20261205163510_unificar_base_servicio.sql`, con el SQL de abajo y una guarda que se detiene si ya hay
   servicios. HK901 restaurada a 44400 (base e inicial, verificado en solo lectura). Reemplaza la decisión 1:
   ya no existe `actualizar_servicio_base`, y sin servicios la base vuelve a la inicial.
   - **Qué pasa hoy al eliminar el único servicio:** la base se queda en las horas del servicio borrado (la
     aeronave sigue «Al día» sin servicios) y la base original **se pierde** de `aeronaves`; solo queda en la
     tabla `auditoria`. Caso real: en la prueba manual, HK901 pasó de 44400 a 48000 al registrar el servicio
     y siguió en 48000 tras eliminarlo (0 servicios). El paso 6 de la guía de la 5.2 decía que volvía a
     44400: era **incorrecto**.
   - **Propuesta:** columna `aeronaves.servicio_base_inicial_min` (base anterior a cualquier servicio). Con
     servicios, la base es la del más reciente (fecha, luego creación, luego id); sin servicios, vuelve a la
     base inicial. En «Editar aeronave», «Horas al último servicio» se bloquea si hay servicios.
   - Al aplicarla, restaurar HK901 a 44400 (valor de la auditoría; decisión de Darío).
3. **Claves foráneas** `vuelos.origen/destino → aeropuertos.codigo_oaci`: pendientes de Duvan.

### Prueba contra la base real (bloque que se deshace con una excepción)

Director en HK901 (base 44400, inicial 44400): servicio A (12-01, 50000) → 50000; servicio B más antiguo
(11-01, 46000) → sigue en 50000; editar la aeronave a 1 con servicios → se fuerza 50000 (inicial 44400);
A pasa a 10-01 → 46000 (manda B); borrar B → 50000; borrar el único → 44400; sin servicios, editar a 45000
→ base e inicial 45000. Después, en solo lectura: HK901 en 44400/44400 con 0 servicios.

En la app: «Horas al último servicio» se bloquea en «Editar aeronave» si la aeronave tiene servicios, y al
eliminar el único servicio la pantalla dice que la base vuelve a la inicial.

### SQL aplicado

```sql
-- 1. Base sin servicios ("horas al último servicio" antes de registrar servicios en la app)
alter table public.aeronaves
  add column servicio_base_inicial_min integer not null default 0
    check (servicio_base_inicial_min >= 0);

do $$ begin
  if exists (select 1 from public.servicios_mantenimiento) then
    raise exception 'Hay servicios registrados: revisar el relleno antes de aplicar';
  end if;
end $$;
update public.aeronaves set servicio_base_inicial_min = servicio_base_min;

-- 2. Aeronaves: con servicios, la base SIEMPRE es la del más reciente;
--    sin servicios, lo que se escriba es también la base inicial.
create or replace function privado.fijar_base_de_servicio()
returns trigger language plpgsql set search_path = '' as $$
declare v_horas integer;
begin
  select s.horas_aeronave_min into v_horas
  from public.servicios_mantenimiento s
  where s.aeronave_id = new.id
  order by s.fecha desc, s.created_at desc, s.id desc
  limit 1;
  if found then
    new.servicio_base_min := v_horas;
  else
    new.servicio_base_inicial_min := new.servicio_base_min;
  end if;
  return new;
end; $$;

create trigger fijar_base_de_servicio
  before insert or update of servicio_base_min on public.aeronaves
  for each row execute function privado.fijar_base_de_servicio();

-- 3. Servicios: una sola regla al insertar, editar o eliminar.
create or replace function privado.recalcular_servicio_base()
returns trigger language plpgsql set search_path = '' as $$
declare v_aeronave uuid;
begin
  foreach v_aeronave in array case tg_op
      when 'INSERT' then array[new.aeronave_id]
      when 'DELETE' then array[old.aeronave_id]
      else array[old.aeronave_id, new.aeronave_id] end loop
    update public.aeronaves a
    set servicio_base_min = coalesce(
      (select s.horas_aeronave_min from public.servicios_mantenimiento s
       where s.aeronave_id = a.id
       order by s.fecha desc, s.created_at desc, s.id desc limit 1),
      a.servicio_base_inicial_min)
    where a.id = v_aeronave;
  end loop;
  return null;
end; $$;

drop trigger actualizar_servicio_base on public.servicios_mantenimiento;
drop function privado.actualizar_servicio_base();
drop trigger recalcular_servicio_base on public.servicios_mantenimiento;
create trigger recalcular_servicio_base
  after insert or update of fecha, horas_aeronave_min, aeronave_id or delete
  on public.servicios_mantenimiento
  for each row execute function privado.recalcular_servicio_base();

revoke execute on function
  privado.fijar_base_de_servicio(),
  privado.recalcular_servicio_base()
from public;
```
