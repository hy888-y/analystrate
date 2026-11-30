# Starts AnalystRate locally: backend (Flask) + frontend (Vite), then opens the browser.
$root = $PSScriptRoot
Start-Process powershell -ArgumentList '-NoExit', '-Command', "cd '$root\backend'; .\.venv\Scripts\Activate.ps1; python wsgi.py"
Start-Process powershell -ArgumentList '-NoExit', '-Command', "cd '$root\frontend'; npm run dev"
Start-Sleep -Seconds 8
Start-Process 'http://localhost:5173/method'
