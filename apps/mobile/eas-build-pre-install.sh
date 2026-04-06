#!/bin/bash
set -euo pipefail

echo ">>> Installing pnpm..."
npm install -g pnpm@10.23.0

echo ">>> Running pnpm install from monorepo root..."
cd ../..
pnpm install --frozen-lockfile

echo ">>> Dependencies installed successfully."
