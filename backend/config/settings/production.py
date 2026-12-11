"""
Production settings.

Loaded by wsgi.py / asgi.py on deploy. Fails fast if required
secrets are missing — the app will NOT boot with placeholders.

Deploy command reference:
    DJANGO_SETTINGS_MODULE=config.settings.production gunicorn config.wsgi:application
"""
from .base import *  # noqa: F401,F403
from .base import _get_env, _get_bool, _get_int, _get_list


# HARD SAFETY ASSERTIONS

# Refuse to boot with DEBUG=True. This one line has prevented
# more breaches than every firewall combined.
DEBUG = False
assert DEBUG is False, 'Production must never run with DEBUG=True.'

# Fail fast if the secret key is missing. base.py already requires
# it, but this makes the intent explicit for anyone reading this file.
assert SECRET_KEY and SECRET_KEY != 'dev-only-insecure-secret-key-do-not-use-in-production', \
    'DJANGO_SECRET_KEY must be a real production secret.'

assert ALLOWED_HOSTS, 'DJANGO_ALLOWED_HOSTS must be set in production.'

assert CORS_ALLOWED_ORIGINS, \
    'CORS_ALLOWED_ORIGINS must be set in production (otherwise the frontend cannot reach the API).'


# SSL / HSTS / COOKIES

SECURE_SSL_REDIRECT = _get_bool('SECURE_SSL_REDIRECT', default=True)
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = 'Lax'

SECURE_HSTS_SECONDS = _get_int('SECURE_HSTS_SECONDS', default=31536000)  # 1 year
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = 'same-origin'
X_FRAME_OPTIONS = 'DENY'


# PROXY AWARENESS (Render / Railway / Heroku / Fly / Cloudflare)

USE_X_FORWARDED_HOST = True
USE_X_FORWARDED_PORT = True
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')



# In production, Redis URLs MUST be set — no localhost fallback.
CELERY_BROKER_URL = _get_env('REDIS_URL', required=True)
CELERY_RESULT_BACKEND = CELERY_BROKER_URL

CHANNEL_LAYERS = {
    'default': {
        'BACKEND': 'channels_redis.core.RedisChannelLayer',
        'CONFIG': {
            'hosts': [_get_env('REDIS_CHANNELS_URL', required=True)],
        },
    },
}

CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.redis.RedisCache',
        'LOCATION': _get_env('REDIS_CACHE_URL', required=True),
    },
}


# EMAIL — Resend (via django-anymail)
# We use the Resend API backend instead of SMTP because:
#   - Faster (HTTP vs SMTP handshake)
#   - Native support for Resend's tracking webhooks
#   - No need to manage SMTP ports/TLS

EMAIL_BACKEND = "anymail.backends.resend.EmailBackend"

ANYMAIL = {
    "RESEND_API_KEY": _get_env('RESEND_API_KEY', required=True),
}

# Default sender — must be on a domain you verified in Resend.
# Example: no-reply@yourdomain.com
DEFAULT_FROM_EMAIL = _get_env(
    'DEFAULT_FROM_EMAIL',
    default='no-reply@update.ornder.com', 
)

SERVER_EMAIL = DEFAULT_FROM_EMAIL

ADMINS = [('Admin', _get_env('ADMIN_EMAIL', default='admin@update.ornder.com'))]

assert EMAIL_SERVICE_SECRET, 'EMAIL_SERVICE_SECRET must be set in production.'

# EMAIL — real SMTP

# EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'
# EMAIL_HOST = _get_env('EMAIL_HOST', required=True)
# EMAIL_PORT = _get_int('EMAIL_PORT', default=587)
# EMAIL_USE_TLS = _get_bool('EMAIL_USE_TLS', default=True)
# EMAIL_HOST_USER = _get_env('EMAIL_HOST_USER', required=True)
# EMAIL_HOST_PASSWORD = _get_env('EMAIL_HOST_PASSWORD', required=True)
# EMAIL_TIMEOUT = _get_int('EMAIL_TIMEOUT', default=10)


# STATIC & MEDIA — S3 (or Cloudinary)

