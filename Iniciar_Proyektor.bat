@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul 2>&1
title Proyektor_FeViva v4.0.2 - Tabernaculo Fe Viva
color 1E

cd /d "%~dp0"
set "APP_DIR=%~dp0"
set "PORT=3000"
set "APP_URL=http://localhost:%PORT%"

cls
echo.
echo   ==========================================================================
echo     ____  ____   _____   _______ _  _______ ____  ____
echo    ^|  _ \^|  _ \ / _ \ \ / / ____^| ^|/ /_   _/ __ \^|  _ \
echo    ^| ^|_^) ^| ^|_^) ^| ^| ^| \ V /^|  _^| ^| ' /  ^| ^|^| ^|  ^| ^| ^|_^) ^|
echo    ^|  __/^|  _ ^<^| ^|_^| ^|^| ^|^| ^|___^| . \  ^| ^|^| ^|__^| ^|  _ ^<
echo    ^|_^|   ^|_^| \_\\___/ ^|^|_^|^|_____^|_^|\_\ ^|_^| \____/^|_^| \_\   FE VIVA v4.0.2
echo.
echo          Tabernaculo Fe Viva  ^|  Consola de Proyeccion en Vivo
echo   ==========================================================================
echo.

:: 1. Detectar Node.js (primero runtime portable, luego sistema)
set "NODE_EXE="
set "NPM_CMD="

if exist "%APP_DIR%runtime\node.exe" (
    set "NODE_EXE=%APP_DIR%runtime\node.exe"
    if exist "%APP_DIR%runtime\npm.cmd" set "NPM_CMD=%APP_DIR%runtime\npm.cmd"
    set "PATH=%APP_DIR%runtime;%PATH%"
)

if not defined NODE_EXE (
    for /f "delims=" %%I in ('where node 2^>nul') do (
        if not defined NODE_EXE set "NODE_EXE=%%I"
    )
)

if not defined NODE_EXE (
    if exist "%ProgramFiles%\nodejs\node.exe" (
        set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
        set "PATH=%ProgramFiles%\nodejs;%PATH%"
    ) else if exist "%LocalAppData%\Programs\nodejs\node.exe" (
        set "NODE_EXE=%LocalAppData%\Programs\nodejs\node.exe"
        set "PATH=%LocalAppData%\Programs\nodejs;%PATH%"
    )
)

:: 2. Si falta Node.js, intentar instalacion automatica con script de complementos
if not defined NODE_EXE (
    echo [INFO] Node.js no detectado en este equipo.
    if exist "%APP_DIR%scripts\install-deps.ps1" (
        echo [INFO] Ejecutando instalador automatico de complementos...
        powershell -NoProfile -ExecutionPolicy Bypass -File "%APP_DIR%scripts\install-deps.ps1" -AppDir "%APP_DIR%."
        if exist "%APP_DIR%runtime\node.exe" (
            set "NODE_EXE=%APP_DIR%runtime\node.exe"
            set "PATH=%APP_DIR%runtime;%PATH%"
        ) else (
            for /f "delims=" %%I in ('where node 2^>nul') do (
                if not defined NODE_EXE set "NODE_EXE=%%I"
            )
            if not defined NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" (
                set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
                set "PATH=%ProgramFiles%\nodejs;%PATH%"
            )
        )
    )
)

if not defined NODE_EXE (
    echo.
    echo [ERROR] No se pudo localizar ni instalar Node.js automaticamente.
    echo         Instale Node.js LTS desde https://nodejs.org y vuelva a abrir este lanzador.
    echo.
    pause
    exit /b 1
)

for /f "delims=" %%V in ('"!NODE_EXE!" -v 2^>nul') do set "NODE_VER=%%V"
echo [OK] Runtime Node.js listo: !NODE_VER!

:: 3. Verificar si dist\index.html existe (si viene precompilado no requiere npm ni internet)
if not exist "%APP_DIR%dist\index.html" (
    echo [INFO] Compilacion local ^(dist\index.html^) no encontrada. Preparando aplicacion...

    if not defined NPM_CMD (
        for /f "delims=" %%N in ('where npm.cmd 2^>nul') do (
            if not defined NPM_CMD set "NPM_CMD=%%N"
        )
    )
    if not defined NPM_CMD if exist "%ProgramFiles%\nodejs\npm.cmd" (
        set "NPM_CMD=%ProgramFiles%\nodejs\npm.cmd"
    )
    if not defined NPM_CMD if exist "%LocalAppData%\Programs\nodejs\npm.cmd" (
        set "NPM_CMD=%LocalAppData%\Programs\nodejs\npm.cmd"
    )

    if not defined NPM_CMD (
        echo.
        echo [ERROR] No se encontro npm.cmd para compilar dist\index.html.
        echo         Instale Node.js LTS o use el instalador precompilado Proyektor_FeViva_Setup_4.0.2.exe.
        echo.
        pause
        exit /b 1
    )

    if not exist "%APP_DIR%node_modules\.bin\vite.cmd" (
        if exist "%APP_DIR%package-lock.json" (
            echo [INFO] Instalando dependencias reproducibles con npm ci...
            call "!NPM_CMD!" ci --no-audit --no-fund
        ) else (
            echo [INFO] Instalando dependencias limpias con npm install...
            call "!NPM_CMD!" install --no-audit --no-fund
        )
        if errorlevel 1 (
            echo.
            echo [ERROR] Fallo la instalacion de dependencias npm ^(posible conflicto de lockfile o falta de red^).
            echo         Si actualizo desde una version previa, borre las carpetas "node_modules" y el archivo
            echo         "package-lock.json", y vuelva a ejecutar Iniciar_Proyektor.bat.
            echo.
            pause
            exit /b 1
        )
    )

    echo [INFO] Compilando Proyektor_FeViva v4.0.2...
    call "!NPM_CMD!" run build
    if errorlevel 1 (
        echo.
        echo [ERROR] Fallo la compilacion de produccion ^(npm run build^). Revise los mensajes anteriores.
        echo.
        pause
        exit /b 1
    )
    if not exist "%APP_DIR%dist\index.html" (
        echo.
        echo [ERROR] La compilacion finalizo pero no se genero dist\index.html.
        echo.
        pause
        exit /b 1
    )
) else (
    echo [OK] Paquete precompilado ^(dist\index.html^) detectado. Inicio directo sin npm.
)

:: 4. Verificar si ya existe una instancia escuchando en el puerto 3000
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri '%APP_URL%/api/health' -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if %errorlevel%==0 (
    echo [OK] Proyektor_FeViva ya se encuentra activo en %APP_URL%.
    echo [INFO] Abriendo navegador...
    start "" "%APP_URL%"
    timeout /t 3 /nobreak >nul
    exit /b 0
)

:: 5. Abrir navegador automaticamente apenas responda el servidor local
echo [INFO] Iniciando servidor local en %APP_URL% ...
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for ($i=0; $i -lt 30; $i++) { Start-Sleep -Milliseconds 500; try { $r = Invoke-WebRequest -UseBasicParsing -Uri '%APP_URL%/api/health' -TimeoutSec 1; if ($r.StatusCode -eq 200) { Start-Process '%APP_URL%'; break } } catch {} }"

:: 6. Mantener activo el servidor de produccion
"!NODE_EXE!" "%APP_DIR%server-prod.mjs"
set "EXIT_CODE=%errorlevel%"

if not "%EXIT_CODE%"=="0" (
    echo.
    echo [AVISO] El servidor finalizo con codigo %EXIT_CODE%.
    pause
)

endlocal
exit /b %EXIT_CODE%
