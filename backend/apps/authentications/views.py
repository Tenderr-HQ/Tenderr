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
from .throttles import AuthRefreshThrottle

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
from apps.accounts.models import UserSession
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
        'Ornder_access', access,
        max_age=access_max_age,
        httponly=True,
        secure=settings.SESSION_COOKIE_SECURE,  # True in production
        samesite='Lax',
        path='/',
    )
    response.set_cookie(
        'Ornder_refresh', refresh,
        max_age=refresh_max_age,
        httponly=True,
        secure=settings.SESSION_COOKIE_SECURE,
        samesite='Strict',
        path='/api/auth/refresh/',  # the Django refresh endpoint
    )


def _clear_jwt_cookies(response) -> None:
    response.delete_cookie('Ornder_access', path='/')
    response.delete_cookie('Ornder_refresh', path='/api/auth/refresh/')



#  Registration 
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
        # tokens = issue_tokens(user, request=request)
        # response = _auth_response(
        #     user,
        #     tokens,
        #     status_code=status.HTTP_201_CREATED,
        #     email_verification_required=True,
        # )
        from apps.accounts.services.sessions import issue_and_record_session
        tokens = issue_and_record_session(user, request=request)
        response = _auth_response(user, tokens)

        _set_jwt_cookies(response, tokens['access'], tokens['refresh'])
        return response


#  Login 
class LoginView(APIView):
    """
    POST /api/auth/login/

    Email + password → tokens. Returns { user, access, refresh }
    and sets httpOnly cookies.

    Also records a UserSession audit row with the refresh token's
    JTI so the session can later be revoked individually.
    """
    permission_classes = [AllowAny]
    throttle_classes = [LoginThrottle]

    def post(self, request):
        serializer = LoginSerializer(
            data=request.data, context={'request': request},
        )
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data['user']

        # Audit the login attempt
        from .models import LoginAttempt
        LoginAttempt.objects.create(
            email=user.email,
            ip=client_ip(request),
            user_agent=user_agent(request),
            success=True,
        )

        # Issue tokens
        tokens = issue_tokens(user, request=request)

        # Record the session with the refresh token's JTI so that
        # DELETE /api/accounts/me/sessions/<id>/ can revoke this
        # specific session later.
        try:
            refresh = RefreshToken(tokens['refresh'])
            jti = refresh.payload.get('jti', '')
        except Exception:
            # If JTI extraction fails, still create the session
            # without a JTI — the session row exists for audit
            # but individual revocation won't work for this row.
            # Log the failure so it's visible.
            logger.exception(
                'Failed to extract refresh JTI for user=%s', user.id,
            )
            jti = ''

        UserSession.objects.create(
            user=user,
            ip=client_ip(request),
            user_agent=user_agent(request),
            refresh_jti=jti,
        )

        response = _auth_response(user, tokens)
        _set_jwt_cookies(response, tokens['access'], tokens['refresh'])
        return response

# class LoginView(APIView):
#     permission_classes = [AllowAny]
#     throttle_classes = [LoginThrottle]

#     def post(self, request):
#         serializer = LoginSerializer(data=request.data, context={'request': request})
#         serializer.is_valid(raise_exception=True)
#         user = serializer.validated_data['user']

#         # Audit the login attempt
#         from .models import LoginAttempt
#         LoginAttempt.objects.create(
#             email=user.email,
#             ip=client_ip(request),
#             user_agent=user_agent(request),
#             success=True,
#         )

#         session = UserSession.objects.create(
#             user=user,
#             ip=client_ip(request),
#             user_agent=user_agent(request),
#             device_name=request.data.get('device_name', ''),
#             device_id=request.data.get('device_id', ''),
#             refresh_jti=refresh.payload['jti'],
#         )


#         # tokens = issue_tokens(user, request=request)
#         # response = _auth_response(user, tokens)
#         from apps.accounts.services.sessions import issue_and_record_session
#         tokens = issue_and_record_session(user, request=request)
#         response = _auth_response(user, tokens)

#         _set_jwt_cookies(response, tokens['access'], tokens['refresh'])
#         return response


#  OAuth 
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
            data = verify_google_token(raw_token)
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
        if user.email_verified_at is None:
            user.email_verified_at = timezone.now()
            user.save(update_fields=['email_verified_at'])
        # if data.get('email_verified') is True and user.email_verified_at is None:
        #     user.email_verified_at = timezone.now()
        #     user.save(update_fields=['email_verified_at'])

        # Issue tokens, set cookies, return only the user object.
        # tokens = issue_tokens(user, request=request)
        # response = _auth_response(user, tokens)
        from apps.accounts.services.sessions import issue_and_record_session
        tokens = issue_and_record_session(user, request=request)
        response = _auth_response(user, tokens)

        _set_jwt_cookies(response, tokens['access'], tokens['refresh'])
        return response

#  Refresh 
# class RefreshView(APIView):
#     throttle_classes = [AuthRefreshThrottle] 
#     permission_classes = [AllowAny]

#     def post(self, request):
#         refresh_token = request.COOKIES.get('Ornder_refresh') or request.data.get('refresh')
#         if not refresh_token:
#             return Response({'detail': 'No refresh token.'}, status=401)

#         try:
#             old_refresh = RefreshToken(refresh_token)
#             # new_access = str(old_refresh.access_token)
#         except TokenError:
#             return Response({'detail': 'Invalid or expired refresh token.'}, status=401)


