"""
Project domain models — re-exported from models.py for domain-grouped imports.

Usage:
    from backend_v2.models.project_models import Project, Customer, ProjectAllocation
"""
from backend_v2.models.models import (
    Customer,
    Project,
    Practice,
    ProjectAllocation,
    ProjectBudgetBreakdown,
    ProjectDocumentation,
)

__all__ = [
    'Customer',
    'Project',
    'Practice',
    'ProjectAllocation',
    'ProjectBudgetBreakdown',
    'ProjectDocumentation',
]
