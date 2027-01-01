#!/usr/bin/env python3
"""Apply Telegram Phase 1 overlay after the workflow reconstructs Android from its source ZIP."""
from pathlib import Path
import re
import shutil

ROOT = Path(".")
ANDROID = ROOT / "android"
OVERLAY = ROOT / "tools" / "telegram"
MANAGER_SOURCE = OVERLAY / "BitAnimeTelegramManager.java"
MANAGER_TARGET = ANDROID / "app/src/main/java/com/bitanime/pro/BitAnimeTelegramManager.java"

def require_replace(text, old, new, label):
    if new in text:
        return text
    if old not in text:
        raise RuntimeError("Telegram Phase 1 patch anchor not found: " + label)
    return text.replace(old, new, 1)

def patch_gradle():
    path = ANDROID / "app/build.gradle"
    text = path.read_text(encoding="utf-8")
    if "TELEGRAM_API_ID" not in text:
        env_block = """def telegramApiIdEnv = (System.getenv("TELEGRAM_API_ID") ?: "0").trim()
def telegramApiIdLiteral = (telegramApiIdEnv ==~ /[0-9]+/) ? telegramApiIdEnv : "0"
def telegramApiHashEnv = System.getenv("TELEGRAM_API_HASH") ?: ""

"""
        text = require_replace(text, "android {", env_block + "android {", "app/build.gradle android block")
        ota_pattern = r'(?m)^(\s*)buildConfigField\s+"String",\s+"OTA_REPO".*
        else:
            text = require_replace(text, "defaultConfig {", 'defaultConfig {\n        buildConfigField "int", "TELEGRAM_API_ID", telegramApiIdLiteral\n        buildConfigField "String", "TELEGRAM_API_HASH", groovy.json.JsonOutput.toJson(telegramApiHashEnv)', "app/build.gradle defaultConfig")
    if "com.github.tdlibx:td:1.8.56" not in text:
        end = text.rfind("\n}")
        if end < 0:
            raise RuntimeError("Could not locate dependencies block end in android/app/build.gradle")
        text = text[:end] + "\n    implementation 'com.github.tdlibx:td:1.8.56'\n" + text[end:]
    if "buildFeatures" not in text:
        text = require_replace(text, "dependencies {", "buildFeatures { buildConfig true }\n\ndependencies {", "app/build.gradle buildFeatures")
    elif re.search(r'buildFeatures\s*\{[^}]*buildConfig\s+true', text, re.S) is None:
        text = re.sub(r'buildFeatures\s*\{', 'buildFeatures {\n        buildConfig true', text, count=1)
    path.write_text(text, encoding="utf-8")

def patch_settings():
    path = ANDROID / "settings.gradle"
    text = path.read_text(encoding="utf-8")
    if "https://jitpack.io" not in text:
        start = text.find("dependencyResolutionManagement")
        repo = text.find("repositories {", start)
        if start < 0 or repo < 0:
            raise RuntimeError("Could not locate dependencyResolutionManagement repositories in settings.gradle")
        line_end = text.find("\n", repo)
        text = text[:line_end + 1] + "        maven { url 'https://jitpack.io' }\n" + text[line_end + 1:]
    path.write_text(text, encoding="utf-8")

