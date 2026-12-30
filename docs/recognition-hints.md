# TinyTalk 0.3.0 · Recognition hints

**2026-12-30** · Development tests with synthetic speech. These numbers describe these phrases, voices and settings. They do not predict accuracy on a Steam Deck microphone.

## What changes a result

With Russian selected, a local test voice saying “Витчер три” produced the following results from the same recording.

| Mode | Output |
| --- | --- |
| 0.2.0 or hints off | Вечер три. |
| Spelling dictionary alone | Вечер три. |
| Decoder hints alone | Витчер три. |
| Decoder and title spelling together | Witcher 3 |

“Добрый вечер” stayed “Добрый вечер.” The matcher never maps `вечер` to `Witcher`. It can still make a recognition error, especially at higher strength. The recommendation for mixed Russian sentences is to start with Russian selected, hint mode Automatic and Balanced strength. Automatic language selection runs additional recognition passes and can switch languages in ordinary sentences.

A search uses up to 96 names and 32 personal entries. The library lookup uses only Steam's local app information. The worker considers title variants such as `The Witcher® 3: Wild Hunt` → `Witcher 3`, rough Russian readings and spoken numbers. A personal pronunciation takes priority over an automatically generated spelling. The dictionaries are built per recording. See the [decoder decision](decisions/0001-game-title-hints.md).

## Results on the native arm64 development host

The [main set](../tests/hints/games.tsv) contains 24 titles spoken in Russian and English. It was used for development, including pronunciation rules and strength selection. The matching test lowercases the output and ignores spacing and punctuation. It requires the complete title in the target alphabet, including digits. A blank transcription counts as a miss. Ordinary [control phrases](../tests/hints/controls.tsv) are compared with the baseline character for character, including punctuation. Eight additional sentences exercise mixed text but are excluded from both counts.

The same synthetic clip was used for every comparison, with 250 ms before speech and 300 ms after it. Each voice used its own fixed language unless stated. All rows with hints use the search context.

| Setup | Russian readings | English readings | Controls changed |
| --- | ---: | ---: | ---: |
| 0.2.0 or 0.3.0 off | 2/24 | 15/24 | 0/48 |
| Spelling dictionary alone | 7/24 | 15/24 | 0/48 |
| Decoder alone, before restoring spelling | 5/24 | 22/24 | 0/48 |
| Light | 17/24 | 21/24 | 0/48 |
| **Balanced** | **20/24** | **23/24** | **0/48** |
| Strong | 22/24 | 23/24 | 0/48 |
| Automatic language, hints off | 2/24 | 14/24 | 0/48 |
| Automatic language, Balanced | 24/24 | 24/24 | 0/48 |

With the speech rate setting raised by 12%, Balanced matched 18/24 Russian and 23/24 English titles. With English audio and the recognizer fixed to Russian, the score rose from 12/24 to 22/24. Without the added pauses, fixed-language totals rose from 1/24 to 21/24 and from 11/24 to 22/24 respectively. Hints off reproduced all 104 original outputs in each of the two timing conditions.

### Additional titles

A [second set](../tests/hints/other.tsv) used 12 other titles, 84 distractors and [32 more controls](../tests/hints/negative.tsv), including phrases resembling game names. It is a useful check on generalization, still limited to synthetic voices. Changes here are counted against the baseline using the same language setting.

| Setup | Russian readings | English readings | Controls changed |
| --- | ---: | ---: | ---: |
| Fixed languages, off | 0/12 | 9/12 | 0/32 |
| Fixed languages, Balanced | 6/12 | 12/12 | 1/32 |
| Same plus 12 personal pronunciations | 8/12 | 12/12 | 1/32 |
| Automatic language, off | 1/12 | 8/12 | 0/32 |
| Automatic language, Balanced | 9/12 | 12/12 | 2/32 |

With fixed languages, “There's Rust on the bridge.” became “There is rust on the bridge.” In automatic language mode the contraction also changed and a separate mixed Russian/Ukrainian ending became Russian. The personal pronunciations helped with Cuphead and Euro Truck Simulator 2 in fixed Russian. They did not add more matches in automatic language mode.

