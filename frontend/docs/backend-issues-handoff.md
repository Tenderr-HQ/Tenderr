# Ornder backend handoff

All six findings below were reproduced with python -B tests/current-contract.py against the adjacent Tenderr/backend source, a temporary in-memory SQLite database and synthetic verified users. The test invokes DRF views through Django URL resolution. It forces the authenticated principal for application operations and passes actual fixture tokens to the refresh endpoint. There was no staging access. Rotation and blacklisting were enabled as in config/settings/base.py. No production credentials or records were used.

## BE-01 | Critical | Rotation and replay

POST /api/auth/refresh/ accepts a refresh credential without a bearer token. Submit {"refresh":"<original>"}, use the returned replacement once, then submit the original again. Expected 200, 200, 401. Observed 200, 401, 200. The replacement is rejected while a copied old credential remains useful. apps/authentications/views.py RefreshView changes the token identifier before calling blacklist on the same object. Revoke the original before issuing a fresh tracked token, using atomic replay protection. Test successive rotations, replay and concurrent requests. Release blocker. Client single-flight handling cannot restore server revocation.

## BE-02 | Critical | Password reset revocation

With a previously issued refresh credential, POST /api/auth/password/reset/confirm/ as a signed-out user with {"token":"<valid reset>","new_password":"<new>","new_password_confirm":"<same>"}. After successful reset, POST /api/auth/refresh/ with {"refresh":"<pre-reset>"}. Expected 401. Observed 200 with tokens. apps/authentications/views.py PasswordResetConfirmView deletes outstanding rows instead of retaining revocations. Invalidate all earlier credentials using durable revocation or account session versioning. Test multiple devices and already blacklisted tokens across reset. A stolen credential can outlive recovery. Release blocker with no safe frontend mitigation.

## BE-03 | High | Deactivation

Issue a refresh credential, POST /api/accounts/me/deactivate/ as its verified owner with {}, then POST /api/auth/refresh/ with {"refresh":"<prior>"} without bearer authentication. Expected 401. Observed 200 with tokens. This demonstrates continued issuance. Access to protected resources after deactivation was not established. apps/accounts/views.py DeactivateAccountView sets is_active false. apps/authentications/views.py RefreshView does not check that flag. Reject inactive principals and revoke sessions on deactivation. Test refresh, protected reads and reactivation with old credentials. Release blocker. Local logout cannot revoke copies.

## BE-04 | High | Post detail

GET /api/posts/<uuid>/ as a verified non-owner for an approved public post, no body. Create the post as user A then retrieve as B. Expected 200 and PostDto. Observed 500, NameError for models in apps/posts/views.py PostDetailView.get_queryset line 150. Import Q or models and preserve approval, removal and visibility restrictions. Regression cases should include owner, stranger, blocked user and removed content. Details are unavailable. Release blocker. The proxy hides the exception and cannot supply the missing record.

## BE-05 | High | Owner deletion

DELETE /api/posts/<uuid>/ as verified owner of that approved post, no body. Expected 204 and a soft-deleted record. Observed 500 with the same NameError in apps/posts/views.py PostDetailView.get_queryset before perform_destroy. Apply the BE-04 correction and test removal, non-owner denial and exclusion from subsequent feeds. Owners cannot withdraw content. Release blocker. Keep failed deletions visible and allow manual retry.

## BE-06 | Medium | Companion cancellation

POST /api/accounts/<username>/companion/ as verified A targeting B. As A POST /api/accounts/companions/<integer>/cancel/ with no fields while pending. Expected 204 and removal. Observed 404. apps/accounts/urls.py matches the generic action route first. CompanionRespondView in views.py restricts lookup to the recipient and returns Not found. Put cancel before the generic path or restrict action matching. Test initiator, recipient, unrelated principal, resolved requests and accept/decline. Pending requests cannot be withdrawn. Blocks companion acceptance testing. No client workaround.

## Unsupported and unconfirmed

Ordinary post creation in apps/posts/serializers.py PostCreateSerializer accepts content, category, intent, allow_comments and is_anonymous. There is no media field. Community media uses a separate contract. No ordinary upload was added.

The current isolated responses masked anonymous comments, replies and letter senders. The notification list contained two masked comment events, one masked letter and a public reaction. The older tests/notification-audit.py expects absent delivery and failed on its first added reaction. Historical missing delivery and exposed actors are not classified as current defects. Historical data, other event producers, email delivery errors, verification enforcement across all endpoints, actual throttling and deployed configuration still require staging checks.

