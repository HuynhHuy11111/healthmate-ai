[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot

if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
  throw 'Khong tim thay npm. Hay cai Node.js phu hop truoc.'
}

if (-not (Test-Path -LiteralPath (Join-Path $projectRoot '.env'))) {
  Write-Warning 'Thieu .env. Hay copy .env.example thanh .env va dien API URL cua may ban.'
}
if (-not (Test-Path -LiteralPath (Join-Path $projectRoot 'backend\.env'))) {
  Write-Warning 'Thieu backend\.env. Hay copy backend\.env.example va dien cau hinh rieng.'
}

Push-Location $projectRoot
try {
  Write-Host 'Cai Frontend theo package-lock.json...'
  npm.cmd ci
  Write-Host 'Cai Backend theo backend\package-lock.json...'
  Push-Location (Join-Path $projectRoot 'backend')
  try { npm.cmd ci } finally { Pop-Location }
} finally { Pop-Location }

Write-Host 'Da cai dependencies. Script khong sua .env, khong seed database va khong cai phan mem he thong.'
