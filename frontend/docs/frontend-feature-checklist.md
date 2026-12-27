# Ornder feature checklist

Phase 2 updates use isolated Django and mocked browser evidence. See [the remediation report](frontend-phase-2.md) for limitations. Each status applies to the named capability only. A route smoke check does not establish functional acceptance. Working refers to the tested local scenario. See the validation report for environments.

| Capability | Status | Evidence or gap |
|---|---|---|
| Mandatory verification, pending account navigation, resend cooldown, expired link, second device and account switch | Working | Mocked browser flows |
| Login, logout, session restoration and cross-tab state | Partially working | Browser fixtures use a working refresh service |
| Refresh rotation, reset revocation and deactivation | Blocked by backend | BE-01 to BE-03 |
| Google and Apple provider exchanges, delivery and reset mail | Not verified | No external providers exercised |
| Live staging acceptance | Blocked by infrastructure | No designated account and staging configuration found |
| Anonymous comment, reply and letter identities | Working | Isolated Django serializer responses |
| Notification privacy and inbox controls | Fixed and verified | Proxy canary, browser list, read, delete, polling and preferences |
| Letter inbox paging and duplicate handling | Fixed and verified | Browser overlap and Django duplicate send |
| Letter composition, deep links and unread state | Partially working | Complete recipient matrix untested |
| Post detail and owner removal | Blocked by backend | BE-04 and BE-05 |
| Ordinary post media | Not implemented | No serializer field |
| Independent reaction toggles | Fixed and verified | State transition test. Live detail blocked |
| Feed paging, saved posts, categories and publishing | Partially working | Local coverage only |
| Stand With, Unity badges, profile avatar and menus | Partially working | Mocked controls and list query counts |
| Companion cancellation | Blocked by backend | BE-06 |
| Companion approval, decline, removal, blocking and avatar history | Not verified | No complete two-user flow |
| Search, suggestions, discovery and trending | Partially working | Selected browser fixtures only |
| Community hub, membership, posts, articles, comments, discussions and management | Partially working | Mocked permissions and UI flows |
| Full staff workflows on staging | Not verified | No privileged staging session |
| Language preference, feedback, basic publishing and themes | Partially working | Browser simulations only |
| Account email | Fixed and verified | Displayed the fixture account email. Editing unavailable |
| Direct password and email change, remote sign-out | Not implemented | No matching Django operations. Existing password recovery link retained |
| Session history | Partially working | Real GET and fixture browser rendering. Populated Django test blocked by BE-08 |
| Blocked accounts and unblock | Fixed and verified | Isolated Django and browser confirmation |
| Privacy, security, language, appearance and storage preferences | Partially working | Five independent Django writes read back. Two-factor login not enforced |
| Deletion scheduling and cancellation | Fixed and verified | Browser rejects mismatched usernames and Django accepts schedule and cancel. Final purge not verified |
| Export request | Partially working | Records timestamp. Delivery unavailable |
| Support email draft | Partially working | Does not send from the browser. Email client handoff unverified |
| Moderation reports | Blocked by backend | BE-07 |
| Platform moderation | Partially working | Fixture staff decisions and role checks. No staging staff session |
| Category feeds | Fixed and verified | Replaced samples. Fixture category, search, sort and identity masking |
| Email rendering | Fixed and verified | Six production route renders with intercepted provider |
| Actual delivery | Not verified | Provider credentials and staging unavailable |
| Timestamps, toast deduplication and error formatting | Working | Unit coverage |
| Navigation, themes, accessibility and responsive design | Partially working | Geometry checks do not prove usability |

## Route inventory

Status here describes full acceptance of each route including all controls, independent of the narrower checks above.

| Route | Status |
|---|---|
| `/forgot-password` | Not verified |
| `/login` | Partially working |
| `/reset-password` | Not verified |
| `/signup` | Partially working |
| `/verify-email` | Partially working |
| `/communities/[slug]/create` | Not verified |
| `/communities/[slug]/discussions/create` | Not verified |
| `/communities/[slug]/discussions` | Not verified |
| `/communities/[slug]/manage/analytics` | Not verified |
| `/communities/[slug]/manage/members` | Not verified |
| `/communities/[slug]/manage/moderators` | Not verified |
| `/communities/[slug]/manage` | Not verified |
| `/communities/[slug]` | Not verified |
| `/communities/[slug]/posts/create` | Not verified |
| `/communities/[slug]/posts` | Not verified |
| `/communities/discussions/[id]` | Not verified |
| `/communities` | Partially working |
| `/communities/posts/[id]` | Not verified |
| `/create-post` | Partially working |
| `/explore` | Partially working |
| `/home` | Partially working |
| `/letters/[id]` | Not verified |
| `/letters` | Partially working |
| `/my-posts` | Not verified |
| `/notifications` | Partially working |
| `/profile/companions` | Partially working |
| `/profile` | Partially working |
| `/saved` | Partially working |
| `/settings/account-security` | Partially working |
| `/settings/active-sessions` | Partially working |
| `/settings/appearance` | Partially working |
| `/settings/change-password` | Partially working |
| `/settings/data-storage` | Partially working |
| `/settings/edit-profile` | Partially working |
| `/settings/help` | Not verified |
| `/settings/language` | Partially working |
| `/settings/notifications` | Partially working |
| `/settings` | Not verified |
| `/settings/privacy` | Partially working |
| `/settings/security` | Partially working |
| `/category/[slug]` | Partially working |
| `/help/community-guidelines` | Not verified |
| `/help` | Not verified |
| `/help/privacy-policy` | Not verified |
| `/help/report-problem` | Not verified |
| `/help/terms` | Not verified |
| `/moderator/content/[type]/[id]` | Not verified |
| `/moderator` | Not verified |
| `/moderator/queue/flags` | Partially working |
| `/moderator/queue` | Partially working |
| `/moderator/queue/reports` | Partially working |
| `/` | Not verified |
| `/post/[id]` | Blocked by backend |
| `/user/[username]` | Not verified |
| `/api/proxy/[...path]` | Partially working |
| `/api/emails/send` | Partially working |
| `/api/auth/[...action]` | Partially working |

