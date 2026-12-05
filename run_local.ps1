<#
HawkFlow local launcher for Windows PowerShell.

  .\run_local.ps1 setup   create .venv, install backend + frontend dependencies, create .env
  .\run_local.ps1 dev     API on http://localhost:8000 (new window) + UI on http://localhost:5173
  .\run_local.ps1 prod    build the UI, serve API + UI together on http://127.0.0.1:8000
  .\run_local.ps1 test    backend pytest + frontend vitest

If PowerShell refuses to run scripts, run once (current window only):
  Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
#>
param([ValidateSet("setup", "dev", "prod", "test")][string]$Command = "dev")

$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
$Venv = Join-Path $Root ".venv"
$VenvPython = Join-Path $Venv "Scripts\python.exe"
$Backend = Join-Path $Root "backend"
$Frontend = Join-Path $Root "frontend"
$Port = if ($env:PORT) { $env:PORT } else { "8000" }

function Find-Python {
    foreach ($cand in @(@("py", "-3"), @("python"), @("python3"))) {
        $exe = $cand[0]
        if (Get-Command $exe -ErrorAction SilentlyContinue) {
            $extra = @($cand | Select-Object -Skip 1)
            $ver = & $exe @extra -c "import sys; print('%d.%d' % sys.version_info[:2])" 2>$null
            if ($LASTEXITCODE -eq 0 -and [version]$ver -ge [version]"3.11") { return , $cand }
        }
    }
    throw "Python 3.11 or newer was not found. Install it from https://www.python.org/downloads/ (tick 'Add python.exe to PATH')."
}

function Assert-Venv {
    if (-not (Test-Path $VenvPython)) { throw "No virtual environment yet. Run: .\run_local.ps1 setup" }
}

function Assert-Npm {
    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
        throw "npm was not found. Install Node.js 18+ from https://nodejs.org/ and open a new terminal."
    }
}

function Invoke-Checked([string]$Exe, [string[]]$Arguments) {
    & $Exe @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Command failed ($LASTEXITCODE): $Exe $($Arguments -join ' ')" }
}

switch ($Command) {
    "setup" {
        $py = Find-Python
        Write-Host "Creating virtual environment in $Venv ..."
        $pyArgs = @($py | Select-Object -Skip 1) + @("-m", "venv", $Venv)
        Invoke-Checked $py[0] $pyArgs
        Invoke-Checked $VenvPython @("-m", "pip", "install", "--upgrade", "pip")
        Invoke-Checked $VenvPython @("-m", "pip", "install", "-r", (Join-Path $Backend "requirements.txt"),
            "-r", (Join-Path $Backend "requirements-dev.txt"))
        Assert-Npm
        Push-Location $Frontend
        try { Invoke-Checked "npm" @("ci") } finally { Pop-Location }
        $envFile = Join-Path $Root ".env"
        if (-not (Test-Path $envFile)) { Copy-Item (Join-Path $Root ".env.example") $envFile }
        Write-Host "`nSetup complete. Next: .\run_local.ps1 dev" -ForegroundColor Green
    }
    "dev" {
        Assert-Venv; Assert-Npm
        Write-Host "Starting API on http://localhost:$Port (separate window) ..."
        $api = Start-Process -FilePath $VenvPython -WorkingDirectory $Backend -PassThru `
            -ArgumentList @("-m", "uvicorn", "app.main:app", "--reload", "--port", $Port)
        try {
            Write-Host "Starting UI on http://localhost:5173 (Ctrl+C to stop) ..." -ForegroundColor Green
            Push-Location $Frontend
            npm run dev
        } finally {
            Pop-Location
            if ($api -and -not $api.HasExited) { Stop-Process -Id $api.Id -Force -ErrorAction SilentlyContinue }
        }
    }
    "prod" {
        Assert-Venv; Assert-Npm
        Push-Location $Frontend
        try { Invoke-Checked "npm" @("run", "build") } finally { Pop-Location }
        $env:SERVE_FRONTEND = "true"
        $env:HAWKFLOW_ENV = "prod"
        Write-Host "HawkFlow running on http://127.0.0.1:$Port (Ctrl+C to stop)" -ForegroundColor Green
        Push-Location $Backend
        try { & $VenvPython -m uvicorn app.main:app --host 127.0.0.1 --port $Port --workers 1 } finally { Pop-Location }
    }
    "test" {
        Assert-Venv
        Push-Location $Backend
        try { Invoke-Checked $VenvPython @("-m", "pytest", "-q") } finally { Pop-Location }
        Assert-Npm
        Push-Location $Frontend
        try { Invoke-Checked "npm" @("test") } finally { Pop-Location }
    }
}
