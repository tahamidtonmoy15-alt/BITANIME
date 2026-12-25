#!/usr/bin/env node
/**
 * BitAnime Pro v178.0 (Build 260) — Web Copy Script & Static Gatekeeper
 * Copies web/ -> android/app/src/main/assets/public/ (NO bundling, NO single-file build).
 * Per-file comment stripping only; every JS file stays separate and is node --checked.
 *
 * Usage:
 *   node web/scripts/build-web.mjs           # Copy web/ -> assets/public/ + run all gates
 *   node web/scripts/build-web.mjs --verify  # Verify committed assets/public matches fresh copy + run all gates
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");
const WEB_DIR = path.join(ROOT, "web");
const PUB_DIR = path.join(ROOT, "android", "app", "src", "main", "assets", "public");
const JAVA_DIR = path.join(ROOT, "android", "app", "src", "main", "java");
const GRADLE_FILE = path.join(ROOT, "android", "app", "build.gradle");

const VERIFY_ONLY = process.argv.includes("--verify");
const MAX_PUBLIC_BYTES = 450 * 1024;
const MAX_INDEX_HTML_BYTES = 8 * 1024;
const EXPECTED_VERSION = "178.0";
const EXPECTED_BUILD = "260";

const EXPECTED_FILES = [
  "index.html",
  "manifest.json",
  "favicon.svg",
  "css/tokens.css",
  "css/layout.css",
  "css/components/hero.css",
  "data/catalog-seed.js",
  "js/ui-kit.js",
  "js/store.js",
  "js/bridge.js",
  "js/api.js",
  "js/hero.js",
  "js/trailers.js",
  "js/app.js"
];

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
  return { h: Math.round(h) % 360, s: s * 100, l: l * 100 };
}

function isOrangeRgb(r, g, b) {
  const { h, s, l } = rgbToHsl(r, g, b);
  return h >= 18 && h <= 62 && s >= 30 && l >= 14 && l <= 90;
}

const BANNED_HEXES = ["ff7a18", "ff7a45", "e5a93b", "c98b20", "eab308", "f5b935", "713f12"];

function findOrangeViolations(text, fileLabel) {
  const hits = [];
  for (const m of text.matchAll(/#([0-9a-fA-F]{6})\b/g)) {
    const hex = m[1];
    if (BANNED_HEXES.includes(hex.toLowerCase())) {
      hits.push(`${fileLabel}: banned hex #${hex}`);
      continue;
    }
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    if (isOrangeRgb(r, g, b)) {
      hits.push(`${fileLabel}: #${hex} (hsl=${JSON.stringify(rgbToHsl(r, g, b))})`);
    }
  }
  for (const m of text.matchAll(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/gi)) {
    const r = Number(m[1]), g = Number(m[2]), b = Number(m[3]);
    if ((r === 255 && g === 122 && b === 69) || (r === 229 && g === 169 && b === 59)) {
      hits.push(`${fileLabel}: banned rgba ${m[0]})`);
      continue;
    }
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
  const voidTags = new Set(["meta", "link", "input", "img", "br", "hr", "source", "path", "circle", "rect", "polygon", "line", "polyline", "ellipse", "stop"]);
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

const stripJs = (txt) => txt
  .split("\n")
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith("//"))
  .join("\n") + "\n";

const stripCss = (txt) => txt
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .split("\n")
  .map((l) => l.trim())
  .filter(Boolean)
  .join("\n") + "\n";

const minifyHtml = (txt) => txt
  .replace(/<!--[\s\S]*?-->/g, "")
  .split("\n")
  .map((l) => l.trim())
  .filter(Boolean)
  .join("\n") + "\n";

function buildOutputs() {
  const outputs = new Map();
  for (const rel of walkFiles(WEB_DIR)) {
    const relPath = path.relative(WEB_DIR, rel);
    if (relPath.startsWith("scripts" + path.sep)) continue;
    if (relPath === "scripts") continue;
    const raw = fs.readFileSync(rel);
    if (rel.endsWith(".js")) {
      nodeCheck(rel);
      outputs.set(relPath, stripJs(raw.toString("utf8")));
    } else if (rel.endsWith(".css")) {
      outputs.set(relPath, stripCss(raw.toString("utf8")));
    } else if (rel.endsWith(".html")) {
      outputs.set(relPath, minifyHtml(raw.toString("utf8")));
    } else {
      outputs.set(relPath, raw);
    }
  }
  return outputs;
}

function main() {
  for (const f of EXPECTED_FILES) {
    if (!fs.existsSync(path.join(WEB_DIR, f))) {
      throw new Error(`Missing required web file: ${f}`);
    }
  }

  const outputs = buildOutputs();

  if (VERIFY_ONLY) {
    for (const [rel, content] of outputs) {
      const target = path.join(PUB_DIR, rel);
      if (!fs.existsSync(target)) {
        throw new Error(`Missing built asset: ${path.relative(ROOT, target)}`);
      }
      const existing = fs.readFileSync(target);
      const expected = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8");
      if (!existing.equals(expected)) {
        throw new Error(`Out-of-date built asset: ${path.relative(ROOT, target)} — run node web/scripts/build-web.mjs`);
      }
    }
    const pubFiles = walkFiles(PUB_DIR);
    for (const fp of pubFiles) {
      const rel = path.relative(PUB_DIR, fp);
      if (rel === "app.bundle.js" || rel === "app.css") {
        throw new Error(`Stale bundled asset must be removed from assets/public/: ${rel}`);
      }
      if (!outputs.has(rel) && !rel.startsWith("icons" + path.sep) && rel !== "icon.png" && rel !== "posters" + path.sep + ".gitkeep" && !rel.startsWith("posters" + path.sep)) {
        throw new Error(`Unexpected extra file in assets/public/: ${rel}`);
      }
    }
  } else {
    for (const [rel, content] of outputs) {
      const target = path.join(PUB_DIR, rel);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, content);
    }
    for (const stale of ["app.bundle.js", "app.css"]) {
      const sp = path.join(PUB_DIR, stale);
      if (fs.existsSync(sp)) fs.unlinkSync(sp);
    }
  }

  const combined = [...outputs.entries()]
    .filter(([rel]) => /\.(html|css|js|json)$/i.test(rel))
    .map(([, c]) => (Buffer.isBuffer(c) ? c.toString("utf8") : c))
    .join("\n");

  for (const [rel, content] of outputs) {
    if (rel.endsWith(".js")) {
      nodeCheck(path.join(VERIFY_ONLY ? PUB_DIR : PUB_DIR, rel));
    }
  }

  const cssText = [...outputs.entries()]
    .filter(([rel]) => rel.endsWith(".css"))
    .map(([, c]) => c)
    .join("\n");
  const openBraces = (cssText.match(/\{/g) || []).length;
  const closeBraces = (cssText.match(/\}/g) || []).length;
  if (openBraces !== closeBraces) {
    throw new Error(`Unbalanced CSS braces: {=${openBraces} vs }=${closeBraces}`);
  }
  const htmlOut = outputs.get("index.html") || "";
  assertHtmlBalanced(htmlOut);

  const closeStyleRe = new RegExp("<" + "/style", "i");
  const closeScriptRe = new RegExp("<" + "/script", "i");
  for (const [rel, content] of outputs) {
    if (!/\.(css|js)$/i.test(rel)) continue;
    const body = Buffer.isBuffer(content) ? content.toString("utf8") : content;
    if (closeStyleRe.test(body) || closeScriptRe.test(body)) {
      throw new Error(`Forbidden literal closing style/script tag inside ${rel}`);
    }
  }

  if (/backdrop-filter\s*:/i.test(combined)) {
    throw new Error("Forbidden backdrop-filter declaration detected");
  }
  if (/\bsetInterval\s*\(/.test(combined)) {
    throw new Error("Forbidden polling setInterval() detected");
  }

  const orangeHits = [];
  for (const [rel, content] of outputs) {
    if (/\.(html|css|js|svg|json)$/i.test(rel)) {
      orangeHits.push(...findOrangeViolations(Buffer.isBuffer(content) ? content.toString("utf8") : content, rel));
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

  const BANNED_STRINGS = [
    "Browse by Genre",
    "Quick Collections & Jump To",
    "Your BitAnime Vault",
    "No new episodes",
    "Could not load live episodes",
    "Coming Soon",
    "Loading\u2026",
    "Syncing\u2026",
    "Official Studio",
    "Series Director",
    "Fetching poster...",
    "Failed to fetch"
  ];
  for (const bad of BANNED_STRINGS) {
    if (combined.toLowerCase().includes(bad.toLowerCase())) {
      throw new Error(`Banned/placeholder string found in build: "${bad}"`);
    }
  }
  if (/\b(?:AIza[0-9A-Za-z\-_]{30,}|ghp_[0-9A-Za-z]{20,}|sk-[0-9A-Za-z]{20,})\b/.test(combined)) {
    throw new Error("Hardcoded API key or token detected!");
  }

  const gradleTxt = fs.readFileSync(GRADLE_FILE, "utf8");
  if (!gradleTxt.includes(`versionCode ${EXPECTED_BUILD}`) || !gradleTxt.includes(`versionName "${EXPECTED_VERSION}"`)) {
    throw new Error(`build.gradle must declare versionCode ${EXPECTED_BUILD} and versionName "${EXPECTED_VERSION}"`);
  }
  if (!htmlOut.includes(`v${EXPECTED_VERSION}`) || !htmlOut.includes(EXPECTED_BUILD)) {
    throw new Error("index.html missing v178.0 / 260 version strings");
  }

  const indexBytes = Buffer.byteLength(htmlOut, "utf8");
  if (indexBytes > MAX_INDEX_HTML_BYTES) {
    throw new Error(`index.html shell too large: ${indexBytes} B > ${MAX_INDEX_HTML_BYTES} B`);
  }

  const pubFiles = walkFiles(PUB_DIR);
  let totalBytes = 0;
  const breakdown = [];
  for (const fp of pubFiles) {
    const sz = fs.statSync(fp).size;
    totalBytes += sz;
    breakdown.push(`  ${path.relative(PUB_DIR, fp)}: ${(sz / 1024).toFixed(2)} KB (${sz} B)`);
  }
  if (totalBytes > MAX_PUBLIC_BYTES) {
    throw new Error(`assets/public/ budget exceeded: ${(totalBytes / 1024).toFixed(2)} KB > 450 KB`);
  }

  console.log(`BitAnime Pro v${EXPECTED_VERSION} (Build ${EXPECTED_BUILD}) ${VERIFY_ONLY ? "VERIFY" : "BUILD"} PASS!`);
  console.log(`Files: ${outputs.size} copied | index.html: ${indexBytes} B / ${MAX_INDEX_HTML_BYTES} B | CSS braces: ${openBraces}/${closeBraces}`);
  console.log(`assets/public/ total: ${(totalBytes / 1024).toFixed(2)} KB / 450.00 KB (${totalBytes} bytes)`);
  console.log(breakdown.join("\n"));
}

main();
