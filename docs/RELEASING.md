# Releasing Supply Sarthi (Android APK)

This guide covers cutting signed Android APK releases via GitHub Actions (`.github/workflows/release-apk.yml`).

## Prerequisites

1. **Repository Variables** (Settings → Secrets and variables → Actions → **Variables**):
   - `VITE_SUPABASE_URL`: Your Supabase project HTTPS URL.
   - `VITE_SUPABASE_ANON_KEY`: Your Supabase publishable/anon key (public by design; RLS enforces data access).
   - If these variables are omitted, the APK still builds and launches into the **"Not connected to a server"** screen instead of crashing.
2. **Signing Secrets** (Settings → Secrets and variables → Actions → **Secrets**):
   - `ANDROID_KEYSTORE_BASE64`: Base64-encoded `.keystore` / `.jks` file.
   - `ANDROID_KEYSTORE_PASSWORD`: Keystore password.
   - `ANDROID_KEY_ALIAS`: Signing key alias.
   - `ANDROID_KEY_PASSWORD`: Key password.
   - If signing secrets are absent, the workflow automatically builds a **debug-signed** APK and publishes it as a GitHub **Pre-release** titled `(debug-signed, testing only)`.

## Cutting a Release

Ensure `main` is clean and all checks (`npm run typecheck`, `npm run lint`, `npm test`, `npm run build`) pass:

```bash
git checkout main
git pull origin main
git tag -a v0.2.0 -m "Release v0.2.0"
git push origin v0.2.0
```

The `release-apk.yml` workflow will:
1. Run `npm ci`, typecheck, lint, and unit tests.
2. Build the web bundle with `VITE_APP_VERSION` set from the tag and `VITE_SUPABASE_*` from repository variables.
3. Sync Capacitor (`npx cap sync android`) and compute `ANDROID_VERSION_CODE = X*10000 + Y*100 + Z`.
4. Decode the keystore into `$RUNNER_TEMP`, run `./gradlew assembleRelease` (R8 minify + resource shrinking enabled), verify the APK with `apksigner verify --print-certs` and `aapt dump badging`, and always delete the temporary keystore.
5. Rename the artifact to `supply-sarthi-vX.Y.Z.apk`, generate `supply-sarthi-vX.Y.Z.apk.sha256`, and publish the GitHub Release.

## Keystore Backup & Rotation

- Keep `release.keystore` and `keystore-info.txt` backed up in an encrypted password manager or offline vault outside git.
- **Warning:** If the release keystore is lost, existing Android installations cannot be updated with a new APK—users would have to uninstall first.
- To rotate keys (only for a new app lineage or intentional re-install), generate a new JKS/PKCS12 keystore with `keytool` and update all four `ANDROID_KEYSTORE_*` / `ANDROID_KEY_*` secrets via `gh secret set NAME < file`.

## Verifying a Downloaded APK

```bash
sha256sum -c supply-sarthi-v0.1.0.apk.sha256
# Optional (requires Android SDK build-tools):
apksigner verify --print-certs supply-sarthi-v0.1.0.apk
```

## Troubleshooting

- **Workflow fails in `typecheck` / `lint` / `test`:** Release is intentionally blocked when checks are red. Fix on `main` and cut the next patch tag (e.g. `v0.1.1`). Never force-move an existing release tag.
- **APK shows "Not connected to a server":** Check that `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set as repository **Variables** (not Secrets) before re-running or tagging a new release.
- **`INSTALL_FAILED_UPDATE_INCOMPATIBLE` on device:** The installed APK was signed with a different key (e.g. a debug build vs. release build). Uninstall the old app once, then install the signed release APK.