def patch_main_activity():
    path = ANDROID / "app/src/main/java/com/bitanime/pro/MainActivity.java"
    text = path.read_text(encoding="utf-8")
    if "private BitAnimeTelegramManager telegramManager;" not in text:
        if "private BitAnimeDriveManager driveManager;" in text:
            text = text.replace("private BitAnimeDriveManager driveManager;",
                "private BitAnimeDriveManager driveManager;\\n    private BitAnimeTelegramManager telegramManager;", 1)
        elif re.search(r'(?m)^\\s*private BitAnimeHybridPlayer hybridPlayer;\\s*

    init = """        telegramManager = new BitAnimeTelegramManager(this, new BitAnimeTelegramManager.Callbacks() {
            @Override public void onStatus(JSONObject status) { emitJson("__onBitAnimeTelegramStatus", status); }
            @Override public void onVideos(JSONObject result) { emitJson("__onBitAnimeTelegramVideos", result); }
            @Override public void onProgress(JSONObject progress) { emitJson("__onBitAnimeTelegramProgress", progress); }
            @Override public void onDownloadComplete(JSONObject result) { emitJson("__onBitAnimeTelegramDownloadComplete", result); }
            @Override public void onError(String message) {
                evalJs("window.__onBitAnimeTelegramError && window.__onBitAnimeTelegramError(" + JSONObject.quote(message == null ? "Telegram error" : message) + ");");
            }
        });
        telegramManager.start();

"""
    if "telegramManager = new BitAnimeTelegramManager" not in text:
        text = require_replace(text, "        otaUpdater = new OtaUpdater();", init + "        otaUpdater = new OtaUpdater();",
                              "MainActivity Telegram initialization")

    bridge_methods = """
        @JavascriptInterface
        public String telegramGetStatusJson() {
            return telegramManager != null ? telegramManager.getStatusJson() : "{\\\\"connected\\\\":false,\\\\"authState\\\\":\\\\"unavailable\\\\"}";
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
            String streamUrl = telegramManager.getStreamUrl(fileId);
            return streamUrl != null && launchHybridPlayback(streamUrl, null,
                    title == null ? "Telegram Saved Message" : title, resumeMs);
        }

        @JavascriptInterface
        public void telegramDownloadVideo(int fileId, String title) {
            if (telegramManager != null) telegramManager.downloadVideo(fileId, title);
        }
"""
    if "telegramFetchSavedMessagesVideos()" not in text:
        pattern = r'(@JavascriptInterface\s+public String driveGetStatusJson\(\)\s*\{.*?\n\s*\})'
        text, count = re.subn(pattern, lambda m: m.group(1) + "\n" + bridge_methods, text, count=1, flags=re.S)
        if count != 1:
            raise RuntimeError("Could not locate driveGetStatusJson bridge insertion point")

    if "telegramManager.shutdown()" not in text:
        if "        if (driveManager != null) driveManager.shutdown();" in text:
            text = text.replace("        if (driveManager != null) driveManager.shutdown();",
                "        if (driveManager != null) driveManager.shutdown();\\n        if (telegramManager != null) telegramManager.shutdown();", 1)
        elif "        super.onDestroy();" in text:
            text = text.replace("        super.onDestroy();",
                "        if (telegramManager != null) telegramManager.shutdown();\\n        super.onDestroy();", 1)
        else:
            raise RuntimeError("Could not locate MainActivity onDestroy insertion point")
    path.write_text(text, encoding="utf-8")

def patch_index():
    path = ANDROID / "app/src/main/assets/public/index.html"
    text = path.read_text(encoding="utf-8")
    if "bitanime-telegram-phase1-css" in text and "bitanime-telegram-phase1-js" in text and "telegramSavedMessagesPanel" in text:
        return
    html = (OVERLAY / "telegram-ui.html").read_text(encoding="utf-8")
    css = (OVERLAY / "telegram-ui.css").read_text(encoding="utf-8")
    js = (OVERLAY / "telegram-ui.js").read_text(encoding="utf-8")
    if "telegramSavedMessagesPanel" not in text:
        anchor = '<div id="cloudGrid"'
        if anchor not in text:
            raise RuntimeError("Could not locate cloudGrid in index.html")
        text = text.replace(anchor, html + "\n" + anchor, 1)
    if "bitanime-telegram-phase1-css" not in text:
        anchor = "</head>"
        pos = text.lower().rfind(anchor)
        if pos < 0:
            raise RuntimeError("Could not locate </head> in index.html")
        text = text[:pos] + css + "\n" + text[pos:]
    if "bitanime-telegram-phase1-js" not in text:
        anchor = "</body>"
        pos = text.lower().rfind(anchor)
        if pos < 0:
            raise RuntimeError("Could not locate </body> in index.html")
        text = text[:pos] + js + "\n" + text[pos:]
    path.write_text(text, encoding="utf-8")

def main():
    if not MANAGER_SOURCE.is_file():
        raise RuntimeError("Missing tools/telegram/BitAnimeTelegramManager.java")
    MANAGER_TARGET.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(MANAGER_SOURCE, MANAGER_TARGET)
    patch_gradle()
    patch_settings()
    patch_main_activity()
    patch_index()
    print("Telegram Phase 1 source overlay applied successfully.")

if __name__ == "__main__":
    main()

        if re.search(ota_pattern, text):
            text = re.sub(ota_pattern,
                lambda match: match.group(0) + "\\n" + match.group(1) + 'buildConfigField "int", "TELEGRAM_API_ID", telegramApiIdLiteral' +
                "\\n" + match.group(1) + 'buildConfigField "String", "TELEGRAM_API_HASH", groovy.json.JsonOutput.toJson(telegramApiHashEnv)',
                text, count=1)
        else:
            text = require_replace(text, "defaultConfig {", 'defaultConfig {\n        buildConfigField "int", "TELEGRAM_API_ID", telegramApiIdLiteral\n        buildConfigField "String", "TELEGRAM_API_HASH", groovy.json.JsonOutput.toJson(telegramApiHashEnv)', "app/build.gradle defaultConfig")
    if "com.github.tdlibx:td:1.8.56" not in text:
        end = text.rfind("\n}")
        if end < 0:
            raise RuntimeError("Could not locate dependencies block end in android/app/build.gradle")
        text = text[:end] + "\n    implementation 'com.github.tdlibx:td:1.8.56'\n" + text[end:]
    if "buildFeatures" not in text:
        text = require_replace(text, "dependencies {", "buildFeatures { buildConfig true }\n\ndependencies {", "app/build.gradle buildFeatures")
    elif re.search(r'buildFeatures\s*\{[^}]*buildConfig\s+true', text, re.S) is None:
        text = re.sub(r'buildFeatures\s*\{', 'buildFeatures {\n        buildConfig true', text, count=1)
    path.write_text(text, encoding="utf-8")

def patch_settings():
    path = ANDROID / "settings.gradle"
    text = path.read_text(encoding="utf-8")
    if "https://jitpack.io" not in text:
        start = text.find("dependencyResolutionManagement")
        repo = text.find("repositories {", start)
        if start < 0 or repo < 0:
            raise RuntimeError("Could not locate dependencyResolutionManagement repositories in settings.gradle")
        line_end = text.find("\n", repo)
        text = text[:line_end + 1] + "        maven { url 'https://jitpack.io' }\n" + text[line_end + 1:]
    path.write_text(text, encoding="utf-8")

def patch_main_activity():
    path = ANDROID / "app/src/main/java/com/bitanime/pro/MainActivity.java"
    text = path.read_text(encoding="utf-8")
    if "private BitAnimeTelegramManager telegramManager;" not in text:
        text = require_replace(text, "private BitAnimeDriveManager driveManager;",
            "private BitAnimeDriveManager driveManager;\n    private BitAnimeTelegramManager telegramManager;",
            "MainActivity manager field")

    init = """        telegramManager = new BitAnimeTelegramManager(this, new BitAnimeTelegramManager.Callbacks() {
            @Override public void onStatus(JSONObject status) { emitJson("__onBitAnimeTelegramStatus", status); }
            @Override public void onVideos(JSONObject result) { emitJson("__onBitAnimeTelegramVideos", result); }
            @Override public void onProgress(JSONObject progress) { emitJson("__onBitAnimeTelegramProgress", progress); }
            @Override public void onDownloadComplete(JSONObject result) { emitJson("__onBitAnimeTelegramDownloadComplete", result); }
            @Override public void onError(String message) {
                evalJs("window.__onBitAnimeTelegramError && window.__onBitAnimeTelegramError(" + JSONObject.quote(message == null ? "Telegram error" : message) + ");");
            }
        });
        telegramManager.start();

"""
    if "telegramManager = new BitAnimeTelegramManager" not in text:
        text = require_replace(text, "        otaUpdater = new OtaUpdater();", init + "        otaUpdater = new OtaUpdater();",
                              "MainActivity Telegram initialization")

    bridge_methods = """
        @JavascriptInterface
        public String telegramGetStatusJson() {
            return telegramManager != null ? telegramManager.getStatusJson() : "{\\\\"connected\\\\":false,\\\\"authState\\\\":\\\\"unavailable\\\\"}";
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
            String streamUrl = telegramManager.getStreamUrl(fileId);
            return streamUrl != null && launchHybridPlayback(streamUrl, null,
                    title == null ? "Telegram Saved Message" : title, resumeMs);
        }

        @JavascriptInterface
        public void telegramDownloadVideo(int fileId, String title) {
            if (telegramManager != null) telegramManager.downloadVideo(fileId, title);
        }
"""
    if "telegramFetchSavedMessagesVideos()" not in text:
        pattern = r'(@JavascriptInterface\s+public String driveGetStatusJson\(\)\s*\{.*?\n\s*\})'
        text, count = re.subn(pattern, lambda m: m.group(1) + "\n" + bridge_methods, text, count=1, flags=re.S)
        if count != 1:
            raise RuntimeError("Could not locate driveGetStatusJson bridge insertion point")

    if "telegramManager.shutdown()" not in text:
        text = require_replace(text, "        if (driveManager != null) driveManager.shutdown();",
                              "        if (driveManager != null) driveManager.shutdown();\n        if (telegramManager != null) telegramManager.shutdown();",
                              "MainActivity onDestroy")
    path.write_text(text, encoding="utf-8")

def patch_index():
    path = ANDROID / "app/src/main/assets/public/index.html"
    text = path.read_text(encoding="utf-8")
    if "bitanime-telegram-phase1-css" in text and "bitanime-telegram-phase1-js" in text and "telegramSavedMessagesPanel" in text:
        return
    html = (OVERLAY / "telegram-ui.html").read_text(encoding="utf-8")
    css = (OVERLAY / "telegram-ui.css").read_text(encoding="utf-8")
    js = (OVERLAY / "telegram-ui.js").read_text(encoding="utf-8")
    if "telegramSavedMessagesPanel" not in text:
        anchor = '<div id="cloudGrid"'
        if anchor not in text:
            raise RuntimeError("Could not locate cloudGrid in index.html")
        text = text.replace(anchor, html + "\n" + anchor, 1)
    if "bitanime-telegram-phase1-css" not in text:
        anchor = "</head>"
        pos = text.lower().rfind(anchor)
        if pos < 0:
            raise RuntimeError("Could not locate </head> in index.html")
        text = text[:pos] + css + "\n" + text[pos:]
    if "bitanime-telegram-phase1-js" not in text:
        anchor = "</body>"
        pos = text.lower().rfind(anchor)
        if pos < 0:
            raise RuntimeError("Could not locate </body> in index.html")
        text = text[:pos] + js + "\n" + text[pos:]
    path.write_text(text, encoding="utf-8")

def main():
    if not MANAGER_SOURCE.is_file():
        raise RuntimeError("Missing tools/telegram/BitAnimeTelegramManager.java")
    MANAGER_TARGET.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(MANAGER_SOURCE, MANAGER_TARGET)
    patch_gradle()
    patch_settings()
    patch_main_activity()
    patch_index()
    print("Telegram Phase 1 source overlay applied successfully.")

if __name__ == "__main__":
    main()
, text):
            text = re.sub(r'(?m)^(\\s*private BitAnimeHybridPlayer hybridPlayer;)\\s*

    init = """        telegramManager = new BitAnimeTelegramManager(this, new BitAnimeTelegramManager.Callbacks() {
            @Override public void onStatus(JSONObject status) { emitJson("__onBitAnimeTelegramStatus", status); }
            @Override public void onVideos(JSONObject result) { emitJson("__onBitAnimeTelegramVideos", result); }
            @Override public void onProgress(JSONObject progress) { emitJson("__onBitAnimeTelegramProgress", progress); }
            @Override public void onDownloadComplete(JSONObject result) { emitJson("__onBitAnimeTelegramDownloadComplete", result); }
            @Override public void onError(String message) {
                evalJs("window.__onBitAnimeTelegramError && window.__onBitAnimeTelegramError(" + JSONObject.quote(message == null ? "Telegram error" : message) + ");");
            }
        });
        telegramManager.start();

"""
    if "telegramManager = new BitAnimeTelegramManager" not in text:
        text = require_replace(text, "        otaUpdater = new OtaUpdater();", init + "        otaUpdater = new OtaUpdater();",
                              "MainActivity Telegram initialization")

    bridge_methods = """
        @JavascriptInterface
        public String telegramGetStatusJson() {
            return telegramManager != null ? telegramManager.getStatusJson() : "{\\\\"connected\\\\":false,\\\\"authState\\\\":\\\\"unavailable\\\\"}";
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
            String streamUrl = telegramManager.getStreamUrl(fileId);
            return streamUrl != null && launchHybridPlayback(streamUrl, null,
                    title == null ? "Telegram Saved Message" : title, resumeMs);
        }

        @JavascriptInterface
        public void telegramDownloadVideo(int fileId, String title) {
            if (telegramManager != null) telegramManager.downloadVideo(fileId, title);
        }
"""
    if "telegramFetchSavedMessagesVideos()" not in text:
        pattern = r'(@JavascriptInterface\s+public String driveGetStatusJson\(\)\s*\{.*?\n\s*\})'
        text, count = re.subn(pattern, lambda m: m.group(1) + "\n" + bridge_methods, text, count=1, flags=re.S)
        if count != 1:
            raise RuntimeError("Could not locate driveGetStatusJson bridge insertion point")

    if "telegramManager.shutdown()" not in text:
        text = require_replace(text, "        if (driveManager != null) driveManager.shutdown();",
                              "        if (driveManager != null) driveManager.shutdown();\n        if (telegramManager != null) telegramManager.shutdown();",
                              "MainActivity onDestroy")
    path.write_text(text, encoding="utf-8")

def patch_index():
    path = ANDROID / "app/src/main/assets/public/index.html"
    text = path.read_text(encoding="utf-8")
    if "bitanime-telegram-phase1-css" in text and "bitanime-telegram-phase1-js" in text and "telegramSavedMessagesPanel" in text:
        return
    html = (OVERLAY / "telegram-ui.html").read_text(encoding="utf-8")
    css = (OVERLAY / "telegram-ui.css").read_text(encoding="utf-8")
    js = (OVERLAY / "telegram-ui.js").read_text(encoding="utf-8")
    if "telegramSavedMessagesPanel" not in text:
        anchor = '<div id="cloudGrid"'
        if anchor not in text:
            raise RuntimeError("Could not locate cloudGrid in index.html")
        text = text.replace(anchor, html + "\n" + anchor, 1)
    if "bitanime-telegram-phase1-css" not in text:
        anchor = "</head>"
        pos = text.lower().rfind(anchor)
        if pos < 0:
            raise RuntimeError("Could not locate </head> in index.html")
        text = text[:pos] + css + "\n" + text[pos:]
    if "bitanime-telegram-phase1-js" not in text:
        anchor = "</body>"
        pos = text.lower().rfind(anchor)
        if pos < 0:
            raise RuntimeError("Could not locate </body> in index.html")
        text = text[:pos] + js + "\n" + text[pos:]
    path.write_text(text, encoding="utf-8")

def main():
    if not MANAGER_SOURCE.is_file():
        raise RuntimeError("Missing tools/telegram/BitAnimeTelegramManager.java")
    MANAGER_TARGET.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(MANAGER_SOURCE, MANAGER_TARGET)
    patch_gradle()
    patch_settings()
    patch_main_activity()
    patch_index()
    print("Telegram Phase 1 source overlay applied successfully.")

if __name__ == "__main__":
    main()

        if re.search(ota_pattern, text):
            text = re.sub(ota_pattern,
                lambda match: match.group(0) + "\\n" + match.group(1) + 'buildConfigField "int", "TELEGRAM_API_ID", telegramApiIdLiteral' +
                "\\n" + match.group(1) + 'buildConfigField "String", "TELEGRAM_API_HASH", groovy.json.JsonOutput.toJson(telegramApiHashEnv)',
                text, count=1)
        else:
            text = require_replace(text, "defaultConfig {", 'defaultConfig {\n        buildConfigField "int", "TELEGRAM_API_ID", telegramApiIdLiteral\n        buildConfigField "String", "TELEGRAM_API_HASH", groovy.json.JsonOutput.toJson(telegramApiHashEnv)', "app/build.gradle defaultConfig")
    if "com.github.tdlibx:td:1.8.56" not in text:
        end = text.rfind("\n}")
        if end < 0:
            raise RuntimeError("Could not locate dependencies block end in android/app/build.gradle")
        text = text[:end] + "\n    implementation 'com.github.tdlibx:td:1.8.56'\n" + text[end:]
    if "buildFeatures" not in text:
        text = require_replace(text, "dependencies {", "buildFeatures { buildConfig true }\n\ndependencies {", "app/build.gradle buildFeatures")
    elif re.search(r'buildFeatures\s*\{[^}]*buildConfig\s+true', text, re.S) is None:
        text = re.sub(r'buildFeatures\s*\{', 'buildFeatures {\n        buildConfig true', text, count=1)
    path.write_text(text, encoding="utf-8")

def patch_settings():
    path = ANDROID / "settings.gradle"
    text = path.read_text(encoding="utf-8")
    if "https://jitpack.io" not in text:
        start = text.find("dependencyResolutionManagement")
        repo = text.find("repositories {", start)
        if start < 0 or repo < 0:
            raise RuntimeError("Could not locate dependencyResolutionManagement repositories in settings.gradle")
        line_end = text.find("\n", repo)
        text = text[:line_end + 1] + "        maven { url 'https://jitpack.io' }\n" + text[line_end + 1:]
    path.write_text(text, encoding="utf-8")

def patch_main_activity():
    path = ANDROID / "app/src/main/java/com/bitanime/pro/MainActivity.java"
    text = path.read_text(encoding="utf-8")
    if "private BitAnimeTelegramManager telegramManager;" not in text:
        text = require_replace(text, "private BitAnimeDriveManager driveManager;",
            "private BitAnimeDriveManager driveManager;\n    private BitAnimeTelegramManager telegramManager;",
            "MainActivity manager field")

    init = """        telegramManager = new BitAnimeTelegramManager(this, new BitAnimeTelegramManager.Callbacks() {
            @Override public void onStatus(JSONObject status) { emitJson("__onBitAnimeTelegramStatus", status); }
            @Override public void onVideos(JSONObject result) { emitJson("__onBitAnimeTelegramVideos", result); }
            @Override public void onProgress(JSONObject progress) { emitJson("__onBitAnimeTelegramProgress", progress); }
            @Override public void onDownloadComplete(JSONObject result) { emitJson("__onBitAnimeTelegramDownloadComplete", result); }
            @Override public void onError(String message) {
                evalJs("window.__onBitAnimeTelegramError && window.__onBitAnimeTelegramError(" + JSONObject.quote(message == null ? "Telegram error" : message) + ");");
            }
        });
        telegramManager.start();

"""
    if "telegramManager = new BitAnimeTelegramManager" not in text:
        text = require_replace(text, "        otaUpdater = new OtaUpdater();", init + "        otaUpdater = new OtaUpdater();",
                              "MainActivity Telegram initialization")

    bridge_methods = """
        @JavascriptInterface
        public String telegramGetStatusJson() {
            return telegramManager != null ? telegramManager.getStatusJson() : "{\\\\"connected\\\\":false,\\\\"authState\\\\":\\\\"unavailable\\\\"}";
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
            String streamUrl = telegramManager.getStreamUrl(fileId);
            return streamUrl != null && launchHybridPlayback(streamUrl, null,
                    title == null ? "Telegram Saved Message" : title, resumeMs);
        }

        @JavascriptInterface
        public void telegramDownloadVideo(int fileId, String title) {
            if (telegramManager != null) telegramManager.downloadVideo(fileId, title);
        }
"""
    if "telegramFetchSavedMessagesVideos()" not in text:
        pattern = r'(@JavascriptInterface\s+public String driveGetStatusJson\(\)\s*\{.*?\n\s*\})'
        text, count = re.subn(pattern, lambda m: m.group(1) + "\n" + bridge_methods, text, count=1, flags=re.S)
        if count != 1:
            raise RuntimeError("Could not locate driveGetStatusJson bridge insertion point")

    if "telegramManager.shutdown()" not in text:
        text = require_replace(text, "        if (driveManager != null) driveManager.shutdown();",
                              "        if (driveManager != null) driveManager.shutdown();\n        if (telegramManager != null) telegramManager.shutdown();",
                              "MainActivity onDestroy")
    path.write_text(text, encoding="utf-8")

def patch_index():
    path = ANDROID / "app/src/main/assets/public/index.html"
    text = path.read_text(encoding="utf-8")
    if "bitanime-telegram-phase1-css" in text and "bitanime-telegram-phase1-js" in text and "telegramSavedMessagesPanel" in text:
        return
    html = (OVERLAY / "telegram-ui.html").read_text(encoding="utf-8")
    css = (OVERLAY / "telegram-ui.css").read_text(encoding="utf-8")
    js = (OVERLAY / "telegram-ui.js").read_text(encoding="utf-8")
    if "telegramSavedMessagesPanel" not in text:
        anchor = '<div id="cloudGrid"'
        if anchor not in text:
            raise RuntimeError("Could not locate cloudGrid in index.html")
        text = text.replace(anchor, html + "\n" + anchor, 1)
    if "bitanime-telegram-phase1-css" not in text:
        anchor = "</head>"
        pos = text.lower().rfind(anchor)
        if pos < 0:
            raise RuntimeError("Could not locate </head> in index.html")
        text = text[:pos] + css + "\n" + text[pos:]
    if "bitanime-telegram-phase1-js" not in text:
        anchor = "</body>"
        pos = text.lower().rfind(anchor)
        if pos < 0:
            raise RuntimeError("Could not locate </body> in index.html")
        text = text[:pos] + js + "\n" + text[pos:]
    path.write_text(text, encoding="utf-8")

def main():
    if not MANAGER_SOURCE.is_file():
        raise RuntimeError("Missing tools/telegram/BitAnimeTelegramManager.java")
    MANAGER_TARGET.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(MANAGER_SOURCE, MANAGER_TARGET)
    patch_gradle()
    patch_settings()
    patch_main_activity()
    patch_index()
    print("Telegram Phase 1 source overlay applied successfully.")

if __name__ == "__main__":
    main()
,
                r'\\1\\n    private BitAnimeTelegramManager telegramManager;', text, count=1)
        elif "public class MainActivity {" in text:
            text = text.replace("public class MainActivity {",
                "public class MainActivity {\\n    private BitAnimeTelegramManager telegramManager;", 1)
        else:
            raise RuntimeError("Could not locate a MainActivity field insertion point")

    init = """        telegramManager = new BitAnimeTelegramManager(this, new BitAnimeTelegramManager.Callbacks() {
            @Override public void onStatus(JSONObject status) { emitJson("__onBitAnimeTelegramStatus", status); }
            @Override public void onVideos(JSONObject result) { emitJson("__onBitAnimeTelegramVideos", result); }
            @Override public void onProgress(JSONObject progress) { emitJson("__onBitAnimeTelegramProgress", progress); }
            @Override public void onDownloadComplete(JSONObject result) { emitJson("__onBitAnimeTelegramDownloadComplete", result); }
            @Override public void onError(String message) {
                evalJs("window.__onBitAnimeTelegramError && window.__onBitAnimeTelegramError(" + JSONObject.quote(message == null ? "Telegram error" : message) + ");");
            }
        });
        telegramManager.start();

"""
    if "telegramManager = new BitAnimeTelegramManager" not in text:
        text = require_replace(text, "        otaUpdater = new OtaUpdater();", init + "        otaUpdater = new OtaUpdater();",
                              "MainActivity Telegram initialization")

    bridge_methods = """
        @JavascriptInterface
        public String telegramGetStatusJson() {
            return telegramManager != null ? telegramManager.getStatusJson() : "{\\\\"connected\\\\":false,\\\\"authState\\\\":\\\\"unavailable\\\\"}";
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
            String streamUrl = telegramManager.getStreamUrl(fileId);
            return streamUrl != null && launchHybridPlayback(streamUrl, null,
                    title == null ? "Telegram Saved Message" : title, resumeMs);
        }

        @JavascriptInterface
        public void telegramDownloadVideo(int fileId, String title) {
            if (telegramManager != null) telegramManager.downloadVideo(fileId, title);
        }
"""
    if "telegramFetchSavedMessagesVideos()" not in text:
        pattern = r'(@JavascriptInterface\s+public String driveGetStatusJson\(\)\s*\{.*?\n\s*\})'
        text, count = re.subn(pattern, lambda m: m.group(1) + "\n" + bridge_methods, text, count=1, flags=re.S)
        if count != 1:
            raise RuntimeError("Could not locate driveGetStatusJson bridge insertion point")

    if "telegramManager.shutdown()" not in text:
        text = require_replace(text, "        if (driveManager != null) driveManager.shutdown();",
                              "        if (driveManager != null) driveManager.shutdown();\n        if (telegramManager != null) telegramManager.shutdown();",
                              "MainActivity onDestroy")
    path.write_text(text, encoding="utf-8")

