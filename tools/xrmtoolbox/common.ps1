# Shared helpers for installing, updating, and launching XrmToolBox, xtb CLI, and plugins.

function Get-XrmCleanVersion([string]$v) {
  if (-not $v) { return [version]'0.0.0.0' }
  $clean = $v.TrimStart('v').Split('-')[0]
  $parts = $clean.Split('.')
  while ($parts.Count -lt 4) { $parts += '0' }
  try { return [version]($parts[0..3] -join '.') } catch { return [version]'0.0.0.0' }
}

function Get-XrmToolList([string]$ToolsDir) {
  $basePath = Join-Path $ToolsDir 'tools.json'
  if (-not (Test-Path $basePath)) { throw "tools.json not found at $basePath" }
  $baseConfig = Get-Content $basePath -Raw | ConvertFrom-Json
  $items = [System.Collections.ArrayList]::new()
  foreach ($tool in ($baseConfig.tools | Where-Object { $_ })) { [void]$items.Add($tool) }

  $localPath = Join-Path $ToolsDir 'tools.local.json'
  if (Test-Path $localPath) {
    $localConfig = Get-Content $localPath -Raw | ConvertFrom-Json
    foreach ($override in ($localConfig.tools | Where-Object { $_ -and $_.name })) {
      $idx = -1
      for ($i = 0; $i -lt $items.Count; $i++) {
        if ([string]::Equals($items[$i].name, $override.name, 'OrdinalIgnoreCase')) { $idx = $i; break }
      }
      if ($idx -ge 0) {
        $merged = [ordered]@{}
        foreach ($p in $items[$idx].PSObject.Properties) { $merged[$p.Name] = $p.Value }
        foreach ($p in $override.PSObject.Properties) { $merged[$p.Name] = $p.Value }
        $items[$idx] = [pscustomobject]$merged
      } else {
        [void]$items.Add($override)
      }
    }
  }
  return @($items | Where-Object {
    $prop = $_.PSObject.Properties['enabled']
    -not ($prop -and $prop.Value -eq $false)
  })
}

function Find-XrmToolBoxExe([string]$ExplicitExe = '') {
  if ($ExplicitExe -and (Test-Path $ExplicitExe)) { return $ExplicitExe }
  $candidates = @(
    (Join-Path $HOME 'XrmToolBox\XrmToolBox.exe'),
    (Join-Path $HOME 'Downloads\XrmToolbox\XrmToolBox.exe'),
    (Join-Path $HOME 'Downloads\XrmToolBox\XrmToolBox.exe'),
    (Join-Path $HOME 'scoop\apps\xrmtoolbox\current\XrmToolBox.exe'),
    'C:\Tools\XrmToolBox\XrmToolBox.exe',
    'C:\XrmToolBox\XrmToolBox.exe'
  )
  foreach ($c in $candidates) { if (Test-Path $c) { return $c } }
  $cmd = Get-Command 'XrmToolBox.exe' -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $found = Get-ChildItem -Path "$HOME\Downloads", "$HOME" -Filter 'XrmToolBox.exe' -Recurse -Depth 3 -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($found) { return $found.FullName }
  return $null
}

function Install-XrmToolBoxHost([string]$TargetDir = (Join-Path $HOME 'XrmToolBox')) {
  New-Item -ItemType Directory -Path $TargetDir -Force | Out-Null
  $zipPath = Join-Path $TargetDir 'XrmToolbox.zip'
  $urls = @(
    'https://github.com/TC-Program-Integration/XrmToolBox/releases/latest/download/XrmToolbox.zip',
    'https://github.com/MscrmTools/XrmToolBox/releases/latest/download/XrmToolbox.zip'
  )
  $downloaded = $false
  foreach ($url in $urls) {
    try {
      Invoke-WebRequest -Uri $url -OutFile $zipPath -UseBasicParsing
      $downloaded = $true
      break
    } catch { }
  }
  if (-not $downloaded) { throw 'Could not download XrmToolbox.zip from fork or upstream releases.' }
  Expand-Archive -Path $zipPath -DestinationPath $TargetDir -Force
  Remove-Item $zipPath -Force -ErrorAction SilentlyContinue
  if ($env:OS -eq 'Windows_NT') {
    Get-ChildItem -Path $TargetDir -Filter *.dll | ForEach-Object { Unblock-File $_.FullName -ErrorAction SilentlyContinue }
    Get-ChildItem -Path $TargetDir -Filter *.exe | ForEach-Object { Unblock-File $_.FullName -ErrorAction SilentlyContinue }
  }
  $exe = Join-Path $TargetDir 'XrmToolBox.exe'
  if (Test-Path $exe) { return $exe }
  return $null
}

function Ensure-XtbShim([string]$XrmExePath) {
  if (-not $XrmExePath -or -not (Test-Path $XrmExePath)) { return $null }
  $dir = Split-Path $XrmExePath -Parent
  $cliExe = Join-Path $dir 'XrmToolBox.Cli.exe'
  if (-not (Test-Path $cliExe)) { return $null }
  $cmdBody = "@echo off`r`n`"$cliExe`" %*`r`n"
  $localShim = Join-Path $dir 'xtb.cmd'
  [IO.File]::WriteAllText($localShim, $cmdBody, [Text.Encoding]::ASCII)
  $scoopShims = Join-Path $HOME 'scoop\shims'
  if (Test-Path $scoopShims) {
    $scoopShim = Join-Path $scoopShims 'xtb.cmd'
    [IO.File]::WriteAllText($scoopShim, $cmdBody, [Text.Encoding]::ASCII)
    return $scoopShim
  }
  return $localShim
}

function Ensure-XrmDesktopShortcut([string]$XrmExePath, [string]$LaunchScriptPath, [switch]$Force) {
  try {
    $desktop = [Environment]::GetFolderPath('Desktop')
    if (-not $desktop -or -not (Test-Path $desktop)) { return $false }
    $shortcutPath = Join-Path $desktop 'XrmToolBox.lnk'
    if (-not $Force -and (Test-Path $shortcutPath)) { return $true }
    $wsh = New-Object -ComObject WScript.Shell
    $sc = $wsh.CreateShortcut($shortcutPath)
    $sc.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
    $sc.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$LaunchScriptPath`""
    $sc.WorkingDirectory = Split-Path $LaunchScriptPath -Parent
    if ($XrmExePath -and (Test-Path $XrmExePath)) { $sc.IconLocation = "$XrmExePath,0" }
    $sc.Description = 'XrmToolBox with Team Plugins'
    $sc.Save()
    return $true
  } catch {
    return $false
  }
}

function Get-XrmToolInstallStatus([string]$ToolsDir, [string]$PluginsDir) {
  $tools = Get-XrmToolList $ToolsDir
  $pubMissing = @(); $privMissing = @(); $pubTotal = 0; $privTotal = 0
  foreach ($tool in $tools) {
    if (-not $tool.files -or $tool.files.Count -eq 0) { continue }
    $exists = Test-Path (Join-Path $PluginsDir $tool.files[0])
    if ([bool]$tool.private) {
      $privTotal++
      if (-not $exists) { $privMissing += $tool.name }
    } else {
      $pubTotal++
      if (-not $exists) { $pubMissing += $tool.name }
    }
  }
  return [pscustomobject]@{
    PublicMissing = $pubMissing; PrivateMissing = $privMissing
    PublicTotal = $pubTotal; PrivateTotal = $privTotal
  }
}
