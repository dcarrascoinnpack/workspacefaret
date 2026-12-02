@echo off
REM Control de Insumos - ejecuta 00, 01, 02, 03 y 05 en formularios_db, en orden; se detiene ante el primer error.
REM Uso: copiar esta carpeta a C:\Temp\control-insumos en SAP_NEW (192.168.1.230) y ejecutar con AD\Administrador.
REM Si la instancia tiene nombre, cambiar SERVIDOR=localhost por SERVIDOR=localhost\NOMBRE.
setlocal
set SERVIDOR=localhost
cd /d "%~dp0"

for %%S in (00_respaldo 01_validacion_previa 02_crear_tablas 03_verificacion 05_permisos) do (
    echo.
    echo ===== %%S =====
    sqlcmd -S %SERVIDOR% -E -d formularios_db -I -b -W -s"|" -i %%S.sql -o %%S.log
    if errorlevel 1 (
        type %%S.log
        echo.
        echo *** %%S FALLO: no se sigue. Enviar los archivos .log de esta carpeta. ***
        goto :fin
    )
    type %%S.log
    echo.
    echo Revisar la salida de %%S. Si hay ERROR, YA EXISTE o AVISO, cerrar esta ventana y no seguir.
    pause
)
echo.
echo ===== TERMINADO: enviar los 5 archivos .log =====
:fin
pause
