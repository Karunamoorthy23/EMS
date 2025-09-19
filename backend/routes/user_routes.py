"""
User profile and management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging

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


