# Reportes de Vuelo

Aplicación web para una compañía aérea colombiana: registro de vuelos, control de horas y fatiga de
tripulaciones, mantenimiento de aeronaves, programación de tripulaciones y reportes mensuales para la
Aerocivil (Excel y PDF con las plantillas de la compañía).

## Estado

**Funciones completas (Fases 0 a 8 y mejoras); en revisión final (Fases 9.2 y 9.2b).** Falta cargar los datos y los
formatos definitivos (Fase 9). Las diferencias con el prototipo están en
[PARIDAD.md](docs/pruebas/PARIDAD.md).

- Estructura del proyecto, menú lateral y rutas (Fase 0).
- Base de datos en Supabase con roles, RLS, Storage y auditoría (Fases 1.1 y 1.2).
- Inicio de sesión y acceso por rol (Fase 1.3).
- Reglas de negocio en `src/domain`, con pruebas al 100 %:
  - tiempos, horas, límites y fatiga (Fase 2.1);
  - programación, combustible, mantenimiento y vencimientos (Fase 2.2).
- Base visual y componentes comunes en `src/shared/ui` (Fase 3.1).
- Tablero de operaciones en Dirección (Fase 3.1):
  - tripulantes con filtros por cargo y alertas de vencimiento;
  - ficha con licencias, certificados y soportes en PDF, JPG o PNG (máximo 10 MB);
  - "Mis Datos" en solo lectura para el piloto.
- Aeronaves, datos de la compañía y aeropuertos (Fase 3.2):
  - flota en Mantenimiento: horas totales, horas desde el último servicio y estado; el admin agrega y
    elimina, el director edita y el piloto consulta;
  - la aeronave del chequeo de vuelo y el equipo del curso de tierra se eligen de la flota activa;
  - datos de la compañía y de las plantillas (código, revisión y fecha) en Configuración, solo admin;
  - aeropuertos en Dirección: búsqueda, alta, edición y activar/desactivar; no se eliminan ni cambian de
    código si hay vuelos que los usan;
  - archivos limitados a 10 MB y a PDF, JPG o PNG, en la app y en Storage.

- Registro de vuelo (Fase 4.1, [ADR-0006](docs/decisiones/ADR-0006-registro-de-vuelo.md)):
  - formulario "Registrar vuelo" con tiempos en vivo, combustible, documentos y observaciones;
  - avisos antes de guardar (LIBRE o VACACIONES programado y límites de horas), que no bloquean;
  - claves foráneas de origen y destino a la lista de aeropuertos.

- Historial, edición y eliminación de vuelos (Fase 4.2):
  - Historial para director y admin con filtros por mes, aeronave, tripulante y tipo, totales y detalle con documentos;
  - "Mis vuelos" para el piloto, en solo lectura;
  - editar y eliminar vuelos (director y admin) con los mismos avisos del registro;
  - nota ámbar informativa desde el 50 % de un límite, dentro del formulario.

- Panel de horas y control de horas (Fase 5.1, [ADR-0007](docs/decisiones/ADR-0007-panel-y-control-de-horas.md)):
  - Horas: el piloto ve las suyas; el director y el admin eligen un piloto o copiloto; día, quincena, mes,
    trimestre y año con barra, límite y estado en texto, nivel de fatiga, historial del año, días sobre 9 h y
    tiempo por aeronave;
  - Control de horas en Dirección: todos los pilotos y copilotos, ordenable, con ámbar y rojo resaltados; cada
    nombre abre su panel.

- Servicios de mantenimiento y combustible (Fase 5.2, [ADR-0008](docs/decisiones/ADR-0008-servicios-y-combustible.md)):
  - historial de servicios por aeronave con documentos; registrar, editar y eliminar (director y admin), el
    piloto lo ve en solo lectura; la base de servicio sigue al último servicio;
  - combustible tanqueado del mes por aeronave en Dirección.

- Programación de tripulaciones (Fase 6, [ADR-0009](docs/decisiones/ADR-0009-programacion-de-tripulaciones.md)):
  - Dirección → Programación: programada y cumplida del mes, pintar días, reglas de descanso y de 5
    asignaciones seguidas en texto, propuesta automática y restablecer cumplida; guardado por lote;
  - Mi programación para el piloto, en solo lectura.