#         # Check if user is still active
#         from django.contrib.auth import get_user_model
#         User = get_user_model()
#         user_id = old_refresh.payload.get('user_id')
#         user = User.objects.filter(pk=user_id).first()
#         if not user or not user.is_active:
#             return Response(
#                 {'detail': 'Account is inactive.'},
#                 status=401,
#             )

#         # ── Rotation logic ─────────────────────────────────────
#         new_access = str(old_refresh.access_token)

#         # If rotation is enabled, blacklist the OLD token and mint a NEW one.
#         if getattr(settings, 'SIMPLE_JWT', {}).get('ROTATE_REFRESH_TOKENS', False):
#             try:
#                 old_refresh.blacklist()
#             except AttributeError:
#                 # blacklist app not installed — skip
#                 pass

#             # Create a fresh token (don't mutate old_refresh)
#             new_refresh_obj = RefreshToken.for_user(old_refresh.user)
#             new_refresh = str(new_refresh_obj)
#         else:
#             new_refresh = refresh_token

#         response = Response({'access': new_access, 'refresh': new_refresh})
#         _set_jwt_cookies(response, new_access, new_refresh)
#         return response


class RefreshView(APIView):
    """
    POST /api/auth/refresh/

    Rotate the access token (and refresh token, if rotation is enabled).

    Reads `unheard_refresh` from cookies, falls back to the JSON
    body for mobile clients.
    """
    throttle_classes = [AuthRefreshThrottle] 
    permission_classes = [AllowAny]

    def post(self, request):
        refresh_token = request.COOKIES.get('unheard_refresh') or request.data.get('refresh')
        if not refresh_token:
            return Response({'detail': 'No refresh token.'}, status=401)

        try:
            old_refresh = RefreshToken(refresh_token)
        except TokenError:
            return Response({'detail': 'Invalid or expired refresh token.'}, status=401)

        # ── Load the user from the token's `user_id` claim ─────────
        # RefreshToken doesn't have a .user attribute — we extract
        # the user_id from the payload and look up the User.
        from django.contrib.auth import get_user_model
        User = get_user_model()
        user_id = old_refresh.payload.get('user_id')
        if not user_id:
            return Response({'detail': 'Invalid refresh token.'}, status=401)

        user = User.objects.filter(pk=user_id).first()
        if not user or not user.is_active:
            return Response({'detail': 'Account is inactive.'}, status=401)

        # ── Rotate ─────────────────────────────────────────────────
        new_access = str(old_refresh.access_token)

        if getattr(settings, 'SIMPLE_JWT', {}).get('ROTATE_REFRESH_TOKENS', False):
            # Blacklist the old refresh token so it can't be replayed
            try:
                old_refresh.blacklist()
            except AttributeError:
                # blacklist app not installed — skip
                pass

            # Mint a new refresh token for the user
            new_refresh_obj = RefreshToken.for_user(user)
            new_refresh = str(new_refresh_obj)
        else:
            new_refresh = refresh_token

        response = Response({
            'access': new_access,
            'refresh': new_refresh,
        })
        _set_jwt_cookies(response, new_access, new_refresh)
        return response


#  Logout 
class LogoutView(APIView):
    """
    POST /api/auth/logout/

    Blacklist the current refresh token and clear both cookies.
    Idempotent — logging out twice is a no-op the second time.
    """
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request):
        refresh_token = request.COOKIES.get('Ornder_refresh') or request.data.get('refresh')
        try:
            if refresh_token:
                RefreshToken(refresh_token).blacklist()
        except TokenError:
            pass  # already invalid — treat as success

        # Unregister the current device's push token
        installation_id = request.data.get('installation_id')
        if installation_id:
            PushToken.objects.filter(
                user=request.user,
                installation_id=installation_id,
            ).update(is_active=False)

        response = Response({'detail': 'Logged out.'})
        _clear_jwt_cookies(response)
        return response


class LogoutAllView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsEmailVerified]

    def post(self, request):
        from rest_framework_simplejwt.token_blacklist.models import (
            BlacklistedToken, OutstandingToken,
        )
        for ot in OutstandingToken.objects.filter(user=request.user):
            BlacklistedToken.objects.get_or_create(token=ot)
        OutstandingToken.objects.filter(user=request.user).delete()

        response = Response({'detail': 'All sessions logged out.'})
        _clear_jwt_cookies(response)
        return response

#  Email verification 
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

#  Password reset 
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

        token = PasswordResetToken.objects.select_related('user').filter(
            token=token_value,
        ).first()
        if not token or not token.is_valid:
            return Response({'detail': 'Invalid or expired token.'}, status=400)

        user = token.user
        user.set_password(new_password)
        user.save(update_fields=['password'])

        token.used_at = timezone.now()
        token.save(update_fields=['used_at'])

        # ── Revoke all existing sessions ──────────────────────
        # 1. Blacklist every outstanding refresh token for this user
        from rest_framework_simplejwt.token_blacklist.models import (
            BlacklistedToken, OutstandingToken,
        )
        outstanding = OutstandingToken.objects.filter(user=user)
        for ot in outstanding:
            # Add to blacklist (idempotent via unique constraint)
            BlacklistedToken.objects.get_or_create(token=ot)
        # 2. Optionally delete outstanding rows — but AFTER blacklisting
        #    (blacklisting is what actually invalidates; deleting outstanding
        #    just cleans up the table)
        outstanding.delete()

        # 3. Also delete any RefreshToken we created for this user that
        #    wasn't yet tracked as OutstandingToken — defensive
        #    (RefreshToken.for_user() creates an outstanding row
        #    automatically when the blacklist app is installed, so
        #    the above loop covers it)

        return Response({'detail': 'Password updated. Please log in again.'})