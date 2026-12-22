@echo off
setlocal enabledelayedexpansion
title Nasaq
cd /d "%~dp0"

rem ---------- locate the application folder ----------
rem The project root is the folder that contains pyproject.toml. It is normally build\,
rem but this also works if the whole thing was unzipped one level deeper.
set "ROOT="
if exist "%~dp0build\pyproject.toml" set "ROOT=%~dp0build"
if not defined ROOT if exist "%~dp0pyproject.toml" set "ROOT=%~dp0"
if not defined ROOT (
  for /d %%D in ("%~dp0*") do (
    if exist "%%~fD\pyproject.toml" set "ROOT=%%~fD"
  )
)
if not defined ROOT (
  echo.
  echo !! Could not find the application folder ^(the one containing pyproject.toml^).
  echo    Keep start.bat next to the build folder and run it again.
  echo.
  pause
  exit /b 1
)
rem strip a trailing backslash so "%ROOT%\x" never becomes "C:\x"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
set "PORT_API=8000"
set "PORT_WEB=3000"
if not exist "%ROOT%\logs" mkdir "%ROOT%\logs"

echo.
echo ==^> Nasaq: preparing the app in %ROOT%

rem ---------- Python ----------
set "PY="
rem the py launcher is the most reliable way in; the bare "python" can be the Store stub
where py >nul 2>&1 && set "PY=py -3"
if not defined PY (
  where python >nul 2>&1 && set "PY=python"
)
if defined PY (
  %PY% -c "import sys" >nul 2>&1
  if errorlevel 1 set "PY="
)
if not defined PY (
  echo.
  echo !! Python is not installed.
  echo    Install Python 3.10 or newer from https://www.python.org/downloads/
  echo    During setup tick "Add python.exe to PATH", then run this file again.
  echo.
  pause
  exit /b 1
)

set "PYBIN=%ROOT%\.venv\Scripts\python.exe"
if exist "%PYBIN%" (
  "%PYBIN%" -c "import sys" >nul 2>&1
  if errorlevel 1 (
    echo.
    echo ==^> The Python environment from an earlier run is incomplete, rebuilding it
    rmdir /s /q "%ROOT%\.venv"
    set "PYBIN="
  )
)
if not exist "%PYBIN%" (
  echo.
  echo ==^> Creating the Python environment ^(first run only, this takes a minute^)
  cd /d "%ROOT%"
  %PY% -m venv "%ROOT%\.venv"
  if errorlevel 1 (
    echo.
    echo !! Could not create the Python environment.
    echo    Install Python 3.10 or newer from https://www.python.org/downloads/ and run this file again.
    pause
    exit /b 1
  )
)
set "PYBIN=%ROOT%\.venv\Scripts\python.exe"
if not exist "%PYBIN%" (
  echo.
  echo !! The Python environment was created but its python.exe is missing. Delete the folder .venv and run this file again.
  pause
  exit /b 1
)

"%PYBIN%" -c "import textile_color" >nul 2>&1
if errorlevel 1 (
  echo.
  echo ==^> Installing the Python packages ^(first run only, this takes a few minutes^)
  cd /d "%ROOT%"
  "%PYBIN%" -m pip install --quiet --upgrade pip >nul 2>&1
  "%PYBIN%" -m pip install --no-input -e ".[dev,api]" > "%ROOT%\logs\pip.log" 2>&1
  if errorlevel 1 (
    echo     The editable install did not work, installing the dependencies directly instead.
    "%PYBIN%" -m pip install numpy pandas scikit-learn xgboost scipy colour-science fastapi "uvicorn[standard]" python-jose passlib python-multipart joblib pyyaml pytest httpx >> "%ROOT%\logs\pip.log" 2>&1
  )
  cd /d "%ROOT%"
  "%PYBIN%" -c "import textile_color" >nul 2>&1
  if errorlevel 1 (
    echo.
    echo !! The Python packages did not install. The details are in logs\pip.log
    echo    Check your internet connection, then run this file again.
    echo.
    pause
    exit /b 1
  )
)

