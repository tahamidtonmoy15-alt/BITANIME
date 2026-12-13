# BitAnime Pro v152.14 (Build 208)

## Google Drive reconnect after closing and reopening BitAnime

### Root causes addressed
- A token refresh that required user consent could launch the Google recoverable-permission screen while the Connect Drive error handler also launched a second Google Sign-In screen. Competing authorization activities could interrupt the reconnect flow.
- A failed or cancelled safe Sign-In could be treated as successful merely because a previously saved email existed, masking the actual authorization failure.
- Automatic reconnect could finish before the WebView JavaScript interface was ready. Its Drive status/library event could therefore be missed by the page, which previously restored only the upload snapshot on page load.

### Changes
- Tracks interactive sign-in and recoverable permission activities so app resume does not start a second authorization attempt while one is already open.
- Forces stale OAuth token cache renewal on explicit reconnect and clears rejected tokens before reopening the correct Google permission screen.
- Keeps the Google-provided recoverable consent intent as the single authorization flow; it no longer launches a competing Sign-In intent for the same failure.
- Handles cancelled and failed Sign-In results explicitly. A saved email is used only to find the account, not as proof that authorization succeeded.
- Adds a WebView-ready callback. Once the page finishes loading, BitAnime republishes Drive status and refreshes the Cloud library, covering the startup timing race.
- Preserves first-time dual-scope sign-in and the safe `drive.file` fallback.

## Preserved configuration
- Application ID: com.bitanime.pro
- Version Name: 152.14
- Version Code: 208
- Original source ZIP unchanged.
- Existing GitHub Secrets, release keystore and Google Cloud OAuth client configuration are untouched.
