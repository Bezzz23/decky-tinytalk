#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
pnpm install --frozen-lockfile --ignore-scripts
pnpm test
pnpm build
node tests/controller.mjs
node tests/steam.mjs
target=x86_64-unknown-linux-musl
cargo build --manifest-path engine/Cargo.toml --release --locked --target "$target" \
  --config 'target.x86_64-unknown-linux-musl.linker="rust-lld"'
python3 scripts/package.py
