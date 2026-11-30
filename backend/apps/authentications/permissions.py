from rest_framework.permissions import BasePermission


class IsProviderAvailable(BasePermission):
    """Abstraction for future feature flags (e.g. Apple sign-in toggle)."""

    def has_permission(self, request, view):
        return True

class IsEmailVerified(BasePermission):
    """
    Rejects any request from a user whose email has not been verified.

    Used on every "write" endpoint:
      - posts create / comment / react / save / letter
      - communities join / post / discussion / message
      - reports
      - settings writes
      - account/profile writes
    Not used on read endpoints or on the verification flow itself.
    """
    message = 'Please verify your email address to continue.'

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.email_verified_at is not None
        )
