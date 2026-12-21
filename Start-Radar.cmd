@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

where py >nul 2>nul
if %errorlevel%==0 (
  py -3 start_radar.py
  goto :end
)

where python >nul 2>nul
if %errorlevel%==0 (
  python start_radar.py
  goto :end
)

echo [Global Flow Radar] 未检测到 Python 3，请先安装 Python 3 或直接打开离线单文件 HTML。
pause

:end
endlocal
