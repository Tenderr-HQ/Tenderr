"""
Admin registration for the communities app.

The admin is where your team creates communities, adds admins,
and triages discussions. Filters, search, and read-only fields
are chosen to make that fast.
"""
from django.contrib import admin
from django.utils import timezone
from django.utils.html import format_html

from .models import (
    Community,
    CommunityMembership,
    CommunityPost,
    Discussion,
    DiscussionMessage,
    CommunityPostComment,
    CommunityWarning,
)


@admin.register(Community)
class CommunityAdmin(admin.ModelAdmin):
    list_display = (
        'name', 'slug', 'is_official', 'member_count', 
        'admin_count', 'moderator_count', 'post_count',
        'has_socials', 'created_at',
    )
    list_filter = ('is_official',)
    search_fields = ('name', 'slug', 'description')
    prepopulated_fields = {'slug': ('name',)}
    filter_horizontal = ('admins', 'moderators')
    readonly_fields = ('id', 'created_at', 'updated_at')

    fieldsets = (
        ('Identity', {
            'fields': ('id', 'name', 'slug', 'description', 'banner', 'icon'),
        }),
        ('External presence', {
            'fields': (
                'website_url', 'twitter_url', 'instagram_url',
                'linkedin_url', 'discord_url',
            ),
        }),
        ('Roles', {
            'fields': ('admins', 'moderators'),
        }),
        ('Flags', {
            'fields': ('is_official',),
        }),
        ('Audit', {
            'fields': ('created_at', 'updated_at'),
        }),
    )

    def admin_count(self, obj):
        n = obj.admins.count()
        max_ = Community.MAX_ADMINS
        color = '#b00020' if n >= max_ else '#2f7d32'
        return format_html(
            '<span style="color:{};">{}/{}</span>', color, n, max_,
        )
    admin_count.short_description = 'Admins'

    def moderator_count(self, obj):
        n = obj.moderators.count()
        max_ = Community.MAX_MODERATORS
        color = '#b00020' if n >= max_ else '#2f7d32'
        return format_html(
            '<span style="color:{};">{}/{}</span>', color, n, max_,
        )
    moderator_count.short_description = 'Moderators'

    def member_count(self, obj):
        return obj.memberships.count()

    def post_count(self, obj):
        return obj.posts.count()

    def has_socials(self, obj):
        socials = [obj.twitter_url, obj.instagram_url, obj.linkedin_url,
                   obj.discord_url, obj.website_url]
        return sum(1 for s in socials if s)
    has_socials.short_description = 'Socials'


@admin.register(CommunityMembership)
class CommunityMembershipAdmin(admin.ModelAdmin):
    list_display = (
        'user', 'community','role', 'is_suspended',
        'suspended_until', 'warning_count', 'joined_at'
    )
    list_filter = ('role', 'is_suspended', 'community', 'source')
    search_fields = ('user__username', 'user__email', 'community__name')
    autocomplete_fields = ('user', 'community')
    date_hierarchy = 'joined_at'
    readonly_fields = ('id', 'joined_at')

    def warning_count(self, obj):
        return obj.warnings.count()

