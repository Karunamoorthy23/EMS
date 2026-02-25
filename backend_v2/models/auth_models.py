"""
Auth/RBAC domain models — re-exported from models.py for domain-grouped imports.

Usage:
    from backend_v2.models.auth_models import User, Role, Permission
"""
from backend_v2.models.models import (
    User,
    Role,
    Permission,
    RolePermission,
)

__all__ = [
    'User',
    'Role',
    'Permission',
    'RolePermission',
]
