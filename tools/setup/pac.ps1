# Power Platform CLI (pac) setup for setup.ps1.
# Dot-sourced by setup.ps1 after helpers.ps1.

function Install-PacTool {
  Guard "Power Platform CLI (pac)" -Critical {
    if (Has "pac") {
      Ok "pac is already installed"
    } else {
      if (-not (Has "dotnet")) {
        Run "scoop install dotnet-sdk" { scoop install dotnet-sdk } -Retries 1
        Refresh-Path
      }
      Run "dotnet tool install" { dotnet tool install --global Microsoft.PowerApps.CLI.Tool } -Retries 1
      Refresh-Path
      Ok "pac installed"
    }
  }
}
