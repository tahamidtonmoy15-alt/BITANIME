# BitAnime Pro v152.15 (Build 209)

## Keep Google Drive connected after closing and reopening BitAnime

### Root cause found
The reconnect flow already saved the Google account email and attempted silent account/token recovery after MainActivity resumed. However, `getFreshAccessToken()` set `accessTokenValidated = false` before requesting a fresh OAuth token and did not set it back to true after a successful token was returned. The Cloud status JSON uses this in-memory flag as its `connected` value. After Android recreated the app process, the saved account could therefore receive a fresh token while the UI still reported Disconnected.

### Fix
- When GoogleAuthUtil successfully returns a fresh combined Drive token, set `accessTokenValidated = true` and publish the connected state immediately.
- Apply the same state transition when the normal `drive.file` token is successfully returned.
- When a cached token is reused inside its valid window, republish the current connected status.
- After the Drive API successfully reads the Cloud episode library, confirm and publish the connected state again.
- Keep the existing saved Google account email and silent reconnect flow; reopening BitAnime should reuse the existing authorization grant rather than require the user to tap Connect each time.
- Keep v152.14's single active authorization screen and WebView-ready synchronization fixes.

## Preserved configuration
- Application ID: com.bitanime.pro
- Version Name: 152.15
- Version Code: 209
- Original source ZIP unchanged.
- Existing GitHub Secrets, release keystore and Google Cloud OAuth client configuration untouched.
