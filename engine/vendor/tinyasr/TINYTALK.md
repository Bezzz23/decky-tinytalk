# TinyTalk decoder changes

Source is the [tinyasr 0.1.0 crate](https://crates.io/crates/tinyasr/0.1.0) under [GPL-3.0-or-later](LICENSE).
The original archive has SHA-256 `535bb570b41437c9e33f180bcd2a36182c0c6a312b115cfb6cdaa7f48ab85a22`.
Commit `d428660` imports it verbatim except for registry metadata and Cargo.lock.

TinyTalk changes dated 2026-12-30 are in src/bias.rs, src/lib.rs and src/model.rs.
They add optional, local word-boundary scoring to the full-context TDT beam.
The bundled weights and Silero VAD are unchanged. The worker supplies the phrases.
See the [source](https://github.com/Bezzz23/decky-tinytalk/tree/v0.3.0/engine) and [list of changes](../../../CHANGELOG.md).
