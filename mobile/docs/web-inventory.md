# Web parity checklist

See [Phase 2 implementation and validation](phase-2-report.md) for current coverage and blockers.

This inventory covers 54 Next pages. Nested layouts, loading, error and not-found boundaries are navigation infrastructure. The three server route handlers are indexed at the end.

Each unchecked item requires native product acceptance. Phase 1 provides navigation and shared infrastructure only. Route groups are omitted from URLs. The component column records local imports, including shared screens.

|Web URL|Native parity target|Web modules|
|---|---|---|
| `/forgot-password` | [ ] Forgot Password | auth/EmailFlowCard |
| `/login` | [ ] Login | auth/AuthModeToggle, ui/LoadingSpinner |
| `/reset-password` | [ ] Reset Password | auth/EmailFlowCard, ResetPasswordForm |
| `/signup` | [ ] Signup | auth/AuthModeToggle, ui/LoadingSpinner |
| `/verify-email` | [ ] Verify Email | auth/EmailFlowCard, VerifyEmailForm |
| `/communities/[slug]/create` | [ ] Post and article creation | communities/v2/create-content, communities/v2/shared |
| `/communities/[slug]/discussions/create` | [ ] Create | ui/OrnderSpinner |
| `/communities/[slug]/discussions` | [ ] Discussions | identity/UnityBadge, ui/RelativeTimestamp, ui/OrnderSpinner, communities/discussion-countdown |
| `/communities/[slug]/manage/analytics` | [ ] Analytics | communities/v2/manage, communities/v2/shared |
| `/communities/[slug]/manage/members` | [ ] Members | communities/v2/manage, communities/v2/shared |
| `/communities/[slug]/manage/moderators` | [ ] Moderators | communities/v2/manage, communities/v2/shared |
| `/communities/[slug]/manage` | [ ] Manage | communities/v2/manage, communities/v2/shared |
| `/communities/[slug]` | [ ] Community detail, posts and articles | communities/v2/community-detail, communities/v2/shared |
| `/communities/[slug]/posts/create` | [ ] Redirect to create with post kind | communities/v2/shared |
| `/communities/[slug]/posts` | [ ] Redirect to community detail | ui/OrnderSpinner |
| `/communities/discussions/[id]` | [ ] Discussion messages | ui/RelativeTimestamp, ui/OrnderSpinner, identity/author-chip, moderator/report-content-button, communities/v2/shared |
| `/communities` | [ ] Communities | communities/v2/hub, communities/community-list |
| `/communities/posts/[id]` | [ ] Community post or article detail | communities/v2/post-detail, communities/v2/shared |
| `/create-post` | [ ] Create Post | Inline page |
| `/explore` | [ ] Explore | layout/ExplorePanel |
| `/home` | [ ] Home | posts/PostCard, posts/post-card-utils |
| `/letters/[id]` | [ ] Letter inbox with selected letter | page |
| `/letters` | [ ] Letters | ui/RelativeTimestamp, ui/OrnderSpinner |
| `/my-posts` | [ ] My Posts | posts/PostCard, posts/post-card-utils |
| `/notifications` | [ ] Notifications | NotificationInbox |
| `/profile/companions` | [ ] Companions | identity/UnityBadge, ui/RelativeTimestamp, companions/companion-controls, ui/OrnderSpinner |
| `/profile` | [ ] Profile | profile/ProfileHeader, ui/OrnderSpinner, identity/VerifiedAdminBadge, posts/PostHeader |
| `/saved` | [ ] Saved | posts/PostCard, posts/post-card-utils |
| `/settings/account-security` | [ ] Email update demo | Inline page |
| `/settings/active-sessions` | [ ] Session demo only | Inline page |
| `/settings/appearance` | [ ] Appearance | ui/OrnderSpinner |
| `/settings/change-password` | [ ] Password form demo | Inline page |
| `/settings/data-storage` | [ ] Data Storage | ui/OrnderSpinner |
| `/settings/edit-profile` | [ ] Edit Profile | Inline page |
| `/settings/help` | [ ] Help | ui/OrnderSpinner |
| `/settings/language` | [ ] Language | ui/OrnderSpinner |
| `/settings/notifications` | [ ] Notifications | ui/OrnderSpinner |
| `/settings` | [ ] Settings | identity/VerifiedAdminBadge |
| `/settings/privacy` | [ ] Privacy | ui/OrnderSpinner |
| `/settings/security` | [ ] Security | ui/OrnderSpinner |
| `/category/[slug]` | [ ] Category sample UI only | ui/RelativeTimestamp |
| `/help/community-guidelines` | [ ] Community Guidelines | Inline page |
| `/help` | [ ] Help | Inline page |
| `/help/privacy-policy` | [ ] Privacy Policy | Inline page |
| `/help/report-problem` | [ ] Report Problem | Inline page |
| `/help/terms` | [ ] Terms | Inline page |
| `/moderator/content/[type]/[id]` | [ ] Content triage | moderator/triage |
| `/moderator` | [ ] Moderator entry | Inline page |
| `/moderator/queue/flags` | [ ] Flags | moderator/queue |
| `/moderator/queue` | [ ] Queue | moderator/queue |
| `/moderator/queue/reports` | [ ] Reports | moderator/queue |
| `/` | [ ] Login redirect | Inline page |
| `/post/[id]` | [ ] Individual post and comments | ui/RelativeTimestamp, identity/author-chip, posts/PostHeader |
| `/user/[username]` | [ ] Public or restricted profile | companions/companion-controls, posts/PostCard, profile/ProfileStandWith, profile/ProfileHeader, ui/OrnderSpinner, posts/PostCard |

