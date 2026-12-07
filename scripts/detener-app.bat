@echo off
rem Detiene Reportes de Vuelo: solo el proceso que escucha en el puerto 4173 (el servidor que
rem abrió iniciar-app.bat). No toca otros node.exe del computador.
chcp 65001 >nul
setlocal EnableExtensions
title Reportes de Vuelo - detener

set "PUERTO=4173"

echo.
echo  Reportes de Vuelo
echo  =================
echo.

call :buscar_procesos
if "%LISTA%"==" " goto :no_estaba

for %%p in (%LISTA%) do call :detener %%p

rem Da unos segundos al sistema para liberar el puerto y comprueba.
ping -n 3 127.0.0.1 >nul
call :buscar_procesos
if "%LISTA%"==" " goto :detenida
echo.
echo  El puerto %PUERTO% sigue ocupado (proceso%LISTA%). La app no se detuvo del todo.
goto :fin

:detenida
echo.
echo  Listo: la app se detuvo.
goto :fin

:no_estaba
echo  La app no estaba corriendo: no había nada que detener.
goto :fin

:fin
echo.
echo  Presione una tecla para cerrar esta ventana.
pause >nul
exit /b 0

rem ---------- Subrutinas ----------

rem Deja en LISTA los procesos (sin repetir) que escuchan en el puerto, separados por espacios.
rem No depende del idioma de Windows: las conexiones que escuchan tienen la dirección remota
rem terminada en :0.
:buscar_procesos
set "LISTA= "
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /R /C:"^ *TCP  *[^ ]*:%PUERTO%  *[^ ]*:0 "') do call :agregar %%p
exit /b 0

:agregar
echo "%LISTA%" | findstr /C:" %~1 " >nul && exit /b 0
set "LISTA=%LISTA%%~1 "
exit /b 0

rem Detiene el proceso %1 solo si es node.exe (el servidor de la app).
:detener
set "IMAGEN="
for /f "tokens=1 delims=," %%n in ('tasklist /FI "PID eq %~1" /FO CSV /NH') do set "IMAGEN=%%~n"
if /i not "%IMAGEN%"=="node.exe" goto :otro_programa
taskkill /PID %~1 /T /F >nul 2>&1
if errorlevel 1 goto :no_se_pudo
echo  Servidor detenido (proceso %~1).
exit /b 0

:otro_programa
echo  El puerto %PUERTO% lo usa otro programa (%IMAGEN%, proceso %~1): no se detiene.
exit /b 0

:no_se_pudo
echo  No se pudo detener el proceso %~1.
exit /b 0
