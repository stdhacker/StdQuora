/* global console */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ANDROID_APP_DIR = join(ROOT, "apps/mobile/android/app");
const BUILD_GRADLE = join(ANDROID_APP_DIR, "build.gradle");
const ICON_PNG = join(ROOT, "apps/desktop/build/icon.png");

function computeVersionCode(versionStr) {
  const parts = String(versionStr)
    .split(".")
    .map((n) => Number.parseInt(n, 10) || 0);
  const [major = 1, minor = 0, patch = 0] = parts;
  return major * 100 + minor * 10 + patch;
}

function patchBuildGradle() {
  if (!existsSync(BUILD_GRADLE)) {
    throw new Error(`Android build.gradle not found at ${BUILD_GRADLE}`);
  }

  const pkg = JSON.parse(readFileSync(join(ROOT, "apps/mobile/package.json"), "utf8"));
  const versionName = pkg.version || "3.0.0";
  const versionCode = computeVersionCode(versionName);

  let gradle = readFileSync(BUILD_GRADLE, "utf8");
  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);

  if (!gradle.includes("signingConfigs")) {
    const signingBlock = [
      "    signingConfigs {",
      "        release {",
      '            def ksPath = System.getenv("ANDROID_KEYSTORE_PATH")',
      "            if (ksPath != null && file(ksPath).exists()) {",
      "                storeFile file(ksPath)",
      '                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")',
      '                keyAlias System.getenv("ANDROID_KEY_ALIAS")',
      '                keyPassword System.getenv("ANDROID_KEY_PASSWORD")',
      "            }",
      "        }",
      "    }",
      "    buildTypes {",
    ].join("\n");
    gradle = gradle.replace("    buildTypes {", signingBlock);
  }

  if (!gradle.includes("signingConfig signingConfigs.release")) {
    gradle = gradle.replace(
      /(buildTypes\s*\{\s*release\s*\{)/,
      [
        "$1",
        '            def ksPath = System.getenv("ANDROID_KEYSTORE_PATH")',
        "            if (ksPath != null && file(ksPath).exists()) {",
        "                signingConfig signingConfigs.release",
        "            }",
      ].join("\n"),
    );
  }

  writeFileSync(BUILD_GRADLE, gradle, "utf8");
  console.log(
    `Configured Android build.gradle (version ${versionName}, code ${versionCode}, release signing).`,
  );
}

function applyAppIcons() {
  if (!existsSync(ICON_PNG)) {
    console.warn("Desktop PNG icon missing; run scripts/generate-icon.mjs first.");
    return;
  }
  const resDir = join(ANDROID_APP_DIR, "src/main/res");
  if (!existsSync(resDir)) return;

  const mipmapDirs = readdirSync(resDir).filter((d) => d.startsWith("mipmap-"));
  for (const dirName of mipmapDirs) {
    const targetDir = join(resDir, dirName);
    mkdirSync(targetDir, { recursive: true });
    for (const fileName of [
      "ic_launcher.png",
      "ic_launcher_round.png",
      "ic_launcher_foreground.png",
    ]) {
      const dest = join(targetDir, fileName);
      if (existsSync(dest)) {
        copyFileSync(ICON_PNG, dest);
      }
    }
  }
  console.log(
    `Applied STD QUORA launcher icons across ${mipmapDirs.length} Android mipmap buckets.`,
  );
}

patchBuildGradle();
applyAppIcons();
process.exit(0);
