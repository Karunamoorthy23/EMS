"""
Admin routes for RBAC management
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
from backend_v2.database.models import db, Permission, Role, RolePermission, Employee
from backend_v2.utils.auth_utils import authenticate_user, invalidate_user_cache
import logging
import os
from datetime import datetime
from backend_v2.utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning

logger = logging.getLogger(__name__)
admin_bp = Blueprint('admin', __name__)

# Admin credentials from environment
ADMIN_EMAIL = os.getenv('ADMIN_EMAIL', 'admin@squareshift.co')
ADMIN_PASSWORD = os.getenv('ADMIN_PASSWORD', 'i@pps_@dmin')

def is_admin():
    """Check if current user is admin"""
    try:
        current_user = get_jwt_identity()
        claims = get_jwt()
        return current_user == ADMIN_EMAIL and claims.get('role') == 'admin'
    except:
        return False

@admin_bp.route('/login', methods=['POST'])
def admin_login():
    """Admin login endpoint"""
    try:
        log_route_entry('POST', 'AdminLogin', **{'email': request.get_json().get('email') if request.get_json() else None})
        data = request.get_json()
        if not data:
            log_route_error('POST', 'AdminLogin', error_message='Request body is required', error_code='MISSING_BODY')
            return jsonify({'error': 'Request body is required'}), 400
        
        email = data.get('email')
        password = data.get('password')
        
        if not email or not password:
            log_route_error('POST', 'AdminLogin', error_message='Email and password are required', error_code='MISSING_CREDENTIALS')
            return jsonify({'error': 'Email and password are required'}), 400
        
        # Check admin credentials
        if email == ADMIN_EMAIL and password == ADMIN_PASSWORD:
            from flask_jwt_extended import create_access_token
            
            # Create admin token
            admin_payload = {
                'email': email,
                'name': 'System Administrator',
                'role': 'admin',
                'login_method': 'admin'
            }
            
            token = create_access_token(
                identity=email,
                additional_claims=admin_payload
            )
            
            log_route_success('POST', 'AdminLogin', entity_id=email, message='Admin login successful')
            return jsonify({
                'token': token,
                'user': {
                    'email': email,
                    'name': 'System Administrator',
                    'role': 'admin'
                },
                'message': 'Admin login successful'
            })
        else:
            log_route_warning('POST', 'AdminLogin', warning_message='Invalid admin credentials', error_code='INVALID_CREDENTIALS')
            return jsonify({'error': 'Invalid admin credentials'}), 401
            
    except Exception as e:
        log_route_error('POST', 'AdminLogin', error_message=str(e), exception=e)
        return jsonify({'error': 'Internal server error'}), 500

@admin_bp.route('/validate', methods=['GET'])
@jwt_required()
def validate_admin():
    """Validate admin token"""
    try:
        log_route_entry('GET', 'AdminValidation')
        if not is_admin():
            log_route_warning('GET', 'AdminValidation', warning_message='Admin access required', error_code='ACCESS_DENIED')
            return jsonify({'error': 'Admin access required'}), 403
        
        user = get_jwt_identity()
        log_route_success('GET', 'AdminValidation', entity_id=user)
        return jsonify({
            'message': 'Admin token is valid',
            'user': user,
            'valid': True
        })
    except Exception as e:
        log_route_error('GET', 'AdminValidation', error_message=str(e), exception=e)
        return jsonify({'error': 'Error validating admin token'}), 500

# =============================================
# PERMISSIONS MANAGEMENT
# =============================================

@admin_bp.route('/permissions', methods=['GET'])
@jwt_required()
def get_permissions():
    """Get all permissions"""
    try:
        log_route_entry('GET', 'Permission')
        if not is_admin():
            log_route_warning('GET', 'Permission', warning_message='Admin access required', error_code='ACCESS_DENIED')
            return jsonify({'error': 'Admin access required'}), 403
        
        permissions = Permission.query.all()
        log_route_success('GET', 'Permission', total_count=len(permissions))
        return jsonify([permission.to_dict() for permission in permissions])
    except Exception as e:
        log_route_error('GET', 'Permission', error_message=str(e), exception=e)
        return jsonify({'error': 'Internal server error'}), 500

@admin_bp.route('/permissions', methods=['POST'])
@jwt_required()
def create_permission():
    """Create a new permission"""
    try:
        log_route_entry('CREATE', 'Permission', **request.get_json() if request.get_json() else {})
        if not is_admin():
            log_route_warning('CREATE', 'Permission', warning_message='Admin access required', error_code='ACCESS_DENIED')
            return jsonify({'error': 'Admin access required'}), 403
        
        data = request.get_json()
        if not data:
            log_route_error('CREATE', 'Permission', error_message='Request body is required', error_code='MISSING_BODY')
            return jsonify({'error': 'Request body is required'}), 400
        
        permission_name = data.get('permission_name')
        permission_description = data.get('permission_description', '')
        
        if not permission_name:
            log_route_error('CREATE', 'Permission', error_message='Permission name is required', error_code='MISSING_NAME')
            return jsonify({'error': 'Permission name is required'}), 400
        
        # Check if permission already exists
        existing_permission = Permission.query.filter_by(permission_name=permission_name).first()
        if existing_permission:
            log_route_warning('CREATE', 'Permission', warning_message=f'Permission already exists: {permission_name}', error_code='DUPLICATE_PERMISSION')
            return jsonify({'error': 'Permission already exists'}), 400
        
        # Create new permission
        permission = Permission(
            permission_name=permission_name,
            permission_description=permission_description
        )
        
        db.session.add(permission)
        db.session.commit()
        
        log_route_success('CREATE', 'Permission', entity_id=permission.id, permission_name=permission_name)
        return jsonify(permission.to_dict()), 201
        
    except Exception as e:
        db.session.rollback()
        log_route_error('CREATE', 'Permission', error_message=str(e), exception=e)
        return jsonify({'error': 'Internal server error'}), 500

@admin_bp.route('/permissions/<int:permission_id>', methods=['PUT'])
@jwt_required()
def update_permission(permission_id):
    """Update a permission"""
    try:
        if not is_admin():
            return jsonify({'error': 'Admin access required'}), 403
        
        data = request.get_json()
        if not data:
            return jsonify({'error': 'Request body is required'}), 400
        
        permission = Permission.query.get_or_404(permission_id)
        
        permission_name = data.get('permission_name')
        permission_description = data.get('permission_description')
        
        if permission_name:
            # Check if new name conflicts with existing permission
            existing = Permission.query.filter(
                Permission.permission_name == permission_name,
                Permission.id != permission_id
            ).first()
            if existing:
                return jsonify({'error': 'Permission name already exists'}), 400
            permission.permission_name = permission_name
        
        if permission_description is not None:
            permission.permission_description = permission_description
        
        permission.updated_at = datetime.utcnow()
        db.session.commit()
        
        logger.info(f'Permission updated: {permission_id}')
        return jsonify(permission.to_dict())
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Update permission error: {str(e)}')
        return jsonify({'error': 'Internal server error'}), 500

@admin_bp.route('/permissions/<int:permission_id>', methods=['DELETE'])
@jwt_required()
def delete_permission(permission_id):
    """Delete a permission"""
    try:
        if not is_admin():
            return jsonify({'error': 'Admin access required'}), 403
        
        permission = Permission.query.get_or_404(permission_id)
        
        # Check if permission is assigned to any roles
        role_permissions = RolePermission.query.filter_by(permission_id=permission_id).count()
        if role_permissions > 0:
            return jsonify({'error': 'Cannot delete permission that is assigned to roles'}), 400
        
        db.session.delete(permission)
        db.session.commit()
        
        logger.info(f'Permission deleted: {permission_id}')
        return jsonify({'message': 'Permission deleted successfully'})
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Delete permission error: {str(e)}')
        return jsonify({'error': 'Internal server error'}), 500

# =============================================
# ROLES MANAGEMENT
# =============================================

@admin_bp.route('/roles', methods=['GET'])
@jwt_required()
def get_roles():
    """Get all roles with their permissions"""
    try:
        if not is_admin():
            return jsonify({'error': 'Admin access required'}), 403
        
        roles = Role.query.all()
        result = []
        
        for role in roles:
            role_dict = role.to_dict()
            # Get permissions for this role
            permissions = db.session.query(Permission).join(RolePermission).filter(
                RolePermission.role_id == role.id
            ).all()
            role_dict['permissions'] = [p.to_dict() for p in permissions]
            result.append(role_dict)
        
        return jsonify(result)
    except Exception as e:
        logger.error(f'Get roles error: {str(e)}')
        return jsonify({'error': 'Internal server error'}), 500

@admin_bp.route('/roles', methods=['POST'])
@jwt_required()
def create_role():
    """Create a new role"""
    try:
        if not is_admin():
            return jsonify({'error': 'Admin access required'}), 403
        
        data = request.get_json()
        if not data:
            return jsonify({'error': 'Request body is required'}), 400
        
        role_name = data.get('role_name')
        role_description = data.get('role_description', '')
        permission_ids = data.get('permission_ids', [])
        
        if not role_name:
            return jsonify({'error': 'Role name is required'}), 400
        
        # Check if role already exists
        existing_role = Role.query.filter_by(role_name=role_name).first()
        if existing_role:
            return jsonify({'error': 'Role already exists'}), 400
        
        # Create new role
        role = Role(
            role_name=role_name,
            role_description=role_description
        )
        
        db.session.add(role)
        db.session.flush()  # Get the role ID
        
        # Assign permissions to role
        for permission_id in permission_ids:
            permission = Permission.query.get(permission_id)
            if permission:
                role_permission = RolePermission(
                    role_id=role.id,
                    permission_id=permission_id
                )
                db.session.add(role_permission)
        
        db.session.commit()
        
        logger.info(f'Role created: {role_name}')
        return jsonify(role.to_dict()), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Create role error: {str(e)}')
        return jsonify({'error': 'Internal server error'}), 500

@admin_bp.route('/roles/<int:role_id>', methods=['PUT'])
@jwt_required()
def update_role(role_id):
    """Update a role"""
    try:
        if not is_admin():
            return jsonify({'error': 'Admin access required'}), 403
        
        data = request.get_json()
        if not data:
            return jsonify({'error': 'Request body is required'}), 400
        
        role = Role.query.get_or_404(role_id)
        
        role_name = data.get('role_name')
        role_description = data.get('role_description')
        permission_ids = data.get('permission_ids')
        
        if role_name:
            # Check if new name conflicts with existing role
            existing = Role.query.filter(
                Role.role_name == role_name,
                Role.id != role_id
            ).first()
            if existing:
                return jsonify({'error': 'Role name already exists'}), 400
            role.role_name = role_name
        
        if role_description is not None:
            role.role_description = role_description
        
        # Update permissions if provided
        if permission_ids is not None:
            # Remove existing permissions
            RolePermission.query.filter_by(role_id=role_id).delete()
            
            # Add new permissions
            for permission_id in permission_ids:
                permission = Permission.query.get(permission_id)
                if permission:
                    role_permission = RolePermission(
                        role_id=role_id,
                        permission_id=permission_id
                    )
                    db.session.add(role_permission)
        
        role.updated_at = datetime.utcnow()
        db.session.commit()
        
        logger.info(f'Role updated: {role_id}')
        return jsonify(role.to_dict())
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Update role error: {str(e)}')
        return jsonify({'error': 'Internal server error'}), 500

@admin_bp.route('/roles/<int:role_id>', methods=['DELETE'])
@jwt_required()
def delete_role(role_id):
    """Delete a role"""
    try:
        if not is_admin():
            return jsonify({'error': 'Admin access required'}), 403
        
        role = Role.query.get_or_404(role_id)
        
        # Check if role is assigned to any employees using the new user_role column
        employees_with_role = Employee.query.filter_by(user_role=role_id).count()
        if employees_with_role > 0:
            return jsonify({'error': 'Cannot delete role that is assigned to employees'}), 400
        
        db.session.delete(role)
        db.session.commit()
        
        logger.info(f'Role deleted: {role_id}')
        return jsonify({'message': 'Role deleted successfully'})
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Delete role error: {str(e)}')
        return jsonify({'error': 'Internal server error'}), 500

# =============================================
# EMPLOYEE ROLE MANAGEMENT
# =============================================

@admin_bp.route('/employees', methods=['GET'])
@jwt_required()
def get_employees_with_roles():
    """Get all employees with their roles"""
    try:
        if not is_admin():
            return jsonify({'error': 'Admin access required'}), 403
        
        # Get employees with their role information in a single query
        # Use eager loading to prevent N+1 query problem
        from sqlalchemy.orm import joinedload, selectinload
        employees = db.session.query(Employee).options(
            joinedload(Employee.department_rel),
            joinedload(Employee.designation_rel),
            selectinload(Employee.reporting_manager),
            joinedload(Employee.role)
        ).all()
        
        result = []
        for employee in employees:
            employee_dict = employee.to_dict()
            # The role information is now included in the employee_dict via to_dict()
            result.append(employee_dict)
        
        return jsonify({'employees': result})
    except Exception as e:
        logger.error(f'Get employees error: {str(e)}')
        return jsonify({'error': 'Internal server error'}), 500

@admin_bp.route('/employees/<int:employee_id>/roles', methods=['POST'])
@jwt_required()
def assign_role_to_employee(employee_id):
    """Assign a role to an employee"""
    try:
        if not is_admin():
            return jsonify({'error': 'Admin access required'}), 403
        
        data = request.get_json()
        if not data:
            return jsonify({'error': 'Request body is required'}), 400
        
        role_id = data.get('role_id')
        if not role_id:
            return jsonify({'error': 'Role ID is required'}), 400
        
        # Check if employee exists
        employee = Employee.query.get_or_404(employee_id)
        
        # Check if role exists
        role = Role.query.get_or_404(role_id)
        
        # Update the employee's user_role directly
        employee.user_role = role_id
        db.session.commit()
        
        # Invalidate user cache for this employee
        invalidate_user_cache(employee.email)
        
        logger.info(f'Role {role_id} assigned to employee {employee_id}')
        return jsonify({'message': 'Role assigned successfully', 'employee': employee.to_dict()}), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Assign role error: {str(e)}')
        return jsonify({'error': 'Internal server error'}), 500

@admin_bp.route('/employees/<int:employee_id>/roles/<int:role_id>', methods=['DELETE'])
@jwt_required()
def remove_role_from_employee(employee_id, role_id):
    """Remove a role from an employee"""
    try:
        if not is_admin():
            return jsonify({'error': 'Admin access required'}), 403
        
        # Get the employee
        employee = Employee.query.get_or_404(employee_id)
        
        # Check if the employee has this role
        if employee.user_role != role_id:
            return jsonify({'error': 'Employee does not have this role'}), 404
        
        # Remove the role by setting user_role to NULL
        employee.user_role = None
        db.session.commit()
        
        # Invalidate user cache for this employee
        invalidate_user_cache(employee.email)
        
        logger.info(f'Role {role_id} removed from employee {employee_id}')
        return jsonify({'message': 'Role removed successfully'})
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Remove role error: {str(e)}')
        return jsonify({'error': 'Internal server error'}), 500

@admin_bp.route('/employees/<int:employee_id>/roles', methods=['PUT'])
@jwt_required()
def update_employee_roles(employee_id):
    """Update employee role (single role assignment)"""
    try:
        if not is_admin():
            return jsonify({'error': 'Admin access required'}), 403
        
        data = request.get_json()
        if not data:
            return jsonify({'error': 'Request body is required'}), 400
        
        role_ids = data.get('role_ids', [])
        
        # Check if employee exists
        employee = Employee.query.get_or_404(employee_id)
        
        # Since we now use single role assignment, take the first role_id
        if role_ids:
            role_id = role_ids[0]  # Take the first role
            role = Role.query.get(role_id)
            if role:
                employee.user_role = role_id
            else:
                return jsonify({'error': 'Invalid role ID'}), 400
        else:
            # If no roles provided, remove the role
            employee.user_role = None
        
        db.session.commit()
        
        # Invalidate user cache for this employee
        invalidate_user_cache(employee.email)
        
        logger.info(f'Employee {employee_id} role updated to {employee.user_role}')
        return jsonify({'message': 'Employee role updated successfully', 'employee': employee.to_dict()})
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Update employee roles error: {str(e)}')
        return jsonify({'error': 'Internal server error'}), 500
