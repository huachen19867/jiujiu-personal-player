$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$repository = Join-Path $projectRoot 'android\.ffmpeg-kit-next-maven'
$artifact = Join-Path $repository 'com\arthenica\ffmpeg-kit-next\8.1.0\ffmpeg-kit-next-8.1.0.aar'
$archive = Join-Path ([System.IO.Path]::GetTempPath()) 'ffmpeg-kit-next-8.1.0-maven.zip'
$downloadUrl = 'https://github.com/huachen19867/jiujiu-personal-player/releases/download/v1.0.25/ffmpeg-kit-next-8.1.0-maven.zip'

if (Test-Path -LiteralPath $artifact) {
    Write-Output 'FFmpegKitNext Android Maven repository is already available.'
    exit 0
}

if (Test-Path -LiteralPath $repository) {
    Remove-Item -LiteralPath $repository -Recurse -Force
}

try {
    Write-Output 'Downloading the pinned FFmpegKitNext Android Maven repository...'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -Uri $downloadUrl -OutFile $archive
    New-Item -ItemType Directory -Force -Path $repository | Out-Null
    Expand-Archive -LiteralPath $archive -DestinationPath $repository -Force

    if (-not (Test-Path -LiteralPath $artifact)) {
        throw 'The downloaded FFmpegKitNext archive does not contain the expected Android AAR.'
    }

    Write-Output 'FFmpegKitNext Android Maven repository is ready.'
} finally {
    if (Test-Path -LiteralPath $archive) {
        Remove-Item -LiteralPath $archive -Force
    }
}
