[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot

function Test-Command([string]$Name, [string]$VersionArgs = '--version') {
  $command = Get-Command $Name -ErrorAction SilentlyContinue
  if (-not $command) { Write-Warning "${Name}: chua cai dat"; return $false }
  $version = & $Name $VersionArgs 2>$null | Select-Object -First 1
  Write-Host "[OK] $Name $version"
  return $true
}

$ok = $true
$ok = (Test-Command 'git') -and $ok
$ok = (Test-Command 'node') -and $ok
$ok = (Test-Command 'npm.cmd') -and $ok
$ok = (Test-Command 'ollama') -and $ok

foreach ($relativePath in @('.env', 'backend\.env')) {
  $path = Join-Path $projectRoot $relativePath
  if (Test-Path -LiteralPath $path) { Write-Host "[OK] Co $relativePath" }
  else { Write-Warning "Thieu $relativePath (copy tu file .env.example tuong ung)"; $ok = $false }
}

foreach ($relativePath in @('package-lock.json', 'backend\package-lock.json')) {
  if (Test-Path -LiteralPath (Join-Path $projectRoot $relativePath)) { Write-Host "[OK] Co $relativePath" }
  else { Write-Warning "Thieu $relativePath"; $ok = $false }
}

if (-not $ok) { exit 1 }
Write-Host 'Moi truong co cac thanh phan bat buoc. Script khong doc hoac in gia tri .env.'
