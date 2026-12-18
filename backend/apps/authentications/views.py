import logging
from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework import generics, permissions, status
from apps.authentications.permissions import IsEmailVerified
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from django.conf import settings 

from .models import EmailVerificationToken, OAuthAccount, PasswordResetToken
from .serializers import (
    EmailVerificationSerializer,
    LoginSerializer,
    OAuthSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    RegisterSerializer,
)
from apps.notifications.services.email import (
    send_password_reset_email,
    send_verification_email,
    send_welcome_email,
)
from .services.apple import verify_apple_token
from .services.google import verify_google_token
from .services.tokens import issue_tokens
from .throttles import LoginThrottle, OAuthThrottle, PasswordResetThrottle, RegisterThrottle
from .utils import (
    client_ip,
    email_verification_expiry,
    generate_token,
    password_reset_expiry,
    user_agent,
)

logger = logging.getLogger(__name__)
User = get_user_model()

def _auth_response(user, tokens, *, status_code=status.HTTP_200_OK, **extra):
    """
    Build the response body every auth endpoint returns.

    The contract is:
      { "user": {...}, "access": "...", "refresh": "...", ...extra }

    The Vercel proxy reads `access` and `refresh`, sets them as
    httpOnly cookies on the frontend origin, and strips them from
    the body before returning to the browser.

    A single helper guarantees the shape can't drift between
    login / register / oauth / refresh.
    """
    body = {
        'user': tokens['user'],
        'access': tokens['access'],
        'refresh': tokens['refresh'],
        **extra,
    }
    return Response(body, status=status_code)

def _set_jwt_cookies(response, access: str, refresh: str) -> None:
    """
    Attach access + refresh JWT cookies to a Django response.

    Access token: 30 min, path=/, SameSite=Lax
    Refresh token: 14 days, path=/api/auth/refresh, SameSite=Strict

    Both are httpOnly (JS can't read them), Secure (HTTPS only),
    and same-site-scoped as described above.
    """
    access_max_age = 30 * 60
    refresh_max_age = 14 * 24 * 60 * 60

    response.set_cookie(
        'tenderr_access', access,
        max_age=access_max_age,
        httponly=True,
        secure=settings.SESSION_COOKIE_SECURE,  # True in production
        samesite='Lax',
        path='/',
    )
    response.set_cookie(
        'tenderr_refresh', refresh,
        max_age=refresh_max_age,
        httponly=True,
        secure=settings.SESSION_COOKIE_SECURE,
        samesite='Strict',
        path='/api/auth/refresh/',  # the Django refresh endpoint
    )


def _clear_jwt_cookies(response) -> None:
    response.delete_cookie('unheard_access', path='/')
    response.delete_cookie('unheard_refresh', path='/api/auth/refresh/')



# ---------- Registration ----------
class RegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [RegisterThrottle]

    @transaction.atomic
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        # Create verification token and dispatch email
        token_value = generate_token()
        EmailVerificationToken.objects.create(
            user=user,
            token=token_value,
            expires_at=email_verification_expiry(),
        )
        try:
            send_verification_email(user, token_value)
            send_welcome_email(user)
        except Exception:
            logger.exception('Failed to send signup emails for user=%s', user.id)

        # Issue tokens, set cookies, return ONLY the user object.
        tokens = issue_tokens(user, request=request)
        response = _auth_response(
            user,
            tokens,
            status_code=status.HTTP_201_CREATED,
            email_verification_required=True,
        )
        _set_jwt_cookies(response, tokens['access'], tokens['refresh'])
        return response


# ---------- Login ----------
class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [LoginThrottle]

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data['user']

        from .models import LoginAttempt
        LoginAttempt.objects.create(
            email=user.email,
            ip=client_ip(request),
            user_agent=user_agent(request),
            success=True,
        )

        tokens = issue_tokens(user, request=request)
        response = _auth_response(user, tokens)
        _set_jwt_cookies(response, tokens['access'], tokens['refresh'])
        return response


