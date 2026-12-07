@echo off
rem Inicia Reportes de Vuelo con doble clic: compila la app y la sirve en http://localhost:4173/.
rem Con el parametro "red" (lo usa iniciar-app-red-local.bat) tambien la ofrece en la red local.
rem Si la app ya esta corriendo, solo abre el navegador. Para cerrarla: detener-app.bat.
chcp 65001 >nul
setlocal EnableExtensions
title Reportes de Vuelo - iniciar

set "PUERTO=4173"
set "DIRECCION=http://localhost:%PUERTO%/"
set "CURL=%SystemRoot%\System32\curl.exe"
set "MODO_RED="
if /i "%~1"=="red" set "MODO_RED=1"

rem La carpeta del proyecto es la que contiene a esta carpeta scripts.
cd /d "%~dp0.."

echo.
echo  Reportes de Vuelo
echo  =================
echo.

where node >nul 2>&1
if errorlevel 1 goto :sin_node
where npm.cmd >nul 2>&1
if errorlevel 1 goto :sin_node
if not exist "%CURL%" goto :sin_curl
if not exist ".env.local" goto :sin_env
if not exist "node_modules\vite\bin\vite.js" goto :sin_dependencias

call :buscar_servidor
if not defined PID_SERVIDOR goto :compilar
call :nombre_proceso %PID_SERVIDOR%
if /i not "%IMAGEN%"=="node.exe" goto :puerto_ocupado
echo  La app ya está corriendo.
if defined MODO_RED if not defined EN_RED goto :corre_sin_red
goto :abrir

:compilar
echo  Preparando la app. Esto tarda menos de un minuto...
echo.
call npm.cmd run build
if errorlevel 1 goto :fallo_compilacion

echo.
echo  Iniciando el servidor en una ventana minimizada
echo  "Reportes de Vuelo - servidor" (no la cierre mientras use la app)...
rem Es lo mismo que "npm run preview" (vite preview), pero llamando a Vite directamente: npm abre
rem por dentro otro cmd que cambia el titulo de la ventana; asi conserva su nombre.
if defined MODO_RED (
  start "Reportes de Vuelo - servidor" /min node "node_modules\vite\bin\vite.js" preview --port %PUERTO% --strictPort --host
) else (
  start "Reportes de Vuelo - servidor" /min node "node_modules\vite\bin\vite.js" preview --port %PUERTO% --strictPort
)

rem Espera hasta unos 60 segundos a que la app responda.
set /a INTENTOS=0
:esperar
"%CURL%" -s -o nul --max-time 2 "%DIRECCION%"
if not errorlevel 1 goto :abrir
set /a INTENTOS+=1
if %INTENTOS% geq 60 goto :no_responde
ping -n 2 127.0.0.1 >nul
goto :esperar

:abrir
echo.
echo  Abriendo %DIRECCION% en el navegador...
start "" "%DIRECCION%"
if defined MODO_RED goto :mostrar_red
echo.
echo  Para cerrar la app use "Detener Reportes de Vuelo".
echo  Esta ventana se cierra sola en unos segundos.
ping -n 6 127.0.0.1 >nul
exit /b 0

:mostrar_red
echo.
echo  Para abrirla desde el iPad o el iPhone, conectados a la misma wifi, escriba en Safari:
for /f "tokens=2 delims=:" %%i in ('ipconfig ^| findstr /C:"IPv4"') do for /f "tokens=1" %%j in ("%%i") do echo      http://%%j:%PUERTO%/
echo  Si aparece más de una dirección, use la que empieza por 192.168. o por 10.
echo.
echo  - La primera vez, Windows puede pedir permiso en el Firewall: marque "Redes privadas" y permita el acceso.
echo  - La wifi debe estar configurada en Windows como red privada.
echo  - Por esa dirección (sin https) el navegador no deja subir documentos, archivar reportes
echo    ni crear respaldos: eso hágalo desde este computador.
echo.
echo  Para cerrar la app use "Detener Reportes de Vuelo".
echo.
echo  Presione una tecla para cerrar esta ventana (la app sigue funcionando).
pause >nul
exit /b 0

:corre_sin_red
echo  Pero se inició sin la red local: el iPad y el iPhone no pueden abrirla.
echo  Ciérrela con "Detener Reportes de Vuelo" y vuelva a abrir este acceso.
goto :esperar_tecla

rem ---------- Mensajes de error ----------

:sin_node
echo  No se encontró Node.js (node y npm) en este computador.
echo  Instálelo desde https://nodejs.org (versión LTS) y vuelva a intentarlo.
goto :esperar_tecla

:sin_curl
echo  No se encontró %CURL%, que se usa para saber cuándo la app está lista.
echo  Viene con Windows 10 y 11: avise a quien da soporte al computador.
goto :esperar_tecla

:sin_env
echo  Falta el archivo .env.local con la conexión a la base de datos, en la carpeta:
echo      %CD%
echo  Sin ese archivo la app no puede conectarse. Avise a quien administra la base de datos.
goto :esperar_tecla

:sin_dependencias
echo  Faltan las librerías del proyecto (carpeta node_modules).
echo  Abra una consola en la carpeta %CD% y ejecute: npm install
goto :esperar_tecla

:puerto_ocupado
echo  El puerto %PUERTO% lo está usando otro programa (%IMAGEN%, proceso %PID_SERVIDOR%).
echo  Ciérrelo y vuelva a intentarlo.
goto :esperar_tecla

:fallo_compilacion
echo.
echo  La compilación de la app falló. Revise los mensajes de arriba.
goto :esperar_tecla

:no_responde
echo.
echo  La app no respondió en 60 segundos.
echo  Si en la barra de tareas está la ventana "Reportes de Vuelo - servidor", ábrala para ver el error.
echo  Para ver el error en una consola: en la carpeta %CD% ejecute npm run preview
goto :esperar_tecla

:esperar_tecla
echo.
echo  Presione una tecla para cerrar esta ventana.
pause >nul
exit /b 1

rem ---------- Subrutinas ----------

rem Busca el proceso que escucha en el puerto. Deja PID_SERVIDOR y, si escucha en todas
rem las direcciones (red local), EN_RED. No depende del idioma de Windows: las conexiones
rem que escuchan tienen la dirección remota terminada en :0.
:buscar_servidor
set "PID_SERVIDOR="
set "EN_RED="
for /f "tokens=2,5" %%a in ('netstat -ano ^| findstr /R /C:"^ *TCP  *[^ ]*:%PUERTO%  *[^ ]*:0 "') do (
  set "PID_SERVIDOR=%%b"
  if "%%a"=="0.0.0.0:%PUERTO%" set "EN_RED=1"
  if "%%a"=="[::]:%PUERTO%" set "EN_RED=1"
)
exit /b 0

rem Deja en IMAGEN el nombre del programa del proceso %1 (por ejemplo, node.exe).
:nombre_proceso
set "IMAGEN="
for /f "tokens=1 delims=," %%n in ('tasklist /FI "PID eq %~1" /FO CSV /NH') do set "IMAGEN=%%~n"
exit /b 0
