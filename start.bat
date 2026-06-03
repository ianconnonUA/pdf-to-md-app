@echo off
title PDF a Markdown - Cargando...
color 0A
clear

echo =====================================================================
echo                PDF A MARKDOWN - CONVERSOR PREMIUM
echo =====================================================================
echo.
echo Iniciando el entorno local... Por favor espera.
echo.

:: 1. Verificar si Python está instalado
python --version >nul 2>&1
if %errorlevel% neq 0 (
    color 0C
    echo [ERROR] Python no esta instalado o no se encuentra en el PATH.
    echo Por favor instala Python 3.9 o superior y agregalo al PATH.
    echo Descargalo de: https://www.python.org/
    echo.
    pause
    exit /b
)

:: 2. Crear entorno virtual si no existe
if not exist .venv (
    echo [1/3] Creando entorno virtual .venv...
    python -m venv .venv
    if %errorlevel% neq 0 (
        color 0C
        echo [ERROR] No se pudo crear el entorno virtual.
        pause
        exit /b
      )
)

:: 3. Instalar/Actualizar dependencias de Python
echo [2/3] Verificando e instalando dependencias de Python...
.\.venv\Scripts\python -m pip install --upgrade pip >nul 2>&1
.\.venv\Scripts\pip install -r requirements.txt
if %errorlevel% neq 0 (
    color 0C
    echo [ERROR] Error al instalar las dependencias de Python.
    pause
    exit /b
)

:: 4. Verificar si el Frontend está compilado
if not exist backend\static\index.html (
    echo.
    echo [ATENCION] No se encontro el frontend compilado.
    echo Intentando compilar el frontend React...
    
    :: Verificar si Node.js / NPM está disponible
    npm --version >nul 2>&1
    if %errorlevel% neq 0 (
        color 0E
        echo [ADVERTENCIA] Node.js/NPM no esta instalado en este sistema.
        echo No se puede compilar el frontend de forma automatica.
        echo Por favor instala Node.js (https://nodejs.org/^) o compila manualmente.
        echo.
        pause
        exit /b
    )
    
    echo [3/3] Instalando dependencias de Node.js y compilando frontend...
    cd frontend
    call npm install
    call npm run build
    cd ..
)

echo.
echo =====================================================================
echo   [EXITO] ¡Todo listo! Iniciando servidor de PDF a Markdown...
echo   La aplicacion se abrira en tu navegador predeterminado.
echo   Para cerrar el programa, cierra esta ventana de consola.
echo =====================================================================
echo.

:: 5. Iniciar servidor FastAPI (esto abrira el navegador automáticamente)
.\.venv\Scripts\python backend/main.py

pause
