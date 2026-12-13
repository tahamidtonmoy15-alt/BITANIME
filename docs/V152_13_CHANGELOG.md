# BitAnime Pro v152.13 (Build 207)

## Google Drive reconnect through MainActivity's active authorization path

### Root cause addressed
The Cloud Connect button is wired to Identity.getAuthorizationClient(...).authorize(...) in MainActivity.requestGoogleDriveAccess(). The previous automatic reconnect was added to a separate GoogleSignIn-based Drive manager. That was not the same authorization path the app's Connect button uses, so reopening the app could leave the active Identity access token expired without renewing it.

### Changes
- Records an app-private marker after MainActivity successfully receives and saves a Drive access token.
- Migrates existing installs by checking whether their encrypted access token can still be read.
- On Activity resume, calls the same Google Identity authorization method used by the Connect button, with a short delay and a guard against duplicate requests.
- Requests a fresh access token through the existing drive.file scope; if Google requires renewed consent, the existing authorization result flow handles the permission screen.
- On successful automatic re-authorization, updates the encrypted saved token, emits a connected event, and syncs the Cloud library.
- Leaves the original source ZIP, package ID, release signing key configuration, GitHub Secrets, and Google Cloud OAuth client setup unchanged.

## Build metadata
- Version Name: 152.13
- Version Code: 207
- Application ID: com.bitanime.pro
