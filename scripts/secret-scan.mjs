/* global console */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const TARGET_DIRS = [
  "apps/web/src",
  "apps/web/dist",
  "apps/desktop/src",
  "apps/desktop/out",
  "apps/mobile/src",
  "apps/mobile/dist",
  "packages",
  "services/gateway/src",
  "services/gateway/dist",
  "docs",
  ".github",
];

const SECRET_PATTERNS = [
  { name: "Google AIza Key", regex: /AIzaSy[A-Za-z0-9_-]{20,}/g },
  { name: "Google AQ Key", regex: /AQ\.[A-Za-z0-9_-]{25,}/g },
  { name: "OpenAI Key", regex: /sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{24,}/g },
  { name: "Anthropic Key", regex: /sk-ant-[A-Za-z0-9_-]{20,}/g },
  { name: "Groq Key", regex: /gsk_[A-Za-z0-9_-]{20,}/g },
  { name: "OpenRouter Key", regex: /sk-or-[A-Za-z0-9_-]{20,}/g },
  { name: "Private Key PEM", regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
];

const TEXT_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".json",
  ".jsonc",
  ".html",
  ".css",
  ".md",
  ".yml",
  ".yaml",
  ".webmanifest",
  ".env",
]);

function walk(dirPath, results = []) {
  let entries;
  try {
    entries = readdirSync(dirPath);
  } catch {
    return results;
  }

  for (const entry of entries) {
    if (entry === "node_modules" || entry === ".git" || entry === ".wrangler") continue;
    const full = join(dirPath, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      walk(full, results);
    } else if (st.isFile()) {
      results.push(full);
    }
  }
  return results;
}

let findings = 0;

for (const relDir of TARGET_DIRS) {
  const files = walk(join(ROOT, relDir));
  for (const file of files) {
    const ext = file.slice(file.lastIndexOf("."));
    if (!TEXT_EXTENSIONS.has(ext)) continue;
    if (file.endsWith(".test.ts") || file.endsWith(".test.tsx")) continue;

    const content = readFileSync(file, "utf8");
    for (const { name, regex } of SECRET_PATTERNS) {
      regex.lastIndex = 0;
      if (regex.test(content)) {
        findings += 1;
        console.error(`SECRET_SCAN_HIT: [${name}] in ${relative(ROOT, file)}`);
      }
    }
  }
}

if (findings > 0) {
  console.error(`Secret scan failed with ${findings} potential secret match(es).`);
  process.exit(1);
}

console.log("SECRET_SCAN: CLEAN (0 real secret patterns found across source and build artifacts)");
