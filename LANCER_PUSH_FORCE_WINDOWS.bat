@echo off
setlocal
cd /d "%~dp0"

echo ============================================================
echo  PUSH FORCE GITHUB - LANCEUR WINDOWS SANS CRASH
echo ============================================================
echo.

set "BASH_EXE="
where bash >nul 2>nul
if %errorlevel%==0 set "BASH_EXE=bash"

if "%BASH_EXE%"=="" if exist "C:\Program Files\Git\bin\bash.exe" set "BASH_EXE=C:\Program Files\Git\bin\bash.exe"
if "%BASH_EXE%"=="" if exist "C:\Program Files (x86)\Git\bin\bash.exe" set "BASH_EXE=C:\Program Files (x86)\Git\bin\bash.exe"

if "%BASH_EXE%"=="" (
  echo ERREUR : Git Bash est introuvable.
  echo Installe Git for Windows : https://git-scm.com/download/win
  echo.
  pause
  exit /b 1
)

"%BASH_EXE%" "%~dp0push_force_github_SANS_CRASH.sh"

echo.
echo La fenetre reste ouverte pour que tu voies l'erreur si besoin.
pause
