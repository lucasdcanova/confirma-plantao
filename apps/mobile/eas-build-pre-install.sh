#!/bin/bash
set -euo pipefail

echo ">>> Installing pnpm..."
npm install -g pnpm@10.23.0

echo ">>> Running pnpm install from monorepo root..."
cd ../..
pnpm install --no-frozen-lockfile

echo ">>> Patching workspace:* protocol for npm compatibility..."
cd apps/mobile
sed -i.bak 's/"workspace:\*"/"*"/g' package.json && rm -f package.json.bak

echo ">>> Dependencies installed successfully."
