# Mobile architecture

## Boundaries

| Location | Responsibility |
|---|---|
| app | Expo Router layouts, redirects, auth routes, verified stack, tabs and native intent filtering |
| src/screens | Email flow forms and initial section scaffolding |
| src/components | Safe-area page, keyboard-aware scroll, brand, buttons, identity and relative time |
| src/theme.ts, global.css, tailwind.config.js | Web color tokens, packaged Inter weights and NativeWind utilities |
| src/api | Axios transport, shared cooldown, pagination, error mapping and DTO snapshot |
| src/auth | Account lifecycle and the native SecureStore adapter |
| src/providers, src/hooks | Session subscription, shared feedback, unread count and viewer-specific relationships |
| src/utils | Public identity checks, elapsed time and deep-link destinations |
| assets | Original Ornder logo and anonymous avatar copied from frontend/public |
| tests | Transport, session gate, privacy, timestamp, link and Metro checks |

The initial screen uses the web mobile sign-in copy and brand. Light and dark colors mirror frontend/app/globals.css with automatic OS selection. Background, surface, elevated, border, text and muted values live in src/theme.ts. Primary purple is #9333EA, corners use the web 14px base and Inter is bundled at 400, 500 and 700. The web also uses 600 and 800. Native controls support dynamic type, explicit labels, password reveal, safe areas, keyboard avoidance and stack gestures. A dismissible global message announces feedback through AccessibilityInfo. NativeWind handles common layout utilities and native styles supply dynamic theme values. Only the three font weights and individual Lucide icon modules are imported.

The web uses a desktop sidebar and right Explore panel. MobileNav places Home, Explore, Create, Saved and Communities above the safe area. The native Tabs layout preserves that order and intercepts Create to open a modal. The profile and notification buttons enter the parent stack. The account screen links to settings and letters. Header actions and other destinations are tracked in the roadmap.

## Identity and state

Django AuthorInfo is the only author key source. An explicit anonymous flag wins even if the server also supplies a public actor. Never use display names or images as lookup keys. Public clickable actors can display a verified-admin check followed by a separate Unity shield. Private and system identities never initiate a relationship lookup. Notification actor selection excludes letters, comments, unknown anonymity, moderation and system events. Never resolve the masked actor to supplement missing data.

ViewerProvider is keyed by verified account ID. The first eligible identity loads all Stand With pages once. One component can subscribe without a separate HTTP request per author. Failure leaves unknown relationships hidden. Stand With writes update the set and take precedence over delayed list responses. The provider requests the unread count on entry and after a foreground return when the last check is older than a minute. The pending verification screen polls while active every 30 seconds. Push permission remains deferred. Logout resets the transport and unmounts account state.

RelativeTimestamp uses one interval per running app, stops in the background and catches up on resume. Relative labels use elapsed 24-hour days, 7-day weeks, 30-day months and 365-day years. Missing or invalid values hide the label, future values show Just now. The exact date is included in the accessible label. Separate countdown and scheduled-time semantics stay separate.

## Network and navigation

The web uses Next /api/auth and /api/proxy, HttpOnly cookies, a verification gate, shared viewer snapshot, browser request locks, cooldowns and cross-tab events. Those browser primitives are excluded from this app. Native session state is an external store. The root waits for credential restoration and a verified viewer. Stack.Protected removes inaccessible history. Private requests use session.request. See [backend.md](backend.md) for the authentication sequence.

The transport accepts relative trailing-slash paths, a query string, an optional AbortSignal and JSON or FormData. FormData uses the native adapter for multipart boundaries. Duplicate simultaneous GETs share one promise within a session. Independently cancellable reads use their own requests. Writes are never retried automatically. Cancellation and generation checks invalidate old work. HTTP 429 applies one shared in-memory deadline across requests, including sign-in. Numeric seconds and HTTP dates are accepted with a conservative 60-second fallback. Returning to the foreground does not bypass a cooldown. Errors do not display raw server payloads.

For lists, use FlatList with stable IDs, windowed cells, one in-flight page, pull-to-refresh and cancellation on replacement. The pages helper follows DRF page numbers and never sends authorization to an arbitrary next URL. Keep content paginated and collect only relationship keys for global lookup. Expo Image uses memory caching for account avatars. Future private caches must be cleared or partitioned at session boundaries.

The ornder scheme and +native-intent accept known destinations and bounded URL-safe reset or verification tokens. Links never submit a token automatically. Reject other paths and queries. Push handlers must use this same allowlist, after verification. A protected link opened while signed out currently returns to sign-in.

## Dependencies

SDK 55 was selected as a stable baseline for NativeWind 4 and Tailwind 3. Versions for React Native and Expo modules came from the SDK bundledNativeModules.json before installation. Expo CLI installed matching system UI and React DOM versions for Android theme support and the router peer dependency. Web is a development target with a memory-only session adapter and no native provider imports. Use npx expo install for future native modules. See [Expo SDK 55](https://docs.expo.dev/versions/v55.0.0/), [SecureStore](https://docs.expo.dev/versions/v55.0.0/sdk/securestore/) and [NativeWind installation](https://www.nativewind.dev/docs/getting-started/installation).

## Phase 2

ViewerProvider owns the post map for one verified account. FlatList pages use local page numbers, cancellation and ID deduplication. Cards subscribe to individual records. Pending writes hold a per-post lock and version checks reject stale page results. Failed writes restore the prior post. Removed IDs and blocked public names are suppressed for the session. Manual theme selection is held in memory with a system default.
