#!/usr/bin/env python3
"""Apply Telegram Phase 1 overlay after the workflow reconstructs Android from its source ZIP."""
from pathlib import Path
import re
import shutil

ANDROID = Path("android")
OVERLAY = Path("tools/telegram")
MANAGER_SOURCE = OVERLAY / "BitAnimeTelegramManager.java"
MANAGER_TARGET = ANDROID / "app/src/main/java/com/bitanime/pro/BitAnimeTelegramManager.java"

def need(condition, message):
    if not condition:
        raise RuntimeError(message)

def patch_gradle():
    path = ANDROID / "app/build.gradle"
    text = path.read_text(encoding="utf-8")

    if "TELEGRAM_API_ID" not in text:
        env_block = (
            'def telegramApiIdEnv = (System.getenv("TELEGRAM_API_ID") ?: "0").trim()\n'
            'def telegramApiIdLiteral = (telegramApiIdEnv ==~ /[0-9]+/) ? telegramApiIdEnv : "0"\n'
            'def telegramApiHashEnv = System.getenv("TELEGRAM_API_HASH") ?: ""\n\n'
        )
        need("android {" in text, "Missing android { block in app/build.gradle")
        text = text.replace("android {", env_block + "android {", 1)

        ota_start = text.find('buildConfigField "String", "OTA_REPO"')
        if ota_start >= 0:
            line_end = text.find("\n", ota_start)
            need(line_end >= 0, "Malformed OTA_REPO buildConfigField")
            addition = (
                '\n        buildConfigField "int", "TELEGRAM_API_ID", telegramApiIdLiteral'
                '\n        buildConfigField "String", "TELEGRAM_API_HASH", groovy.json.JsonOutput.toJson(telegramApiHashEnv)'
            )
            text = text[:line_end] + addition + text[line_end:]
        else:
            text = text.replace(
                "defaultConfig {",
                'defaultConfig {\n        buildConfigField "int", "TELEGRAM_API_ID", telegramApiIdLiteral'
                '\n        buildConfigField "String", "TELEGRAM_API_HASH", groovy.json.JsonOutput.toJson(telegramApiHashEnv)',
                1
            )

    if "com.github.tdlibx:td:1.8.56" not in text:
        dependency_block = re.search(r"(?m)^dependencies\s*\{", text)
        if dependency_block:
            text = text[:dependency_block.end()] + "\n    implementation 'com.github.tdlibx:td:1.8.56'" + text[dependency_block.end():]
        else:
            text = text.rstrip() + "\n\ndependencies {\n    implementation 'com.github.tdlibx:td:1.8.56'\n}\n"

    if re.search(r"buildFeatures\s*\{[^}]*buildConfig\s+true", text, re.S) is None:
        # buildFeatures belongs inside android {}, not at project/dependencies scope.
        android_end = re.search(r"\n}\s*\n\s*dependencies\s*\{", text)
        need(android_end is not None, "Could not find android block closing brace before dependencies in app/build.gradle")
        text = text[:android_end.start()] + "\n    buildFeatures { buildConfig true }\n" + text[android_end.start():]

    path.write_text(text, encoding="utf-8")

def patch_settings():
    path = ANDROID / "settings.gradle"
    text = path.read_text(encoding="utf-8")
    if "https://jitpack.io" not in text:
        start = text.find("dependencyResolutionManagement")
        repo = text.find("repositories {", start)
        need(start >= 0 and repo >= 0, "Could not locate dependencyResolutionManagement repositories in settings.gradle")
        line_end = text.find("\n", repo)
        text = text[:line_end + 1] + "        maven { url 'https://jitpack.io' }\n" + text[line_end + 1:]
    path.write_text(text, encoding="utf-8")

