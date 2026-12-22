# Phase 2 dependency review

The initial npm audit listed 23 moderate and six high findings. Final counts are 20 moderate and six high. npm includes affected parents as separate findings. Some production dependencies install development tools alongside runtime code.

| Package | Relationship | Severity | Affected range | Via or advisory | Exposure |
|---|---|---|---|---|---|
| @expo/cli | Transitive | high | 0.0.1-canary-20231125-d600e44 - 0.0.1-canary-20240308-6715875 \|\| 0.16.4 - 0.17.13 \|\| 0.19.0-canary-20240625-2333e70 - 57.0.32 \|\| 58.0.0-canary-20260806-8c2d007 - 58.1.17 | @react-native/dev-middleware, zod | Build or developer tooling |
| @expo/fingerprint | Transitive | moderate | >=0.11.12-canary-20250303-4dba60e | minimatch | Build or developer tooling |
| @jest/transform | Transitive | moderate | >=25.1.0 | babel-plugin-istanbul | Build or developer tooling |
| @react-native/babel-plugin-codegen | Transitive | moderate | 0.73.0-nightly-20230603-fd9e295be - 0.73.0-nightly-20230922-52104c6ee \|\| 0.73.2 - 0.74.0-nightly-20240220-e9351f0f8 \|\| 0.74.1 - 0.84.0-rc.5 \|\| 0.88.0-nightly-20260709-24e4b2cae - 0.88.0-nightly-20260803-63e9c1544 \|\| 0.90.0-nightly-20261105-25d63d471 - 0.90.0-nightly-20261215-f98910d35 | @react-native/codegen | Build or developer tooling |
| @react-native/babel-preset | Transitive | moderate | <=0.73.0-nightly-20230922-52104c6ee \|\| 0.73.19 - 0.74.0-nightly-20240220-e9351f0f8 \|\| 0.74.1 - 0.84.0-rc.5 | @react-native/babel-plugin-codegen | Build or developer tooling |
| @react-native/codegen | Transitive | moderate | 0.72.8 \|\| 0.73.2 - 0.74.0-nightly-20240220-e9351f0f8 \|\| 0.74.1 - 0.84.0-rc.5 | glob | Build or developer tooling |
| @react-native/community-cli-plugin | Transitive | moderate | <=0.73.0-nightly-20231002-0371014a3 \|\| 0.73.2 - 0.74.0-nightly-20240220-e9351f0f8 \|\| 0.75.0-main - 0.84.1 \|\| 0.90.0-nightly-20261105-25d63d471 - 0.90.0-nightly-20261215-f98910d35 | @react-native/dev-middleware | Build or developer tooling |
| @react-native/dev-middleware | Transitive | moderate | <=0.73.0-nightly-20231002-0371014a3 \|\| 0.73.2 - 0.74.0 \|\| 0.75.0-main - 0.84.1 | chromium-edge-launcher | Build or developer tooling |
| babel-jest | Transitive | moderate | >=25.1.0 | @jest/transform, babel-plugin-istanbul | Build or developer tooling |
| babel-plugin-istanbul | Transitive | moderate | >=5.1.2 | test-exclude | Build or developer tooling |
| babel-preset-expo | Direct | moderate | <=0.0.1-canary-20240418-8d74597 \|\| 11.0.0 - 56.0.0-canary-20260402-87c5ce2 | @react-native/babel-preset | Build or developer tooling |
| chromium-edge-launcher | Transitive | moderate | <=0.2.0 \|\| 1.0.0 | rimraf | Build or developer tooling |
| css-select | Transitive | moderate | 2.1.0 - 6.0.0 | css-what | SVG selector path |
| css-what | Transitive | moderate | 2.0.0 - 8.0.0 | [css-what accepts and re-emits raw CSS structural delimiters in selectors (scope-escape / CSS injection in consumers)](https://github.com/advisories/GHSA-4x64-245j-54h4), [css-what: Deeply nested selectors overflow the parser call stack](https://github.com/advisories/GHSA-2xp8-p559-r942), [css-what: Serializing deeply nested selector ASTs exhausts the call stack](https://github.com/advisories/GHSA-9j36-46c5-8qff) | SVG selector path |
| decode-uri-component | Transitive | high | <=0.5.0 | [decode-uri-component: Denial of service via exponential decoding of malformed percent-encoded input](https://github.com/advisories/GHSA-vcc3-ghjq-m6fr), [decode-uri-component vulnerable to denial of service via quadratic replacement of percent-encoded runs](https://github.com/advisories/GHSA-qr28-fpjm-wq7f) | Runtime links |
| expo | Direct | high | >=51.0.0-beta.0 | @expo/cli, @expo/fingerprint, babel-preset-expo | Build or developer tooling |
| expo-router | Direct | high | 1.2.2 - 3.1.2 \|\| 5.2.0-canary-20250611-f0afe80 - 58.0.12 | query-string | Runtime links |
| glob | Transitive | moderate | <=14.0.5 | [Glob : `ignore` patterns lack the braceExpandMax limit applied to `pattern`](https://github.com/advisories/GHSA-qxr8-q827-836c), [Glob: Absolute `ignore` pattern silently bypassed when `root`/`cwd` path contains braces](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g), minimatch | Build or developer tooling |
| lucide-react-native | Direct | moderate | * | react-native-svg | SVG selector path |
| minimatch | Transitive | moderate | 7.0.0 - 11.0.7 | [minimatch has potential denial of service via globparts amplification](https://github.com/advisories/GHSA-g3hv-75wg-m249), [minimatch: minimatch.escape() output matches more or less than the literal input](https://github.com/advisories/GHSA-c859-jr93-m5j4) | Build or developer tooling |
| query-string | Transitive | high | 5.0.0 - 9.4.1 | decode-uri-component | Runtime links |
| react-native | Direct | moderate | 0.28.0-rc.0 - 0.59.10 \|\| 0.72.8 - 0.85.0-rc.7 | @react-native/codegen, @react-native/community-cli-plugin, babel-jest, glob | Build or developer tooling |
| react-native-svg | Direct | moderate | >=10.1.0 | css-select | SVG selector path |
| rimraf | Transitive | moderate | 2.3.0 - 3.0.2 \|\| 4.2.0 - 6.1.3 | glob | Build or developer tooling |
| test-exclude | Transitive | moderate | >=5.2.0 | glob | Build or developer tooling |
| zod | Transitive | high | <4.6.6 | [Zod can exhaust memory while validating oversized constrained collections](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) | Build or developer tooling |

## Decisions

- Scoped semver 7.8.6 overrides under Expo Router, Reanimated and Worklets eliminate the vulnerable semver paths and the Reanimated and Worklets parent findings. Router still inherits query-string. Keep the lockfile with these changes.
- Router parses external links. Malformed percent runs may consume CPU in decode-uri-component. Native intent handling accepts only bounded paths and token characters. This reduces input exposure without guaranteeing safety before router parsing or on web. Keep preview servers private. The patched decoder 0.5.1 is ESM-only and query-string 7 uses CommonJS. Require an Expo-supported router and query-string combination and regression-test malformed URLs before release.
- SVG components use local paths and Lucide primitives. No remote selector strings or user SVG markup enter css-select here. Selector injection and recursion risks matter if XML or dynamic styles are introduced. Wait for a compatible react-native-svg chain with patched css-what.
- glob and minimatch can exhaust resources or misapply exclusions. Exposure is through CLI, fingerprinting, Babel, tests and code generation on project paths. Keep CI inputs trusted and avoid user-controlled globs. The Zod allocation issue concerns CLI validation of oversized collections. The affected CLI line uses Zod 3 and moving to 4 requires consumer changes. Keep Metro local and update Expo and React Native tooling together when SDK-compatible patches ship.
- npm audit's forced major substitutions were excluded. Re-run npm audit, Expo checks, bundle exports and device tests after upstream changes. This assessment uses imports and package paths, without exploit testing.
