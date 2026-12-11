import fs from "node:fs";
import path from "node:path";

const root = process.argv[2] || process.cwd();
const activityPath = path.join(root, "android/app/src/main/java/com/bitanime/pro/MainActivity.java");
const gradlePath = path.join(root, "android/app/build.gradle");

function replaceOnce(source, from, to, label) {
  const at = source.indexOf(from);
  if (at < 0) throw new Error("Missing anchor: " + label);
  if (source.indexOf(from, at + from.length) >= 0) throw new Error("Ambiguous anchor: " + label);
  return source.slice(0, at) + to + source.slice(at + from.length);
}

let activity = fs.readFileSync(activityPath, "utf8");

const oldBlock = [
"                        } else {",
"                            if (nativePlayerHost.getParent() != mainVerticalStack) {",
"                                ViewGroup curParent = (ViewGroup) nativePlayerHost.getParent();",
"                                if (curParent != null) curParent.removeView(nativePlayerHost);",
"                                int targetH = fs ? ViewGroup.LayoutParams.MATCH_PARENT",
"                                        : (mode == BitAnimeHybridPlayer.VIEW_HIDDEN ? 0",
"                                        : Math.max(Math.round(210 * density), Math.round(Math.min(",
"                                                getResources().getDisplayMetrics().widthPixels,",
"                                                getResources().getDisplayMetrics().heightPixels) * 9f / 16f)));",
"                                LinearLayout.LayoutParams llp = new LinearLayout.LayoutParams(",
"                                        ViewGroup.LayoutParams.MATCH_PARENT, targetH",
"                                );",
"                                mainVerticalStack.addView(nativePlayerHost, 0, llp);",
"                            }",
"                            nativePlayerHost.setBackgroundColor(Color.BLACK);",
"                        }"
].join("\n");

const newBlock = [
"                        } else {",
"                            // IMPORTANT: native_player_host is already a child of mainVerticalStack",
"                            // from activity_main.xml with height=0dp. Always resize it for playback,",
"                            // even when its parent is already mainVerticalStack.",
"                            if (nativePlayerHost.getParent() != mainVerticalStack) {",
"                                ViewGroup curParent = (ViewGroup) nativePlayerHost.getParent();",
"                                if (curParent != null) curParent.removeView(nativePlayerHost);",
"                                LinearLayout.LayoutParams initial = new LinearLayout.LayoutParams(",
"                                        ViewGroup.LayoutParams.MATCH_PARENT, 0",
"                                );",
"                                mainVerticalStack.addView(nativePlayerHost, 0, initial);",
"                            }",
"",
"                            int targetH = fs ? ViewGroup.LayoutParams.MATCH_PARENT",
"                                    : (mode == BitAnimeHybridPlayer.VIEW_HIDDEN ? 0",
"                                    : Math.max(Math.round(210 * density), Math.round(Math.min(",
"                                            getResources().getDisplayMetrics().widthPixels,",
"                                            getResources().getDisplayMetrics().heightPixels) * 9f / 16f)));",
"                            ViewGroup.LayoutParams rawParams = nativePlayerHost.getLayoutParams();",
"                            LinearLayout.LayoutParams playerParams;",
"                            if (rawParams instanceof LinearLayout.LayoutParams) {",
"                                playerParams = (LinearLayout.LayoutParams) rawParams;",
"                            } else {",
"                                playerParams = new LinearLayout.LayoutParams(",
"                                        ViewGroup.LayoutParams.MATCH_PARENT, targetH",
"                                );",
"                            }",
"                            playerParams.width = ViewGroup.LayoutParams.MATCH_PARENT;",
"                            playerParams.height = targetH;",
"                            nativePlayerHost.setLayoutParams(playerParams);",
"",
"                            // Keep the native player above the WebView in the vertical stack.",
"                            if (mainVerticalStack.indexOfChild(nativePlayerHost) != 0) {",
"                                mainVerticalStack.removeView(nativePlayerHost);",
"                                mainVerticalStack.addView(nativePlayerHost, 0, playerParams);",
"                            }",
"                            nativePlayerHost.setBackgroundColor(Color.BLACK);",
"                            nativePlayerHost.setVisibility(",
"                                    mode == BitAnimeHybridPlayer.VIEW_HIDDEN ? View.GONE : View.VISIBLE",
"                            );",
"                        }"
].join("\n");

activity = replaceOnce(activity, oldBlock, newBlock, "native player host always resize");

const oldPlay = [
"                String stream = driveManager.streamUrl(pendingDriveFileId);",
"                Map<String, String> headers = Collections.singletonMap(\"Authorization\", \"Bearer \" + driveManager.getAccessToken());",
"                hybridPlayer.playMediaWithHeaders(stream, pendingDriveTitle, pendingDriveResumeMs, \"hw\", false, headers);",
"                emitDriveEvent(\"stream_started\", \"Playing privately from Google Drive.\", null);",
"            } catch (Exception e) {",
"                emitDriveEvent(\"error\", \"Could not start Drive video playback.\", null);"
].join("\n");
const newPlay = [
"                String token = driveManager.getAccessToken();",
"                if (token == null || token.trim().isEmpty()) {",
"                    emitDriveEvent(\"error\", \"Google Drive access expired. Reconnect Drive and try Play again.\", null);",
"                    return;",
"                }",
"                if (pendingDriveFileId == null || pendingDriveFileId.trim().isEmpty()) {",
"                    emitDriveEvent(\"error\", \"The selected Cloud episode has no Google Drive file ID. Sync Cloud and try again.\", null);",
"                    return;",
"                }",
"                String stream = driveManager.streamUrl(pendingDriveFileId);",
"                Map<String, String> headers = Collections.singletonMap(\"Authorization\", \"Bearer \" + token.trim());",
"                hybridPlayer.playMediaWithHeaders(stream, pendingDriveTitle, pendingDriveResumeMs, \"hw\", false, headers);",
"                emitDriveEvent(\"stream_started\", \"Opening your Cloud video in the native player…\", null);",
"            } catch (Exception e) {",
"                emitDriveEvent(\"error\", \"Could not start Drive video playback: \" + safeDriveError(e), null);"
].join("\n");
activity = replaceOnce(activity, oldPlay, newPlay, "validate Cloud token and file id");
fs.writeFileSync(activityPath, activity, "utf8");

let gradle = fs.readFileSync(gradlePath, "utf8");
gradle = replaceOnce(gradle, "versionCode 195", "versionCode 196", "Gradle versionCode 195");
gradle = replaceOnce(gradle, 'versionName "151.10"', 'versionName "151.11"', "Gradle versionName 151.10");
fs.writeFileSync(gradlePath, gradle, "utf8");

console.log("Applied v151.11 native player host sizing fix: always reapply the 16:9 portrait/fullscreen layout height even when the host is already parented by mainVerticalStack; expose host only for active playback; validate Cloud token/file ID; Build 196 metadata.");
