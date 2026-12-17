<#
.SYNOPSIS
  Installs or updates configured XrmToolBox tools (tools.json + optional tools.local.json).
.PARAMETER Zip
  Zips to install instead of downloading from GitHub Releases.
.PARAMETER PluginsFolder
  Target Plugins folder. Default: %AppData%\MscrmTools\XrmToolBox\Plugins.
.PARAMETER Force
  Forces re-downloading and overwriting even if the installed version matches the latest release.
.PARAMETER PublicOnly
  Skips tools marked private: true even when GitHub credentials are available.
#>
param(
  [string[]]$Zip = @(),
  [string]$PluginsFolder = (Join-Path $env:APPDATA "MscrmTools\XrmToolBox\Plugins"),
  [switch]$Force,
  [switch]$PublicOnly
)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "common.ps1")

$tools = Get-XrmToolList $PSScriptRoot
$defaultDir = (Join-Path $env:APPDATA "MscrmTools\XrmToolBox\Plugins").TrimEnd('\')
if ($PluginsFolder.TrimEnd('\') -eq $defaultDir -and (Get-Process -Name XrmToolBox, "XrmToolBox.Cli" -ErrorAction SilentlyContinue)) {
  throw "XrmToolBox is running. Close it completely (Windows locks DLLs in use), then run this again."
}
if (-not (Test-Path $PluginsFolder)) { New-Item -ItemType Directory -Path $PluginsFolder -Force | Out-Null }

$hasGh = $false
if (Get-Command "gh" -ErrorAction SilentlyContinue) {
  & gh auth status *> $null
  if ($LASTEXITCODE -eq 0) { $hasGh = $true }
}
$token = if ($env:GH_TOKEN) { $env:GH_TOKEN } elseif ($env:GITHUB_TOKEN) { $env:GITHUB_TOKEN } else { $null }

$work = Join-Path ([IO.Path]::GetTempPath()) ("xtb-tools-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $work -Force | Out-Null
$zips = @($Zip | ForEach-Object { (Resolve-Path $_).Path })

if (-not $zips.Count) {
  foreach ($tool in $tools) {
    if ([bool]$tool.private) {
      if ($PublicOnly) {
        Write-Host ("  {0,-38} skipped (-PublicOnly)" -f $tool.name) -ForegroundColor DarkGray
        continue
      }
      if (-not $hasGh -and -not $token) {
        Write-Host ("  {0,-38} skipped (private — run 'gh auth login' then 'pnpm xrm')" -f $tool.name) -ForegroundColor Yellow
        continue
      }
    }
    $target = Join-Path $PluginsFolder $tool.files[0]
    $installedVer = if (Test-Path $target) { (Get-Item $target).VersionInfo.FileVersion } else { $null }
    try {
      $release = $null
      # A pinned tool ("tag" in tools.json) installs that release, so every laptop runs the same deploy tools.
      $releasePath = if ($tool.tag) { "releases/tags/$($tool.tag)" } else { "releases/latest" }
      if ($hasGh) {
        $relJson = & gh api "repos/$($tool.repo)/$releasePath" 2>$null
        if ($LASTEXITCODE -eq 0 -and $relJson) { $release = $relJson | ConvertFrom-Json }
      } elseif ($token) {
        $headers = @{ Authorization = "Bearer $token"; "User-Agent" = "PowerPlatform-XrmUpdater"; Accept = "application/vnd.github.v3+json" }
        $release = Invoke-RestMethod -Uri "https://api.github.com/repos/$($tool.repo)/$releasePath" -Headers $headers -UseBasicParsing
      } else {
        $release = Invoke-RestMethod -Uri "https://api.github.com/repos/$($tool.repo)/$releasePath" -UseBasicParsing
      }
      if (-not $release -or -not $release.tag_name) {
        Write-Host ("  {0,-38} (no published releases found in {1})" -f $tool.name, $tool.repo) -ForegroundColor DarkGray
        continue
      }
      $remoteTag = $release.tag_name
      if (-not $Force -and $installedVer -and (Get-XrmCleanVersion $installedVer) -ge (Get-XrmCleanVersion $remoteTag)) {
        Write-Host ("  {0,-38} up to date ({1} == remote {2})" -f $tool.name, $installedVer, $remoteTag) -ForegroundColor DarkGray
        continue
      }
      $currDisplay = if ($installedVer) { $installedVer } else { "not installed" }
      Write-Host ("  {0,-38} updating {1} -> {2}..." -f $tool.name, $currDisplay, $remoteTag) -ForegroundColor Yellow
      $downloadedZip = $null
      if ($hasGh) {
        & gh release download $remoteTag --repo $tool.repo --pattern "*.zip" --dir $work --clobber *> $null
        $downloadedZip = Get-ChildItem -Path $work -Filter "*.zip" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
      } elseif ($release.assets) {
        $asset = $release.assets | Where-Object { $_.name -like "*.zip" } | Select-Object -First 1
        if ($asset) {
          $destZip = Join-Path $work $asset.name
          if ($token) {
            $dlHeaders = @{ Authorization = "Bearer $token"; "User-Agent" = "PowerPlatform-XrmUpdater"; Accept = "application/octet-stream" }
            Invoke-WebRequest -Uri $asset.url -Headers $dlHeaders -OutFile $destZip -UseBasicParsing
          } else {
            Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $destZip -UseBasicParsing
          }
          $downloadedZip = Get-Item $destZip
        }
      }
      if ($downloadedZip -and (Test-Path $downloadedZip.FullName)) { $zips += $downloadedZip.FullName }
      else { Write-Host "    Warning: Could not download zip asset for $($tool.name)" -ForegroundColor Yellow }
    } catch {
      $msg = $_.Exception.Message
      if ($msg -match "404|Not Found") { Write-Host ("  {0,-38} (no published releases found in {1})" -f $tool.name, $tool.repo) -ForegroundColor DarkGray }
      else { Write-Host "Skipped $($tool.name): $msg" -ForegroundColor Yellow }
    }
  }
}

$installed = 0
$known = $tools | ForEach-Object { $_.files } | Select-Object -Unique
foreach ($zipFile in $zips) {
  $unpacked = Join-Path $work ([IO.Path]::GetFileNameWithoutExtension($zipFile))
  Expand-Archive -Path $zipFile -DestinationPath $unpacked -Force
  foreach ($dll in Get-ChildItem -Path $unpacked -Filter *.dll -Recurse | Where-Object { $known -contains $_.Name }) {
    $base = [IO.Path]::GetFileNameWithoutExtension($dll.Name)
    Get-ChildItem -Path $PluginsFolder -Filter "$base (*).dll" -ErrorAction SilentlyContinue | Remove-Item -Force
    $target = Join-Path $PluginsFolder $dll.Name
    Copy-Item -Path $dll.FullName -Destination $target -Force
    if ($env:OS -eq "Windows_NT") { Unblock-File -Path $target }
    Write-Host ("  {0,-38} {1}" -f $dll.Name, (Get-Item $target).VersionInfo.FileVersion) -ForegroundColor Green
    $installed++
  }
}
Remove-Item -Path $work -Recurse -Force -ErrorAction SilentlyContinue
if ($installed -gt 0) { Write-Host "`nInstalled $installed file(s) into $PluginsFolder." -ForegroundColor Green }
else { Write-Host "`nAll reachable tools are up to date." -ForegroundColor Green }