- Reportes Aerocivil en Excel (Fase 7.1, [ADR-0010](docs/decisiones/ADR-0010-reportes-aerocivil-excel.md)):
  - Dirección → Aerocivil → Reportes (director y admin): CONTROL DE VUELOS, HORAS DE PILOTOS y
    PROGRAMACIÓN (programada y cumplida) del mes elegido sobre las plantillas de la compañía, con vista
    previa;
  - encabezado con el código y la revisión de Configuración; nivel de fatiga en verde, ámbar o rojo; hojas
    extra cuando hay más de 5 pilotos.

- Reportes Aerocivil en PDF (Fase 7.2, [ADR-0011](docs/decisiones/ADR-0011-reportes-aerocivil-pdf.md)): el mismo
  libro de Excel en PDF (control de vuelos, horas y programación cumplida).

- Festivos, cartas y archivo (Fase 7.3, [ADR-0012](docs/decisiones/ADR-0012-festivos-cartas-y-archivo.md)):
  - domingos y festivos de Colombia en rojo en HORAS y PROGRAMACIÓN (Excel y PDF) y en la pantalla Programación;
  - Dirección → Certificaciones: carta de certificación de horas de vuelo en PDF;
  - Dirección → Aerocivil: carta de estadística del mes en PDF y archivo por mes de todos los PDF.

- Estadísticas, exportación, respaldos y limpieza (Fase 8.1, [ADR-0013](docs/decisiones/ADR-0013-estadisticas-exportacion-respaldos-y-limpieza.md)):
  - Dirección → Aerocivil → Estadísticas (director y admin): indicadores del mes, por aeronave y tipo de vuelo,
    «Detalle · mes» por tripulante y comparación de 12 meses;
  - Dirección → Aerocivil → Bases de datos (director y admin): seis tablas en solo lectura y exportación a un
    libro de Excel con una hoja por tabla;
  - Dirección → Respaldos y Limpieza, **solo admin**: respaldo completo en JSON (se descarga y se guarda) y
    borrado de archivos sin fila. La restauración queda a decisión de Duvan.

- Importar los Excel anteriores (Fase 8.2, [ADR-0014](docs/decisiones/ADR-0014-importacion-de-excel.md)):
  - Dirección → Aerocivil → Importar Excel (solo admin): sube CONTROL VUELOS, HORAS o PROGRAMACIÓN, muestra
    una vista previa con los problemas por fila y solo después de confirmar carga todo en una transacción;
  - no duplica lo ya cargado, no crea aeronaves, pide decidir los tripulantes que no encuentra y permite deshacer
    la última importación.
- Paridad con el prototipo (Fase 9.2b, [ADR-0017](docs/decisiones/ADR-0017-paridad-fase-9-2b.md)): indicadores
  del mes y alertas de horas en Dirección, horas por aeronave de la flota y por piloto, exportación del historial
  a Excel y pantalla de Documentos.

## Stack

- React + TypeScript, con Vite.
- Navegación: react-router-dom. Datos del servidor: @tanstack/react-query.
- Formularios y validación: react-hook-form y zod (con @hookform/resolvers).
- Base de datos, autenticación y archivos: Supabase (PostgreSQL + Auth + Storage + RLS) con
  @supabase/supabase-js; ver [ADR-0002](docs/decisiones/ADR-0002-base-de-datos.md). La app necesita
  `.env.local` con la URL y la clave publicable (copiar `.env.example`).
- Estilos: CSS Modules y variables CSS, sin frameworks. Tipografía Inter servida desde el propio sitio
  (@fontsource-variable/inter). Ver [ADR-0005](docs/decisiones/ADR-0005-patron-pantallas.md).
- Pruebas: Vitest + Testing Library (jsdom), cobertura con @vitest/coverage-v8.
- Calidad: ESLint y Prettier.

## Empezar

Se desarrolla en Windows desde la consola de VS Code, con Node.js y npm (probado con Node.js v26.13.1).

```bash
npm install
npm run dev
```

## Usar la app sin VS Code

