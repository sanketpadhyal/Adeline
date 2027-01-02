#!/bin/bash
set -eu

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  xdg-open 'https://nodejs.org/en/download' >/dev/null 2>&1 || true
  printf '%s\n' 'Install Node.js, then double-click this setup file again.'
  read -r -p 'Press Return to close this window.'
  exit 1
fi

working_dir=$(mktemp -d "${TMPDIR:-/tmp}/adeline-local.XXXXXX")
archive="$working_dir/source.zip"
curl -fsSL https://github.com/sanketpadhyal/Adeline/archive/refs/heads/main.zip -o "$archive"
unzip -q "$archive" -d "$working_dir"
cd "$working_dir/Adeline-main/adeline-web-play"
npm ci
npm run build
node server.mjs --local --open
