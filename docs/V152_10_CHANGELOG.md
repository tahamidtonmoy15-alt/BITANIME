# BitAnime Pro v152.10 (Build 204)

## Fixed Cloud reconnect after app restart

- The reconnect fast-path previously required both `drive.file` and `drive.readonly` grants before reusing a previously connected Google account.
- It now reuses the saved account when **either** permission is still granted, refreshes connection status and storage quota, and restarts Cloud sync.
- `drive.readonly` remains optional for discovering older Drive videos; it is not required to keep the existing `drive.file` connection active.
- Combined-scope token retrieval remains available when read-only access is granted, with the existing `drive.file` token fallback retained.

## Configuration safety

- No Google Cloud OAuth client settings were changed.
- No GitHub signing secrets or release keystore were changed or recreated.
- The source ZIP in the repository root was left untouched.
