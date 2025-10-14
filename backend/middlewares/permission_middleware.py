"""
Permission-based access control middleware
Checks user permissions from JWT token
"""

from functools import wraps
from flask import request, jsonify, g
import jwt
import os
from datetime import datetime

def require_permission(permission):
    """
    Decorator to check if user has required permission
    @param permission: The permission string to check
    """
    def decorator(f):
        @wraps(f)
        def decorated_function(*args, **kwargs):
            try:
                # Get JWT token from Authorization header
                auth_header = request.headers.get('Authorization')
                if not auth_header or not auth_header.startswith('Bearer '):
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
                    return jsonify({'error': 'Token has expired'}), 401
                except jwt.InvalidTokenError:
                    return jsonify({'error': 'Invalid token'}), 401
                
                # Get user email from JWT payload
                user_email = payload.get('email')
                if not user_email:
                    return jsonify({'error': 'No email found in token'}), 401
                
                # Get fresh permissions from database instead of JWT
                from utils.auth_utils import get_user_permissions_from_role, get_user_role_from_employee
                user_permissions = get_user_permissions_from_role(user_email)
                user_role = get_user_role_from_employee(user_email)
                
                # Check if user has the required permission
                if permission not in user_permissions:
                    return jsonify({
                        'error': 'Insufficient permissions',
                        'required_permission': permission,
                        'user_permissions': user_permissions
                    }), 403
                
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
                # Get JWT token from Authorization header
                auth_header = request.headers.get('Authorization')
                if not auth_header or not auth_header.startswith('Bearer '):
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
                    return jsonify({'error': 'Token has expired'}), 401
                except jwt.InvalidTokenError:
                    return jsonify({'error': 'Invalid token'}), 401
                
                # Get user email from JWT payload
                user_email = payload.get('email')
                if not user_email:
                    return jsonify({'error': 'No email found in token'}), 401
                
                # Get fresh permissions from database instead of JWT
                from utils.auth_utils import get_user_permissions_from_role, get_user_role_from_employee
                user_permissions = get_user_permissions_from_role(user_email)
                user_role = get_user_role_from_employee(user_email)
                
                # Check if user has any of the required permissions
                has_permission = any(perm in user_permissions for perm in permissions)
                
                if not has_permission:
                    return jsonify({
                        'error': 'Insufficient permissions',
                        'required_permissions': permissions,
                        'user_permissions': user_permissions
                    }), 403
                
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
                return jsonify({'error': f'Permission check failed: {str(e)}'}), 500
                
        return decorated_function
    return decorator

def get_current_user():
    """
    Get current user from g object
    """
    return getattr(g, 'current_user', None)

