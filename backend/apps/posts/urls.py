"""
URL map for the posts app.

Each entry connects a URL pattern to a View class. The
`app_name` namespace lets reverse lookups happen in templates
and tests (`reverse('posts:feed')`).
"""
from django.urls import path

from .views import (
    CommentCreateView,
    CommentDetailView,
    CommentListView,
    CommentRepliesView,
    ExploreView, 
    FeedListView,
    LetterInboxView,
    LetterMarkReadView,
    LetterSendView,
    MyPostsView,
    PostCreateView,
    PostDetailView,
    ReactionToggleView,
    SaveToggleView,
    SavedPostsListView,
)

from .views_explore import (
    ExploreTopicsView,
    SuggestedCommunitiesView,
    SuggestedUsersView,
    TopSearchedTopicsView,
    UniversalSearchView,  
    
)

app_name = 'posts'

urlpatterns = [
    # Feed
    path('', FeedListView.as_view(), name='feed'),
    path('mine/', MyPostsView.as_view(), name='my-posts'),
    path('explore/', ExploreView.as_view(), name='explore'),  
    path('saved/', SavedPostsListView.as_view(), name='saved'),

    path('comments/<uuid:pk>/', CommentDetailView.as_view(), name='comment-detail'),

    # Post CRUD
    path('create/', PostCreateView.as_view(), name='post-create'),
    path('<uuid:pk>/', PostDetailView.as_view(), name='post-detail'),

    # Comments
    path('<uuid:post_id>/comments/', CommentListView.as_view(), name='comments'),
    path('<uuid:post_id>/comments/create/', CommentCreateView.as_view(), name='comment-create'),
    path('comments/<uuid:comment_id>/replies/', CommentRepliesView.as_view(), name='comment-replies'),

    # Reactions
    path('<uuid:post_id>/react/', ReactionToggleView.as_view(), name='reaction-toggle'),

    # Save
    path('<uuid:post_id>/save/', SaveToggleView.as_view(), name='save-toggle'), 

    # Explore page
    path('explore/search/', UniversalSearchView.as_view(), name='explore-search'),
    path('explore/top-topics/', TopSearchedTopicsView.as_view(), name='explore-top-topics'),
    path('explore/topics/', ExploreTopicsView.as_view(), name='explore-topics'),
    path('explore/communities/', SuggestedCommunitiesView.as_view(), name='explore-communities'),
    path('explore/users/', SuggestedUsersView.as_view(), name='explore-users'),

    # Letters
    path('<uuid:post_id>/letters/', LetterSendView.as_view(), name='letter-send'),
    path('letters/inbox/', LetterInboxView.as_view(), name='letter-inbox'),
    path('letters/<uuid:letter_id>/read/', LetterMarkReadView.as_view(), name='letter-read'),
]