"""
URL map for the communities app.

Mounted at /api/communities/ in config/urls.py.
"""
from django.urls import path

from .views import (
    # Hub
    CommunityHubView,
    CommunityDetailView,
    CommunityListView,
    CommunityPostCreateView,
    CommunityPostDeleteView,
    CommunityPostPinView,
    CommunityPostListView,
    CommunityPostDetailView,
    CommunityPostCommentDetailView,
    # Post comments
    CommunityPostCommentCreateView,
    CommunityPostCommentListView,
    CommunityPostCommentRemoveView,
    DiscussionCloseView,
    DiscussionCreateView,
    DiscussionDetailView,
    DiscussionListView,
    DiscussionMessageCreateView,
    DiscussionMessageDeleteView,
    DiscussionMessageListView,
    JoinCommunityView,
    LeaveCommunityView,
    MyMembershipsView,
    # Admin actions
    CommunityAssignAdminView,
    CommunityAssignModeratorView,
    CommunityRemoveMemberView,
    CommunityRemoveModeratorView,
    CommunitySuspendMemberView,
    CommunityUnsuspendMemberView,
    # Manage dashboard
    CommunityManageAnalyticsView,
    CommunityManageRosterView,
    CommunityManageWarningsView,
    # Moderator actions
    CommunityPostApproveView,
    CommunityPostRejectView,
    CommunityWarnMemberView,
    DiscussionMessageDeleteView,
)

app_name = 'communities'

urlpatterns = [
    # Hub
    path('hub/', CommunityHubView.as_view(), name='hub'),
    # Community list & detail
    
    path('', CommunityListView.as_view(), name='list'),
    path('me/', MyMembershipsView.as_view(), name='my-memberships'),
    path('posts/<uuid:post_id>/', CommunityPostDetailView.as_view(), name='post-detail'),
    # Moderator actions
    path('posts/<uuid:post_id>/approve/', CommunityPostApproveView.as_view(), name='post-approve'),
    path('posts/<uuid:post_id>/reject/', CommunityPostRejectView.as_view(), name='post-reject'),
    # Post comments
    path('posts/<uuid:post_id>/comments/', CommunityPostCommentListView.as_view(), name='post-comments'),
    path('posts/<uuid:post_id>/comments/create/', CommunityPostCommentCreateView.as_view(), name='post-comment-create'),
    path('posts/comments/<uuid:comment_id>/remove/', CommunityPostCommentRemoveView.as_view(), name='post-comment-remove'),
    path('posts/comments/<uuid:comment_id>/delete/', CommunityPostCommentDetailView.as_view(),name='community-comment-delete'),
    path('discussions/<uuid:pk>/', DiscussionDetailView.as_view(), name='discussion-detail'),
    path('discussions/<uuid:pk>/close/', DiscussionCloseView.as_view(), name='discussion-close'),
    path('discussions/<uuid:pk>/messages/', DiscussionMessageListView.as_view(), name='discussion-messages'),
    path('discussions/<uuid:pk>/messages/create/', DiscussionMessageCreateView.as_view(), name='discussion-message-create'),
    path('discussions/<uuid:pk>/messages/create/', DiscussionMessageDeleteView.as_view(), name='discussion-message-delete'),
    path('discussions/messages/<uuid:message_id>/delete/', DiscussionMessageDeleteView.as_view(), name='discussion-message-delete'),
    path('<slug:slug>/', CommunityDetailView.as_view(), name='detail'),

    # Membership
    path('<slug:slug>/join/', JoinCommunityView.as_view(), name='join'),
    path('<slug:slug>/leave/', LeaveCommunityView.as_view(), name='leave'),

    # Community posts
    path('<slug:slug>/posts/', CommunityPostListView.as_view(), name='posts'),
    path('<slug:slug>/posts/create/', CommunityPostCreateView.as_view(), name='post-create'),
    path('<slug:slug>/posts/<uuid:post_id>/delete/', CommunityPostDeleteView.as_view(), name='post-delete'),
    path('<slug:slug>/posts/<uuid:post_id>/pin/', CommunityPostPinView.as_view(), name='post-pin'),


    path('<slug:slug>/members/<uuid:user_id>/warn/', CommunityWarnMemberView.as_view(), name='member-warn'),

    # Admin actions
    path('<slug:slug>/members/<uuid:user_id>/suspend/', CommunitySuspendMemberView.as_view(), name='member-suspend'),
    path('<slug:slug>/members/<uuid:user_id>/unsuspend/', CommunityUnsuspendMemberView.as_view(), name='member-unsuspend'),
    path('<slug:slug>/members/<uuid:user_id>/remove/', CommunityRemoveMemberView.as_view(), name='member-remove'),
    path('<slug:slug>/moderators/assign/', CommunityAssignModeratorView.as_view(), name='moderator-assign'),
    path('<slug:slug>/moderators/remove/', CommunityRemoveModeratorView.as_view(), name='moderator-remove'),
    path('<slug:slug>/admins/assign/', CommunityAssignAdminView.as_view(), name='admin-assign'),

    # Manage dashboard
    path('<slug:slug>/manage/members/', CommunityManageRosterView.as_view(), name='manage-members'),
    path('<slug:slug>/manage/members/<uuid:user_id>/warnings/', CommunityManageWarningsView.as_view(), name='manage-warnings'),
    path('<slug:slug>/manage/analytics/', CommunityManageAnalyticsView.as_view(), name='manage-analytics'),

    # Discussions
    path('<slug:slug>/discussions/', DiscussionListView.as_view(), name='discussions'),
    path('<slug:slug>/discussions/create/', DiscussionCreateView.as_view(), name='discussion-create'),
]