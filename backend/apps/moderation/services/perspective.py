"""
OpenAI Moderation wrapper (replaces Perspective API).

We keep the module name and the PerspectiveResult shape so that
existing imports in tasks.py and tests don't break. Internally,
this now calls OpenAI's omni-moderation-latest model.

Key differences from Perspective:
  - Free to use (no per-call cost).
  - Uses `flagged` boolean + `category_scores` instead of attributeScores.
  - Returns a broad set of categories; we map the highest-risk ones
    to our existing 'critical' and 'medium' severities.
"""
import logging

from django.conf import settings
from openai import OpenAI

from apps.moderation.constants import (
    OPENAI_TIMEOUT_SECONDS,
    THREAT_THRESHOLD_CRITICAL,
    TOXICITY_THRESHOLD_MEDIUM,
)

logger = logging.getLogger(__name__)


class PerspectiveResult:
    """Kept for backward compatibility with tasks.py."""
    __slots__ = ('severity', 'reason', 'score', 'raw')

    def __init__(self, severity, reason, score, raw):
        self.severity = severity
        self.reason = reason
        self.score = score
        self.raw = raw


def analyze(text: str) -> PerspectiveResult:
    """
    Call OpenAI's moderation endpoint and return a decision.

    Always returns a result. Never raises. If the API is unavailable
    or the key is missing, returns severity=None (approve).
    """
    api_key = getattr(settings, 'OPENAI_API_KEY', '') or ''
    if not api_key:
        logger.warning('OpenAI API key not configured; skipping moderation.')
        return PerspectiveResult(severity=None, reason='', score=None, raw=None)

    client = OpenAI(api_key=api_key)

    try:
        response = client.moderations.create(
            model='omni-moderation-latest',
            input=text,
        )
    except Exception:
        logger.exception('OpenAI moderation call failed; approving by fail-open policy.')
        return PerspectiveResult(severity=None, reason='', score=None, raw=None)

    result = response.results[0]
    scores = result.category_scores

    # Map OpenAI categories to our severity tiers.
    # 'critical' = direct threats or severe harm
    # 'medium'   = high toxicity/harassment
    critical_categories = [
        'violence', 'violence/graphic',
        'hate/threatening', 'harassment/threatening',
        'self-harm/intent', 'self-harm/instructions',
    ]
    medium_categories = [
        'harassment', 'hate', 'self-harm',
    ]

    # Find the highest-risk category that exceeds thresholds.
    # Use the max score across critical categories for the primary
    # severity decision.
    max_critical = max(
        (getattr(scores, cat.replace('/', '_'), 0.0) for cat in critical_categories),
        default=0.0,
    )
    if max_critical > THREAT_THRESHOLD_CRITICAL:
        return PerspectiveResult(
            severity='critical',
            reason=f'OpenAI moderation: high-risk category score {max_critical:.2f}',
            score=max_critical,
            raw=result,
        )

    max_medium = max(
        (getattr(scores, cat, 0.0) for cat in medium_categories),
        default=0.0,
    )
    if max_medium > TOXICITY_THRESHOLD_MEDIUM:
        return PerspectiveResult(
            severity='medium',
            reason=f'OpenAI moderation: toxicity score {max_medium:.2f}',
            score=max_medium,
            raw=result,
        )

    return PerspectiveResult(severity=None, reason='', score=0.0, raw=result)