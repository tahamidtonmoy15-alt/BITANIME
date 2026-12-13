# BitAnime Pro v152.13 (Build 207)

## Google Drive reconnect after closing and reopening BitAnime

### Root cause
The authoritative source ZIP uses BitAnimeDriveManager for the Cloud Connect and Google Sign-In flow. It already contains saved-account recovery and a fresh-token path, but MainActivity.onResume() did not call BitAnimeDriveManager.onHostActivityResumed(). After Android recreated the app process, the manager's in-memory validation flag started false and the restored UI therefore showed Cloud as disconnected; more importantly, the silent reconnect code was never invoked when the app returned to the foreground.

### Fix
- Adds the missing BitAnimeDriveManager.onHostActivityResumed() call to the actual MainActivity.onResume() in the source ZIP build workspace.
- On process restart, the manager clears the restored access-token cache and starts silent Google account recovery.
- If silentSignIn cannot rebuild the GoogleSignInAccount but the saved email remains, the manager uses the saved Android account to request a fresh OAuth token.
- After fresh token validation, refreshes Drive quota and syncs the Cloud episode library.
- Keeps the existing Google Sign-In clients and their safe drive.file fallback; does not replace the active Cloud Connect implementation.

## Preserved configuration
- Application ID: com.bitanime.pro
- Version Name: 152.13
- Version Code: 207
- Existing source ZIP, GitHub Secrets, release keystore, and Google Cloud OAuth client configuration are unchanged.
