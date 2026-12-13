# BitAnime Pro v152.11 (Build 205)

## Google Drive reconnect regression fix

- v152.9 added a second `drive.readonly` scope to the normal Google Sign-In consent request. v152.10 changed the reconnect fast-path but left that broader consent request in place.
- Restore the original `drive.file`-only authorization request for Connect Drive.
- Restore `connected` status and the saved-account fast-path to require `drive.file`, which supports the app's upload and managed-file operations.
- `drive.readonly` is no longer requested during normal sign-in. The optional combined-scope token attempt remains only for accounts that already granted read-only access; it falls back to `drive.file`.

## Verification and configuration safety

- The build script asserts that the source requests `drive.file` alone and does not request `drive.readonly`.
- No Google Cloud OAuth client settings were changed.
- No GitHub Secrets, release keystore, or source ZIP in the repository root were changed.
