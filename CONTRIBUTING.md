# Test a release

Please report your Deck model, SteamOS version and channel, Steam client and Decky versions, input device, language, chosen grip and target app. Use a harmless test phrase. Leave out personal audio, credentials and clipboard contents.

## Device checklist

Repeat on Stable and Beta. Record the observed result for each step.

1. Install the release ZIP. Reopen Game Mode. Confirm preferences survive a restart.
2. Disconnect the network. Speak into Steam search in English, Russian and Ukrainian. Check punctuation, Cyrillic and that Enter is never sent.
3. Choose a different grip. Confirm the old button no longer records. Hold past 30 seconds and verify the microphone is released.
4. Disable direct insertion. Test manual paste in game chat. Switch focus during recognition. Check for unexpected text in the new field.
5. Check silence, a muted microphone, suspend/resume and uninstall during capture. Confirm the microphone is released and no worker stays resident.

## Check game hints

1. Try **Recognition hints → Off**, then **Automatic** with the same language and grip. Focus Steam search. Record a neutral game name. Note the **Last recording** context when you reopen TinyTalk.
2. Disable **Steam games** and add `Witcher 3` in **My words**. Choose **Русский**, try “Витчер три”, then “Добрый вечер”. Verify the greeting does not turn into a title.
3. Switch to **Always games** if Steam hides its search field. Compare with **Automatic** in chat. Check that the ordinary message and punctuation stay intact.
4. Save an optional pronunciation, restart Game Mode and verify it survives. Remove the entry and check it stays gone. Re-enable Steam games and repeat with a title from your library.
5. Check the on-screen keyboard before and after the test. Report which notification appeared. Leave personal word lists and library screenshots out of public reports.

## Current evidence

The [0.3.0 test report](docs/recognition-hints.md) separates synthetic speech, worker tests and browser checks. The browser uses real editable fields and simulated Steam and Decky APIs. Device tests are still needed for the new version.

## Store status

This is an independent release. Most new plugin code was written by a generative AI assistant. The [Decky submission checklist](https://github.com/SteamDeckHomebrew/decky-plugin-database/blob/main/.github/PULL_REQUEST_TEMPLATE/plugin_addition.md) requires an authorship declaration this version cannot meet. Do not claim eligibility or device results without evidence.
