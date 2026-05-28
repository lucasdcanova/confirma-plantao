# `patches/`

pnpm dependency patches consumed via `pnpm-workspace.yaml > patchedDependencies`. They are applied automatically on `pnpm install`.

## Inventory

### `expo-modules-core@1.12.26.patch`

- **Target file**: `android/src/main/java/expo/modules/adapters/react/permissions/PermissionsService.kt`.
- **Change**: makes `requestedPermissions` null-safe inside `isPermissionPresentInManifest`:

  ```diff
  - return requestedPermissions.contains(permission)
  + return requestedPermissions?.contains(permission) ?: false
  ```

- **Why**: with Android `targetSdk = 35` (required by Google Play from 2025-08-31), `PackageInfo.requestedPermissions` can come back as `null` on some devices. The upstream code crashes with `NullPointerException` on boot before the first permission prompt.
- **Tracking**: upstream PR for the same fix has landed in `expo-modules-core@1.13.x`. When `apps/mobile` upgrades to Expo SDK 52+ (which pins a newer `expo-modules-core`), this patch can be deleted.
- **Single source of truth**: this patch supersedes the `sed` line still present in the root `package.json > postinstall`. The `sed` fallback exists from the pre-pnpm-patch era and is scheduled for removal — see [`docs/SECURITY_REMEDIATION_PLAN.md`](../docs/SECURITY_REMEDIATION_PLAN.md) § 2.

## Adding a new patch

1. Run `pnpm patch <package>@<version>` to materialize a writable copy under a temp dir.
2. Edit the file(s).
3. Run `pnpm patch-commit <temp-dir>` — pnpm writes the diff into `patches/` and updates `pnpm-workspace.yaml > patchedDependencies` automatically.
4. Document the patch in this README (target file, why, removal condition).
