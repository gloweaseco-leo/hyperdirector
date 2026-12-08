#!/usr/bin/env bash
# Explicit Skill Pack installation only. No Hermes/runtime/provider provisioning.
set -euo pipefail
command -v git >/dev/null || { echo "Git is required" >&2; exit 1; }
command -v node >/dev/null || { echo "Node.js is required" >&2; exit 1; }
repo="${HYPERDIRECTOR_INSTALL_REPO:-https://github.com/gloweaseco-leo/hyperdirector.git}"
branch="${HYPERDIRECTOR_INSTALL_BRANCH:-main}"
expected="${HYPERDIRECTOR_INSTALL_SHA:-}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
source="${HYPERDIRECTOR_INSTALL_SOURCE:-}"
if [[ -z "$source" ]]; then
  source="$tmp/repo"
  git clone --depth 1 --branch "$branch" -- "$repo" "$source"
fi
actual="$(git -C "$source" rev-parse HEAD)"
if [[ -n "$expected" && "$actual" != "$expected" ]]; then
  echo "Reviewed commit mismatch; no installer executed." >&2
  exit 1
fi
node "$source/scripts/install-pack.js" install "$source" "" "$expected"
echo "Skill only. In the intended Hermes profile, use /hyperdirector. See docs/runtime-baseline.md before rendering."
