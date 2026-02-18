"""
Permission-based access control middleware
Checks user permissions from JWT token
"""

from functools import wraps
from flask import request, jsonify, g
import jwt
import os
import logging
from datetime import datetime
from backend_v2.services.auth_service import get_user_permissions_from_role, get_user_role_from_employee
from backend_v2.middlewares.logging_middleware import get_user_email, get_request_id

logger = logging.getLogger(__name__)

def require_permission(permission):
    """
    Decorator to check if user has required permission
    @param permission: The permission string to check
    """
    def decorator(f):
        @wraps(f)
        def decorated_function(*args, **kwargs):
            try:
                request_id = get_request_id() if hasattr(g, 'request_id') else 'N/A'
                
                # Get JWT token from Authorization header
                auth_header = request.headers.get('Authorization')
                if not auth_header or not auth_header.startswith('Bearer '):
                    logger.warning("Permission check failed: Missing or invalid authorization header", extra={
                        'operation': 'require_permission',
                        'required_permission': permission,
                        'request_id': request_id,
                        'method': request.method,
                        'path': request.path,
                        'error_code': 'MISSING_AUTH_HEADER'
                    })
                    return jsonify({'error': 'Missing or invalid authorization header'}), 401
                
                token = auth_header.split(' ')[1]
                
                # Decode JWT token
                try:
                    payload = jwt.decode(
                        token, 
                        os.getenv('JWT_SECRET_KEY', 'your-secret-key'), 
                        algorithms=['HS256'],
                        audience=os.getenv('JWT_AUDIENCE', 'employee-app-frontend'),
                        issuer=os.getenv('JWT_ISSUER', 'employee-app-backend')
                    )
                except jwt.ExpiredSignatureError:
                    logger.warning("Permission check failed: Token expired", extra={
                        'operation': 'require_permission',
                        'required_permission': permission,
                        'request_id': request_id,
                        'method': request.method,
                        'path': request.path,
                        'error_code': 'TOKEN_EXPIRED'
                    })
                    return jsonify({'error': 'Token has expired'}), 401
                except jwt.InvalidTokenError as e:
                    logger.warning("Permission check failed: Invalid token", extra={
                        'operation': 'require_permission',
                        'required_permission': permission,
                        'request_id': request_id,
                        'method': request.method,
                        'path': request.path,
                        'error_code': 'INVALID_TOKEN',
                        'error_message': str(e)
                    })
                    return jsonify({'error': 'Invalid token'}), 401
                
                # Get user email from JWT payload
                user_email = payload.get('email')
                if not user_email:
                    logger.warning("Permission check failed: No email in token", extra={
                        'operation': 'require_permission',
                        'required_permission': permission,
                        'request_id': request_id,
                        'method': request.method,
                        'path': request.path,
                        'error_code': 'NO_EMAIL_IN_TOKEN'
                    })
                    return jsonify({'error': 'No email found in token'}), 401
                
                # Get fresh permissions from database instead of JWT
                user_permissions = get_user_permissions_from_role(user_email)
                user_role = get_user_role_from_employee(user_email)
                
                # Check if user has the required permission
                if permission not in user_permissions:
                    logger.warning("Permission denied", extra={
                        'operation': 'require_permission',
                        'user_email': user_email,
                        'user_role': user_role,
                        'required_permission': permission,
                        'request_id': request_id,
                        'method': request.method,
                        'path': request.path,
                        'error_code': 'PERMISSION_DENIED',
                        'user_permissions_count': len(user_permissions)
                    })
                    return jsonify({
                        'error': 'Insufficient permissions',
                        'required_permission': permission,
                        'user_permissions': user_permissions
                    }), 403
                
                # Log successful permission check (for audit trail)
                logger.debug("Permission check passed", extra={
                    'operation': 'require_permission',
                    'user_email': user_email,
                    'user_role': user_role,
                    'required_permission': permission,
                    'request_id': request_id,
                    'method': request.method,
                    'path': request.path
                })
                
                # Store user info in g for use in the route
                g.current_user = {
                    'id': payload.get('user_id'),
                    'email': user_email,
                    'permissions': user_permissions,
                    'role': user_role,
                    'domain': payload.get('domain')
                }
                
                return f(*args, **kwargs)
                
            except Exception as e:
                request_id = get_request_id() if hasattr(g, 'request_id') else 'N/A'
                user_email = get_user_email() if hasattr(g, 'user_email') else 'unknown'
                
                logger.error("Permission check error", extra={
                    'operation': 'require_permission',
                    'user_email': user_email,
                    'required_permission': permission,
                    'request_id': request_id,
                    'method': request.method if request else 'UNKNOWN',
                    'path': request.path if request else 'UNKNOWN',
                    'error_code': 'PERMISSION_CHECK_ERROR',
                    'error_message': str(e),
                    'error_type': type(e).__name__
                }, exc_info=True)
                
                return jsonify({'error': f'Permission check failed: {str(e)}'}), 500
                
        return decorated_function
    return decorator

