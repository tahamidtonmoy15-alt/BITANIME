import fs from 'node:fs';

const htmlPath = 'android/app/src/main/assets/public/index.html';
const gradlePath = 'android/app/build.gradle';
let html = fs.readFileSync(htmlPath, 'utf8');
let gradle = fs.readFileSync(gradlePath, 'utf8');

// On mobile, IntersectionObserver already mounts nearby posters. The legacy
// debounced scroll healer redundantly scans every grid card and measures its
// layout after scrolling; keep that compatibility fallback on desktop only.
const healerAnchor = 'let _v1476ScrollHealTimer = null;\n      window.addEventListener("scroll", () => {';
if (html.split(healerAnchor).length !== 2) throw new Error('Expected exactly one poster scroll-healer anchor');
html = html.replace(healerAnchor, 'let _v1476ScrollHealTimer = null;\n      if (window.innerWidth > 768) window.addEventListener("scroll", () => {');

// Avoid doing a second layout check on every scroll when the sentinel observer
// is supported (Android WebView is). Retain the scroll fallback for old engines.
const gridAnchor = `        obs.observe(sentinel);\n      }\n      window.addEventListener("scroll", ensureMoreGridChunksIfNearBottom, { passive: true });`;
if (html.split(gridAnchor).length !== 2) throw new Error('Expected exactly one grid observer fallback anchor');
html = html.replace(gridAnchor, `        obs.observe(sentinel);\n      } else {\n        window.addEventListener("scroll", ensureMoreGridChunksIfNearBottom, { passive: true });\n      }`);

if (!/versionCode\s+191/.test(gradle) || !/versionName\s+"151\.6"/.test(gradle)) {
  throw new Error('Unexpected source version; refusing to overwrite version metadata');
}
gradle = gradle.replace(/versionCode\s+191/, 'versionCode 192').replace(/versionName\s+"151\.6"/, 'versionName "151.7"');
fs.writeFileSync(htmlPath, html);
fs.writeFileSync(gradlePath, gradle);
console.log('Applied mobile scroll-work reduction; versionName=151.7 versionCode=192');
