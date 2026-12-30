#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
pnpm install --frozen-lockfile --ignore-scripts
pnpm test
pnpm build
node tests/controller.mjs
node tests/steam.mjs
node tests/hints.mjs
cargo test --locked --manifest-path engine/Cargo.toml
cargo test --locked --manifest-path engine/vendor/tinyasr/Cargo.toml \
  --target-dir engine/target --lib bias::tests
target=x86_64-unknown-linux-musl
# Keep local Cargo and checkout paths out of panic strings in the public ELF.
export RUSTFLAGS="${RUSTFLAGS:+$RUSTFLAGS }--remap-path-prefix=$HOME=/build --remap-path-prefix=$PWD=/tinytalk"
cargo build --manifest-path engine/Cargo.toml --release --locked --target "$target" \
  --config 'target.x86_64-unknown-linux-musl.linker="rust-lld"'
python3 scripts/package.py