def patch_index():
    path = ANDROID / "app/src/main/assets/public/index.html"
    text = path.read_text(encoding="utf-8")
    if "bitanime-telegram-phase1-css" in text and "bitanime-telegram-phase1-js" in text and "telegramSavedMessagesPanel" in text:
        return
    html = (OVERLAY / "telegram-ui.html").read_text(encoding="utf-8")
    css = (OVERLAY / "telegram-ui.css").read_text(encoding="utf-8")
    js = (OVERLAY / "telegram-ui.js").read_text(encoding="utf-8")
    if "telegramSavedMessagesPanel" not in text:
        anchor = '<div id="cloudGrid"'
        if anchor not in text:
            raise RuntimeError("Could not locate cloudGrid in index.html")
        text = text.replace(anchor, html + "\n" + anchor, 1)
    if "bitanime-telegram-phase1-css" not in text:
        anchor = "</head>"
        pos = text.lower().rfind(anchor)
        if pos < 0:
            raise RuntimeError("Could not locate </head> in index.html")
        text = text[:pos] + css + "\n" + text[pos:]
    if "bitanime-telegram-phase1-js" not in text:
        anchor = "</body>"
        pos = text.lower().rfind(anchor)
        if pos < 0:
            raise RuntimeError("Could not locate </body> in index.html")
        text = text[:pos] + js + "\n" + text[pos:]
    path.write_text(text, encoding="utf-8")

