# Report-only check of a laptop and this project: setup.cmd -Doctor. Installs and changes nothing.
# Dot-sourced by setup.ps1 after helpers.ps1.
. (Join-Path $PSScriptRoot "..\xrmtoolbox\common.ps1")

$script:findings = New-Object System.Collections.ArrayList

function Report($area, $status, $text, $fix = "") {
  [void]$script:findings.Add([pscustomobject]@{ Area = $area; Status = $status; Text = $text; Fix = $fix })
  $color = @{ ok = "Green"; note = "Yellow"; FAIL = "Red" }[$status]
  Write-Line $color $status ("{0,-16} {1}" -f $area, $text)
  if ($fix) { Write-Host "         What to do: $fix" -ForegroundColor Yellow }
}

function Check-Tool($name, $why, [scriptblock]$tooOld = { $false }, [string[]]$arguments = @("--version")) {
  if (-not (Has $name)) { Report $name "FAIL" "not found ($why)" "Run setup.cmd, which installs it, then open a new terminal."; return }
  try {
    $version = (Verify $name $arguments).Split("`n")[0]
    if (& $tooOld $version) { Report $name "FAIL" "$version is too old" "Run setup.cmd again after updating it (scoop update $name)." }
    else { Report $name "ok" $version }
  }
  catch { Report $name "FAIL" $_.Exception.Message.Split("`n")[0] (Get-Hint $_.Exception.Message) }
}

function Invoke-Doctor($root) {
  Step "Doctor: checking without changing anything"
  Report "Windows" "ok" ("{0}, PowerShell {1}" -f [Environment]::OSVersion.VersionString, $PSVersionTable.PSVersion)
  $policy = Get-ExecutionPolicy -Scope CurrentUser
  if ($policy -in "Restricted", "AllSigned") { Report "Exec. policy" "note" "CurrentUser is $policy" "Start scripts with setup.cmd, which bypasses it for this window only." }
  else { Report "Exec. policy" "ok" "CurrentUser is $policy" }

  $before = $script:results.Count
  Preflight $root
  foreach ($note in $script:results | Select-Object -Skip $before) {
    [void]$script:findings.Add([pscustomobject]@{ Area = "Before install"; Status = "note"; Text = $note.Text; Fix = "" })
  }

  Refresh-Path
  Check-Tool "scoop" "installs the other tools"
  Check-Tool "pwsh" "PowerShell 7 (modern cross-platform shell)"
  Check-Tool "rg" "ripgrep (fast search)"
  Check-Tool "fzf" "fuzzy finder"
  Check-Tool "zoxide" "directory jumper"
  Check-Tool "starship" "terminal prompt"
  Check-Tool "git" "version control"
  Check-Tool "gh" "GitHub CLI (downloads private plugins)"
  Check-Tool "node" "runs the build and tests"
  Check-Tool "pnpm" "installs packages, runs commands"
  Check-Tool "uv" "Python tools and flows"
  if (Has "uv") {
    try { Report "python" "ok" ("uv uses " + (Verify uv @("run", "--no-project", "python", "--version")).Split("`n")[-1]) }
    catch { Report "python" "FAIL" "uv cannot run Python" "Run: uv python install 3.12" }
  }
  foreach ($problem in (Find-NodeProblems)) { Report "Node/pnpm" "FAIL" $problem "Run setup.cmd: it lists what is wrong and offers to clear it (setup.cmd -Clean does it without asking)." }
  if ((Runs "node") -and (Runs "pnpm")) {
    try { Report "new terminal" "ok" (Test-NewTerminal) }
    catch { Report "new terminal" "FAIL" $_.Exception.Message.Split("`n")[0] "Run setup.cmd -Clean." }
  }
  Check-Tool "pac" "Dataverse checks and sign-in" -arguments @("help")

  if (Has "pac") {
    try {
      $auth = Verify pac @("auth", "list")
      if ($auth -match "\*") { Report "pac sign-in" "ok" "an active profile is selected" }
      else { Report "pac sign-in" "FAIL" "no active profile" "pac auth create --environment https://<org>.crm3.dynamics.com" }
    }
    catch { Report "pac sign-in" "FAIL" "pac auth list failed" (Get-Hint $_.Exception.Message) }
  }

  $xrm = Find-XrmToolBoxExe
  if ($xrm) {
    Report "XrmToolBox" "ok" $xrm
    $cli = Join-Path (Split-Path $xrm -Parent) "XrmToolBox.Cli.exe"
    if ((Test-Path $cli) -and (Has "xtb")) { Report "xtb CLI" "ok" $cli }
    elseif (Test-Path $cli) { Report "xtb CLI" "note" "XrmToolBox.Cli.exe present; xtb shim not on PATH" "Run 'pnpm xrm' to refresh the xtb shim." }
    else { Report "xtb CLI" "note" "not present (upstream XrmToolBox installed)" "Install TC-Program-Integration/XrmToolBox release for CLI workflows." }
  } else {
    Report "XrmToolBox" "note" "not found" "Run setup.cmd: it downloads XrmToolBox automatically."
  }

  $pluginsDir = Join-Path $env:APPDATA "MscrmTools\XrmToolBox\Plugins"
  $status = Get-XrmToolInstallStatus (Join-Path $root "tools\xrmtoolbox") $pluginsDir
  if ($status.PublicMissing.Count -eq 0) { Report "Public plugins" "ok" "all $($status.PublicTotal) installed in $pluginsDir" }
  else { Report "Public plugins" "note" ("missing: " + ($status.PublicMissing -join ", ")) "Run 'pnpm xrm' or 'tools\xrmtoolbox\install.cmd'." }
  if ($status.PrivateTotal -gt 0) {
    if ($status.PrivateMissing.Count -eq 0) { Report "Private plugins" "ok" "all $($status.PrivateTotal) installed in $pluginsDir" }
    else { Report "Private plugins" "note" ("missing: " + ($status.PrivateMissing -join ", ")) "Sign in with 'gh auth login' then run 'pnpm xrm'." }
  }

  if (Test-Path (Join-Path $root "node_modules")) { Report "Packages" "ok" "node_modules is installed" }
  else { Report "Packages" "FAIL" "node_modules is missing" "Run: pnpm install" }
  if (Test-Path (Join-Path $root ".venv")) { Report "Python env" "ok" ".venv is installed" }
  else { Report "Python env" "FAIL" ".venv is missing" "Run: uv sync" }
  foreach ($name in "HTTPS_PROXY", "HTTP_PROXY", "NODE_EXTRA_CA_CERTS") {
    $value = [Environment]::GetEnvironmentVariable($name)
    if ($value) { Report "Network" "note" "$name is set to $value" }
  }

  $report = Join-Path $root "doctor-report.txt"
  $lines = $script:findings | ForEach-Object { "{0,-5} {1,-16} {2}{3}" -f $_.Status, $_.Area, $_.Text, $(if ($_.Fix) { "`n      What to do: $($_.Fix)" } else { "" }) }
  ("Doctor report, $(Get-Date -Format s), $root", "") + $lines | Set-Content -Path $report -Encoding UTF8
  $failed = @($script:findings | Where-Object { $_.Status -eq "FAIL" }).Count
  Write-Host "`nWrote $report. $failed problem(s). Send that file to whoever helps you with setup." -ForegroundColor Cyan
  return $failed
}
