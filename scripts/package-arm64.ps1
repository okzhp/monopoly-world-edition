[CmdletBinding()]
param(
    [ValidatePattern('^[a-zA-Z0-9][a-zA-Z0-9_.-]*$')]
    [string]$Version = '0.8.0',
    [string]$OutputDirectory
)
$ErrorActionPreference = 'Stop'
$projectDirectory = Split-Path -Parent $PSScriptRoot
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw '请先安装并启动Docker Desktop，使用Linux容器模式。' }
if (-not $OutputDirectory) { $OutputDirectory = Join-Path $projectDirectory 'output' }
$null = New-Item -ItemType Directory -Path $OutputDirectory -Force
$packageDirectory = (Resolve-Path -LiteralPath $OutputDirectory).Path
$imageTag = "monopoly-world:$Version-arm64"
$archive = Join-Path $packageDirectory "monopoly-world-$Version-arm64.tar"
if (Test-Path -LiteralPath $archive) { throw "输出镜像包已存在：$archive；请指定新的版本或目录。" }
Push-Location $projectDirectory
try {
    & docker buildx inspect --bootstrap
    if ($LASTEXITCODE -ne 0) { throw 'Docker Buildx未就绪。' }
    & docker buildx build --platform linux/arm64 --load --tag $imageTag --file Dockerfile .
    if ($LASTEXITCODE -ne 0) { throw 'ARM64镜像构建失败，未导出镜像。' }
    $imagePlatform = & docker image inspect $imageTag --format '{{.Os}}/{{.Architecture}}'
    if ($LASTEXITCODE -ne 0 -or $imagePlatform.Trim() -ne 'linux/arm64') { throw '镜像平台校验失败。' }
    & docker image save --output $archive $imageTag
    if ($LASTEXITCODE -ne 0) { throw '镜像导出失败。' }
    Write-Host "ARM64镜像已导出：$archive"
} finally { Pop-Location }
