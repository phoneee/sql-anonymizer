# Build SQL Anonymizer for Offline Use (Windows)
# Downloads Pyodide runtime and sqlglot for local hosting

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectDir = Split-Path -Parent $ScriptDir
$OutputDir = Join-Path $ProjectDir "static_html\pyodide"

$PyodideVersion = "0.25.0"
$SqlglotVersion = "28.5.0"

Write-Host "==================================="
Write-Host "SQL Anonymizer - Offline Build"
Write-Host "==================================="
Write-Host "Pyodide version: $PyodideVersion"
Write-Host "sqlglot version: $SqlglotVersion"
Write-Host ""

# Check dependencies
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Write-Error "Error: npm is required (for downloading Pyodide)"
    exit 1
}

# Create output directory
Write-Host "Creating output directory..."
if (Test-Path $OutputDir) {
    Remove-Item -Recurse -Force $OutputDir
}
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null

# Download Pyodide from npm
Write-Host ""
Write-Host "Downloading Pyodide v$PyodideVersion..."
$TempDir = Join-Path $env:TEMP "pyodide-build"
if (Test-Path $TempDir) {
    Remove-Item -Recurse -Force $TempDir
}
New-Item -ItemType Directory -Force -Path $TempDir | Out-Null
Push-Location $TempDir

npm pack pyodide@$PyodideVersion --silent 2>$null
if (-not $?) {
    Write-Error "Failed to download Pyodide from npm"
    exit 1
}

Write-Host "Extracting Pyodide files..."
tar -xzf "pyodide-$PyodideVersion.tgz"

# Copy required files
Write-Host "Copying Pyodide runtime files..."
Copy-Item "package\pyodide.js" $OutputDir
Copy-Item "package\pyodide.asm.js" $OutputDir
Copy-Item "package\pyodide.asm.wasm" $OutputDir
Copy-Item "package\python_stdlib.zip" $OutputDir
Copy-Item "package\pyodide-lock.json" $OutputDir

Pop-Location

# Download sqlglot wheel from PyPI
Write-Host ""
Write-Host "Downloading sqlglot v$SqlglotVersion..."
$SqlglotUrl = "https://files.pythonhosted.org/packages/py3/s/sqlglot/sqlglot-$SqlglotVersion-py3-none-any.whl"
$SqlglotPath = Join-Path $OutputDir "sqlglot.whl"

try {
    Invoke-WebRequest -Uri $SqlglotUrl -OutFile $SqlglotPath -ErrorAction Stop
} catch {
    Write-Host "Direct download failed, querying PyPI..."
    $PypiJson = Invoke-RestMethod -Uri "https://pypi.org/pypi/sqlglot/$SqlglotVersion/json"
    $WheelUrl = ($PypiJson.urls | Where-Object { $_.filename -like "*.whl" } | Select-Object -First 1).url
    if ($WheelUrl) {
        Invoke-WebRequest -Uri $WheelUrl -OutFile $SqlglotPath
    } else {
        Write-Error "Could not download sqlglot wheel"
        exit 1
    }
}

# Cleanup
Remove-Item -Recurse -Force $TempDir -ErrorAction SilentlyContinue

# Show results
Write-Host ""
Write-Host "==================================="
Write-Host "Offline build complete!"
Write-Host "==================================="
Write-Host ""
Write-Host "Files created in: $OutputDir"
Write-Host ""
Get-ChildItem $OutputDir | Format-Table Name, @{N='Size';E={"{0:N2} MB" -f ($_.Length/1MB)}}

$TotalSize = (Get-ChildItem $OutputDir -Recurse | Measure-Object -Property Length -Sum).Sum / 1MB
Write-Host "Total size: $([math]::Round($TotalSize, 2)) MB"
Write-Host ""
Write-Host "Next steps:"
Write-Host "  1. The index.html has been updated to use local Pyodide"
Write-Host "  2. Test by opening static_html\index.html in a browser"
Write-Host "  3. Verify no network requests to CDN in DevTools"