# ---------- OAuth ----------
class OAuthLoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [OAuthThrottle]

    @transaction.atomic
    def post(self, request):
        serializer = OAuthSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        provider = serializer.validated_data['provider']
        raw_token = serializer.validated_data['id_token']
        client_id = serializer.validated_data.get('client_id') or None

        # Step 1: verify the id_token against the provider's public keys.
        if provider == 'google':
            data = verify_google_token(raw_token, audience=client_id)
        elif provider == 'apple':
            data = verify_apple_token(raw_token)
        else:
            return Response({'detail': 'Unsupported provider.'}, status=400)

        # Step 2: figure out which user this token belongs to.
        # Three cases:
        #   (a) we've seen this provider UID before → reuse the linked user
        #   (b) a user with this email already exists → link OAuth to them
        #   (c) brand new email → create a fresh user
        link = OAuthAccount.objects.select_related('user').filter(
            provider=provider, provider_uid=data['uid']
        ).first()

        if link:
            # (a) Returning OAuth user. Just log them in.
            user = link.user
            link.touch_login()
        else:
            # (b) or (c): find or create the user by email.
            user = User.objects.filter(email=data['email']).first()
            if not user:
                # (c) Brand new user. Pick a unique username from the
                # email prefix, then create the account.
                base = (data['email'] or 'user').split('@')[0]
                candidate = base
                i = 1
                while User.objects.filter(username=candidate).exists():
                    candidate = f'{base}{i}'
                    i += 1
                full_name = data.get('name') or candidate
                first, *rest = full_name.split(' ', 1)
                user = User.objects.create_user(
                    email=data['email'],
                    username=candidate,
                    password=None,
                    first_name=first,
                    last_name=rest[0] if rest else '',
                    display_name=full_name,
                )
                user.set_unusable_password()
                user.save(update_fields=['password'])

            # Link the OAuth identity to the user.
            OAuthAccount.objects.create(
                user=user,
                provider=provider,
                provider_uid=data['uid'],
                provider_email=data['email'],
                raw_data=data.get('raw', {}),
                last_login_at=timezone.now(),
            )

        # Step 3: Google and Apple have already verified this email
        # before issuing the id_token. Mark the user as verified so
        # they're not gated by the /verify-email flow.
        #
        # Note: this runs for BOTH new users and pre-existing users
        # who signed up via email/password and are now logging in
        # with OAuth for the first time. That's intentional — if the
        # provider says the email is verified, it's verified.
        # if user.email_verified_at is None:
        #     user.email_verified_at = timezone.now()
        #     user.save(update_fields=['email_verified_at'])
        if data.get('email_verified') is True and user.email_verified_at is None:
            user.email_verified_at = timezone.now()
            user.save(update_fields=['email_verified_at'])

        # Issue tokens, set cookies, return only the user object.
        tokens = issue_tokens(user, request=request)
        response = _auth_response(user, tokens)
        _set_jwt_cookies(response, tokens['access'], tokens['refresh'])
        return response

# ---------- Refresh ----------
class RefreshView(APIView):
    """
    POST /api/auth/refresh/

    Rotate the access token (and refresh token, if rotation is
    enabled) using the httpOnly refresh cookie.

    Reads `tenderr_refresh` from cookies, falls back to the JSON
    body for mobile clients.
    """
    permission_classes = [AllowAny]

    def post(self, request):
        refresh_token = request.COOKIES.get('unheard_refresh') or request.data.get('refresh')
        if not refresh_token:
            return Response({'detail': 'No refresh token.'}, status=401)

        try:
            old_refresh = RefreshToken(refresh_token)
            # Accessing .access_token also verifies the refresh token
            # hasn't been blacklisted.
            new_access = str(old_refresh.access_token)

            # Rotate only if settings say so
            if getattr(settings, 'SIMPLE_JWT', {}).get('ROTATE_REFRESH_TOKENS', False):
                old_refresh.set_jti()
                old_refresh.set_exp()
                old_refresh.set_iat()
                new_refresh = str(old_refresh)

                # Blacklist the previous one so it can't be replayed
                if getattr(settings, 'SIMPLE_JWT', {}).get('BLACKLIST_AFTER_ROTATION', False):
                    try:
                        old_refresh.blacklist()
                    except AttributeError:
                        pass  # blacklist app not installed
            else:
                new_refresh = refresh_token

        except TokenError:
            return Response({'detail': 'Invalid or expired refresh token.'}, status=401)

        # Refresh response carries only tokens — no `user` because the
        # proxy doesn't need it (the caller reads the user separately
        # via /api/accounts/me/).
        response = Response({
            'access': new_access,
            'refresh': new_refresh,
        })
        _set_jwt_cookies(response, new_access, new_refresh)
        return response


