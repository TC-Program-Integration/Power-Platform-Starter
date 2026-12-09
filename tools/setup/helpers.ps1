# Helpers for setup.ps1: step reporting, running commands, explaining failures, checks before installing.
# Dot-sourced by setup.ps1; it does nothing on its own.

$script:results = New-Object System.Collections.ArrayList
$script:current = ""

function Write-Line($color, $tag, $text) { Write-Host ("   {0,-5} {1}" -f $tag, $text) -ForegroundColor $color }
function Add-Result($status, $text) { [void]$script:results.Add([pscustomobject]@{ Step = $script:current; Status = $status; Text = $text }) }
function Step($text) { Write-Host "`n== $text" -ForegroundColor Cyan; $script:current = $text }
function Ok($text) { Write-Line Green "ok" $text }
function Note($text) { Write-Line Yellow "note" $text; Add-Result "note" $text }
function Has($name) { [bool](Get-Command $name -ErrorAction SilentlyContinue) }

function Find-XrmToolBox {
  $candidates = @(
    (Join-Path $HOME "XrmToolBox\XrmToolBox.exe"),
    (Join-Path $HOME "Downloads\XrmToolbox\XrmToolBox.exe"),
    (Join-Path $HOME "Downloads\XrmToolBox\XrmToolBox.exe"),
    (Join-Path $HOME "scoop\apps\xrmtoolbox\current\XrmToolBox.exe"),
    "C:\Tools\XrmToolBox\XrmToolBox.exe",
    "C:\XrmToolBox\XrmToolBox.exe"
  )
  foreach ($c in $candidates) { if (Test-Path $c) { return $c } }
  $cmd = Get-Command "XrmToolBox.exe" -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $found = Get-ChildItem -Path "$HOME\Downloads", "$HOME" -Filter "XrmToolBox.exe" -Recurse -Depth 3 -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($found) { return $found.FullName }
  return $null
}

# Whether a tool is there AND runs: a shim can exist and still fail.
function Runs($name) {
  if (-not (Has $name)) { return $false }
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try { & $name --version *> $null; return ($LASTEXITCODE -eq 0) }
  catch { return $false }
  finally { $ErrorActionPreference = $previous; $global:LASTEXITCODE = 0 }
}

# A tool installed a moment ago is not on this window's PATH yet: re-read the PATH from Windows.
# The registry's values are read with %VARIABLES% (such as %NVM_SYMLINK%) expanded, as Windows does.
function Get-SavedPath {
  $machine = (Get-Item "HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Environment").GetValue("Path")
  $user = (Get-Item "HKCU:\Environment").GetValue("Path")
  return "$machine;$user"
}
function Refresh-Path { $env:Path = "$(Get-SavedPath);$HOME\scoop\shims;$HOME\.dotnet\tools" }

# What to do about a failure, chosen from the text of its error message. The first match wins.
$script:hints = @(
  @{ Match = "NVM4306|NVM blocked|delegated command could not be trusted"
     Text = "nvm's security check blocked a tool that nvm did not install itself. This script never changes nvm's security settings. Run setup.cmd -Clean: it clears nvm and installs Node 24 and pnpm with scoop (it asks first without -Clean). If nvm is managed for you, ask your administrator first." },
  @{ Match = "is not installed for this Node.js version"
     Text = "This project uses Node 24, which includes pnpm through corepack. Run setup.cmd -Clean to clear the other Node and install Node 24." },
  @{ Match = "not digitally signed|UnauthorizedAccess|execution polic"
     Text = "Windows blocked a script. Start the setup with setup.cmd (not setup.ps1), or run Unblock-File on the file named above." },
  @{ Match = "administrator|elevated"
     Text = "Scoop will not install from an administrator window. Close it, open a normal PowerShell and run setup.cmd again." },
  @{ Match = "ENOTFOUND|ETIMEDOUT|ECONNRESET|ECONNREFUSED|certificate|SSL|proxy|HTTP 40[37]|timed out|could not resolve|unable to connect|remote name|connection was closed"
     Text = "A download failed. Check the internet connection and try another network (no VPN), then run setup.cmd again. On a company network the proxy or a certificate may block it: send the message above to IT. Do not turn off certificate checks." },
  @{ Match = "EPERM|symlink|symbolic link|privilege"
     Text = "Windows blocked a symbolic link. Turn on Developer Mode (Settings > System > For developers), then run setup.cmd again." },
  @{ Match = "ENOSPC|not enough space|no space left"
     Text = "The disk is full. Free some space, then run setup.cmd again." },
  @{ Match = "ENAMETOOLONG|MAX_PATH|path too long|too long"
     Text = "A path is too long. Move the project to a short folder such as C:\work\ and run setup.cmd there." },
  @{ Match = "EBUSY|EACCES|Access is denied|being used by another process|virus"
     Text = "A file is in use or protected. Close VS Code, other terminals and sync apps (OneDrive), allow this folder in the antivirus if IT permits, then run setup.cmd again." }
)

