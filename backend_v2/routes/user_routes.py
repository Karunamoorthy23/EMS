"""
User profile and management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
from backend_v2.utils.crypto_utils import encrypt_permissions
from backend_v2.utils.auth_utils import get_user_permissions_from_role, get_user_role_from_employee
from backend_v2.utils.route_logging import log_route_entry, log_route_success, log_route_error

logger = logging.getLogger(__name__)
user_bp = Blueprint('user', __name__)

@user_bp.route('/profile', methods=['GET'])
@jwt_required()
def get_user_profile():
    """Get current user profile"""
    try:
        log_route_entry('GET', 'UserProfile')
        current_user = get_jwt_identity()
        claims = get_jwt()
        
        response_data = {
            'email': current_user,
            'name': claims.get('name'),
            'picture': claims.get('picture'),
            'login_method': claims.get('login_method'),
            'domain': claims.get('domain'),
            'email_verified': claims.get('email_verified')
        }
        
        log_route_success('GET', 'UserProfile', entity_id=current_user)
        return jsonify(response_data)
        
    except Exception as e:
        log_route_error('GET', 'UserProfile', error_message=str(e), error_code='PROFILE_ERROR', exception=e)
        return jsonify({
            'error': 'Error retrieving user profile',
            'code': 'PROFILE_ERROR'
        }), 500

@user_bp.route('/user_info', methods=['GET'])
@jwt_required()
def get_user_info():
    """Get user information with encrypted permissions - OPTIMIZED"""
    try:
        log_route_entry('GET', 'UserInfo')
        current_user = get_jwt_identity()
        claims = get_jwt()
        
        # Get email from claims (the identity might be the Google user ID)
        user_email = claims.get('email', current_user)
        
        # OPTIMIZATION: Get user role and permissions in parallel (both use caching)
        # These functions now use optimized JOIN queries and caching
        user_role = get_user_role_from_employee(user_email)
        user_permissions = get_user_permissions_from_role(user_email)
        
        # Encrypt the permissions list using user email as key
        encrypted_permissions = encrypt_permissions(user_permissions, user_email)
        
        logger.info(f'User info fetched for: {user_email}, role: {user_role}, permissions: {len(user_permissions)}')
        
        return jsonify({
            'email': user_email,  # Use the actual email, not the identity
            'name': claims.get('name'),
            'picture': claims.get('picture'),
            'login_method': claims.get('login_method'),
            'domain': claims.get('domain'),
            'email_verified': claims.get('email_verified'),
            'role': user_role,
            'encrypted_permissions': encrypted_permissions,
            'permissions_count': len(user_permissions)
        })
        
        log_route_success('GET', 'UserInfo', entity_id=user_email, permissions_count=len(user_permissions))
        return jsonify(response_data)
        
    except Exception as e:
        import traceback
        error_trace = traceback.format_exc()
        logger.error(f'Get user info error: {str(e)}')
        logger.error(f'Traceback: {error_trace}')
        log_route_error('GET', 'UserInfo', error_message=str(e), error_code='USER_INFO_ERROR', exception=e)
        return jsonify({
            'error': 'Error retrieving user information',
            'code': 'USER_INFO_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@user_bp.route('/permissions', methods=['GET'])
@jwt_required()
def get_user_permissions():
    """Get user permissions (legacy endpoint for backward compatibility)"""
    try:
        log_route_entry('GET', 'UserPermissions')
        current_user = get_jwt_identity()
        claims = get_jwt()
        
        # Get email from claims (the identity might be the Google user ID)
        user_email = claims.get('email', current_user)
        
        user_permissions = get_user_permissions_from_role(user_email)
        
        log_route_success('GET', 'UserPermissions', entity_id=user_email, permissions_count=len(user_permissions))
        return jsonify({
            'permissions': user_permissions
        })
        
    except Exception as e:
        log_route_error('GET', 'UserPermissions', error_message=str(e), error_code='PERMISSIONS_ERROR', exception=e)
        return jsonify({
            'error': 'Error retrieving permissions',
            'code': 'PERMISSIONS_ERROR'
        }), 500