def main():
    if not MANAGER_SOURCE.is_file():
        raise RuntimeError("Missing tools/telegram/BitAnimeTelegramManager.java")
    MANAGER_TARGET.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(MANAGER_SOURCE, MANAGER_TARGET)
    patch_gradle()
    patch_settings()
    patch_main_activity()
    patch_index()
    print("Telegram Phase 1 source overlay applied successfully.")

if __name__ == "__main__":
    main()

        if re.search(ota_pattern, text):
            text = re.sub(ota_pattern,
                lambda match: match.group(0) + "\\n" + match.group(1) + 'buildConfigField "int", "TELEGRAM_API_ID", telegramApiIdLiteral' +
                "\\n" + match.group(1) + 'buildConfigField "String", "TELEGRAM_API_HASH", groovy.json.JsonOutput.toJson(telegramApiHashEnv)',
                text, count=1)
        else:
            text = require_replace(text, "defaultConfig {", 'defaultConfig {\n        buildConfigField "int", "TELEGRAM_API_ID", telegramApiIdLiteral\n        buildConfigField "String", "TELEGRAM_API_HASH", groovy.json.JsonOutput.toJson(telegramApiHashEnv)', "app/build.gradle defaultConfig")
    if "com.github.tdlibx:td:1.8.56" not in text:
        end = text.rfind("\n}")
        if end < 0:
            raise RuntimeError("Could not locate dependencies block end in android/app/build.gradle")
        text = text[:end] + "\n    implementation 'com.github.tdlibx:td:1.8.56'\n" + text[end:]
    if "buildFeatures" not in text:
        text = require_replace(text, "dependencies {", "buildFeatures { buildConfig true }\n\ndependencies {", "app/build.gradle buildFeatures")
    elif re.search(r'buildFeatures\s*\{[^}]*buildConfig\s+true', text, re.S) is None:
        text = re.sub(r'buildFeatures\s*\{', 'buildFeatures {\n        buildConfig true', text, count=1)
    path.write_text(text, encoding="utf-8")

