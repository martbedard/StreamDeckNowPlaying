# Troubleshooting

| Symptom | What to check |
|---|---|
| No actions in Stream Deck | Confirm the supported OS and software version, then check `streamdeck list`. For a development link, enable developer mode and reopen the app if needed. If Node 24 is being provisioned, let Stream Deck finish. |
| Blank strip or only one slice | Check that **Now Playing** precedes **Now Playing Companion** on the same device and page. Pairing must be enabled on both and group values must match. Toggle **Show alignment test** in the primary inspector. |
| Apple Music Not Running | Open Music or tap either Now Playing touch region. |
| Permission Required | In **System Settings → Privacy & Security → Automation**, allow Music under the sender named in the original prompt. The Terminal and Stream Deck paths can have separate permissions. |
| Player Unavailable | Switch to a regular track in Music and run the diagnostic. The display retries after a backoff. |
| Correct song but no cover | Music can show a streaming cover in its own window while exposing zero artwork entries through Automation. Try playing a track with visible artwork from your Music library. If its cover is also missing, compare using the diagnostic below. |
| Seek flashes an alert | Check for a duration and try a standard song. Live streams and some Music items may not accept seeking. |

[Apple Automation settings](https://support.apple.com/guide/mac-help/allow-apps-to-control-other-apps-mchl07817563/mac)

## Read-only Music diagnostic

With Music open and playing a track, run `npm run diagnose` in Terminal. This prints field availability, state, timing, artwork type and size, and potential capabilities without printing track names, identifiers, or artwork. It may require its own Automation approval. Playback command verification belongs in the device test.

If the plugin is eligible to request access again, make one of its live display actions visible while Music is running. If the sender already appears in Automation, check its Music switch. Switch pages or restart this plugin to retry. Keep macOS security settings and permissions for unrelated apps as configured.