Para abrir y cerrar la app con doble clic, sin VS Code ni comandos, la carpeta `scripts/` trae tres
lanzadores de Windows (archivos `.bat`):

| Archivo                     | Qué hace                                                                                 |
| --------------------------- | ---------------------------------------------------------------------------------------- |
| `iniciar-app.bat`           | Prepara la app (`npm run build`), la sirve en http://localhost:4173/ y abre el navegador |
| `detener-app.bat`           | Cierra la app: detiene solo el programa que la sirve en el puerto 4173                   |
| `iniciar-app-red-local.bat` | Igual que `iniciar-app.bat`, pero también para el iPad o el iPhone en la misma wifi      |

Pasos:

1. Requisitos (una sola vez): Node.js instalado, el archivo `.env.local` en la carpeta del proyecto y las
   librerías instaladas (`npm install`). Si falta algo, el lanzador lo dice y espera una tecla.
2. **Abrir:** doble clic en «Iniciar Reportes de Vuelo» del escritorio (o en `scripts/iniciar-app.bat`).
   Tarda unos 15 segundos en prepararse (compila la versión final) y luego abre el navegador en la app.
   En la barra de tareas queda una ventana minimizada, «Reportes de Vuelo - servidor»: no la cierre
   mientras use la app.
3. Si la app ya estaba abierta, el mismo doble clic solo abre otra pestaña del navegador.
4. **Cerrar:** doble clic en «Detener Reportes de Vuelo» (o en `scripts/detener-app.bat`). Dice si la
   detuvo o si no estaba corriendo. No cierra otros programas de Node (por ejemplo, `npm run dev` u
   otras herramientas).

Desde el iPad o el iPhone (opcional):

1. Si la app está abierta sin red local, ciérrela primero con «Detener Reportes de Vuelo».
2. Doble clic en `scripts/iniciar-app-red-local.bat`. La ventana muestra la dirección para escribir en
   Safari, por ejemplo `http://192.168.1.85:4173/`. El iPad o el iPhone deben estar en la misma wifi.
3. La primera vez, Windows puede pedir permiso en el Firewall: marque «Redes privadas» y permita el
   acceso. La wifi debe estar configurada en Windows como red privada.
4. Limitación: por esa dirección (sin https) el navegador no permite `crypto.randomUUID`, así que desde
   el iPad o el iPhone **no se pueden subir documentos, archivar reportes PDF ni crear respaldos**. Eso
   se hace desde el computador.

Los lanzadores son `.bat` porque en este computador PowerShell bloquea los scripts `.ps1`, y no `.exe`
porque Windows y el antivirus suelen bloquear los `.exe` sin firma. El puerto es el 4173 (el que usa
`vite preview` por omisión), con `--strictPort`: si está ocupado por otro programa, el lanzador lo avisa en
vez de usar otro puerto. El servidor se arranca llamando a Vite directamente (`node
node_modules\vite\bin\vite.js preview`), que es lo mismo que `npm run preview`, para que la ventana
conserve su nombre: npm abre por dentro otro `cmd` que se lo cambia.

Los accesos directos del escritorio apuntan a esos `.bat`, con la carpeta del proyecto en «Iniciar en», y
usan íconos de Windows (`%SystemRoot%\System32\shell32.dll`): el 137 (play azul) para iniciar y el 27
(botón de encendido rojo) para detener. Para crearlos a mano: clic derecho en el `.bat` → «Mostrar más
opciones» → «Enviar a» → «Escritorio (crear acceso directo)»; luego, en las propiedades del acceso,
«Cambiar icono…».

## Comandos

| Comando                  | Uso                                               |
| ------------------------ | ------------------------------------------------- |
| `npm run dev`            | Servidor de desarrollo                            |
| `npm run build`          | Chequeo de tipos (`tsc -b`) y build de producción |
| `npm run preview`        | Sirve el build                                    |
| `npm run lint`           | ESLint, incluida la regla de capas (ver abajo)    |
| `npm run format`         | Prettier: formatea todo el proyecto               |
| `npm run format:check`   | Prettier: solo verifica el formato, sin modificar |
| `npm run test`           | Vitest (una ejecución)                            |
| `npm run test:cobertura` | Vitest con reporte de cobertura de `src/domain`   |
| `npm run e2e`            | Prueba de extremo a extremo (Playwright)          |
| `npm run e2e:informe`    | Abre el informe de la última prueba E2E           |
| `npm run e2e:limpiar`    | Borra los datos que dejó una E2E interrumpida     |

