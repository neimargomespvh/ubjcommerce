#Requires -Version 5.1
# UbjCommerce - Instalador Full Windows v1.7.4
# Uso: INSTALAR.bat   ou   powershell -ExecutionPolicy Bypass -File .\INSTALAR.ps1

[CmdletBinding()]
param(
    [switch]$NoStart,
    [switch]$Silent,
    [string]$SupabaseUrl = "",
    [string]$SupabaseKey = "",
    [string]$FocusToken = ""
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

$AppName    = "UbjCommerce"
$AppVersion = "1.7.4"
$Port       = 3000
$MinNode    = 20

function Write-Info { param([string]$m) Write-Host ("  [INFO]  " + $m) -ForegroundColor Cyan }
function Write-Ok   { param([string]$m) Write-Host ("  [OK]    " + $m) -ForegroundColor Green }
function Write-Warn { param([string]$m) Write-Host ("  [AVISO] " + $m) -ForegroundColor Yellow }
function Write-Err  { param([string]$m) Write-Host ("  [ERRO]  " + $m) -ForegroundColor Red }
function Write-Step { param([string]$n, [string]$t) Write-Host ""; Write-Host ("==== " + $n + " : " + $t + " ====") -ForegroundColor Magenta }

Clear-Host
Write-Host ""
Write-Host "  ============================================================" -ForegroundColor Cyan
Write-Host ("   " + $AppName + "  v" + $AppVersion + "  -  Instalador Full Windows") -ForegroundColor Cyan
Write-Host "   PDV | NFC-e SEFAZ | Contingencia offline | PWA" -ForegroundColor Cyan
Write-Host "  ============================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Pasta
Write-Step "1/7" "Pasta do projeto"
$Root = $PSScriptRoot
if ([string]::IsNullOrEmpty($Root)) { $Root = (Get-Location).Path }
Set-Location -LiteralPath $Root

$pkgPath = Join-Path $Root "package.json"
$srcPath = Join-Path $Root "src"
if (-not (Test-Path -LiteralPath $pkgPath)) {
    Write-Err ("package.json nao encontrado em: " + $Root)
    Write-Host "  Extraia o ZIP completo e execute INSTALAR.bat DENTRO da pasta." -ForegroundColor Yellow
    if (-not $Silent) { Read-Host "Enter para sair" }
    exit 1
}
if (-not (Test-Path -LiteralPath $srcPath)) {
    Write-Err "Pasta src/ nao encontrada. Pacote incompleto."
    if (-not $Silent) { Read-Host "Enter para sair" }
    exit 1
}
Write-Ok ("Projeto: " + $Root)
try {
    $pkg = Get-Content -LiteralPath $pkgPath -Raw -Encoding UTF8 | ConvertFrom-Json
    Write-Info ("Nome: " + $pkg.name + "  Versao package: " + $pkg.version)
} catch { Write-Info "package.json OK" }

# 2. Node.js
Write-Step "2/7" ("Node.js (>= " + $MinNode + ")")
function Get-NodeMajor {
    try {
        $v = (& node -v 2>$null)
        if (-not $v) { return 0 }
        $v = $v.ToString().Trim().TrimStart("v")
        return [int]($v.Split(".")[0])
    } catch { return 0 }
}
$nodeMajor = Get-NodeMajor
if ($nodeMajor -lt $MinNode) {
    Write-Warn ("Node.js " + $MinNode + "+ nao encontrado (atual major: " + $nodeMajor + ").")
    Write-Host "  Baixe o LTS em: https://nodejs.org" -ForegroundColor Yellow
    Write-Host "  Instale, FECHE este terminal, abra de novo e rode INSTALAR.bat." -ForegroundColor Yellow
    if (-not $Silent) { Read-Host "Enter para sair" }
    exit 1
}
$nodeVer = (& node -v).ToString().Trim()
$npmVer  = (& npm -v).ToString().Trim()
Write-Ok ("Node " + $nodeVer + "  |  npm " + $npmVer)

# 3. .env.local
Write-Step "3/7" "Arquivo de ambiente (.env.local)"
$envPath = Join-Path $Root ".env.local"
$envLines = @(
    "# UbjCommerce - gerado pelo instalador " + (Get-Date -Format "yyyy-MM-dd HH:mm"),
    "VITE_SUPABASE_URL=" + $SupabaseUrl,
    "VITE_SUPABASE_ANON_KEY=" + $SupabaseKey,
    "VITE_OAUTH_PROVIDERS=google,github",
    "VITE_FOCUSNFE_TOKEN=" + $FocusToken
)
if (-not (Test-Path -LiteralPath $envPath)) {
    $utf8 = New-Object System.Text.UTF8Encoding $false
    [System.IO.File]::WriteAllLines($envPath, $envLines, $utf8)
    Write-Ok ".env.local criado"
} else {
    Write-Info ".env.local ja existe (nao sobrescrito)"
}

# 4. npm install
Write-Step "4/7" "Dependencias npm (pode demorar)"
$ErrorActionPreference = "Continue"
& npm install --no-fund --no-audit
$npmExit = $LASTEXITCODE
$ErrorActionPreference = "Stop"
if ($npmExit -ne 0) {
    Write-Err ("npm install falhou (codigo " + $npmExit + ")")
    if (-not $Silent) { Read-Host "Enter para sair" }
    exit 1
}
Write-Ok "node_modules instalado"

# 5. Scripts de atalho
Write-Step "5/7" "Scripts Iniciar / Parar / Desinstalar"

function Write-AsciiFile([string]$path, [string[]]$lines) {
    $enc = New-Object System.Text.UTF8Encoding $false
    $crlf = ($lines -join "`r`n") + "`r`n"
    [System.IO.File]::WriteAllText($path, $crlf, $enc)
}

$iniciarBat = @(
    "@echo off",
    "chcp 65001 >nul",
    "title UbjCommerce - Servidor",
    "cd /d `"%~dp0`"",
    "echo.",
    "echo  UbjCommerce - iniciando em http://localhost:3000",
    "echo  Login Master: admin@ubjcommerce.com  /  CHANGE_ME_ON_FIRST_LOGIN",
    "echo.",
    "where node >nul 2>&1",
    "if errorlevel 1 (",
    "  echo [ERRO] Node.js nao encontrado. Instale em https://nodejs.org",
    "  pause",
    "  exit /b 1",
    ")",
    "if not exist node_modules (",
    "  echo Instalando dependencias...",
    "  call npm install --no-fund --no-audit",
    ")",
    "start `"`" http://localhost:3000",
    "call npm run dev",
    "pause"
)
Write-AsciiFile (Join-Path $Root "Iniciar-ERP.bat") $iniciarBat
Write-Ok "Iniciar-ERP.bat"

$pararBat = @(
    "@echo off",
    "echo Encerrando processos na porta 3000...",
    "for /f `"tokens=5`" %%a in ('netstat -ano ^| findstr :3000 ^| findstr LISTENING') do taskkill /F /PID %%a 2>nul",
    "echo Concluido.",
    "timeout /t 2 >nul"
)
Write-AsciiFile (Join-Path $Root "Parar-ERP.bat") $pararBat
Write-Ok "Parar-ERP.bat"

$buildBat = @(
    "@echo off",
    "cd /d `"%~dp0`"",
    "call npm run build",
    "echo Build em pasta dist\",
    "pause"
)
Write-AsciiFile (Join-Path $Root "Build-Producao.bat") $buildBat
Write-Ok "Build-Producao.bat"

# 6. Atalhos Desktop / Menu
Write-Step "6/7" "Atalhos Windows"
try {
    $Wsh = New-Object -ComObject WScript.Shell
    $desktop = [Environment]::GetFolderPath("Desktop")
    $programs = [Environment]::GetFolderPath("Programs")
    $startBat = Join-Path $Root "Iniciar-ERP.bat"

    $lnk1 = Join-Path $desktop ($AppName + ".lnk")
    $s1 = $Wsh.CreateShortcut($lnk1)
    $s1.TargetPath = $startBat
    $s1.WorkingDirectory = $Root
    $s1.Description = $AppName + " v" + $AppVersion
    $s1.Save()
    Write-Ok ("Desktop: " + $lnk1)

    $dirProg = Join-Path $programs $AppName
    if (-not (Test-Path $dirProg)) { New-Item -ItemType Directory -Path $dirProg | Out-Null }
    $lnk2 = Join-Path $dirProg ($AppName + ".lnk")
    $s2 = $Wsh.CreateShortcut($lnk2)
    $s2.TargetPath = $startBat
    $s2.WorkingDirectory = $Root
    $s2.Description = $AppName
    $s2.Save()
    Write-Ok ("Menu Iniciar: " + $lnk2)
} catch {
    Write-Warn ("Atalhos nao criados: " + $_.Exception.Message)
}

# 7. Final
Write-Step "7/7" "Concluido"
Write-Host ""
Write-Ok ($AppName + " v" + $AppVersion + " pronto.")
Write-Host "  Pasta:    $Root" -ForegroundColor Gray
Write-Host "  URL:      http://localhost:$Port" -ForegroundColor Gray
Write-Host "  Master:   admin@ubjcommerce.com / CHANGE_ME_ON_FIRST_LOGIN" -ForegroundColor Gray
Write-Host "  Iniciar:  Iniciar-ERP.bat  (ou atalho na Area de Trabalho)" -ForegroundColor Gray
Write-Host ""
Write-Host "  Fiscal NFC-e: configure token Focus em Fiscal ou VITE_FOCUSNFE_TOKEN" -ForegroundColor DarkGray
Write-Host "  Contingencia: fila de retransmissao na tela Fiscal" -ForegroundColor DarkGray
Write-Host ""

if (-not $NoStart -and -not $Silent) {
    $ans = Read-Host "Iniciar o sistema agora? (S/n)"
    if ($ans -eq "" -or $ans -match "^[sSyY]") {
        Write-Info "Abrindo Iniciar-ERP.bat ..."
        Start-Process -FilePath (Join-Path $Root "Iniciar-ERP.bat") -WorkingDirectory $Root
    }
}

if (-not $Silent) {
    Write-Host ""
    Read-Host "Enter para fechar o instalador"
}
exit 0
