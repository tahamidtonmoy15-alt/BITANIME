# BitAnime Pro v152.2 (Build 196)

Android private-cloud streaming and offline video library.

## App metadata
- Application ID: `com.bitanime.pro`
- Version Name: `152.2`
- Version Code: `196`
- Android source of truth: `BitAnime_Pro_v152_0_GitHub_APK_Complete.zip`

## v152.2 improvements
- Full-bleed Hero artwork uses one consistent stage; poster aspect ratio no longer changes the Hero layout.
- Active downloads appear as clickable poster cards with the exact Season, Episode, percentage, transferred bytes, speed and ETA.
- The episode sheet stays open when a download is active but no episode has finished saving yet.
- Duplicate floating local-download progress bars are replaced by the poster progress card in Downloads.
- Local and Google Drive delete confirmations are layered above sheets and overlays with consistent touch-sized buttons.
- The bottom dock and mini-player are hidden while the Android keyboard is open.
- The active navigation highlight is sized for all five tabs and matches each tab's rounded shape.
- During episode changes, the selected anime poster stays visible until the next video frame is ready.
- Daily Releases and Weekly overlays receive bounded internal scrolling.

## Source and signing
GitHub Actions extracts the Android project from the v152.0 ZIP only. The older checked-in android directory is not merged into the APK. The workflow applies v152.2 fixes to the extracted ZIP.

The existing GitHub Actions signing secrets and release keystore are retained unchanged. No signing key is generated, replaced or committed.

CI validates JavaScript syntax, Android compilation, package/version metadata and APK signing. Real-device playback, navigation, downloads, delete confirmation and cloud behavior still require on-device testing.