rem ---------- Node ----------
set "PKG="
where pnpm >nul 2>&1 && set "PKG=pnpm"
if not defined PKG (
  where npm >nul 2>&1 && set "PKG=npm"
)
if not defined PKG (
  echo.
  echo !! Node.js is not installed.
  echo    Install the LTS version from https://nodejs.org/ and run this file again.
  echo.
  pause
  exit /b 1
)
for /f "tokens=1 delims=." %%v in ('node -v 2^>nul') do set "NODEMAJOR=%%v"
set "NODEMAJOR=%NODEMAJOR:v=%"
if defined NODEMAJOR if %NODEMAJOR% LSS 18 (
  echo.
  echo !! Node.js %NODEMAJOR% is too old for this app. Install the LTS version from https://nodejs.org/
  echo    and run this file again.
  echo.
  pause
  exit /b 1
)

if not exist "%ROOT%\frontend" (
  echo.
  echo !! The frontend folder is missing inside %ROOT%.
  pause
  exit /b 1
)
cd /d "%ROOT%\frontend"

if not exist "node_modules\.bin\next.cmd" (
  echo.
  echo ==^> Installing the interface packages with %PKG% ^(first run only, this takes a few minutes^)
  call %PKG% install
  if errorlevel 1 (
    echo.
    echo !! Interface installation failed. Check your internet connection and run this again.
    pause
    exit /b 1
  )
)

if not exist ".next\BUILD_ID" (
  echo.
  echo ==^> Building the interface ^(first run only, this takes a couple of minutes^)
  call %PKG% run build
  if errorlevel 1 (
    echo.
    echo !! The interface build failed. Delete the folder frontend\.next and run this file again.
    pause
    exit /b 1
  )
)

rem ---------- already running? ----------
curl -s -o nul --max-time 2 http://127.0.0.1:%PORT_WEB%/ >nul 2>&1
if not errorlevel 1 (
  echo.
  echo ==^> Nasaq is already running. Opening it in your browser.
  start "" http://localhost:%PORT_WEB%
  timeout /t 3 >nul
  exit /b 0
)

rem ---------- backend ----------
curl -s -o nul --max-time 1 http://127.0.0.1:%PORT_API%/api/health >nul 2>&1
if not errorlevel 1 (
  echo.
  echo ==^> A calculation service is already answering on port %PORT_API%. Reusing it.
  goto :backend_ready
)

echo.
echo ==^> Starting the calculation service
cd /d "%ROOT%"
start "Nasaq backend" /min cmd /c "set DEMO_AUTOLOGIN=1&& "%PYBIN%" -m uvicorn api.main:app --host 127.0.0.1 --port %PORT_API% > "%ROOT%\logs\backend.log" 2>&1"

set "OK="
for /l %%i in (1,1,60) do (
  if not defined OK (
    curl -s -o nul --max-time 1 http://127.0.0.1:%PORT_API%/api/health >nul 2>&1
    if not errorlevel 1 set "OK=1"
    if not defined OK timeout /t 1 >nul
  )
)
if not defined OK (
  echo.
  echo !! The calculation service did not start.
  echo    Port %PORT_API% may be taken by another program. Close it, or read logs\backend.log for the reason.
  pause
  exit /b 1
)
:backend_ready
echo ==^> Calculation service is ready

rem ---------- interface ----------
echo.
echo ==^> Starting the app
cd /d "%ROOT%\frontend"
start "Nasaq app" /min cmd /c "set DEMO_AUTOLOGIN=1&& set NEXT_PUBLIC_BASE_URL=http://localhost:%PORT_WEB%&& call %PKG% start > "%ROOT%\logs\frontend.log" 2>&1"

set "WEB="
for /l %%i in (1,1,90) do (
  if not defined WEB (
    curl -s -o nul --max-time 1 http://localhost:%PORT_WEB%/login >nul 2>&1
    if not errorlevel 1 set "WEB=1"
    if not defined WEB timeout /t 1 >nul
  )
)
if not defined WEB (
  echo.
  echo !! The app did not start. The details are in logs\frontend.log
  pause
  exit /b 1
)

echo.
echo ==^> Nasaq is running at http://localhost:%PORT_WEB%
echo ==^> Sign in with demo@nasaq.app / nasaq-demo-2026, or open http://localhost:%PORT_WEB%/api/auth/demo to go straight in.
echo ==^> Two small windows were opened for the services. Close them, or press any key here, to stop the app.
start "" http://localhost:%PORT_WEB%
pause
