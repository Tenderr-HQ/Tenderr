from django.urls import path

from .views import (
    AvatarHistoryView,
    AvatarUploadView,
    BlockedListView,
    BlockToggleView,
    ChangeUsernameView,
    CompanionCancelView,
    CompanionRequestView,
    CompanionRespondView,
    ChangePasswordView,
    DeactivateAccountView,
    MeView,
    MyCompanionsView,
    MyPendingCompanionRequestsView,
    MyStandWithListView,
    PublicProfileView,
    SessionsListView,
    StandWithToggleView,
    PublicProfilePostsView,
    UserSearchView,
    SessionRevokeView,
    
)

app_name = 'accounts'

urlpatterns = [
    # Self
    path('me/', MeView.as_view(), name='me'),
    path('me/username/', ChangeUsernameView.as_view(), name='change-username'),
    path('me/password/', ChangePasswordView.as_view(), name='change-password'),
    path('me/avatar/', AvatarUploadView.as_view(), name='avatar-upload'),
    path('me/avatar/history/', AvatarHistoryView.as_view(), name='avatar-history'),
    path('me/deactivate/', DeactivateAccountView.as_view(), name='deactivate'),
    path('me/sessions/', SessionsListView.as_view(), name='sessions'),
    path('me/stand-with/', MyStandWithListView.as_view(), name='my-stand-with'),
    path('me/companions/', MyCompanionsView.as_view(), name='my-companions'),
    path('me/companions/pending/', MyPendingCompanionRequestsView.as_view(), name='my-pending-companions'),

    # -- Respond to a request --
    # <pk> is the Companion row's integer ID (NOT a user UUID)
    # <action> is 'accept' or 'decline'
    path('companions/<int:pk>/<str:action>/',CompanionRespondView.as_view(), name='companion-respond' ),

    # -- Cancel my own pending request --
    # <pk> is the Companion row's integer ID
    path('companions/<int:pk>/cancel/',CompanionCancelView.as_view(),name='companion-cancel'),

    # All accepted companions (both directions), private to the user
    path('me/companions/', MyCompanionsView.as_view(), name='my-companions'),
    # Incoming pending requests only (recipient = me)
    path('me/companions/pending/', MyPendingCompanionRequestsView.as_view(), name='my-pending-companions'),
    path('me/sessions/', SessionsListView.as_view(), name='sessions'),
    path('me/sessions/<uuid:session_id>/', SessionRevokeView.as_view(), name='session-revoke'),

    # Block
    path('blocks/', BlockedListView.as_view(), name='blocked-list'),

    # Stand With
    path('<str:username>/stand-with/', StandWithToggleView.as_view(), name='stand-with'),

    # -- Send request --
    # Target a specific user by username
    path('<str:username>/companion/', CompanionRequestView.as_view(), name='companion-request'),

    path('<str:username>/block/', BlockToggleView.as_view(), name='block-toggle'),

    # Public
    path('profile/<str:username>/', PublicProfileView.as_view(), name='profile'),
    path('profile/<str:username>/posts/', PublicProfilePostsView.as_view(), name='profile-posts'),

    # Search
    path('search/', UserSearchView.as_view(), name='search'),
]