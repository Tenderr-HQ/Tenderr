# Backend compatibility and handoff

Read-only evidence comes from backend/config/urls.py, config/settings/base.py, apps/authentications/{views,serializers,permissions,services/tokens}.py, accounts views and serializers, and each app URL table. See the [route inventory](endpoints.md) and [contract review](backend-contract-review.md). DRF PageNumberPagination defaults to 20 records with count, next, previous and results. The current web transport uses Next routes. The native app requires the Django HTTPS origin directly.

## Authentication

| Django path under /api/ | Request and handling |
|---|---|
| POST auth/login/ | email and password |
| POST auth/register/ | full_name, username, email, password, password_confirm |
| POST auth/oauth/ | provider google or apple plus provider-issued id_token |
| GET accounts/me/ | Bearer access. Verify id against stored owner and require is_email_verified true |
| POST auth/refresh/ | JSON refresh. Receive access and refresh without user |
| POST auth/logout/ | Bearer access and JSON refresh. Local credentials are removed even if server revocation is unavailable |
| POST auth/email/verify/ | token followed by fresh viewer check |
| POST auth/email/resend/ | Requires authentication, available before verification |
| POST auth/password/reset/ | email |
| POST auth/password/reset/confirm/ | token, new_password and new_password_confirm |

Django login, registration and OAuth return user, access and refresh in JSON. The application keeps access in memory and stores refresh, account ID and API origin together in SecureStore. A change of origin prevents reuse. Credentials are never placed in AsyncStorage. The login result can route to verification but cannot open private screens without a successful viewer check. The MeView requires IsEmailVerified, so an unverified viewer may receive 403 instead of a DTO. Only the known verification denial is treated as pending verification. Other failures stay closed. Staff status never overrides the native verification gate.

On cold start a saved credential is exchanged once, followed by the viewer check. Concurrent requests share a refresh promise. Successful rotation is persisted before authenticated work resumes. A read can replay once after access expiry. A write requires explicit user retry. Logout and switching reset client generations and clear local state. Logout revocation is best effort if offline, throttled or the access token has already expired.

## Release dependencies

1. **Validate refresh rotation before production.** In RefreshView.post the same RefreshToken object receives a new JTI before blacklist() is called. With rotation and blacklisting enabled isolated Django testing confirms that this blacklists the replacement rather than the submitted credential. Confirm in a backend test that the original is rejected, its successor works through a second rotation, and logout revokes the current token. Do not bypass this with client retries. Confirm that cookie issuance using tenderr_* and fallback reads using unheard_* cannot override the JSON session in native transports. Test revocation with an expired access token.
2. Confirm a trusted staging API origin, TLS, no cross-origin redirects, stable machine-readable verification error codes, real Retry-After responses, account isolation and platform SecureStore behavior. Check registration email delivery and link routing before enabling real accounts.
3. The OAuth transport exists. Configure Google and Apple native clients, identity-token audiences supported by backend validators, signing identities, nonces and cancellation flows. No provider secrets belong in Expo public config. Provider controls are gated by build capability and configuration. See [Phase 2 findings](phase-2-report.md).
4. Existing notification endpoints provide inbox, unread count, read, delete and preferences. No device-token registration route was found. Agree registration, replacement, removal on logout, delivery receipts, permission changes and anonymous payload policy before enabling remote push. Configure an Expo project and APNs/FCM credentials externally. Never include sensitive text in a lock-screen payload by default.
5. Register production application identifiers and verified domains for iOS Universal Links and Android App Links. Coordinate email URLs, association files and reset/verification expiry. The local scheme is development infrastructure. Production email links should use verified domains.
6. Resolve backend coverage before promising parity. The community directory root is commented in communities/urls.py. Validate hub and directory behavior. Web active-session revocation, change-password and account-email demonstrations do not establish working write contracts. Verify endpoint availability with the backend team. Keep warning issuers and staff/report identities masked as required. Notification comment masking stays until server behavior for historical and current rows is verified.

## Phase 3 regression results

Isolated Django calls confirmed the second refresh returns 401, detail GET and owner DELETE return 500, and companion cancel reaches the wrong handler with 404. Separate-device logout isolation passed. Pre-reset refresh still returned 200 after password reset. An inactive account received 401 on protected access but 200 on refresh. Do not rely on refresh success as proof of an active or verified account.

See [the supplied backend contract](backend-mobile-contract.md) for the proposals and [the review](backend-contract-review.md) for corrections. Settings IsSelfOnly and account CanViewProfile have different permission rules from IsEmailVerified. Keep the client gate mandatory.

The backend team should invalidate prior credentials with enforceable revocation state, check active status during refresh, and test token reuse after reset and deactivation. Keep ordinary sign-out limited to the current token. The push examples for all-device removal, OS build IDs and device names are unsuitable. Use the native installation UUID and unregister only that installation when a real contract exists.

Cold starts use SecureStore and the viewer endpoint. Verification polls only in the foreground. General foreground checks are throttled. The client honors Retry-After across reads, writes and refresh and does not schedule proactive rotation while the replacement-token regression persists.

No Django files, production settings or deployed accounts were changed.
