<#
.SYNOPSIS
  Sets up a work laptop and this project in one go. No administrator rights needed.
.DESCRIPTION
  Installs missing tools (Scoop, PowerShell 7, Git, Node 24, pnpm, uv, Python, pac, XrmToolBox).
  Safe to run again. Run via setup.cmd from the project folder.
.PARAMETER Doctor
  Checks without installing or changing anything; writes doctor-report.txt.
.PARAMETER Clean
  When Node/pnpm are mixed up, uninstalls nvm and Scoop runtimes, then reinstalls Node 24 and pnpm.
.PARAMETER SkipBrowser
  Does not download Playwright Chromium; uses Microsoft Edge for browser tests.
#>
param(
  [switch]$SkipBrowser,
  [switch]$Doctor,
  [switch]$Clean
)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
# Tools print UTF-8; read it as UTF-8, not the old console code page (garbled boxes and arrows).
[Console]::OutputEncoding = $OutputEncoding = [Text.Encoding]::UTF8
# Disable interactive prompts so setup runs unattended without hanging
$env:COREPACK_ENABLE_DOWNLOAD_PROMPT = "0"
$env:GIT_TERMINAL_PROMPT = "0"
$helpers = Join-Path $PSScriptRoot "tools\setup\helpers.ps1"
if (-not (Test-Path $helpers)) { throw "tools\setup\helpers.ps1 is missing. Unzip the whole project and run setup.cmd from its folder." }
. $helpers
foreach ($part in "powershell", "node", "pac", "xrm") { . (Join-Path $PSScriptRoot "tools\setup\$part.ps1") }
if ($Doctor) {
  . (Join-Path $PSScriptRoot "tools\setup\doctor.ps1")
  $problems = Invoke-Doctor $PSScriptRoot
  exit [int]($problems -gt 0)
}

$log = Join-Path $PSScriptRoot "setup.log"
try { Start-Transcript -Path $log -Force | Out-Null } catch { $log = $null }
$script:pnpmReady = $false

try {
  Step "0. Checks before installing"
  Preflight $PSScriptRoot

  Step "1. Scoop (installs tools into your own folder)"
  Guard "Scoop" -Critical {
    Refresh-Path
    if (Has "scoop") { Ok "scoop $(Verify scoop)" }
    elseif (Test-Path "$HOME\scoop") {
      throw "The folder $HOME\scoop exists but 'scoop' is not found. Add $HOME\scoop\shims to your PATH (https://tc-program-integration.github.io/docs/internal/guide/2-set-up/01-install/, section 1) and run setup.cmd again."
    }
    else {
      try { Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser -Force }
      catch { Note "Could not set the execution policy (your organization manages it); Scoop may still work." }
      Invoke-RestMethod -Uri https://get.scoop.sh | Invoke-Expression
      Refresh-Path
      Ok "scoop $(Verify scoop) installed"
    }
  }

  Step "2. PowerShell 7 (pwsh) and terminal tools"
  Install-PowerShellSuite $PSScriptRoot

  Step "3. Git and GitHub CLI"
  Guard "Git" -Critical {
    if (-not (Has "git")) { Run "scoop install git" { scoop install git } -Retries 1; Refresh-Path }
    Ok "git: $(Verify git)"
  }
  Guard "GitHub CLI (gh)" {
    if (-not (Has "gh")) { Run "scoop install gh" { scoop install gh } -Retries 1; Refresh-Path }
    if (Has "gh") {
      & gh auth status *> $null
      if ($LASTEXITCODE -eq 0) {
        Ok "gh: $(Verify gh) (signed in)"
      } else {
        Note "gh is installed, but not signed in. Run 'gh auth login' to access the team's private plugins and repos."
      }
    }
  }

  Step "4. Node $script:NodeMajor"
  Guard "Node" -Critical {
    $problems = Find-NodeProblems
    if ($problems.Count -gt 0) {
      if (-not (Confirm-Clean $problems -Yes:$Clean)) { throw "Node or pnpm are mixed up (listed above). Run setup.cmd -Clean to clear them, or fix them yourself, then run setup.cmd again." }
      Reset-NodeTools
    }
    Ok "node $(Install-Node)"
  }

  Step "5. pnpm"
  Guard "pnpm" -Critical {
    Install-Pnpm
    Ok "pnpm $(Verify pnpm)"
  }
  Guard "Node and pnpm in a new terminal" { Ok "in a new terminal too: $(Test-NewTerminal)" }

  Step "6. uv and Python"
  Guard "uv and Python" -Critical {
    if (-not (Has "uv")) { Run "scoop install uv" { scoop install uv } -Retries 1; Refresh-Path }
    Ok "uv: $(Verify uv)"
    Run "uv python install" { uv python install 3.12 } -Retries 1
    Ok "Python 3.12 is available to uv"
  }

  Step "7. Project packages"
  Guard "JavaScript packages (pnpm install)" {
    try { Run "pnpm install" { pnpm install --prefer-offline } -Retries 1 }
    catch {
      Note "Retrying pnpm install from local cache (--offline)..."
      Run "pnpm install --offline" { pnpm install --offline }
    }
    $script:pnpmReady = $true
    Ok "JavaScript packages installed"
  }
  Guard "Python tools (uv sync)" {
    Run "uv sync" { uv sync } -Retries 1
    Ok "Python tools installed (.venv)"
  }

  Step "8. Browser for the browser tests"
  Install-Browser -Skip:$SkipBrowser -PnpmReady:$script:pnpmReady

  Step "9. Power Platform CLI (pac)"
  Install-PacTool

  Step "10. XrmToolBox and team plugins"
  Install-XrmTooling $PSScriptRoot

  Step "11. Check"
  if (-not $script:pnpmReady) { Note "Skipped: the packages are not installed." }
  else {
    Guard "Offline tests (pnpm test)" {
      Run "pnpm test" { pnpm test }
      Ok "the offline tests pass"
    }
  }
}
catch {
  if ($_.Exception.Message -ne "ABORT") { Write-Line Red "FAIL" $_.Exception.Message; Add-Result "FAIL" $_.Exception.Message }
  else { Write-Host "`nStopped: the steps after this one need it." -ForegroundColor Red }
}
finally {
  $failed = Show-Summary $log
  Complete-GitHubSetup $PSScriptRoot
  try { Stop-Transcript | Out-Null } catch { }
}

if ($failed -gt 0) {
  Write-Host "`nSetup did not finish. Fix the step marked FAIL (see 'What to do'), then run setup.cmd again: it continues where it stopped." -ForegroundColor Red
  exit 1
}
Write-Host @"

Setup finished. Open a NEW terminal so every tool is on the PATH, then:
  pac auth create --environment https://<org>.crm3.dynamics.com   (sign in to Dataverse once)
  pnpm xrm                                                        (open XrmToolBox with the team's tools)
  pnpm new:feature site-visit "Site visit"                         (try the starter)
  pnpm dv:preview site-visit                                      (preview at http://localhost:5600)

Tip: An 'XrmToolBox' shortcut has been added to your Desktop.
     Right-click it and choose 'Pin to taskbar' for 1-click access anytime!
"@
