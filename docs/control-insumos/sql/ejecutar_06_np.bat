@echo off
REM Control de Insumos - aplica 06_np.sql (columna NP opcional) en formularios_db.
REM Uso: copiar 06_np.sql y este archivo a C:\Temp\control-insumos en SAP_NEW (192.168.1.230)
REM y ejecutar con AD\Administrador. Si la instancia tiene nombre, cambiar SERVIDOR=localhost por SERVIDOR=localhost\NOMBRE.
setlocal
set SERVIDOR=localhost
cd /d "%~dp0"

echo.
echo ===== 06_np =====
sqlcmd -S %SERVIDOR% -E -d formularios_db -I -b -W -s"|" -i 06_np.sql -o 06_np.log
if errorlevel 1 (
    type 06_np.log
    echo.
    echo *** 06_np FALLO: no se cambio nada. Enviar el archivo 06_np.log ***
    goto :fin
)
type 06_np.log
echo.
echo ===== TERMINADO: enviar 06_np.log =====
:fin
pause
