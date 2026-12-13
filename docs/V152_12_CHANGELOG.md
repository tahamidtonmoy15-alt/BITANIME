# BitAnime Pro v152.12 (Build 206)

## Google Drive reconnect and token refresh after app restart

### Root cause addressed
The previous reconnect path could treat an access token restored from a prior app process as though it had just been issued. It also invoked silent sign-in on resume without requesting Cloud quota and library refresh. The saved email was also being used as sufficient evidence for a connected UI state, even when the app had not yet validated a current access token.

### Changes
- On Activity resume, clears the restored in-memory access token and timestamp before attempting account recovery.
- Runs the resume reconnect with quota refresh and Cloud library sync enabled.
- If silent sign-in cannot rebuild its cached GoogleSignInAccount but a saved account email exists, still attempts fresh token acquisition using that Android account.
- Reports Cloud as connected only after successful OAuth token acquisition; a saved email alone no longer reports a live connection.
- Manual Connect Drive bypasses the stale token cache, and successful token acquisition updates the validated connection state.
- Prevents overlapping silent reconnect attempts.

## Preserved configuration
- Keeps the same application ID and release-signing workflow.
- Does not modify GitHub Secrets, the release keystore, Google Cloud OAuth client settings, or the source ZIP in the repository root.
