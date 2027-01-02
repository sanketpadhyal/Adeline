$ErrorActionPreference = 'Stop'

if (-not (Get-Command node -ErrorAction SilentlyContinue) -or -not (Get-Command npm -ErrorAction SilentlyContinue)) {
  Start-Process 'https://nodejs.org/en/download'
  throw 'Install Node.js, then run this setup file again.'
}

$workingDir = Join-Path $env:TEMP ('adeline-local-' + [guid]::NewGuid().ToString())
$archive = Join-Path $workingDir 'source.zip'
New-Item -ItemType Directory -Path $workingDir | Out-Null
Invoke-WebRequest 'https://github.com/sanketpadhyal/Adeline/archive/refs/heads/main.zip' -OutFile $archive
Expand-Archive $archive -DestinationPath $workingDir
Set-Location (Join-Path $workingDir 'Adeline-main/adeline-web-play')
npm.cmd ci
npm.cmd run build
node server.mjs --local --open
