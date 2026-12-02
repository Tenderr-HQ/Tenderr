"""
Custom managers and querysets for the accounts app.

The UserManager combines two responsibilities:
  1. Factory helpers (create_user, create_superuser) from
     BaseUserManager.
  2. Every queryset method from UserQuerySet (public, active,
     searchable) exposed as manager methods via
     `.from_queryset()`.

Without `.from_queryset()`, code like `User.objects.public()`
fails with AttributeError — the method only exists on querysets,
not managers.
"""

from django.contrib.auth.models import BaseUserManager
from django.db import models

class UserQuerySet(models.QuerySet):
    """
    Queryset helpers for User. Every public method here becomes
    available on `User.objects` via UserManager's `.from_queryset()`.
    """

    def active(self):
        """Users whose accounts haven't been deactivated."""
        return self.filter(is_active=True)

    def public(self):
        """
        Users who can appear in public listings.

        A "public" user has:
          - an active account
          - a non-private profile

        Used by search, Explore suggestions, and any endpoint that
        surfaces user discovery. /me/ and admin bypass this.
        """
        return self.active().filter(is_profile_private=False)

    def searchable(self):
        """Alias for `public()` — kept for readability at call sites."""
        return self.public()

class UserManager(BaseUserManager.from_queryset(UserQuerySet)):
    """
    Combines BaseUserManager (create_user/create_superuser) with
    UserQuerySet (public/active/searchable).
    """
    use_in_migrations = True

    def _create_user(self, email, username, password, **extra):
        if not email:
            raise ValueError('Email is required.')
        if not username:
            raise ValueError('Username is required.')
        email = self.normalize_email(email).lower().strip()
        user = self.model(email=email, username=username.strip(), **extra)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_user(self, email, username, password=None, **extra):
        extra.setdefault('is_staff', False)
        extra.setdefault('is_superuser', False)
        return self._create_user(email, username, password, **extra)

    def create_superuser(self, email, username, password=None, **extra):
        extra.setdefault('is_staff', True)
        extra.setdefault('is_superuser', True)
        extra.setdefault('is_active', True)
        if extra.get('is_staff') is not True:
            raise ValueError('Superuser must have is_staff=True.')
        if extra.get('is_superuser') is not True:
            raise ValueError('Superuser must have is_superuser=True.')
        return self._create_user(email, username, password, **extra)

    def get_by_natural_key(self, username):
        return self.get(email__iexact=username)
