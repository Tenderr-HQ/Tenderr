class HealthCheckView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        # Check DB
        from django.db import connection
        try:
            with connection.cursor() as cursor:
                cursor.execute('SELECT 1')
            db_ok = True
        except Exception:
            db_ok = False

        # Check Redis
        from django.core.cache import cache
        try:
            cache.set('health_check', 'ok', 10)
            redis_ok = cache.get('health_check') == 'ok'
        except Exception:
            redis_ok = False

        status_code = 200 if (db_ok and redis_ok) else 503
        return Response({
            'status': 'ok' if status_ok else 'degraded',
            'database': 'ok' if db_ok else 'error',
            'redis': 'ok' if redis_ok else 'error',
        }, status=status_code)