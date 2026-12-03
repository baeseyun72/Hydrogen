$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$baseParts = Get-ChildItem -LiteralPath (Join-Path $root "source-archive") -Filter "Hydrogen-0.7.0-One-ZIP-Setup.zip.b64.part-*" | Sort-Object Name
$updateParts = Get-ChildItem -LiteralPath (Join-Path $root "source-update") -Filter "Hydrogen-0.7.1-update.zip.b64.part-*" | Sort-Object Name
$update072Parts = Get-ChildItem -LiteralPath (Join-Path $root "source-update-0.7.2") -Filter "Hydrogen-0.7.2-update.zip.b64.part-*" | Sort-Object Name
if ($baseParts.Count -ne 11) { throw "Expected 11 base archive parts, found $($baseParts.Count)." }
if ($updateParts.Count -ne 22) { throw "Expected 22 update parts, found $($updateParts.Count)." }
if ($update072Parts.Count -lt 1) { throw "Expected Hydrogen 0.7.2 update archive parts." }

$builder = [System.Text.StringBuilder]::new()
foreach ($part in $baseParts) { [void]$builder.Append((Get-Content -LiteralPath $part.FullName -Raw)) }
$baseBytes = [Convert]::FromBase64String($builder.ToString())
$baseArchive = Join-Path $root "Hydrogen-0.7.0-One-ZIP-Setup.zip"
[IO.File]::WriteAllBytes($baseArchive, $baseBytes)
Expand-Archive -LiteralPath $baseArchive -DestinationPath $root -Force

[void]$builder.Clear()
foreach ($part in $updateParts) { [void]$builder.Append((Get-Content -LiteralPath $part.FullName -Raw)) }
$updateBytes = [Convert]::FromBase64String($builder.ToString())
$updateArchive = Join-Path $root "Hydrogen-0.7.1-update.zip"
[IO.File]::WriteAllBytes($updateArchive, $updateBytes)
Expand-Archive -LiteralPath $updateArchive -DestinationPath $root -Force

[void]$builder.Clear()
foreach ($part in $update072Parts) { [void]$builder.Append((Get-Content -LiteralPath $part.FullName -Raw)) }
$update072Bytes = [Convert]::FromBase64String($builder.ToString())
$update072Archive = Join-Path $root "Hydrogen-0.7.2-update.zip"
[IO.File]::WriteAllBytes($update072Archive, $update072Bytes)
Expand-Archive -LiteralPath $update072Archive -DestinationPath $root -Force

Write-Host "Hydrogen 0.7.2 source extracted and updated in $root. Read README.md."
