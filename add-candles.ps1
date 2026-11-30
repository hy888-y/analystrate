# Adds daily open/high/low to the stored prices so the stock chart shows real candlesticks.
# Close prices and every score stay exactly the same (no compute needed). Takes about 5-10 minutes.
$root = $PSScriptRoot
Set-Location "$root\backend"
. .\.venv\Scripts\Activate.ps1
Write-Host "Stopping the running backend (python wsgi.py) so the database is free..." -ForegroundColor Cyan
Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like "*wsgi.py*" -and $_.Name -like "python*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Write-Host "Downloading open/high/low from Yahoo Finance..." -ForegroundColor Cyan
python -m flask --app wsgi fetch-ohlc
Write-Host "Starting the backend again in a new window..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend'; .\.venv\Scripts\Activate.ps1; python wsgi.py"
Write-Host ""
Write-Host "Done. Refresh the stock page in your browser to see the candles." -ForegroundColor Green
Read-Host "Press Enter to close"
