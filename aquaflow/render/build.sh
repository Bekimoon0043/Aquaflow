#!/bin/bash
# Build AquaFlow Render: web bundle, then the Windows programs in dist/. Run:  bash aquaflow/render/build.sh
# Uses the Studio's installed packages (frontend/node_modules, desktop/node_modules); installs nothing.
set -e; cd "$(dirname "$0")"; HERE=$(pwd)
(cd ../frontend && npx vite build --config ../render/vite.config.mjs)
rm -rf desktop/web && cp -r web desktop/web && cp ../desktop/build/AquaFlow.ico desktop/icon.ico
node ../desktop/node_modules/electron-builder/cli.js --win --projectDir "$(cygpath -m "$HERE/desktop" 2>/dev/null || echo "$HERE/desktop")" --config electron-builder.yml --publish never
ls -la dist/*.exe