@admin.register(CommunityPost)
class CommunityPostAdmin(admin.ModelAdmin):
    list_display = (
        'short_id', 'title_or_preview', 'community', 'author_link',
        'kind', 'status_badge', 'is_pinned', 'is_archived',
        'is_admin_post', 'created_at',
    )
    list_filter = (
        'kind', 'status', 'is_pinned', 'is_archived',
        'is_admin_post', 'community',
    )
    search_fields = ('title', 'content', 'author__username', 'community__name')
    autocomplete_fields = ('author', 'community')
    readonly_fields = ('id', 'created_at', 'updated_at', 'moderated_by', 'moderated_at',)
    date_hierarchy = 'created_at'
    actions = ['approve_selected', 'reject_selected']

    fieldsets = (
        ('Post', {
            'fields': (
                'id', 'community', 'author', 'kind', 'title', 'content',
                'media', 'media_type',
            ),
        }),
        ('Visibility', {
            'fields': ('is_admin_post', 'is_pinned', 'is_archived', 'is_anonymous'),
        }),
        ('Moderation', {
            'fields': ('status', 'rejection_reason', 'moderated_by', 'moderated_at'),
        }),
        ('Audit', {
            'fields': ('created_at', 'updated_at'),
        }),
    )

    def short_id(self, obj):
        return str(obj.id)[:8]

    def title_or_preview(self, obj):
        if obj.title:
            return obj.title[:60]
        return (obj.content or '')[:60]

    def author_link(self, obj):
        from django.urls import reverse
        url = reverse('admin:accounts_user_change', args=[obj.author_id])
        return format_html('<a href="{}">{}</a>', url, obj.author.username)
    author_link.short_description = 'Author'

    def status_badge(self, obj):
        colors = {
            'pending': '#b08900',
            'approved': '#2f7d32',
            'rejected': '#b00020',
        }
        return format_html(
            '<span style="background:{};color:#fff;padding:2px 8px;'
            'border-radius:4px;">{}</span>',
            colors.get(obj.status, '#666'), obj.status,
        )
    status_badge.short_description = 'Status'

    @admin.action(description='Approve selected posts')
    def approve_selected(self, request, queryset):
        updated = queryset.filter(status='pending').update(
            status='approved',
            moderated_by=request.user,
            moderated_at=timezone.now(),
            rejection_reason='',
        )
        self.message_user(request, f'{updated} post(s) approved.')

    @admin.action(description='Reject selected posts')
    def reject_selected(self, request, queryset):
        updated = queryset.filter(status='pending').update(
            status='rejected',
            moderated_by=request.user,
            moderated_at=timezone.now(),
            rejection_reason='Rejected by admin.',
        )
        self.message_user(request, f'{updated} post(s) rejected.')


@admin.register(CommunityPostComment)
class CommunityPostCommentAdmin(admin.ModelAdmin):
    list_display = (
        'short_id', 'post', 'author_link', 'is_anonymous',
        'is_removed', 'created_at',
    )
    list_filter = ('is_anonymous', 'is_removed')
    search_fields = ('content', 'author__username')
    autocomplete_fields = ('post', 'author', 'parent')
    readonly_fields = ('id', 'created_at', 'removed_by', 'removed_reason')
    date_hierarchy = 'created_at'

    def short_id(self, obj):
        return str(obj.id)[:8]

    def author_link(self, obj):
        from django.urls import reverse
        url = reverse('admin:accounts_user_change', args=[obj.author_id])
        return format_html('<a href="{}">{}</a>', url, obj.author.username)
    author_link.short_description = 'Author'


@admin.register(CommunityWarning)
class CommunityWarningAdmin(admin.ModelAdmin):
    list_display = (
        'short_id', 'membership_user', 'community',
        'reason', 'issued_by', 'created_at',
    )
    list_filter = ('membership__community',)
    search_fields = (
        'membership__user__username', 'membership__community__name', 'reason',
    )
    autocomplete_fields = ('membership', 'issued_by')
    readonly_fields = ('id', 'created_at')
    date_hierarchy = 'created_at'

    def short_id(self, obj):
        return str(obj.id)[:8]

    def membership_user(self, obj):
        return obj.membership.user.username
    membership_user.short_description = 'Member'

    def community(self, obj):
        return obj.membership.community.name



@admin.register(Discussion)
class DiscussionAdmin(admin.ModelAdmin):
    list_display = (
        'title', 'community', 'admin', 'status', 'close_at',
        'message_count', 'is_sensitive', 'created_at',
    )
    list_filter = ('status', 'is_sensitive', 'is_archived', 'community')
    search_fields = ('title', 'description', 'community__name', 'admin__username')
    autocomplete_fields = ('admin', 'community')
    readonly_fields = ('id', 'created_at')
    date_hierarchy = 'created_at'

    def message_count(self, obj):
        return obj.messages.count()


@admin.register(DiscussionMessage)
class DiscussionMessageAdmin(admin.ModelAdmin):
    list_display = (
        'short_id', 'discussion', 'author_link', 'is_anonymous',
        'is_removed', 'created_at',
    )
    list_filter = ('is_anonymous', 'is_removed')
    search_fields = ('content', 'author__username', 'discussion__title')
    autocomplete_fields = ('author', 'discussion')
    readonly_fields = ('id', 'created_at')

    def short_id(self, obj):
        return str(obj.id)[:8]

    def author_link(self, obj):
        return format_html(
            '<a href="/admin/accounts/user/{}/change/">{}</a>',
            obj.author_id, obj.author.username,
        )