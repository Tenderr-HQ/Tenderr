# Django route inventory

See [Phase 2 implementation and validation](phase-2-report.md) for current coverage and blockers.

## Mobile contract reconciliation

See the [method, request and response matrix](backend-contract-review.md). The supplied section 2 index has 100 normalized shapes. 98 match the source inventory. GET accounts/profile/{username}/posts/ and the root GET communities/ are absent. Django additionally exposes POST auth/token/verify/ and GET posts/explore/. The wildcard companion action route shadows cancel. IDs for users, posts, comments and letters are UUIDs. Companion and notification IDs are integers.

Phase 3 enables POST posts/create/, GET posts/mine/, GET posts/{id}/comments/, POST posts/{id}/comments/create/, GET posts/comments/{id}/replies/, GET posts/letters/inbox/ and POST posts/letters/{id}/read/. Detail GET and owner DELETE remain affected by HTTP 500. No edit, archive, device-token registration, logout-all or dedicated change-password route exists. The notification item path only supports DELETE. The verification gate must read accounts/me/. The is_verified field on settings/account/ reflects account activity.

## Django routes

Paths relative to the Django origin. Methods are derived from view handlers and DRF generic base classes. Confirm serializer validation, query parameters and authorization with staging before enabling a screen. Repeated URL declarations are listed once.

