# Deploy the new design + candlestick prices to the live site.
# Steps: tests -> commit + push to GitHub (Render rebuilds the site) -> copy the local database to Neon.
# Scores are NOT recomputed: the live site gets exactly the numbers you see locally.
$ErrorActionPreference = "Continue"
$root = $PSScriptRoot
$py = Join-Path $root "backend\.venv\Scripts\python.exe"
function Step($msg) { Write-Host "`n==== $msg ====" -ForegroundColor Cyan }
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "STOPPED: $what failed. Nothing after this step was done." -ForegroundColor Red; Read-Host "Press Enter to close"; exit 1 } }

Set-Location (Join-Path $root "backend")
Step "1/3 Running tests"
& $py -m pytest -q
Check "Tests"

Step "2/3 Committing and pushing code to GitHub (Render will rebuild the site)"
Set-Location $root
if (Test-Path ".git\index.lock") { Write-Host "STOPPED: .git\index.lock exists. Close VS Code / other git tools and delete that file, then run again." -ForegroundColor Red; Read-Host "Press Enter to close"; exit 1 }
git add -u
git add ADD-CANDLES.bat add-candles.ps1 start-website.ps1 DEPLOY.bat deploy.ps1
git commit -m "New design: top navigation, dashboard home, plain-language modules, call trust/risk breakdown, TradingView-style candlestick chart (OHLC stored for drawing only)"
if ($LASTEXITCODE -ne 0) { Write-Host "(nothing new to commit, continuing)" -ForegroundColor Yellow }
git push origin main
Check "git push"

Step "3/3 Copying the local database (scores + candle prices) to the live database (Neon)"
$sec = Read-Host "Paste your Neon connection string (postgresql://...) and press Enter" -AsSecureString
$neon = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
Set-Location (Join-Path $root "backend")
& $py -m flask --app wsgi copy-db $neon
Check "copy-db"

Write-Host "`nDONE. Render needs ~5-10 min to rebuild. Then open https://analystrate.onrender.com" -ForegroundColor Green
Read-Host "Press Enter to close"
