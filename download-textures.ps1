$ErrorActionPreference = 'Continue'
$tex = Join-Path $PSScriptRoot 'textures'
$base = 'https://www.solarsystemscope.com/textures/download/'
$jsd  = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/textures/planets/'
$gh   = 'https://raw.githubusercontent.com/mrdoob/three.js/r170/examples/textures/planets/'

$manifest = [ordered]@{
  '8k_stars_milky_way.jpg'   = [string[]]@(($base+'8k_stars_milky_way.jpg'), ($base+'2k_stars_milky_way.jpg'))
  '8k_sun.jpg'               = [string[]]@(($base+'8k_sun.jpg'), ($base+'2k_sun.jpg'))
  '8k_mercury.jpg'           = [string[]]@(($base+'8k_mercury.jpg'), ($base+'2k_mercury.jpg'))
  '4k_venus_atmosphere.jpg'  = [string[]]@(($base+'4k_venus_atmosphere.jpg'), ($base+'2k_venus_atmosphere.jpg'))
  '8k_earth_daymap.jpg'      = [string[]]@(($base+'8k_earth_daymap.jpg'), ($base+'2k_earth_daymap.jpg'))
  '8k_earth_nightmap.jpg'    = [string[]]@(($base+'8k_earth_nightmap.jpg'), ($base+'2k_earth_nightmap.jpg'))
  '8k_earth_clouds.jpg'      = [string[]]@(($base+'8k_earth_clouds.jpg'), ($base+'2k_earth_clouds.jpg'))
  'earth_normal_2048.jpg'    = [string[]]@(($jsd+'earth_normal_2048.jpg'), ($gh+'earth_normal_2048.jpg'))
  'earth_specular_2048.jpg'  = [string[]]@(($jsd+'earth_specular_2048.jpg'), ($gh+'earth_specular_2048.jpg'))
  '8k_moon.jpg'              = [string[]]@(($base+'8k_moon.jpg'), ($base+'2k_moon.jpg'))
  '8k_mars.jpg'              = [string[]]@(($base+'8k_mars.jpg'), ($base+'2k_mars.jpg'))
  '8k_jupiter.jpg'           = [string[]]@(($base+'8k_jupiter.jpg'), ($base+'2k_jupiter.jpg'))
  '8k_saturn.jpg'            = [string[]]@(($base+'8k_saturn.jpg'), ($base+'2k_saturn.jpg'))
  '8k_saturn_ring_alpha.png' = [string[]]@(($base+'8k_saturn_ring_alpha.png'), ($base+'2k_saturn_ring_alpha.png'))
  '2k_uranus.jpg'            = [string[]]@(($base+'2k_uranus.jpg'))
  '2k_neptune.jpg'           = [string[]]@(($base+'2k_neptune.jpg'))
}

foreach ($name in $manifest.Keys) {
  $out = Join-Path $tex $name
  if ((Test-Path $out) -and ((Get-Item $out).Length -gt 20480)) {
    Write-Host ("SKIP  {0}  {1:N1} KB" -f $name, ((Get-Item $out).Length/1KB))
    continue
  }
  $ok = $false
  foreach ($url in $manifest[$name]) {
    Write-Host "FETCH $name <- $url"
    if (Test-Path $out) { Remove-Item -Force $out }
    & curl.exe -L --http1.1 --fail --retry 4 --retry-all-errors --retry-delay 3 --connect-timeout 30 --max-time 600 -sS -o $out $url
    if ($LASTEXITCODE -eq 0 -and (Test-Path $out)) {
      $len = (Get-Item $out).Length
      if ($len -gt 20480) {
        $ok = $true
        Write-Host ("  OK  {0:N1} KB" -f ($len/1KB))
        break
      } else {
        Write-Host ("  TOO SMALL: {0} bytes" -f $len)
      }
    } else {
      Write-Host ("  FAILED exit={0}" -f $LASTEXITCODE)
    }
  }
  if (-not $ok) { Write-Host "  !! UNAVAILABLE: $name" }
  Start-Sleep -Milliseconds 500
}

Write-Host ''
Write-Host 'FINAL DIRECTORY:'
Get-ChildItem $tex -File | Where-Object { $_.Name -notlike '_test*' } | Sort-Object Name |
  Select-Object Name, @{n='KB';e={[math]::Round($_.Length/1KB,1)}} | Format-Table -AutoSize | Out-String -Width 120 | Write-Host

$missing = @()
foreach ($n in $manifest.Keys) {
  $p = Join-Path $tex $n
  if (-not (Test-Path $p) -or (Get-Item $p).Length -le 20480) { $missing += $n }
}
if ($missing.Count -gt 0) { Write-Host ("VERIFY FAILED: missing or small -> " + ($missing -join ', ')) }
else { Write-Host 'VERIFY PASSED: all 16 textures present and > 20 KB' }
