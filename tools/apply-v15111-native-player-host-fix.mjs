import fs from "node:fs";
import path from "node:path";

const root = process.argv[2] || process.cwd();
const activityPath = path.join(root, "android/app/src/main/java/com/bitanime/pro/MainActivity.java");
const gradlePath = path.join(root, "android/app/build.gradle");

function replaceRangeOnce(source, startMarker, endMarker, replacement, label) {
  const start = source.indexOf(startMarker);
  if (start < 0) throw new Error("Missing anchor: " + label + " (start)");
  if (source.indexOf(startMarker, start + startMarker.length) >= 0) {
    throw new Error("Ambiguous anchor: " + label + " (start)");
  }
  const end = source.indexOf(endMarker, start);
  if (end < 0) throw new Error("Missing anchor: " + label + " (end)");
  return source.slice(0, start) + replacement + source.slice(end);
}

function replaceOnce(source, from, to, label) {
  const at = source.indexOf(from);
  if (at < 0) throw new Error("Missing anchor: " + label);
  if (source.indexOf(from, at + from.length) >= 0) throw new Error("Ambiguous anchor: " + label);
  return source.slice(0, at) + to + source.slice(at + from.length);
}

let activity = fs.readFileSync(activityPath, "utf8");
const startMarker = "if (nativePlayerHost.getParent() != mainVerticalStack) {";
const endMarker = "nativePlayerHost.setBackgroundColor(Color.BLACK);";
const replacement = [
"if (nativePlayerHost.getParent() != mainVerticalStack) {",
"                                ViewGroup curParent = (ViewGroup) nativePlayerHost.getParent();",
"                                if (curParent != null) curParent.removeView(nativePlayerHost);",
"                                LinearLayout.LayoutParams initial = new LinearLayout.LayoutParams(",
"                                        ViewGroup.LayoutParams.MATCH_PARENT, 0",
"                                );",
"                                mainVerticalStack.addView(nativePlayerHost, 0, initial);",
"                            }",
"",
"                            // XML starts this host at 0dp. Always resize it, even when it",
"                            // was already parented by mainVerticalStack before playback.",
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
"                            if (mainVerticalStack.indexOfChild(nativePlayerHost) != 0) {",
"                                mainVerticalStack.removeView(nativePlayerHost);",
"                                mainVerticalStack.addView(nativePlayerHost, 0, playerParams);",
"                            }",
"                            nativePlayerHost.setVisibility(",
"                                    mode == BitAnimeHybridPlayer.VIEW_HIDDEN ? View.GONE : View.VISIBLE",
"                            );",
"                            "
].join("\n");
activity = replaceRangeOnce(activity, startMarker, endMarker, replacement + endMarker, "native player host resize");
fs.writeFileSync(activityPath, activity, "utf8");

let gradle = fs.readFileSync(gradlePath, "utf8");
gradle = replaceOnce(gradle, "versionCode 195", "versionCode 196", "Gradle versionCode 195");
gradle = replaceOnce(gradle, 'versionName "151.10"', 'versionName "151.11"', "Gradle versionName 151.10");
fs.writeFileSync(gradlePath, gradle, "utf8");

console.log("Applied v151.11 native player host sizing fix: always reapply the 16:9 portrait/fullscreen height even when the host is already parented by mainVerticalStack; explicitly hide it only after playback closes; Build 196 metadata.");