def patch_main_activity():
    path = ANDROID / "app/src/main/java/com/bitanime/pro/MainActivity.java"
    text = path.read_text(encoding="utf-8")


    if "private void emitTelegramJson(" not in text:
        class_match = re.search(r"public\s+class\s+MainActivity\b[^{]*\{", text)
        need(class_match is not None, "Could not locate MainActivity class for Telegram callback helper")
        callback_helper = """
    private void emitTelegramJson(String functionName, JSONObject payload) {
        String json = payload != null ? payload.toString() : "{}";
        String script = "window." + functionName + " && window." + functionName + "(" + json + ");";
        runOnUiThread(() -> {
            if (webView != null) webView.evaluateJavascript(script, null);
        });
    }

"""
        text = text[:class_match.end()] + callback_helper + text[class_match.end():]

    if "private BitAnimeTelegramManager telegramManager;" not in text:
        anchors = [
            "private BitAnimeDriveManager driveManager;",
            "private BitAnimeHybridPlayer hybridPlayer;",
        ]
        inserted = False
        for anchor in anchors:
            if anchor in text:
                text = text.replace(anchor, anchor + "\n    private BitAnimeTelegramManager telegramManager;", 1)
                inserted = True
                break
        if not inserted:
            class_match = re.search(r"public\s+class\s+MainActivity\b[^{]*\{", text)
            if class_match:
                text = text[:class_match.end()] + "\n    private BitAnimeTelegramManager telegramManager;" + text[class_match.end():]
                inserted = True
        need(inserted, "Could not locate MainActivity class/field insertion point")

    init = """        telegramManager = new BitAnimeTelegramManager(this, new BitAnimeTelegramManager.Callbacks() {
            @Override public void onStatus(JSONObject status) { emitTelegramJson("__onBitAnimeTelegramStatus", status); }
            @Override public void onVideos(JSONObject result) { emitTelegramJson("__onBitAnimeTelegramVideos", result); }
            @Override public void onProgress(JSONObject progress) { emitTelegramJson("__onBitAnimeTelegramProgress", progress); }
            @Override public void onDownloadComplete(JSONObject result) { emitTelegramJson("__onBitAnimeTelegramDownloadComplete", result); }
            @Override public void onError(String message) {
                evalJs("window.__onBitAnimeTelegramError && window.__onBitAnimeTelegramError(" + JSONObject.quote(message == null ? "Telegram error" : message) + ");");
            }
        });
        telegramManager.start();

"""
    if "telegramManager = new BitAnimeTelegramManager" not in text:
        if "        otaUpdater = new OtaUpdater();" in text:
            text = text.replace("        otaUpdater = new OtaUpdater();", init + "        otaUpdater = new OtaUpdater();", 1)
        else:
            load_call = re.search(r"(?m)^\s*webView\.loadUrl\(", text)
            if load_call:
                text = text[:load_call.start()] + init + text[load_call.start():]
            else:
                on_create = re.search(r"(?s)(?:protected|public)\s+void\s+onCreate\s*\(\s*Bundle\s+\w+\s*\)\s*\{", text)
                need(on_create is not None, "Could not locate MainActivity onCreate initialization point")
                text = text[:on_create.end()] + "\n" + init + text[on_create.end():]

    bridge_methods = r"""
        @JavascriptInterface
        public String telegramGetStatusJson() {
            if (telegramManager != null) return telegramManager.getStatusJson();
            JSONObject unavailable = new JSONObject();
            try {
                unavailable.put("connected", false);
                unavailable.put("authState", "unavailable");
            } catch (Exception ignored) {}
            return unavailable.toString();
        }

        @JavascriptInterface
        public void telegramSetAuthenticationPhoneNumber(String phone) {
            if (telegramManager != null) telegramManager.setAuthenticationPhoneNumber(phone);
        }

        @JavascriptInterface
        public void telegramCheckAuthenticationCode(String code) {
            if (telegramManager != null) telegramManager.checkAuthenticationCode(code);
        }

        @JavascriptInterface
        public void telegramCheckAuthenticationPassword(String password) {
            if (telegramManager != null) telegramManager.checkAuthenticationPassword(password);
        }

        @JavascriptInterface
        public void telegramLogout() {
            if (telegramManager != null) telegramManager.logout();
        }

        @JavascriptInterface
        public void telegramFetchSavedMessagesVideos() {
            if (telegramManager != null) telegramManager.fetchSavedMessagesVideos();
        }

        @JavascriptInterface
        public boolean telegramPlayVideo(int fileId, String title, long resumeMs) {
            if (telegramManager == null || hybridPlayer == null) return false;
            final String streamUrl = telegramManager.getStreamUrl(fileId);
            if (streamUrl == null) return false;
            final String playTitle = title == null ? "Telegram Saved Message" : title;
            runOnUiThread(() -> {
                if (hybridPlayer == null) return;
                try {
                    java.lang.reflect.Method playerMethod;
                    try {
                        playerMethod = hybridPlayer.getClass().getMethod("playMedia",
                                String.class, String.class, long.class, String.class, boolean.class);
                        playerMethod.invoke(hybridPlayer, streamUrl, playTitle, resumeMs, null, false);
                    } catch (NoSuchMethodException legacyPlayer) {
                        playerMethod = hybridPlayer.getClass().getMethod("playMedia",
                                String.class, String.class, long.class);
                        playerMethod.invoke(hybridPlayer, streamUrl, playTitle, resumeMs);
                    }
                } catch (Exception ignored) {
                    runOnUiThread(() -> {
                        if (webView != null) webView.evaluateJavascript(
                                "window.__onBitAnimeTelegramError && window.__onBitAnimeTelegramError('The native player could not start this Telegram video.');",
                                null);
                    });
                }
            });
            return true;
        }

        @JavascriptInterface
        public void telegramDownloadVideo(int fileId, String title) {
            if (telegramManager != null) telegramManager.downloadVideo(fileId, title);
        }
"""
    if "telegramFetchSavedMessagesVideos()" not in text:
        pattern = re.compile(r"(@JavascriptInterface\s+public String driveGetStatusJson\(\)\s*\{.*?\n\s*\})", re.S)
        match = pattern.search(text)
        if match:
            text = text[:match.end()] + "\n" + bridge_methods + text[match.end():]
        else:
            annotation = text.find("@JavascriptInterface")
            need(annotation >= 0, "Could not locate any @JavascriptInterface bridge method")
            text = text[:annotation] + bridge_methods + "\n" + text[annotation:]

    if "telegramManager.shutdown()" not in text:
        if "        if (driveManager != null) driveManager.shutdown();" in text:
            text = text.replace(
                "        if (driveManager != null) driveManager.shutdown();",
                "        if (driveManager != null) driveManager.shutdown();\n        if (telegramManager != null) telegramManager.shutdown();",
                1
            )
        elif "        super.onDestroy();" in text:
            text = text.replace("        super.onDestroy();",
                "        if (telegramManager != null) telegramManager.shutdown();\n        super.onDestroy();", 1)
        else:
            raise RuntimeError("Could not locate MainActivity onDestroy insertion point")

    path.write_text(text, encoding="utf-8")