## Shared web inventory

### components
- `components/AppearanceController.tsx`
- `components/AppearanceInitializer.tsx`
- `components/auth/AuthModeToggle.tsx`
- `components/auth/EmailFlowCard.tsx` emailInputClass, EmailFlowCard, EmailFlowButton, EmailFlowLink, BackToLogin
- `components/auth/GoogleAuthStatusModal.tsx`
- `components/auth/LoginForm.tsx`
- `components/auth/PasswordField.tsx`
- `components/auth/SignupForm.tsx`
- `components/auth/VerificationGate.tsx`
- `components/comments/CommentCard.tsx`
- `components/comments/CommentForm.tsx`
- `components/comments/CommentList.tsx`
- `components/communities/community-card.tsx`
- `components/communities/community-list.tsx`
- `components/communities/discussion-countdown.tsx`
- `components/communities/v2/article-body.tsx` ArticleBody
- `components/communities/v2/community-detail.tsx` useCommunity
- `components/communities/v2/create-content.tsx`
- `components/communities/v2/hub.tsx` CommunityIcon, findCommunities
- `components/communities/v2/manage.tsx` ManageLayout, ManageOverview, ManageMembers
- `components/communities/v2/post-detail.tsx`
- `components/communities/v2/shared.tsx` panel, button, primary, input, Loading, Feedback, useRequest, usePaged, ConfirmAction, warningRule, CommunityPostHeader, CommunityAuthor, safeUrl, excerpt, CommunityMedia, Engagement, ContentLink, contentHref
- `components/companions/companion-controls.tsx`
- `components/identity/author-chip.tsx`
- `components/identity/UnityBadge.tsx` unityLabel, RelationshipBadge
- `components/identity/VerifiedAdminBadge.tsx`
- `components/layout/AccountMenu.tsx`
- `components/layout/DashboardLayout.tsx`
- `components/layout/ExplorePanel.tsx`
- `components/layout/Footer.tsx`
- `components/layout/Header.tsx`
- `components/layout/MobileNav.tsx`
- `components/layout/Navbar.tsx`
- `components/layout/NotificationPreview.tsx`
- `components/layout/Sidebar.tsx`
- `components/letters/FloatingLetter.tsx`
- `components/moderator/queue.tsx`
- `components/moderator/report-content-button.tsx`
- `components/moderator/triage.tsx`
- `components/NotificationInbox.tsx`
- `components/notifications/NotificationCard.tsx`
- `components/Notifications.tsx`
- `components/posts/CreatePostForm.tsx`
- `components/posts/CreatePostModal.tsx`
- `components/posts/post-card-utils.ts` mapPostToCardData
- `components/posts/PostActions.tsx`
- `components/posts/PostCard.tsx` PostCardData
- `components/posts/PostCardTools.tsx` PostCardToolsProps
- `components/posts/PostDetails.tsx`
- `components/posts/PostFeed.tsx`
- `components/posts/PostHeader.tsx`
- `components/posts/StandWith.tsx` useStandWith, StandWithState, StandWithAction
- `components/profile/EditProfileForm.tsx`
- `components/profile/ProfileHeader.tsx` ProfileNavigation
- `components/profile/ProfilePosts.tsx`
- `components/profile/ProfileStandWith.tsx`
- `components/ui/Avatar.tsx`
- `components/ui/Button.tsx`
- `components/ui/Dropdown.tsx`
- `components/ui/Input.tsx`
- `components/ui/Loader.tsx`
- `components/ui/LoadingSpinner.tsx`
- `components/ui/Logo.tsx`
- `components/ui/Modal.tsx`
- `components/ui/OrnderSpinner.tsx`
- `components/ui/RelativeTimestamp.tsx`
- `components/ui/Skeleton.tsx`
- `components/ui/Textarea.tsx`
### lib/hooks
- `lib/hooks/useUnreadNotifications.ts` NotificationProvider, useUnreadNotifications
### lib/api
- `lib/api/accounts.ts` verifiedViewer, subscribeViewer, getMe, getCachedMe, clearCachedMe, handOffViewer, checkViewer, updateMyProfile, changeUsername, uploadAvatar, clearAvatar, getAvatarHistory, deactivateAccount, getSessions, getMyStandWith, toggleStandWith, getMyCompanions, getPendingCompanionRequests, sendCompanionRequest, readCompanionConflict, respondToCompanion, cancelCompanionRequest, toggleBlock, getBlockedUsers, getPublicProfile, searchUsers
- `lib/api/auth.ts` AuthUser, LoginPayload, RegisterPayload, OAuthPayload, AuthResponse, register, login, loginWithOAuth, logout, refreshToken, verifyToken, verifyEmail, resendVerificationEmail, requestPasswordReset, confirmPasswordReset
- `lib/api/client.ts` API_BASE, apiClient, withMultipart
- `lib/api/communities-v2.ts` CommunityKind, CommunityRole, CommunityStatus, CommunityV2, CommunityDetailV2, CommunityPostV2, HubResponse, CreateCommunityPostV2Payload, CommunityCommentDto, CommunityAnalytics, CommunityMembership, CommunityWarning, getCommunityHub, getCommunityV2, getCommunityPost, getCommunityPostsV2, getNextCommunityPage, createCommunityPostV2, getCommunityPostComments, createCommunityPostComment, removeCommunityComment, pinCommunityPost, approveCommunityPost, rejectCommunityPost, removeDiscussionMessage, warnCommunityMember, getCommunityAnalytics, getCommunityMembers, getUserWarnings, suspendCommunityMember, unsuspendCommunityMember, removeCommunityMember, assignCommunityModerator, removeCommunityModerator, assignCommunityAdmin, isCommunityModerator, canReview, canPublish, visiblePost, communityError
- `lib/api/communities.ts` getCommunities, joinCommunity, leaveCommunity, getMyCommunities, deleteCommunityPost, getDiscussions, createDiscussion, getDiscussion, closeDiscussion, getDiscussionMessages, createDiscussionMessage
- `lib/api/errors.ts` ApiError, transientReadDelay, safeMessage, toApiError
- `lib/api/explore.ts` SearchResults, searchEverything, TopicStat, TopTopicsResponse, getTopTopics, TopicWithSamples, ExploreTopicsResponse, getExploreTopics, SuggestedCommunitiesResponse, getSuggestedCommunities, SuggestedUsersResponse, getSuggestedUsers
- `lib/api/moderation.ts` submitReport, getFlagQueue, getReportQueue, resolveFlag, resolveReport, setContentStatus
- `lib/api/notifications.ts` getNotifications, getUnreadCount, markNotificationRead, markAllNotificationsRead, deleteNotification, getNotificationPreferences, updateNotificationPreferences
- `lib/api/posts.ts` FEED_TABS, FeedTab, FEED_TAB_LABELS, getFeed, getMyPosts, getUserPosts, getPost, createPost, deletePost, getComments, createComment, getCommentReplies, toggleReaction, sendLetter, getLetterInbox, markLetterRead, toggleSavePost, getSavedPosts
- `lib/api/rate-limit.ts` fallbackSeconds, retrySeconds, rateScope, releaseAccount, selectAccount, deadline, defer, rateMessage, verificationInterval
- `lib/api/session-client.ts` safeDestination, afterLogin, requireLogin, subscribeToSessionChanges, accountChanged, sessionAdapter
- `lib/api/settings.ts` getAccountSettings, getPrivacySettings, updatePrivacySettings, getSecuritySettings, updateSecuritySettings, getAppearanceSettings, updateAppearanceSettings, getLanguageSettings, updateLanguageSettings, getDataStorageSettings, updateDataStorageSettings, requestDataExport, scheduleAccountDeletion, cancelAccountDeletion, getHelpSupport
- `lib/api/types.ts` Paginated, AuthorInfo, UserDto, PublicUserDto, RegisterPayload, LoginPayload, OAuthPayload, TokenPair, AuthResponse, MeDto, UpdateProfilePayload, AvatarHistoryItem, SessionItem, StandWithItem, CompanionItem, BlockItem, DeactivatePayload, PostCategory, PostIntent, ReactionType, ReactionSummary, PostDto, CreatePostPayload, CommentDto, CreateCommentPayload, LetterDto, SendLetterPayload, CommunityDto, CommunityDetailDto, MembershipDto, MediaType, CommunityPostDto, DiscussionDto, CreateDiscussionPayload, DiscussionMessageDto, ContentType, ReportReason, Severity, ContentStatus, ReportPayload, ReportDto, ModerationFlagDto, Theme, FontSize, LanguageCode, AccountSettingsDto, PrivacySettingsDto, SecuritySettingsDto, AppearanceSettingsDto, LanguageSettingsDto, DataStorageSettingsDto, NotificationSettingsDto, HelpSupportDto, NotificationType, NotificationDto, UnreadCountDto
### app/api
- `app/api/auth/[...action]/route.ts` POST
- `app/api/emails/send/action-links.ts` getTrustedOrigin, readUrl, readTokenUrl
- `app/api/emails/send/route.test.ts`
- `app/api/emails/send/route.ts` POST
- `app/api/emails/send/templates.ts` isRecord, getTemplate
- `app/api/proxy/[...path]/route.ts`
