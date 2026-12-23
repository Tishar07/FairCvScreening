@echo off

:: Open a new terminal for Frontend
start "Frontend" cmd /k "cd /d Frontend && npm run dev"

:: Open a new terminal for Backend
start "Backend" cmd /k "cd /d Backend && uvicorn main:app --reload"