## Linux release check

The packaged x86-64 worker and both model files were tested under Linux in QEMU with AVX2. On the same Russian clip, the 0.2.0 worker and 0.3.0 with hints disabled returned “Вечер три.” With the Steam title `The Witcher® 3: Wild Hunt` and Balanced hints, both fixed Russian and automatic language returned `Witcher 3`. Both kept “Добрый вечер.” unchanged. A personal pronunciation also worked in automatic language mode. The English clip returned `Witcher 3` with that spelling in the word list.

These eight runs check recognition in the Linux executable. They do not measure Steam Deck performance or exercise the Steam interface.

## Cost on the development host

The native arm64 worker ran on macOS with two threads. Each row uses 48 fresh processes across four short Russian clips in rotating order after warmup. Wall time includes process and model startup. RSS is the peak resident memory of each worker. No microphone, Steam, Decky or delivery time is included.

| Worker | Median | 95th percentile | Median peak RSS |
| --- | ---: | ---: | ---: |
| 0.2.0 | 147.6 ms | 154.2 ms | 100.0 MiB |
| 0.3.0 off | 148.8 ms | 155.9 ms | 100.7 MiB |
| 24 games | 153.6 ms | 166.9 ms | 101.0 MiB |
| 96 games | 157.0 ms | 170.5 ms | 101.3 MiB |

Silence, quiet synthetic noise and isolated clicks produced no words with Strong hints in all four language modes. A 30-second clip with 96 games and 32 personal entries completed on the host. Steam Deck timing, battery use, controller input and Game Mode behavior need separate [device tests](../CONTRIBUTING.md).

## Reproduce the comparison

Run from the repository root. The optional generator uses macOS Swift, AVFoundation, and installed English and Russian voices. Voice and OS versions can change the results. Only text fixtures are committed. Generated PCM and reports stay in the ignored engine target directory.

```sh
./build.sh
cargo build --manifest-path engine/Cargo.toml --release --locked
unzip -jo TinyTalk-v0.3.0.zip 'TinyTalk/bin/*.tzf' 'TinyTalk/bin/*.onnx' -d engine/target/release
lab=engine/target/hint-lab
mkdir -p "$lab/v02"
git archive v0.2.0 engine | tar -xf - -C "$lab/v02"
cargo build --manifest-path "$lab/v02/engine/Cargo.toml" --release --locked
cp "$lab/v02/engine/target/release/tinytalk" engine/target/release/baseline02

python3 tests/hints/lab.py --synthesize
python3 tests/hints/lab.py --hold --worker engine/target/release/baseline02 --save "$lab/baseline.json"
python3 tests/hints/lab.py --hold --compare "$lab/baseline.json"
python3 tests/hints/lab.py --hold --strength 2 --compare "$lab/baseline.json"
python3 tests/hints/lab.py --hold --strength 2 --mode bias-only --compare "$lab/baseline.json"
python3 tests/hints/lab.py --hold --strength 2 --mode format-only --compare "$lab/baseline.json"
python3 tests/hints/smoke.py
python3 tests/hints/profile.py --baseline engine/target/release/baseline02 --rounds 12
```

For the additional set, add `--challenge` to the synthesis, baseline and comparison commands. Add `--spoken` to the hinted run to include the personal pronunciations. For the faster test use `--rate 1.12` throughout. For language comparisons pass `--lang auto` or `--lang ru` to both workers.

The optional browser tests require Chrome and a Node environment with Playwright, esbuild, React and React DOM available. After the build and fixture generation run the following commands.

```sh
node tests/browser.cjs
TINYTALK_LAB=1 node tests/panel.cjs
```

The second test mounts the compiled React panel with simulated Decky controls, uses a synthetic recording in place of PipeWire, and sends the request through the Python backend to the native Rust worker. It checks insertion before adding a word, after saving and restarting, with hints disabled, and after deleting the word.
