"""
Admin utility functions and decorators for RBAC management
"""
from flask import request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
from functools import wraps
import os
from backend_v2.database.models import Permission
from backend_v2.utils.route_logging import log_route_error, log_route_warning

# Admin credentials from environment
ADMIN_EMAIL = os.getenv('ADMIN_EMAIL')
ADMIN_PASSWORD = os.getenv('ADMIN_PASSWORD')


def is_admin():
    """Check if current user is admin"""
    try:
        current_user = get_jwt_identity()
        claims = get_jwt()
        return current_user == ADMIN_EMAIL and claims.get('role') == 'admin'
    except Exception:
        return False


def admin_required(f):
    """Decorator to require admin access - eliminates code duplication"""
    @wraps(f)
    @jwt_required()
    def decorated_function(*args, **kwargs):
        if not is_admin():
            log_route_warning(
                request.method,
                f.__name__,
                warning_message='Admin access required',
                error_code='ACCESS_DENIED'
            )
            return jsonify({'error': 'Admin access required'}), 403
        return f(*args, **kwargs)
    return decorated_function


def validate_request_body():
    """Validate request has JSON body - helper function"""
    data = request.get_json()
    if not data:
        log_route_error(
            request.method,
            request.endpoint or 'Unknown',
            error_message='Request body is required',
            error_code='MISSING_BODY'
        )
        return None, jsonify({'error': 'Request body is required'}), 400
    return data, None, None


def validate_name(name, name_type='Name', max_length=100):
    """Validate name format for permissions and roles"""
    if not name or not isinstance(name, str):
        return False, f'{name_type} must be a non-empty string'
    name = name.strip()
    if not name:
        return False, f'{name_type} cannot be empty'
    if len(name) > max_length:
        return False, f'{name_type} must be {max_length} characters or less'
    # Allow alphanumeric, spaces, underscores, hyphens
    if not all(c.isalnum() or c in (' ', '_', '-') for c in name):
        return False, f'{name_type} can only contain alphanumeric characters, spaces, underscores, and hyphens'
    return True, None


def validate_permission_ids(permission_ids):
    """Validate permission IDs exist in database"""
    if not permission_ids:
        return True, [], None
    if not isinstance(permission_ids, list):
        return False, [], jsonify({'error': 'permission_ids must be a list'}), 400
    
    # Batch query all permissions at once
    permissions = Permission.query.filter(Permission.id.in_(permission_ids)).all()
    found_ids = {p.id for p in permissions}
    missing_ids = set(permission_ids) - found_ids
    
    if missing_ids:
        return False, [], jsonify({'error': f'Invalid permission IDs: {list(missing_ids)}'}), 400
    
    return True, permissions, None


def format_permission_response(permission, include_created_at=True):
    """Format permission response with optional created_at but without updated_at"""
    response = {
        'id': permission.id,
        'permission_name': permission.permission_name,
        'permission_description': permission.permission_description
    }
    if include_created_at:
        response['created_at'] = permission.created_at.isoformat() if permission.created_at else None
    return response


def format_permission_for_role(permission):
    """Format permission response without created_at for nested use in roles"""
    return format_permission_response(permission, include_created_at=False)


def format_role_response(role):
    """Format role response with created_at but without updated_at"""
    return {
        'id': role.id,
        'role_name': role.role_name,
        'role_description': role.role_description,
        'created_at': role.created_at.isoformat() if role.created_at else None
    }

