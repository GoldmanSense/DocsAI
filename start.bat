@echo off
echo ================================
echo    DocsAI 启动脚本 (Windows)
echo ================================

echo.
echo [1/2] 启动后端...
start "DocsAI Backend" cmd /k "cd /d %~dp0backend && python -m uvicorn main:app --reload --port 8000"

echo.
echo [2/2] 启动前端...
start "DocsAI Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo 启动完成！
echo 前端地址: http://localhost:3000
echo 后端地址: http://localhost:8000
echo API 文档: http://localhost:8000/docs
echo.
pause