## API operations by module

All operations below are marked Not verified for live integration. Narrower fixture results appear above.

### accounts

`verifiedViewer`, `subscribeViewer`, `getMe`, `getCachedMe`, `clearCachedMe`, `handOffViewer`, `checkViewer`, `updateMyProfile`, `changeUsername`, `uploadAvatar`, `clearAvatar`, `getAvatarHistory`, `deactivateAccount`, `getSessions`, `getMyStandWith`, `toggleStandWith`, `getMyCompanions`, `getPendingCompanionRequests`, `sendCompanionRequest`, `readCompanionConflict`, `respondToCompanion`, `cancelCompanionRequest`, `toggleBlock`, `getBlockedUsers`, `getPublicProfile`, `searchUsers`

### auth

`register`, `login`, `loginWithOAuth`, `logout`, `refreshToken`, `verifyToken`, `verifyEmail`, `resendVerificationEmail`, `requestPasswordReset`, `confirmPasswordReset`

### client

`API_BASE`, `apiClient`, `withMultipart`

### communities-v2

`getCommunityHub`, `getCommunityV2`, `getCommunityPost`, `getCommunityPostsV2`, `getNextCommunityPage`, `createCommunityPostV2`, `getCommunityPostComments`, `createCommunityPostComment`, `removeCommunityComment`, `pinCommunityPost`, `approveCommunityPost`, `rejectCommunityPost`, `removeDiscussionMessage`, `warnCommunityMember`, `getCommunityAnalytics`, `getCommunityMembers`, `getUserWarnings`, `suspendCommunityMember`, `unsuspendCommunityMember`, `removeCommunityMember`, `assignCommunityModerator`, `removeCommunityModerator`, `assignCommunityAdmin`, `isCommunityModerator`, `canReview`, `canPublish`, `visiblePost`, `communityError`

### communities

`getCommunities`, `joinCommunity`, `leaveCommunity`, `getMyCommunities`, `deleteCommunityPost`, `getDiscussions`, `createDiscussion`, `getDiscussion`, `closeDiscussion`, `getDiscussionMessages`, `createDiscussionMessage`

### errors

`transientReadDelay`, `safeMessage`, `toApiError`

### explore

`searchEverything`, `searchEverything`, `getTopTopics`, `getExploreTopics`, `getSuggestedCommunities`, `getSuggestedUsers`

### moderation

`submitReport`, `getFlagQueue`, `getReportQueue`, `resolveFlag`, `resolveReport`, `setContentStatus`

### notification-privacy

`protectNotification`

### notifications

`getNotifications`, `getUnreadCount`, `markNotificationRead`, `markAllNotificationsRead`, `deleteNotification`, `getNotificationPreferences`, `updateNotificationPreferences`

### posts

`FEED_TABS`, `FEED_TAB_LABELS`, `getFeed`, `getMyPosts`, `getUserPosts`, `getPost`, `createPost`, `deletePost`, `getComments`, `createComment`, `getCommentReplies`, `toggleReaction`, `sendLetter`, `getLetterInbox`, `markLetterRead`, `toggleSavePost`, `getSavedPosts`

### rate-limit

`fallbackSeconds`, `retrySeconds`, `rateScope`, `releaseAccount`, `selectAccount`, `deadline`, `defer`, `rateMessage`, `verificationInterval`

### session-client

`safeDestination`, `afterLogin`, `requireLogin`, `subscribeToSessionChanges`, `accountChanged`, `sessionAdapter`

### settings

`getAccountSettings`, `getPrivacySettings`, `updatePrivacySettings`, `getSecuritySettings`, `updateSecuritySettings`, `getAppearanceSettings`, `updateAppearanceSettings`, `getLanguageSettings`, `updateLanguageSettings`, `getDataStorageSettings`, `updateDataStorageSettings`, `requestDataExport`, `scheduleAccountDeletion`, `cancelAccountDeletion`, `getHelpSupport`

## Pre-commit coverage clarification

The combined run reconfirmed feed continuation after a duplicate-only page, masked historical metadata, digest escaping and six production email renders using a mock transport. Public profile posts still filter a page of the latest feed, so they can omit older posts. Current tests do not establish completeness of user history, live delivery, OAuth or staging permissions.
