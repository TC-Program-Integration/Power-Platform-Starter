<#
.SYNOPSIS
  Updates configured XrmToolBox plugins, ensures the xtb CLI shim, then starts XrmToolBox.
.DESCRIPTION
  Runs tools\xrmtoolbox\install.ps1 so plugins update before XrmToolBox locks them, then starts XrmToolBox.exe.
#>
param(
  [switch]$Force,
  [switch]$UpdateOnly,
  [switch]$PublicOnly,
  [string]$PluginsFolder = (Join-Path $env:APPDATA "MscrmTools\XrmToolBox\Plugins"),
  [string]$XrmToolBoxExe = ""
)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "common.ps1")

$defaultDir = (Join-Path $env:APPDATA "MscrmTools\XrmToolBox\Plugins").TrimEnd('\')
if ($PluginsFolder.TrimEnd('\') -eq $defaultDir -and (Get-Process -Name XrmToolBox, "XrmToolBox.Cli" -ErrorAction SilentlyContinue)) {
  Write-Host "`n[!] XrmToolBox is already running and locking plugin DLLs." -ForegroundColor Yellow
  Write-Host "    Close XrmToolBox to check for and apply plugin updates.`n" -ForegroundColor Yellow
  exit 0
}

Write-Host "== Checking XrmToolBox plugins..." -ForegroundColor Cyan
& (Join-Path $PSScriptRoot "install.ps1") -PluginsFolder $PluginsFolder -Force:$Force -PublicOnly:$PublicOnly
if ($UpdateOnly) { exit 0 }

$xrmExe = Find-XrmToolBoxExe $XrmToolBoxExe
if (-not $xrmExe) {
  Write-Host "== Downloading XrmToolBox..." -ForegroundColor Cyan
  try { $xrmExe = Install-XrmToolBoxHost } catch { Write-Host "[!] Could not download XrmToolBox: $($_.Exception.Message)" -ForegroundColor Yellow }
}
if ($xrmExe) {
  [void](Ensure-XtbShim $xrmExe)
  [void](Ensure-XrmDesktopShortcut $xrmExe $PSCommandPath)
}
if (-not $xrmExe) {
  Write-Host "`n[!] XrmToolBox.exe was not found automatically." -ForegroundColor Red
  Write-Host "    Download XrmToolBox and unzip it into `$HOME\XrmToolBox, then run this command again.`n" -ForegroundColor Yellow
  exit 1
}

Write-Host "`n== Starting XrmToolBox...`n   Path: $xrmExe`n" -ForegroundColor Cyan
Start-Process -FilePath $xrmExe
