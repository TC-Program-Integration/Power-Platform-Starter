# PowerShell 7 (pwsh) and productivity tools setup for setup.ps1.
# Installs pwsh, ripgrep, fzf, zoxide, starship, and Cascadia Code Nerd Font via Scoop.
# Deploys prompt and profile templates, and configures VS Code and Windows Terminal.
# Dot-sourced by setup.ps1 and doctor.ps1 after helpers.ps1; does nothing on its own.

function Install-PowerShellTools {
  $tools = @("pwsh", "ripgrep", "fzf", "zoxide", "starship")
  $missing = @($tools | Where-Object { -not (Has $_) })
  if ($missing.Count -gt 0) {
    Run "scoop install $($missing -join ' ')" { scoop install @missing } -Retries 1
    Refresh-Path
  }
  $fontInstalled = (Test-Path "$env:LOCALAPPDATA\Microsoft\Windows\Fonts\*CascadiaCode*") -or
                   (Test-Path "C:\Windows\Fonts\*CascadiaCode*")
  if (-not $fontInstalled) {
    try {
      scoop bucket add nerd-fonts *> $null
      Run "scoop install CascadiaCode-NF" { scoop install CascadiaCode-NF }
    } catch { Note "Font CascadiaCode-NF skipped: $($_.Exception.Message.Split("`n")[0])" }
  }
  return (Verify pwsh @("--version")).Split("`n")[0]
}

function Get-PowerShellProfileDirectory {
  $docs = [Environment]::GetFolderPath("MyDocuments")
  if (-not $docs -or -not (Test-Path $docs)) { $docs = Join-Path $HOME "Documents" }
  return (Join-Path $docs "PowerShell")
}

function Configure-PowerShellProfile($root) {
  $targetDir = Get-PowerShellProfileDirectory
  if (-not (Test-Path $targetDir)) { New-Item -ItemType Directory -Path $targetDir -Force | Out-Null }

  $configDir = Join-Path $HOME ".config\powershell"
  if (-not (Test-Path $configDir)) { New-Item -ItemType Directory -Path $configDir -Force | Out-Null }

  # Deploy starship.toml if missing
  $starshipTarget = Join-Path $HOME ".config\starship.toml"
  $starshipSource = Join-Path $root "tools\setup\templates\starship.toml"
  if (-not (Test-Path $starshipTarget) -and (Test-Path $starshipSource)) {
    Copy-Item $starshipSource $starshipTarget -Force
  }

  # Deploy full profile template if missing
  $realProfile = Join-Path $configDir "profile.ps1"
  $profileSource = Join-Path $root "tools\setup\templates\profile.ps1.tmpl"
  if (-not (Test-Path $realProfile) -and (Test-Path $profileSource)) {
    Copy-Item $profileSource $realProfile -Force
  }

  $loader = @'
# Loader only: the real profile lives in ~\.config\powershell (outside OneDrive)
$_p = Join-Path $HOME '.config\powershell\profile.ps1'
if (Test-Path $_p) { . $_p }
Remove-Variable _p
'@

  foreach ($target in "Microsoft.PowerShell_profile.ps1", "Microsoft.VSCode_profile.ps1") {
    $file = Join-Path $targetDir $target
    if (-not (Test-Path $file) -or ((Get-Content $file -Raw) -ne $loader)) {
      Set-Content -Path $file -Value $loader -Encoding utf8 -Force
    }
  }

  $duplicate = Join-Path $targetDir "profile.ps1"
  if (Test-Path $duplicate) { Remove-Item $duplicate -Force -ErrorAction SilentlyContinue }
}

function Configure-TerminalSettings($root) {
  $vscodeSettings = Join-Path $root ".vscode\settings.json"
  if (Test-Path $vscodeSettings) {
    try {
      $json = Get-Content $vscodeSettings -Raw | ConvertFrom-Json
      if ($json.'terminal.integrated.defaultProfile.windows' -ne "PowerShell 7") {
        $json | Add-Member -NotePropertyName "terminal.integrated.defaultProfile.windows" -NotePropertyValue "PowerShell 7" -Force
        $profiles = @{ "PowerShell 7" = @{ "path" = @("${env:USERPROFILE}\scoop\apps\pwsh\current\pwsh.exe", "pwsh.exe"); "icon" = "terminal-powershell" } }
        $json | Add-Member -NotePropertyName "terminal.integrated.profiles.windows" -NotePropertyValue $profiles -Force
        $json | ConvertTo-Json -Depth 32 | Set-Content $vscodeSettings -Encoding utf8
      }
    } catch { }
  }

  $wtSettings = Join-Path $env:LOCALAPPDATA "Packages\Microsoft.WindowsTerminal_8wekyb3d8bbwe\LocalState\settings.json"
  if (Test-Path $wtSettings) {
    try {
      $wt = Get-Content $wtSettings -Raw | ConvertFrom-Json
      $pwshGuid = "{574e775e-4f2a-5b96-ac1e-a2962a402336}"
      if ($wt.defaultProfile -ne $pwshGuid) {
        $wt.defaultProfile = $pwshGuid
        $wt | ConvertTo-Json -Depth 32 | Set-Content $wtSettings -Encoding utf8
      }
    } catch { }
  }
}

function Install-PowerShellSuite($root) {
  Guard "PowerShell 7 and terminal tools" {
    $ver = Install-PowerShellTools
    Configure-PowerShellProfile $root
    Configure-TerminalSettings $root
    Ok "powershell: $ver (with starship, zoxide, fzf, ripgrep, font)"
  }
}
