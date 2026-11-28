@echo off
setlocal
cd /d "%~dp0api"
echo BioCultivo: iniciando FlightPHP en http://127.0.0.1:8000
echo Asegurate de que MySQL este iniciado en XAMPP.
where php >nul 2>nul
if not errorlevel 1 goto php_en_path
if not exist "C:\xampp\php\php.exe" (
    echo No se encontro PHP. Instala PHP o configura C:\xampp\php en PATH.
    pause
    exit /b 1
)
"C:\xampp\php\php.exe" -S 127.0.0.1:8000 index.php
goto finalizar

:php_en_path
php -S 127.0.0.1:8000 index.php

:finalizar
pause