|Path|View|Handlers or base class|
|---|---|---|
| `/api/accounts/me/` | MeView | generics.RetrieveUpdateAPIView |
| `/api/accounts/me/username/` | ChangeUsernameView | POST |
| `/api/accounts/me/avatar/` | AvatarUploadView | POST, DELETE |
| `/api/accounts/me/avatar/history/` | AvatarHistoryView | generics.ListAPIView |
| `/api/accounts/me/deactivate/` | DeactivateAccountView | POST |
| `/api/accounts/me/sessions/` | SessionsListView | generics.ListAPIView |
| `/api/accounts/me/stand-with/` | MyStandWithListView | generics.ListAPIView |
| `/api/accounts/me/companions/` | MyCompanionsView | generics.ListAPIView |
| `/api/accounts/me/companions/pending/` | MyPendingCompanionRequestsView | generics.ListAPIView |
| `/api/accounts/search/` | UserSearchView | generics.ListAPIView |
| `/api/accounts/profile/<str:username>/` | PublicProfileView | generics.RetrieveAPIView |
| `/api/accounts/<str:username>/stand-with/` | StandWithToggleView | POST |
| `/api/accounts/<str:username>/companion/` | CompanionRequestView | POST |
| `/api/accounts/companions/<int:pk>/<str:action>/` | CompanionRespondView | POST |
| `/api/accounts/companions/<int:pk>/cancel/` | CompanionCancelView | POST |
| `/api/accounts/<str:username>/block/` | BlockToggleView | POST |
| `/api/accounts/blocks/` | BlockedListView | generics.ListAPIView |
| `/api/auth/register/` | RegisterView | POST |
| `/api/auth/login/` | LoginView | POST |
| `/api/auth/oauth/` | OAuthLoginView | POST |
| `/api/auth/logout/` | LogoutView | POST |
| `/api/auth/refresh/` | RefreshView | POST |
| `/api/auth/token/verify/` | TokenVerifyView | Framework view |
| `/api/auth/email/verify/` | EmailVerificationView | POST |
| `/api/auth/email/resend/` | ResendEmailVerificationView | POST |
| `/api/auth/password/reset/` | PasswordResetRequestView | POST |
| `/api/auth/password/reset/confirm/` | PasswordResetConfirmView | POST |
| `/api/communities/hub/` | CommunityHubView | GET |
| `/api/communities/me/` | MyMembershipsView | generics.ListAPIView |
| `/api/communities/posts/<uuid:post_id>/` | CommunityPostDetailView | generics.RetrieveAPIView |
| `/api/communities/posts/<uuid:post_id>/approve/` | CommunityPostApproveView | POST |
| `/api/communities/posts/<uuid:post_id>/reject/` | CommunityPostRejectView | POST |
| `/api/communities/posts/<uuid:post_id>/comments/` | CommunityPostCommentListView | generics.ListAPIView |
| `/api/communities/posts/<uuid:post_id>/comments/create/` | CommunityPostCommentCreateView | POST |
| `/api/communities/posts/comments/<uuid:comment_id>/remove/` | CommunityPostCommentRemoveView | POST |
| `/api/communities/discussions/<uuid:pk>/` | DiscussionDetailView | generics.RetrieveAPIView |
| `/api/communities/discussions/<uuid:pk>/close/` | DiscussionCloseView | POST |
| `/api/communities/discussions/<uuid:pk>/messages/` | DiscussionMessageListView | generics.ListAPIView |
| `/api/communities/discussions/<uuid:pk>/messages/create/` | DiscussionMessageCreateView | POST |
| `/api/communities/discussions/<uuid:pk>/messages/create/` | DiscussionMessageDeleteView | POST |
| `/api/communities/<slug:slug>/` | CommunityDetailView | generics.RetrieveAPIView |
| `/api/communities/<slug:slug>/join/` | JoinCommunityView | POST |
| `/api/communities/<slug:slug>/leave/` | LeaveCommunityView | POST |
| `/api/communities/<slug:slug>/posts/` | CommunityPostListView | generics.ListAPIView |
| `/api/communities/<slug:slug>/posts/create/` | CommunityPostCreateView | POST |
| `/api/communities/<slug:slug>/posts/<uuid:post_id>/delete/` | CommunityPostDeleteView | DELETE |
| `/api/communities/<slug:slug>/posts/<uuid:post_id>/pin/` | CommunityPostPinView | POST |
| `/api/communities/<slug:slug>/members/<uuid:user_id>/warn/` | CommunityWarnMemberView | POST |
| `/api/communities/discussions/messages/<uuid:message_id>/delete/` | DiscussionMessageDeleteView | POST |
| `/api/communities/<slug:slug>/members/<uuid:user_id>/suspend/` | CommunitySuspendMemberView | POST |
| `/api/communities/<slug:slug>/members/<uuid:user_id>/unsuspend/` | CommunityUnsuspendMemberView | POST |
| `/api/communities/<slug:slug>/members/<uuid:user_id>/remove/` | CommunityRemoveMemberView | POST |
| `/api/communities/<slug:slug>/moderators/assign/` | CommunityAssignModeratorView | POST |
| `/api/communities/<slug:slug>/moderators/remove/` | CommunityRemoveModeratorView | POST |
| `/api/communities/<slug:slug>/admins/assign/` | CommunityAssignAdminView | POST |
| `/api/communities/<slug:slug>/manage/members/` | CommunityManageRosterView | generics.ListAPIView |
| `/api/communities/<slug:slug>/manage/members/<uuid:user_id>/warnings/` | CommunityManageWarningsView | generics.ListAPIView |
| `/api/communities/<slug:slug>/manage/analytics/` | CommunityManageAnalyticsView | GET |
| `/api/communities/<slug:slug>/discussions/` | DiscussionListView | generics.ListAPIView |
| `/api/communities/<slug:slug>/discussions/create/` | DiscussionCreateView | POST |
| `/api/moderation/reports/` | ReportCreateView | POST |
| `/api/moderation/queue/flags/` | FlagQueueView | generics.ListAPIView |
| `/api/moderation/queue/reports/` | ReportQueueView | generics.ListAPIView |
| `/api/moderation/flags/<uuid:pk>/resolve/` | ResolveFlagView | POST |
| `/api/moderation/reports/<uuid:pk>/resolve/` | ResolveReportView | POST |
| `/api/moderation/content/<str:content_type>/<str:object_id>/status/` | SetContentStatusView | POST |
| `/api/notifications/` | NotificationListView | generics.ListAPIView |
| `/api/notifications/unread-count/` | UnreadCountView | GET |
| `/api/notifications/read-all/` | MarkAllReadView | POST |
| `/api/notifications/preferences/` | PreferenceView | GET, PATCH |
| `/api/notifications/<int:pk>/read/` | MarkReadView | POST |
| `/api/notifications/<int:pk>/` | DeleteNotificationView | DELETE |
| `/api/posts/` | FeedListView | generics.ListAPIView |
| `/api/posts/mine/` | MyPostsView | generics.ListAPIView |
| `/api/posts/explore/` | ExploreView | generics.ListAPIView |
| `/api/posts/saved/` | SavedPostsListView | generics.ListAPIView |
| `/api/posts/create/` | PostCreateView | generics.CreateAPIView |
| `/api/posts/<uuid:pk>/` | PostDetailView | generics.RetrieveDestroyAPIView |
| `/api/posts/<uuid:post_id>/comments/` | CommentListView | generics.ListAPIView |
| `/api/posts/<uuid:post_id>/comments/create/` | CommentCreateView | generics.CreateAPIView |
| `/api/posts/comments/<uuid:comment_id>/replies/` | CommentRepliesView | generics.ListAPIView |
| `/api/posts/<uuid:post_id>/react/` | ReactionToggleView | POST |
| `/api/posts/<uuid:post_id>/save/` | SaveToggleView | POST |
| `/api/posts/explore/search/` | UniversalSearchView | GET |
| `/api/posts/explore/top-topics/` | TopSearchedTopicsView | GET |
| `/api/posts/explore/topics/` | ExploreTopicsView | GET |
| `/api/posts/explore/communities/` | SuggestedCommunitiesView | GET |
| `/api/posts/explore/users/` | SuggestedUsersView | GET |
| `/api/posts/<uuid:post_id>/letters/` | LetterSendView | POST |
| `/api/posts/letters/inbox/` | LetterInboxView | generics.ListAPIView |
| `/api/posts/letters/<uuid:letter_id>/read/` | LetterMarkReadView | POST |
| `/api/settings/account/` | AccountSettingsView | GET |
| `/api/settings/privacy/` | PrivacySettingsView | GET, PATCH |
| `/api/settings/notifications/` | NotificationSettingsView | GET, PATCH |
| `/api/settings/security/` | SecuritySettingsView | GET, PATCH |
| `/api/settings/appearance/` | AppearanceSettingsView | GET, PATCH |
| `/api/settings/language/` | LanguageSettingsView | GET, PATCH |
| `/api/settings/data-storage/` | DataStorageSettingsView | GET, PATCH |
| `/api/settings/data-storage/export/` | RequestExportView | POST |
| `/api/settings/data-storage/delete/` | ScheduleDeletionView | POST, DELETE |
| `/api/settings/help/` | HelpSupportView | GET |
