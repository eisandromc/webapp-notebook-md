@echo off
REM Inicializa o MData: verifica o Node.js, gera dist\ e sobe o servidor local.
REM Uso: .\start.bat            (porta padrao 4173; ou duplo clique)
REM      set PORT=8080 && .\start.bat
REM      set HOST=0.0.0.0 && .\start.bat   (expoe na rede local)
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Erro: Node.js nao encontrado. Instale o Node.js 20 ou superior: https://nodejs.org
  pause
  exit /b 1
)

for /f %%v in ('node -p "process.versions.node.split('.')[0]"') do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 20 (
  echo Erro: Node.js %NODE_MAJOR% detectado; e necessario o 20 ou superior.
  pause
  exit /b 1
)

echo ==^> Gerando build em dist\...
node scripts\build.mjs
if errorlevel 1 (
  echo Erro ao gerar o build.
  pause
  exit /b 1
)

echo ==^> Iniciando servidor...
node scripts\serve.mjs
endlocal
