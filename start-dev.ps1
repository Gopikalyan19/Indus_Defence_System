# Starts the DSLM backend (FastAPI on port 8000) and the web app (Next.js on port 3000), each in its own window.
#   .\start-dev.ps1          use the model configured in backend/.env
#   .\start-dev.ps1 -Mock    answer from the synthetic dataset instead (for demos while the model is offline)
param([switch]$Mock)

$root = $PSScriptRoot
$python = Join-Path $root ".venv\Scripts\python.exe"
$web = Join-Path $root "seam-landing"

if (-not (Test-Path $python)) {
    Write-Error "Python environment not found at $python. Create .venv and install backend\requirements.txt first."
    exit 1
}
if (-not (Test-Path (Join-Path $web "node_modules"))) {
    Write-Host "Installing web app packages..."
    Push-Location $web
    npm install
    Pop-Location
}

# Stop anything still holding the ports from an earlier run, including orphaned backend workers,
# so the new backend reads the current backend\.env instead of an old copy answering on port 8000.
$owners = @(foreach ($port in 3000, 8000) {
    Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | ForEach-Object { $_.OwningProcess }
})
$running = Get-CimInstance Win32_Process -Filter "Name='python.exe'"
$running | Where-Object { $_.CommandLine -like "*uvicorn*app.main*" -or $owners -contains $_.ParentProcessId } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
$owners | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 1

# A single space counts as "not configured" in the backend, so it falls back to the dataset mock.
# (An empty string would delete the variable in PowerShell and the value from .env would be used.)
$mockEnv = if ($Mock) { '$env:DSLM_API_KEY = " "; $env:DSLM_API_URL = " "; ' } else { "" }

Start-Process powershell -ArgumentList "-NoExit", "-Command", "$mockEnv Set-Location '$root'; & '$python' -m uvicorn app.main:app --app-dir backend --port 8000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$web'; npm run dev"

$mode = if ($Mock) { "mock answers" } else { "model from backend\.env" }
Write-Host "Backend: http://localhost:8000 ($mode)"
Write-Host "App:     http://localhost:3000"