# ---------- Logout ----------
class LogoutView(APIView):
    """
    POST /api/auth/logout/

    Blacklist the current refresh token and clear both cookies.
    Idempotent — logging out twice is a no-op the second time.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request):
        refresh_token = request.COOKIES.get('unheard_refresh') or request.data.get('refresh')
        try:
            if refresh_token:
                RefreshToken(refresh_token).blacklist()
        except TokenError:
            pass  # already invalid — treat as success

        response = Response({'detail': 'Logged out.'})
        _clear_jwt_cookies(response)
        return response


class LogoutAllView(APIView):
    """POST /api/auth/logout-all/ — invalidate all refresh tokens for the current user."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        from rest_framework_simplejwt.token_blacklist.models import OutstandingToken
        OutstandingToken.objects.filter(user=request.user).delete()
        return Response({'detail': 'All sessions logged out.'})


# ---------- Email verification ----------
class EmailVerificationView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = EmailVerificationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        token_value = serializer.validated_data['token']

        token = EmailVerificationToken.objects.filter(token=token_value).first()
        if not token or not token.is_valid:
            return Response({'detail': 'Invalid or expired token.'}, status=400)

        token.used_at = timezone.now()
        token.save(update_fields=['used_at'])

        user = token.user
        if user.email_verified_at is None:
            user.email_verified_at = timezone.now()
            user.save(update_fields=['email_verified_at'])

        return Response({'detail': 'Email verified.'})


class ResendEmailVerificationView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [PasswordResetThrottle]

    def post(self, request):
        if request.user.email_verified_at is not None:
            return Response({'detail': 'Already verified.'})

        # Invalidate any unused tokens for this user, then create a fresh one.
        EmailVerificationToken.objects.filter(
            user=request.user, used_at__isnull=True,
        ).delete()

        token_value = generate_token()
        EmailVerificationToken.objects.create(
            user=request.user,
            token=token_value,
            expires_at=email_verification_expiry(),
        )
        send_verification_email(request.user, token_value)
        return Response(status=204)

# ---------- Password reset ----------
class PasswordResetRequestView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [PasswordResetThrottle]

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email'].lower().strip()

        user = User.objects.filter(email=email, is_active=True).first()
        # Return 200 regardless, to prevent email enumeration
        if user:
            token_value = generate_token()
            PasswordResetToken.objects.create(
                user=user,
                token=token_value,
                expires_at=password_reset_expiry(),
                requested_ip=client_ip(request),
            )
            try:
                send_password_reset_email(user, token_value)
            except Exception:
                logger.exception('Failed to send password reset email for user=%s', user.id)

        return Response({'detail': 'If that email exists, a reset link has been sent.'})


class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]

    @transaction.atomic
    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        token_value = serializer.validated_data['token']
        new_password = serializer.validated_data['new_password']

        token = PasswordResetToken.objects.select_related('user').filter(token=token_value).first()
        if not token or not token.is_valid:
            return Response({'detail': 'Invalid or expired token.'}, status=400)

        user = token.user
        user.set_password(new_password)
        user.save(update_fields=['password'])

        token.used_at = timezone.now()
        token.save(update_fields=['used_at'])

        # Invalidate all outstanding tokens for security
        RefreshToken.for_user(user)  # ensures blacklist app sees new state
        from rest_framework_simplejwt.token_blacklist.models import OutstandingToken
        OutstandingToken.objects.filter(user=user).delete()

        return Response({'detail': 'Password updated. Please log in again.'})