def require_any_permission(permissions):
    """
    Decorator to check if user has any of the required permissions
    @param permissions: List of permission strings to check
    """
    def decorator(f):
        @wraps(f)
        def decorated_function(*args, **kwargs):
            try:
                request_id = get_request_id() if hasattr(g, 'request_id') else 'N/A'
                
                # Get JWT token from Authorization header
                auth_header = request.headers.get('Authorization')
                if not auth_header or not auth_header.startswith('Bearer '):
                    logger.warning("Permission check failed: Missing or invalid authorization header", extra={
                        'operation': 'require_any_permission',
                        'required_permissions': permissions,
                        'request_id': request_id,
                        'method': request.method,
                        'path': request.path,
                        'error_code': 'MISSING_AUTH_HEADER'
                    })
                    return jsonify({'error': 'Missing or invalid authorization header'}), 401
                
                token = auth_header.split(' ')[1]
                
                # Decode JWT token
                try:
                    payload = jwt.decode(
                        token, 
                        os.getenv('JWT_SECRET_KEY', 'your-secret-key'), 
                        algorithms=['HS256'],
                        audience=os.getenv('JWT_AUDIENCE', 'employee-app-frontend'),
                        issuer=os.getenv('JWT_ISSUER', 'employee-app-backend')
                    )
                except jwt.ExpiredSignatureError:
                    logger.warning("Permission check failed: Token expired", extra={
                        'operation': 'require_any_permission',
                        'required_permissions': permissions,
                        'request_id': request_id,
                        'method': request.method,
                        'path': request.path,
                        'error_code': 'TOKEN_EXPIRED'
                    })
                    return jsonify({'error': 'Token has expired'}), 401
                except jwt.InvalidTokenError as e:
                    logger.warning("Permission check failed: Invalid token", extra={
                        'operation': 'require_any_permission',
                        'required_permissions': permissions,
                        'request_id': request_id,
                        'method': request.method,
                        'path': request.path,
                        'error_code': 'INVALID_TOKEN',
                        'error_message': str(e)
                    })
                    return jsonify({'error': 'Invalid token'}), 401
                
                # Get user email from JWT payload
                user_email = payload.get('email')
                if not user_email:
                    logger.warning("Permission check failed: No email in token", extra={
                        'operation': 'require_any_permission',
                        'required_permissions': permissions,
                        'request_id': request_id,
                        'method': request.method,
                        'path': request.path,
                        'error_code': 'NO_EMAIL_IN_TOKEN'
                    })
                    return jsonify({'error': 'No email found in token'}), 401
                
                # Get fresh permissions from database instead of JWT
                user_permissions = get_user_permissions_from_role(user_email)
                user_role = get_user_role_from_employee(user_email)
                
                # Check if user has any of the required permissions
                has_permission = any(perm in user_permissions for perm in permissions)
                
                if not has_permission:
                    logger.warning("Permission denied (require_any)", extra={
                        'operation': 'require_any_permission',
                        'user_email': user_email,
                        'user_role': user_role,
                        'required_permissions': permissions,
                        'request_id': request_id,
                        'method': request.method,
                        'path': request.path,
                        'error_code': 'PERMISSION_DENIED',
                        'user_permissions_count': len(user_permissions)
                    })
                    return jsonify({
                        'error': 'Insufficient permissions',
                        'required_permissions': permissions,
                        'user_permissions': user_permissions
                    }), 403
                
                # Log successful permission check (for audit trail)
                logger.debug("Permission check passed (require_any)", extra={
                    'operation': 'require_any_permission',
                    'user_email': user_email,
                    'user_role': user_role,
                    'required_permissions': permissions,
                    'request_id': request_id,
                    'method': request.method,
                    'path': request.path
                })
                
                # Store user info in g for use in the route
                g.current_user = {
                    'id': payload.get('user_id'),
                    'email': user_email,
                    'permissions': user_permissions,
                    'role': user_role,
                    'domain': payload.get('domain')
                }
                
                return f(*args, **kwargs)
                
            except Exception as e:
                request_id = get_request_id() if hasattr(g, 'request_id') else 'N/A'
                user_email = get_user_email() if hasattr(g, 'user_email') else 'unknown'
                
                logger.error("Permission check error (require_any)", extra={
                    'operation': 'require_any_permission',
                    'user_email': user_email,
                    'required_permissions': permissions,
                    'request_id': request_id,
                    'method': request.method if request else 'UNKNOWN',
                    'path': request.path if request else 'UNKNOWN',
                    'error_code': 'PERMISSION_CHECK_ERROR',
                    'error_message': str(e),
                    'error_type': type(e).__name__
                }, exc_info=True)
                
                return jsonify({'error': f'Permission check failed: {str(e)}'}), 500
                
        return decorated_function
    return decorator

def get_current_user():
    """
    Get current user from g object
    """
    return getattr(g, 'current_user', None)

