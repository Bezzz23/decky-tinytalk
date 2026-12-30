# Use a small local patch to TinyASR

Accepted for TinyTalk 0.3.0 on 2026-12-30.

TinyASR 0.1.0 does not expose a phrase list for the offline TDT beam. A spelling dictionary can format “Витчер три”, but cannot recover it from “Вечер три” without guessing what the speaker meant. We want the audio to inform that choice.

The worker now builds a trie from the selected local titles and words for this recording. It gives matching prefixes temporary credit **before** token pruning. Blank tokens do not collect credit. Completed matches receive a bounded reward at a word boundary. If the winning hypothesis has no match, the decoder reuses the encoded features to select words without hints. The automatic language selector can give an additional preference to a complete search query. Original per-token scores remain available to it.

After decoding, the worker restores exact spellings for complete word spans. It never uses an edit-distance threshold. Hints are optional and the bundled model files are unchanged.

The cost is maintaining a small fork and, on misses, doing a second beam search over the same features. The [import notes](../../engine/vendor/tinyasr/TINYTALK.md) identify all patched files. Revisit when upstream provides a compatible API or if device measurements show excessive latency, power use or false matches. Compare replacements on the [same recordings](../recognition-hints.md).
