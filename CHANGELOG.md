# Changes

## 0.3.0 · Game title hints

- Prefer likely titles during offline TinyASR decoding. Withdraw incomplete matches and keep the original model weights.
- Read up to 96 local Steam games on demand. Prioritize installed and recent games, shorten titles and recognize approximate Russian pronunciations.
- Add, edit or remove up to 32 personal entries with optional spoken forms.
- Choose Automatic, Always games or Off, set hint strength and see which context the last successful recording used.
- Keep existing grip, language and text delivery preferences. Hints can be disabled independently.
- Include repeatable [synthetic speech comparisons](docs/recognition-hints.md) and a browser test of the panel and local worker.

## 0.2.0 · Automatic text entry

- Resolve fields in the focused Steam window, including editable content and shadow roots.
- Replace the selection at the caret and notify controlled inputs.
- Route through an active Steam keyboard when direct editing is unavailable.
- Remove the hidden textarea. Clipboard fallback no longer takes focus.
- Skip detected password fields and avoid typing into a different target.

## 0.1.0 · First release

- Hold R4, L4, R5 or L5 to capture up to 30 seconds of speech.
- Decode offline with the bundled English, Russian and Ukrainian TinyASR pack.
- Insert in compatible Steam fields or copy to the clipboard.
- Choose a language and grip in an English or Russian Quick Access panel.