def patch_index():
    path = ANDROID / "app/src/main/assets/public/index.html"
    text = path.read_text(encoding="utf-8")
    if "telegramSavedMessagesPanel" in text and "bitanime-telegram-phase1-css" in text and "bitanime-telegram-phase1-js" in text:
        return

    html = (OVERLAY / "telegram-ui.html").read_text(encoding="utf-8")
    css = (OVERLAY / "telegram-ui.css").read_text(encoding="utf-8")
    js = (OVERLAY / "telegram-ui.js").read_text(encoding="utf-8")

    if "telegramSavedMessagesPanel" not in text:
        # Prefer the Cloud tab itself; v175.9 changed the old cloudGrid element ID.
        cloud_section = re.search(r"<section\b[^>]*\bid=[\\\"']tab-CLOUD[\\\"'][^>]*>", text, re.I)
        if cloud_section:
            insert_at = cloud_section.end()
            text = text[:insert_at] + "\n" + html + "\n" + text[insert_at:]
        else:
            # Tolerant fallback for layouts that no longer have a dedicated Cloud section.
            body_end = text.lower().rfind("</body>")
            if body_end >= 0:
                text = text[:body_end] + html + "\n" + text[body_end:]
            else:
                text += "\n" + html

    if "bitanime-telegram-phase1-css" not in text:
        pos = text.lower().rfind("</head>")
        if pos >= 0:
            text = text[:pos] + css + "\n" + text[pos:]
        else:
            text = css + "\n" + text

    if "bitanime-telegram-phase1-js" not in text:
        pos = text.lower().rfind("</body>")
        if pos >= 0:
            text = text[:pos] + js + "\n" + text[pos:]
        else:
            text += "\n" + js

    path.write_text(text, encoding="utf-8")

def main():
    need(MANAGER_SOURCE.is_file(), "Missing tools/telegram/BitAnimeTelegramManager.java")
    MANAGER_TARGET.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(MANAGER_SOURCE, MANAGER_TARGET)
    patch_gradle()
    patch_settings()
    patch_main_activity()
    patch_index()
    print("Telegram Phase 1 source overlay applied successfully.")

if __name__ == "__main__":
    main()
