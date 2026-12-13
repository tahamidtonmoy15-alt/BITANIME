# BitAnime Pro v152.10 (Build 204)

## Persistent Google Drive account and reconnect

- Saves the connected Google account email in SharedPreferences using `KEY_SAVED_GOOGLE_EMAIL`, so the account can be recovered after the app process closes or is restarted.
- Uses `resolveAndroidAccountStatic` to restore the Android Google account from the saved email when the in-memory or Google Sign-In account object is unavailable.
- Attempts automatic `silentSignIn()` during startup and again from `MainActivity.onResume()`, restoring the saved connection and refreshing Cloud state.
- Uses a two-stage `connectDrive()`: first attempts silent token recovery; when interactive authorization is needed, falls back to the safe `drive.file` sign-in intent through `launchSafeGoogleSignInIntent` if the broader sign-in is rejected or cancelled.

## Cloud library and deletion fixes

- Retains the v152.9 anime-video-only Cloud filter, which limits the Cloud episode list to video files and excludes unrelated non-video files.
- Retains the v152.9 Permanent Delete handling, including the fallback Drive trash update when a direct delete is rejected.

