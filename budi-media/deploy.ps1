# Pasang budi-media ke Cloudflare (jalankan sendiri, sekali saja, di PowerShell biasa):
#   powershell -ExecutionPolicy Bypass -File D:\labs\budi-media\deploy.ps1
# Yang dilakukan:
#   1. Membuat KV namespace "budi-media-MEDIA" (kalau belum ada) dan mencatat id-nya di wrangler.jsonc
#   2. Membuat token upload acak, menyimpannya sebagai secret Worker DAN di .env Budi (MEDIA_TOKEN)
#   3. Deploy Worker, lalu menyimpan alamatnya di .env Budi (MEDIA_URL)
# Token tidak pernah ditampilkan di layar.
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$envFile = 'D:\budi\.openclaw\.env'
$wr = 'wrangler@4.150.0'
Set-Location $here

function Set-EnvLine($name, $value) {
  $lines = @()
  if (Test-Path $envFile) { $lines = [IO.File]::ReadAllLines($envFile) | Where-Object { $_ -notmatch "^\s*$name\s*=" } }
  $lines += "$name=$value"
  [IO.File]::WriteAllLines($envFile, $lines, (New-Object Text.UTF8Encoding $false))
}

# 1. KV namespace
$cfg = Get-Content wrangler.jsonc -Raw
if ($cfg -match 'GANTI_DENGAN_ID_KV') {
  Write-Host '1/3 Membuat KV namespace...'
  $out = npx --yes $wr kv namespace create MEDIA 2>&1 | Out-String
  $id = [regex]::Match($out, '[0-9a-f]{32}').Value
  if (-not $id) { Write-Host $out; throw 'Gagal membaca id KV. Pastikan sudah: npx wrangler login' }
  $cfg = $cfg.Replace('GANTI_DENGAN_ID_KV', $id)
  [IO.File]::WriteAllText("$here\wrangler.jsonc", $cfg, (New-Object Text.UTF8Encoding $false))
  Write-Host "    KV id: $id"
} else { Write-Host '1/3 KV namespace sudah ada.' }

# 2. Deploy (sebelum secret, supaya 'secret put' tidak bertanya membuat Worker baru)
Write-Host '2/3 Deploy Worker...'
$out = npx --yes $wr deploy 2>&1 | Out-String
$url = [regex]::Match($out, 'https://budi-media\.[A-Za-z0-9-]+\.workers\.dev').Value
if (-not $url) { Write-Host $out; throw 'Deploy gagal atau alamat tidak terbaca.' }
Set-EnvLine 'MEDIA_URL' $url

# 3. Token upload acak -> secret Worker + .env (tidak ditampilkan)
Write-Host '3/3 Memasang token upload...'
$bytes = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$token = ([BitConverter]::ToString($bytes)).Replace('-', '').ToLower()
$token | npx --yes $wr secret put UPLOAD_TOKEN | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Gagal memasang secret UPLOAD_TOKEN.' }
Set-EnvLine 'MEDIA_TOKEN' $token
Remove-Variable token
Write-Host "Selesai. MEDIA_URL=$url (token tersimpan di .env, tidak ditampilkan)."
