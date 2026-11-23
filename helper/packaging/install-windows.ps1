# Install TTS Helper on Windows and register tts-helper://
param(
  [Parameter(Mandatory = $true)]
  [string]$BinaryPath
)

$ErrorActionPreference = "Stop"
$InstallDir = Join-Path $env:LOCALAPPDATA "tts-helper"
$ExePath = Join-Path $InstallDir "tts-helper.exe"

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null

Get-Process -Name "tts-helper" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue

Copy-Item -Force $BinaryPath $ExePath

# Register custom protocol tts-helper://
$proto = "HKCU:\Software\Classes\tts-helper"
New-Item -Path $proto -Force | Out-Null
Set-ItemProperty -Path $proto -Name "(default)" -Value "URL:TTS Helper Protocol"
New-ItemProperty -Path $proto -Name "URL Protocol" -Value "" -PropertyType String -Force | Out-Null
$cmd = New-Item -Path "$proto\shell\open\command" -Force
Set-ItemProperty -Path $cmd.PSPath -Name "(default)" -Value "`"$ExePath`" `"%1`""

Start-Process -FilePath $ExePath
Write-Host "Installed TTS Helper to $ExePath"
Write-Host "Protocol handler: tts-helper://"
