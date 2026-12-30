# Test a release

Please report your Deck model, SteamOS version and channel, Steam client and Decky versions, input device, language, chosen grip and target app. Use a harmless test phrase. Leave out personal audio, credentials and clipboard contents.

## Device checklist

Repeat on Stable and Beta. Record the observed result for each step.

1. Install the release ZIP. Reopen Game Mode. Confirm preferences survive a restart.
2. Disconnect the network. Speak into Steam search in English, Russian and Ukrainian. Check punctuation, Cyrillic and that Enter is never sent.
3. Choose a different grip. Confirm the old button no longer records. Hold past 30 seconds and verify the microphone is released.
4. Disable direct insertion. Test manual paste in game chat. Switch focus during recognition. Check for unexpected text in the new field.
5. Check silence, a muted microphone, suspend/resume and uninstall during capture. Confirm the microphone is released and no worker stays resident.

## Current evidence

For 0.2.0, record the exact notification and whether the on-screen keyboard was open. Seven real Chrome field tests cover direct and fallback editing, rich text, focus changes, password protection and shadow DOM. The Python tests simulate the recorder and worker. The JavaScript test exercises the compiled frontend with Steam and Decky stubs. A native macOS build of the worker transcribed a synthetic Russian clip. None of these tests establish device compatibility.

## Store status

This is an independent release. Most new plugin code was written by a generative AI assistant. The [Decky submission checklist](https://github.com/SteamDeckHomebrew/decky-plugin-database/blob/main/.github/PULL_REQUEST_TEMPLATE/plugin_addition.md) requires an authorship declaration this version cannot meet. Do not claim eligibility or device results without evidence.