# Static files: served from the same box via staticfiles storage.
# If you later add whitenoise or a CDN, swap the backend here.
STORAGES['staticfiles'] = {  # noqa: F405
    'BACKEND': 'whitenoise.storage.CompressedManifestStaticFilesStorage',
}

# Media files (avatars, community posts, videos): S3 by default.
STORAGE_BACKEND = _get_env(
    'STORAGE_BACKEND',
    default='django.core.files.storage.FileSystemStorage',
)
STORAGES['default'] = {'BACKEND': STORAGE_BACKEND}  # noqa: F405

if STORAGE_BACKEND.endswith('S3Boto3Storage'):
    AWS_ACCESS_KEY_ID = _get_env('AWS_ACCESS_KEY_ID', required=True)
    AWS_SECRET_ACCESS_KEY = _get_env('AWS_SECRET_ACCESS_KEY', required=True)
    AWS_STORAGE_BUCKET_NAME = _get_env('AWS_STORAGE_BUCKET_NAME', required=True)
    AWS_S3_REGION_NAME = _get_env('AWS_S3_REGION_NAME', default='eu-west-1')
    AWS_S3_CUSTOM_DOMAIN = _get_env('AWS_S3_CUSTOM_DOMAIN', default='')
    AWS_S3_OBJECT_PARAMETERS = {'CacheControl': 'max-age=86400'}
    AWS_QUERYSTRING_AUTH = False
    AWS_DEFAULT_ACL = None

elif STORAGE_BACKEND.startswith('cloudinary'):
    # Cloudinary option — requires `cloudinary` + `django-cloudinary-storage`
    import cloudinary  # noqa: F401
    cloudinary.config(
        cloud_name=_get_env('CLOUDINARY_CLOUD_NAME', required=True),
        api_key=_get_env('CLOUDINARY_API_KEY', required=True),
        api_secret=_get_env('CLOUDINARY_API_SECRET', required=True),
    )


WHITENOISE_MAX_AGE = 31536000          # 1 year for hashed assets
WHITENOISE_USE_FINDERS = False         # never use finders in prod (slower)
WHITENOISE_AUTOREFRESH = False         # don't watch for file changes in prod
WHITENOISE_MANIFEST_STRICT = True      # fail loudly if a referenced file is missing

# PASSWORD HASHERS — Argon2 (stronger than default PBKDF2)
# Requires `argon2-cffi` in requirements.txt.
# Falls back to PBKDF2 if Argon2 isn't installed.
try:
    import argon2  # noqa: F401
    PASSWORD_HASHERS = [
        'django.contrib.auth.hashers.Argon2PasswordHasher',
        'django.contrib.auth.hashers.PBKDF2PasswordHasher',
        'django.contrib.auth.hashers.PBKDF2SHA1PasswordHasher',
        'django.contrib.auth.hashers.BCryptSHA256PasswordHasher',
    ]
except ImportError:
    pass  # keep base.py defaults


# SENTRY (optional — set SENTRY_DSN to enable)

SENTRY_DSN = _get_env('SENTRY_DSN', default='')
if SENTRY_DSN:
    try:
        import sentry_sdk
        from sentry_sdk.integrations.django import DjangoIntegration
        from sentry_sdk.integrations.celery import CeleryIntegration

        sentry_sdk.init(
            dsn=SENTRY_DSN,
            integrations=[DjangoIntegration(), CeleryIntegration()],
            traces_sample_rate=0.1,
            send_default_pii=False,
            environment='production',
        )
    except ImportError:
        pass  # sentry_sdk not installed — skip silently


# LOGGING — production
# Keep console logging so container aggregators (Loki, Datadog,
# CloudWatch) can scrape stdout. Add file handlers only if you're
# deploying to a bare-metal server.
LOG_LEVEL = _get_env('LOG_LEVEL', default='INFO')

LOGGING['root']['level'] = LOG_LEVEL  # noqa: F405
LOGGING['loggers']['django']['level'] = LOG_LEVEL  # noqa: F405
LOGGING['loggers']['apps']['level'] = LOG_LEVEL  # noqa: F405