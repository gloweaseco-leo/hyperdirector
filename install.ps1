#Requires -Version 5.1
# Explicit Skill Pack installation only. No Hermes/runtime/provider provisioning.
$ErrorActionPreference = "Stop"
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw "Git is required" }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js is required" }
$RepoUrl = if ($env:HYPERDIRECTOR_INSTALL_REPO) { $env:HYPERDIRECTOR_INSTALL_REPO } else { "https://github.com/gloweaseco-leo/hyperdirector.git" }
$RepoBranch = if ($env:HYPERDIRECTOR_INSTALL_BRANCH) { $env:HYPERDIRECTOR_INSTALL_BRANCH } else { "main" }
$tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("hd-install-" + [Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
  $source = $env:HYPERDIRECTOR_INSTALL_SOURCE
  if (-not $source) {
    $source = Join-Path $tmp "repo"
    git clone --depth 1 --branch $RepoBranch -- $RepoUrl $source
    if ($LASTEXITCODE -ne 0) { throw "git clone failed" }
  }
  $actual = git -C $source rev-parse HEAD
  if ($LASTEXITCODE -ne 0) { throw "source verification failed" }
  if ($env:HYPERDIRECTOR_INSTALL_SHA -and $actual -ne $env:HYPERDIRECTOR_INSTALL_SHA) { throw "Reviewed commit mismatch; no installer executed" }
  # Pass the target explicitly so Windows PowerShell 5.1 cannot drop an empty positional argument.
  $script = Join-Path $source "scripts/install-pack.js"
  $target = node -e "console.log(require(process.argv[1]).installTarget())" $script
  if ($LASTEXITCODE -ne 0) { throw "target resolution failed" }
  $args = @($script, "install", $source, $target)
  if ($env:HYPERDIRECTOR_INSTALL_SHA) { $args += $env:HYPERDIRECTOR_INSTALL_SHA }
  node @args
  if ($LASTEXITCODE -ne 0) { throw "Skill Pack installation failed" }
}
finally { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
Write-Host "Skill only. In the intended Hermes profile, use /hyperdirector. Read docs/runtime-baseline.md."
