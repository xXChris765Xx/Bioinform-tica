$ErrorActionPreference = 'Stop'

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$distPath = Join-Path $projectRoot 'dist'
$indexPath = Join-Path $distPath 'index.html'
$zipPath = Join-Path $projectRoot 'itch-html5.zip'

if (-not (Test-Path -LiteralPath $indexPath -PathType Leaf)) {
    throw 'No existe dist/index.html. Ejecuta npm run build antes de empaquetar.'
}

$resolvedZipParent = (Resolve-Path $projectRoot).Path
if (-not $zipPath.StartsWith($resolvedZipParent, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw 'La ruta del ZIP de itch quedó fuera del proyecto.'
}

if (Test-Path -LiteralPath $zipPath) {
    Remove-Item -LiteralPath $zipPath -Force
}

Compress-Archive -Path (Join-Path $distPath '*') -DestinationPath $zipPath -CompressionLevel Optimal
Write-Output "Paquete itch creado: $zipPath"
