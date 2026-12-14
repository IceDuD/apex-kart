@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
title APEX KART
pushd "%~dp0" || exit /b 1
set "KART_NODE="
for %%I in (node.exe) do set "KART_NODE=%%~$PATH:I"
if defined KART_NODE goto :run
if exist "%ProgramFiles%\nodejs\node.exe" set "KART_NODE=%ProgramFiles%\nodejs\node.exe"
if defined KART_NODE goto :run
echo 未找到 Node.js。正在打开静态网页，局域网联机请先安装 Node.js 22.6 或更高版本。
echo https://nodejs.org/
start "" "index.html"
pause
popd
exit /b 1
:run
"%KART_NODE%" "assets\server.js" --open
if errorlevel 1 pause
popd
