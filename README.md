![TinyTalk · Offline dictation for Steam Deck](assets/banner.png)

# TinyTalk · Offline voice typing for Steam Deck

[Download v0.2.0](https://github.com/Bezzz23/decky-tinytalk/releases/download/v0.2.0/TinyTalk-v0.2.0.zip) · [На русском](README.ru.md) · [Testing guide](CONTRIBUTING.md) · [Changes](CHANGELOG.md)

**Experimental Decky plugin for Game Mode.** Hold **R4**, speak, then release. TinyTalk uses the Deck's default microphone and transcribes locally in English, Russian or Ukrainian. The voice model ships in the ZIP. No account, API key or network connection is needed for recognition.

> **Hardware testing needed.** This release has not been verified on SteamOS Stable or Beta. It is distributed on GitHub independently of the Decky Store. Most of the new code was generated with AI. See [testing and provenance](CONTRIBUTING.md).

[Share your Steam Deck test](https://github.com/Bezzz23/decky-tinytalk/issues/new?template=device-test.yml) · Try a game title in Steam search and tell us whether the words appeared directly or via paste.

## Install

1. Install [Decky Loader](https://decky.xyz/) on an x86-64 Steam Deck. Download **TinyTalk-v0.2.0.zip** from [Releases](https://github.com/Bezzz23/decky-tinytalk/releases/tag/v0.2.0). Leave it zipped. GitHub's automatic source archives lack the engine and models.
2. Open **… → Decky → Settings**. Enable **Developer mode**. Under **Developer**, choose **Install Plugin from ZIP File**, browse to the ZIP and review the prompt.
3. Open **… → Decky → TinyTalk**, select a language and choose an unused grip. The default is **R4**. Turn Developer mode back off if you no longer need it.

To verify a download on the Deck, put the release checksum beside the ZIP and run `sha256sum -c TinyTalk-v0.2.0.zip.sha256`. To remove TinyTalk, uninstall it from Decky's plugin settings.

## Upgrading from 0.1.0

Install the new ZIP over the old version. If you disabled the plugin, enable it again. In TinyTalk, check **Dictation** and **Auto-insert**. Your saved grip, language and insertion preference still apply.

## Try it in Steam search

Select the search field. Hold **R4**, wait for the listening notification, say “Find my games” and release. A recording that reaches 30 seconds is discarded. TinyTalk never presses Enter.

| Where you speak | Where the text goes |
| --- | --- |
| Supported Steam input or text area that keeps focus | Direct insertion when enabled and accepted by Steam |
| Steam virtual keyboard stays open on the same target | Routed through Steam. The keyboard API does not confirm whether the game accepted the text |
| No accessible field or keyboard, changed focus or manual copy mode | Clipboard. Use Paste or map a spare Steam Input button to Ctrl+V |
| No speech detected or recognized password field | Existing clipboard stays intact |

Game Mode clipboard access depends on Steam and the foreground application. Some games block pasting. TinyTalk does not inject system keystrokes or override game bindings.

## If something goes wrong

- **No notification** — enable dictation, try another grip and remove conflicting Steam Input actions. Check that Steam notifications are allowed.
- **No speech** — check the default microphone and mute switch. Try a fixed language for short phrases. The audio backend requires SteamOS PipeWire's `pw-cat` and GNU `timeout`.
- **Clipboard unavailable** — retry from Steam search. If the game cannot paste, the plugin cannot force text into it.
- **Engine error** — reinstall the release ZIP. Include versions and the failed step in a [report](https://github.com/Bezzz23/decky-tinytalk/issues).

## Privacy and design

The controller listener runs while the plugin is loaded. A press starts a bounded PipeWire capture. Release starts a two-thread TinyASR worker for that clip. Both processes exit after use. No root flag, audio files, transcript log or cloud requests. Only preferences are saved by the plugin. **Clipboard managers and destination apps may retain text. Do not dictate secrets.**

## Build from source

Use Node 22, pnpm 9.15.9, Python 3.10+, curl and stable Rust with rustup. Build on Linux or macOS.

```sh
rustup target add x86_64-unknown-linux-musl
./build.sh
```

For optional real DOM tests with Chrome and Playwright installed, run `node tests/browser.cjs` after building. Steam APIs are simulated.

The script checks types, runs lifecycle and controller tests, builds the static Linux worker and verifies both model downloads against pinned SHA-256 values before packaging. See [scripts/package.py](scripts/package.py) for the exact revision and [engine/Cargo.lock](engine/Cargo.lock) for the decoder version.

## Credits and license

TinyTalk is [GPL-3.0-or-later](LICENSE). Source for this release is at [v0.2.0](https://github.com/Bezzz23/decky-tinytalk/tree/v0.2.0).

- [TinyASR 0.1.0](https://crates.io/crates/tinyasr/0.1.0) and [model files](https://github.com/dkaraush/tinyasr/tree/fe093cb214523821999dc66caca0a5ba0d87c07e/models), GPL-3.0-or-later. Training data includes [YODAS v3](https://huggingface.co/datasets/espnet/yodas3) by ESPnet, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
- [Silero VAD](https://github.com/snakers4/silero-vad) · [MIT](assets/Silero-MIT.txt).
- [Decky Voxtype](https://github.com/mimed95/decky-voxtype/tree/6b9d64f7bae709d5dd866efe36ba8deffa0e6051) by mimed95 · build configuration and controller mapping reference · [BSD notices](assets/Voxtype-BSD.txt).
- [Decky template](https://github.com/SteamDeckHomebrew/decky-plugin-template) · [BSD notice](assets/Template-BSD.txt). [Decky API](https://github.com/SteamDeckHomebrew/decky-frontend-lib) and UI · [LGPL](assets/Decky-LGPL.txt).
