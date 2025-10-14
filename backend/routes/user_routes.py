"""
User profile and management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
from utils.crypto_utils import encrypt_permissions
from utils.auth_utils import get_user_permissions_from_role, get_user_role_from_employee

logger = logging.getLogger(__name__)
user_bp = Blueprint('user', __name__)

@user_bp.route('/profile', methods=['GET'])
@jwt_required()
def get_user_profile():
    """Get current user profile"""
    try:
        current_user = get_jwt_identity()
        claims = get_jwt()
        
        return jsonify({
            'email': current_user,
            'name': claims.get('name'),
            'picture': claims.get('picture'),
            'login_method': claims.get('login_method'),
            'domain': claims.get('domain'),
            'email_verified': claims.get('email_verified')
        })
        
    except Exception as e:
        logger.error(f'Get profile error: {str(e)}')
        return jsonify({
            'error': 'Error retrieving user profile',
            'code': 'PROFILE_ERROR'
        }), 500

@user_bp.route('/user_info', methods=['GET'])
@jwt_required()
def get_user_info():
    """Get user information with encrypted permissions"""
    try:
        current_user = get_jwt_identity()
        claims = get_jwt()
        
        # Debug logging
        logger.info(f'User info requested for identity: {current_user}')
        logger.info(f'JWT claims: {claims}')
        
        # Get email from claims (the identity might be the Google user ID)
        user_email = claims.get('email', current_user)
        
        logger.info(f'Using email from claims: {user_email}')
        
        # Get user role and permissions from employee table using email from claims
        user_role = get_user_role_from_employee(user_email)
        user_permissions = get_user_permissions_from_role(user_email)
        
        # Debug logging
        logger.info(f'Looking up permissions for: {user_email}')
        logger.info(f'Found role: {user_role}')
        logger.info(f'Found permissions: {user_permissions}')
        logger.info(f'Number of permissions found: {len(user_permissions)}')
        
        # Encrypt the permissions list using user email as key
        encrypted_permissions = encrypt_permissions(user_permissions, user_email)
        logger.info(f'Encrypted permissions length: {len(encrypted_permissions)}')
        
        logger.info(f'User info requested for: {current_user}, permissions encrypted successfully')
        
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
        
    except Exception as e:
        logger.error(f'Get user info error: {str(e)}')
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
        current_user = get_jwt_identity()
        claims = get_jwt()
        
        # Get email from claims (the identity might be the Google user ID)
        user_email = claims.get('email', current_user)
        
        logger.info(f'Legacy permissions requested for identity: {current_user}')
        logger.info(f'Using email from claims: {user_email}')
        
        user_permissions = get_user_permissions_from_role(user_email)
        
        logger.info(f'Legacy permissions for {user_email}: {user_permissions}')
        
        return jsonify({
            'permissions': user_permissions
        })
        
    except Exception as e:
        logger.error(f'Get permissions error: {str(e)}')
        return jsonify({
            'error': 'Error retrieving permissions',
            'code': 'PERMISSIONS_ERROR'
        }), 500


