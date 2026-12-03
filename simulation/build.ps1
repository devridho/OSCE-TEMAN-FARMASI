param([string]$Godot = "$PSScriptRoot/../.local/tools/godot/Godot_v4.3-stable_win64_console.exe")
$ErrorActionPreference = 'Stop'
$outputPath = Join-Path $PSScriptRoot '../frontend/public/godot-exports/shared'
if (-not (Test-Path -LiteralPath $Godot)) { throw 'Godot 4.3 tidak ditemukan. Berikan path lewat -Godot.' }
foreach ($template in @('web_nothreads_release.zip', 'web_nothreads_debug.zip')) {
    if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot "../.local/tools/godot/$template"))) {
        throw "Template $template belum tersedia. Ikuti README."
    }
}
New-Item -ItemType Directory -Force -Path $outputPath | Out-Null
node (Join-Path $PSScriptRoot 'publish.mjs') --validate
if ($LASTEXITCODE -ne 0) { throw 'Definisi scene tidak cocok dengan backend.' }
& $Godot --headless --path $PSScriptRoot --editor --import --quit
if ($LASTEXITCODE -ne 0) { throw 'Import Godot gagal.' }
& $Godot --headless --path $PSScriptRoot --export-release Web
if ($LASTEXITCODE -ne 0) { throw 'Ekspor Godot gagal.' }
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'bridge.js') -Destination (Join-Path $outputPath 'bridge.js')
node (Join-Path $PSScriptRoot 'publish.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Publikasi scene gagal.' }
