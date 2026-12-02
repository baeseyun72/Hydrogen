$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$parts = Get-ChildItem -LiteralPath (Join-Path $root "source-archive") -Filter "Hydrogen-0.7.0-One-ZIP-Setup.zip.b64.part-*" | Sort-Object Name
if ($parts.Count -ne 11) { throw "Expected 11 archive parts, found $($parts.Count)." }
$builder = [System.Text.StringBuilder]::new()
foreach ($part in $parts) { [void]$builder.Append((Get-Content -LiteralPath $part.FullName -Raw)) }
$bytes = [Convert]::FromBase64String($builder.ToString())
$archive = Join-Path $root "Hydrogen-0.7.0-One-ZIP-Setup.zip"
[IO.File]::WriteAllBytes($archive, $bytes)
Expand-Archive -LiteralPath $archive -DestinationPath $root -Force
Write-Host "Hydrogen 0.7.0 source extracted. Read Hydrogen/README.md."
