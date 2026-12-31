# STD QUORA — Installation & Deployment Guide

**Product Name:** STD QUORA (configurable in `packages/shared/src/config/app.config.ts`)  
**Release Channel:** `v0.1.0-byok` (BYOK-only, no shared server keys)

---

## 1. Web App (GitHub Pages at `/StdQuora/`)

1. In your GitHub repository settings, set **Pages -> Source** to **GitHub Actions**.
2. Push to `main` (or trigger `.github/workflows/deploy-web.yml` manually).
3. The site builds with `VITE_BASE_PATH=/StdQuora/` and deploys to `https://<username>.github.io/StdQuora/`.
4. **Install as PWA:** Open the deployed URL in Chrome/Edge/Android Chrome and choose **Install App** (offline access covers saved UI/history only; cloud AI requests require network connectivity).

### Local Web Development

```bash
pnpm install
pnpm --filter @std-quora/web dev
```

---

## 2. Windows Desktop (Electron EXE)

### Automated Build (GitHub Actions)

- Trigger `.github/workflows/release-desktop.yml` or push a version tag (e.g. `v0.1.0`) to run `.github/workflows/release-all.yml`.
- Outputs NSIS installer (`.exe`) and portable `.exe` from `apps/desktop/dist-electron/`.
- **Code Signing & SmartScreen:** If `WIN_CSC_LINK` and `WIN_CSC_KEY_PASSWORD` GitHub Actions secrets are not configured, the binary will be unsigned and Windows Defender SmartScreen may display an "Unknown publisher" prompt on first launch (`More info -> Run anyway`).

### Local Build

```bash
pnpm --filter @std-quora/desktop package:win
```

---

## 3. Android APK (Capacitor)

### Requirements

- **Node.js 24 LTS**
- **JDK 21** (Temurin / OpenJDK 21)
- **Android SDK** (for local builds; handled automatically in `.github/workflows/release-android.yml`)

### Automated Build (GitHub Actions)

- Trigger `.github/workflows/release-android.yml` or push a `v*` tag.
- Builds `app-debug.apk` by default, and builds a signed `app-release.apk` when the following GitHub Actions secrets are configured:
  - `ANDROID_KEYSTORE_BASE64`
  - `ANDROID_KEYSTORE_PASSWORD`
  - `ANDROID_KEY_ALIAS`
  - `ANDROID_KEY_PASSWORD`
- Never commit `.keystore` or `.jks` files to the repository.

### Installing the APK on Android

1. Download the APK artifact from GitHub Releases / Actions.
2. Enable **Install unknown apps** for your browser/file manager on Android when prompted.
3. API keys saved inside the Android app are encrypted via **Android Keystore (AES-256-GCM)**.

---

## 4. Optional Shared Gateway (`services/gateway`)

`v0.1.0` runs **BYOK-only** with `SHARED_GATEWAY_ENABLED="false"` in `services/gateway/wrangler.jsonc`. Do not enable shared gateway mode unless you explicitly configure Worker secrets (`GEMINI_DEFAULT_API_KEY`, `SESSION_SIGNING_SECRET`, `APP_ORIGIN`, `GLOBAL_DAILY_REQUEST_LIMIT`, `PER_USER_DAILY_REQUEST_LIMIT`) in Cloudflare Dashboard.
