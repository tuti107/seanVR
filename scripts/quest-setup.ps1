# Lets a Quest on the same Wi-Fi reach the dev server running inside WSL2.
#   Quest --> Windows :8443 --> 127.0.0.1:8081 (WSL2)
# Run once with "npm run quest:setup". Undo with "npm run quest:remove".
param([switch]$Remove)

$ListenPort = 8443
$DevPort = 8081
$RuleName = 'seanVR Quest dev server'

$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$isAdmin = ([Security.Principal.WindowsPrincipal]$identity).IsInRole(
  [Security.Principal.WindowsBuiltInRole]::Administrator)

if (-not $isAdmin) {
  $arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
  if ($Remove) { $arguments += ' -Remove' }
  try {
    Start-Process powershell.exe -Verb RunAs -ArgumentList $arguments -Wait -ErrorAction Stop
  } catch {
    Write-Host "Not changed: $($_.Exception.Message)"
    exit 1
  }
  exit 0
}

$ErrorActionPreference = 'Stop'
try {
  # Clear earlier settings first, so running this twice is safe.
  netsh interface portproxy delete v4tov4 listenaddress=0.0.0.0 listenport=$ListenPort | Out-Null
  Get-NetFirewallRule -DisplayName $RuleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule

  if ($Remove) {
    Write-Host 'Removed the port forwarding and the firewall rule.'
  } else {
    netsh interface portproxy add v4tov4 listenaddress=0.0.0.0 listenport=$ListenPort connectaddress=127.0.0.1 connectport=$DevPort
    if ($LASTEXITCODE -ne 0) { throw 'netsh could not add the port forwarding.' }
    # LocalSubnet: only devices on the same network can connect.
    New-NetFirewallRule -DisplayName $RuleName -Direction Inbound -Action Allow `
      -Protocol TCP -LocalPort $ListenPort -RemoteAddress LocalSubnet -Profile Any | Out-Null
    Write-Host "Done. Port $ListenPort is open to this network only."
  }
} catch {
  Write-Host "FAILED: $($_.Exception.Message)" -ForegroundColor Red
}
Read-Host 'Press Enter to close'