Antes de dar un cambio por terminado deben pasar `build`, `lint`, `test` y `format:check`.

**La carpeta de la consola debe tener la unidad en mayúscula (`C:\…`).** Si está en minúscula (`c:\…`, puede
pasar en la consola de VS Code o en Git Bash), Vitest carga sus módulos dos veces y fallan muchas pruebas con
`Invalid Chai property: toBeInTheDocument` o `Cannot read properties of undefined (reading 'config')`. No es un
fallo del código: se arregla entrando de nuevo con `cd C:\Users\…\reportes-vuelo`.

Las pruebas de Vitest nunca usan la base real: `src/test/supabaseSimulado.ts` simula las tablas y Storage en
memoria. La E2E **sí** usa la base real; ver [PLAN-DE-DATOS-E2E.md](docs/pruebas/PLAN-DE-DATOS-E2E.md). Al correr
anota los errores de consola de la app en `e2e/.generado/errores-de-consola.txt`.

## Supabase en el plan Free: pausa por inactividad

Supabase pausa los proyectos del plan Free con poca actividad durante **7 días**
([documentación oficial](https://supabase.com/docs/guides/platform/free-project-pausing)). Según esa página, unas
pocas peticiones a la base cada día suelen bastar para que no ocurra, y llega un correo de aviso antes de pausar.
Con el proyecto pausado la app no puede iniciar sesión ni leer datos.

Para reactivarlo:

1. Entrar a [supabase.com/dashboard](https://supabase.com/dashboard/organizations).
2. Elegir la organización y luego el proyecto pausado.
3. Pulsar **Resume project** y confirmar. Vuelve con sus datos y configuración.

El plazo para reactivarlo desde el panel es de **1 año** desde la pausa. No conviene contar con las copias de
Supabase en el plan Free (su documentación no es consistente sobre si se pueden descargar): descargue un respaldo
desde Dirección → Respaldos con regularidad, y recuerde que no incluye los archivos adjuntos. Los planes pagos no
se pausan.

## Estructura

Arquitectura por módulos con capas. La decisión y sus razones están en
[ADR-0001](docs/decisiones/ADR-0001-arquitectura.md).

```
src/
  app/                 router, providers, layout con menú lateral
  features/<módulo>/
    components/        vista: componentes React
    hooks/             controlador: estado, React Query, formularios
    services/          acceso a datos y casos de uso (usa src/lib)
    types.ts           tipos del módulo
    index.ts           API pública del módulo
  domain/              reglas de negocio puras, con pruebas
  lib/                 infraestructura: base de datos, Excel, PDF, fechas
  shared/              ui/, hooks/, utils/ reutilizables
```

Módulos: vuelos, horas, mantenimiento, tripulacion, programacion, aerocivil, reportes, configuracion,
direccion y sesion (inicio de sesión, estado de la sesión y pantallas de acceso).

### Reglas de capas

- `components → hooks → services → lib`. Cualquier capa puede usar `domain`.
- Las reglas de negocio viven en `src/domain`: funciones puras, sin React ni E/S, con pruebas.
- Un módulo usa a otro solo a través de su `index.ts` (`@/features/<módulo>`). Dentro del mismo módulo se
  usan rutas relativas.

`npm run lint` hace cumplir automáticamente:

- Los archivos de `components/` no importan `src/lib` ni `services/`.
- Los archivos de `hooks/` no importan `src/lib`: pasan por `services/` del módulo.
- `src/domain` no importa paquetes de React (`react*`, `@tanstack/react-*`, `react-hook-form`) ni nada de
  `src/features`, `src/lib`, `src/app` o `src/shared`.
- Ningún archivo importa el interior de otro módulo (`@/features/<módulo>/...` o rutas relativas hacia
  otro módulo).

## Convenciones

- TypeScript estricto. Alias de importación `@/` → `src/`.
- Nombres del dominio aeronáutico en español (vuelo, tripulante, aeronave, quincena, matrícula…).
- Las horas se guardan en **minutos enteros**.
- Zona horaria **America/Bogota**. Formato de hora **24 h `HH:MM`**.
- Fechas en pantalla como **DD/MM/AAAA** (`fechaParaMostrar`, en `src/shared/utils/fechas.ts`). En la base
  se guardan como `date`.
- Errores de Supabase siempre en español (`src/lib/errores.ts`).
- Sin `alert()` ni `confirm()` del navegador: se usan los diálogos y avisos de `src/shared/ui`.
- Pruebas junto al código: `archivo.test.ts(x)`.

## Documentación

- `docs/decisiones/`: decisiones de arquitectura (ADR):
  - [ADR-0001](docs/decisiones/ADR-0001-arquitectura.md): arquitectura por módulos con capas;
  - [ADR-0002](docs/decisiones/ADR-0002-base-de-datos.md): base de datos en Supabase;
  - [ADR-0003](docs/decisiones/ADR-0003-reglas-horas.md): reglas de tiempos, horas, límites y fatiga;
  - [ADR-0004](docs/decisiones/ADR-0004-reglas-operativas.md): programación, combustible, mantenimiento y
    vencimientos;
  - [ADR-0005](docs/decisiones/ADR-0005-patron-pantallas.md): patrón de pantallas y base visual; también
    aeronaves, datos de la compañía y aeropuertos (Fase 3.2);
  - [ADR-0006](docs/decisiones/ADR-0006-registro-de-vuelo.md): registro de vuelo (Fase 4.1) e historial (4.2);
  - [ADR-0007](docs/decisiones/ADR-0007-panel-y-control-de-horas.md): panel y control de horas (Fase 5.1);
  - [ADR-0008](docs/decisiones/ADR-0008-servicios-y-combustible.md): servicios de mantenimiento y combustible
    (Fase 5.2);
  - [ADR-0009](docs/decisiones/ADR-0009-programacion-de-tripulaciones.md): programación de tripulaciones
    (Fase 6);
  - [ADR-0010](docs/decisiones/ADR-0010-reportes-aerocivil-excel.md): reportes Aerocivil en Excel (Fase 7.1),
    con la guía de la prueba manual.
  - [ADR-0011](docs/decisiones/ADR-0011-reportes-aerocivil-pdf.md): reportes Aerocivil en PDF (Fase 7.2);
  - [ADR-0012](docs/decisiones/ADR-0012-festivos-cartas-y-archivo.md): festivos, cartas y archivo de reportes
    (Fase 7.3), con la guía de la prueba manual;
  - [ADR-0013](docs/decisiones/ADR-0013-estadisticas-exportacion-respaldos-y-limpieza.md): estadísticas, bases de
    datos, respaldos y limpieza (Fase 8.1), con las opciones para restaurar y la guía de la prueba manual.
  - [ADR-0014](docs/decisiones/ADR-0014-importacion-de-excel.md): importación de los Excel anteriores (Fase 8.2),
    con las reglas de cruce, el deshacer y la guía de la prueba manual.
  - [ADR-0015](docs/decisiones/ADR-0015-mejoras-1.md): Mejoras 1 (hora en el encabezado, íconos, aeropuertos
    escritos al registrar un vuelo y «faltan para el próximo servicio»).
  - [ADR-0016](docs/decisiones/ADR-0016-gestion-de-usuarios.md): gestión de usuarios (propuesta, pospuesta).
  - [ADR-0017](docs/decisiones/ADR-0017-paridad-fase-9-2b.md): funciones que faltaban frente al prototipo.
- `supabase/migrations/`: migraciones de la base. Se aplican con la CLI de Supabase; las ya aplicadas no se
  editan.
- `docs/legacy/`: prototipo original (`reportes_vuelo.html`), solo como referencia funcional, e
  [inventario](docs/legacy/INVENTARIO.md) de sus pantallas, reglas y reportes.
- `docs/plantillas/`: plantillas oficiales de Excel y Word.
- `docs/referencia/`: ejemplos de documentos de vuelo.
- `CLAUDE.md`: instrucciones para Claude Code.