def patch_settings():
    path = ANDROID / "settings.gradle"
    text = path.read_text(encoding="utf-8")
    if "https://jitpack.io" not in text:
        start = text.find("dependencyResolutionManagement")
        repo = text.find("repositories {", start)
        if start < 0 or repo < 0:
            raise RuntimeError("Could not locate dependencyResolutionManagement repositories in settings.gradle")
        line_end = text.find("\n", repo)
        text = text[:line_end + 1] + "        maven { url 'https://jitpack.io' }\n" + text[line_end + 1:]
    path.write_text(text, encoding="utf-8")

def patch_main_activity():
    path = ANDROID / "app/src/main/java/com/bitanime/pro/MainActivity.java"
    text = path.read_text(encoding="utf-8")
    if "private BitAnimeTelegramManager telegramManager;" not in text:
        text = require_replace(text, "private BitAnimeDriveManager driveManager;",
            "private BitAnimeDriveManager driveManager;\n    private BitAnimeTelegramManager telegramManager;",
            "MainActivity manager field")

    init = """        telegramManager = new BitAnimeTelegramManager(this, new BitAnimeTelegramManager.Callbacks() {
            @Override public void onStatus(JSONObject status) { emitJson("__onBitAnimeTelegramStatus", status); }
            @Override public void onVideos(JSONObject result) { emitJson("__onBitAnimeTelegramVideos", result); }
            @Override public void onProgress(JSONObject progress) { emitJson("__onBitAnimeTelegramProgress", progress); }
            @Override public void onDownloadComplete(JSONObject result) { emitJson("__onBitAnimeTelegramDownloadComplete", result); }
            @Override public void onError(String message) {
                evalJs("window.__onBitAnimeTelegramError && window.__onBitAnimeTelegramError(" + JSONObject.quote(message == null ? "Telegram error" : message) + ");");
            }
        });
        telegramManager.start();

"""
    if "telegramManager = new BitAnimeTelegramManager" not in text:
        text = require_replace(text, "        otaUpdater = new OtaUpdater();", init + "        otaUpdater = new OtaUpdater();",
                              "MainActivity Telegram initialization")

    bridge_methods = """
        @JavascriptInterface
        public String telegramGetStatusJson() {
            return telegramManager != null ? telegramManager.getStatusJson() : "{\\\\"connected\\\\":false,\\\\"authState\\\\":\\\\"unavailable\\\\"}";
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
            String streamUrl = telegramManager.getStreamUrl(fileId);
            return streamUrl != null && launchHybridPlayback(streamUrl, null,
                    title == null ? "Telegram Saved Message" : title, resumeMs);
        }

        @JavascriptInterface
        public void telegramDownloadVideo(int fileId, String title) {
            if (telegramManager != null) telegramManager.downloadVideo(fileId, title);
        }
"""
    if "telegramFetchSavedMessagesVideos()" not in text:
        pattern = r'(@JavascriptInterface\s+public String driveGetStatusJson\(\)\s*\{.*?\n\s*\})'
        text, count = re.subn(pattern, lambda m: m.group(1) + "\n" + bridge_methods, text, count=1, flags=re.S)
        if count != 1:
            raise RuntimeError("Could not locate driveGetStatusJson bridge insertion point")

    if "telegramManager.shutdown()" not in text:
        text = require_replace(text, "        if (driveManager != null) driveManager.shutdown();",
                              "        if (driveManager != null) driveManager.shutdown();\n        if (telegramManager != null) telegramManager.shutdown();",
                              "MainActivity onDestroy")
    path.write_text(text, encoding="utf-8")

