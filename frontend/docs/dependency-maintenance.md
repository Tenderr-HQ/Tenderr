# Frontend dependency maintenance

## Remaining install warnings

**ESLint 9.39.5** is a direct development dependency. npm marks it unsupported. The locked eslint-config-next 16.4.6 accepts ESLint 9 or later, and @typescript-eslint/parser 8.77.0 accepts 10. Three plugins used by the Next.js configuration still exclude 10 from their declared peer ranges.

| Plugin | Locked version | Highest declared ESLint major |
| --- | --- | --- |
| eslint-plugin-react | 7.37.5 | 9 |
| eslint-plugin-import | 2.32.0 | 9 |
| eslint-plugin-jsx-a11y | 6.10.2 | 9 |

Keep the current lockfile until compatible plugin versions are available. Recheck peer ranges before testing ESLint 10 with a clean install, lint, TypeScript, the production build and browser tests. Zero audit findings do not imply ongoing support for ESLint 9.

**Vercel npm cache-dir** appeared during staging installation. A local npm 11.11.0 process reproduced the unknown environment configuration warning when supplied with `npm_config_cache_dir`. No tracked configuration or install script supplied that variable. The deployment environment was unavailable for inspection, so the evidence cannot distinguish project or team settings from an injected build variable.

Inspect variable names at the project, team and build-wrapper levels without printing values. Remove the obsolete setting if it is project-controlled. If a custom npm cache path is needed, use `npm_config_cache`. If the platform injects the setting, report it to Vercel and verify the next authorized staging installation. No production settings were changed.

## Regression checks

The viewport fixture supplies a UUID in X-Feed-Seed on page one. Later requests must reuse it even when responses omit the header. Run these commands from the frontend directory after installing dependencies. The full audit and the Home-only audit share a local server port and should run sequentially.

```sh
npm run build
node tests/viewport-audit.mjs
node tests/viewport-audit.mjs /home
```

Home covers nine widths in both light and dark themes. The audit also checks duplicate handling, automatic continuation and the manual load button.
