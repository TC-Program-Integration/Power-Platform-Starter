# Node and pnpm for setup.ps1: finds a mixed-up install (a Node that is not 24, a pnpm that does not
# run, nvm in the way) and, once you agree, clears it and installs Node 24 and pnpm the scoop way.
# Dot-sourced by setup.ps1 and doctor.ps1 after helpers.ps1; it does nothing on its own.

# The Node version the project uses (also in .nvmrc and package.json "engines") and the exact
# version installed with scoop: nodejs-lts moves on to the next version over time.
$script:NodeMajor = 24
$script:NodeVersion = "24.21.0"

# The first run of pnpm through corepack downloads the pinned pnpm and, in a terminal, asks "Do you want
# to continue? [Y/n]". Runs and Verify hide that output, so the setup would wait for an answer nobody
# can see. Every command started by the setup inherits this variable: the download goes ahead unasked.
$env:COREPACK_ENABLE_DOWNLOAD_PROMPT = "0"

function Major($version) { [int](($version -replace "^v", "").Split(".")[0]) }

# Where every copy of a command is, in PATH order ("none" when there is none).
function Where-All($name) {
  $found = @(Get-Command $name -All -ErrorAction SilentlyContinue | ForEach-Object { $_.Source })
  if ($found.Count -eq 0) { return "none" }
  return $found -join "; "
}

# User PATH entries and variables that belong to nvm (nvm-windows and its shim folders).
function Test-NvmPath($entry) { $entry -match "\\nvm(\\|$)|\\Author\\|nvm4w" -or ($env:NVM_SYMLINK -and $entry -eq $env:NVM_SYMLINK) }

# What is wrong with Node and pnpm right now, as sentences; empty when Node 24 and pnpm both run.
function Find-NodeProblems {
  $problems = New-Object System.Collections.ArrayList
  if (Runs "node") {
    $version = (Verify node).Split("`n")[0]
    if ((Major $version) -ne $script:NodeMajor) { [void]$problems.Add("node is $version; this project uses Node $script:NodeMajor (found: $(Where-All node))") }
  }
  elseif (Has "node") { [void]$problems.Add("node is there but does not run (found: $(Where-All node))") }
  if ((Has "pnpm") -and -not (Runs "pnpm")) { [void]$problems.Add("pnpm is there but does not run (found: $(Where-All pnpm))") }
  if ($problems.Count -gt 0 -and ((Has "nvm") -or $env:NVM_HOME)) { [void]$problems.Add("nvm manages Node here, and its security check blocks tools it did not install") }
  return , $problems
}

# Asks before changing anything; -Clean on the command line answers yes.
function Confirm-Clean($problems, [switch]$Yes) {
  Write-Host "`n   Node and pnpm are mixed up on this laptop:" -ForegroundColor Yellow
  foreach ($problem in $problems) { Write-Host "     - $problem" -ForegroundColor Yellow }
  Write-Host @"

   Setup can clear them and install Node $script:NodeMajor and pnpm the scoop way:
     - scoop uninstall nvm (with the Node versions it installed), nodejs, nodejs-lts and pnpm
     - remove nvm's folders from your user PATH and its NVM_HOME / NVM_SYMLINK variables
     - then install Node $script:NodeVersion with scoop (held at 24) and pnpm through corepack
   Other projects that used nvm will use this Node $script:NodeMajor too.
"@
  if ($Yes) { return $true }
  return ((Read-Host "   Clear and reinstall now? (y/N)") -match "^(y|yes)$")
}

# Removes nvm, the scoop Node packages and scoop's pnpm, and nvm's PATH entries and variables, so
# that Node 24 can be installed cleanly. Changes the user PATH for every new terminal, not just this one.
function Reset-NodeTools {
  $installed = (scoop list 6>&1 | Out-String)
  foreach ($app in "nvm", "nodejs", "nodejs-lts", "pnpm") {
    if ($installed -match "(?m)^\s*$app\s") {
      scoop unhold $app *> $null
      Run "scoop uninstall $app" { scoop uninstall $app --purge }
    }
  }
  $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
  $kept = @($userPath -split ";" | Where-Object { $_ -and -not (Test-NvmPath $_) })
  if ($kept.Count -ne @($userPath -split ";" | Where-Object { $_ }).Count) {
    [Environment]::SetEnvironmentVariable("Path", ($kept -join ";"), "User")
    Ok "removed nvm's folders from your user PATH"
  }
  foreach ($name in "NVM_HOME", "NVM_SYMLINK") {
    if ([Environment]::GetEnvironmentVariable($name, "User")) { [Environment]::SetEnvironmentVariable($name, $null, "User") }
    Remove-Item "Env:$name" -ErrorAction SilentlyContinue
  }
  Refresh-Path
  $left = Where-All node
  if ($left -ne "none") { Note "Another Node is still on the PATH ($left), installed outside scoop. Uninstall it in Windows Settings > Apps if setup stops at the Node step." }
}

# Installs Node 24 with scoop when there is no Node, then checks the version.
function Install-Node {
  if (-not (Has "node")) {
    Run "scoop install nodejs-lts@$script:NodeVersion" { scoop install "nodejs-lts@$script:NodeVersion" } -Retries 1
    scoop hold nodejs-lts *> $null
    Refresh-Path
  }
  $version = (Verify node).Split("`n")[0]
  if ((Major $version) -ne $script:NodeMajor) { throw "node $version found; this project uses Node $script:NodeMajor. Run setup.cmd -Clean to clear it and install Node $script:NodeMajor." }
  return $version
}

# Gets a working pnpm: corepack (part of Node 24) runs the version package.json pins; scoop's pnpm
# is the fallback. Nothing is installed with npm.
function Install-Pnpm {
  if (Runs "pnpm") { return }
  if (Runs "corepack") {
    try { Run "corepack enable pnpm" { corepack enable pnpm } } catch { Note $_.Exception.Message.Split("`n")[0] }
    Refresh-Path
  }
  if (-not (Runs "pnpm")) { Run "scoop install pnpm" { scoop install pnpm } -Retries 1; Refresh-Path }
}

# Runs node and pnpm in a new PowerShell given only the PATH saved in Windows, as a new terminal
# gets it: what works only in this window would fail tomorrow.
function Test-NewTerminal {
  $probe = "`$env:Path = '$((Get-SavedPath) -replace "'", "''")'; node --version; pnpm --version"
  $shell = if (Has "pwsh") { "pwsh" } else { "powershell" }
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try { $lines = @(& $shell -NoProfile -Command $probe 2>&1 | ForEach-Object { "$_".Trim() } | Where-Object { $_ }) }
  finally { $ErrorActionPreference = $previous }
  $text = $lines -join " | "
  if ($LASTEXITCODE -ne 0 -or -not ($lines -match "^v$script:NodeMajor\.")) {
    throw "Node $script:NodeMajor or pnpm does not work in a new terminal: $text"
  }
  return $text
}
