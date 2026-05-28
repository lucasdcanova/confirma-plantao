# `apps/mobile` — CONFIRMA PLANTAO (Expo shell)

Expo SDK 51 + React Native 0.74 + Expo Router. **This workspace is intentionally a thin native shell**: the root screen mounts a `react-native-webview` pointing at the PWA in `apps/web`, so iOS and Android stay in feature-parity with the web product without a parallel UI implementation.

## Quick start

From the repository root:

```bash
pnpm install
pnpm --filter=mobile start
```

Requires `apps/mobile/.env` — see `apps/mobile/.env.example`. The WebView target is set via `EXPO_PUBLIC_PWA_URL` (falls back to `https://plantaosync.onrender.com`).

## Builds and submit

```bash
pnpm --filter=mobile build:ios            # EAS Build
pnpm --filter=mobile build:ios:review     # EAS internal review
pnpm --filter=mobile submit:ios           # EAS Submit to App Store
pnpm --filter=mobile build:android        # EAS Build (Google Play)
```

See [`docs/publicacao-app-store-connect-confirma-plantao.md`](../../docs/publicacao-app-store-connect-confirma-plantao.md) for the iOS publication walkthrough.

## Patches

This workspace consumes a Kotlin null-safety patch for `expo-modules-core@1.12.26` required for `targetSdk = 35`. The patch is declared in the root `pnpm-workspace.yaml > patchedDependencies` and lives in [`patches/`](../../patches/README.md).

## Reference

- Repository overview: [root README](../../README.md).
- Architecture: [`docs/ARCHITECTURE.md`](../../docs/ARCHITECTURE.md).
