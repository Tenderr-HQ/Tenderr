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
