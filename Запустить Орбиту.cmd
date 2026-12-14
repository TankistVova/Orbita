@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
 echo Установите Node.js 24 с сайта https://nodejs.org/
 pause
 exit /b 1
)
if not exist node_modules\react\package.json (
 echo Установка зависимостей...
 call npm install
 if errorlevel 1 exit /b 1
)
node scripts/build.mjs
if errorlevel 1 exit /b 1
echo Откройте http://127.0.0.1:5173/
node server.mjs --production
pause
