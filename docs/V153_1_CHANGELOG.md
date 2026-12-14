# BitAnime Pro v153.1 (Build 215)

## Cloud reconnect regression fix only

- Restores the validated Google Drive session flow from the previously working v152.15 implementation.
- A saved Google email is retained for account recovery/display but is no longer sufficient to report `connected=true`; the app reports Connected only after a valid Drive access token has been obtained and/or the Drive library request has succeeded.
- On every MainActivity resume, the app checks the existing session, refreshes/validates the token, and silently syncs the Cloud library without requiring the user to press Connect again.
- Adds a WebView-ready replay: after the Cloud page reaches 100% load, Drive status/quota/library callbacks are replayed so startup events are not lost before JavaScript is ready.
- Adds guards against overlapping silent reconnect and interactive/recoverable sign-in flows.

## Preserved

- Existing Google OAuth scopes, client configuration, and already granted consent are not changed.
- Existing package ID `com.bitanime.pro`, signing key, GitHub Secrets, and source ZIP remain unchanged.
- OTA updater code and OTA manifest are not modified.
- No Hero, poster, category, player, downloader, upload, or unrelated UI feature changes.

## Build metadata

- Version Name: `153.1`
- Version Code: `215`
- Application ID: `com.bitanime.pro`

## Verification

- CI checks for validated-token state, silent reconnect, WebView-ready callback, all inline JavaScript syntax, Android compile, APK package metadata, and existing release signing identity.
- A successful CI build does not replace testing on the target Redmi 13C after swiping the app away and reopening it.
