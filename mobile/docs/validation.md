# Phase 1 validation

See [Phase 2 implementation and validation](phase-2-report.md) for current coverage and blockers.

Local Windows development environment with Node 24.14.1 and npm 11.11.0. The repository branch was feature/mobile. Dependencies were selected from Expo 55.0.32's packaged compatibility map and the published NativeWind and Lucide peer ranges. Expo CLI aligned react-dom with React 19.2.0 and installed expo-system-ui.

| Check | Observed result |
|---|---|
| npx expo install --check | Dependencies up to date |
| npx expo-doctor | 20 of 20 checks passed |
| npm run typecheck | Strict TypeScript passed, including Metro-generated routes |
| npm run lint | Passed with no warnings or errors |
| npm test | 12 unit tests passed |
| npm run test:metro | Expo started and served both native manifests. React Native DevTools used its fallback after a download warning. The test stopped its own server |
| npx expo export --platform all --max-workers 2 | iOS and Android Hermes exports passed. The reported bundle sizes were 4.4 MB and 4.5 MB respectively |
| npm audit | 29 dependency findings, 6 high and 23 moderate. Counts include transitive advisory chains |

The smoke check was corrected to use Expo's localhost binding after a loopback IPv4 connection failed. No device, emulator, iOS simulator, signed build, live Django account or production request was used. The tests cover URL restrictions, shared GETs, cancellation, cooldowns, page traversal, privacy, link filtering, missing sessions, late storage completion, locked storage and elapsed time. A successful JavaScript export does not establish native runtime behavior.

## Release gates

- Review npm audit before distribution. High-severity chains include expo-router through query-string and decode-uri-component, and the Expo CLI through zod. Other reports concern css-what, glob, minimatch and semver. Recheck patched compatible versions and repeat both native exports and device tests after any SDK change. Do not apply a forced SDK downgrade. A passing Expo compatibility check alone does not clear these findings.
- Verify native Keychain and Android Keystore behavior, server token rotation, blocked accounts, session replacement and expiry with staging. Validate TLS, cookie behavior, redirects and multipart uploads. See [backend dependencies](backend.md).
- Use a development build for actual custom-scheme handling, platform identity services and remote notification permissions. Test browser email links separately from routing.
- Check system dark mode, large fonts, gesture navigation, rotation, keyboard avoidance, touch sizes, TalkBack and VoiceOver. Verify all authenticated screens clear when the account changes.
- No store identifiers, signing credentials, production host or provider secrets were added.
