#!/usr/bin/env node
/**
 * BitAnime Pro v180.0 (Build 262) — Zero-Dependency Modular Bundler & Static Gatekeeper
 *
 * Usage:
 *   node tools/build-v180.mjs           # Build src/v180 -> android/app/src/main/assets/public + run all gates
 *   node tools/build-v180.mjs --verify  # Verify committed assets/public matches fresh build + run all gates
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SRC_DIR = path.join(ROOT, "src", "v180");
const PUB_DIR = path.join(ROOT, "android", "app", "src", "main", "assets", "public");
const JAVA_DIR = path.join(ROOT, "android", "app", "src", "main", "java");
const GRADLE_FILE = path.join(ROOT, "android", "app", "build.gradle");
const MANIFEST_FILE = path.join(PUB_DIR, "manifest.json");

const VERIFY_ONLY = process.argv.includes("--verify");
const MAX_PUBLIC_BYTES = 460800; // 450 KB exact
const EXPECTED_VERSION = "180.0";
const EXPECTED_BUILD = "262";

function listFilesSorted(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith(ext))
    .sort()
    .map((f) => path.join(dir, f));
}

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function nodeCheck(filePath) {
  execFileSync(process.execPath, ["--check", filePath], { stdio: "pipe" });
}

function rgbToHsl(r, g, b) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = ((gn - bn) / d) + (gn < bn ? 6 : 0);
    else if (max === gn) h = ((bn - rn) / d) + 2;
    else h = ((rn - gn) / d) + 4;
    h *= 60;
  }
  return { h: Math.round(h) % 360, s: Math.round(s * 100), l: Math.round(l * 100) };
}

// Strict orange/amber/gold ban: HSL hue 14..56 with noticeable saturation
// Pure lemon-yellow (#EEF75E, hue 64) for the mandated slim top banner is permitted.
function isOrangeRgb(r, g, b) {
  const { h, s, l } = rgbToHsl(r, g, b);
  return h >= 14 && h <= 56 && s >= 28 && l >= 14 && l <= 90;
}

function findOrangeViolations(text, fileLabel) {
  const hits = [];
  for (const m of text.matchAll(/#([0-9a-fA-F]{6})\b/g)) {
    const hex = m[1];
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    if (isOrangeRgb(r, g, b)) {
      hits.push(`${fileLabel}: #${hex} (hsl=${JSON.stringify(rgbToHsl(r, g, b))})`);
    }
  }
  for (const m of text.matchAll(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/gi)) {
    const r = Number(m[1]), g = Number(m[2]), b = Number(m[3]);
    if (isOrangeRgb(r, g, b)) {
      hits.push(`${fileLabel}: ${m[0]})`);
    }
  }
  if (fileLabel.endsWith(".css")) {
    const cleanCss = text.replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of cleanCss.matchAll(/:\s*[^;]*\b(orange|darkorange|orangered|coral|tomato|amber|gold)\b/gi)) {
      hits.push(`${fileLabel}: named color "${m[1]}"`);
    }
  }
  return hits;
}

function assertHtmlBalanced(html) {
  const voidTags = new Set([
    "meta", "link", "input", "img", "br", "hr", "source",
    "path", "circle", "rect", "polygon", "line", "polyline", "ellipse", "stop"
  ]);
  const stripped = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<!DOCTYPE[^>]*>/i, "");
  const stack = [];
  for (const m of stripped.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g)) {
    const isClose = m[1] === "/";
    const tag = m[2].toLowerCase();
    const selfClose = /\/\s*$/.test(m[3]) || voidTags.has(tag);
    if (isClose) {
      if (voidTags.has(tag)) continue;
      const top = stack.pop();
      if (top !== tag) {
        throw new Error(`Unbalanced HTML tag: expected </${top || "none"}>, got </${tag}>`);
      }
    } else if (!selfClose) {
      stack.push(tag);
    }
  }
  if (stack.length) {
    throw new Error(`Unclosed HTML tags: ${stack.join(", ")}`);
  }
}

function buildArtifacts() {
  const cssFiles = listFilesSorted(path.join(SRC_DIR, "css"), ".css");
  const dataFiles = listFilesSorted(path.join(SRC_DIR, "data"), ".js");
  const jsFiles = listFilesSorted(path.join(SRC_DIR, "js"), ".js");
  const htmlSrcPath = path.join(SRC_DIR, "index.html");

  if (!fs.existsSync(htmlSrcPath)) throw new Error("Missing src/v180/index.html");
  if (!cssFiles.length) throw new Error("No CSS source files in src/v180/css/");
  if (!jsFiles.length) throw new Error("No JS source files in src/v180/js/");

  for (const jf of [...dataFiles, ...jsFiles]) {
    nodeCheck(jf);
  }

  const compactCss = (txt) => txt
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*([{}:;,>~])\s*/g, "$1")
    .replace(/;\}/g, "}")
    .trim();

  const compactHtml = (txt) => txt
    .replace(/<!--[\s\S]*?-->/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join("")
    .replace(/>\s+</g, "><") + "\n";

  const compactJs = (txt) => txt
    .replace(/^\s*\/\*[\s\S]*?\*\/\s*$/gm, "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("//"))
    .join("\n");

  const cssOut = cssFiles
    .map((f) => compactCss(fs.readFileSync(f, "utf8")))
    .join("") + "\n";

  const jsParts = [...dataFiles, ...jsFiles].map((f) => compactJs(fs.readFileSync(f, "utf8")));
  const jsOut = `/* BitAnime Pro v${EXPECTED_VERSION} (Build ${EXPECTED_BUILD}) */\n(function(){\n"use strict";\n${jsParts.join("\n")}\n})();\n`;

  const htmlOut = compactHtml(fs.readFileSync(htmlSrcPath, "utf8"));

  return {
    "index.html": htmlOut,
    "app.css": cssOut,
    "app.bundle.js": jsOut,
    counts: { css: cssFiles.length, data: dataFiles.length, js: jsFiles.length }
  };
}

function main() {
  const built = buildArtifacts();

  if (VERIFY_ONLY) {
    for (const name of ["index.html", "app.css", "app.bundle.js"]) {
      const target = path.join(PUB_DIR, name);
      if (!fs.existsSync(target)) {
        throw new Error(`Missing built asset: ${path.relative(ROOT, target)}`);
      }
      const existing = fs.readFileSync(target, "utf8");
      if (existing !== built[name]) {
        throw new Error(`Out-of-date built asset: ${path.relative(ROOT, target)} — run node tools/build-v180.mjs`);
      }
    }
  } else {
    fs.mkdirSync(PUB_DIR, { recursive: true });
    for (const name of ["index.html", "app.css", "app.bundle.js"]) {
      fs.writeFileSync(path.join(PUB_DIR, name), built[name], "utf8");
    }
  }

  // Gate 1: node --check on final bundle
  const bundlePath = path.join(PUB_DIR, "app.bundle.js");
  nodeCheck(bundlePath);

  // Gate 2: CSS brace balance & HTML tag balance
  const cssText = built["app.css"];
  const openBraces = (cssText.match(/\{/g) || []).length;
  const closeBraces = (cssText.match(/\}/g) || []).length;
  if (openBraces !== closeBraces) {
    throw new Error(`Unbalanced CSS braces: {=${openBraces} vs }=${closeBraces}`);
  }
  assertHtmlBalanced(built["index.html"]);

  // Gate 3: Zero literal closing style/script tags inside CSS or JS
  const closeStyleRe = new RegExp("<" + "/style", "i");
  const closeScriptRe = new RegExp("<" + "/script", "i");
  for (const [label, body] of [["app.css", cssText], ["app.bundle.js", built["app.bundle.js"]]]) {
    if (closeStyleRe.test(body) || closeScriptRe.test(body)) {
      throw new Error(`Forbidden literal closing style/script tag inside ${label}`);
    }
  }

  // Gate 4: Zero backdrop-filter and zero setInterval
  const bfRe = /backdrop-filter\s*:/i;
  if (bfRe.test(cssText) || bfRe.test(built["app.bundle.js"])) {
    throw new Error("Forbidden backdrop-filter declaration detected");
  }
  if (/\bsetInterval\s*\(/.test(built["app.bundle.js"])) {
    throw new Error("Forbidden polling setInterval() detected in app.bundle.js");
  }

  // Gate 5: Zero orange across src/v180, assets/public, and Java wrapper
  const orangeHits = [];
  for (const fp of walkFiles(SRC_DIR)) {
    orangeHits.push(...findOrangeViolations(fs.readFileSync(fp, "utf8"), path.relative(ROOT, fp)));
  }
  for (const fp of walkFiles(PUB_DIR)) {
    if (/\.(html|css|js|svg|json)$/i.test(fp)) {
      orangeHits.push(...findOrangeViolations(fs.readFileSync(fp, "utf8"), path.relative(ROOT, fp)));
    }
  }
  const KNOWN_ORANGE_JAVA = /#(?:[0-9a-f]{2})?(?:ff7a45|ff7a18|f59e0b|e5a93b|f5b935|eab308|fb923c|f97316|ea580c|d97706|ffa500|ff6b00|ff5500|ff8c00|ff9800|ffb300|ffc107)\b/gi;
  for (const fp of walkFiles(JAVA_DIR)) {
    if (fp.endsWith(".java")) {
      const m = fs.readFileSync(fp, "utf8").match(KNOWN_ORANGE_JAVA);
      if (m) orangeHits.push(`${path.relative(ROOT, fp)}: ${m.join(", ")}`);
    }
  }
  if (orangeHits.length) {
    throw new Error(`Orange color violations:\n  ${orangeHits.join("\n  ")}`);
  }

  // Gate 6: Zero banned strings / placeholders & zero hardcoded API keys
  const BANNED_STRINGS = [
    "Browse by Genre",
    "Quick Collections & Jump To",
    "Your BitAnime Vault",
    "No new episodes",
    "Official Studio",
    "Series Director",
    "Fetching poster...",
    "99.9 Sakuga HD",
    "59+ \u221e"
  ];
  const combinedPublic = `${built["index.html"]}\n${cssText}\n${built["app.bundle.js"]}`;
  for (const bad of BANNED_STRINGS) {
    if (combinedPublic.toLowerCase().includes(bad.toLowerCase())) {
      throw new Error(`Banned/placeholder string found in build: "${bad}"`);
    }
  }
  if (/\b(?:AIza[0-9A-Za-z\-_]{30,}|ghp_[0-9A-Za-z]{20,}|sk-[0-9A-Za-z]{20,})\b/.test(combinedPublic)) {
    throw new Error("Hardcoded API key or token detected!");
  }

  // Gate 7: Version alignment across Gradle + manifest.json + HTML + JS
  const gradleTxt = fs.readFileSync(GRADLE_FILE, "utf8");
  if (!gradleTxt.includes(`versionCode ${EXPECTED_BUILD}`) || !gradleTxt.includes(`versionName "${EXPECTED_VERSION}"`)) {
    throw new Error(`build.gradle must declare versionCode ${EXPECTED_BUILD} and versionName "${EXPECTED_VERSION}"`);
  }
  const manifestTxt = fs.readFileSync(MANIFEST_FILE, "utf8");
  if (!manifestTxt.includes(`"${EXPECTED_VERSION}"`)) {
    throw new Error(`manifest.json missing version "${EXPECTED_VERSION}"`);
  }
  if (!built["index.html"].includes(`v${EXPECTED_VERSION}`) || !built["index.html"].includes(EXPECTED_BUILD)) {
    throw new Error(`index.html missing v${EXPECTED_VERSION} / ${EXPECTED_BUILD} version strings`);
  }
  if (!built["app.bundle.js"].includes(`"${EXPECTED_VERSION}"`) || !built["app.bundle.js"].includes(EXPECTED_BUILD)) {
    throw new Error(`app.bundle.js missing ${EXPECTED_VERSION} / ${EXPECTED_BUILD} version metadata`);
  }

  // Gate 8: Strict assets/public/ <= 460,800 bytes (450 KB)
  const pubFiles = walkFiles(PUB_DIR);
  let totalBytes = 0;
  const breakdown = [];
  for (const fp of pubFiles) {
    const sz = fs.statSync(fp).size;
    totalBytes += sz;
    breakdown.push(`  ${path.relative(PUB_DIR, fp)}: ${(sz / 1024).toFixed(2)} KB (${sz} B)`);
  }
  if (totalBytes > MAX_PUBLIC_BYTES) {
    throw new Error(`assets/public/ budget exceeded: ${totalBytes} B > ${MAX_PUBLIC_BYTES} B`);
  }

  console.log(`BitAnime Pro v${EXPECTED_VERSION} (Build ${EXPECTED_BUILD}) ${VERIFY_ONLY ? "VERIFY" : "BUILD"} PASS!`);
  console.log(`Modules: ${built.counts.css} CSS, ${built.counts.data} data, ${built.counts.js} JS | CSS braces: ${openBraces}/${closeBraces}`);
  console.log(`assets/public/ total: ${(totalBytes / 1024).toFixed(2)} KB / 450.00 KB (${totalBytes} / ${MAX_PUBLIC_BYTES} bytes)`);
  console.log(breakdown.join("\n"));
}

main();
