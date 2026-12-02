# ============================================================
# Control de Insumos FASE 4 - WEB en workspace.faret.cl (192.168.1.70)
# Control de stock desde SAP por grupo + buscador SAP del formulario publico (catalogo.php).
# ============================================================
# Uso (PowerShell, desde un equipo con acceso a \\192.168.1.70\C$):
#   .\desplegar_web_70.ps1 -Accion Revisar      # solo lectura: compara produccion con la linea base
#   .\desplegar_web_70.ps1 -Accion Desplegar    # respalda, copia 8 archivos y verifica hashes
#   .\desplegar_web_70.ps1 -Accion Revertir -Respaldo "\\192.168.1.70\C$\Paginas Web\_backup_deploy_insumos_f4_AAAAMMDD_HHMMSS"
#
# Requisitos previos: apifaret (rutas articulos/grupos y por-grupo) y Formularios.Api FASE 4 ya en .161.
# Base = FASE 3 publicada. catalogo.php crea data/insumos_publico (cache y limite por IP; data/ ya esta bloqueada por web.config).
# PHP puro: no se reinicia nada. No toca config/secrets.php ni data/.
# ============================================================
param(
    [ValidateSet('Revisar', 'Desplegar', 'Revertir')]
    [string]$Accion = 'Revisar',
    [string]$Respaldo = '',
    [string]$Sitio = '\\192.168.1.70\C$\Paginas Web\workspace',
    [switch]$SinPruebasHttp
)

$ErrorActionPreference = 'Stop'
$Raiz = Split-Path -Parent $Sitio
$Paquete = Join-Path $PSScriptRoot 'web'
$Manifiesto = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'manifiesto_web.txt') | Where-Object { $_ -match '\|' } | ForEach-Object {
    $c = $_.Split('|'); [PSCustomObject]@{ Tipo = $c[0]; Ruta = $c[1]; Base = $c[2]; Nuevo = $c[3] }
}

