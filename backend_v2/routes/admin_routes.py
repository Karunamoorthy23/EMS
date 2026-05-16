"""
Admin routes for RBAC management
Optimized version with improved performance, consistency, and maintainability
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, create_access_token
from backend_v2.models.models import db, Permission, Role, RolePermission, Employee
from backend_v2.services.auth_service import invalidate_user_cache
from backend_v2.services.admin_service import (
    admin_required,
    validate_request_body,
    validate_name,
    validate_permission_ids,
    format_permission_response,
    format_permission_for_role,
    format_role_response,
    is_admin,
    ADMIN_EMAIL,
    ADMIN_PASSWORD
)
import logging
from datetime import datetime
from sqlalchemy.orm import joinedload
from sqlalchemy import and_
from backend_v2.utils.logger import log_route_entry, log_route_success, log_route_error, log_route_warning

logger = logging.getLogger(__name__)
admin_bp = Blueprint('admin', __name__)

# =============================================
# ADMIN AUTHENTICATION
# =============================================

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
@admin_required
def get_permissions():
    """Get all permissions"""
    try:
        log_route_entry('GET', 'Permission')
        permissions = Permission.query.all()
        log_route_success('GET', 'Permission', total_count=len(permissions))
        return jsonify([format_permission_response(permission) for permission in permissions])
    except Exception as e:
        log_route_error('GET', 'Permission', error_message=str(e), exception=e)
        return jsonify({'error': 'Internal server error'}), 500

@admin_bp.route('/permissions', methods=['POST'])
@admin_required
def create_permission():
    """Create a new permission"""
    try:
        log_route_entry('CREATE', 'Permission', **request.get_json() if request.get_json() else {})
        
        data, error_response, status_code = validate_request_body()
        if error_response:
            return error_response, status_code
        
        permission_name = data.get('permission_name')
        permission_description = data.get('permission_description', '')
        
        if not permission_name:
            log_route_error('CREATE', 'Permission', error_message='Permission name is required', error_code='MISSING_NAME')
            return jsonify({'error': 'Permission name is required'}), 400
        
        # Validate permission name format
        is_valid, error_msg = validate_name(permission_name, 'Permission name')
        if not is_valid:
            log_route_error('CREATE', 'Permission', error_message=error_msg, error_code='INVALID_NAME')
            return jsonify({'error': error_msg}), 400
        
        # Check if permission already exists
        existing_permission = Permission.query.filter_by(permission_name=permission_name.strip()).first()
        if existing_permission:
            log_route_warning('CREATE', 'Permission', warning_message=f'Permission already exists: {permission_name}', error_code='DUPLICATE_PERMISSION')
            return jsonify({'error': 'Permission already exists'}), 400
        
        # Create new permission
        permission = Permission(
            permission_name=permission_name.strip(),
            permission_description=permission_description.strip() if permission_description else ''
        )
        
        db.session.add(permission)
        db.session.commit()
        
        log_route_success('CREATE', 'Permission', entity_id=permission.id, permission_name=permission_name)
        return jsonify(format_permission_response(permission)), 201
        
    except Exception as e:
        db.session.rollback()
        log_route_error('CREATE', 'Permission', error_message=str(e), exception=e)
        return jsonify({'error': 'Internal server error'}), 500

@admin_bp.route('/permissions/<int:permission_id>', methods=['PUT'])
@admin_required
def update_permission(permission_id):
    """Update a permission"""
    try:
        log_route_entry('PUT', 'Permission', entity_id=permission_id)
        
        data, error_response, status_code = validate_request_body()
        if error_response:
            return error_response, status_code
        
        permission = Permission.query.get_or_404(permission_id)
        
        permission_name = data.get('permission_name')
        permission_description = data.get('permission_description')
        
        if permission_name:
            # Validate permission name format
            is_valid, error_msg = validate_name(permission_name, 'Permission name')
            if not is_valid:
                log_route_error('PUT', 'Permission', error_message=error_msg, error_code='INVALID_NAME', entity_id=permission_id)
                return jsonify({'error': error_msg}), 400
            
            # Check if new name conflicts with existing permission
            existing = Permission.query.filter(
                Permission.permission_name == permission_name.strip(),
                Permission.id != permission_id
            ).first()
            if existing:
                log_route_warning('PUT', 'Permission', warning_message='Permission name already exists', error_code='DUPLICATE_PERMISSION', entity_id=permission_id)
                return jsonify({'error': 'Permission name already exists'}), 400
            permission.permission_name = permission_name.strip()
        
        if permission_description is not None:
            permission.permission_description = permission_description.strip() if permission_description else ''
        
        permission.updated_at = datetime.utcnow()
        db.session.commit()
        
        log_route_success('PUT', 'Permission', entity_id=permission_id)
        return jsonify(format_permission_response(permission))
        
    except Exception as e:
        db.session.rollback()
        log_route_error('PUT', 'Permission', error_message=str(e), exception=e, entity_id=permission_id)
        return jsonify({'error': 'Internal server error'}), 500

@admin_bp.route('/permissions/<int:permission_id>', methods=['DELETE'])
@admin_required
def delete_permission(permission_id):
    """Delete a permission"""
    try:
        log_route_entry('DELETE', 'Permission', entity_id=permission_id)
        
        permission = Permission.query.get_or_404(permission_id)
        
        # Check if permission is assigned to any roles
        role_permissions = RolePermission.query.filter_by(permission_id=permission_id).count()
        if role_permissions > 0:
            log_route_warning('DELETE', 'Permission', warning_message='Cannot delete permission assigned to roles', error_code='IN_USE', entity_id=permission_id)
            return jsonify({'error': 'Cannot delete permission that is assigned to roles'}), 400
        
        db.session.delete(permission)
        db.session.commit()
        
        log_route_success('DELETE', 'Permission', entity_id=permission_id)
        return jsonify({'message': 'Permission deleted successfully'})
        
    except Exception as e:
        db.session.rollback()
        log_route_error('DELETE', 'Permission', error_message=str(e), exception=e, entity_id=permission_id)
        return jsonify({'error': 'Internal server error'}), 500

# =============================================
# ROLES MANAGEMENT
# =============================================

@admin_bp.route('/roles', methods=['GET'])
@admin_required
def get_roles():
    """Get all roles with their permissions - OPTIMIZED with eager loading"""
    try:
        log_route_entry('GET', 'Role')
        
        # OPTIMIZATION: Use eager loading to prevent N+1 query problem
        # Load all roles with their permissions in a single query
        roles = db.session.query(Role).options(
            joinedload(Role.role_permissions).joinedload(RolePermission.permission)
        ).all()
        
        result = []
        for role in roles:
            role_dict = format_role_response(role)
            # Permissions are already loaded via eager loading - format without created_at
            role_dict['permissions'] = [
                format_permission_for_role(rp.permission) 
                for rp in role.role_permissions
            ]
            result.append(role_dict)
        
        log_route_success('GET', 'Role', total_count=len(roles))
        return jsonify(result)
    except Exception as e:
        log_route_error('GET', 'Role', error_message=str(e), exception=e)
        return jsonify({'error': 'Internal server error'}), 500

@admin_bp.route('/roles', methods=['POST'])
@admin_required
def create_role():
    """Create a new role - OPTIMIZED with batch permission validation"""
    try:
        log_route_entry('CREATE', 'Role', **request.get_json() if request.get_json() else {})
        
        data, error_response, status_code = validate_request_body()
        if error_response:
            return error_response, status_code
        
        role_name = data.get('role_name')
        role_description = data.get('role_description', '')
        permission_ids = data.get('permission_ids', [])
        
        if not role_name:
            log_route_error('CREATE', 'Role', error_message='Role name is required', error_code='MISSING_NAME')
            return jsonify({'error': 'Role name is required'}), 400
        
        # Validate role name format
        is_valid, error_msg = validate_name(role_name, 'Role name')
        if not is_valid:
            log_route_error('CREATE', 'Role', error_message=error_msg, error_code='INVALID_NAME')
            return jsonify({'error': error_msg}), 400
        
        # Check if role already exists
        existing_role = Role.query.filter_by(role_name=role_name.strip()).first()
        if existing_role:
            log_route_warning('CREATE', 'Role', warning_message=f'Role already exists: {role_name}', error_code='DUPLICATE_ROLE')
            return jsonify({'error': 'Role already exists'}), 400
        
        # OPTIMIZATION: Batch validate all permission IDs at once
        is_valid, permissions, error_response = validate_permission_ids(permission_ids)
        if not is_valid:
            log_route_error('CREATE', 'Role', error_message='Invalid permission IDs', error_code='INVALID_PERMISSIONS')
            return error_response
        
        # Create new role
        role = Role(
            role_name=role_name.strip(),
            role_description=role_description.strip() if role_description else ''
        )
        
        db.session.add(role)
        db.session.flush()  # Get the role ID
        
        # OPTIMIZATION: Bulk insert role permissions
        if permission_ids:
            role_permissions = [
                RolePermission(role_id=role.id, permission_id=pid)
                for pid in permission_ids
            ]
            db.session.bulk_save_objects(role_permissions)
        
        db.session.commit()
        
        log_route_success('CREATE', 'Role', entity_id=role.id, role_name=role_name)
        return jsonify(format_role_response(role)), 201
        
    except Exception as e:
        db.session.rollback()
        log_route_error('CREATE', 'Role', error_message=str(e), exception=e)
        return jsonify({'error': 'Internal server error'}), 500

@admin_bp.route('/roles/<int:role_id>', methods=['PUT'])
@admin_required
def update_role(role_id):
    """Update a role - OPTIMIZED with bulk permission updates"""
    try:
        log_route_entry('PUT', 'Role', entity_id=role_id)
        
        data, error_response, status_code = validate_request_body()
        if error_response:
            return error_response, status_code
        
        role = Role.query.get_or_404(role_id)
        
        role_name = data.get('role_name')
        role_description = data.get('role_description')
        permission_ids = data.get('permission_ids')
        
        if role_name:
            # Validate role name format
            is_valid, error_msg = validate_name(role_name, 'Role name')
            if not is_valid:
                log_route_error('PUT', 'Role', error_message=error_msg, error_code='INVALID_NAME', entity_id=role_id)
                return jsonify({'error': error_msg}), 400
            
            # Check if new name conflicts with existing role
            existing = Role.query.filter(
                Role.role_name == role_name.strip(),
                Role.id != role_id
            ).first()
            if existing:
                log_route_warning('PUT', 'Role', warning_message='Role name already exists', error_code='DUPLICATE_ROLE', entity_id=role_id)
                return jsonify({'error': 'Role name already exists'}), 400
            role.role_name = role_name.strip()
        
        if role_description is not None:
            role.role_description = role_description.strip() if role_description else ''
        
        # OPTIMIZATION: Only update permissions if provided, use set operations for efficiency
        if permission_ids is not None:
            # Batch validate all permission IDs
            is_valid, permissions, error_response = validate_permission_ids(permission_ids)
            if not is_valid:
                log_route_error('PUT', 'Role', error_message='Invalid permission IDs', error_code='INVALID_PERMISSIONS', entity_id=role_id)
                return error_response
            
            # Get existing permission IDs
            existing_permission_ids = {rp.permission_id for rp in role.role_permissions}
            new_permission_ids = set(permission_ids)
            
            # Calculate what to add and remove
            to_add = new_permission_ids - existing_permission_ids
            to_remove = existing_permission_ids - new_permission_ids
            
            # Bulk delete only what needs to be removed
            if to_remove:
                RolePermission.query.filter(
                    and_(
                        RolePermission.role_id == role_id,
                        RolePermission.permission_id.in_(to_remove)
                    )
                ).delete(synchronize_session=False)
            
            # Bulk insert only what needs to be added
            if to_add:
                role_permissions = [
                    RolePermission(role_id=role_id, permission_id=pid)
                    for pid in to_add
                ]
                db.session.bulk_save_objects(role_permissions)
        
        role.updated_at = datetime.utcnow()
        db.session.commit()
        
        log_route_success('PUT', 'Role', entity_id=role_id)
        return jsonify(format_role_response(role))
        
    except Exception as e:
        db.session.rollback()
        log_route_error('PUT', 'Role', error_message=str(e), exception=e, entity_id=role_id)
        return jsonify({'error': 'Internal server error'}), 500

@admin_bp.route('/roles/<int:role_id>', methods=['DELETE'])
@admin_required
def delete_role(role_id):
    """Delete a role"""
    try:
        log_route_entry('DELETE', 'Role', entity_id=role_id)
        
        role = Role.query.get_or_404(role_id)
        
        # Check if role is assigned to any employees using the new user_role column
        employees_with_role = Employee.query.filter_by(user_role=role_id).count()
        if employees_with_role > 0:
            log_route_warning('DELETE', 'Role', warning_message='Cannot delete role assigned to employees', error_code='IN_USE', entity_id=role_id)
            return jsonify({'error': 'Cannot delete role that is assigned to employees'}), 400
        
        db.session.delete(role)
        db.session.commit()
        
        log_route_success('DELETE', 'Role', entity_id=role_id)
        return jsonify({'message': 'Role deleted successfully'})
        
    except Exception as e:
        db.session.rollback()
        log_route_error('DELETE', 'Role', error_message=str(e), exception=e, entity_id=role_id)
        return jsonify({'error': 'Internal server error'}), 500

# =============================================
# EMPLOYEE ROLE MANAGEMENT
# =============================================

@admin_bp.route('/employees/role-management', methods=['GET'])
@admin_required
def get_employees_for_role_management():
    """Get minimal employee data for admin role management page with pagination - OPTIMIZED"""
    try:
        log_route_entry('GET', 'EmployeeRoleManagement')
        
        # Get pagination parameters
        limit = request.args.get('limit', type=int, default=20)
        offset = request.args.get('offset', type=int, default=0)
        search = request.args.get('search', '')
        role_ids = request.args.getlist('role_ids[]') or request.args.getlist('role_ids')
        
        # Validate pagination parameters
        if limit < 1 or limit > 500:
            limit = 20
        if offset < 0:
            offset = 0
        
        # OPTIMIZATION: Only load role relationship, use load_only for minimal columns
        from sqlalchemy.orm import load_only
        from sqlalchemy import or_, cast, String
        
        query = db.session.query(Employee).options(
            load_only(
                Employee.id,
                Employee.employee_id,
                Employee.first_name,
                Employee.last_name,
                Employee.email,
                Employee.user_role
            ),
            joinedload(Employee.role).load_only(Role.id, Role.role_name)
        )
        
        # Apply filters
        if search:
            search_pattern = f"%{search}%"
            query = query.filter(
                or_(
                    Employee.first_name.ilike(search_pattern),
                    Employee.last_name.ilike(search_pattern),
                    Employee.email.ilike(search_pattern),
                    Employee.employee_id.ilike(search_pattern)
                )
            )
            
        if role_ids:
            if 'no-role' in role_ids:
                # Handle 'no-role' filter alongside specific roles
                other_roles = [rid for rid in role_ids if rid != 'no-role']
                if other_roles:
                    query = query.filter(
                        or_(
                            Employee.user_role.is_(None),
                            Employee.user_role.in_(other_roles)
                        )
                    )
                else:
                    query = query.filter(Employee.user_role.is_(None))
            else:
                query = query.filter(Employee.user_role.in_(role_ids))
        
        # Get total count after filtering but before pagination
        total_count = query.count()
        
        # Apply pagination and ordering
        employees = query.order_by(Employee.id).offset(offset).limit(limit).all()
        
        result = []
        for employee in employees:
            result.append({
                'id': employee.id,
                'employee_id': employee.employee_id,
                'first_name': employee.first_name,
                'last_name': employee.last_name,
                'email': employee.email,
                'role': {
                    'id': employee.role.id,
                    'role_name': employee.role.role_name
                } if employee.role else None
            })
        
        has_more = (offset + limit) < total_count
        
        log_route_success('GET', 'EmployeeRoleManagement', total_count=total_count, returned=len(result))
        return jsonify({
            'employees': result,
            'pagination': {
                'offset': offset,
                'limit': limit,
                'total_count': total_count,
                'has_more': has_more
            }
        })
    except Exception as e:
        log_route_error('GET', 'EmployeeRoleManagement', error_message=str(e), exception=e)
        return jsonify({'error': 'Internal server error'}), 500

@admin_bp.route('/employees/<int:employee_id>/roles', methods=['POST'])
@admin_required
def assign_role_to_employee(employee_id):
    """Assign a role to an employee"""
    try:
        log_route_entry('POST', 'EmployeeRole', entity_id=employee_id)
        
        data, error_response, status_code = validate_request_body()
        if error_response:
            return error_response, status_code
        
        role_id = data.get('role_id')
        if not role_id:
            log_route_error('POST', 'EmployeeRole', error_message='Role ID is required', error_code='MISSING_ROLE_ID', entity_id=employee_id)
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
        
        log_route_success('POST', 'EmployeeRole', entity_id=employee_id, role_id=role_id)
        return jsonify({'message': 'Role assigned successfully', 'employee': employee.to_dict()}), 200
        
    except Exception as e:
        db.session.rollback()
        log_route_error('POST', 'EmployeeRole', error_message=str(e), exception=e, entity_id=employee_id)
        return jsonify({'error': 'Internal server error'}), 500

@admin_bp.route('/employees/<int:employee_id>/roles/<int:role_id>', methods=['DELETE'])
@admin_required
def remove_role_from_employee(employee_id, role_id):
    """Remove a role from an employee"""
    try:
        log_route_entry('DELETE', 'EmployeeRole', entity_id=employee_id)
        
        # Get the employee
        employee = Employee.query.get_or_404(employee_id)
        
        # Check if the employee has this role
        if employee.user_role != role_id:
            log_route_warning('DELETE', 'EmployeeRole', warning_message='Employee does not have this role', error_code='ROLE_MISMATCH', entity_id=employee_id)
            return jsonify({'error': 'Employee does not have this role'}), 404
        
        # Remove the role by setting user_role to NULL
        employee.user_role = None
        db.session.commit()
        
        # Invalidate user cache for this employee
        invalidate_user_cache(employee.email)
        
        log_route_success('DELETE', 'EmployeeRole', entity_id=employee_id, role_id=role_id)
        return jsonify({'message': 'Role removed successfully'})
        
    except Exception as e:
        db.session.rollback()
        log_route_error('DELETE', 'EmployeeRole', error_message=str(e), exception=e, entity_id=employee_id)
        return jsonify({'error': 'Internal server error'}), 500

@admin_bp.route('/employees/<int:employee_id>/roles', methods=['PUT'])
@admin_required
def update_employee_roles(employee_id):
    """Update employee role (single role assignment)"""
    try:
        log_route_entry('PUT', 'EmployeeRole', entity_id=employee_id)
        
        data, error_response, status_code = validate_request_body()
        if error_response:
            return error_response, status_code
        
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
                log_route_error('PUT', 'EmployeeRole', error_message='Invalid role ID', error_code='INVALID_ROLE_ID', entity_id=employee_id)
                return jsonify({'error': 'Invalid role ID'}), 400
        else:
            # If no roles provided, remove the role
            employee.user_role = None
        
        db.session.commit()
        
        # Invalidate user cache for this employee
        invalidate_user_cache(employee.email)
        
        log_route_success('PUT', 'EmployeeRole', entity_id=employee_id, role_id=employee.user_role)
        return jsonify({'message': 'Employee role updated successfully', 'employee': employee.to_dict()})
        
    except Exception as e:
        db.session.rollback()
        log_route_error('PUT', 'EmployeeRole', error_message=str(e), exception=e, entity_id=employee_id)
        return jsonify({'error': 'Internal server error'}), 500