## Phase 2 additions

### BE-07 | High | Report submission

Isolated Django, verified ordinary account. Create an approved public post with one fixture account and use another to POST /api/moderation/reports/ with {"content_type":"post","object_id":"<uuid>","reason":"spam","details":"Fixture"}. Expected a persisted report and 201, with duplicate submission handled by 409. Observed 500 TypeError. apps/moderation/urls.py supplies no path arguments. ReportCreateView.post in apps/moderation/views.py requires content_type and object_id arguments and contains status mutation logic. Restore the report serializer and authenticated reporter association, enforce permissions, validate the target, handle duplicates and keep moderation status decisions restricted to staff. Test post, comment, message and user reports, anonymous reporter visibility, unverified denial and duplicates. Blocks reporting acceptance. No safe client substitute. The support email draft is a separate feature.

### BE-08 | High | Session audit schema

Source plus isolated SQLite migration evidence. GET /api/accounts/me/sessions/ requires an authenticated verified user. No payload. An empty paginated read succeeded. Creating a populated session fixture through UserSession.objects.create failed before HTTP serialization with OperationalError, table accounts_user_session has no column named device_type. No HTTP status applies to that insert. apps/accounts/models.py and SessionSerializer include device_type, location and is_active. Check the migration history against deployed schema and supply a forward migration where needed. Retest sign-in record creation, populated list, pagination, ended sessions and account isolation against a freshly migrated database. Blocks populated session acceptance. This is not proof of an outage on staging. The frontend shows only returned history and offers no simulated sign-out.

### BE-09 | Medium | Data export delivery unavailable

Source and isolated Django. POST /api/settings/data-storage/export/ as an authenticated viewer with an empty body records export_requested_at and returns 200. RequestExportView in apps/settings/views.py describes a future queue operation. It promises delivery without scheduling an archive task. Expected a tracked job and delivery or an explicit unavailable response. Implement and test job submission, access restrictions, completion and failure reporting. The frontend confirms only the recorded request. Blocks actual archive delivery.

### Follow-up observations

GET /api/accounts/blocks/ emitted Django UnorderedObjectListWarning for the Block queryset in the isolated paginated test. Add stable ordering with a unique tie breaker and cover multiple pages. No lost rows were observed in the single-row test. Direct email changes, direct password changes and remote session revocation have no matching routes in the reviewed URL configuration. Keep these separate from the password reset flow.

BE-01 through BE-06 still reproduced in the adjacent checkout during Phase 2. No Django or mobile files were edited. Run python -B tests/current-contract.py --settings with the environment in the validation report to reproduce the report submission failure. A populated session insert was a separate diagnostic before the remaining checks were run.

## Frontend pre-commit scope

The above observations are from the Phase 1 and Phase 2 isolated Django checks and source review. The final review stayed in Tenderr-frontend. It did not rerun Django or establish whether the deployed backend has changed. Keep BE-01 through BE-09 open for backend confirmation. BE-08 describes a fixture insertion failure and BE-09 describes missing delivery. Neither is a measured staging outage.

## BE-12 — Private profile direct access bypass

**Confirmed for nested private profile data in relationship APIs.** In the isolated Django checkout, direct profile retrieval denied all tested non-owners. Source inspection showed the previous frontend accepted a successful private stub. The browser regression exercised that response against the updated frontend. No staging request was made.

### Evidence

Run python -B tests/current-contract.py --private with the Django source and dependencies on PYTHONPATH. The in-memory harness uses actual app URL configurations, DRF force authentication for signed-in viewers and no identity for the guest. It substitutes a constant for PostgreSQL trigram ranking on SQLite. Django runs the actual search privacy predicates.

The test creates public river, forest, an ordinary visitor, an accepted Companion and a Stand With supporter. It changes forest from public to private and back via PATCH /api/settings/privacy/ with is_profile_private. All five accounts are isolated from live data.

| Direct Django request | Result |
| --- | --- |
| GET /api/accounts/profile/forest/ | Public 200, private 403, public again 200 for visitor, Companion, supporter and guest. Owner 200 throughout. |
| GET /api/accounts/profile/missing/ | 404. The different private status permits username enumeration. |
| GET /api/accounts/profile/forest/posts/ | 404. No Django route exists. This does not demonstrate an authorization check. |
| GET /api/accounts/search/?q=forest and GET /api/posts/explore/search/?q=forest | 200. Private account excluded and restored on publication. |
| GET /api/posts/explore/users/ | 200. Same exclusion and restoration for the ordinary visitor. |
| GET /api/accounts/me/companions/ | 200. Accepted Companion received the private biography under peer. |
| GET /api/accounts/me/stand-with/ | 200. Supporter received the private biography under target. |
| GET /api/accounts/blocks/ | 200. A viewer who blocked forest received the private biography under blocked. |

