# Deploy otomatis BOKATRANS ke hosting cPanel dari komputer Windows.
#
# Pemakaian:
#   .\scripts\deploy\deploy.ps1 -ServerHost 194.233.65.45 -User cp0fnix8790
#
# Pemakaian lengkap:
#   .\scripts\deploy\deploy.ps1 `
#     -ServerHost 194.233.65.45 `
#     -User cp0fnix8790 `
#     -Port 22 `
#     -AppDir bokatrans-app `
#     -NodeVersion 24 `
#     -KeyPath "$HOME\.ssh\bokatrans_deploy"
#
# Skrip ini: build -> bungkus -> kirim lewat SSH -> restart aplikasi.
# Folder data/ dan file .env di hosting tidak pernah tersentuh.

[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$ServerHost,
  [Parameter(Mandatory = $true)][string]$User,
  [int]$Port = 22,
  [string]$AppDir = 'bokatrans-app',
  [string]$NodeVersion = '24',
  [string]$KeyPath = (Join-Path $HOME '.ssh\bokatrans_deploy'),
  [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'
$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$remoteScript = Join-Path $PSScriptRoot 'remote-deploy.sh'
$archive = Join-Path $repoRoot 'release.tar.gz'

if ($AppDir -match '\s') {
  throw "AppDir tidak boleh mengandung spasi: '$AppDir'"
}
if (-not (Test-Path $KeyPath)) {
  throw "Private key tidak ditemukan: $KeyPath`nJalankan dulu: ssh-keygen -t ed25519 -f `"$KeyPath`""
}
if (-not (Get-Command ssh -ErrorAction SilentlyContinue)) {
  throw 'Perintah "ssh" tidak ditemukan. Aktifkan OpenSSH Client di Windows Optional Features.'
}
if (-not (Get-Command scp -ErrorAction SilentlyContinue)) {
  throw 'Perintah "scp" tidak ditemukan. Aktifkan OpenSSH Client di Windows Optional Features.'
}

if (-not $SkipBuild) {
  Write-Host '==> Build produksi (npm ci + build:cpanel)'
  Push-Location $repoRoot
  try {
    & npm.cmd ci --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { throw 'npm ci gagal' }
    & npm.cmd run lint
    if ($LASTEXITCODE -ne 0) { throw 'Type-check gagal' }
    & npm.cmd run build:cpanel
    if ($LASTEXITCODE -ne 0) { throw 'Build gagal' }
  } finally {
    Pop-Location
  }
}

Write-Host '==> Membuat paket rilis'
Remove-Item -Force $archive -ErrorAction SilentlyContinue
Push-Location $repoRoot
try {
  & tar -czf $archive server.js package.json package-lock.json dist
  if ($LASTEXITCODE -ne 0) { throw 'Gagal membuat release.tar.gz' }
} finally {
  Pop-Location
}
Write-Host ("    {0} ({1:N1} MB)" -f $archive, ((Get-Item $archive).Length / 1MB))

$remote = "$User@$ServerHost"
$sshBase = @(
  '-i', $KeyPath, '-p', "$Port",
  '-o', 'StrictHostKeyChecking=accept-new',
  '-o', 'ConnectTimeout=20'
)
# scp memakai -P (huruf besar) untuk port; -p justru berarti "pertahankan atribut".
$scpBase = @(
  '-i', $KeyPath, '-P', "$Port",
  '-o', 'StrictHostKeyChecking=accept-new',
  '-o', 'ConnectTimeout=20'
)

Write-Host "==> Menyiapkan folder di ${remote}:${AppDir}"
& ssh @sshBase $remote "mkdir -p '$AppDir' '$AppDir/tmp' '$AppDir/data'"
if ($LASTEXITCODE -ne 0) { throw 'Gagal terhubung ke server (cek ServerHost/User/Port/KeyPath)' }

Write-Host '==> Mengirim paket rilis'
# scp dipakai (bukan "cat >") supaya isi arsip biner tidak rusak oleh konversi teks.
& scp @scpBase $archive "${remote}:${AppDir}/release.tar.gz"
if ($LASTEXITCODE -ne 0) { throw "Gagal mengirim paket rilis (exit $LASTEXITCODE)" }

Write-Host '==> Mengekstrak & me-restart aplikasi'
# bash -s dipakai karena remote-deploy.sh memakai sintaks bash (activate cPanel).
$remoteCmd = "DEPLOY_PATH='$AppDir' DEPLOY_NODE_VERSION='$NodeVersion' bash -s"
$cmdLine = "ssh -i `"$KeyPath`" -p $Port -o StrictHostKeyChecking=accept-new -o ConnectTimeout=20 $remote `"$remoteCmd`" < `"$remoteScript`""
# cmd.exe dipakai agar isi remote-deploy.sh dikirim mentah (tanpa konversi CRLF PowerShell).
& $env:ComSpec /c $cmdLine
if ($LASTEXITCODE -ne 0) { throw 'Deploy di server gagal' }

Remove-Item -Force $archive -ErrorAction SilentlyContinue
Write-Host '==> Deploy selesai. Aplikasi akan restart otomatis.'
