# Website, Windows and Android builds

All three products share `app/game/` and `app/ui/`. `app/platform/api.ts` uses the website API. The installed Vite build substitutes `native/api.ts`, which saves solo progress locally and relays only multiplayer requests through the native network layer. All assets in `public/` are bundled. The installed app does not depend on a running development server.

## Requirements

- Node.js 24 and `npm ci` in the OS doing the build.
- Windows builds: Windows 10/11 x64. Electron and NSIS are downloaded automatically by electron-builder.
- Android builds: JDK 21, Android SDK Platform 36, Build Tools 36.0.0, platform-tools, and accepted Android SDK licenses. Set `JAVA_HOME` to JDK 21 and `ANDROID_HOME` to the SDK. The checked-in Gradle wrapper downloads Gradle 8.14.3. `local.properties` is generated locally.

Do not reuse Windows `node_modules` when building inside WSL. The WSL publishing script below uses only Node built-ins and does not require a second dependency installation.

From WSL on this development laptop, you can invoke the Windows toolchain while
keeping Windows dependencies and the existing Android signing configuration:

```sh
cd "/mnt/c/Users/Admin/Desktop/race car/apex-racing"
powershell.exe -NoProfile -Command '
$env:JAVA_HOME = "C:\Program Files\Eclipse Adoptium\jdk-21.0.8.9-hotspot"
npm.cmd run build:windows
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm.cmd run build:android
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm.cmd run release:prepare
exit $LASTEXITCODE
'
```

Use the installed JDK 21 path for a different computer. Commit source changes
before preparing the release manifest. To push source without publishing:
`git push github main`. The publishing command below uploads the installers.

## Build and validate

```sh
npm ci
npm run typecheck
npm test
npm run build             # website Worker
npm run build:app         # shared offline application bundle
npm run build:windows     # Windows NSIS installer; run on Windows
node scripts/create-android-signing.mjs  # once, before the first Android release
npm run build:android     # signed APK plus Android lint
```

The Android signing command creates a private key and password configuration under `~/.apex-formula-signing/`, outside Git. **Back up this directory privately. Every Android update must use the same key.** Do not place the key or its passwords in the repository or GitHub Release. Set `APEX_SIGNING_CONFIG` to use an existing configuration file instead. CI can supply `APEX_KEYSTORE`, `APEX_STORE_PASSWORD`, `APEX_KEY_ALIAS`, and `APEX_KEY_PASSWORD` directly.

Outputs are in `releases/<version>/`. Only the `.exe`, `.apk`, checksum list, source manifest and installation guide belong in GitHub Releases. Generated binaries, build trees, signing keys, SDKs, dependencies, and local saves are excluded from source control.

The website retains its existing Sites project in `.openai/hosting.json`. Building or publishing desktop/mobile installers does not deploy or change the hosted service. Website publication continues through the existing Sites workflow.

## Publish the prepared release from WSL

First install GitHub CLI in WSL if `gh --version` is unavailable. Sign in as `pavanxml` or another account with write access to `pavanxml/race-car`. Use the HTTPS Git credential setup offered by GitHub CLI.

```sh
cd "/mnt/c/Users/Admin/Desktop/race car/apex-racing"
gh auth login --hostname github.com --git-protocol https --web
gh auth setup-git
node scripts/publish-release.mjs
```

The script verifies checksums, the source commit, clean `main`, and GitHub authentication. It pushes `main`, creates and pushes the version tag, creates a draft release, uploads and verifies both installers, then publishes the complete release. It refuses to overwrite an existing release. If uploading fails, the draft stays unpublished for inspection. The current source version is in `package.json`.

To prepare a later version: change the root `package.json` version (for example, `npm version 1.0.3 --no-git-tag-version`), add the matching `docs/releases/vVERSION.md`, rebuild both installers, run checks, and commit the source. Run `npm run release:prepare`, then `node scripts/publish-release.mjs`. The root version controls Windows metadata, Android versionName/versionCode, filenames and release tags. Patch and minor components must be below 1000 for the Android version code scheme.

## Fast-loading car assets

The checked-in Formula GLBs contain browser-native PNG textures. Normal builds
need no texture conversion and players need no Basis worker or decoder download.
After intentionally replacing either GLB with the original licensed source,
run `node scripts/prepare-formula-textures.mjs`, then `npm test` and rebuild.
This idempotent script decodes the original KTX2 pixels and stores lossless PNGs
without changing resolution, geometry, UVs or material settings. Original source
URLs, hashes and licensing remain in `public/models/formula/README.txt`.

## GitHub Actions

`check.yml` checks TypeScript, game tests, website build and installed web build on `main` and pull requests. `release.yml` is manually dispatched with an existing version tag. It builds Windows and Android independently and publishes only after both builds and checks pass.

Configure these repository Actions secrets before using the Android release workflow: `ANDROID_KEYSTORE_BASE64` (base64 of the existing release JKS), `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`. Reuse the same local signing key; do not generate a fresh CI key per build. Optional `WINDOWS_CSC_LINK` and `WINDOWS_CSC_KEY_PASSWORD` enable Windows Authenticode signing with your certificate. Without them, the Windows installer is unsigned. Keep release workflows limited to trusted source tags.

The local publishing script is sufficient to upload the installers prepared on this computer; it does not need Actions secrets.

## Test scope

Unit tests cover physics, collisions, remote motion, label layout, controls, tyres, performance policy and offline profile persistence. `tests/rooms.integration.mjs` exercises a local built Worker, including twelve independent guest drivers. Installer testing should include a clean install, offline startup and racing, save persistence after restart, online room membership, fullscreen and Android touch input. An emulator verifies installation and UI behavior; it does not represent physical-phone frame rate or tilt sensors.

Assets retain the credits and license files documented in the root README. Packaging does not grant rights to official Formula 1 team branding.