### Backend correction

In backend/apps/accounts/serializers.py, CompanionControlSerializer, StandWithItemSerializer and BlockSerializer nest PublicUserSerializer. The latter includes bio, display name, username and avatar even when is_private is true. Use minimal viewer-aware relationship records. Preserve opaque identifiers needed for permitted actions and avoid returning the full profile. Apply the same rule to pending requests and mutation responses. The current unblock contract requires a username.

In backend/apps/accounts/views.py PublicProfileView and permissions.py CanViewProfile, use indistinguishable 404 responses for missing and inaccessible accounts. Preserve owner access and review the existing staff exception separately. Apply the same authorization before querying, counting or paginating any future profile-posts route. Neither relationship should authorize a private profile. The test also emitted unordered pagination warnings for Companion and Block.

### Website controls and limitations

The old page rendered the header and About tab for a successful private payload and withheld only posts. It could retain previously public data until navigation. The Next proxy now normalizes denials, rejects nonpublic success responses, blocks unsupported nested profile reads, redacts private relationship payloads and filters discovery. The block list retains the handle needed to unblock. Anonymous proxy calls still require authentication. The owner uses /profile and accounts/me.

Direct links, notifications, posts, comments, replies and community links all reach the same profile gate. Search and suggestions filter restricted users. Private Companion rows have no profile link. The Stand With index cannot grant access. Ordinary post visibility is unchanged. The page cancels pending checks, discards restored profile state before paint and rechecks on navigation, tab restoration, window refocus and local privacy changes. Cross-tab notification stores only a timestamp. Another device cannot immediately revoke information already delivered to an uninterrupted visible tab without a server notification. The Next proxy cannot protect direct calls to Django. Repeat on staging after server corrections.

## 2026-12-28 acceptance update

See the [acceptance report](backend-staging-acceptance.md) for the issue matrix and reproduction commands. The supplied Render address returned a routing 404 with x-render-routing set to no-server. No live fix was verified. The observations below supersede earlier **isolated** results for staging source b3035b2.

- **BE-01 to BE-03**. Refresh blacklists the supplied token and then raises AttributeError on old_refresh.user. The first exchange returns 500 and replay returns 401. Password reset and logout-all leave prior refresh credentials acceptable to Simple JWT. Deactivation denies both authenticated reads and refresh. Keep blacklist records when invalidating sessions and test five successful rotations, cross-session isolation and concurrent exchange against the deployed database.
- **BE-04, BE-05 and BE-11**. Authenticated detail returned 200. Owner deletion returned 204 and subsequent detail returned 404. Feed, Saved and profile history excluded the deleted ID. Explore and search still returned it. Use the same public visibility predicate for discovery. Mine needs an explicit removal and publication state for each row.
- **BE-06, BE-07 and BE-09**. Cancellation returned 404, with the general action path preceding cancel. Reporting returned 500 because the handler requires two arguments absent from its URL. Export returned 500 because shared_task is undefined. No export delivery was verified.
- **BE-08**. Fresh migrations support populated sessions. Revocation updates ended_at but leaves is_active true and does not blacklist the associated refresh token. Bind sign-ins to the active token family across rotations, identify the current session for the viewer and actually invalidate it. Logout-all and password reset must also revoke other refresh credentials without deleting blacklist evidence.
- **BE-12**. Non-owner private reads returned 403 and missing profiles returned 404. Apply indistinguishable denial before object permission errors disclose existence. RelationshipUserSerializer declares an avatar method field without get_avatar_url. All four populated relationship reads failed with 500, so the nullable-bio guarantee is unverified.
- **BE-13 to BE-15**. Insertion repeated a boundary ID. Removal and expiry skipped one. Blocking also removed the viewer's own content. Use a stable boundary or snapshot and exclude only the other account from the block pair.
- **Comment deletion**. Ordinary author, staff and post-owner deletes succeeded. Unauthorized deletion raised AttributeError on permissions.PermissionDenied. Supply an explicit viewer permission flag for anonymous authors. Community DELETE at the announced path returned 404. The registered path ending in /delete/ returned 500 for replies and parents because its comment_id argument does not match the view's pk lookup. Align the route and lookup, then verify cascade and permission denial independently of the moderator removal action.
