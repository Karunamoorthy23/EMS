"""
Utility functions for Morale Tracker feature
"""
import logging
from database.models import Employee, Role

logger = logging.getLogger(__name__)


def get_direct_reports(manager_id):
    """
    Get direct reports for a manager based on reporting_manager_name
    Returns list of employee IDs
    """
    try:
        manager = Employee.query.get(manager_id)
        if not manager:
            return []
        
        # Get manager's full name
        manager_name = f"{manager.first_name} {manager.last_name}".strip()
        if not manager_name:
            return []
        
        # Find employees where reporting_manager_name matches
        direct_reports = Employee.query.filter(
            Employee.reporting_manager_name == manager_name,
            Employee.employee_status != 'Inactive'
        ).all()
        
        return [emp.id for emp in direct_reports]
    except Exception as e:
        logger.error(f'Error getting direct reports for manager {manager_id}: {str(e)}', exc_info=True)
        return []


def is_super_admin(current_employee):
    """
    Check if current employee has Super Admin role
    Super Admin has access to all employees
    """
    try:
        if not current_employee or not current_employee.user_role:
            return False
        
        role = Role.query.get(current_employee.user_role)
        if role and role.role_name:
            # Check if role name contains "Super Admin" or "Admin"
            role_name_lower = role.role_name.lower()
            return 'super admin' in role_name_lower or (role_name_lower == 'admin')
        
        return False
    except Exception as e:
        logger.error(f'Error checking Super Admin status: {str(e)}', exc_info=True)
        return False


def can_access_employee(current_employee, target_employee_id):
    """
    Check if current user can access the given employee
    
    Rules:
    - Direct Manager: Can access if target_employee is a direct report
    - Super Admin: Can access all employees
    
    Args:
        current_employee: Employee object for current user
        target_employee_id: ID of employee to check access for
    
    Returns:
        bool: True if access allowed, False otherwise
    """
    if not current_employee:
        return False
    
    try:
        # Check if target employee exists
        target_employee = Employee.query.get(target_employee_id)
        if not target_employee:
            return False  # Employee doesn't exist (return False, not 404 here - let route handle 404)
        
        # Super Admin can access all employees
        if is_super_admin(current_employee):
            return True
        
        # Direct Manager: Check if target is a direct report
        direct_reports = get_direct_reports(current_employee.id)
        return target_employee_id in direct_reports
        
    except Exception as e:
        logger.error(f'Error checking access for employee {target_employee_id}: {str(e)}', exc_info=True)
        return False


def get_accessible_employee_ids(current_employee):
    """
    Get list of employee IDs the current user can access
    
    Returns:
        list: List of employee IDs
    """
    if not current_employee:
        return []
    
    try:
        # Super Admin can access all active employees
        if is_super_admin(current_employee):
            all_employees = Employee.query.filter(
                Employee.employee_status != 'Inactive'
            ).all()
            return [emp.id for emp in all_employees]
        
        # Direct Manager: Only direct reports
        return get_direct_reports(current_employee.id)
        
    except Exception as e:
        logger.error(f'Error getting accessible employees: {str(e)}', exc_info=True)
        return []


def get_current_user_employee(email):
    """
    Get current user's employee record by email
    
    Args:
        email: User email address
    
    Returns:
        Employee object or None
    """
    try:
        return Employee.query.filter_by(email=email.lower()).first()
    except Exception as e:
        logger.error(f'Error getting employee for email {email}: {str(e)}', exc_info=True)
        return None