def patch_index():
    path = ANDROID / "app/src/main/assets/public/index.html"
    text = path.read_text(encoding="utf-8")
    if "bitanime-telegram-phase1-css" in text and "bitanime-telegram-phase1-js" in text and "telegramSavedMessagesPanel" in text:
        return
    html = (OVERLAY / "telegram-ui.html").read_text(encoding="utf-8")
    css = (OVERLAY / "telegram-ui.css").read_text(encoding="utf-8")
    js = (OVERLAY / "telegram-ui.js").read_text(encoding="utf-8")
    if "telegramSavedMessagesPanel" not in text:
        anchor = '<div id="cloudGrid"'
        if anchor not in text:
            raise RuntimeError("Could not locate cloudGrid in index.html")
        text = text.replace(anchor, html + "\n" + anchor, 1)
    if "bitanime-telegram-phase1-css" not in text:
        anchor = "</head>"
        pos = text.lower().rfind(anchor)
        if pos < 0:
            raise RuntimeError("Could not locate </head> in index.html")
        text = text[:pos] + css + "\n" + text[pos:]
    if "bitanime-telegram-phase1-js" not in text:
        anchor = "</body>"
        pos = text.lower().rfind(anchor)
        if pos < 0:
            raise RuntimeError("Could not locate </body> in index.html")
        text = text[:pos] + js + "\n" + text[pos:]
    path.write_text(text, encoding="utf-8")

def main():
    if not MANAGER_SOURCE.is_file():
        raise RuntimeError("Missing tools/telegram/BitAnimeTelegramManager.java")
    MANAGER_TARGET.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(MANAGER_SOURCE, MANAGER_TARGET)
    patch_gradle()
    patch_settings()
    patch_main_activity()
    patch_index()
    print("Telegram Phase 1 source overlay applied successfully.")

if __name__ == "__main__":
    main()
