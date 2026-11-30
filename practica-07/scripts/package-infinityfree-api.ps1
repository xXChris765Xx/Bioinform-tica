$ErrorActionPreference = 'Stop'

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$apiRoot = Join-Path $projectRoot 'api'
$stagingPath = Join-Path $projectRoot 'dist-infinityfree-api'
$zipPath = Join-Path $projectRoot 'infinityfree-api.zip'
$expectedStagingPath = [System.IO.Path]::GetFullPath((Join-Path $projectRoot 'dist-infinityfree-api'))
$expectedZipPath = [System.IO.Path]::GetFullPath((Join-Path $projectRoot 'infinityfree-api.zip'))

if (-not [string]::Equals([System.IO.Path]::GetFullPath($stagingPath), $expectedStagingPath, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw 'La carpeta temporal del paquete no coincide con la ruta esperada.'
}
if (-not [string]::Equals([System.IO.Path]::GetFullPath($zipPath), $expectedZipPath, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw 'El ZIP no coincide con la ruta esperada.'
}

if (Test-Path -LiteralPath $stagingPath) {
    Remove-Item -LiteralPath $stagingPath -Recurse -Force
}
if (Test-Path -LiteralPath $zipPath) {
    Remove-Item -LiteralPath $zipPath -Force
}
New-Item -ItemType Directory -Path $stagingPath | Out-Null

foreach ($entry in @('index.php', 'src', 'vendor', 'composer.json', 'composer.lock', '.htaccess')) {
    Copy-Item -LiteralPath (Join-Path $apiRoot $entry) -Destination $stagingPath -Recurse -Force
}

if (Test-Path -LiteralPath (Join-Path $stagingPath '.env')) {
    throw 'El paquete contiene un .env. Se cancela para evitar publicar credenciales.'
}

Compress-Archive -Path (Join-Path $stagingPath '*') -DestinationPath $zipPath -CompressionLevel Optimal
Write-Output "API lista para InfinityFree: $zipPath"
Write-Output 'El ZIP no contiene api/.env; configura los datos de acceso en htdocs/.env.'
