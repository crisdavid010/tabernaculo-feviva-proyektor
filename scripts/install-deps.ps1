<#
.SYNOPSIS
  Instalador y verificador de complementos para Proyektor_FeViva v4.0.2 (Windows).
.DESCRIPTION
  1. Verifica si existe runtime portable de Node.js en .\runtime\node.exe o Node.js >= 18 en el sistema.
  2. Si falta, descarga Node.js LTS portable en .\runtime\ (sin requerir reinicio) o recurre a winget.
  3. Verifica Edge WebView2 Runtime de forma opcional (no bloqueante).
  4. Si dist\index.html no existe, instala dependencias npm y ejecuta la compilacion de produccion.
#>

[CmdletBinding()]
param(
    [string]$AppDir = ""
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

if ([string]::IsNullOrWhiteSpace($AppDir)) {
    $AppDir = Split-Path -Parent $PSScriptRoot
}
$AppDir = (Resolve-Path -LiteralPath $AppDir).Path

$RuntimeDir = Join-Path $AppDir "runtime"
$PortableNode = Join-Path $RuntimeDir "node.exe"
$PortableNpm = Join-Path $RuntimeDir "npm.cmd"
$DistIndex = Join-Path $AppDir "dist\index.html"
$MinNodeMajor = 18
$NodeLtsVersion = "v22.14.0"

function Write-Info([string]$Msg) { Write-Host "[Proyektor_FeViva] $Msg" -ForegroundColor Cyan }
function Write-Ok([string]$Msg)   { Write-Host "[OK] $Msg" -ForegroundColor Green }
function Write-Warn([string]$Msg) { Write-Host "[AVISO] $Msg" -ForegroundColor Yellow }

function Get-NodeMajorVersion([string]$NodeExe) {
    if (-not (Test-Path -LiteralPath $NodeExe)) { return 0 }
    try {
        $ver = (& $NodeExe -v 2>$null).Trim()
        if ($ver -match '^v(\d+)\.') {
            return [int]$Matches[1]
        }
    } catch { }
    return 0
}

function Find-NodeRuntime {
    # 1. Runtime portable embebido
    if ((Get-NodeMajorVersion $PortableNode) -ge $MinNodeMajor) {
        return @{
            Node = $PortableNode
            Npm  = if (Test-Path -LiteralPath $PortableNpm) { $PortableNpm } else { "" }
            Dir  = $RuntimeDir
        }
    }

    # 2. Node del sistema en PATH
    $cmd = Get-Command node.exe -ErrorAction SilentlyContinue
    if ($cmd -and (Get-NodeMajorVersion $cmd.Source) -ge $MinNodeMajor) {
        $dir = Split-Path -Parent $cmd.Source
        $npm = Join-Path $dir "npm.cmd"
        return @{
            Node = $cmd.Source
            Npm  = if (Test-Path -LiteralPath $npm) { $npm } else { "" }
            Dir  = $dir
        }
    }

    # 3. Rutas habituales de instalacion en Windows
    $candidates = @(
        (Join-Path $env:ProgramFiles "nodejs\node.exe"),
        (Join-Path $env:LocalAppData "Programs\nodejs\node.exe")
    )
    foreach ($cand in $candidates) {
        if ((Get-NodeMajorVersion $cand) -ge $MinNodeMajor) {
            $dir = Split-Path -Parent $cand
            $npm = Join-Path $dir "npm.cmd"
            return @{
                Node = $cand
                Npm  = if (Test-Path -LiteralPath $npm) { $npm } else { "" }
                Dir  = $dir
            }
        }
    }

    return $null
}

function Install-PortableNode {
    $arch = if ($env:PROCESSOR_ARCHITECTURE -eq "ARM64") {
        "arm64"
    } elseif ([Environment]::Is64BitOperatingSystem) {
        "x64"
    } else {
        "x86"
    }

    $zipName = "node-$NodeLtsVersion-win-$arch.zip"
    $downloadUrl = "https://nodejs.org/dist/$NodeLtsVersion/$zipName"
    $tempZip = Join-Path $env:TEMP $zipName
    $tempExtract = Join-Path $env:TEMP ("proyektor_node_extract_" + [Guid]::NewGuid().ToString("N"))

    try {
        Write-Info "Descargando Node.js $NodeLtsVersion portable ($arch)..."
        Invoke-WebRequest -Uri $downloadUrl -OutFile $tempZip -UseBasicParsing

        Write-Info "Extrayendo runtime portable en $RuntimeDir ..."
        Expand-Archive -Path $tempZip -DestinationPath $tempExtract -Force

        $innerFolder = Get-ChildItem -Path $tempExtract -Directory | Select-Object -First 1
        if (-not $innerFolder) {
            throw "El archivo descargado de Node.js no contiene una carpeta valida."
        }

        if (Test-Path -LiteralPath $RuntimeDir) {
            Remove-Item -LiteralPath $RuntimeDir -Recurse -Force
        }
        New-Item -ItemType Directory -Path $RuntimeDir -Force | Out-Null
        Copy-Item -Path (Join-Path $innerFolder.FullName "*") -Destination $RuntimeDir -Recurse -Force

        Write-Ok "Node.js portable instalado correctamente en $RuntimeDir"
        return $true
    } catch {
        Write-Warn "No se pudo descargar Node.js portable directamente: $($_.Exception.Message)"
        return $false
    } finally {
        if (Test-Path -LiteralPath $tempZip) { Remove-Item -LiteralPath $tempZip -Force -ErrorAction SilentlyContinue }
        if (Test-Path -LiteralPath $tempExtract) { Remove-Item -LiteralPath $tempExtract -Recurse -Force -ErrorAction SilentlyContinue }
    }
}

function Install-NodeViaWinget {
    $winget = Get-Command winget.exe -ErrorAction SilentlyContinue
    if (-not $winget) { return $false }

    try {
        Write-Info "Intentando instalar Node.js LTS con winget..."
        $proc = Start-Process -FilePath $winget.Source `
            -ArgumentList "install", "-e", "--id", "OpenJS.NodeJS.LTS", "--accept-package-agreements", "--accept-source-agreements", "--silent" `
            -Wait -PassThru -NoNewWindow
        return ($proc.ExitCode -eq 0)
    } catch {
        Write-Warn "winget no pudo completar la instalacion de Node.js: $($_.Exception.Message)"
        return $false
    }
}

function Ensure-WebView2Optional {
    try {
        $regPaths = @(
            "HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}",
            "HKCU:\SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
        )
        foreach ($rp in $regPaths) {
            if (Test-Path $rp) {
                $pv = (Get-ItemProperty -Path $rp -ErrorAction SilentlyContinue).pv
                if ($pv -and $pv -ne "0.0.0.0") {
                    Write-Ok "Microsoft Edge WebView2 detectado ($pv)."
                    return
                }
            }
        }

        $winget = Get-Command winget.exe -ErrorAction SilentlyContinue
        if ($winget) {
            Write-Info "Instalando Microsoft Edge WebView2 Runtime (opcional)..."
            Start-Process -FilePath $winget.Source `
                -ArgumentList "install", "-e", "--id", "Microsoft.EdgeWebView2Runtime", "--accept-package-agreements", "--accept-source-agreements", "--silent" `
                -Wait -NoNewWindow | Out-Null
        }
    } catch {
        Write-Warn "Verificacion opcional de WebView2 omitida: $($_.Exception.Message)"
    }
}

Write-Info "Verificando entorno en $AppDir ..."

# 1. Verificar o instalar Node.js >= 18
$nodeInfo = Find-NodeRuntime
if (-not $nodeInfo) {
    $installed = Install-PortableNode
    if (-not $installed) {
        $installed = Install-NodeViaWinget
    }
    $nodeInfo = Find-NodeRuntime
}

if (-not $nodeInfo) {
    Write-Warn "No fue posible instalar Node.js automaticamente. Verifique la conexion a internet o instale Node.js LTS manualmente."
    exit 1
}

$env:PATH = "$($nodeInfo.Dir);$env:PATH"
Write-Ok "Node.js listo: $(& $nodeInfo.Node -v) ($($nodeInfo.Node))"

# 2. Verificar WebView2 de forma no bloqueante
Ensure-WebView2Optional

# 3. Compilar dist/ unicamente si no viene precompilado en el paquete
if (Test-Path -LiteralPath $DistIndex) {
    Write-Ok "Compilacion de produccion (dist/index.html) lista."
} else {
    Write-Info "Compilacion dist/ no encontrada. Instalando dependencias y compilando..."
    if ([string]::IsNullOrWhiteSpace($nodeInfo.Npm) -or -not (Test-Path -LiteralPath $nodeInfo.Npm)) {
        Write-Warn "No se encontro npm.cmd para compilar dist/."
        exit 1
    }

    Push-Location $AppDir
    try {
        if (-not (Test-Path -LiteralPath (Join-Path $AppDir "node_modules"))) {
            if (Test-Path -LiteralPath (Join-Path $AppDir "package-lock.json")) {
                & $nodeInfo.Npm ci --no-audit --no-fund
            } else {
                & $nodeInfo.Npm install --no-audit --no-fund
            }
            if ($LASTEXITCODE -ne 0) { throw "Error instalando dependencias npm." }
        }

        & $nodeInfo.Npm run build
        if ($LASTEXITCODE -ne 0) { throw "Error ejecutando npm run build." }
        Write-Ok "Compilacion completada correctamente."
    } finally {
        Pop-Location
    }
}

Write-Ok "Entorno Proyektor_FeViva v4.0.2 verificado y listo para iniciar."
exit 0
