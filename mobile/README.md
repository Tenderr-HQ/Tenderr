# Ornder mobile

Native Android and iOS foundation using Expo SDK 55, React Native 0.83, React 19.2 and strict TypeScript. All source, assets and tooling are local to this project. Run commands from `mobile/` with Node 22 LTS or 24 LTS and npm. The lockfile was generated with Node 24 and npm 11.

## Start

1. Run `npm ci`.
2. To exercise authentication, create a local, ignored `.env.local` using [.env.example](.env.example) as a template. Set only `EXPO_PUBLIC_API_URL` to your phone-reachable, trusted HTTPS Django API root ending in `/api/`. Restart Metro after changing it. Without configuration the UI opens in setup mode with submission disabled.
3. Run `npm start`. Open a client that supports SDK 55. Use `npm run android` with an Android emulator or `npm run ios` with the iOS simulator on macOS. A matching development build is required for testing custom schemes and remote push. Configure platform IDs and signing with the team before generating a distribution build.

Public Expo configuration is bundled into the app. Never place service credentials, signing keys or JWTs in these values. No API host is provided by default.

## Scope

Email sign-in, registration, verification, recovery and reset use Django contracts. The protected stack includes a five-item tab bar, modal create action, viewer profile and sign-out. Remaining product screens intentionally show an explicit development notice. No sample accounts or simulated feed content are included. Home, Saved, My posts, comments, replies and letters use Django pagination. The Create modal publishes text posts. See the [backend contract review](docs/backend-contract-review.md) for release blockers. Native Google and Apple controls require compatible builds and backend audiences. Remote push delivery remains deferred. See the [Phase 2 report](docs/phase-2-report.md) for release blockers.

## Web preview

Run `npx expo start --web --clear` for local development. Use a trusted CORS-enabled test backend. Preview authentication lives only in browser memory and resets on reload. Provider buttons are native-only. Expo web release builds disable authentication. Keep the Next.js site as the deployed web client.

## Validate

- `npm run typecheck`, `npm run lint`, `npm test`
- `npx expo install --check` and `npx expo-doctor`
- `npm run test:metro` starts and stops a local Expo server and checks its Android and iOS manifests.
- `npx expo export --platform all --max-workers 2` creates ignored Hermes bundles in dist. This is a JavaScript export, not a signed device build.

## Reference

[Architecture](docs/architecture.md) · [Web route and component inventory](docs/web-inventory.md) · [Parity roadmap](docs/parity.md) · [Django endpoints](docs/endpoints.md) · [Backend dependencies](docs/backend.md) · [Validation](docs/validation.md)
