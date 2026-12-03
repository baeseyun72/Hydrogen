$ErrorActionPreference = "Stop"
$root = $PSScriptRoot

function Expand-ChunkedArchive {
    param([string]$PartsDirectory,[string]$PartPrefix,[int]$PartCount,[string]$ArchiveName)
    $builder = [System.Text.StringBuilder]::new()
    for ($index = 0; $index -lt $PartCount; $index++) {
        $partPath = Join-Path $PartsDirectory ($PartPrefix + $index.ToString("D2"))
        if (-not (Test-Path -LiteralPath $partPath)) { throw "Missing source archive chunk: $partPath" }
        [void]$builder.Append((Get-Content -LiteralPath $partPath -Raw))
    }
    $bytes = [Convert]::FromBase64String($builder.ToString())
    $archivePath = Join-Path $root $ArchiveName
    [IO.File]::WriteAllBytes($archivePath, $bytes)
    Expand-Archive -LiteralPath $archivePath -DestinationPath $root -Force
}

Expand-ChunkedArchive (Join-Path $root "source-archive") "Hydrogen-0.7.0-One-ZIP-Setup.zip.b64.part-" 11 "Hydrogen-0.7.0-One-ZIP-Setup.zip"
Expand-ChunkedArchive (Join-Path $root "source-update") "Hydrogen-0.7.1-update.zip.b64.part-" 22 "Hydrogen-0.7.1-update.zip"
Expand-ChunkedArchive (Join-Path $root "source-update-0.7.2") "Hydrogen-0.7.2-update.zip.b64.part-" 8 "Hydrogen-0.7.2-update.zip"

$overrides = Join-Path $root "source-overrides-0.7.2"
if (Test-Path -LiteralPath (Join-Path $overrides "package.json")) {
    Copy-Item -LiteralPath (Join-Path $overrides "package.json") -Destination (Join-Path $root "Hydrogen/package.json") -Force
}
if (Test-Path -LiteralPath (Join-Path $overrides "README.md")) {
    Copy-Item -LiteralPath (Join-Path $overrides "README.md") -Destination (Join-Path $root "Hydrogen/README.md") -Force
}
foreach ($directory in @("src", "test")) {
    $overlay = Join-Path $overrides $directory
    if (Test-Path -LiteralPath $overlay) {
        Copy-Item -LiteralPath $overlay -Destination (Join-Path $root "Hydrogen") -Recurse -Force
    }
}
if (-not (Test-Path -LiteralPath (Join-Path $root "Hydrogen/package.json"))) { throw "Hydrogen/package.json is missing." }
Write-Host "Hydrogen 0.7.2 source extracted into $root\Hydrogen."
