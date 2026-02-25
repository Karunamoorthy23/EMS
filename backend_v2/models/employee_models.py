"""
Employee domain models — re-exported from models.py for domain-grouped imports.

Usage:
    from backend_v2.models.employee_models import Employee, Department, Designation

All class definitions live in models.py to avoid circular import issues with
SQLAlchemy relationship string references (e.g. backref='employees').
This file provides convenience domain-grouped access.
"""
from backend_v2.models.models import (
    Employee,
    Department,
    Designation,
    EmployeeHierarchy,
    EmployeeSkill,
)

__all__ = [
    'Employee',
    'Department',
    'Designation',
    'EmployeeHierarchy',
    'EmployeeSkill',
]
