"""
KRA domain models — re-exported from models.py for domain-grouped imports.

Usage:
    from backend_v2.models.kra_models import KRA, KRAAssignment, Goal
"""
from backend_v2.models.models import (
    KRA,
    KRAAssignment,
    OverallKRAAllocation,
    Goal,
    Milestone,
    GoalComment,
    SelfGoalComment,
)

__all__ = [
    'KRA',
    'KRAAssignment',
    'OverallKRAAllocation',
    'Goal',
    'Milestone',
    'GoalComment',
    'SelfGoalComment',
]
