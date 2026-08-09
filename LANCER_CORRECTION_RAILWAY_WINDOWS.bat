@echo off
chcp 65001 >nul
where bash >nul 2>nul
if errorlevel 1 (
  echo Git Bash n'est pas trouve. Installe Git for Windows puis relance.
  pause
  exit /b 1
)
bash PUSH_CORRECTION_RAILWAY_GITHUB.sh
pause
