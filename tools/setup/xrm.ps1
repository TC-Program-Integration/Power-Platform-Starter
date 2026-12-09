# XrmToolBox, browser fallback, and GitHub plugin setup for setup.ps1.
# Dot-sourced by setup.ps1 after helpers.ps1.
. (Join-Path $PSScriptRoot "..\xrmtoolbox\common.ps1")

$script:teamPluginsPending = $false
$script:teamPluginsReason = ""

function Test-EdgeInstalled {
  foreach ($base in ${env:ProgramFiles(x86)}, $env:ProgramFiles, $env:LOCALAPPDATA) {
    if ($base -and (Test-Path (Join-Path $base "Microsoft\Edge\Application\msedge.exe"))) { return $true }
  }
  return [bool](Get-Command "msedge" -ErrorAction SilentlyContinue)
}

function Test-GhSignedIn {
  if (-not (Has "gh")) { return $false }
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try { & gh auth status *> $null; return ($LASTEXITCODE -eq 0) }
  catch { return $false }
  finally { $ErrorActionPreference = $previous; $global:LASTEXITCODE = 0 }
}

function Install-Browser([switch]$Skip, [bool]$PnpmReady) {
  if ($Skip) {
    Ok "skipped (-SkipBrowser); browser tests use Microsoft Edge"
    Add-Result "ok" "Chromium for the browser tests (using Microsoft Edge)"
    return
  }
  if (-not $PnpmReady) { Note "Skipped: the packages are not installed."; return }
  try {
    Run "playwright install" { pnpm exec playwright install chromium } -Retries 1
    Ok "Chromium downloaded"
    Add-Result "ok" "Chromium for the browser tests"
  } catch {
    $msg = $_.Exception.Message
    $hasEdge = Test-EdgeInstalled
    Write-Host "`n   [Browser status] Playwright could not download standalone Chromium (often blocked by IT/proxy)." -ForegroundColor Yellow
    if ($hasEdge) {
      Write-Host "   [Fallback ready] Microsoft Edge is installed. playwright.config.ts uses Edge by default for pnpm test:e2e." -ForegroundColor Cyan
      if ([Environment]::IsUserInteractive -and -not $env:CI) {
        $reply = Read-Host "   Use Microsoft Edge for browser tests instead and continue? [Y/n]"
        if ([string]::IsNullOrWhiteSpace($reply) -or $reply -match '^[Yy]') {
          Ok "using Microsoft Edge for browser tests (Chromium download blocked)"
          Add-Result "ok" "Chromium for the browser tests (using Microsoft Edge)"
          return
        }
      }
      $hint = "Run .\setup.cmd -SkipBrowser to use Microsoft Edge instead."
    } else {
      $hint = Get-Hint $msg
    }
    Write-Line Red "FAIL" "Chromium for the browser tests"
    Write-Host ("         " + $msg.Split("`n")[0]) -ForegroundColor Red
    Write-Host ("         What to do: " + $hint) -ForegroundColor Yellow
    Add-Result "FAIL" ("Chromium for the browser tests - " + $msg.Split("`n")[0])
  }
}

function Install-XrmTooling($root) {
  $xrm = Find-XrmToolBoxExe
  if ($xrm) {
    Ok "XrmToolBox is already installed ($xrm)"
  } else {
    Guard "XrmToolBox" {
      $xrm = Install-XrmToolBoxHost
      if (-not $xrm) { throw "XrmToolBox.exe missing after extraction." }
      Ok "XrmToolBox installed to $(Split-Path $xrm -Parent)"
    }
  }

  $shim = Ensure-XtbShim $xrm
  if ($shim) { Ok "xtb CLI shim ready ($shim)" }

  $toolsDir = Join-Path $root "tools\xrmtoolbox"
  $pluginsDir = Join-Path $env:APPDATA "MscrmTools\XrmToolBox\Plugins"
  try {
    & (Join-Path $toolsDir "install.ps1")
  } catch {
    $script:teamPluginsPending = $true
    $script:teamPluginsReason = $_.Exception.Message
    Note "Plugin update incomplete: $($_.Exception.Message)"
  }

  $status = Get-XrmToolInstallStatus $toolsDir $pluginsDir
  if ($status.PublicMissing.Count -eq 0) {
    Ok "public XrmToolBox plugins are up to date ($($status.PublicTotal) configured)"
  } else {
    Note ("Some public XrmToolBox plugins are missing: " + ($status.PublicMissing -join ", "))
  }

  if ($status.PrivateMissing.Count -eq 0) {
    if (-not $script:teamPluginsPending) { Add-Result "ok" "XrmToolBox plugins" }
    if ($status.PrivateTotal -gt 0) { Ok "private XrmToolBox plugins are up to date" }
  } else {
    $script:teamPluginsPending = $true
    $script:teamPluginsReason = "private plugins require GitHub sign-in: " + ($status.PrivateMissing -join ", ")
    Note "Private plugins deferred ($($status.PrivateMissing -join ', ')): sign in to GitHub at the end of setup."
  }

  Guard "Desktop shortcut for XrmToolBox" {
    if (Ensure-XrmDesktopShortcut $xrm (Join-Path $toolsDir "launch.ps1") -Force) {
      Ok "XrmToolBox shortcut created on Desktop"
    }
  }
}

function Complete-GitHubSetup($root) {
  $ghSignedIn = Test-GhSignedIn
  if ($ghSignedIn -and -not $script:teamPluginsPending) { return }
  Write-Host "`n== GitHub & Private XrmToolBox Plugins" -ForegroundColor Cyan
  if (-not $ghSignedIn) {
    Write-Host "   Status: GitHub CLI (gh) is installed, but not signed in yet." -ForegroundColor Yellow
  } elseif ($script:teamPluginsPending) {
    Write-Host "   Status: Private plugins pending ($script:teamPluginsReason)." -ForegroundColor Yellow
  }
  if ((Has "gh") -and [Environment]::UserInteractive -and -not $env:CI) {
    $answer = Read-Host "   Sign in to GitHub now (gh auth login) and install private plugins? [y/N]"
    if ($answer -match '^[Yy]') {
      if (-not $ghSignedIn) { & gh auth login }
      if (Test-GhSignedIn) {
        try {
          & (Join-Path $root "tools\xrmtoolbox\install.ps1")
          Ok "GitHub signed in and private plugins installed"
          return
        } catch {
          Write-Line Yellow "note" "Plugin download failed: $($_.Exception.Message)"
        }
      }
    }
  }
  Write-Host @"

   Action needed — finish GitHub & private XrmToolBox plugins (optional for public plugins):
     1. Ensure your network/VPN can reach https://github.com
     2. gh auth login          (sign in to GitHub in your browser)
     3. pnpm xrm               (downloads private plugins and opens XrmToolBox)
"@ -ForegroundColor Yellow
}