function HashArchivo([string]$p) { (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash.ToLower() }
function HashTexto([string]$p) {
    # Contenido normalizado a LF (ignora CRLF/LF y BOM): compara contra la linea base de git.
    $t = [IO.File]::ReadAllText($p) -replace "`r`n", "`n"
    $b = [Text.Encoding]::UTF8.GetBytes($t)
    -join ([Security.Cryptography.SHA256]::Create().ComputeHash($b) | ForEach-Object { $_.ToString('x2') })
}
function Ruta([string]$base, [string]$rel) { Join-Path $base ($rel -replace '/', '\') }

if (-not (Test-Path -LiteralPath $Sitio)) { throw "No hay acceso a $Sitio" }

# ---------- Revisar (siempre) ----------
Write-Host "== Revision previa ($Accion)" -ForegroundColor Cyan
$problemas = 0
foreach ($m in $Manifiesto) {
    $origen = Ruta $Paquete $m.Ruta
    if ((HashArchivo $origen) -ne $m.Nuevo) { Write-Host "  PAQUETE ALTERADO: $($m.Ruta)" -ForegroundColor Red; $problemas++ }
    $vivo = Ruta $Sitio $m.Ruta
    if ($m.Tipo -eq 'MODIFICADO') {
        if (-not (Test-Path -LiteralPath $vivo)) { Write-Host "  FALTA EN PRODUCCION: $($m.Ruta)" -ForegroundColor Red; $problemas++; continue }
        $h = HashTexto $vivo
        if ($h -eq $m.Base) { Write-Host "  OK base   $($m.Ruta)" }
        elseif ((HashArchivo $vivo) -eq $m.Nuevo) { Write-Host "  YA NUEVO  $($m.Ruta)" -ForegroundColor Yellow }
        else { Write-Host "  DISTINTO A LA BASE: $($m.Ruta) (produccion tiene cambios no incluidos en este paquete)" -ForegroundColor Red; $problemas++ }
    } else {
        if (Test-Path -LiteralPath $vivo) {
            if ((HashArchivo $vivo) -eq $m.Nuevo) { Write-Host "  YA NUEVO  $($m.Ruta)" -ForegroundColor Yellow }
            else { Write-Host "  YA EXISTE y es distinto: $($m.Ruta)" -ForegroundColor Red; $problemas++ }
        } else { Write-Host "  OK nuevo  $($m.Ruta)" }
    }
}
$secrets = Ruta $Sitio 'config/secrets.php'
if (-not (Select-String -LiteralPath $secrets -Pattern 'API_PREVENCION_SIGNING_KEY' -SimpleMatch -Quiet)) {
    Write-Host '  config/secrets.php NO define API_PREVENCION_SIGNING_KEY (la misma clave de Extintores)' -ForegroundColor Red; $problemas++
} else { Write-Host '  OK config/secrets.php define la clave de firma (valor no mostrado)' }

if ($Accion -eq 'Revisar') { Write-Host "Problemas: $problemas"; return }

# ---------- Revertir ----------
if ($Accion -eq 'Revertir') {
    if (-not $Respaldo -or -not (Test-Path -LiteralPath (Join-Path $Respaldo 'nuevos.txt'))) { throw 'Indica -Respaldo con la carpeta creada por el despliegue.' }
    foreach ($m in $Manifiesto | Where-Object Tipo -eq 'MODIFICADO') {
        Copy-Item -LiteralPath (Ruta $Respaldo $m.Ruta) -Destination (Ruta $Sitio $m.Ruta) -Force
        if ((HashArchivo (Ruta $Sitio $m.Ruta)) -ne (HashArchivo (Ruta $Respaldo $m.Ruta))) { throw "Restauracion no verificada: $($m.Ruta)" }
        Write-Host "  restaurado $($m.Ruta)"
    }
    foreach ($rel in Get-Content -LiteralPath (Join-Path $Respaldo 'nuevos.txt')) {
        $p = Ruta $Sitio $rel
        if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p; Write-Host "  quitado $rel" }
    }
    Write-Host 'REVERSION COMPLETA' -ForegroundColor Green
    return
}

# ---------- Desplegar ----------
if ($problemas -gt 0) { throw "Hay $problemas problema(s) en la revision previa: no se copia nada." }

$ts = Get-Date -Format 'yyyyMMdd_HHmmss'
$dirRespaldo = Join-Path $Raiz "_backup_deploy_insumos_f4_$ts"
New-Item -ItemType Directory -Path $dirRespaldo | Out-Null
$nuevos = @()
foreach ($m in $Manifiesto) {
    $vivo = Ruta $Sitio $m.Ruta
    if ($m.Tipo -eq 'MODIFICADO') {
        $dest = Ruta $dirRespaldo $m.Ruta
        New-Item -ItemType Directory -Path (Split-Path -Parent $dest) -Force | Out-Null
        Copy-Item -LiteralPath $vivo -Destination $dest
        if ((HashArchivo $dest) -ne (HashArchivo $vivo)) { throw "Respaldo no verificado: $($m.Ruta)" }
    } elseif (-not (Test-Path -LiteralPath $vivo)) { $nuevos += $m.Ruta }
}
$nuevos | Set-Content -LiteralPath (Join-Path $dirRespaldo 'nuevos.txt') -Encoding ASCII
Write-Host "Respaldo verificado: $dirRespaldo" -ForegroundColor Green

foreach ($m in $Manifiesto) {
    $dest = Ruta $Sitio $m.Ruta
    New-Item -ItemType Directory -Path (Split-Path -Parent $dest) -Force | Out-Null
    Copy-Item -LiteralPath (Ruta $Paquete $m.Ruta) -Destination $dest -Force
}
$fallas = 0
foreach ($m in $Manifiesto) {
    if ((HashArchivo (Ruta $Sitio $m.Ruta)) -ne $m.Nuevo) { Write-Host "  HASH DISTINTO $($m.Ruta)" -ForegroundColor Red; $fallas++ }
}
if ($fallas) { Write-Host "Postverificacion con $fallas falla(s). Revertir con: -Accion Revertir -Respaldo `"$dirRespaldo`"" -ForegroundColor Red; return }
Write-Host "$(@($Manifiesto).Count) archivos verificados por hash." -ForegroundColor Green
if ($SinPruebasHttp) { Write-Host "Respaldo para revertir: $dirRespaldo"; return }

Write-Host '== Pruebas HTTPS (sin sesion; no crean datos)' -ForegroundColor Cyan
$u = 'https://workspace.faret.cl'
foreach ($c in @(
        @('/modules/insumos/', '302'), @('/modules/insumos/stock/', '302'), @('/modules/insumos/captura/', '200'),
        @('/modules/insumos/_api.php', '404'), @('/modules/insumos/api.php?r=insumos', '401'),
        @('/modules/insumos/_firma.php', '404'), @('/modules/insumos/sap.php?accion=grupos&empresa=FARET', '401'),
        @('/modules/insumos/captura/catalogo.php?accion=buscar&empresa=FARET&texto=adhesivo', '200'),
        @('/modules/insumos/captura/catalogo.php?accion=buscar&empresa=FARET&texto=ab', '400'),
        @('/modules/insumos/captura/catalogo.php?accion=referencia', '404'),
        @('/data/insumos_publico/', '404'), @('/modules/operacion/', '302'))) {
    $code = & curl.exe -s -o NUL -w '%{http_code}' ($u + $c[0])
    $ok = if ($code -eq $c[1]) { 'OK' } else { 'REVISAR' }
    Write-Host ("  {0,-55} {1} (esperado {2}) {3}" -f $c[0], $code, $c[1], $ok)
}
Write-Host "Respaldo para revertir: $dirRespaldo"