function Get-Hint($text) {
  foreach ($hint in $script:hints) { if ($text -match $hint.Match) { return $hint.Text } }
  return "Read the message above. The full output is in setup.log (project folder): send that file to whoever helps you with setup."
}

# Runs a command, shows its output as it comes and keeps it. Throws, with that output in the message
# (so Get-Hint can read it), when the exit code is not 0. -Retries repeats it for a flaky network.
function Run($label, [scriptblock]$command, [int]$Retries = 0) {
  for ($attempt = 0; $attempt -le $Retries; $attempt++) {
    if ($attempt -gt 0) { Write-Line Yellow "retry" "$label, in 3 seconds"; Start-Sleep -Seconds 3 }
    $captured = New-Object System.Collections.ArrayList
    $global:LASTEXITCODE = 0
    $previous = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try { $null | & $command 2>&1 | ForEach-Object { $line = "$_"; Write-Host $line; [void]$captured.Add($line) } }
    finally { $ErrorActionPreference = $previous }
    if ($LASTEXITCODE -eq 0) { return }
  }
  throw "$label failed (exit code $LASTEXITCODE).`n$($captured -join "`n")"
}

# Proves that an installed tool really runs (a tool can be on the PATH and still be blocked or broken).
function Verify($name, [string[]]$arguments = @("--version")) {
  $global:LASTEXITCODE = 0
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try { $text = (& $name @arguments 2>&1 | Out-String).Trim() }
  catch { throw "$name is installed but cannot run: $($_.Exception.Message)" }
  finally { $ErrorActionPreference = $previous }
  if ($LASTEXITCODE -ne 0) {
    Write-Host $text -ForegroundColor Yellow
    throw "$name is installed but cannot run (exit code $LASTEXITCODE).`n$text"
  }
  return $text
}

# Runs one setup step. A failure is explained and recorded; with -Critical it also ends the setup,
# because the later steps need this one.
function Guard($label, [scriptblock]$body, [switch]$Critical) {
  try { & $body; Add-Result "ok" $label }
  catch {
    $text = $_.Exception.Message
    Write-Line Red "FAIL" "$label"
    Write-Host ("         " + $text.Split("`n")[0]) -ForegroundColor Red
    Write-Host ("         What to do: " + (Get-Hint $text)) -ForegroundColor Yellow
    Add-Result "FAIL" "$label - $($text.Split("`n")[0])"
    if ($Critical) { throw "ABORT" }
  }
}

# Looks for conditions that usually make an install fail, before installing anything.
function Preflight($root) {
  if ($PSVersionTable.PSVersion.Major -lt 5) { Note "PowerShell $($PSVersionTable.PSVersion) is old; use Windows PowerShell 5.1 or PowerShell 7." }
  if ($env:OS -ne "Windows_NT") { Note "This script is for Windows; on this system the Scoop steps will not work." }
  else {
    $admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole("Administrators")
    if ($admin) { Note "This window runs as administrator. Scoop refuses to install from it: use a normal window." }
  }
  if ($root -match "OneDrive") { Note "The project is inside OneDrive, which locks files while it syncs. Prefer a plain folder such as C:\work\." }
  if ($root -match "[()&%!^]") { Note "The folder path contains one of ( ) & % ! ^, which some tools mishandle. Prefer a plain name." }
  if ($root.Length -gt 90) { Note "The folder path is long ($($root.Length) characters); Windows may fail on deep node_modules paths. Prefer C:\work\." }
  try {
    $free = (Get-Item $root).PSDrive.Free
    if ($free -and $free -lt 3GB) { Note ("Only {0:N1} GB free on this drive; the tools and packages need about 3 GB." -f ($free / 1GB)) }
  } catch { }
  foreach ($site in "https://registry.npmjs.org", "https://pypi.org", "https://github.com") {
    try { Invoke-WebRequest -Uri $site -Method Head -UseBasicParsing -TimeoutSec 10 | Out-Null }
    catch {
      # An answer with an error status (such as 400 for HEAD) still means the site is reachable.
      if (-not $_.Exception.Response) { Note "Cannot reach $site ($($_.Exception.Message)). Downloads from it will fail: check the network, VPN or proxy." }
    }
  }
}

# Prints every step with its result; returns how many failed.
function Show-Summary($logPath) {
  Write-Host "`n== Summary" -ForegroundColor Cyan
  foreach ($result in $script:results) {
    $color = @{ ok = "Green"; note = "Yellow"; FAIL = "Red" }[$result.Status]
    Write-Line $color $result.Status $result.Text
  }
  if ($logPath) { Write-Host "`nFull log: $logPath" }
  return @($script:results | Where-Object { $_.Status -eq "FAIL" }).Count
}
