# Prueba manual completa · Reportes de Vuelo

Guion para revisar a mano lo que la prueba automática no puede juzgar: que los Excel y PDF se vean
como las plantillas, el diseño en PC, iPad e iPhone, la claridad de los textos y el recorrido de un
mes completo.

Marca cada paso con ✅ si sale como dice «Esperado» o con ❌ si no, y escribe en «Notas» lo que veas.
La misma lista está en **PRUEBA-MANUAL-COMPLETA.xlsx**, por si prefieres llenarla en Excel.

## Antes de empezar

1. En VS Code, abre la consola (menú Terminal → Nueva terminal) y escribe:

   ```powershell
   npm.cmd run dev
   ```

2. Abre en el navegador la dirección que aparece en «Local» (normalmente http://localhost:5173).
3. Ten a mano las tres cuentas de prueba: **prueba.piloto**, **prueba.director** y **prueba.admin**
   (@example.com).
4. No cambies ni borres los datos de prueba de siempre: los tripulantes PRUEBA (Piloto, Copiloto,
   Operador), las aeronaves HK900 y HK901 y el aeropuerto SKAR. Lo que crees para esta prueba ponle
   «PRUEBA Manual» en el nombre.
5. No hagas esta prueba mientras corre la prueba automática (`npm.cmd run e2e`). Esa prueba usa
   marzo de 2031: no registres nada en ese mes.

### Abrir la aplicación en el iPad o el iPhone

1. El PC y el iPad (o iPhone) deben estar en la **misma red WiFi**.
2. En la consola de VS Code, detén el servidor si está corriendo (Ctrl + C) y escribe:

   ```powershell
   npm.cmd run dev -- --host
   ```

3. La consola muestra una línea «Network» con una dirección como http://192.168.x.x:5173. Escríbela
   en Safari, en el iPad o el iPhone.
4. Si Windows pregunta si permite el acceso de Node.js a la red, permítelo **solo en redes privadas**.
5. Si no carga, revisa que los dos equipos estén en la misma WiFi.

## Pasos

### 1. Inicio de sesión y acceso

Usa las tres cuentas de prueba (piloto, director y administrador).

- [ ] Abre la aplicación sin haber iniciado sesión.
  - Esperado: Aparece la pantalla para entrar (correo y contraseña).
  - Notas:

- [ ] Entra con una contraseña equivocada.
  - Esperado: Sale «Correo o contraseña incorrectos.» y no entra.
  - Notas:

- [ ] Deja el correo y la contraseña vacíos y pulsa «Entrar».
  - Esperado: Salen los avisos «Escribe un correo válido.» y «Escribe tu contraseña.»
  - Notas:

- [ ] Entra como piloto.
  - Esperado: El menú muestra: Vuelo, Mis vuelos, Mi programación, Horas, Mantenimiento y Mis Datos. No muestra Historial, Dirección ni Configuración.
  - Notas:

- [ ] Como piloto, escribe en la barra de direcciones …/direccion y pulsa Enter.
  - Esperado: Sale «No tienes acceso».
  - Notas:

- [ ] Pulsa «Cerrar sesión».
  - Esperado: Vuelve a la pantalla para entrar.
  - Notas:

- [ ] Entra como director.
  - Esperado: El menú muestra: Vuelo, Horas, Mantenimiento, Historial y Dirección. No muestra Configuración. En Dirección no aparecen Respaldos ni Limpieza.
  - Notas:

- [ ] Entra como administrador.
  - Esperado: Ve todo lo del director, además de Configuración, y en Dirección ve Respaldos y Limpieza.
  - Notas:

- [ ] Lee los textos de la pantalla de entrada y de «No tienes acceso».
  - Esperado: Se entienden sin explicación. (Anota cualquier palabra confusa.)
  - Notas:

### 2. Reloj

- [ ] Mira el reloj del encabezado.
  - Esperado: La hora COL es la misma del celular. La hora UTC es la hora COL más 5 horas.
  - Notas:

- [ ] Espera un minuto.
  - Esperado: El reloj avanza solo, sin recargar la página.
  - Notas:

### 3. Tablero de tripulación (Dirección → Tablero de operaciones)

Crea un tripulante cuyo nombre empiece por «PRUEBA Manual». Al final puedes borrarlo o dejarlo (son datos de prueba).

- [ ] Crea el tripulante con cargo Piloto, documento y correo.
  - Esperado: Queda en la lista del tablero.
  - Notas:

- [ ] Agrégale una licencia; luego edítala y bórrala.
  - Esperado: Cada cambio se ve enseguida y sale un aviso de confirmación.
  - Notas:

- [ ] Agrega un certificado médico vigente (de hoy, 12 meses).
  - Esperado: Se ve en verde.
  - Notas:

- [ ] Agrega un certificado que venza en menos de 2 meses.
  - Esperado: Se ve en ámbar, con «vence en 2 meses o menos».
  - Notas:

- [ ] Agrega un certificado ya vencido.
  - Esperado: Se ve en rojo, con «vencido». El tablero cuenta 1 en rojo y 1 en ámbar.
  - Notas:

- [ ] Adjunta un PDF a un certificado y ábrelo.
  - Esperado: El PDF se abre. Al quitarlo, desaparece.
  - Notas:

- **NO APLICA** · Intenta adjuntar un archivo que no sea PDF (por ejemplo, un .txt).
  - Esperado: Sale un aviso que lo rechaza.
  - Notas: La compañía trabaja solo digital.

- [ ] Desactiva el tripulante.
  - Esperado: Aparece como «Inactivo».
  - Notas:

- [ ] Entra como piloto y abre «Mis Datos».
  - Esperado: Ve sus datos, licencias y certificados sin poder cambiarlos.
  - Notas:

### 4. Aeronaves y mantenimiento (Mantenimiento)

Usa una matrícula de prueba que no esté en la flota (por ejemplo HK903). No cambies HK900 ni HK901.

- [ ] Como administrador, crea la aeronave con horas en formato H:MM (por ejemplo 1250:30).
  - Esperado: Se guarda. Si escribes 1250:75, sale un error.
  - Notas:

- [ ] Mira el estado de la aeronave.
  - Esperado: Dice cuántas horas «faltan» para el próximo servicio y el color corresponde (verde, ámbar o rojo).
  - Notas:

- [ ] Registra un servicio y adjunta un PDF.
  - Esperado: El contador «Desde el último servicio» vuelve a 0:00 y el PDF se puede abrir.
  - Notas:

- [ ] Haz un ajuste manual del contador.
  - Esperado: Queda en el historial de servicios y el contador cambia.
  - Notas:

- [ ] En el iPhone, en «Editar aeronave», toca las horas de «Horas iniciales», escribe 1250, toca los minutos, escribe 30 y sal del campo. Revisa también «Registrar servicio».
  - Esperado: Es una sola casilla con los dos puntos fijos. Al tocar una parte se selecciona lo que había, sale el teclado de números y queda 1250:30.
  - Notas:

- [ ] Filtra el historial de servicios por tipo.
  - Esperado: Solo se ven los del tipo elegido.
  - Notas:

- [ ] Entra como piloto a Mantenimiento.
  - Esperado: Ve la flota pero no puede crear, editar ni borrar.
  - Notas:

- [ ] Entra como director.
  - Esperado: Puede registrar servicios, pero no crear ni borrar aeronaves.
  - Notas:

### 5. Aeropuertos (Dirección → Aeropuertos)

Para crear, usa un código de prueba que empiece por QQ (no existe en la OACI), por ejemplo QQMA. No cambies SKAR.

- [ ] Crea un aeropuerto con un código inválido (por ejemplo QQ1).
  - Esperado: Sale un error y no se guarda.
  - Notas:

- [ ] Créalo con un código válido y una descripción.
  - Esperado: Aparece en la lista y se puede buscar.
  - Notas:

- [ ] Desactívalo y vuelve a activarlo.
  - Esperado: Su estado cambia cada vez.
  - Notas:

- [ ] Registra un vuelo hacia un código que no esté en la lista.
  - Esperado: Ese aeropuerto aparece solo en la lista, con «Sin descripción».
  - Notas:

### 6. Registrar vuelo (Vuelo)

Usa los tripulantes PRUEBA y la aeronave HK900.

- [ ] Llena encendido 08:00 y apagado 13:00.
  - Esperado: El tiempo total (5:00) se calcula mientras escribes.
  - Notas:

- [ ] Haz un vuelo que cruce la medianoche (por ejemplo, 23:30 a 01:00).
  - Esperado: El tiempo total es 1:30, no un número negativo.
  - Notas:

- [ ] Pon más tiempo visual + instrumentos que tiempo de vuelo.
  - Esperado: Sale un error y no deja guardar.
  - Notas:

- [ ] En el iPhone, en «Registrar vuelo», toca las horas de «Hora encendido» y escribe 1000. En «Tiempo visual» escribe 1, toca los minutos y escribe 15.
  - Esperado: Quedan 10:00 (al segundo número pasa solo a los minutos) y 01:15. El teclado sigue abierto y es de números.
  - Notas:

- [ ] En el iPhone, borra los minutos de una hora y borra una vez más; copia 13:30 y pégalo en cualquiera de las dos partes; luego prueba 25 en las horas y 75 en los minutos.
  - Esperado: Al borrar con los minutos vacíos vuelve a las horas sin seleccionarlas, y cada borrado quita un solo número. Lo pegado queda 13 : 30. Salen «La hora va de 00 a 23» y «Los minutos van de 00 a 59».
  - Notas:

- [ ] Llena el combustible en libras y en galones.
  - Esperado: El remanente se muestra en libras y galones y la cuenta es correcta.
  - Notas:

- [ ] Adjunta la hoja de vuelo en PDF.
  - Esperado: Se guarda con el vuelo y se puede abrir desde el detalle.
  - Notas:

- [ ] Registra un vuelo de un tripulante que ese día tiene LIBRE o VACACIONES.
  - Esperado: Sale un aviso antes de guardar. Puedes guardar o cancelar.
  - Notas:

- [ ] Registra vuelos que lleven al tripulante a más del 50 % de un límite (día 9 h, quincena 50 h, mes 90 h…).
  - Esperado: Sale una nota en ámbar.
  - Notas:

- [ ] Intenta un vuelo que supere el 100 % de un límite.
  - Esperado: Sale una ventana roja que explica el límite. Si cancelas, no se guarda.
  - Notas:

- [ ] Abre Dirección → Programación del mes del vuelo.
  - Esperado: El piloto y el copiloto tienen VUELO ese día.
  - Notas:

- [ ] Como piloto, registra un vuelo.
  - Esperado: El piloto aparece fijo (es él mismo).
  - Notas:

### 7. Historial y Mis vuelos

- [ ] Como director, abre Historial y filtra un mes.
  - Esperado: Los totales (número de vuelos, tiempo total y tiempo de vuelo) cuadran con los vuelos de la lista.
  - Notas:

- [ ] Abre un vuelo.
  - Esperado: El detalle muestra todos los datos y los documentos adjuntos.
  - Notas:

- [ ] Edita el vuelo y guarda.
  - Esperado: El cambio se ve en el detalle y en los totales.
  - Notas:

- [ ] Elimina un vuelo de prueba.
  - Esperado: Pide confirmación y desaparece de la lista.
  - Notas:

- [ ] Como piloto, abre Mis vuelos.
  - Esperado: Solo ve sus vuelos y no puede editar ni eliminar. No hay «Exportar a Excel»: el texto de arriba dice que su bitácora está en «Horas».
  - Notas:

### 8. Horas y Control de horas

- [ ] Abre Horas para un tripulante y una fecha con vuelos.
  - Esperado: Día, quincena, mes, trimestre y año cuadran con los vuelos registrados.
  - Notas:

- [ ] Mira un tripulante cerca de un límite.
  - Esperado: El color (ámbar o rojo) y el porcentaje son correctos.
  - Notas:

- [ ] Abre Dirección → Control de horas.
  - Esperado: Cada tripulante muestra las mismas horas que en Horas.
  - Notas:

- [ ] Como piloto, abre Horas.
  - Esperado: Solo ve sus propias horas.
  - Notas:

### 9. Programación (Dirección → Programación)

- [ ] Pinta días (VUELO, LIBRE, VACACIONES…) a un tripulante y guarda.
  - Esperado: Al recargar la página siguen pintados.
  - Notas:

- [ ] Mira los domingos y festivos.
  - Esperado: Se ven en rojo.
  - Notas:

- [ ] Arma un mes que cumpla la regla de descanso.
  - Esperado: Sale «✔ Cumple el descanso» con los días y periodos.
  - Notas:

- [ ] Arma un mes que no la cumpla (pocos días libres).
  - Esperado: Sale «✖ No cumple el descanso» y explica qué falta.
  - Notas:

- [ ] Usa la propuesta automática.
  - Esperado: Pide confirmación, todos cumplen el descanso y se conservan las VACACIONES.
  - Notas:

- [ ] En la hoja Cumplida, cambia un día.
  - Esperado: El día se marca con «!» y se cuenta como cambio. «Restablecer» lo devuelve.
  - Notas:

- [ ] Como piloto, abre Mi programación.
  - Esperado: Ve la programada y la cumplida sin poder cambiarlas.
  - Notas:

### 10. Reportes Aerocivil (Dirección → Aerocivil → Reportes)

Lo más importante de esta guía: abre cada archivo junto a su plantilla de docs/plantillas y compáralos.

- [ ] Elige un mes con vuelos y mira la vista previa.
  - Esperado: Vuelos, horas por piloto y programación cumplida coinciden con lo registrado.
  - Notas:

- [ ] Descarga el Excel de control de vuelos y ábrelo junto a la plantilla.
  - Esperado: Mismas hojas, columnas, encabezados, fuentes, bordes, logos y totales. Los datos están en su lugar.
  - Notas:

- [ ] Descarga el Excel de horas de pilotos y compáralo.
  - Esperado: Igual que la plantilla. Las horas diarias, quincenales y mensuales cuadran.
  - Notas:

- [ ] Descarga el Excel de programación (programada y cumplida) y compáralo.
  - Esperado: Igual que la plantilla. Domingos y festivos en rojo; los cambios de la cumplida se distinguen.
  - Notas:

- [ ] Descarga el PDF de control de vuelos.
  - Esperado: Página A3 horizontal, legible, sin columnas cortadas, igual que la plantilla.
  - Notas:

- [ ] Descarga los PDF de horas y de programación cumplida.
  - Esperado: Página carta horizontal, legible, sin cortes.
  - Notas:

- **NO APLICA** · Imprime una página de cada PDF (o mira la vista de impresión).
  - Esperado: Sale completa en la hoja, sin márgenes raros.
  - Notas: La compañía trabaja solo digital.

- [ ] Mira «Archivo de reportes».
  - Esperado: Los tres PDF quedan archivados en el mes y se pueden volver a descargar.
  - Notas:

### 11. Cartas

- [ ] Dirección → Certificaciones: genera la certificación de un piloto para un mes.
  - Esperado: Membrete de la compañía, destinatario, documento y licencia del piloto. Solo las horas por aeronave (tiempo total). El nombre del piloto lleva «Capt.».
  - Notas:

- [ ] Cambia el destinatario (varias líneas) y genera otra vez.
  - Esperado: Cada línea sale en su propio renglón.
  - Notas:

- [ ] Mira «Certificaciones archivadas».
  - Esperado: La certificación queda archivada en el mes.
  - Notas:

- [ ] Como piloto, abre «Mis Datos», elige el periodo y pulsa «Generar certificado de horas».
  - Esperado: Se descarga la misma carta del director (mismas horas, firma y pie), con «A quien corresponda» por defecto y, en letra pequeña al pie, «Generado a solicitud del tripulante.». No hay dónde elegir otro tripulante.
  - Notas:

- [ ] Compárala con la que genera el director para ese piloto y periodo.
  - Esperado: Dicen lo mismo; la del director no tiene la línea de solicitud.
  - Notas:

- [ ] Como piloto, en «Mis Datos», mira «Mis certificados generados».
  - Esperado: Aparecen solo los que generó ese piloto (no los de la Dirección ni los de otros), por mes, con la fecha en que se expidió y el periodo. «Ver» lo abre en una pestaña nueva y «Descargar» lo baja con su nombre.
  - Notas:

- [ ] Como director, mira «Certificaciones archivadas».
  - Esperado: La del piloto aparece con «Generada por el tripulante»; las del director no.
  - Notas:

- [ ] Aerocivil → Reportes: descarga la carta de estadística del mes.
  - Esperado: Membrete, destinatario y cifras del mes correctas; se ve bien en A4.
  - Notas:

### 12. Estadísticas y Bases de datos

- [ ] Aerocivil → Estadísticas: elige un mes.
  - Esperado: Vuelos, tiempos, visual/instrumentos y combustible cuadran con el mes. Hay tablas por aeronave, tipo de vuelo y tripulante.
  - Notas:

- [ ] Aerocivil → Bases de datos: recorre las pestañas.
  - Esperado: Cada tabla muestra sus filas y el número en la pestaña.
  - Notas:

- [ ] Pulsa «Exportar a Excel» y abre el archivo.
  - Esperado: Hay una hoja por tabla y los datos se leen bien.
  - Notas:

### 13. Respaldos y Limpieza (solo administrador)

- [ ] Dirección → Respaldos: escribe una nota y pulsa «Descargar respaldo».
  - Esperado: Se descarga un archivo .json y aparece en «Respaldos guardados».
  - Notas:

- [ ] Descarga ese respaldo desde la lista y luego bórralo.
  - Esperado: Se descarga; al borrarlo pide confirmación y desaparece.
  - Notas:

- [ ] Dirección → Limpieza: espera a que cargue.
  - Esperado: Dice «No hay archivos huérfanos.» o muestra la lista. No borres nada si no estás seguro.
  - Notas:

### 14. Importación de Excel (solo administrador)

Hazla con un archivo de ejemplo y deshazla al final.

- [ ] Aerocivil → Importar Excel: sube un archivo que no sea Excel.
  - Esperado: Sale «No se pudo leer el archivo».
  - Notas:

- [ ] Sube un Excel de control de vuelos de ejemplo.
  - Esperado: Muestra cuántas filas se cargarán y pregunta qué hacer con los tripulantes que no existen.
  - Notas:

- [ ] Cárgalo.
  - Esperado: Sale el resumen de lo importado y los vuelos aparecen en Historial.
  - Notas:

- [ ] Pulsa «Deshacer».
  - Esperado: Los vuelos importados desaparecen.
  - Notas:

### 15. Diseño en PC, iPad y iPhone

Revisa cada pantalla principal en los tres equipos (cómo abrirla en iPad o iPhone: ver arriba).

- [ ] PC: recorre todas las pantallas.
  - Esperado: Nada se ve cortado, montado ni desalineado.
  - Notas:

- [ ] iPad (vertical y horizontal): recorre las pantallas.
  - Esperado: Se ve ordenado. Las tablas anchas se desplazan dentro de su recuadro.
  - Notas:

- [ ] iPhone: abre el menú con el botón «Menú» y navega.
  - Esperado: El menú se abre y se cierra al elegir una opción.
  - Notas:

- [ ] iPhone: registra un vuelo completo.
  - Esperado: Los campos y botones se pueden tocar sin hacer zoom y el teclado no tapa lo importante.
  - Notas:

- [ ] iPhone: abre Programación y Reportes.
  - Esperado: Se pueden usar (con desplazamiento lateral dentro de la tabla, no de toda la página).
  - Notas:

- [ ] Revisa los colores de alerta (verde, ámbar, rojo).
  - Esperado: Se distinguen bien, también con el brillo bajo.
  - Notas:

### 16. Flujo completo de un mes típico

Con los datos de prueba (tripulantes PRUEBA y HK900/HK901), en un mes de prueba. Es el recorrido real de cada mes.

- [ ] Programa el mes (propuesta automática y ajustes).
  - Esperado: Todos cumplen el descanso.
  - Notas:

- [ ] Registra 5 o 6 vuelos en días distintos, uno de ellos cruzando la medianoche.
  - Esperado: Cada vuelo marca VUELO en la programación.
  - Notas:

- [ ] Revisa Horas y Control de horas.
  - Esperado: Las horas cuadran con los vuelos.
  - Notas:

- [ ] Ajusta la programación cumplida (un día cambiado).
  - Esperado: El cambio queda marcado con «!».
  - Notas:

- [ ] Genera los 3 Excel y los 3 PDF del mes.
  - Esperado: Todo cuadra entre sí y con la plantilla.
  - Notas:

- [ ] Genera una certificación y la carta de estadística.
  - Esperado: Las cifras coinciden con los reportes.
  - Notas:

- [ ] Haz un respaldo al terminar.
  - Esperado: Queda guardado en el servidor.
  - Notas:

### 17. Claridad de los textos

- [ ] Lee los mensajes de error y de confirmación que viste en la prueba.
  - Esperado: Dicen qué pasó y qué hacer, en palabras sencillas.
  - Notas:

- [ ] Lee los títulos y botones.
  - Esperado: Usan los términos de la compañía y de la Aerocivil. Anota los que cambiarías.
  - Notas:

### 18. Funciones de paridad (Fase 9.2b)

- [ ] Como director, abre Dirección → Tablero de operaciones.
  - Esperado: Arriba salen los indicadores del mes (vuelos, tiempo total, tiempo de vuelo, tripulantes en ámbar/rojo y aeronaves con servicio próximo/vencido) y las alertas de horas.
  - Notas:

- [ ] En los indicadores, cambia el mes a uno con vuelos.
  - Esperado: Las cifras de vuelos y tiempos coinciden con las del Historial de ese mes.
  - Notas:

- [ ] En «Alertas de horas», toca el nombre de alguien (si hay alertas).
  - Esperado: Abre su panel de Horas a la fecha de hoy y los límites coinciden. Sin alertas, dice que nadie llega al 50 %.
  - Notas:

- [ ] En Control de horas, baja a «Horas por aeronave» y cambia el periodo.
  - Esperado: La flota suma cada vuelo una vez; la tabla por piloto cuenta a piloto y copiloto.
  - Notas:

- [ ] En Historial, filtra por mes y aeronave y toca «Exportar a Excel».
  - Esperado: El Excel trae solo esos vuelos, con los tiempos como HH:MM que se pueden sumar.
  - Notas:

- [ ] Abre Dirección → Documentos y usa los filtros de mes, aeronave, tripulante y tipo.
  - Esperado: Salen los documentos de vuelos, mantenimiento y certificados que cumplen los filtros.
  - Notas:

- [ ] En Documentos, toca «Ver» y «Descargar» en uno.
  - Esperado: Ver abre el archivo en otra pestaña y Descargar lo guarda con su nombre. No hay forma de borrar desde aquí.
  - Notas:

- [ ] Entra como piloto.
  - Esperado: No tiene Dirección ni Documentos. En «Mis vuelos» ya no hay «Exportar a Excel» (desde la Fase 9.3a la bitácora está en «Horas», paso 19).
  - Notas:

- [ ] iPad o iPhone: revisa el Tablero y Documentos.
  - Esperado: Se pueden usar (las tablas se desplazan de lado dentro de su recuadro).
  - Notas:

### 19. Bitácora de horas de pilotos (Fase 9.3a)

Solo cuando la migración de la bitácora esté aplicada en la base. Reglas en ADR-0019.

- [ ] Como director, abre Mantenimiento y edita una aeronave de prueba (HK900).
  - Esperado: Hay campos Marca, Clase (Bimo/Mono), Tipo, Motor (por ejemplo PT6A) y H.P. Los H.P. solo aceptan un número entero. Al guardar y volver a abrir, se ven los datos.
  - Notas:

- [ ] Abre la ficha de PRUEBA Piloto (Dirección → Tablero de operaciones → su nombre).
  - Esperado: Sale la tarjeta «Horas de la última bitácora» con «Fecha de la última bitácora» y 12 campos HH:MM en el orden del formato: Simulador, Escuela (Doble comando día, Solo, Noche, Instrum. sim.), Copiloto (Día, Noche, Instrum.), Autónomo (Día, Noche, Instrum.) y Tiempo total. En un operador no sale.
  - Notas:

- [ ] Escribe la fecha de la última bitácora y algunas horas (por ejemplo Autónomo · Día 100:00 y Tiempo total 120:00, tal como aparece en la bitácora en papel) y guarda.
  - Esperado: «Horas de la última bitácora guardadas.» y al recargar siguen ahí. Una hora mal escrita (10:75) no deja guardar.
  - Notas:

- [ ] Abre Horas, elige a PRUEBA Piloto y un mes con vuelos suyos después de la fecha de la última bitácora.
  - Esperado: Debajo del panel de horas sale «Bitácora de horas» con una tabla igual al Excel: encabezado de dos filas (FECHA · CARACTERÍSTICAS DEL AVIÓN: Marca, Clase, Tipo, Matrícula, Marca motor, H.P. · ETAPAS · OBSERVACIONES · SIMULADOR: Entrenador · ESCUELA DE ENTRENAMIENTO: Doble com. día, Solo, Noche, Instrum. sim · COPILOTO y AUTÓNOMO: Día, Noche, Instrum · TIEMPO TOTAL), bordes de planilla, un renglón por fecha y aeronave con las etapas encadenadas (SKAR - SKBO - SKAR) y las horas en su columna (Copiloto o Autónomo, según su papel en cada vuelo). El tiempo total del renglón es la suma de sus casillas. En iPhone/iPad la tabla se desplaza de lado dentro de su recuadro.
  - Notas:

- [ ] Revisa un renglón con un solo vuelo que tenga «Tipo de vuelo» escogido (por ejemplo Ferry), uno con dos
      vuelos del mismo día y aeronave con tipos distintos (por ejemplo Comercial y Traslado) y uno con un
      vuelo sin tipo.
  - Esperado: OBSERVACIONES muestra el tipo del vuelo; con dos vuelos, los dos tipos sin repetir, en el
    orden en que se volaron, separados por « / » (ej. «Comercial / Traslado»); el vuelo sin tipo no agrega
    nada, y si ninguno de los vuelos del renglón tiene tipo, OBSERVACIONES = «-». Un texto largo (varios
    tipos) pasa a dos líneas en pantalla y en el Excel (igual que Etapas). El renglón de Simulador sigue
    diciendo «Simulador».
  - Notas:

- [ ] Registra un vuelo con «Tipo de vuelo» = Entrenamiento (encendido 17:20, apagado 18:50, instrumentos
      00:20) y, el mismo día y en la misma aeronave, un vuelo normal (por ejemplo Ferry). Mira la bitácora
      del piloto y luego la del copiloto.
  - Esperado: Las horas del vuelo de entrenamiento van en ESCUELA DE ENTRENAMIENTO, sea piloto o copiloto:
    Doble com. día 00:20, Noche 00:50, Instrum. sim 00:20; Solo vacío; nada en Copiloto ni Autónomo por ese
    vuelo. El vuelo normal sigue en su columna (Autónomo o Copiloto). El tiempo total del renglón suma los
    dos y OBSERVACIONES dice «Ferry / Entrenamiento». En el Excel, igual. En el panel de Horas, control de
    horas, alertas y fatiga el vuelo de entrenamiento cuenta como siempre.
  - Notas:

- [ ] Revisa un vuelo con encendido 17:20, apagado 18:50 e instrumentos 00:20 (tiempo total 01:30).
  - Esperado: Noche 00:50, Instrum. 00:20 y Día 00:20 (las horas salen del tiempo total, de encendido a apagado).
  - Notas:

- [ ] Revisa un vuelo con encendido 05:10 y apagado 06:40, sin instrumentos.
  - Esperado: Noche 00:50 y Día 00:40.
  - Notas:

- [ ] Revisa un vuelo con encendido 19:00, apagado 20:00 e instrumentos 00:30.
  - Esperado: Noche 01:00; Día e Instrum. vacíos (la noche se descuenta primero de Día y luego de Instrum.).
  - Notas:

- [ ] Mira las filas del final de la tabla.
  - Esperado: TOTAL = suma de la hoja; TOTAL ANTERIOR = horas de la última bitácora + vuelos y simulador después de su fecha y antes del mes; GRAN TOTAL = la suma de los dos, columna por columna, con 00:00 donde no hay horas. Son los mismos valores que la hoja del Excel.
  - Notas:

- [ ] Toca «Descargar bitácora (Excel)» y abre el archivo.
  - Esperado: Se llama BITACORA_HORAS_PRUEBA_Piloto_<mes>.xlsx, la hoja lleva el nombre y el mes, tiene el formato de la compañía, las fechas en DD/MM/AAAA y los tiempos en HH:MM. El motor sale en MARCA MOTOR. La vista previa de impresión muestra arriba «Bitácora de horas — PRUEBA Piloto — <mes>».
  - Notas:

- [ ] Elige «Rango de fechas» con más de 11 renglones (si hay datos).
  - Esperado: La tabla muestra «Hoja 1 de N» con 11 renglones y sus totales; «Siguiente» y «Anterior» cambian de hoja. En la hoja 2, TOTAL ANTERIOR es el GRAN TOTAL de la hoja 1. El Excel trae las mismas hojas con los mismos totales.
  - Notas:

- [ ] Si hay un vuelo importado sin hora de encendido o de apagado, o con instrumentos mayores que el tiempo total, en el periodo.
  - Esperado: Sale «Vuelos por verificar» con su fecha, aeronave, ruta y el motivo; el enlace abre el vuelo para corregirlo. Ese vuelo no se suma en la bitácora hasta corregirlo.
  - Notas:

- [ ] Entra como piloto y abre Horas (también en el iPhone).
  - Esperado: Lo primero es su «Bitácora de horas», con «Descargar bitácora (Excel)» arriba de la tabla, sin tener que bajar; el panel de horas va debajo. Ve y descarga solo su bitácora (mes o rango de fechas), sin selector de tripulante. En Mis Datos ve sus horas de la última bitácora sin poder cambiarlas.
  - Notas:

- [ ] Como piloto, en Horas elige «Rango de fechas» desde el día siguiente a la fecha de su última bitácora y descarga el Excel.
  - Esperado: En la primera hoja, la fila TOTAL ANTERIOR trae exactamente las horas de su última bitácora en cada columna (simulador, escuela, copiloto, autónomo y tiempo total), en formato de horas (por ejemplo 1275:00).
  - Notas:

- [ ] Entra con un piloto que no tenga horas de la última bitácora y abre Horas.
  - Esperado: Sale «No hay horas de la última bitácora registradas; pídele al director de operaciones que las ingrese.» y el TOTAL ANTERIOR parte de 00:00.
  - Notas:

#### Simulador

- [ ] Como director, abre Vuelo y baja hasta «Simulador». Toca «Reportar simulador».
  - Esperado: Sale el formulario con Tripulante (solo pilotos y copilotos), Fecha de la sesión, Tiempo de simulador (HH:MM), Descripción (va en Etapas, opcional) (ayuda «Ej.: Simulador IFR estático», hasta 100 caracteres) y Certificado del simulador (obligatorio).
  - Notas:

- [ ] Toca «Guardar sesión» sin llenar nada.
  - Esperado: No guarda y dice qué falta, también «Adjunta el certificado de la sesión (PDF, JPG o PNG).»
  - Notas:

- [ ] Reporta una sesión de PRUEBA Piloto (por ejemplo «Simulador IFR estático», 02:00) con un PDF de certificado.
  - Esperado: «Sesión de simulador registrada.» y sale en la lista «Sesiones de simulador» con su botón «Ver».
  - Notas:

- [ ] Reporta otra sesión sin escribir nada en Descripción (deja el campo vacío).
  - Esperado: Guarda sin error (el campo es opcional); en su renglón de la bitácora, Etapas queda en «-».
  - Notas:

- [ ] Toca «Ver», luego «Editar» (cambia el tiempo) y guarda.
  - Esperado: Abre el certificado; el cambio queda guardado y el certificado se conserva si no eliges otro.
  - Notas:

- [ ] Abre Horas → bitácora de PRUEBA Piloto en el mes de las sesiones.
  - Esperado: Cada sesión tiene su propio renglón: fecha, «-» en Marca, Clase, Tipo, Matrícula, Marca motor y H.P.; «Simulador» en Observaciones, siempre; en Etapas, la descripción escrita («Simulador IFR estático») o «-» en la sesión sin descripción; el tiempo en Simulador · Entrenador. Escuela, Copiloto, Autónomo y Tiempo total en blanco (no suma). La columna Etapas es más ancha que las otras y una descripción larga pasa a dos líneas. En el Excel, igual (Etapas con ajuste de texto).
  - Notas:

- [ ] Revisa el panel de horas, Control de horas y las alertas de ese piloto.
  - Esperado: El simulador no cambia nada ahí (solo cuenta en la bitácora).
  - Notas:

- [ ] Abre Dirección → Documentos y filtra por tipo «Simulador».
  - Esperado: El certificado de la sesión con descripción muestra esa descripción (ej. «Simulador IFR estático»); el de la sesión sin descripción muestra «Simulador».
  - Notas:

- [ ] Entra como piloto, abre Vuelo → «Reportar simulador».
  - Esperado: El tripulante es él mismo y no se puede cambiar. En la lista ve solo sus sesiones y no tiene «Editar» ni «Eliminar».
  - Notas:

- [ ] Como director, elimina la sesión de prueba (si Darío lo pide; los datos de prueba se conservan).
  - Esperado: Pide confirmación y la borra con su certificado.
  - Notas:

### 20. Referencia horaria de los vuelos: COL o UTC (Fase 9.3a)

Solo cuando la migración de la bitácora esté aplicada en la base. Reglas en ADR-0020.

- [ ] Abre Vuelo (registrar).
  - Esperado: «Horas reportadas en» no tiene nada escogido («(Elige)») y las horas no muestran COL ni UTC.
  - Notas:

- [ ] Llena el vuelo sin escoger la referencia y toca «Guardar reporte».
  - Esperado: No guarda y muestra «Escoge si las horas son locales (COL) o UTC».
  - Notas:

- [ ] Pon un destino fuera de Colombia (por ejemplo KMIA).
  - Esperado: No cambia nada solo: la referencia sigue sin escoger y no sale ningún texto sobre UTC.
  - Notas:

- [ ] Escoge «UTC (Z)» y registra un vuelo de prueba (HK900, encendido 23:20, apagado 01:10, despegue 23:30 y aterrizaje 01:00).
  - Esperado: Cada hora muestra «UTC». Se guarda con la fecha que escribiste (no la cambia) y las horas tal como las escribiste. Después de guardar, el formulario vuelve a quedar sin escoger.
  - Notas:

- [ ] Abre ese vuelo en el Historial.
  - Esperado: El detalle dice «Horas reportadas en: UTC (Z)» y cada hora lleva «UTC» (por ejemplo «23:30 UTC»).
  - Notas:

- [ ] Edita ese vuelo y cambia solo el número de hoja.
  - Esperado: La referencia sigue en UTC al abrir y al guardar.
  - Notas:

- [ ] En el Historial, mira un día con un vuelo COL y uno UTC.
  - Esperado: Dentro del día se ordenan por la hora en Colombia (12:00 UTC = 07:00 COL va después de uno de las 08:00 COL, porque la lista muestra primero lo más reciente).
  - Notas:

- [ ] Exporta el Historial a Excel y Reportes → «Bases de datos».
  - Esperado: Después de «Aterrizaje» hay una columna «Referencia» con COL o UTC en cada vuelo.
  - Notas:

- [ ] Genera el reporte de control de vuelos de la Aerocivil del mes de ese vuelo.
  - Esperado: Las horas salen tal como se reportaron, sin convertir y sin ninguna nota de UTC en Observaciones. Solo el orden de los vuelos del día sigue la hora Colombia.
  - Notas:

- [ ] Abre Horas → bitácora del piloto de ese vuelo.
  - Esperado: 23:20–01:10 UTC es 18:20–20:10 en Colombia: Noche 01:50 y Día vacío, igual que si se hubiera reportado en COL.
  - Notas:

- [ ] Abre un vuelo viejo (registrado antes de este cambio) o uno importado.
  - Esperado: Sale como «Hora local Colombia (COL)».
  - Notas:

### 21. Vuelos externos (Fase 9.3b)

Solo cuando la migración de vuelos externos (`20261214120000_vuelos_externos.sql`) esté aplicada en la base.
Reglas en ADR-0021.

- [ ] Como director, abre Vuelo y baja hasta «Vuelos externos». Toca «Registrar vuelo externo».
  - Esperado: Sale el formulario con Tripulante, Fecha del vuelo, Compañía u operador, Cargo en ese vuelo (Copiloto, Autónomo (piloto al mando), Entrenamiento), Marca, Clase, Tipo, Matrícula, Motor (opcional), H.P. (opcional), Origen (OACI), Destino (OACI), Horas reportadas en (sin escoger), Hora encendido, Hora apagado, Tiempo instrumentos y Soporte del vuelo (opcional).
  - Notas:

- [ ] Toca «Guardar vuelo externo» sin llenar nada.
  - Esperado: No guarda y dice qué falta: también «Escribe la compañía u operador del vuelo.», «Escoge tu cargo en ese vuelo.» y «Escoge si las horas son locales (COL) o UTC».
  - Notas:

- [ ] Registra un vuelo externo de PRUEBA Piloto: compañía «Aerotaxi de prueba», Autónomo, Cessna Mono C208, matrícula N123AB, SKBO → SKRG, COL, encendido 08:00, apagado 09:30, instrumentos 00:20, con un PDF de soporte.
  - Esperado: Mientras llenas, sale «Tiempo total: 01:30». «Vuelo externo registrado.» y sale en «Vuelos externos registrados» con su botón «Ver».
  - Notas:

- [ ] Registra otro el mismo día que un vuelo de la compañía de PRUEBA Piloto, como Copiloto, en UTC 23:00–00:30, sin soporte.
  - Esperado: Se guarda; en la lista dice «Sin soporte».
  - Notas:

- [ ] Abre Horas → bitácora de PRUEBA Piloto en ese mes.
  - Esperado: Cada vuelo externo tiene su propio renglón (no se une con el vuelo de la compañía del mismo día) y va en orden por hora Colombia. Avión = lo escrito a mano; Etapas «SKBO - SKRG»; Observaciones «Vuelo externo – Aerotaxi de prueba». El de 08:00–09:30 COL: Autónomo Día 01:10, Instrum 00:20, Tiempo total 01:30. El de 23:00–00:30 UTC (18:00–19:30 en Colombia): Copiloto Noche 01:30. En el Excel, igual.
  - Notas:

- [ ] Corrige uno y ponle cargo «Entrenamiento».
  - Esperado: «Vuelo externo corregido.» y en la bitácora sus horas pasan a Escuela de entrenamiento.
  - Notas:

- [ ] Revisa el panel de horas de PRUEBA Piloto, Control de horas y las alertas.
  - Esperado: Las horas de los vuelos externos suman en día, quincena, mes y año. En «Tiempo por aeronave» sale «N123AB (externo)».
  - Notas:

- [ ] Registra un vuelo de la compañía de PRUEBA Piloto el mismo día que un vuelo externo.
  - Esperado: El aviso de límites (si sale) cuenta también las horas del vuelo externo.
  - Notas:

- [ ] Revisa Historial, Mis vuelos, Control de horas → tiempo de la flota, Reportes Aerocivil, Estadísticas, Bases de datos, cartas y certificados de horas de ese mes.
  - Esperado: Los vuelos externos no salen en ninguno (son solo de la bitácora y de las horas del piloto).
  - Notas:

- [ ] Abre Dirección → Documentos y filtra por tipo «Vuelo externo».
  - Esperado: Sale el soporte, con «N123AB (externo)» en Aeronave y «Aerotaxi de prueba: SKBO → SKRG» en el detalle.
  - Notas:

- [ ] Entra como piloto y abre Vuelo → «Registrar vuelo externo».
  - Esperado: El tripulante es él mismo y no se puede cambiar. En la lista ve solo sus vuelos externos y no tiene «Corregir» ni «Eliminar».
  - Notas:

- [ ] Como director, elimina un vuelo externo de prueba (si Darío lo pide; los datos de prueba se conservan).
  - Esperado: Pide confirmación y lo borra con su soporte; desaparece de la bitácora y de las horas.
  - Notas:

### 22. Firma del Director de operaciones (Fase 9.3c)

Solo cuando la migración de la firma (`20261219120000_firma_del_director.sql`) esté aplicada en la base y la app
corra desde la rama `fase-9.3c-firma-director` (o desde `main` cuando se una). Reglas en ADR-0022. Usa la firma de
verdad solo si quieres: para probar sirve cualquier garabato en tinta oscura sobre papel blanco.

- [ ] Como admin, abre Configuración.
  - Esperado: Ves los datos de la compañía; «Nombre del Director de Operaciones» se ve pero no se puede escribir (dice que lo cambia el director). No hay sección de firma.
  - Notas:

- [ ] Como director, abre Configuración.
  - Esperado: Ves solo «Firma del Director de operaciones»: tu nombre, «Todavía no has subido tu firma.» y el botón para elegir la imagen. No ves los datos de la compañía.
  - Notas:

- [ ] Escribe tu nombre y toca «Guardar nombre».
  - Esperado: «Nombre guardado.»
  - Notas:

- [ ] Elige un archivo que no sea PNG ni JPG (por ejemplo un PDF), y luego una imagen de más de 2 MB.
  - Esperado: No la acepta y dice por qué.
  - Notas:

- [ ] Elige una foto o escaneo de la firma (PNG o JPG).
  - Esperado: Sale la vista previa sobre un fondo de cuadros: el fondo blanco ya es transparente y los márgenes están recortados.
  - Notas:

- [ ] Toca «Guardar firma» y escribe una contraseña equivocada.
  - Esperado: «Contraseña incorrecta» y no se guarda.
  - Notas:

- [ ] Escribe tu contraseña correcta.
  - Esperado: «Firma guardada.» y dice «Firma cargada el …».
  - Notas:

- [ ] Abre Dirección → Aerocivil → Reportes como **admin**.
  - Esperado: No sale ninguna casilla «Incluir mi firma»; descarga todo sin firma, como antes.
  - Notas:

- [ ] Como director, en Reportes, mira cada documento.
  - Esperado: Hay casilla «Incluir mi firma» en Horas de pilotos, Programación cumplida, Programación programada y la Carta de estadística; no en el Control de vuelos.
  - Notas:

- [ ] Marca «Incluir mi firma» en Horas de pilotos y descarga el Excel. Primero con una contraseña equivocada.
  - Esperado: «Contraseña incorrecta» y no descarga nada. Con la correcta, descarga el Excel con tu firma sobre la línea y tu nombre debajo, en la hoja del mes.
  - Notas:

- [ ] Descarga también el PDF de Horas, la Programación cumplida (Excel y PDF), la programada y la carta de estadística, con la casilla marcada.
  - Esperado: Cada uno con la firma sobre la línea y el nombre debajo. Sin la casilla, salen como antes. Al descargar un PDF firmado el aviso dice «… con tu firma. En el archivo quedó la versión sin firma.»
  - Notas:

- [ ] Baja a «Archivo de reportes» (en la misma página) y abre el PDF de Horas y la carta de estadística del mes que firmaste.
  - Esperado: Los PDF del archivo salen **sin** la firma (solo con la línea, como antes). La versión firmada solo quedó en tu equipo y en Documentos firmados.
  - Notas:

- [ ] Abre Dirección → Certificaciones y genera una certificación con «Incluir mi firma».
  - Esperado: Pide la contraseña y el PDF sale con la firma sobre la línea y el nombre debajo.
  - Notas:

- [ ] Abre Dirección → Documentos firmados.
  - Esperado: Sale cada documento que firmaste: tipo, formato, para quién (Aerocivil o el piloto), periodo, archivo, fecha y hora y quién firmó. No se puede cambiar ni borrar nada.
  - Notas:

- [ ] Entra como piloto y abre Mis Datos.
  - Esperado: Sigue el certificado sin firma de siempre y además «Certificado firmado por el Director de operaciones» con «Solicitar certificado firmado».
  - Notas:

- [ ] Pide dos certificados firmados del mismo mes: uno con motivo «para el banco» y otro sin motivo.
  - Esperado: «Solicitud enviada al Director de operaciones.» y salen en la tabla como «Pendiente».
  - Notas:

- [ ] Como director, abre Dirección.
  - Esperado: En «Solicitudes de certificado» sale el número de pendientes.
  - Notas:

- [ ] Rechaza una sin escribir motivo y luego con el motivo «periodo equivocado».
  - Esperado: Sin motivo no deja. Con motivo: «Solicitud de … rechazada.»
  - Notas:

- [ ] Aprueba la otra con tu contraseña.
  - Esperado: «Certificado de … firmado y entregado.» y queda «Aprobada». Sale también en Documentos firmados y en Certificaciones («Firmada a solicitud del tripulante»).
  - Notas:

- [ ] Vuelve como piloto a Mis Datos.
  - Esperado: La rechazada dice el motivo; la aprobada tiene «Descargar» y el PDF trae la firma del director. En «Mis certificados» sale «firmada por el Director de operaciones».
  - Notas:

- [ ] (Opcional, si existe otro usuario director) Con tu firma cargada, entra con el otro usuario director.
  - Esperado: En Reportes la casilla «Incluir mi firma» sale deshabilitada con «La firma cargada pertenece a otro usuario». En Configuración lo avisa y no deja reemplazar ni eliminar la firma. En Solicitudes no deja aprobar (sí rechazar).
  - Notas:

- [ ] Como director, en Configuración, reemplaza la firma (otra imagen) y luego elimínala.
  - Esperado: Las dos cosas piden la contraseña. Sin firma, la casilla «Incluir mi firma» sale deshabilitada con «Sube tu firma en Configuración» y en Solicitudes no deja aprobar.
  - Notas:

## Al terminar

Pasa a Duvan o a Claude los pasos con ❌ y sus notas (con captura de pantalla si se puede). Los
errores que encuentra la prueba automática quedan en **HALLAZGOS.md**, en esta misma carpeta.
